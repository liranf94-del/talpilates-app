import { useCallback, useEffect, useState } from 'react'
import { israelClock } from '@/lib/format'
import { supabase } from '@/lib/supabase'

export interface NextBooking {
  date: string
  start_time: string
  location_mode: string
  client: { full_name: string; phone: string | null } | null
  service: { name: string; duration_min: number } | null
}

export interface DashboardData {
  todayCount: number
  weekCount: number
  recentCount: number // הזמנות חדשות (7 ימים אחרונים)
  specialPendingCount: number // בקשות מיוחדות (שיקומי וכו')
  planPendingCount: number // בקשות חבילה/מנוי ממתינות
  pendingPaymentCount: number
  pendingPaymentTotal: number | null
  activeAnnouncementCount: number // הודעות שמוצגות כרגע ללקוחות
  nextBooking: NextBooking | null
}

const pad = (n: number) => String(n).padStart(2, '0')
function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** סיכומים ללוח הבית של טל. קריאות ישירות (admin רואה הכל דרך RLS). */
export function useAdminDashboard() {
  const [data, setData] = useState<DashboardData | null>(null)

  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    setFailed(false)
    const { date: today, time: now } = israelClock()
    const weekEnd = addDays(today, 6)
    const recentSince = new Date(Date.now() - 7 * 86_400_000).toISOString()

    const [todayLessons, weekLessons, recent, special, planReqs, anns, next, payments] =
      await Promise.all([
        supabase
          .from('bookings')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'approved')
          .eq('date', today),
        supabase
          .from('bookings')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'approved')
          .gte('date', today)
          .lte('date', weekEnd),
        supabase
          .from('bookings')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'approved')
          .gte('created_at', recentSince),
        supabase
          .from('bookings')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'pending'),
        supabase
          .from('plan_requests')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'pending'),
        supabase
          .from('announcements')
          .select('*', { count: 'exact', head: true })
          .eq('active', true)
          .lte('starts_on', today)
          .gte('ends_on', today),
        supabase
          .from('bookings')
          .select(
            'date, start_time, location_mode, client:profiles(full_name, phone), service:services(name, duration_min)',
          )
          .eq('status', 'approved')
          .or(`date.gt.${today},and(date.eq.${today},start_time.gt.${now})`)
          .order('date', { ascending: true })
          .order('start_time', { ascending: true })
          .limit(1)
          .maybeSingle(),
        supabase.from('payment_records')
          .select('amount_ils', { count: 'exact' })
          .eq('status', 'pending'),
      ])

    if ([todayLessons, weekLessons, recent, special, planReqs, anns, next, payments].some(result => result.error)) {
      setFailed(true)
      return
    }

    // PostgREST may cap the returned rows. Only display a sum for a complete result.
    const amounts = payments.data ?? []
    setData({
      pendingPaymentCount: payments.count ?? amounts.length,
      pendingPaymentTotal: payments.count === amounts.length
        ? amounts.reduce((total, payment) => total + Number(payment.amount_ils), 0)
        : null,
      todayCount: todayLessons.count ?? 0,
      weekCount: weekLessons.count ?? 0,
      recentCount: recent.count ?? 0,
      specialPendingCount: special.count ?? 0,
      planPendingCount: planReqs.count ?? 0,
      activeAnnouncementCount: anns.count ?? 0,
      nextBooking: (next.data as unknown as NextBooking) ?? null,
    })
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return { data, loading: data === null && !failed, failed, reload: load }
}
