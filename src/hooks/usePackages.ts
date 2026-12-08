import { israelToday } from '@/lib/time'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Plan, PunchCard, PunchCardFreeze } from '@/lib/types'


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
  const [freezes, setFreezes] = useState<PunchCardFreeze[]>([])

  const load = useCallback(async () => {
    const [c, u, f] = await Promise.all([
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
      supabase.from('punch_card_freezes').select('id, card_id, from_date, to_date, reason'),
    ])
    setFreezes((f.data as PunchCardFreeze[]) ?? [])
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
    freezes,
    totalRemaining,
    loading: cards === null,
    reload: load,
  }
}

/**
 * האם שיעור ינוכה מחבילה פעילה? (לשימוש אדמין, לפני סימון-כהושלם.)
 * משקף 1:1 את כללי ההתאמה של recordLessonUsage בשרת: כרטיסייה פעילה עם יתרה,
 * שירות/מיקום תואמים (null = הכל), תוקף לא פג. השרת נשאר המקור האמין —
 * גם אם הבדיקה כאן שוגה, הוא לא יירשם חיוב על שיעור שנוכה.
 */
export function useLessonPackageCoverage(input: {
  clientId: string
  serviceSlug: string | null
  locationMode: string
  enabled: boolean
}): 'checking' | 'covered' | 'none' {
  const [state, setState] = useState<'checking' | 'covered' | 'none'>('checking')
  const { clientId, serviceSlug, locationMode, enabled } = input

  useEffect(() => {
    if (!enabled) return
    let active = true
    setState('checking')
    supabase
      .from('punch_cards')
      .select('id, service_slug, location_mode, remaining, expires_at')
      .eq('client_id', clientId)
      .eq('status', 'active')
      .gt('remaining', 0)
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          setState('none') // ספק → שואלים "שולם?"; השרת ממילא מכריע נכון
          return
        }
        const today = israelToday()
        const match = (data ?? []).find(
          (c) =>
            (c.service_slug == null || c.service_slug === serviceSlug) &&
            (c.location_mode == null || c.location_mode === locationMode) &&
            (c.expires_at == null || c.expires_at >= today),
        )
        setState(match ? 'covered' : 'none')
      })
    return () => {
      active = false
    }
  }, [clientId, serviceSlug, locationMode, enabled])

  return state
}
