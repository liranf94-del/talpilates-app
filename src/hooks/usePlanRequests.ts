import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Plan, PlanRequest } from '@/lib/types'

export interface PlanRequestWithPlan extends PlanRequest {
  plan: Plan | null
}

export interface AdminPlanRequest extends PlanRequestWithPlan {
  client: { full_name: string; phone: string | null } | null
}

/**
 * הבקשות של הלקוחה המחוברת (RLS מחזיר רק את שלה) + שליחת בקשה חדשה.
 * הכרעה נעשית רק ע"י טל דרך Edge Function — כאן אין שינויי סטטוס.
 */
export function useMyPlanRequests() {
  const [requests, setRequests] = useState<PlanRequestWithPlan[] | null>(null)
  const [paymentStatusByRequestId, setPaymentStatusByRequestId] = useState<
    Map<string, string>
  >(new Map())

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('plan_requests')
      .select('*, plan:plans(*)')
      .order('created_at', { ascending: false })
    const list = (data as unknown as PlanRequestWithPlan[]) ?? []
    setRequests(list)

    // סטטוס תשלום לבקשות שאושרו (RLS מחזיר רק את של הלקוחה)
    const ids = list.filter((r) => r.status === 'approved').map((r) => r.id)
    if (ids.length > 0) {
      const { data: pays } = await supabase
        .from('payment_records')
        .select('plan_request_id, status')
        .in('plan_request_id', ids)
      setPaymentStatusByRequestId(
        new Map(
          ((pays as { plan_request_id: string; status: string }[]) ?? []).map(
            (p) => [p.plan_request_id, p.status],
          ),
        ),
      )
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const createRequest = useCallback(
    async (planId: string, note: string | null) => {
      const { data: session } = await supabase.auth.getSession()
      const uid = session.session?.user.id
      if (!uid) return { error: new Error('not_authenticated') }
      const { error } = await supabase.from('plan_requests').insert({
        client_id: uid,
        plan_id: planId,
        note: note?.trim() || null,
      })
      if (!error) await load()
      return { error }
    },
    [load],
  )

  const pendingPlanIds = new Set(
    (requests ?? []).filter((r) => r.status === 'pending').map((r) => r.plan_id),
  )

  return {
    requests,
    pendingPlanIds,
    paymentStatusByRequestId,
    loading: requests === null,
    createRequest,
    reload: load,
  }
}

/** צד אדמין: כל הבקשות + הכרעה דרך Edge Function decide-plan-request. */
export function useAdminPlanRequests() {
  const [requests, setRequests] = useState<AdminPlanRequest[] | null>(null)

  // ⚠️ בלי embedding ל-profiles: ל-plan_requests יש שני FK ל-profiles
  // (client_id וגם decided_by) ו-PostgREST נכשל על העמימות — מה שגרם לרשימה
  // ריקה בזמן שהספירה עבדה. שולפים שטוח ומרכיבים ידנית: שורה לא נזרקת גם
  // אם פרופיל/מסלול חסרים.
  const load = useCallback(async () => {
    const { data: rows } = await supabase
      .from('plan_requests')
      .select('*')
      .order('created_at', { ascending: false })
    const list = (rows as PlanRequest[]) ?? []

    const planIds = [...new Set(list.map((r) => r.plan_id))]
    const clientIds = [...new Set(list.map((r) => r.client_id))]
    const [plansRes, clientsRes] = await Promise.all([
      planIds.length
        ? supabase.from('plans').select('*').in('id', planIds)
        : Promise.resolve({ data: [] }),
      clientIds.length
        ? supabase
            .from('profiles')
            .select('id, full_name, phone')
            .in('id', clientIds)
        : Promise.resolve({ data: [] }),
    ])
    const planById = new Map(
      ((plansRes.data as Plan[]) ?? []).map((p) => [p.id, p]),
    )
    const clientById = new Map(
      (
        (clientsRes.data as {
          id: string
          full_name: string
          phone: string | null
        }[]) ?? []
      ).map((c) => [c.id, c]),
    )

    setRequests(
      list.map((r) => ({
        ...r,
        plan: planById.get(r.plan_id) ?? null,
        client: clientById.get(r.client_id) ?? null,
      })),
    )
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const decide = useCallback(
    async (
      requestId: string,
      decision: 'approved' | 'declined',
      declineReason?: string,
      paidMethod?: string, // 'bit' | 'cash' | 'bank_transfer' | 'not_yet' — באישור בלבד
    ) => {
      const { data, error } = await supabase.functions.invoke(
        'decide-plan-request',
        {
          body: {
            request_id: requestId,
            decision,
            decline_reason: declineReason ?? null,
            ...(decision === 'approved' && paidMethod
              ? { paid_method: paidMethod }
              : {}),
          },
        },
      )
      if (!error && data?.request) await load()
      return { data, error: error ?? (data?.request ? null : new Error('failed')) }
    },
    [load],
  )

  const pendingCount = (requests ?? []).filter(
    (r) => r.status === 'pending',
  ).length

  return {
    requests,
    pendingCount,
    loading: requests === null,
    decide,
    reload: load,
  }
}

/** ספירת בקשות חבילה ממתינות בלבד — לתג בתפריט (בלי לטעון את הרשימה). */
export function usePendingPlanRequestCount(enabled: boolean) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let active = true
    supabase
      .from('plan_requests')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending')
      .then(({ count: c }) => {
        if (active) setCount(c ?? 0)
      })
    return () => {
      active = false
    }
  }, [enabled])
  return count
}
