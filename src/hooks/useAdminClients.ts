import { israelToday } from '@/lib/time'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { memoGet, memoSet } from '@/lib/memo'
import type { BookingStatus, HealthDeclaration } from '@/lib/types'

export interface ClientBooking {
  id: string
  date: string
  start_time: string
  status: BookingStatus
  cancellation_type: 'free' | 'late' | 'admin' | 'rescheduled' | null
  service: { name: string; duration_min: number } | null
}

export interface ClientRow {
  id: string
  full_name: string
  phone: string
  email: string | null
  internal_notes: string | null
  health_declared_at: string | null
  health_declaration: HealthDeclaration | null
  created_at: string
  bookings: ClientBooking[]
  bookingCount: number
  lastBookingDate: string | null
  nextApproved: ClientBooking | null
}


/**
 * רשימת הלקוחות של טל + סטטיסטיקות הזמנה לכל אחת. admin בלבד (RLS: is_admin()
 * רואה את כל ה-profiles וה-bookings). שתי שאילתות, איגוד בצד הלקוח.
 */
export function useAdminClients() {
  const [clients, setClients] = useState<ClientRow[] | null>(() => memoGet('admin-clients'))
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const today = israelToday()
    const [p, b] = await Promise.all([
      supabase
        .from('profiles')
        .select(
          'id, full_name, phone, email, internal_notes, health_declared_at, health_declaration, created_at',
        )
        .eq('role', 'client')
        .order('full_name', { ascending: true }),
      supabase
        .from('bookings')
        .select(
          'id, client_id, date, start_time, status, cancellation_type, service:services(name, duration_min)',
        )
        .order('date', { ascending: false }),
    ])
    if (p.error) {
      setError(p.error.message)
      return
    }

    const byClient = new Map<string, ClientBooking[]>()
    for (const r of (b.data ?? []) as unknown as (ClientBooking & {
      client_id: string
    })[]) {
      const arr = byClient.get(r.client_id) ?? []
      arr.push({
        id: r.id,
        date: r.date,
        start_time: r.start_time,
        status: r.status,
        cancellation_type: r.cancellation_type,
        service: r.service,
      })
      byClient.set(r.client_id, arr)
    }

    const rows: ClientRow[] = (
      (p.data ?? []) as unknown as Omit<
        ClientRow,
        'bookings' | 'bookingCount' | 'lastBookingDate' | 'nextApproved'
      >[]
    ).map((pr) => {
      const bks = byClient.get(pr.id) ?? [] // ממוין date desc
      const nextApproved =
        [...bks]
          .reverse()
          .find((x) => x.status === 'approved' && x.date >= today) ?? null
      return {
        ...pr,
        bookings: bks,
        bookingCount: bks.length,
        lastBookingDate: bks.length ? bks[0].date : null,
        nextApproved,
      }
    })

    setError(null)
    setClients(memoSet('admin-clients', rows))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return { clients, error, loading: clients === null && !error, reload: load }
}
