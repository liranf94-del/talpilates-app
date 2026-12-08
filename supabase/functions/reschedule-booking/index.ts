// ============================================================================
// טל פילאטיס — reschedule-booking (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// מתאמנת מחליפה מועד לשיעור שלה. ההחלפה עצמה אטומית (reschedule_booking, 0021):
// בעלות, 24 שעות, ומועד פנוי נבדקים שם. אחריה: מייל לטל ולמתאמנת ו-Push לטל.
// כישלון בהתראות לא מבטל את ההחלפה.
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { sendRescheduledEmails } from '../_shared/notify.ts'
import { sendPush } from '../_shared/push.ts'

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

const ERRORS: Record<string, number> = {
  booking_not_found: 404,
  not_reschedulable: 409,
  lesson_passed: 409,
  too_late: 409,
  slot_taken: 409,
  service_not_allowed: 400,
}

const LOCATIONS: Record<string, string> = {
  tal_kfar_yona: 'אצל טל בכפר יונה',
  tal_oranit: 'אצל טל באורנית',
  client_home: 'אצלך בבית',
}

const whenText = (b: { date: string; start_time: string }) =>
  `${new Intl.DateTimeFormat('he-IL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date(`${b.date}T12:00:00Z`))} בשעה ${b.start_time.slice(0, 5)}`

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

  let body: { booking_id?: string; availability_id?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_body' }, 400)
  }
  if (!body.booking_id || !body.availability_id) {
    return json({ error: 'missing_fields' }, 400)
  }

  // המועד הקודם, לטקסט ההודעות
  const { data: old } = await admin
    .from('bookings')
    .select('date, start_time')
    .eq('id', body.booking_id)
    .eq('client_id', user.id)
    .maybeSingle()
  if (!old) return json({ error: 'booking_not_found' }, 404)

  const { data: booking, error } = await admin.rpc('reschedule_booking', {
    p_booking: body.booking_id,
    p_slot: body.availability_id,
    p_client: user.id,
  })
  if (error || !booking) {
    const code = Object.keys(ERRORS).find((c) => error?.message.includes(c))
    if (!code) console.error('[reschedule-booking]', error?.message)
    return code ? json({ error: code }, ERRORS[code]) : json({ error: 'server_error' }, 500)
  }

  try {
    const [{ data: profile }, { data: service }, { data: admins }] = await Promise.all([
      admin.from('profiles').select('full_name, phone, email').eq('id', user.id).maybeSingle(),
      admin.from('services').select('name').eq('id', booking.service_id).maybeSingle(),
      admin.from('profiles').select('id').eq('role', 'admin'),
    ])
    const appBase = (
      Deno.env.get('CLIENT_APP_URL') ??
      Deno.env.get('APP_ADMIN_URL') ??
      ''
    ).replace(/\/+$/, '')
    const adminBase = (Deno.env.get('APP_ADMIN_URL') ?? '').replace(/\/+$/, '')
    await sendRescheduledEmails(profile?.email ?? '', {
      clientName: profile?.full_name ?? 'מתאמנת',
      clientPhone: profile?.phone ?? '',
      serviceName: service?.name ?? 'שיעור',
      oldText: whenText(old),
      newText: whenText(booking),
      locationText: LOCATIONS[booking.location_mode] ?? '',
      myLessonsUrl: appBase ? `${appBase}/my` : '',
      adminUrl: adminBase ? `${adminBase}/admin/calendar` : '',
    })
    for (const a of admins ?? []) {
      await sendPush(admin, a.id as string, {
        title: 'שיעור הוזז',
        body: `${profile?.full_name ?? 'מתאמנת'}: ${whenText(booking)}`,
        url: '/admin/calendar',
      })
    }
  } catch (err) {
    console.error('[reschedule-booking] התראות', err)
  }

  return json({ booking: { id: booking.id, status: booking.status } })
})
