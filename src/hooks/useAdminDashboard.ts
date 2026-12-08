import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { addDays, isBirthday, israelTimeMs, israelToday } from '@/lib/time'
import type { BookingLocation } from '@/lib/types'

export interface DashLesson {
  id: string
  client_id: string
  date: string
  start_time: string
  location_mode: BookingLocation
  client_address: string | null
  notes: string | null
  status: 'approved' | 'completed' | 'no_show' | 'pending'
  client: {
    full_name: string
    phone: string | null
    health_declared_at: string | null
  } | null
  service: { name: string; slug: string; duration_min: number } | null
}

export interface DashCard {
  client_id: string
  service_slug: string | null
  location_mode: string | null
  total: number
  remaining: number
  expires_at: string | null
  status: string
  id: string
  client: { full_name: string; phone: string | null } | null
}

export interface DashClient {
  id: string
  full_name: string
  phone: string | null
}

/** אחרי 90 יום מפסיקים להזכיר */
const ABSENT_DAYS = 14
const ABSENT_MAX_DAYS = 90

export interface DashboardData {
  now: number
  today: DashLesson[]
  next: DashLesson | null
  /** שיעורים מאושרים שהסתיימו וטרם סומנו */
  unmarked: DashLesson[]
  requests: DashLesson[]
  planRequests: number
  charges: { count: number; total: number; clients: number }
  ending: DashCard[]
  expiredWithBalance: number
  cards: DashCard[]
  /** לקוחות עם שיעור בשבוע הקרוב והצהרה חסרה או בת יותר משנה */
  health: DashLesson[]
  openUntil: string | null
  birthdays: DashClient[]
  /** ביקרו בעבר, לא היו 14 יום ואין להן שיעור קדימה */
  absent: (DashClient & { lastVisit: string })[]
  week: { date: string; open: number; taken: number }[]
  /** מתוך המועדים של 7 הימים הקרובים, כמה תפוסים */
  occupancy: { taken: number; total: number }
  /** החודש: תשלומים שהתקבלו + שיעורים בקליניקות */
  income: { total: number; clinics: number; previous: number }
  monthLessons: { done: number; cancelled: number }
  clients: { active: number; new: number }
  debtors: { client_id: string; name: string; total: number }[]
  tomorrow: DashLesson[]
  /** מה לדעת לפני השיעור הבא */
  nextInfo: { injuries: string | null; lastNote: string | null }
  /** תזכורות מעקב שהגיע זמנן */
  followUps: { id: string; note: string | null; client: DashClient | null }[]
  /** "הביאי חברה" ובקשת ביקורת */
  growth: GrowthTodo[]
  /** שיעורים שנקבעו במועד שחופף לאירוע ביומן Google */
  conflicts: { id: string; date: string; start_time: string; client: { full_name: string } | null }[]
  reviewUrl: string | null
}

export interface GrowthTodo {
  kind: 'referral' | 'review'
  client_id: string
  full_name: string
  phone: string | null
  referrer_name: string | null
}

const SELECT =
  'id, client_id, date, start_time, location_mode, client_address, notes, status,' +
  ' client:profiles(full_name, phone, health_declared_at), service:services(name, slug, duration_min)'

export const lessonStart = (l: DashLesson) => israelTimeMs(l.date, l.start_time)
export const lessonEnd = (l: DashLesson) =>
  lessonStart(l) + (l.service?.duration_min ?? 50) * 60_000

/** הכרטיסייה הפעילה שמכסה את השיעור (אותו כלל כמו בשרת). */
export function cardFor(cards: DashCard[], l: DashLesson): DashCard | undefined {
  return cards.find(
    (c) =>
      c.client_id === l.client_id &&
      c.status === 'active' &&
      c.remaining > 0 &&
      (c.service_slug == null || c.service_slug === l.service?.slug) &&
      (c.location_mode == null || c.location_mode === l.location_mode) &&
      (c.expires_at == null || c.expires_at >= l.date),
  )
}

async function fetchDashboard(): Promise<DashboardData> {
  const today = israelToday()
  const now = Date.now()
  const yearAgo = now - 365 * 86_400_000

  const results = await Promise.all([
    // כל המאושרים עד היום (לסימון) וכל מה שקדימה
    supabase.from('bookings').select(SELECT).eq('status', 'approved')
      .order('date').order('start_time'),
    supabase.from('bookings').select(SELECT).eq('date', today)
      .in('status', ['completed', 'no_show']),
    supabase.from('bookings').select(SELECT).eq('status', 'pending').order('date'),
    supabase.from('plan_requests').select('*', { count: 'exact', head: true })
      .eq('status', 'pending'),
    supabase.from('payment_records').select('client_id, amount_ils, client:profiles!payment_records_client_id_fkey(full_name)')
      .eq('status', 'pending'),
    supabase.from('punch_cards')
      .select('id, client_id, service_slug, location_mode, total, remaining, expires_at, status,' +
        ' client:profiles!punch_cards_client_id_fkey(full_name, phone)')
      .in('status', ['active', 'expired']).gt('remaining', 0)
      .order('expires_at', { nullsFirst: false }),
    supabase.from('availability').select('date').in('status', ['open', 'held', 'booked'])
      .gte('date', today).order('date', { ascending: false }).limit(1),
    supabase.from('availability').select('date, start_time, status').in('status', ['open', 'held', 'booked'])
      .gte('date', today).lte('date', addDays(today, 6)),
    supabase.from('bookings')
      .select('client_id, date, client:profiles(id, full_name, phone)')
      .eq('status', 'completed').gte('date', addDays(today, -ABSENT_MAX_DAYS))
      .order('date', { ascending: false }),
  ])
  const failed = results.find((r) => r.error)
  if (failed) throw failed.error
  // נפרד: לפני מיגרציה 0020 העמודה לא קיימת, והדשבורד צריך לעבוד גם אז
  const birthRes = await supabase.from('profiles')
    .select('id, full_name, phone, birth_date')
    .eq('role', 'client').not('birth_date', 'is', null)

  // נפרד: לפני מיגרציה 0022 הטבלה לא קיימת
  const followRes = await supabase.from('follow_ups')
    .select('id, note, client:profiles(id, full_name, phone)')
    .is('done_at', null).lte('due_date', today).order('due_date')

  // נפרד: לפני מיגרציה 0023 הפונקציה לא קיימת
  const [growthRes, reviewRes] = await Promise.all([
    supabase.rpc('growth_todos'),
    supabase.from('settings').select('value').eq('key', 'google_review_url').maybeSingle(),
  ])
  // נפרד: לפני מיגרציה 0024 העמודה לא קיימת
  const conflictRes = await supabase.from('bookings')
    .select('id, date, start_time, client:profiles(full_name), slot:availability!inner(calendar_busy)')
    .eq('status', 'approved').gte('date', today).eq('slot.calendar_busy', true)
    .order('date').order('start_time')
  const reviewValue = (reviewRes.data as { value: unknown } | null)?.value

  const [approvedRes, doneRes, requestsRes, plansRes, chargesRes, cardsRes, lastRes, weekRes, visitsRes] = results
  const approved = (approvedRes.data ?? []) as unknown as DashLesson[]
  const done = (doneRes.data ?? []) as unknown as DashLesson[]
  const charges = (chargesRes.data ?? []) as unknown as {
    client_id: string
    amount_ils: number
    client: { full_name: string } | null
  }[]
  const cards = (cardsRes.data ?? []) as unknown as DashCard[]
  const slots = ((weekRes.data ?? []) as { date: string; start_time: string; status: string }[])
    .filter((s) => israelTimeMs(s.date, s.start_time) > now)
  const open = slots.filter((s) => s.status === 'open')
  const next = approved.find((l) => lessonEnd(l) > now) ?? null

  // נפרד: מידע משלים, כשל כאן לא מפיל את הדשבורד
  const month = `${today.slice(0, 7)}-01`
  const prevMonth = `${addDays(month, -1).slice(0, 7)}-01`
  const monthStart = israelTimeMs(month, '00:00')
  const prevStart = new Date(israelTimeMs(prevMonth, '00:00')).toISOString()
  const [paidRes, clinicRes, monthRes, newRes, intakeRes, noteRes] = await Promise.all([
    supabase.from('payment_records').select('amount_ils, paid_at').eq('status', 'paid').gte('paid_at', prevStart),
    // לפני מיגרציה 0025 הטבלה לא קיימת, ואז אין הכנסות מקליניקות
    supabase.from('clinic_lessons').select('starts_at, lessons, amount_ils').gte('starts_at', prevStart),
    supabase.from('bookings').select('status').in('status', ['completed', 'cancelled'])
      .gte('date', month).lte('date', today),
    supabase.from('profiles').select('*', { count: 'exact', head: true })
      .eq('role', 'client').gte('created_at', new Date(monthStart).toISOString()),
    next
      ? supabase.from('intake_answers').select('injuries').eq('client_id', next.client_id).limit(1)
      : null,
    next
      ? supabase.from('session_notes').select('body').eq('client_id', next.client_id)
          .order('created_at', { ascending: false }).limit(1)
      : null,
  ])
  const sum = (rows: { amount_ils: number }[]) => rows.reduce((t, r) => t + Number(r.amount_ils), 0)
  const paid = (paidRes.data ?? []) as { amount_ils: number; paid_at: string }[]
  const clinic = (clinicRes.data ?? []) as { starts_at: string; lessons: number; amount_ils: number }[]
  const thisMonth = (at: string) => Date.parse(at) >= monthStart
  const clinicNow = clinic.filter((c) => thisMonth(c.starts_at))
  const income = {
    total: sum(paid.filter((p) => thisMonth(p.paid_at))) + sum(clinicNow),
    clinics: sum(clinicNow),
    previous: sum(paid.filter((p) => !thisMonth(p.paid_at))) + sum(clinic.filter((c) => !thisMonth(c.starts_at))),
  }
  const monthRows = (monthRes.data ?? []) as { status: string }[]
  const monthLessons = {
    done: monthRows.filter((r) => r.status === 'completed').length + clinicNow.reduce((t, c) => t + c.lessons, 0),
    cancelled: monthRows.filter((r) => r.status === 'cancelled').length,
  }
  const visits = (visitsRes.data ?? []) as unknown as { client_id: string; date: string }[]
  const clients = {
    active: new Set([
      ...approved.filter((l) => lessonEnd(l) > now).map((l) => l.client_id),
      ...visits.filter((v) => v.date >= addDays(today, -30)).map((v) => v.client_id),
    ]).size,
    new: newRes.count ?? 0,
  }
  const debtors = new Map<string, DashboardData['debtors'][number]>()
  for (const c of charges) {
    const d = debtors.get(c.client_id) ?? { client_id: c.client_id, name: c.client?.full_name ?? 'לקוחה', total: 0 }
    d.total += Number(c.amount_ils)
    debtors.set(c.client_id, d)
  }

  const expired = (c: DashCard) =>
    c.status === 'expired' || (c.expires_at != null && c.expires_at < today)
  const health = new Map<string, DashLesson>()
  for (const l of approved) {
    const declared = l.client?.health_declared_at
    if (
      lessonEnd(l) > now &&
      l.date <= addDays(today, 7) &&
      (!declared || Date.parse(declared) < yearAgo) &&
      !health.has(l.client_id)
    )
      health.set(l.client_id, l)
  }

  // מי שיש לה שיעור קדימה, בקשה פתוחה, או שיעור שעבר וטרם סומן מאז הגבול
  const since = addDays(today, -ABSENT_DAYS)
  const requests = (requestsRes.data ?? []) as unknown as DashLesson[]
  const active = new Set(
    [...approved.filter((l) => l.date >= since), ...requests].map((l) => l.client_id),
  )
  const absent = new Map<string, DashboardData['absent'][number]>()
  for (const v of (visitsRes.data ?? []) as unknown as {
    client_id: string
    date: string
    client: DashClient | null
  }[]) {
    // ממוין מהחדש לישן: הראשון לכל לקוחה הוא הביקור האחרון
    if (active.has(v.client_id) || absent.has(v.client_id) || !v.client) continue
    if (v.date >= since) active.add(v.client_id)
    else absent.set(v.client_id, { ...v.client, lastVisit: v.date })
  }
  const birthdays = ((birthRes.data ?? []) as (DashClient & { birth_date: string })[])
    .filter((p) => isBirthday(p.birth_date, today))

  return {
    now,
    conflicts: (conflictRes.data ?? []) as unknown as DashboardData['conflicts'],
    growth: (growthRes.data ?? []) as GrowthTodo[],
    reviewUrl: typeof reviewValue === 'string' && reviewValue ? reviewValue : null,
    followUps: (followRes.data ?? []) as unknown as DashboardData['followUps'],
    birthdays,
    absent: [...absent.values()],
    today: [...approved.filter((l) => l.date === today), ...done].sort((a, b) =>
      a.start_time.localeCompare(b.start_time),
    ),
    next,
    nextInfo: {
      injuries: (intakeRes?.data?.[0] as { injuries: string | null } | undefined)?.injuries?.trim() || null,
      lastNote: (noteRes?.data?.[0] as { body: string } | undefined)?.body ?? null,
    },
    income,
    monthLessons,
    clients,
    debtors: [...debtors.values()].sort((a, b) => b.total - a.total),
    tomorrow: approved.filter((l) => l.date === addDays(today, 1)),
    occupancy: { taken: slots.length - open.length, total: slots.length },
    unmarked: approved.filter((l) => lessonEnd(l) <= now),
    requests,
    planRequests: plansRes.count ?? 0,
    charges: {
      count: charges.length,
      total: charges.reduce((sum, c) => sum + Number(c.amount_ils), 0),
      clients: new Set(charges.map((c) => c.client_id)).size,
    },
    // מפגש אחרון, או תוקף שמסתיים בשבועיים
    ending: cards.filter(
      (c) =>
        c.status === 'active' &&
        !expired(c) &&
        (c.remaining <= 1 || (c.expires_at != null && c.expires_at <= addDays(today, 14))),
    ),
    expiredWithBalance: cards.filter(expired).length,
    cards,
    health: [...health.values()],
    openUntil: (lastRes.data?.[0] as { date: string } | undefined)?.date ?? null,
    week: Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i)
      return {
        date,
        open: open.filter((s) => s.date === date).length,
        taken: slots.filter((s) => s.date === date && s.status !== 'open').length,
      }
    }),
  }
}

/** נתוני הדשבורד של טל. קריאות ישירות (admin רואה הכל דרך RLS). */
export function useAdminDashboard() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await fetchDashboard())
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    void load()
    // "בעוד X דקות" והשיעור הבא מתעדכנים לבד
    const timer = window.setInterval(() => void load(), 60_000)
    return () => window.clearInterval(timer)
  }, [load])

  return { data, failed, reload: load }
}
