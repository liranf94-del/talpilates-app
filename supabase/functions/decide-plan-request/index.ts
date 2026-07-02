// ============================================================================
// טל פילאטיס — decide-plan-request (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// טל מאשרת/דוחה בקשת חבילה/מנוי. service_role בלבד, עם אימות admin בשרת.
//   • אישור (אחרי שהתשלום סודר ידנית מול הלקוחה):
//       1) "תפיסת" הבקשה אטומית: pending → approved (מונע הכרעה כפולה)
//       2) יצירת punch_card לפי המסלול (אם יש lessons_count)
//       3) קישור punch_card_id לבקשה
//     idempotent: קריאה חוזרת על בקשה מאושרת מחזירה אותה כמות שהיא,
//     בלי ליצור חבילה נוספת.
//   • דחייה: pending → declined + סיבה (רשות).
// אין תשלום אונליין / חשבונית / התראות — רק ההכרעה ויצירת היתרה.
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { ensurePlanRequestPayment } from '../_shared/payments.ts'
import type { PaymentMethod } from '../_shared/payments.ts'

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

function israelToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
  }).format(new Date())
}

function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  const pad = (x: number) => String(x).padStart(2, '0')
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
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
  let body: {
    request_id?: string
    decision?: 'approved' | 'declined'
    decline_reason?: string | null
    // "שולם?" מגיליון האישור: bit/cash/bank_transfer = שולם; not_yet = ממתין
    paid_method?: PaymentMethod | 'not_yet' | null
  }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_body' }, 400)
  }
  const { request_id, decision } = body
  if (!request_id) return json({ error: 'missing_request_id' }, 400)
  if (decision !== 'approved' && decision !== 'declined') {
    return json({ error: 'invalid_decision' }, 400)
  }

  // --- הבקשה חייבת להתקיים ---
  const { data: request } = await admin
    .from('plan_requests')
    .select('*, plan:plans(*)')
    .eq('id', request_id)
    .maybeSingle()
  if (!request) return json({ error: 'request_not_found' }, 404)

  // idempotency: אותה הכרעה פעמיים → מחזירים את המצב הקיים בלי לגעת בכלום
  if (request.status === decision) return json({ request }, 200)
  if (request.status !== 'pending') {
    return json({ error: 'already_decided', status: request.status }, 409)
  }

  const decidedFields = {
    decided_by: user.id,
    decided_at: new Date().toISOString(),
  }

  // --- דחייה ---
  if (decision === 'declined') {
    const { data: updated, error: updErr } = await admin
      .from('plan_requests')
      .update({
        status: 'declined',
        decline_reason: body.decline_reason?.trim() || null,
        ...decidedFields,
      })
      .eq('id', request.id)
      .eq('status', 'pending') // guard אטומי
      .select('*, plan:plans(*)')
      .maybeSingle()
    if (updErr || !updated) return json({ error: 'already_decided' }, 409)
    return json({ request: updated }, 200)
  }

  // --- אישור: קודם "תופסים" את הבקשה אטומית, ורק אז יוצרים חבילה ---
  const { data: claimed, error: claimErr } = await admin
    .from('plan_requests')
    .update({ status: 'approved', ...decidedFields })
    .eq('id', request.id)
    .eq('status', 'pending') // guard: רק תהליך אחד ינצח
    .select('id')
    .maybeSingle()
  if (claimErr || !claimed) return json({ error: 'already_decided' }, 409)

  const plan = request.plan as {
    id: string
    plan_type: string
    price_ils: number | null
    service_slug: string | null
    location_mode: string | null
    lessons_count: number | null
    validity_days: number | null
  } | null

  // יצירת punch_card רק כשיש מספר שיעורים (מסלול "בתיאום" נשאר ידני)
  let punchCardId: string | null = null
  if (plan && plan.lessons_count && plan.lessons_count >= 1) {
    const purchased = israelToday()
    const { data: card, error: cardErr } = await admin
      .from('punch_cards')
      .insert({
        client_id: request.client_id,
        plan_id: plan.id,
        service_slug: plan.service_slug,
        location_mode: plan.location_mode,
        total: plan.lessons_count,
        remaining: plan.lessons_count,
        purchased_at: purchased,
        expires_at:
          plan.validity_days != null
            ? addDays(purchased, plan.validity_days)
            : null,
        status: 'active',
        created_by: user.id,
      })
      .select('id')
      .single()

    if (cardErr || !card) {
      // יצירת החבילה נכשלה — משחררים את הבקשה חזרה ל-pending כדי לא
      // להשאיר אישור בלי יתרה.
      await admin
        .from('plan_requests')
        .update({ status: 'pending', decided_by: null, decided_at: null })
        .eq('id', request.id)
      return json({ error: 'punch_card_create_failed' }, 500)
    }
    punchCardId = card.id
  }

  const { data: final } = await admin
    .from('plan_requests')
    .update({ punch_card_id: punchCardId })
    .eq('id', request.id)
    .select('*, plan:plans(*)')
    .maybeSingle()

  // פנקס תשלומים: רישום רכישת החבילה/המנוי לפי "שולם?" מגיליון האישור
  // (ברירת מחדל: שולם בביט). מסלול "בתיאום" (מחיר null) — לא נרשם. לא מפיל.
  if (plan) {
    const paidMethod = body.paid_method ?? 'bit'
    await ensurePlanRequestPayment(admin, {
      planRequestId: request.id,
      clientId: request.client_id,
      amount: plan.price_ils,
      kind: plan.plan_type === 'package' ? 'package' : 'membership',
      status: paidMethod === 'not_yet' ? 'pending' : 'paid',
      method: paidMethod === 'not_yet' ? null : paidMethod,
      punchCardId,
      createdBy: user.id,
    })
  }

  return json({ request: final, punch_card_id: punchCardId }, 200)
})
