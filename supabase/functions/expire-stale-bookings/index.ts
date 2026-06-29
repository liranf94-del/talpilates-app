// ============================================================================
// טל פילאטיס — expire-stale-bookings (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// משחרר בקשות pending תקועות: אם עבר להן decide_deadline (או, אם אין, חלון
// ברירת מחדל של 48ש' מ-created_at) → booking 'expired' + availability 'open'.
//
// בטיחות / idempotency:
//   • מעדכן רק bookings שעדיין `pending` (guard), ורק slots שעדיין `held`.
//   • לא נוגע ב-approved/declined/cancelled/expired.
//   • הרצה חוזרת לא שוברת כלום (אין מה לעדכן בפעם השנייה).
//
// הרשאה (deploy עם --no-verify-jwt):
//   • header `x-cron-secret` שתואם ל-env CRON_SECRET, או
//   • Authorization Bearer של admin מחובר.
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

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

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // --- הרשאה: סוד cron או admin מחובר ---
  let authorized = false
  const cronSecret = Deno.env.get('CRON_SECRET')
  const provided = req.headers.get('x-cron-secret') ?? ''
  if (cronSecret && provided && provided === cronSecret) {
    authorized = true
  } else {
    const jwt = (req.headers.get('Authorization') ?? '').replace(
      /^Bearer\s+/i,
      '',
    )
    if (jwt) {
      const { data: userData } = await admin.auth.getUser(jwt)
      if (userData?.user) {
        const { data: me } = await admin
          .from('profiles')
          .select('role')
          .eq('id', userData.user.id)
          .maybeSingle()
        if (me?.role === 'admin') authorized = true
      }
    }
  }
  if (!authorized) return json({ error: 'unauthorized' }, 401)

  // --- חלון פקיעה: decide_deadline, או fallback של 48ש' מ-created_at ---
  const { data: policyRow } = await admin
    .from('settings')
    .select('value')
    .eq('key', 'policy')
    .maybeSingle()
  const policy = (policyRow?.value ?? {}) as { expire_pending_hours?: number }
  const fallbackHours = Number(policy.expire_pending_hours ?? 48)
  const nowIso = new Date().toISOString()
  const fallbackIso = new Date(
    Date.now() - fallbackHours * 3_600_000,
  ).toISOString()

  // --- מועמדות: pending שעבר זמנן ---
  const { data: stale, error: selErr } = await admin
    .from('bookings')
    .select('id')
    .eq('status', 'pending')
    .or(
      `decide_deadline.lt.${nowIso},and(decide_deadline.is.null,created_at.lt.${fallbackIso})`,
    )
  if (selErr) return json({ error: 'select_failed' }, 500)

  const ids = (stale ?? []).map((b) => b.id)
  if (ids.length === 0) {
    return json(
      { expired_count: 0, released_slots_count: 0, skipped_count: 0 },
      200,
    )
  }

  // --- פקיעה (guard pending => idempotent) ---
  const { data: expired } = await admin
    .from('bookings')
    .update({ status: 'expired', expired_at: nowIso })
    .in('id', ids)
    .eq('status', 'pending')
    .select('id, availability_id')
  const expiredCount = expired?.length ?? 0

  // --- שחרור הסלוטים שלהן (רק אם עדיין held) ---
  const slotIds = (expired ?? [])
    .map((b) => b.availability_id)
    .filter((x): x is string => Boolean(x))
  let released = 0
  if (slotIds.length > 0) {
    const { data: rel } = await admin
      .from('availability')
      .update({ status: 'open', hold_expires_at: null })
      .in('id', slotIds)
      .eq('status', 'held')
      .select('id')
    released = rel?.length ?? 0
  }

  return json(
    {
      expired_count: expiredCount,
      released_slots_count: released,
      skipped_count: ids.length - expiredCount,
    },
    201,
  )
})
