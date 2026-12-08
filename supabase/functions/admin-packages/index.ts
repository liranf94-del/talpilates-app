// ============================================================================
// טל פילאטיס — admin-packages (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// הקפאת כרטיסייה ושיעור קבוע. admin בלבד. הלוגיקה האטומית ב-SQL (0019).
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

const KNOWN_ERRORS = [
  'card_not_freezable',
  'invalid_range',
  'overlap',
  'freeze_over',
  'recurring_not_found',
]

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

  const { data: me } = await admin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()
  if (me?.role !== 'admin') return json({ error: 'forbidden' }, 403)

  let body: Record<string, string | number | null | undefined>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_body' }, 400)
  }

  const fail = (message: string) => {
    const known = KNOWN_ERRORS.find((k) => message.includes(k))
    if (!known) console.error('[admin-packages]', message)
    return json({ error: known ?? 'server_error' }, known ? 409 : 500)
  }

  if (body.action === 'freeze') {
    const { data, error } = await admin.rpc('freeze_punch_card', {
      p_card: body.card_id,
      p_from: body.from,
      p_to: body.to,
      p_reason: body.reason ?? null,
      p_by: user.id,
    })
    return error ? fail(error.message) : json({ card: data })
  }

  if (body.action === 'unfreeze') {
    const { data, error } = await admin.rpc('unfreeze_punch_card', {
      p_freeze: body.freeze_id,
    })
    return error ? fail(error.message) : json({ card: data })
  }

  if (body.action === 'recurring_create') {
    const weekday = Number(body.weekday)
    const time = String(body.start_time ?? '')
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !/^\d{2}:\d{2}$/.test(time)) {
      return json({ error: 'invalid_time' }, 400)
    }
    const { data: service } = await admin
      .from('services')
      .select('id, slug')
      .eq('id', body.service_id)
      .eq('active', true)
      .maybeSingle()
    if (!service) return json({ error: 'invalid_service' }, 400)

    // מיקום נגזר כמו ב-create-booking
    let location = 'tal_kfar_yona'
    let address: string | null = null
    if (service.slug === 'mat') {
      location = body.location === 'client_home' ? 'client_home' : 'tal_oranit'
      if (location === 'client_home') {
        address = String(body.address ?? '').trim()
        if (!address) return json({ error: 'address_required' }, 400)
      }
    }

    const { data: rule, error: insErr } = await admin
      .from('recurring_bookings')
      .insert({
        client_id: body.client_id,
        service_id: service.id,
        weekday,
        start_time: time,
        location_mode: location,
        client_address: address,
        status: 'active',
        approved_at: new Date().toISOString(),
      })
      .select('id')
      .single()
    if (insErr?.code === '23505') return json({ error: 'already_exists' }, 409)
    if (insErr || !rule) return fail(insErr?.message ?? 'insert')

    // כישלון ביצירה הראשונה לא מבטל את הקבוע; ה-job היומי ינסה שוב
    const { data: booked, error: genErr } = await admin.rpc('generate_recurring_bookings', {
      p_recurring: rule.id,
    })
    if (genErr) console.error('[admin-packages]', genErr.message)
    return json({ id: rule.id, booked: booked ?? 0 }, 201)
  }

  if (body.action === 'recurring_cancel') {
    const { data, error } = await admin.rpc('cancel_recurring_booking', {
      p_recurring: body.recurring_id,
    })
    return error ? fail(error.message) : json({ cancelled: data })
  }

  return json({ error: 'invalid_action' }, 400)
})
