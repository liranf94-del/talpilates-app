// ============================================================================
// טל פילאטיס — create-booking (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// מודל "הזמנה מיידית": שיעור רגיל מתוך זמינות שפורסמה נקבע מיד —
//   booking.status='approved', availability.status='booked', בלי אישור.
// שירות מיוחד (services.requires_approval=true, כרגע שיקומי) נשמר כ-pending +
// availability 'held', לתיאום טלפוני/אישור ידני של טל.
//
// אבטחה: service_role בלבד (RLS חוסם INSERT ל-bookings ללקוח). client_id/amount/
// status/location נגזרים בשרת — לא מהדפדפן. נעילת סלוט אטומית מונעת הזמנה כפולה.
// אין רשומות תשלום.
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { israelTimeMs } from '../_shared/time.ts'
import {
  sendBookingConfirmedToAdmin,
  sendBookingConfirmedToClient,
  sendNewBookingEmail,
} from '../_shared/notify.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type BookingLocation = 'tal_kfar_yona' | 'tal_oranit' | 'client_home' | 'consult'

const LOC: Record<string, string> = {
  tal_kfar_yona: 'אצל טל בכפר יונה',
  tal_oranit: 'אצל טל באורנית',
  client_home: 'אצלך בבית',
  consult: 'ייעוץ ראשוני',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function todayInIsrael(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
  }).format(new Date())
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

  let body: {
    serviceId?: string
    availabilityId?: string
    location?: BookingLocation
    address?: string | null
    notes?: string | null
  }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_body' }, 400)
  }
  const { serviceId, availabilityId } = body
  if (!serviceId || !availabilityId) {
    return json({ error: 'missing_fields' }, 400)
  }

  // --- פרופיל + שירות ---
  const { data: profile } = await admin
    .from('profiles')
    .select('id, full_name, phone, email')
    .eq('id', user.id)
    .maybeSingle()
  if (!profile) return json({ error: 'no_profile' }, 400)

  const { data: service } = await admin
    .from('services')
    .select('id, slug, name, base_price, duration_min, requires_approval, active')
    .eq('id', serviceId)
    .eq('active', true)
    .maybeSingle()
  if (!service) return json({ error: 'invalid_service' }, 400)

  // --- גזירת/אימות מיקום בשרת ---
  let location: BookingLocation
  let address: string | null = null
  if (service.slug === 'equipment' || service.slug === 'rehab') {
    location = 'tal_kfar_yona'
  } else {
    if (body.location === 'tal_oranit') {
      location = 'tal_oranit'
    } else if (body.location === 'client_home') {
      location = 'client_home'
      address = (body.address ?? '').trim()
      if (!address) return json({ error: 'address_required' }, 400)
    } else {
      return json({ error: 'invalid_location' }, 400)
    }
  }

  // --- הסלוט: קיים, פתוח, עתידי, מתיר את השירות ---
  const { data: slot } = await admin
    .from('availability')
    .select('id, date, start_time, status, allowed_services')
    .eq('id', availabilityId)
    .maybeSingle()
  if (!slot) return json({ error: 'invalid_slot' }, 400)
  if (slot.status !== 'open') return json({ error: 'slot_taken' }, 409)
  if (slot.date < todayInIsrael()) return json({ error: 'slot_past' }, 400)
  const allowed = slot.allowed_services as string[] | null
  if (allowed && allowed.length > 0 && !allowed.includes(service.slug)) {
    return json({ error: 'service_not_allowed_for_slot' }, 400)
  }

  // --- סכום (שרת) ---
  const { data: pricingRow } = await admin
    .from('settings')
    .select('value')
    .eq('key', 'pricing')
    .maybeSingle()
  const pricing = (pricingRow?.value ?? {}) as { home_surcharge?: number }
  const basePrice = service.base_price == null ? 0 : Number(service.base_price)
  const amount =
    basePrice +
    (location === 'client_home' ? Number(pricing.home_surcharge ?? 0) : 0)

  const requiresApproval = service.requires_approval === true

  // --- decide_deadline (רק לבקשה מיוחדת) ---
  const { data: policyRow } = await admin
    .from('settings')
    .select('value')
    .eq('key', 'policy')
    .maybeSingle()
  const policy = (policyRow?.value ?? {}) as {
    decide_window_hours?: number
    min_hours_before_class?: number
  }
  const slotStart = israelTimeMs(slot.date, slot.start_time)
  const decideDeadline = new Date(
    Math.min(
      Date.now() + Number(policy.decide_window_hours ?? 72) * 3_600_000,
      slotStart - Number(policy.min_hours_before_class ?? 6) * 3_600_000,
    ),
  ).toISOString()

  // --- נעילת הסלוט אטומית: רגיל → booked, מיוחד → held ---
  const newSlotStatus = requiresApproval ? 'held' : 'booked'
  const { data: locked } = await admin
    .from('availability')
    .update({
      status: newSlotStatus,
      hold_expires_at: requiresApproval ? decideDeadline : null,
    })
    .eq('id', slot.id)
    .eq('status', 'open') // אטומי — מונע הזמנה כפולה
    .select('id')
    .maybeSingle()
  if (!locked) return json({ error: 'slot_taken' }, 409)

  // --- יצירת ההזמנה ---
  const notes = (body.notes ?? '').toString().trim().slice(0, 1000) || null
  const nowIso = new Date().toISOString()
  const { data: booking, error: insErr } = await admin
    .from('bookings')
    .insert({
      client_id: user.id,
      service_id: service.id,
      availability_id: slot.id,
      date: slot.date,
      start_time: slot.start_time,
      location_mode: location,
      client_address: address,
      notes,
      status: requiresApproval ? 'pending' : 'approved',
      amount,
      approved_at: requiresApproval ? null : nowIso,
      decide_deadline: requiresApproval ? decideDeadline : null,
    })
    .select('id, status')
    .single()

  if (insErr || !booking) {
    await admin
      .from('availability')
      .update({ status: 'open', hold_expires_at: null })
      .eq('id', slot.id)
      .eq('status', newSlotStatus) // לא לפתוח מועד שנחסם בינתיים (ביטול יום)
    return json({ error: 'server_error' }, 500)
  }

  // --- מיילים (אחרי כתיבה מוצלחת; כישלון מייל לא מפיל את ההזמנה) ---
  const pad2 = (n: number) => String(n).padStart(2, '0')
  const [sh, sm] = slot.start_time.split(':').map(Number)
  const endMin = sh * 60 + sm + (service.duration_min ?? 50)
  const dateText = new Intl.DateTimeFormat('he-IL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date(`${slot.date}T12:00:00Z`))
  const timeText = `${pad2(sh)}:${pad2(sm)}–${pad2(Math.floor(endMin / 60) % 24)}:${pad2(endMin % 60)}`
  const locationText = address ? `${LOC[location]} · ${address}` : LOC[location]
  const adminBase = (Deno.env.get('APP_ADMIN_URL') ?? '').replace(/\/+$/, '')
  const clientBase = (
    Deno.env.get('CLIENT_APP_URL') ??
    Deno.env.get('APP_ADMIN_URL') ??
    ''
  ).replace(/\/+$/, '')

  if (requiresApproval) {
    await sendNewBookingEmail({
      clientName: profile.full_name ?? 'לקוחה',
      clientPhone: profile.phone ?? '',
      serviceName: service.name,
      dateText,
      timeText,
      locationText,
      notes,
      adminUrl: adminBase ? `${adminBase}/admin/requests` : '',
    })
  } else {
    await sendBookingConfirmedToAdmin({
      clientName: profile.full_name ?? 'לקוחה',
      clientPhone: profile.phone ?? '',
      serviceName: service.name,
      dateText,
      timeText,
      locationText,
      notes,
      adminUrl: adminBase ? `${adminBase}/admin/calendar` : '',
    })
    await sendBookingConfirmedToClient(profile.email ?? '', {
      clientName: profile.full_name ?? '',
      serviceName: service.name,
      dateText,
      timeText,
      locationText,
      myLessonsUrl: clientBase ? `${clientBase}/my` : '',
    })
  }

  return json({ id: booking.id, status: booking.status }, 201)
})
