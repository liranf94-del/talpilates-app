// ============================================================================
// טל פילאטיס — restore-punch-card-usage (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// תיקון ניהולי: טל מחזירה שיעור שנוכה בטעות חזרה ליתרת הכרטיסייה.
// service_role + אימות admin בשרת.
//
// כללים:
//   • ה-usage קיים ועדיין לא הוחזר (restored_at is null) — אחרת 409.
//   • מסמנים restored_at/restored_by/restore_reason (guard אטומי מונע החזרה כפולה).
//   • remaining += 1, אך לא מעבר ל-total.
//   • אם הכרטיסייה היתה used_up ואינה פגה → חוזרת ל-active. פגה → נשארת כפי שהיא.
// בלי תשלום/החזר כספי.
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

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

  let body: { usage_id?: string; reason?: string | null }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_body' }, 400)
  }
  if (!body.usage_id) return json({ error: 'missing_usage_id' }, 400)
  const reason = (body.reason ?? '').toString().trim().slice(0, 500) || null

  // ה-usage חייב להתקיים
  const { data: usage } = await admin
    .from('punch_card_usages')
    .select('id, punch_card_id, restored_at')
    .eq('id', body.usage_id)
    .maybeSingle()
  if (!usage) return json({ error: 'usage_not_found' }, 404)
  if (usage.restored_at) return json({ error: 'already_restored' }, 409)

  // סימון ההחזרה — guard אטומי (restored_at null) מונע החזרה כפולה במרוץ
  const nowIso = new Date().toISOString()
  const { data: marked } = await admin
    .from('punch_card_usages')
    .update({ restored_at: nowIso, restored_by: user.id, restore_reason: reason })
    .eq('id', usage.id)
    .is('restored_at', null)
    .select('id, restored_at')
    .maybeSingle()
  if (!marked) return json({ error: 'already_restored' }, 409)

  // החזרת שיעור לכרטיסייה (לא מעבר ל-total)
  const { data: card } = await admin
    .from('punch_cards')
    .select('id, total, remaining, status, expires_at')
    .eq('id', usage.punch_card_id)
    .maybeSingle()

  let updatedCard = card
  if (card) {
    const newRemaining = Math.min(
      Number(card.total),
      Number(card.remaining) + 1,
    )
    const notExpired =
      card.expires_at == null || card.expires_at >= israelToday()
    const newStatus =
      card.status === 'used_up' && notExpired ? 'active' : card.status

    const { data: cardAfter } = await admin
      .from('punch_cards')
      .update({ remaining: newRemaining, status: newStatus })
      .eq('id', card.id)
      .select('id, total, remaining, status, expires_at')
      .maybeSingle()
    updatedCard = cardAfter ?? card
  }

  return json({ usage: marked, card: updatedCard }, 200)
})
