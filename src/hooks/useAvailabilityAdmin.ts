import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { ServiceSlug } from '@/lib/types'

export interface AvailabilityRule {
  id: string
  weekday: number
  start_time: string
  end_time: string
  slot_minutes: number
  allowed_services: ServiceSlug[] | null
  location_mode: string | null
  active: boolean
  created_at: string
}

export interface AvailabilityBlock {
  id: string
  start_date: string
  end_date: string
  reason: string | null
  created_at: string
}

/** CRUD לתבנית השבועית (admin בלבד דרך RLS). */
export function useAvailabilityRules() {
  const [rules, setRules] = useState<AvailabilityRule[] | null>(null)

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('availability_rules')
      .select('*')
      .order('weekday', { ascending: true })
      .order('start_time', { ascending: true })
    setRules((data as AvailabilityRule[]) ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const create = useCallback(
    async (rule: Omit<AvailabilityRule, 'id' | 'created_at' | 'active'>) => {
      const { error } = await supabase.from('availability_rules').insert(rule)
      if (!error) await load()
      return { error }
    },
    [load],
  )

  const update = useCallback(
    async (id: string, patch: Partial<Omit<AvailabilityRule, 'id' | 'created_at'>>) => {
      const { error } = await supabase
        .from('availability_rules')
        .update(patch)
        .eq('id', id)
      if (!error) await load()
      return { error }
    },
    [load],
  )

  const remove = useCallback(
    async (id: string) => {
      await supabase.from('availability_rules').delete().eq('id', id)
      await load()
    },
    [load],
  )

  /** סימון יום שלם כלא-זמין = מחיקת כל הטווחים של אותו יום. */
  const removeDay = useCallback(
    async (weekday: number) => {
      await supabase.from('availability_rules').delete().eq('weekday', weekday)
      await load()
    },
    [load],
  )

  return {
    rules,
    loading: rules === null,
    create,
    update,
    remove,
    removeDay,
    reload: load,
  }
}

/** CRUD לחסימות תאריכים (admin בלבד). */
export function useAvailabilityBlocks() {
  const [blocks, setBlocks] = useState<AvailabilityBlock[] | null>(null)

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('availability_blocks')
      .select('*')
      .order('start_date', { ascending: true })
    setBlocks((data as AvailabilityBlock[]) ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const create = useCallback(
    async (block: { start_date: string; end_date: string; reason: string | null }) => {
      const { error } = await supabase.from('availability_blocks').insert(block)
      if (!error) await load()
      return { error }
    },
    [load],
  )

  const remove = useCallback(
    async (id: string) => {
      await supabase.from('availability_blocks').delete().eq('id', id)
      await load()
    },
    [load],
  )

  return { blocks, loading: blocks === null, create, remove, reload: load }
}
