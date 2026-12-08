import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { BookingLocation, BookingStatus, ServiceSlug } from '@/lib/types'

/** הזמנה כפי שטל רואה אותה בלוח — עם שם/טלפון הלקוחה ושם השירות. */
export interface AdminBooking {
  id: string
  availability_id: string | null
  date: string
  start_time: string
  location_mode: BookingLocation
  client_address: string | null
  notes: string | null
  status: BookingStatus
  amount: number
  created_at: string
  client: { full_name: string; phone: string } | null
  service: { name: string; slug: ServiceSlug; duration_min: number } | null
}

const SELECT =
  'id, availability_id, date, start_time, location_mode, client_address, notes, status, amount, created_at,' +
  ' client:profiles(full_name, phone), service:services(name, slug, duration_min)'

/**
 * בקשות ממתינות (status='pending') לאישור/דחייה של טל.
 * הקריאה ישירה מה-DB — RLS מתיר ל-admin לראות הכל (is_admin()).
 */
export function useAdminBookings() {
  const [bookings, setBookings] = useState<AdminBooking[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('bookings')
      .select(SELECT)
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
    if (error) {
      setError(error.message)
      return
    }
    setError(null)
    setBookings((data as unknown as AdminBooking[]) ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return {
    bookings,
    error,
    loading: bookings === null && !error,
    reload: load,
  }
}

/** מספר בקשות השיעור הממתינות (לתג ההתראות). */
export function usePendingRequestCount(enabled: boolean): number {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let active = true
    supabase
      .from('bookings')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending')
      .then(({ count }) => {
        if (active) setCount(count ?? 0)
      })
    return () => {
      active = false
    }
  }, [enabled])
  return count
}
