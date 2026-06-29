// ============================================================================
// טל פילאטיס — decide-booking (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// טל מאשרת/דוחה בקשת שיעור. service_role בלבד (עוקף RLS), עם אימות admin בשרת.
//   • אישור:  booking → approved + approved_at,  availability → booked
//   • דחייה:  booking → declined,                availability → open (משוחרר)
// אין תשלום/חשבונית/יומן/התראות כאן — רק שינוי הסטטוס.
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
  sendBookingApprovedEmail,
  sendBookingDeclinedEmail,
} from '../_shared/notify.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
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

  // --- אימות המשתמש מה-JWT ---
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!jwt) return json({ error: 'unauthorized' }, 401)

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userErr } = await admin.auth.getUser(jwt)
  const user = userData?.user
  if (userErr || !user) return json({ error: 'unauthorized' }, 401)

  // --- אימות הרשאת admin בשרת (לא סומכים על הדפדפן) ---
  const { data: me } = await admin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()
  if (me?.role !== 'admin') return json({ error: 'forbidden' }, 403)

  // --- קלט ---
  let body: { booking_id?: string; decision?: 'approved' | 'declined' }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_body' }, 400)
  }
  const { booking_id, decision } = body
  if (!booking_id) return json({ error: 'missing_booking_id' }, 400)
  if (decision !== 'approved' && decision !== 'declined') {
    return json({ error: 'invalid_decision' }, 400)
  }

  // --- ההזמנה חייבת להתקיים ולהיות ממתינה ---
  const { data: booking } = await admin
    .from('bookings')
    .select(
      'id, status, availability_id, location_mode, client_address, date, start_time,' +
        ' client:profiles(full_name, email), service:services(name, duration_min)',
    )
    .eq('id', booking_id)
    .maybeSingle()
  if (!booking) return json({ error: 'booking_not_found' }, 404)
  if (booking.status !== 'pending') {
    return json({ error: 'already_decided', status: booking.status }, 409)
  }

  // --- עדכון ההזמנה (guard על pending => אטומי, מונע הכרעה כפולה) ---
  const patch =
    decision === 'approved'
      ? { status: 'approved', approved_at: new Date().toISOString() }
      : { status: 'declined' }

  const { data: updated, error: updErr } = await admin
    .from('bookings')
    .update(patch)
    .eq('id', booking.id)
    .eq('status', 'pending')
    .select('id, status, approved_at, availability_id')
    .maybeSingle()
  if (updErr || !updated) return json({ error: 'already_decided' }, 409)

  // --- שחרור/תפיסה של הסלוט בהתאם להחלטה ---
  if (booking.availability_id) {
    await admin
      .from('availability')
      .update(
        decision === 'approved'
          ? { status: 'booked' }
          : { status: 'open', hold_expires_at: null },
      )
      .eq('id', booking.availability_id)
  }

  // --- מייל ללקוחה (אחרי שה-DB עודכן; כישלון מייל לא מפיל את ההכרעה) ---
  const client = booking.client as { full_name?: string; email?: string } | null
  const svc = booking.service as { name?: string; duration_min?: number } | null
  const pad2 = (n: number) => String(n).padStart(2, '0')
  const [sh, sm] = booking.start_time.split(':').map(Number)
  const endMin = sh * 60 + sm + (svc?.duration_min ?? 50)
  const dateText = new Intl.DateTimeFormat('he-IL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date(`${booking.date}T12:00:00Z`))
  const timeText = `${pad2(sh)}:${pad2(sm)}–${pad2(Math.floor(endMin / 60) % 24)}:${pad2(endMin % 60)}`
  const clientEmail = client?.email ?? ''
  const clientName = client?.full_name ?? ''
  const serviceName = svc?.name ?? 'שיעור'
  const clientBase = (
    Deno.env.get('CLIENT_APP_URL') ??
    Deno.env.get('APP_ADMIN_URL') ??
    ''
  ).replace(/\/+$/, '')
  const LOC: Record<string, string> = {
    tal_kfar_yona: 'אצל טל בכפר יונה',
    tal_oranit: 'אצל טל באורנית',
    client_home: 'אצלך בבית',
    consult: 'ייעוץ ראשוני',
  }

  if (decision === 'approved') {
    // כתובת מדויקת נחשפת *רק* לאחר אישור — אותו מודל פרטיות כמו get-tal-address
    let exactAddress = ''
    if (booking.location_mode === 'client_home') {
      exactAddress = booking.client_address ?? ''
    } else if (
      booking.location_mode === 'tal_oranit' ||
      booking.location_mode === 'tal_kfar_yona'
    ) {
      const { data: priv } = await admin
        .from('settings')
        .select('value')
        .eq('key', 'business_private')
        .maybeSingle()
      const v = (priv?.value ?? {}) as {
        oranit_address?: string
        kfar_yona_address?: string
      }
      exactAddress =
        (booking.location_mode === 'tal_oranit'
          ? v.oranit_address
          : v.kfar_yona_address) ?? ''
    }
    const label = LOC[booking.location_mode] ?? ''
    await sendBookingApprovedEmail(clientEmail, {
      clientName,
      serviceName,
      dateText,
      timeText,
      locationText: exactAddress ? `${label} · ${exactAddress}` : label,
      myLessonsUrl: clientBase ? `${clientBase}/my` : '',
    })
  } else {
    await sendBookingDeclinedEmail(clientEmail, {
      clientName,
      serviceName,
      dateText,
      timeText,
      bookUrl: clientBase ? `${clientBase}/book` : '',
    })
  }

  return json({ booking: updated }, 200)
})
