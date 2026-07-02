import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { PaymentMethod, PaymentRecord } from '@/lib/types'

// ---------------------------------------------------------------------------
// פנקס התשלומים (payment_records). כתיבה: אדמין בלבד (RLS) — רישום בלבד,
// בלי תנועת כסף. ⚠️ בלי embedding ל-profiles (שני FK: client_id + created_by)
// — שולפים שטוח ומרכיבים ידנית, כמו ב-plan_requests.
// ---------------------------------------------------------------------------

export interface AdminPaymentRecord extends PaymentRecord {
  client: { full_name: string; phone: string | null } | null
  booking: { date: string; service: { name: string } | null } | null
  plan_title: string | null
}

export function useAdminPayments() {
  const [payments, setPayments] = useState<AdminPaymentRecord[] | null>(null)

  const load = useCallback(async () => {
    const { data: rows } = await supabase
      .from('payment_records')
      .select('*')
      .order('created_at', { ascending: false })
    const list = (rows as PaymentRecord[]) ?? []

    const clientIds = [...new Set(list.map((r) => r.client_id))]
    const bookingIds = [
      ...new Set(list.map((r) => r.booking_id).filter(Boolean)),
    ] as string[]
    const requestIds = [
      ...new Set(list.map((r) => r.plan_request_id).filter(Boolean)),
    ] as string[]
    const [clientsRes, bookingsRes, requestsRes] = await Promise.all([
      clientIds.length
        ? supabase
            .from('profiles')
            .select('id, full_name, phone')
            .in('id', clientIds)
        : Promise.resolve({ data: [] }),
      bookingIds.length
        ? supabase
            .from('bookings')
            .select('id, date, service:services(name)')
            .in('id', bookingIds)
        : Promise.resolve({ data: [] }),
      // שם המסלול לחיובי חבילה/מנוי (plan_requests → plans: FK יחיד, embedding בטוח)
      requestIds.length
        ? supabase
            .from('plan_requests')
            .select('id, plan:plans(title)')
            .in('id', requestIds)
        : Promise.resolve({ data: [] }),
    ])
    const clientById = new Map(
      (
        (clientsRes.data as {
          id: string
          full_name: string
          phone: string | null
        }[]) ?? []
      ).map((c) => [c.id, c]),
    )
    const bookingById = new Map(
      (
        (bookingsRes.data as unknown as {
          id: string
          date: string
          service: { name: string } | null
        }[]) ?? []
      ).map((b) => [b.id, b]),
    )
    const planTitleByRequestId = new Map(
      (
        (requestsRes.data as unknown as {
          id: string
          plan: { title: string } | null
        }[]) ?? []
      ).map((r) => [r.id, r.plan?.title ?? null]),
    )

    setPayments(
      list.map((r) => ({
        ...r,
        client: clientById.get(r.client_id) ?? null,
        booking: r.booking_id ? (bookingById.get(r.booking_id) ?? null) : null,
        plan_title: r.plan_request_id
          ? (planTitleByRequestId.get(r.plan_request_id) ?? null)
          : null,
      })),
    )
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  /** סימון כשולם (או עדכון אמצעי/תאריך של שולם). */
  const markPaid = useCallback(
    async (
      id: string,
      opts: { method: PaymentMethod; paidAt: string; note?: string | null },
    ) => {
      const { error } = await supabase
        .from('payment_records')
        .update({
          status: 'paid',
          method: opts.method,
          paid_at: new Date(`${opts.paidAt}T12:00:00`).toISOString(),
          ...(opts.note !== undefined ? { note: opts.note } : {}),
        })
        .eq('id', id)
      if (!error) await load()
      return { error }
    },
    [load],
  )

  /** ויתור על חוב (טל מחליטה לא לגבות). */
  const waive = useCallback(
    async (id: string) => {
      const { error } = await supabase
        .from('payment_records')
        .update({ status: 'waived', method: null, paid_at: null })
        .eq('id', id)
      if (!error) await load()
      return { error }
    },
    [load],
  )

  /** ביטול סימון (שולם/ויתור → חזרה לממתין) — לתיקון טעות. */
  const undoToPending = useCallback(
    async (id: string) => {
      const { error } = await supabase
        .from('payment_records')
        .update({ status: 'pending', method: null, paid_at: null })
        .eq('id', id)
      if (!error) await load()
      return { error }
    },
    [load],
  )

  /** חיוב ידני (kind=other) — למשל חוב ישן או התאמה. */
  const createManual = useCallback(
    async (payload: {
      client_id: string
      amount_ils: number
      note: string | null
      created_by: string | null
    }) => {
      const { error } = await supabase.from('payment_records').insert({
        ...payload,
        kind: 'other',
        status: 'pending',
      })
      if (!error) await load()
      return { error }
    },
    [load],
  )

  const pendingList = (payments ?? []).filter((p) => p.status === 'pending')
  const pendingTotal = pendingList.reduce(
    (s, p) => s + Number(p.amount_ils ?? 0),
    0,
  )

  return {
    payments,
    pendingList,
    pendingTotal,
    loading: payments === null,
    markPaid,
    waive,
    undoToPending,
    createManual,
    reload: load,
  }
}

/** שורת התשלום של הזמנה בודדת — לצ'יפ בפרטי שיעור (לקוחה ואדמין). */
export function useBookingPayment(bookingId: string) {
  const [payment, setPayment] = useState<PaymentRecord | null | undefined>(
    undefined, // undefined = טוען; null = אין שורה
  )
  useEffect(() => {
    let active = true
    supabase
      .from('payment_records')
      .select('*')
      .eq('booking_id', bookingId)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setPayment((data as PaymentRecord) ?? null)
      })
    return () => {
      active = false
    }
  }, [bookingId])
  return payment
}

/** ספירת חיובים ממתינים — לתג בתפריט האדמין (בלי לטעון את הרשימה). */
export function usePendingPaymentsCount(enabled: boolean) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let active = true
    supabase
      .from('payment_records')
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
