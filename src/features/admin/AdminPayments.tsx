import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Button, Input, Sheet, Skeleton, useToast } from '@/components/ui'
import { IconChat, IconForward } from '@/components/icons'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useAdminPayments } from '@/hooks/usePayments'
import type { AdminPaymentRecord } from '@/hooks/usePayments'
import { normalizeILPhone, waHref } from '@/lib/contact'
import { formatDateShort, formatPrice } from '@/lib/format'
import { israelDate, israelToday, weekdayShort, dayMonth } from '@/lib/time'
import { PAYMENT_KIND_LABELS, PAYMENT_METHOD_LABELS } from '@/lib/types'
import type { PaymentMethod } from '@/lib/types'
import { cn } from '@/lib/cn'
import { Panel, Row } from './client/Panel'

const METHOD_OPTIONS: PaymentMethod[] = ['bit', 'cash', 'bank_transfer', 'other']
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']

const amount = (p: AdminPaymentRecord) => Number(p.amount_ils ?? 0)
const sum = (list: AdminPaymentRecord[]) => list.reduce((s, p) => s + amount(p), 0)
/** החודש שאליו שייך תשלום: שולם → לפי תאריך התשלום, אחרת לפי יצירת החיוב */
const monthOf = (p: AdminPaymentRecord) =>
  israelDate(p.status === 'paid' && p.paid_at ? p.paid_at : p.created_at).slice(0, 7)
const dayOf = (p: AdminPaymentRecord) =>
  israelDate(p.status === 'paid' && p.paid_at ? p.paid_at : p.created_at)

function shiftMonth(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return d.toISOString().slice(0, 7)
}
const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`

function contextOf(p: AdminPaymentRecord): string {
  return [
    PAYMENT_KIND_LABELS[p.kind],
    p.plan_title,
    p.booking?.service?.name.replace('פילאטיס ', ''),
    p.booking?.date ? formatDateShort(p.booking.date) : null,
  ]
    .filter(Boolean)
    .join(', ')
}

export function AdminPayments() {
  const { session } = useAuth()
  const toast = useToast()
  const { payments, pendingList, pendingTotal, loading, markPaid, waive, undoToPending, createManual } =
    useAdminPayments()
  const [params, setParams] = useSearchParams()
  const [payTarget, setPayTarget] = useState<AdminPaymentRecord | null>(null)
  const [waiveTarget, setWaiveTarget] = useState<AdminPaymentRecord | null>(null)
  const [addingManual, setAddingManual] = useState(false)

  const thisMonth = israelToday().slice(0, 7)
  const view: 'month' | 'year' = params.get('view') === 'year' ? 'year' : 'month'
  const period = params.get('p') ?? (view === 'year' ? thisMonth.slice(0, 4) : thisMonth)
  const isCurrent = view === 'year' ? period === thisMonth.slice(0, 4) : period === thisMonth

  function go(next: { view?: 'month' | 'year'; p?: string }) {
    const v = next.view ?? view
    const p = next.p
    const sp = new URLSearchParams()
    if (v === 'year') sp.set('view', 'year')
    const current = v === 'year' ? thisMonth.slice(0, 4) : thisMonth
    if (p && p !== current) sp.set('p', p)
    setParams(sp, { replace: true })
  }


  const periodOptions = useMemo(() => {
    const first = (payments ?? []).reduce((min, p) => (monthOf(p) < min ? monthOf(p) : min), thisMonth)
    const years: { year: string; months: string[] }[] = []
    for (let ym = thisMonth; ym >= first; ym = shiftMonth(ym, -1)) {
      const y = ym.slice(0, 4)
      if (years.at(-1)?.year !== y) years.push({ year: y, months: [] })
      years.at(-1)!.months.push(ym)
    }
    return years
  }, [payments, thisMonth])

  const inPeriod = useMemo(
    () => (payments ?? []).filter((p) => monthOf(p).startsWith(period)),
    [payments, period],
  )
  const paid = inPeriod.filter((p) => p.status === 'paid')
  const waived = inPeriod.filter((p) => p.status === 'waived')
  const chargedOpen = inPeriod.filter((p) => p.status === 'pending')

  const byMethod = METHOD_OPTIONS.map((m) => ({
    m,
    total: sum(paid.filter((p) => (p.method ?? 'other') === m)),
  })).filter((x) => x.total > 0)

  async function undo(p: AdminPaymentRecord) {
    const { error } = await undoToPending(p.id)
    if (error) toast.error('הפעולה נכשלה. אפשר לנסות שוב.')
    else toast.success('הוחזר לחוב פתוח')
  }

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-5xl px-4 py-6 lg:px-8 lg:py-8">
        <header className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">תשלומים</h1>
            <p className="mt-0.5 text-sm text-muted">ביט, העברה או מזומן. נרשם ידנית, בלי סליקה.</p>
          </div>
          <Button size="sm" variant="secondary" className="shrink-0 whitespace-nowrap" onClick={() => setAddingManual(true)}>
            + חיוב ידני
          </Button>
        </header>

        {loading ? (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-12" />
            <Skeleton className="h-24" />
            <Skeleton className="h-48" />
          </div>
        ) : (
          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
            <div className="space-y-3 lg:col-start-1 lg:row-start-1">
              <PeriodPicker
                value={view === 'year' ? `y${period}` : period}
                options={periodOptions}
                isCurrent={isCurrent}
                onChange={(v) => (v.startsWith('y') ? go({ view: 'year', p: v.slice(1) }) : go({ view: 'month', p: v }))}
                onToday={() => go({ view: 'month', p: undefined })}
              />

              <div className="grid grid-cols-3 overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
                <Figure label="נכנס" value={formatPrice(sum(paid))} sub={`${paid.length} תשלומים`} strong />
                <Figure
                  label="עוד לא שולם"
                  value={formatPrice(sum(chargedOpen))}
                  sub={chargedOpen.length ? `${chargedOpen.length} חיובים` : 'אין'}
                  warn={chargedOpen.length > 0}
                />
                <Figure label="ויתורים" value={formatPrice(sum(waived))} sub={waived.length ? `${waived.length} חיובים` : 'אין'} />
              </div>

              {byMethod.length > 0 && (
                <div className="flex flex-wrap gap-2 text-sm">
                  {byMethod.map(({ m, total }) => (
                    <span key={m} className="rounded-full border border-line bg-card px-3 py-1">
                      {PAYMENT_METHOD_LABELS[m]} <b className="tabular-nums">{formatPrice(total)}</b>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* חובות פתוחים: מכל החודשים, תמיד גלוי */}
            <Panel
              className="lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1"
              title="חובות פתוחים"
              action={
                <span className={cn('text-lg font-extrabold tabular-nums', pendingTotal > 0 ? 'text-warn' : 'text-muted')}>
                  {formatPrice(pendingTotal)}
                </span>
              }
            >
              {pendingList.length === 0 ? (
                <p className="py-2 text-sm text-muted">אין חובות פתוחים. הכל שולם.</p>
              ) : (
                pendingList.map((p) => <DebtRow key={p.id} payment={p} onPaid={() => setPayTarget(p)} />)
              )}
            </Panel>

            <div className="space-y-4 lg:col-start-1 lg:row-start-2">
              {view === 'year' ? (
                <YearBreakdown
                  year={period}
                  thisMonth={thisMonth}
                  payments={inPeriod}
                  onPick={(ym) => go({ view: 'month', p: ym })}
                />
              ) : (
                <MonthList paid={paid} waived={waived} onUndo={undo} />
              )}
            </div>
          </div>
        )}
      </div>

      {payTarget && (
        <MarkPaidSheet
          payment={payTarget}
          onClose={() => setPayTarget(null)}
          onWaive={() => {
            setWaiveTarget(payTarget)
            setPayTarget(null)
          }}
          onConfirm={async (method, paidAt, note) => {
            const { error } = await markPaid(payTarget.id, { method, paidAt, note })
            if (error) {
              toast.error('השמירה נכשלה. אפשר לבדוק שהחיבור תקין ולנסות שוב.')
              return false
            }
            toast.success('נרשם כשולם')
            setPayTarget(null)
            return true
          }}
        />
      )}

      {waiveTarget && (
        <Sheet open variant="center" title="ויתור על החיוב" onClose={() => setWaiveTarget(null)}>
          <p className="text-sm text-muted">
            החיוב של {waiveTarget.client?.full_name ?? 'הלקוחה'} על סך{' '}
            {formatPrice(amount(waiveTarget))} יסומן כוויתור ולא ייספר כחוב. אפשר להחזיר אותו אחר כך.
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
            <Button variant="secondary" fullWidth onClick={() => setWaiveTarget(null)}>
              חזרה
            </Button>
          </div>
        </Sheet>
      )}

      {addingManual && (
        <ManualChargeSheet
          onClose={() => setAddingManual(false)}
          onCreate={async (payload) => {
            const { error } = await createManual({ ...payload, created_by: session?.user.id ?? null })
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
// בורר תקופה: רשימה נפתחת של חודשים, ו"כל השנה" לכל שנה
// ---------------------------------------------------------------------------
function PeriodPicker({
  value,
  options,
  isCurrent,
  onChange,
  onToday,
}: {
  value: string
  options: { year: string; months: string[] }[]
  isCurrent: boolean
  onChange: (v: string) => void
  onToday: () => void
}) {
  return (
    <div className="flex items-center gap-3">
      <label className="relative">
        <span className="sr-only">בחירת חודש</span>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-12 appearance-none rounded-2xl border border-line bg-card ps-4 pe-10 text-lg font-extrabold"
        >
          {options.map(({ year, months }) => (
            <optgroup key={year} label={year}>
              {months.map((ym) => (
                <option key={ym} value={ym}>
                  {monthLabel(ym)}
                </option>
              ))}
              <option value={`y${year}`}>כל שנת {year}</option>
            </optgroup>
          ))}
        </select>
        <span className="pointer-events-none absolute inset-y-0 end-3 grid place-items-center text-muted">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </label>
      {!isCurrent && (
        <button type="button" onClick={onToday} className="text-sm font-semibold underline underline-offset-2">
          לחודש הנוכחי
        </button>
      )}
    </div>
  )
}

function Figure({
  label,
  value,
  sub,
  strong,
  warn,
}: {
  label: string
  value: string
  sub: string
  strong?: boolean
  warn?: boolean
}) {
  return (
    <div className="border-s border-line p-3 first:border-s-0 lg:p-4">
      <div className="text-xs text-muted lg:text-sm">{label}</div>
      <div
        className={cn(
          'mt-0.5 font-extrabold tabular-nums',
          strong ? 'text-xl lg:text-3xl' : 'text-lg lg:text-2xl',
          warn && 'text-warn',
        )}
      >
        {value}
      </div>
      <div className="text-[11px] text-muted lg:text-xs">{sub}</div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// חוב פתוח
// ---------------------------------------------------------------------------
function DebtRow({ payment, onPaid }: { payment: AdminPaymentRecord; onPaid: () => void }) {
  const phone = normalizeILPhone(payment.client?.phone)
  const since = israelDate(payment.created_at)
  return (
    <div className="flex items-center gap-2 border-t border-line py-2.5 first:border-t-0">
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate font-bold">{payment.client?.full_name || 'לקוחה ללא שם'}</span>
          <span className="shrink-0 font-extrabold tabular-nums text-warn">{formatPrice(amount(payment))}</span>
        </div>
        <div className="truncate text-xs text-muted">
          {payment.note || contextOf(payment)}, מ-{dayMonth(since)}
        </div>
      </div>
      {phone && (
        <a
          href={waHref(phone)}
          target="_blank"
          rel="noreferrer"
          aria-label={`וואטסאפ ל${payment.client?.full_name ?? 'לקוחה'}`}
          className="grid size-9 shrink-0 place-items-center rounded-full border border-line hover:bg-surface"
        >
          <IconChat size={16} />
        </a>
      )}
      <button
        type="button"
        onClick={onPaid}
        className="h-9 shrink-0 rounded-full bg-ink px-3.5 text-sm font-semibold text-white"
      >
        שולם
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// תצוגת חודש: מה נכנס, לפי יום
// ---------------------------------------------------------------------------
function MonthList({
  paid,
  waived,
  onUndo,
}: {
  paid: AdminPaymentRecord[]
  waived: AdminPaymentRecord[]
  onUndo: (p: AdminPaymentRecord) => void
}) {
  const days = useMemo(() => {
    const map = new Map<string, AdminPaymentRecord[]>()
    for (const p of [...paid].sort((a, b) => dayOf(b).localeCompare(dayOf(a)))) {
      const d = dayOf(p)
      map.set(d, [...(map.get(d) ?? []), p])
    }
    return [...map.entries()]
  }, [paid])

  return (
    <>
      <Panel title="מה נכנס">
        {days.length === 0 ? (
          <p className="py-2 text-sm text-muted">עוד לא נרשמו תשלומים בחודש הזה.</p>
        ) : (
          days.map(([day, list]) => (
            <div key={day} className="mt-3 first:mt-0">
              <div className="flex items-center justify-between border-b border-line pb-1 text-xs font-semibold text-muted">
                <span>
                  {weekdayShort(day)} {dayMonth(day)}
                </span>
                <span className="tabular-nums">{formatPrice(sum(list))}</span>
              </div>
              {list.map((p) => (
                <SettledRow key={p.id} payment={p} onUndo={() => onUndo(p)} />
              ))}
            </div>
          ))
        )}
      </Panel>
      {waived.length > 0 && (
        <Panel title="ויתורים">
          {waived.map((p) => (
            <SettledRow key={p.id} payment={p} onUndo={() => onUndo(p)} />
          ))}
        </Panel>
      )}
    </>
  )
}

function SettledRow({ payment, onUndo }: { payment: AdminPaymentRecord; onUndo: () => void }) {
  const [open, setOpen] = useState(false)
  const isPaid = payment.status === 'paid'
  return (
    <div>
      <Row className="first:border-t-0">
        <button type="button" onClick={() => setOpen((o) => !o)} className="min-w-0 flex-1 text-start">
          <div className="truncate font-semibold">{payment.client?.full_name || 'לקוחה ללא שם'}</div>
          <div className="truncate text-xs text-muted">{contextOf(payment)}</div>
        </button>
        <div className="shrink-0 text-end">
          <div className={cn('font-bold tabular-nums', !isPaid && 'text-muted line-through')}>
            {formatPrice(amount(payment))}
          </div>
          <div className="text-[11px] text-muted">
            {isPaid ? (payment.method ? PAYMENT_METHOD_LABELS[payment.method] : 'שולם') : 'ויתור'}
          </div>
        </div>
      </Row>
      {open && (
        <div className="-mt-1 flex items-center justify-between gap-2 pb-2 text-xs text-muted">
          <span className="truncate">{payment.note ?? ''}</span>
          <button type="button" onClick={onUndo} className="shrink-0 font-semibold text-ink underline underline-offset-2">
            החזרה לחוב פתוח
          </button>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// תצוגת שנה: חודש-חודש
// ---------------------------------------------------------------------------
function YearBreakdown({
  year,
  thisMonth,
  payments,
  onPick,
}: {
  year: string
  thisMonth: string
  payments: AdminPaymentRecord[]
  onPick: (ym: string) => void
}) {
  const rows = MONTHS.map((name, i) => {
    const ym = `${year}-${String(i + 1).padStart(2, '0')}`
    const list = payments.filter((p) => monthOf(p) === ym)
    const paid = list.filter((p) => p.status === 'paid')
    return {
      ym,
      name,
      income: sum(paid),
      count: paid.length,
      open: sum(list.filter((p) => p.status === 'pending')),
      future: ym > thisMonth,
    }
  }).filter((r) => !r.future)
  const max = Math.max(1, ...rows.map((r) => r.income))

  return (
    <Panel title="חודש אחרי חודש">
      {[...rows].reverse().map((r) => (
        <button
          key={r.ym}
          type="button"
          onClick={() => onPick(r.ym)}
          className="flex w-full items-center gap-3 border-t border-line py-2.5 text-start text-sm first:border-t-0 hover:bg-surface"
        >
          <span className={cn('w-16 shrink-0 font-semibold', r.ym === thisMonth && 'underline underline-offset-4')}>
            {r.name}
          </span>
          <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-surface">
            <span className="absolute inset-y-0 start-0 rounded-full bg-ink" style={{ width: `${(r.income / max) * 100}%` }} />
          </span>
          <span className="w-20 shrink-0 text-end font-bold tabular-nums">{formatPrice(r.income)}</span>
          <span className="hidden w-24 shrink-0 text-end text-xs text-warn sm:block">
            {r.open > 0 ? `פתוח ${formatPrice(r.open)}` : ''}
          </span>
          <span className="shrink-0 text-muted"><IconForward size={14} /></span>
        </button>
      ))}
    </Panel>
  )
}

// ---------------------------------------------------------------------------
// גיליון "סימון כשולם"
// ---------------------------------------------------------------------------
function MarkPaidSheet({
  payment,
  onClose,
  onWaive,
  onConfirm,
}: {
  payment: AdminPaymentRecord
  onClose: () => void
  onWaive: () => void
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
      <button
        type="button"
        onClick={onWaive}
        disabled={saving}
        className="mt-3 w-full text-center text-sm font-semibold text-muted hover:text-ink"
      >
        לא לגבות את החיוב הזה (ויתור)
      </button>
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
