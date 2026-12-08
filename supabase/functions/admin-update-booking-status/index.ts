// ============================================================================
// טל פילאטיס — admin-update-booking-status (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// טל מנהלת את מחזור חיי השיעור מהיומן: הושלם / אי-הגעה / ביטול ע"י טל.
// service_role + אימות admin בשרת. רק שיעור `approved` ניתן לעדכון; לא נוגעים
// ב-declined/cancelled/expired/completed/no_show.
//
// complete    → status='completed', completed_at (availability נשאר booked)
// no_show     → status='no_show',  no_show_at   (availability נשאר booked)
// admin_cancel→ status='cancelled', cancelled_by='admin', cancellation_type='admin',
//               fee 0; אם השיעור עתידי והסלוט booked → משוחרר ל-open. מייל ללקוחה.
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { israelTimeMs } from '../_shared/time.ts'
import { sendBookingCancelledByAdminToClient } from '../_shared/notify.ts'
import { recordLessonUsage } from '../_shared/balance.ts'
import { ensureBookingPayment } from '../_shared/payments.ts'
import type { PaymentMethod } from '../_shared/payments.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type Action = 'complete' | 'no_show' | 'admin_cancel'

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

  // אימות admin בשרת
  const { data: me } = await admin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()
  if (me?.role !== 'admin') return json({ error: 'forbidden' }, 403)

  let body: {
    booking_id?: string
    action?: Action
    note?: string | null
    // "שולם?" מגיליון סימון-כהושלם: bit/cash/bank_transfer = שולם; not_yet = ממתין
    paid_method?: PaymentMethod | 'not_yet' | null
  }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_body' }, 400)
  }
  const { booking_id, action } = body
  if (!booking_id) return json({ error: 'missing_booking_id' }, 400)
  if (action !== 'complete' && action !== 'no_show' && action !== 'admin_cancel') {
    return json({ error: 'invalid_action' }, 400)
  }

  // רק שיעור approved ניתן לעדכון
  const { data: booking } = await admin
    .from('bookings')
    .select(
      'id, status, availability_id, date, start_time, client_id, location_mode, amount,' +
        ' client:profiles(full_name, email), service:services(name, slug, duration_min)',
    )
    .eq('id', booking_id)
    .maybeSingle()
  if (!booking) return json({ error: 'booking_not_found' }, 404)
  if (booking.status !== 'approved') {
    return json({ error: 'invalid_transition', status: booking.status }, 409)
  }

  const nowIso = new Date().toISOString()
  const note = (body.note ?? '').toString().trim().slice(0, 500) || null

  const patch: Record<string, unknown> = { admin_action_note: note }
  if (action === 'complete') {
    patch.status = 'completed'
    patch.completed_at = nowIso
  } else if (action === 'no_show') {
    patch.status = 'no_show'
    patch.no_show_at = nowIso
  } else {
    patch.status = 'cancelled'
    patch.cancelled_by = 'admin'
    patch.cancelled_at = nowIso
    patch.cancellation_type = 'admin'
    patch.cancellation_fee_amount = 0
  }

  const { data: updated, error: updErr } = await admin
    .from('bookings')
    .update(patch)
    .eq('id', booking.id)
    .eq('status', 'approved') // guard => אטומי, לא משנה סטטוסים אחרים
    .select('id, status')
    .maybeSingle()
  if (updErr || !updated) return json({ error: 'invalid_transition' }, 409)

  // ביטול ע"י טל: שחרור הסלוט אם השיעור עתידי והיה booked
  if (action === 'admin_cancel' && booking.availability_id) {
    const startMs = israelTimeMs(booking.date, booking.start_time)
    if (startMs > Date.now()) {
      await admin
        .from('availability')
        .update({ status: 'open', hold_expires_at: null })
        .eq('id', booking.availability_id)
        .eq('status', 'booked')
    }
  }

  // ניכוי מכרטיסייה: הושלם/אי-הגעה נספרים כשיעור שנוצל (idempotent; לא מפיל)
  if (action === 'complete' || action === 'no_show') {
    const svc = booking.service as { slug?: string } | null
    await recordLessonUsage(admin, {
      bookingId: booking.id,
      clientId: booking.client_id,
      serviceSlug: svc?.slug ?? '',
      locationMode: booking.location_mode,
      usageType: action === 'complete' ? 'completed' : 'no_show',
    })

    // פנקס תשלומים: רק אם לא נוכה מחבילה. כישלון לא מפיל את הפעולה.
    //   הושלם → לפי "שולם?" מהגיליון (ברירת מחדל: שולם בביט);
    //   אי-הגעה → חוב ממתין (טל יכולה לוותר מהמסך תשלומים).
    const paidMethod = body.paid_method ?? 'bit'
    await ensureBookingPayment(admin, {
      bookingId: booking.id,
      clientId: booking.client_id,
      amount: Number(booking.amount ?? 0),
      kind: action === 'complete' ? 'lesson' : 'no_show',
      status:
        action === 'no_show' || paidMethod === 'not_yet' ? 'pending' : 'paid',
      method: paidMethod === 'not_yet' ? null : paidMethod,
      createdBy: user.id,
    })
  }

  // מייל ללקוחה רק על ביטול ע"י טל (לא על הושלם/אי-הגעה)
  if (action === 'admin_cancel') {
    const client = booking.client as {
      full_name?: string
      email?: string
    } | null
    const svc = booking.service as {
      name?: string
      duration_min?: number
    } | null
    const pad2 = (n: number) => String(n).padStart(2, '0')
    const [sh, sm] = booking.start_time.split(':').map(Number)
    const endMin = sh * 60 + sm + (svc?.duration_min ?? 50)
    const clientBase = (
      Deno.env.get('CLIENT_APP_URL') ??
      Deno.env.get('APP_ADMIN_URL') ??
      ''
    ).replace(/\/+$/, '')
    await sendBookingCancelledByAdminToClient(client?.email ?? '', {
      clientName: client?.full_name ?? '',
      serviceName: svc?.name ?? 'שיעור',
      dateText: new Intl.DateTimeFormat('he-IL', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone: 'Asia/Jerusalem',
      }).format(new Date(`${booking.date}T12:00:00Z`)),
      timeText: `${pad2(sh)}:${pad2(sm)}–${pad2(Math.floor(endMin / 60) % 24)}:${pad2(endMin % 60)}`,
      bookUrl: clientBase ? `${clientBase}/book` : '',
    })
  }

  // תוצאה לתצוגה (toast): נוכה מפגש / נרשם תשלום. קריאה בלבד.
  const { data: used } = await admin
    .from('punch_card_usages')
    .select('punch_card_id')
    .eq('booking_id', booking.id)
    .is('restored_at', null)
    .maybeSingle()
  const { data: card } = used
    ? await admin
        .from('punch_cards')
        .select('id, remaining, total')
        .eq('id', used.punch_card_id)
        .maybeSingle()
    : { data: null }
  const { data: payment } = await admin
    .from('payment_records')
    .select('status, amount_ils')
    .eq('booking_id', booking.id)
    .maybeSingle()

  return json(
    { booking: updated, usage: { deducted: Boolean(used) }, card, payment },
    200,
  )
})
