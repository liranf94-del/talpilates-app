// ============================================================================
// טל פילאטיס — sync-calendar-busy (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// קורא את יומני Google של טל (calendar_sources) וסוגר מועדים פתוחים שחופפים
// לאירוע "עסוק", כולל זמן הנסיעה (settings.travel_buffer_min). מועד שנסגר
// כך נפתח שוב כשהאירוע נמחק. מועד שכבר נקבע לא מתבטל, רק מסומן
// calendar_busy ומופיע לטל ב"לטיפול".
// אם יומן אחד לא נקרא, לא משנים כלום (כדי לא לפתוח שעות תפוסות בטעות).
// הרשאה (deploy עם --no-verify-jwt): x-cron-secret, או JWT של אדמין.
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { busyTimes } from '../_shared/ics.ts'
import { israelTimeMs } from '../_shared/time.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const DAYS_AHEAD = 60
const LESSON_MIN = 50

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

interface Slot {
  id: string
  date: string
  start_time: string
  status: string
  calendar_busy: boolean
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const cronSecret = Deno.env.get('CRON_SECRET')
  if (!supabaseUrl || !serviceRoleKey) return json({ error: 'server_misconfigured' }, 500)

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  if (!cronSecret || req.headers.get('x-cron-secret') !== cronSecret) {
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data } = jwt ? await admin.auth.getUser(jwt) : { data: null }
    if (!data?.user) return json({ error: 'unauthorized' }, 401)
    const { data: me } = await admin.from('profiles').select('role').eq('id', data.user.id).maybeSingle()
    if (me?.role !== 'admin') return json({ error: 'forbidden' }, 403)
  }

  const { data: sources, error: srcErr } = await admin.from('calendar_sources').select('id, url')
  if (srcErr) return json({ error: 'server_error' }, 500)

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())
  const from = israelTimeMs(today, '00:00')
  const to = from + DAYS_AHEAD * 86_400_000
  const lastDay = new Date(to).toISOString().slice(0, 10)

  const busy: { start: number; end: number }[] = []
  let failed = false
  for (const s of sources ?? []) {
    try {
      const res = await fetch(s.url, { signal: AbortSignal.timeout(15_000) })
      const text = res.ok ? await res.text() : ''
      if (!text.trimStart().startsWith('BEGIN:VCALENDAR')) {
        throw new Error(res.ok ? 'not_calendar' : `http_${res.status}`)
      }
      const r = busyTimes(text, from, to)
      busy.push(...r.busy)
      await admin
        .from('calendar_sources')
        .update({
          last_synced_at: new Date().toISOString(),
          last_error: r.unsupported ? `unsupported:${r.unsupported}` : null,
        })
        .eq('id', s.id)
    } catch (err) {
      failed = true
      console.error('[calendar-busy]', s.id, err)
      await admin
        .from('calendar_sources')
        .update({ last_error: String((err as Error)?.message ?? err).slice(0, 200) })
        .eq('id', s.id)
    }
  }
  if (failed) return json({ error: 'fetch_failed' }, 502)

  const [{ data: buffer }, { data: slots, error: slotErr }] = await Promise.all([
    admin.from('settings').select('value').eq('key', 'travel_buffer_min').maybeSingle(),
    admin
      .from('availability')
      .select('id, date, start_time, status, calendar_busy')
      .gte('date', today)
      .lte('date', lastDay)
      .limit(5000),
  ])
  if (slotErr) return json({ error: 'server_error' }, 500)
  const pad = (typeof buffer?.value === 'number' ? buffer.value : 0) * 60_000

  const close: string[] = []
  const reopen: string[] = []
  const flagOn: string[] = []
  const flagOff: string[] = []
  let conflicts = 0
  const now = Date.now()
  for (const s of (slots ?? []) as Slot[]) {
    const start = israelTimeMs(s.date, s.start_time)
    const end = start + LESSON_MIN * 60_000
    if (end <= now) continue
    const overlap = busy.some((b) => b.start - pad < end && b.end + pad > start)
    if (s.status === 'open') {
      if (overlap) close.push(s.id)
      else if (s.calendar_busy) flagOff.push(s.id)
    } else if (s.status === 'blocked') {
      if (s.calendar_busy && !overlap) reopen.push(s.id)
    } else {
      if (overlap) conflicts++
      if (overlap !== s.calendar_busy) (overlap ? flagOn : flagOff).push(s.id)
    }
  }

  const chunks = (ids: string[]) =>
    Array.from({ length: Math.ceil(ids.length / 200) }, (_, i) => ids.slice(i * 200, i * 200 + 200))
  const updates = [
    ...chunks(close).map((ids) =>
      admin.from('availability').update({ status: 'blocked', calendar_busy: true }).in('id', ids).eq('status', 'open'),
    ),
    ...chunks(reopen).map((ids) =>
      admin
        .from('availability')
        .update({ status: 'open', calendar_busy: false })
        .in('id', ids)
        .eq('status', 'blocked')
        .eq('calendar_busy', true),
    ),
    ...chunks(flagOn).map((ids) => admin.from('availability').update({ calendar_busy: true }).in('id', ids)),
    ...chunks(flagOff).map((ids) => admin.from('availability').update({ calendar_busy: false }).in('id', ids)),
  ]
  const results = await Promise.all(updates)
  const bad = results.find((r) => r.error)
  if (bad) {
    console.error('[calendar-busy] update', bad.error?.message)
    return json({ error: 'server_error' }, 500)
  }

  return json({ closed: close.length, reopened: reopen.length, conflicts })
})
