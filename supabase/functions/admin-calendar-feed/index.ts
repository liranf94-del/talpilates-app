// ============================================================================
// טל פילאטיס — admin-calendar-feed (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// קובץ ICS פרטי של כל השיעורים, שטל מוסיפה פעם אחת ליומן של האייפון.
// הרשאה (deploy עם --no-verify-jwt): ?token= מול calendar_feed_tokens.
// החלפת הטוקן בהגדרות מבטלת את הקישור הישן.
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { israelTimeMs } from '../_shared/time.ts'

const PLACE: Record<string, string> = {
  tal_oranit: 'אורנית',
  tal_kfar_yona: 'כפר יונה',
  client_home: 'בית הלקוחה',
  consult: 'ייעוץ',
}

interface Row {
  id: string
  date: string
  start_time: string
  location_mode: string
  client_address: string | null
  client: { full_name: string; phone: string | null } | null
  service: { name: string; duration_min: number } | null
}

const esc = (s: string) =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n|\r/g, '\\n')

/** שורת ICS עד 75 בתים, בלי לחתוך תו עברי באמצע */
function fold(line: string): string {
  const encoder = new TextEncoder()
  let out = ''
  let size = 0
  for (const ch of line) {
    const n = encoder.encode(ch).length
    if (size + n > 74) {
      out += '\r\n '
      size = 1
    }
    out += ch
    size += n
  }
  return out
}

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '')

Deno.serve(async (req: Request) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response('method not allowed', { status: 405 })
  }
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) return new Response('server error', { status: 500 })

  const token = new URL(req.url).searchParams.get('token') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new Response('unauthorized', { status: 401 })

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const known = await admin.from('calendar_feed_tokens').select('token').eq('token', token).maybeSingle()
  if (known.error) return new Response('server error', { status: 500 })
  if (!known.data) return new Response('unauthorized', { status: 401 })

  const from = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)
  const [bookings, priv] = await Promise.all([
    admin
      .from('bookings')
      .select(
        'id, date, start_time, location_mode, client_address,' +
          ' client:profiles(full_name, phone), service:services(name, duration_min)',
      )
      .in('status', ['approved', 'completed'])
      .gte('date', from)
      .order('date')
      .limit(1000),
    admin.from('settings').select('value').eq('key', 'business_private').maybeSingle(),
  ])
  // תשובה חלקית הייתה מוחקת אירועים מהיומן, לכן שגיאה
  if (bookings.error || priv.error) return new Response('server error', { status: 500 })
  const addresses = (priv.data?.value ?? {}) as { oranit_address?: string; kfar_yona_address?: string }

  const location = (b: Row) =>
    (b.location_mode === 'client_home'
      ? b.client_address
      : b.location_mode === 'tal_oranit'
        ? addresses.oranit_address
        : b.location_mode === 'tal_kfar_yona'
          ? addresses.kfar_yona_address
          : null) || PLACE[b.location_mode] || ''

  const now = stamp(Date.now())
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tal Pilates//Booking//HE',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:טל פילאטיס',
    'X-PUBLISHED-TTL:PT1H',
  ]
  for (const b of bookings.data as unknown as Row[]) {
    const start = israelTimeMs(b.date, b.start_time)
    const title = [b.client?.full_name ?? 'לקוחה', b.service?.name, PLACE[b.location_mode]]
      .filter(Boolean)
      .join(' · ')
    lines.push(
      'BEGIN:VEVENT',
      `UID:${b.id}@talpilates-app`,
      `DTSTAMP:${now}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(start + (b.service?.duration_min ?? 50) * 60_000)}`,
      `SUMMARY:${esc(title)}`,
      `LOCATION:${esc(location(b))}`,
      ...(b.client?.phone ? [`DESCRIPTION:${esc(b.client.phone)}`] : []),
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')

  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, no-store' },
  })
})
