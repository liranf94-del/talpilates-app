import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { israelToday } from '@/lib/time'
import type { BookingLocation, BookingStatus, HealthDeclaration } from '@/lib/types'

export interface ClientLesson {
  id: string
  date: string
  start_time: string
  status: BookingStatus
  cancellation_type: 'free' | 'late' | 'admin' | 'rescheduled' | null
  location_mode: BookingLocation
  service: { name: string; duration_min: number } | null
}

export interface ClientProfile {
  id: string
  full_name: string
  phone: string
  email: string | null
  internal_notes: string | null
  health_declared_at: string | null
  health_declaration: HealthDeclaration | null
  created_at: string
  birth_date: string | null
}

export interface ClientData {
  profile: ClientProfile
  /** מהחדש לישן */
  lessons: ClientLesson[]
  upcoming: ClientLesson[]
  completed: number
  debt: number
  /** הכרטיסייה הפעילה עם הכי הרבה יתרה */
  card: { total: number; remaining: number; expires_at: string | null } | null
}

/** כל מה שצריך לעמוד לקוחה אחת. admin בלבד (RLS). */
export function useAdminClient(id: string) {
  const [data, setData] = useState<ClientData | null>(null)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    const [p, b, pay, cards] = await Promise.all([
      supabase
        .from('profiles')
        .select(
          'id, full_name, phone, email, internal_notes, health_declared_at, health_declaration, created_at, birth_date',
        )
        .eq('id', id)
        .maybeSingle(),
      supabase
        .from('bookings')
        .select('id, date, start_time, status, cancellation_type, location_mode, service:services(name, duration_min)')
        .eq('client_id', id)
        .order('date', { ascending: false })
        .order('start_time', { ascending: false }),
      supabase.from('payment_records').select('amount_ils').eq('client_id', id).eq('status', 'pending'),
      supabase
        .from('punch_cards')
        .select('total, remaining, expires_at')
        .eq('client_id', id)
        .eq('status', 'active')
        .gt('remaining', 0)
        .order('remaining', { ascending: false })
        .limit(1),
    ])
    if (p.error || b.error || !p.data) {
      setError(true)
      return
    }
    const today = israelToday()
    const lessons = (b.data ?? []) as unknown as ClientLesson[]
    setError(false)
    setData({
      profile: p.data as ClientProfile,
      lessons,
      upcoming: lessons
        .filter((l) => (l.status === 'approved' || l.status === 'pending') && l.date >= today)
        .reverse(),
      completed: lessons.filter((l) => l.status === 'completed').length,
      debt: ((pay.data ?? []) as { amount_ils: number }[]).reduce((t, r) => t + Number(r.amount_ils), 0),
      card: ((cards.data ?? [])[0] as ClientData['card']) ?? null,
    })
  }, [id])

  useEffect(() => {
    setData(null)
    void load()
  }, [load])

  return { data, error, loading: !data && !error, reload: load }
}
