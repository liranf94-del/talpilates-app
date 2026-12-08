import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { memoGet, memoSet } from '@/lib/memo'
import type { PaymentMethod, PaymentRecord } from '@/lib/types'

// ---------------------------------------------------------------------------
// פנקס התשלומים (payment_records). כתיבה: אדמין בלבד (RLS) — רישום בלבד,
// בלי תנועת כסף. ל-profiles יש שני FK (client_id + created_by), לכן ה-embed
// נוקב בשם ה-FK.
// ---------------------------------------------------------------------------

export interface AdminPaymentRecord extends PaymentRecord {
  client: { full_name: string; phone: string | null } | null
  booking: { date: string; service: { name: string } | null } | null
  plan_title: string | null
}

export function useAdminPayments() {
  const [payments, setPayments] = useState<AdminPaymentRecord[] | null>(() => memoGet('admin-payments'))

  const load = useCallback(async () => {
    // קריאה אחת עם embed (FK מפורש ל-profiles, כי יש שניים: client_id ו-created_by)
    const { data: rows, error } = await supabase
      .from('payment_records')
      .select(
        '*, client:profiles!payment_records_client_id_fkey(full_name, phone),' +
          ' booking:bookings(date, service:services(name)),' +
          ' plan_request:plan_requests(plan:plans(title))',
      )
      .order('created_at', { ascending: false })
    if (error) return
    const list = (rows ?? []) as unknown as (PaymentRecord & {
      client: AdminPaymentRecord['client']
      booking: AdminPaymentRecord['booking']
      plan_request: { plan: { title: string } | null } | null
    })[]
    setPayments(
      memoSet(
        'admin-payments',
        list.map(({ plan_request, ...r }) => ({ ...r, plan_title: plan_request?.plan?.title ?? null })),
      ),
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
