// ============================================================================
// טל פילאטיס — generate-availability (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// "יצירת זמינות לחודש הקרוב": יוצר סלוטים בטבלת availability מתוך התבנית
// השבועית (availability_rules) ל-30 הימים הקרובים. admin בלבד (service_role).
//
// כללים:
//   • לא משכפל סלוטים קיימים (לפי date+start_time).
//   • לא נוגע בסלוטים booked/held — רק מוסיף חדשים שלא קיימים.
//   • מדלג על תאריכים חסומים (availability_blocks).
//   • סלוטים נוצרים פתוחים (status='open').
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const DAYS_AHEAD = 30

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

const pad = (n: number) => String(n).padStart(2, '0')
/** "HH:MM:SS" → דקות מחצות. */
function toMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
/** דקות → "HH:MM:SS". */
function toTime(min: number): string {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}:00`
}
/** Date → "YYYY-MM-DD" (UTC, יציב לתאריך-קלנדרי). */
function ymd(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

interface Rule {
  weekday: number
  start_time: string
  end_time: string
  slot_minutes: number
  allowed_services: string[] | null
  active: boolean
}
interface Block {
  start_date: string
  end_date: string
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: 'server_misconfigured' }, 500)
  }

  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!jwt) return json({ error: 'unauthorized' }, 401)

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userErr } = await admin.auth.getUser(jwt)
  const user = userData?.user
  if (userErr || !user) return json({ error: 'unauthorized' }, 401)

  // אימות admin בשרת
  const { data: me } = await admin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()
  if (me?.role !== 'admin') return json({ error: 'forbidden' }, 403)

  // --- טווח התאריכים: מחר עד +30 יום (מבוסס תאריך-קלנדרי בישראל) ---
  const todayIsrael = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
  }).format(new Date()) // YYYY-MM-DD
  const startDate = new Date(`${todayIsrael}T00:00:00Z`)
  startDate.setUTCDate(startDate.getUTCDate() + 1) // מתחילים ממחר
  const endDate = new Date(startDate)
  endDate.setUTCDate(endDate.getUTCDate() + DAYS_AHEAD - 1)
  const startStr = ymd(startDate)
  const endStr = ymd(endDate)

  // --- קריאת תבנית, חסימות, וסלוטים קיימים בטווח ---
  const [{ data: rulesData }, { data: blocksData }, { data: existing }] =
    await Promise.all([
      admin.from('availability_rules').select('*').eq('active', true),
      admin
        .from('availability_blocks')
        .select('start_date, end_date')
        .gte('end_date', startStr),
      admin
        .from('availability')
        .select('date, start_time')
        .gte('date', startStr)
        .lte('date', endStr),
    ])

  const rules = (rulesData ?? []) as Rule[]
  const blocks = (blocksData ?? []) as Block[]
  if (rules.length === 0) {
    return json({ created: 0, message: 'no_active_rules' }, 200)
  }

  // קבוצת מפתחות קיימים (date|HH:MM:SS) — למניעת כפילויות, כולל booked/held
  const taken = new Set<string>(
    (existing ?? []).map((s) => `${s.date}|${s.start_time}`),
  )

  function isBlocked(dateStr: string): boolean {
    return blocks.some((b) => dateStr >= b.start_date && dateStr <= b.end_date)
  }

  // --- בניית הסלוטים החדשים ---
  const rows: Array<{
    date: string
    start_time: string
    end_time: string
    allowed_services: string[] | null
    status: string
  }> = []
  let skippedExisting = 0
  let skippedBlocked = 0

  for (let i = 0; i < DAYS_AHEAD; i++) {
    const d = new Date(startDate)
    d.setUTCDate(d.getUTCDate() + i)
    const dateStr = ymd(d)
    const blocked = isBlocked(dateStr)
    const weekday = d.getUTCDay() // יציב לתאריך-קלנדרי

    for (const rule of rules) {
      if (rule.weekday !== weekday) continue
      const windowEnd = toMinutes(rule.end_time)
      const step = rule.slot_minutes
      for (
        let start = toMinutes(rule.start_time);
        start + step <= windowEnd;
        start += step
      ) {
        if (blocked) {
          skippedBlocked++ // היה נוצר אלמלא החסימה
          continue
        }
        const startTime = toTime(start)
        const key = `${dateStr}|${startTime}`
        if (taken.has(key)) {
          skippedExisting++ // כבר קיים (כולל booked/held) — לא משכפלים
          continue
        }
        taken.add(key)
        rows.push({
          date: dateStr,
          start_time: startTime,
          end_time: toTime(start + step),
          allowed_services: rule.allowed_services,
          status: 'open',
        })
      }
    }
  }

  const summary = {
    created: rows.length,
    skipped_existing: skippedExisting,
    skipped_blocked: skippedBlocked,
  }

  if (rows.length === 0) return json(summary, 200)

  const { error: insErr } = await admin.from('availability').insert(rows)
  if (insErr) return json({ error: 'insert_failed' }, 500)

  // שיעורים קבועים תופסים את המועדים החדשים לפני שאחרים רואים אותם
  const { error: recErr } = await admin.rpc('generate_recurring_bookings')
  if (recErr) console.error('[generate-availability] recurring', recErr.message)

  return json(summary, 201)
})
