import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { memoGet, memoSet } from '@/lib/memo'
import { addDays } from '@/lib/time'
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
  cancellation_type: 'free' | 'late' | 'admin' | 'rescheduled' | null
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
  /** נסגר בגלל אירוע ביומן Google */
  calendar_busy?: boolean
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

/**
 * נתוני יומן לשבוע [weekStart .. weekStart+6]: הזמנות מאושרות/ממתינות,
 * סלוטים פתוחים, וחסימות חופפות. קריאה ישירה — admin רואה הכל דרך RLS.
 */
export function useAdminCalendar(weekStart: string) {
  const [data, setData] = useState<CalData | null>(() => memoGet(`cal-${weekStart}`))

  // מעבר מהיר בין שבועות: תשובה ישנה לא דורסת שבוע חדש
  const request = useRef(0)

  const load = useCallback(async () => {
    const mine = ++request.current
    const weekEnd = addDays(weekStart, 6)
    const [b, s, bl] = await Promise.all([
      supabase
        .from('bookings')
        .select(
          'id, client_id, date, start_time, location_mode, client_address, notes, status, cancellation_type,' +
            ' client:profiles(full_name, phone), service:services(name, slug, duration_min),' +
            ' usages:punch_card_usages(booking_id)',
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
        .select('id, date, start_time, end_time, allowed_services, status, calendar_busy')
        .in('status', ['open', 'blocked'])
        .gte('date', weekStart)
        .lte('date', weekEnd)
        .order('start_time', { ascending: true }),
      supabase
        .from('availability_blocks')
        .select('start_date, end_date, reason')
        .lte('start_date', weekEnd)
        .gte('end_date', weekStart),
    ])
    const rows = (b.data as unknown as (CalBooking & { usages?: { booking_id: string }[] })[]) ?? []
    const bookings: CalBooking[] = rows.map(({ usages: _u, ...bk }) => bk)

    // אילו שיעורים בשבוע נוצלו מכרטיסייה (completed/no_show/late): לתווית ביומן.
    // מגיע באותה קריאה (embed), בלי סבב נוסף לשרת.
    const deducted = new Set(
      rows
        .filter(
          (bk) =>
            (bk.usages?.length ?? 0) > 0 &&
            (bk.status === 'completed' ||
              bk.status === 'no_show' ||
              (bk.status === 'cancelled' && bk.cancellation_type === 'late')),
        )
        .map((bk) => bk.id),
    )

    if (mine !== request.current) return
    setData(memoSet(`cal-${weekStart}`, {
      bookings,
      slots: (s.data as unknown as CalSlot[]) ?? [],
      blocks: (bl.data as unknown as CalBlock[]) ?? [],
      deductedBookingIds: deducted,
    }))
  }, [weekStart])

  useEffect(() => {
    // שבוע שכבר נטען מוצג מיד; אחרת שלד טעינה
    setData(memoGet(`cal-${weekStart}`))
    load()
  }, [load, weekStart])

  return { data, loading: data === null, reload: load }
}
