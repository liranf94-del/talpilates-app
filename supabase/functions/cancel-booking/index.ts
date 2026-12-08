// ============================================================================
// טל פילאטיס — cancel-booking (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// לקוחה מבטלת שיעור משלה (approved או pending). service_role + אימות שרת:
//   • המשתמש מזוהה מה-JWT; ההזמנה שייכת לו; הסטטוס approved/pending; השיעור עתידי.
//
// מדיניות ביטולים (24 שעות):
//   • pending → ביטול חינם (היה ממתין בלבד).
//   • approved, 24ש'+ לפני → 'free', fee 0.
//   • approved, פחות מ-24ש' → 'late', fee = amount (השיעור עדיין מחויב במלואו).
// בכל מקרה: booking → cancelled, הסלוט משוחרר (held/booked → open), ונרשמים פרטי
// הביטול כדי שטל תדע אם מגיע חיוב. בלי גבייה/החזר בפועל.
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { israelTimeMs } from '../_shared/time.ts'
import { sendBookingCancelledToAdmin } from '../_shared/notify.ts'
import { recordLessonUsage } from '../_shared/balance.ts'
import { ensureBookingPayment } from '../_shared/payments.ts'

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

  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!jwt) return json({ error: 'unauthorized' }, 401)

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userErr } = await admin.auth.getUser(jwt)
  const user = userData?.user
  if (userErr || !user) return json({ error: 'unauthorized' }, 401)

  let body: { booking_id?: string; note?: string | null }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_body' }, 400)
  }
  if (!body.booking_id) return json({ error: 'missing_booking_id' }, 400)

  const { data: booking } = await admin
    .from('bookings')
    .select(
      'id, status, client_id, availability_id, date, start_time, location_mode, amount,' +
        ' client:profiles(full_name, phone), service:services(name, slug, duration_min)',
    )
    .eq('id', body.booking_id)
    .maybeSingle()
  if (!booking) return json({ error: 'booking_not_found' }, 404)
  if (booking.client_id !== user.id) return json({ error: 'forbidden' }, 403)
  if (booking.status !== 'approved' && booking.status !== 'pending') {
    return json({ error: 'not_cancellable', status: booking.status }, 409)
  }

  // --- מתי מתקיים השיעור (שעון ישראל, כולל קיץ/חורף) ---
  const startMs = israelTimeMs(booking.date, booking.start_time)
  if (startMs <= Date.now()) {
    return json({ error: 'lesson_passed' }, 409)
  }

  // --- מדיניות: חינם מעל 24ש'; pending תמיד חינם ---
  const hoursUntil = (startMs - Date.now()) / 3_600_000
  const isLate = booking.status === 'approved' && hoursUntil < 24
  const cancellationType = isLate ? 'late' : 'free'
  const feeAmount = isLate ? Number(booking.amount ?? 0) : 0
  const nowIso = new Date().toISOString()
  const note = (body.note ?? '').toString().trim().slice(0, 500) || null

  // --- ביטול אטומי (guard על client_id + סטטוס פעיל) ---
  const { data: updated, error: updErr } = await admin
    .from('bookings')
    .update({
      status: 'cancelled',
      cancelled_at: nowIso,
      cancelled_by: 'client',
      cancellation_type: cancellationType,
      cancellation_fee_amount: feeAmount,
      cancellation_note: note,
    })
    .eq('id', booking.id)
    .eq('client_id', user.id)
    .in('status', ['approved', 'pending'])
    .select('id, status, cancellation_type, cancellation_fee_amount')
    .maybeSingle()
  if (updErr || !updated) return json({ error: 'not_cancellable' }, 409)

  // --- שחרור הסלוט (held לבקשה / booked לשיעור) ---
  if (booking.availability_id) {
    await admin
      .from('availability')
      .update({ status: 'open', hold_expires_at: null })
      .eq('id', booking.availability_id)
      .in('status', ['held', 'booked'])
  }

  const svc = booking.service as {
    name?: string
    slug?: string
    duration_min?: number
  } | null

  // ניכוי מכרטיסייה רק בביטול מאוחר (חיוב מלא = שיעור שנוצל). idempotent.
  if (isLate) {
    await recordLessonUsage(admin, {
      bookingId: booking.id,
      clientId: user.id,
      serviceSlug: svc?.slug ?? '',
      locationMode: booking.location_mode,
      usageType: 'late_cancel',
    })

    // פנקס תשלומים: חוב ביטול-מאוחר רק אם לא נוכה מחבילה. לא מפיל את הביטול.
    await ensureBookingPayment(admin, {
      bookingId: booking.id,
      clientId: user.id,
      amount: feeAmount,
      kind: 'late_cancel',
      status: 'pending',
    })
  }

  // --- מייל לטל (כישלון שליחה לא מפיל את הביטול) ---
  const client = booking.client as { full_name?: string; phone?: string } | null
  const pad2 = (n: number) => String(n).padStart(2, '0')
  const [sh, sm] = booking.start_time.split(':').map(Number)
  const endMin = sh * 60 + sm + (svc?.duration_min ?? 50)
  const adminBase = (Deno.env.get('APP_ADMIN_URL') ?? '').replace(/\/+$/, '')
  await sendBookingCancelledToAdmin({
    clientName: client?.full_name ?? 'לקוחה',
    clientPhone: client?.phone ?? '',
    serviceName: svc?.name ?? 'שיעור',
    dateText: new Intl.DateTimeFormat('he-IL', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'Asia/Jerusalem',
    }).format(new Date(`${booking.date}T12:00:00Z`)),
    timeText: `${pad2(sh)}:${pad2(sm)}–${pad2(Math.floor(endMin / 60) % 24)}:${pad2(endMin % 60)}`,
    late: isLate,
    feeAmount,
    adminUrl: adminBase ? `${adminBase}/admin/calendar` : '',
  })

  return json({ booking: updated }, 200)
})
