import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { BookingLocation, ServiceSlug } from '@/lib/types'

export interface CalBooking {
  id: string
  client_id: string
  date: string
  start_time: string
  location_mode: BookingLocation
  client_address: string | null
  notes: string | null
  status: 'approved' | 'pending' | 'cancelled' | 'completed' | 'no_show'
  cancellation_type: 'free' | 'late' | 'admin' | null
  client: { full_name: string; phone: string } | null
  service: { name: string; slug: string; duration_min: number } | null
}

export interface CalSlot {
  id: string
  date: string
  start_time: string
  end_time: string
  allowed_services: ServiceSlug[] | null
  status: string
}

export interface CalBlock {
  start_date: string
  end_date: string
  reason: string | null
}

interface CalData {
  bookings: CalBooking[]
  slots: CalSlot[]
  blocks: CalBlock[]
  deductedBookingIds: Set<string>
}

const pad = (n: number) => String(n).padStart(2, '0')
function ymd(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}
function addDays(s: string, n: number): string {
  const d = new Date(`${s}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return ymd(d)
}

/**
 * נתוני יומן לשבוע [weekStart .. weekStart+6]: הזמנות מאושרות/ממתינות,
 * סלוטים פתוחים, וחסימות חופפות. קריאה ישירה — admin רואה הכל דרך RLS.
 */
export function useAdminCalendar(weekStart: string) {
  const [data, setData] = useState<CalData | null>(null)

  const latest = useRef<symbol | null>(null)
  const load = useCallback(async () => {
    const request = Symbol()
    latest.current = request
    const weekEnd = addDays(weekStart, 6)
    const [b, s, bl] = await Promise.all([
      supabase
        .from('bookings')
        .select(
          'id, client_id, date, start_time, location_mode, client_address, notes, status, cancellation_type,' +
            ' client:profiles(full_name, phone), service:services(name, slug, duration_min)',
        )
        // פעילים + הושלם/אי-הגעה + ביטולים מאוחרים/ע"י-טל (לא מציגים ביטול-חינם)
        .or(
          'status.in.(approved,pending,completed,no_show),and(status.eq.cancelled,cancellation_type.in.(late,admin))',
        )
        .gte('date', weekStart)
        .lte('date', weekEnd)
        .order('start_time', { ascending: true }),
      supabase
        .from('availability')
        .select('id, date, start_time, end_time, allowed_services, status')
        .eq('status', 'open')
        .gte('date', weekStart)
        .lte('date', weekEnd)
        .order('start_time', { ascending: true }),
      supabase
        .from('availability_blocks')
        .select('start_date, end_date, reason')
        .lte('start_date', weekEnd)
        .gte('end_date', weekStart),
    ])
    const bookings = (b.data as unknown as CalBooking[]) ?? []

    // אילו שיעורים בשבוע נוצלו מכרטיסייה (completed/no_show/late) — לתווית ביומן
    const terminalIds = bookings
      .filter(
        (bk) =>
          bk.status === 'completed' ||
          bk.status === 'no_show' ||
          (bk.status === 'cancelled' && bk.cancellation_type === 'late'),
      )
      .map((bk) => bk.id)
    const deducted = new Set<string>()
    if (terminalIds.length > 0) {
      const { data: u } = await supabase
        .from('punch_card_usages')
        .select('booking_id')
        .in('booking_id', terminalIds)
      for (const row of (u ?? []) as { booking_id: string }[])
        deducted.add(row.booking_id)
    }

    if (latest.current !== request) return
    setData({
      bookings,
      slots: (s.data as unknown as CalSlot[]) ?? [],
      blocks: (bl.data as unknown as CalBlock[]) ?? [],
      deductedBookingIds: deducted,
    })
  }, [weekStart])

  useEffect(() => {
    setData(null)
    void load()
    return () => { latest.current = null }
  }, [load])

  return { data, loading: data === null, reload: load }
}
