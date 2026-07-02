import { useEffect, useState } from 'react'
import { AppShell } from '@/components/AppShell'
import { Button, EmptyState, Input, Sheet, Skeleton, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useAdminPayments } from '@/hooks/usePayments'
import type { AdminPaymentRecord } from '@/hooks/usePayments'
import { normalizeILPhone, telHref, waHref } from '@/lib/contact'
import { formatDateShort, formatPrice } from '@/lib/format'
import {
  PAYMENT_KIND_LABELS,
  PAYMENT_METHOD_LABELS,
} from '@/lib/types'
import type { PaymentMethod } from '@/lib/types'
import { cn } from '@/lib/cn'

function israelToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
  }).format(new Date())
}

const METHOD_OPTIONS: PaymentMethod[] = ['bit', 'cash', 'bank_transfer', 'other']

export function AdminPayments() {
  const { session } = useAuth()
  const toast = useToast()
  const {
    payments,
    pendingList,
    pendingTotal,
    loading,
    markPaid,
    waive,
    undoToPending,
    createManual,
  } = useAdminPayments()
  const [payTarget, setPayTarget] = useState<AdminPaymentRecord | null>(null)
  const [waiveTarget, setWaiveTarget] = useState<AdminPaymentRecord | null>(null)
  const [addingManual, setAddingManual] = useState(false)

  const settled = (payments ?? [])
    .filter((p) => p.status !== 'pending')
    .slice(0, 20)

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <header>
          <p className="text-sm text-muted">לוח ניהול</p>
          <h1 className="text-2xl font-extrabold text-ink">תשלומים</h1>
          <p className="mt-1 text-sm text-muted">
            רישום ידני בלבד — ביט, העברה או מזומן מול הלקוחה. בלי סליקה
            באפליקציה.
          </p>
        </header>

        {loading ? (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-20" />
            <Skeleton className="h-28" />
          </div>
        ) : (
          <>
            {/* סיכום גבייה */}
            <div className="mt-5 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-soft">
              <div className="text-sm font-semibold text-muted">
                ממתין לגבייה
              </div>
              <div className="mt-1 text-3xl font-extrabold tabular-nums text-ink">
                {formatPrice(pendingTotal)}
              </div>
              {pendingList.length > 0 && (
                <div className="mt-0.5 text-xs text-muted">
                  {pendingList.length === 1
                    ? 'חיוב פתוח אחד'
                    : `${pendingList.length} חיובים פתוחים`}
                </div>
              )}
            </div>

            <Button
              fullWidth
              variant="secondary"
              className="mt-3"
              onClick={() => setAddingManual(true)}
            >
              + חיוב ידני
            </Button>

            {payments && payments.length === 0 && (
              <div className="mt-10">
                <EmptyState
                  icon="💰"
                  title="עדיין אין תשלומים"
                  description={
                    'חיובים נרשמים אוטומטית: שיעור שהושלם בלי חבילה, אי-הגעה,\nביטול מאוחר ורכישת חבילה. אפשר גם להוסיף חיוב ידני.'
                  }
                />
              </div>
            )}

            {pendingList.length > 0 && (
              <section className="mt-6">
                <h2 className="mb-2 text-sm font-semibold text-ink/70">
                  לא שולם
                </h2>
                <div className="space-y-3">
                  {pendingList.map((p) => (
                    <PaymentCard
                      key={p.id}
                      payment={p}
                      onMarkPaid={() => setPayTarget(p)}
                      onWaive={() => setWaiveTarget(p)}
                    />
                  ))}
                </div>
              </section>
            )}

            {settled.length > 0 && (
              <section className="mt-8">
                <h2 className="mb-2 text-sm font-semibold text-ink/70">
                  נסגרו לאחרונה
                </h2>
                <div className="space-y-3">
                  {settled.map((p) => (
                    <PaymentCard
                      key={p.id}
                      payment={p}
                      onUndo={async () => {
                        const { error } = await undoToPending(p.id)
                        if (error) toast.error('הפעולה נכשלה. אפשר לנסות שוב.')
                        else toast.success('הוחזר למצב ממתין')
                      }}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {payTarget && (
        <MarkPaidSheet
          payment={payTarget}
          onClose={() => setPayTarget(null)}
          onConfirm={async (method, paidAt, note) => {
            const { error } = await markPaid(payTarget.id, {
              method,
              paidAt,
              note,
            })
            if (error) {
              toast.error('השמירה נכשלה. אפשר לבדוק שהחיבור תקין ולנסות שוב.')
              return false
            }
            toast.success('נרשם כשולם ✓')
            setPayTarget(null)
            return true
          }}
        />
      )}

      {waiveTarget && (
        <Sheet
          open
          variant="center"
          title="ויתור על החיוב"
          onClose={() => setWaiveTarget(null)}
        >
          <p className="text-sm text-muted">
            החיוב של {waiveTarget.client?.full_name ?? 'הלקוחה'} על סך{' '}
            {formatPrice(Number(waiveTarget.amount_ils))} יסומן כ"ויתור" ולא
            ייספר בגבייה. אפשר לבטל את הסימון אחר כך.
          </p>
          <div className="mt-4 flex gap-3">
            <Button
              fullWidth
              onClick={async () => {
                const { error } = await waive(waiveTarget.id)
                if (error) toast.error('הפעולה נכשלה. אפשר לנסות שוב.')
                else toast.success('נרשם ויתור')
                setWaiveTarget(null)
              }}
            >
              ויתור על החיוב
            </Button>
            <Button
              variant="secondary"
              fullWidth
              onClick={() => setWaiveTarget(null)}
            >
              חזרה
            </Button>
          </div>
        </Sheet>
      )}

      {addingManual && (
        <ManualChargeSheet
          onClose={() => setAddingManual(false)}
          onCreate={async (payload) => {
            const { error } = await createManual({
              ...payload,
              created_by: session?.user.id ?? null,
            })
            if (error) {
              toast.error('השמירה נכשלה. אפשר לבדוק שהחיבור תקין ולנסות שוב.')
              return false
            }
            toast.success('החיוב נוסף')
            setAddingManual(false)
            return true
          }}
        />
      )}
    </AppShell>
  )
}

// ---------------------------------------------------------------------------
// כרטיס תשלום
// ---------------------------------------------------------------------------
function PaymentCard({
  payment,
  onMarkPaid,
  onWaive,
  onUndo,
}: {
  payment: AdminPaymentRecord
  onMarkPaid?: () => void
  onWaive?: () => void
  onUndo?: () => void
}) {
  const phone = normalizeILPhone(payment.client?.phone)
  const pending = payment.status === 'pending'
  const context = [
    PAYMENT_KIND_LABELS[payment.kind],
    payment.plan_title,
    payment.booking?.service?.name,
    payment.booking?.date ? formatDateShort(payment.booking.date) : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div
      className={cn(
        'rounded-2xl border border-line bg-surface p-4',
        !pending && 'opacity-80',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold text-ink">
            {payment.client?.full_name || 'לקוחה ללא שם'}
          </div>
          <div className="mt-0.5 text-xs text-muted">{context}</div>
          {payment.note && (
            <div className="mt-1 text-xs text-muted">{payment.note}</div>
          )}
        </div>
        <div className="shrink-0 text-left">
          <div className="text-lg font-extrabold tabular-nums text-ink">
            {formatPrice(Number(payment.amount_ils))}
          </div>
          <StatusChip payment={payment} />
        </div>
      </div>

      {pending && phone && (
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href={waHref(phone)}
            target="_blank"
            rel="noreferrer"
            className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent"
          >
            וואטסאפ
          </a>
          <a
            href={telHref(phone)}
            dir="ltr"
            className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent"
          >
            📞 {payment.client?.phone}
          </a>
        </div>
      )}

      {pending ? (
        <div className="mt-3 flex gap-2">
          <Button size="sm" fullWidth onClick={onMarkPaid}>
            סימון כשולם
          </Button>
          <Button size="sm" variant="secondary" fullWidth onClick={onWaive}>
            ויתור
          </Button>
        </div>
      ) : (
        onUndo && (
          <button
            onClick={onUndo}
            className="mt-2 text-xs font-medium text-muted hover:text-ink"
          >
            החזרה למצב ממתין
          </button>
        )
      )}
    </div>
  )
}

function StatusChip({ payment }: { payment: AdminPaymentRecord }) {
  if (payment.status === 'paid') {
    return (
      <div className="mt-1 rounded-full bg-accent-soft px-2 py-0.5 text-center text-[11px] font-medium text-accent">
        שולם{payment.method ? ` · ${PAYMENT_METHOD_LABELS[payment.method]}` : ''}
      </div>
    )
  }
  if (payment.status === 'waived') {
    return (
      <div className="mt-1 rounded-full bg-bg px-2 py-0.5 text-center text-[11px] font-medium text-muted">
        ויתור
      </div>
    )
  }
  return (
    <div className="mt-1 rounded-full bg-danger/10 px-2 py-0.5 text-center text-[11px] font-medium text-danger">
      ממתין
    </div>
  )
}

// ---------------------------------------------------------------------------
// גיליון "סימון כשולם"
// ---------------------------------------------------------------------------
function MarkPaidSheet({
  payment,
  onClose,
  onConfirm,
}: {
  payment: AdminPaymentRecord
  onClose: () => void
  onConfirm: (
    method: PaymentMethod,
    paidAt: string,
    note: string | null,
  ) => Promise<boolean>
}) {
  const [method, setMethod] = useState<PaymentMethod>('bit')
  const [paidAt, setPaidAt] = useState(israelToday())
  const [note, setNote] = useState(payment.note ?? '')
  const [saving, setSaving] = useState(false)

  return (
    <Sheet open variant="center" title="סימון כשולם" onClose={onClose}>
      <p className="text-sm text-muted">
        {payment.client?.full_name ?? 'הלקוחה'} ·{' '}
        {formatPrice(Number(payment.amount_ils))}
      </p>

      <div className="mt-3">
        <div className="mb-1 text-sm font-medium text-ink">אמצעי תשלום</div>
        <div className="flex flex-wrap gap-2">
          {METHOD_OPTIONS.map((m) => (
            <button
              key={m}
              onClick={() => setMethod(m)}
              className={cn(
                'rounded-full px-3.5 py-2 text-sm font-medium transition-colors',
                method === m
                  ? 'bg-accent text-white'
                  : 'border border-line bg-bg text-ink',
              )}
            >
              {PAYMENT_METHOD_LABELS[m]}
            </button>
          ))}
        </div>
      </div>

      <Input
        type="date"
        label="תאריך התשלום"
        dir="ltr"
        className="mt-3"
        value={paidAt}
        onChange={(e) => setPaidAt(e.target.value)}
      />
      <Input
        label="הערה (רשות — גלויה ללקוחה)"
        className="mt-3"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="למשל: שולם בביט אחרי השיעור"
      />

      <div className="mt-4 flex gap-3">
        <Button
          fullWidth
          loading={saving}
          onClick={async () => {
            setSaving(true)
            const ok = await onConfirm(method, paidAt, note.trim() || null)
            if (!ok) setSaving(false)
          }}
        >
          שמירה
        </Button>
        <Button variant="secondary" fullWidth disabled={saving} onClick={onClose}>
          ביטול
        </Button>
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------
// גיליון חיוב ידני
// ---------------------------------------------------------------------------
function ManualChargeSheet({
  onClose,
  onCreate,
}: {
  onClose: () => void
  onCreate: (payload: {
    client_id: string
    amount_ils: number
    note: string | null
  }) => Promise<boolean>
}) {
  const toast = useToast()
  const [clients, setClients] = useState<
    { id: string; full_name: string }[] | null
  >(null)
  const [clientId, setClientId] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    supabase
      .from('profiles')
      .select('id, full_name')
      .eq('role', 'client')
      .order('full_name')
      .then(({ data }) => {
        if (active)
          setClients((data as { id: string; full_name: string }[]) ?? [])
      })
    return () => {
      active = false
    }
  }, [])

  async function save() {
    const amt = Number(amount)
    if (!clientId) {
      toast.error('יש לבחור לקוחה.')
      return
    }
    if (!amt || amt <= 0) {
      toast.error('יש להזין סכום תקין.')
      return
    }
    setSaving(true)
    const ok = await onCreate({
      client_id: clientId,
      amount_ils: amt,
      note: note.trim() || null,
    })
    if (!ok) setSaving(false)
  }

  return (
    <Sheet open title="חיוב ידני" onClose={onClose}>
      <div className="space-y-3 pb-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-ink">
            לקוחה
          </label>
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className="h-12 w-full rounded-2xl border border-line bg-bg px-3 text-[15px] text-ink"
          >
            <option value="">בחירת לקוחה…</option>
            {(clients ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
              </option>
            ))}
          </select>
        </div>
        <Input
          type="number"
          label="סכום (₪)"
          dir="ltr"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="180"
        />
        <Input
          label="על מה החיוב? (גלוי ללקוחה)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="למשל: השלמת תשלום על שיעור מ-15.6"
        />
        <p className="text-xs text-muted">
          החיוב יירשם כ"ממתין" ויופיע בסך הגבייה עד שיסומן כשולם.
        </p>
        <div className="flex gap-3 pt-1">
          <Button fullWidth loading={saving} onClick={save}>
            הוספת החיוב
          </Button>
          <Button variant="secondary" fullWidth disabled={saving} onClick={onClose}>
            ביטול
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
