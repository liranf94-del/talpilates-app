// ============================================================================
// טל פילאטיס — get-tal-address (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// מחזיר את הכתובת המדויקת של טל ללקוחה — *רק* למיקומים שבהם יש לה שיעור מאושר.
// service_role (קורא את settings.business_private שאינו נגיש ללקוח דרך RLS),
// עם אימות בשרת:
//   • המשתמש מזוהה מה-JWT.
//   • מחזירים כתובת רק למיקום שבו למשתמש יש booking עם status='approved'.
// אין כתובת ל-pending/declined — בדיוק כמו עיקרון "נחשף רק אחרי אישור".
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

  // מיקומי טל שבהם למשתמש יש שיעור מאושר
  const { data: bks } = await admin
    .from('bookings')
    .select('location_mode')
    .eq('client_id', user.id)
    .eq('status', 'approved')
    .in('location_mode', ['tal_oranit', 'tal_kfar_yona'])

  const locs = new Set((bks ?? []).map((b) => b.location_mode))
  if (locs.size === 0) return json({ addresses: {}, directions: {} }, 200)

  const { data: priv } = await admin
    .from('settings')
    .select('value')
    .eq('key', 'business_private')
    .maybeSingle()
  const v = (priv?.value ?? {}) as {
    oranit_address?: string
    kfar_yona_address?: string
    oranit_directions?: string
    kfar_yona_directions?: string
  }

  const addresses: Record<string, string> = {}
  if (locs.has('tal_oranit') && v.oranit_address) {
    addresses.tal_oranit = v.oranit_address
  }
  if (locs.has('tal_kfar_yona') && v.kfar_yona_address) {
    addresses.tal_kfar_yona = v.kfar_yona_address
  }

  const directions: Record<string, string> = {}
  if (locs.has('tal_oranit') && v.oranit_directions) {
    directions.tal_oranit = v.oranit_directions
  }
  if (locs.has('tal_kfar_yona') && v.kfar_yona_directions) {
    directions.tal_kfar_yona = v.kfar_yona_directions
  }

  return json({ addresses, directions }, 200)
})
