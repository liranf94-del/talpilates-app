import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { memoGet, memoSet } from '@/lib/memo'
import type { BookingLocation, BookingStatus, ServiceSlug } from '@/lib/types'

export interface MyBooking {
  id: string
  date: string
  start_time: string
  location_mode: BookingLocation
  client_address: string | null
  notes: string | null
  status: BookingStatus
  amount: number
  created_at: string
  cancellation_type: 'free' | 'late' | 'admin' | 'rescheduled' | null
  cancellation_fee_amount: number | null
  service: { slug: ServiceSlug; name: string; duration_min: number } | null
}

/**
 * ההזמנות של הלקוחה המחוברת בלבד. RLS (bookings_select_own) מחזיר רק את
 * השורות של auth.uid() — אין צורך לסנן בצד הלקוח.
 */
export function useMyBookings() {
  const [bookings, setBookings] = useState<MyBooking[] | null>(() => memoGet('my-bookings'))
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('bookings')
      .select(
        'id, date, start_time, location_mode, client_address, notes, status, amount, created_at,' +
          ' cancellation_type, cancellation_fee_amount, service:services(slug, name, duration_min)',
      )
      .order('date', { ascending: false })
      .order('start_time', { ascending: true })
    if (error) {
      setError(error.message)
      return
    }
    setError(null)
    setBookings(memoSet('my-bookings', (data as unknown as MyBooking[]) ?? []))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return { bookings, error, loading: bookings === null && !error, reload: load }
}
