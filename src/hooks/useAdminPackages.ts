import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { PunchCard, PunchCardFreeze } from '@/lib/types'
import type { PackageUsageRow, PunchCardWithPlan } from './usePackages'

/** ניהול כרטיסיות של לקוחה ספציפית (admin). */
export function useAdminClientPackages(clientId: string) {
  const [cards, setCards] = useState<PunchCardWithPlan[] | null>(null)
  const [usages, setUsages] = useState<PackageUsageRow[]>([])
  const [freezes, setFreezes] = useState<PunchCardFreeze[]>([])

  const load = useCallback(async () => {
    const { data: c } = await supabase
      .from('punch_cards')
      .select('*, plan:plans(title)')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false })
    const list = (c as unknown as PunchCardWithPlan[]) ?? []
    setCards(list)

    const ids = list.map((x) => x.id)
    if (ids.length === 0) {
      setUsages([])
      return
    }
    const { data: f } = await supabase
      .from('punch_card_freezes')
      .select('id, card_id, from_date, to_date, reason')
      .in('card_id', ids)
    setFreezes((f as PunchCardFreeze[]) ?? [])

    const { data: u } = await supabase
      .from('punch_card_usages')
      .select(
        'id, usage_type, used_at, restored_at, booking:bookings(date, start_time, service:services(name))',
      )
      .in('punch_card_id', ids)
      .order('used_at', { ascending: false })
    setUsages((u as unknown as PackageUsageRow[]) ?? [])
  }, [clientId])

  useEffect(() => {
    load()
  }, [load])

  const createCard = useCallback(
    async (card: Partial<PunchCard>) => {
      const { error } = await supabase.from('punch_cards').insert(card)
      if (!error) await load()
      return { error }
    },
    [load],
  )

  const updateCard = useCallback(
    async (id: string, patch: Partial<PunchCard>) => {
      const { error } = await supabase
        .from('punch_cards')
        .update(patch)
        .eq('id', id)
      if (!error) await load()
      return { error }
    },
    [load],
  )

  return {
    cards: cards ?? [],
    usages,
    freezes,
    loading: cards === null,
    createCard,
    updateCard,
    reload: load,
  }
}

export interface OverviewCard extends PunchCardWithPlan {
  client: { full_name: string; phone: string | null } | null
}

/** כל הכרטיסיות של כל הלקוחות (מסך "חבילות"). */
export function useAdminPackagesOverview() {
  const [cards, setCards] = useState<OverviewCard[] | null>(null)
  const [freezes, setFreezes] = useState<PunchCardFreeze[]>([])
  const [failed, setFailed] = useState(false)
  const load = useCallback(async () => {
    const [c, f] = await Promise.all([
      supabase
        .from('punch_cards')
        // ל-punch_cards שני FK ל-profiles (client_id, created_by): חייבים לציין
        .select('*, plan:plans(title), client:profiles!punch_cards_client_id_fkey(full_name, phone)')
        .order('expires_at', { ascending: true, nullsFirst: false }),
      supabase.from('punch_card_freezes').select('id, card_id, from_date, to_date, reason'),
    ])
    setFailed(Boolean(c.error))
    setCards((c.data as unknown as OverviewCard[]) ?? [])
    setFreezes((f.data as PunchCardFreeze[]) ?? [])
  }, [])
  useEffect(() => {
    load()
  }, [load])
  return { cards, freezes, failed, loading: cards === null, reload: load }
}
