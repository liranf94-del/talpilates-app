// ============================================================================
// טל פילאטיס — send-reminders (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// רצה כל שעה (pg_cron). לפי שעון ישראל:
//   • 07:00–10:00: תזכורת בבוקר השיעור (אם טל הפעילה), ו"יום הולדת" לטל.
//   • 18:00–21:00: תזכורת ערב לפני (אם מופעל), וחידוש כרטיסייה במפגש אחרון.
// כל הודעה נשלחת פעם אחת (notification_log). אם שום ערוץ לא הצליח, משוחררת
// וננסה שוב בשעה הבאה באותו חלון.
// הרשאה (deploy עם --no-verify-jwt): x-cron-secret, או JWT של admin.
// action:'test' — כל משתמשת מחוברת, התראת בדיקה למכשירים שלה בלבד.
// ============================================================================
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { sendCardRenewalEmail, sendLessonReminderEmail } from '../_shared/notify.ts'
import { sendPush } from '../_shared/push.ts'
import { israelTimeMs } from '../_shared/time.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

const LOCATIONS: Record<string, string> = {
  tal_kfar_yona: 'אצל טל בכפר יונה',
  tal_oranit: 'אצל טל באורנית',
  client_home: 'אצלך בבית',
}

interface Client {
  full_name: string
  email: string | null
  notify_prefs: { push?: boolean; email?: boolean } | null
}

const firstName = (name: string | undefined) => name?.split(' ')[0] ?? ''

/** "YYYY-MM-DD" ושעה לפי ישראל */
function israelNow(): { today: string; hour: number } {
  const now = new Date()
  return {
    today: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(now),
    hour: Number(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jerusalem',
        hour: '2-digit',
        hourCycle: 'h23',
      }).format(now),
    ),
  }
}

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** מי שנולדה ב-29.2 חוגגת ב-28.2 בשנה רגילה */
function isBirthday(birth: string, today: string): boolean {
  const md = birth.slice(5)
  if (md === today.slice(5)) return true
  return md === '02-29' && today.slice(5) === '02-28' && addDays(today, 1).slice(5) === '03-01'
}

/** תופס את המפתח, שולח, ומשחרר אם לא יצא כלום. */
async function once(
  admin: SupabaseClient,
  key: string,
  send: () => Promise<boolean>,
): Promise<boolean> {
  const { error } = await admin.from('notification_log').insert({ key })
  if (error) return false // כבר נשלח (או שהלוג לא זמין: עדיף לא לשלוח כפול)
  let ok = false
  try {
    ok = await send()
  } catch (err) {
    console.error('[reminders]', key, err)
  }
  if (!ok) await admin.from('notification_log').delete().eq('key', key)
  return ok
}

async function lessonReminders(
  admin: SupabaseClient,
  kind: 'evening' | 'morning',
  date: string,
  appUrl: string,
): Promise<number> {
  const { data, error } = await admin
    .from('bookings')
    .select(
      'id, client_id, date, start_time, location_mode,' +
        ' client:profiles(full_name, email, notify_prefs), service:services(name)',
    )
    .eq('status', 'approved')
    .eq('date', date)
  if (error) throw error

  let count = 0
  for (const b of (data ?? []) as unknown as {
    id: string
    client_id: string
    date: string
    start_time: string
    location_mode: string
    client: Client | null
    service: { name: string } | null
  }[]) {
    if (!b.client || israelTimeMs(b.date, b.start_time) <= Date.now()) continue
    const time = b.start_time.slice(0, 5)
    const when = kind === 'evening' ? 'מחר' : 'היום'
    const serviceName = b.service?.name ?? 'שיעור פילאטיס'
    const place = LOCATIONS[b.location_mode] ?? ''
    const sent = await once(admin, `${kind}:${b.id}`, async () => {
      const prefs = b.client!.notify_prefs ?? {}
      const pushed =
        prefs.push !== false &&
        (await sendPush(admin, b.client_id, {
          title: `${when} ב-${time}`,
          body: `${serviceName} ${place}`.trim(),
          url: '/my',
        })) > 0
      const mailed =
        prefs.email !== false &&
        (await sendLessonReminderEmail(b.client!.email ?? '', {
          clientName: firstName(b.client!.full_name),
          serviceName,
          when,
          dateText: b.date.split('-').reverse().join('.'),
          timeText: time,
          locationText: place,
          myLessonsUrl: appUrl ? `${appUrl}/my` : '',
        }))
      return pushed || mailed
    })
    if (sent) count++
  }
  return count
}

async function renewalReminders(
  admin: SupabaseClient,
  today: string,
  appUrl: string,
): Promise<number> {
  const { data, error } = await admin
    .from('punch_cards')
    .select(
      'id, client_id, expires_at,' +
        ' client:profiles!punch_cards_client_id_fkey(full_name, email, notify_prefs)',
    )
    .eq('status', 'active')
    .eq('remaining', 1)
    .gt('total', 1)
  if (error) throw error

  let count = 0
  for (const c of (data ?? []) as unknown as {
    id: string
    client_id: string
    expires_at: string | null
    client: Client | null
  }[]) {
    if (!c.client || (c.expires_at && c.expires_at < today)) continue
    const sent = await once(admin, `renew:${c.id}`, async () => {
      const prefs = c.client!.notify_prefs ?? {}
      const pushed =
        prefs.push !== false &&
        (await sendPush(admin, c.client_id, {
          title: 'נשאר מפגש אחד בכרטיסייה',
          body: 'אפשר לחדש כבר עכשיו.',
          url: '/package',
        })) > 0
      const mailed =
        prefs.email !== false &&
        (await sendCardRenewalEmail(c.client!.email ?? '', {
          clientName: firstName(c.client!.full_name),
          packageUrl: appUrl ? `${appUrl}/package` : '',
        }))
      return pushed || mailed
    })
    if (sent) count++
  }
  return count
}

/** לטל בלבד: מי חוגגת היום. את הברכה היא שולחת בעצמה מהדשבורד. */
async function birthdayNotice(admin: SupabaseClient, today: string): Promise<number> {
  const { data, error } = await admin
    .from('profiles')
    .select('full_name, birth_date')
    .eq('role', 'client')
    .not('birth_date', 'is', null)
  if (error) throw error
  const names = (data ?? [])
    .filter((p) => isBirthday(p.birth_date as string, today))
    .map((p) => firstName(p.full_name as string))
  if (!names.length) return 0

  const { data: admins } = await admin.from('profiles').select('id').eq('role', 'admin')
  let count = 0
  for (const a of admins ?? []) {
    const sent = await once(admin, `birthday:${today}:${a.id}`, async () =>
      (await sendPush(admin, a.id as string, {
        title: 'יום הולדת היום 🎂',
        body: names.join(', '),
        url: '/admin',
      })) > 0,
    )
    if (sent) count++
  }
  return count
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) return json({ error: 'server_misconfigured' }, 500)
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const body = (await req.json().catch(() => ({}))) as { action?: string }
  const cronSecret = Deno.env.get('CRON_SECRET')
  const isCron = Boolean(cronSecret) && req.headers.get('x-cron-secret') === cronSecret

  let userId: string | null = null
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!isCron && jwt) {
    const { data } = await admin.auth.getUser(jwt)
    userId = data?.user?.id ?? null
  }

  if (body.action === 'test') {
    if (!userId) return json({ error: 'unauthorized' }, 401)
    const sent = await sendPush(admin, userId, {
      title: 'ההתראות פועלות',
      body: 'כך תיראה תזכורת מטל פילאטיס.',
      url: '/',
    })
    return json({ sent })
  }

  if (!isCron) {
    const { data: me } = userId
      ? await admin.from('profiles').select('role').eq('id', userId).maybeSingle()
      : { data: null }
    if (me?.role !== 'admin') return json({ error: 'unauthorized' }, 401)
  }

  const { data: row } = await admin
    .from('settings')
    .select('value')
    .eq('key', 'reminders')
    .maybeSingle()
  const config = (row?.value ?? {}) as { evening?: boolean; morning?: boolean }
  // קישורים במייל: רק ה-origin של כתובת האפליקציה
  const base = Deno.env.get('CLIENT_APP_URL') ?? Deno.env.get('APP_ADMIN_URL')
  const appUrl = base && URL.canParse(base) ? new URL(base).origin : ''

  const { today, hour } = israelNow()
  const result = { lessons: 0, renewals: 0, birthdays: 0 }
  try {
    if (hour >= 7 && hour < 10) {
      if (config.morning === true)
        result.lessons = await lessonReminders(admin, 'morning', today, appUrl)
      result.birthdays = await birthdayNotice(admin, today)
    }
    if (hour >= 18 && hour < 21) {
      if (config.evening !== false)
        result.lessons = await lessonReminders(admin, 'evening', addDays(today, 1), appUrl)
      result.renewals = await renewalReminders(admin, today, appUrl)
    }
  } catch (err) {
    console.error('[reminders] נכשל:', err)
    return json({ error: 'reminders_failed' }, 500)
  }
  return json(result)
})
