import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Plan, PunchCard } from '@/lib/types'

function israelToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
  }).format(new Date())
}

export interface PunchCardWithPlan extends PunchCard {
  plan: { title: string } | null
}

export interface PackageUsageRow {
  id: string
  usage_type: string
  used_at: string
  restored_at: string | null
  booking: {
    date: string
    start_time: string
    service: { name: string } | null
  } | null
}

/** קטלוג המסלולים הפעילים. */
export function usePlans() {
  const [plans, setPlans] = useState<Plan[] | null>(null)
  useEffect(() => {
    let active = true
    supabase
      .from('plans')
      .select('*')
      .eq('active', true)
      .order('sort_order', { ascending: true })
      .then(({ data }) => {
        if (active) setPlans((data as Plan[]) ?? [])
      })
    return () => {
      active = false
    }
  }, [])
  return { plans, loading: plans === null }
}

/** הכרטיסיות והניצולים של הלקוחה המחוברת (RLS מחזיר רק את שלה). */
export function useMyPackage() {
  const [cards, setCards] = useState<PunchCardWithPlan[] | null>(null)
  const [usages, setUsages] = useState<PackageUsageRow[]>([])

  const load = useCallback(async () => {
    const [c, u] = await Promise.all([
      supabase
        .from('punch_cards')
        .select('*, plan:plans(title)')
        .order('created_at', { ascending: false }),
      supabase
        .from('punch_card_usages')
        .select(
          'id, usage_type, used_at, restored_at, booking:bookings(date, start_time, service:services(name))',
        )
        // ללקוחה מציגים רק ניצולים פעילים (החזרה = תיקון, נעלם מההיסטוריה)
        .is('restored_at', null)
        .order('used_at', { ascending: false }),
    ])
    setCards((c.data as unknown as PunchCardWithPlan[]) ?? [])
    setUsages((u.data as unknown as PackageUsageRow[]) ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const today = israelToday()
  const list = cards ?? []
  const activeCards = list.filter(
    (c) =>
      c.status === 'active' && (c.expires_at == null || c.expires_at >= today),
  )
  const totalRemaining = activeCards.reduce((s, c) => s + (c.remaining ?? 0), 0)

  return {
    cards: list,
    activeCards,
    usages,
    totalRemaining,
    loading: cards === null,
    reload: load,
  }
}
