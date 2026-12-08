// ============================================================================
// טל פילאטיס — admin-cancel-day (Supabase Edge Function, Deno)
// ----------------------------------------------------------------------------
// ביטול יום שלם. admin בלבד. הביטול עצמו אטומי (admin_cancel_day, 0018);
// אחריו: מייל לכל מתאמנת עם שלוש הצעות למועד חלופי. כישלון מייל לא מבטל כלום.
// מחזירה לכל שיעור שבוטל את הפרטים לטיוטת וואטסאפ.
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { israelTimeMs } from '../_shared/time.ts'
import { sendDayCancelledToClient } from '../_shared/notify.ts'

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

const dateText = (ymd: string) =>
  new Intl.DateTimeFormat('he-IL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date(`${ymd}T12:00:00Z`))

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

  let body: { date?: string; reason?: string | null }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_body' }, 400)
  }
  const date = body.date ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: 'invalid_date' }, 400)
  const reason = (body.reason ?? '').toString().trim().slice(0, 200) || null

  const { data: cancelled, error: cancelErr } = await admin.rpc('admin_cancel_day', {
    p_date: date,
    p_reason: reason,
  })
  if (cancelErr) {
    console.error('[admin-cancel-day]', cancelErr.message)
    return cancelErr.message.includes('invalid_date')
      ? json({ error: 'invalid_date' }, 400)
      : json({ error: 'server_error' }, 500)
  }

  const rows = (cancelled ?? []) as {
    id: string
    client_id: string
    service_id: string
    start_time: string
    location_mode: string
  }[]
  if (rows.length === 0) return json({ cancelled: [] })
  rows.sort((a, b) => a.start_time.localeCompare(b.start_time))

  // מכאן והלאה הביטול כבר בוצע — שגיאות בקריאה לא מחזירות כישלון
  const [{ data: clients }, { data: services }, { data: open }, { data: blocks }] =
    await Promise.all([
      admin
        .from('profiles')
        .select('id, full_name, email, phone')
        .in('id', rows.map((r) => r.client_id)),
      admin.from('services').select('id, name, slug'),
      admin
        .from('availability')
        .select('date, start_time, allowed_services')
        .eq('status', 'open')
        .gt('date', date)
        .order('date')
        .order('start_time')
        .limit(300),
      admin.from('availability_blocks').select('start_date, end_date').gte('end_date', date),
    ])

  const free = (open ?? []).filter(
    (s) =>
      israelTimeMs(s.date, s.start_time) > Date.now() &&
      !(blocks ?? []).some((b) => s.date >= b.start_date && s.date <= b.end_date),
  )
  const appBase = (
    Deno.env.get('CLIENT_APP_URL') ??
    Deno.env.get('APP_ADMIN_URL') ??
    ''
  ).replace(/\/+$/, '')

  const result = []
  for (const [i, r] of rows.entries()) {
    const client = clients?.find((c) => c.id === r.client_id)
    const service = services?.find((s) => s.id === r.service_id)
    const alternatives = free
      .filter(
        (s) => !s.allowed_services?.length || s.allowed_services.includes(service?.slug),
      )
      .slice(0, 3)
      .map((s) => `${dateText(s.date)} בשעה ${s.start_time.slice(0, 5)}`)
    const query = new URLSearchParams()
    if (service?.slug) query.set('service', service.slug)
    if (service?.slug === 'mat') query.set('location', r.location_mode)
    const bookUrl = appBase ? `${appBase}/book?${query}` : ''
    const time = r.start_time.slice(0, 5)

    // Resend מגביל קצב — מרווח קטן בין שליחות
    if (i > 0) await new Promise((done) => setTimeout(done, 600))
    await sendDayCancelledToClient(client?.email ?? '', {
      clientName: client?.full_name ?? '',
      serviceName: service?.name ?? 'שיעור',
      dateText: dateText(date),
      timeText: time,
      bookUrl,
      reason,
      alternatives,
    })

    result.push({
      booking_id: r.id,
      name: client?.full_name ?? 'לקוחה',
      phone: client?.phone ?? null,
      service_slug: service?.slug ?? null,
      location_mode: r.location_mode,
      time,
      alternatives,
    })
  }

  return json({ cancelled: result })
})
