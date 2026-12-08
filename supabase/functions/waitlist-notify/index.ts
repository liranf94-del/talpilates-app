// ============================================================================
// טל פילאטיס — waitlist-notify (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// רצה כל 5 דקות (pg_cron). לכל בקשה פתוחה, לפי סדר ההרשמה: אם יש מועד פתוח
// מתאים שעוד לא הודענו עליו, נשלחים Push ומייל אחד. מי שמזמינה ראשונה מקבלת.
// כך מכוסים כל מקורות השחרור (ביטול, דחייה, פקיעה, החלפה) ומועדים חדשים.
// בלי הודעות בלילה. הרשאה (deploy עם --no-verify-jwt): x-cron-secret.
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { sendWaitlistEmail } from '../_shared/notify.ts'
import { sendPush } from '../_shared/push.ts'
import { israelTimeMs } from '../_shared/time.ts'

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

interface Request_ {
  id: string
  client_id: string
  service_slug: string
  location_mode: string
  date_from: string
  date_to: string
  time_from: string
  time_to: string
  client: {
    full_name: string
    email: string | null
    notify_prefs: { push?: boolean; email?: boolean } | null
  } | null
}

const dayText = (ymd: string) =>
  new Intl.DateTimeFormat('he-IL', {
    weekday: 'long',
    day: 'numeric',
    month: 'numeric',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date(`${ymd}T12:00:00Z`))

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const cronSecret = Deno.env.get('CRON_SECRET')
  if (!supabaseUrl || !serviceRoleKey) return json({ error: 'server_misconfigured' }, 500)
  if (!cronSecret || req.headers.get('x-cron-secret') !== cronSecret) {
    return json({ error: 'unauthorized' }, 401)
  }

  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jerusalem',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(new Date()),
  )
  if (hour < 7 || hour >= 22) return json({ notified: 0, quiet: true })

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())

  const [requests, open, blocks] = await Promise.all([
    admin
      .from('waitlist_requests')
      .select(
        'id, client_id, service_slug, location_mode, date_from, date_to, time_from, time_to,' +
          ' client:profiles(full_name, email, notify_prefs)',
      )
      .eq('status', 'active')
      .gte('date_to', today)
      .order('created_at'),
    admin
      .from('availability')
      .select('id, date, start_time, allowed_services')
      .eq('status', 'open')
      .gte('date', today)
      .order('date')
      .order('start_time')
      .limit(1000),
    admin.from('availability_blocks').select('start_date, end_date').gte('end_date', today),
  ])
  const failed = requests.error ?? open.error ?? blocks.error
  if (failed) {
    console.error('[waitlist]', failed.message)
    return json({ error: 'server_error' }, 500)
  }

  // לפחות שעה מעכשיו, ולא ביום חסום
  const slots = (open.data ?? []).filter(
    (s) =>
      israelTimeMs(s.date, s.start_time) > Date.now() + 3_600_000 &&
      !(blocks.data ?? []).some((b) => s.date >= b.start_date && s.date <= b.end_date),
  )
  const base = Deno.env.get('CLIENT_APP_URL') ?? Deno.env.get('APP_ADMIN_URL')
  const appUrl = base && URL.canParse(base) ? new URL(base).origin : ''

  let notified = 0
  for (const r of (requests.data ?? []) as unknown as Request_[]) {
    const matches = slots.filter(
      (s) =>
        s.date >= r.date_from &&
        s.date <= r.date_to &&
        s.start_time >= r.time_from &&
        s.start_time <= r.time_to &&
        (!s.allowed_services?.length || s.allowed_services.includes(r.service_slug)),
    )
    if (!r.client || matches.length === 0) continue

    // תופסים את המפתחות לפני השליחה; רק מה שחדש נחשב
    const { data: fresh, error: logErr } = await admin
      .from('notification_log')
      .upsert(
        matches.map((s) => ({ key: `waitlist:${r.id}:${s.id}` })),
        { onConflict: 'key', ignoreDuplicates: true },
      )
      .select('key')
    if (logErr || !fresh?.length) continue

    const keys = fresh.map((f) => f.key as string)
    const news = matches.filter((s) => keys.includes(`waitlist:${r.id}:${s.id}`))
    const first = news[0]
    const query = new URLSearchParams({ service: r.service_slug })
    if (r.service_slug === 'mat') query.set('location', r.location_mode)
    query.set('slot', first.id)
    const path = `/book?${query}`
    const text = `${dayText(first.date)} בשעה ${first.start_time.slice(0, 5)}`
    const more = news.length > 1 ? ` (ועוד ${news.length - 1})` : ''

    const prefs = r.client.notify_prefs ?? {}
    let sent = false
    try {
      const pushed =
        prefs.push !== false &&
        (await sendPush(admin, r.client_id, {
          title: 'התפנה מועד',
          body: `${text}${more}. מי שמזמינה ראשונה מקבלת.`,
          url: path,
        })) > 0
      const mailed =
        prefs.email !== false &&
        (await sendWaitlistEmail(r.client.email ?? '', {
          clientName: r.client.full_name.split(' ')[0],
          slotText: `${text}${more}`,
          bookUrl: appUrl ? `${appUrl}${path}` : '',
        }))
      sent = pushed || mailed
    } catch (err) {
      console.error('[waitlist]', r.id, err)
    }
    if (sent) notified++
    else await admin.from('notification_log').delete().in('key', keys)
  }

  return json({ notified })
})
