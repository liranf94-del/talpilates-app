import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Service } from '@/lib/types'

/** טוען את השירותים הפעילים מה-DB, ממוין לפי sort_order. */
export function useServices() {
  const [services, setServices] = useState<Service[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    supabase
      .from('services')
      .select('*')
      .eq('active', true)
      .order('sort_order', { ascending: true })
      .then(({ data, error }) => {
        if (!active) return
        if (error) setError(error.message)
        else setServices((data as Service[]) ?? [])
      })
    return () => {
      active = false
    }
  }, [])

  return { services, loading: services === null && !error, error }
}
