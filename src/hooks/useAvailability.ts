import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Availability, ServiceSlug } from '@/lib/types'

function todayYmd(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * טוען סלוטים פנויים (status='open') מהיום והלאה, מסונן לשירות הנבחר
 * (allowed_services ריק/null = פתוח לכולם). מחזיר גם קבוצת תאריכים פנויים ללוח.
 */
export function useAvailability(serviceSlug?: ServiceSlug) {
  const [slots, setSlots] = useState<Availability[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!serviceSlug) {
      setSlots(null)
      return
    }
    let active = true
    setSlots(null)
    setError(null)
    supabase
      .from('availability')
      .select('*')
      .eq('status', 'open')
      .gte('date', todayYmd())
      .order('date', { ascending: true })
      .order('start_time', { ascending: true })
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          setError(error.message)
          return
        }
        const all = (data as Availability[]) ?? []
        setSlots(
          all.filter(
            (s) =>
              !s.allowed_services ||
              s.allowed_services.length === 0 ||
              s.allowed_services.includes(serviceSlug),
          ),
        )
      })
    return () => {
      active = false
    }
  }, [serviceSlug])

  const availableDates = useMemo(
    () => new Set((slots ?? []).map((s) => s.date)),
    [slots],
  )

  function slotsForDate(date: string): Availability[] {
    return (slots ?? []).filter((s) => s.date === date)
  }

  return {
    slots,
    availableDates,
    slotsForDate,
    loading: serviceSlug != null && slots === null && !error,
    error,
  }
}
