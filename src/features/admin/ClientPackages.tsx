import { useState } from 'react'
import { Button, Input, Sheet, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useAdminClientPackages } from '@/hooks/useAdminPackages'
import { usePlans } from '@/hooks/usePackages'
import type { PackageUsageRow, PunchCardWithPlan } from '@/hooks/usePackages'
import type { Plan, PunchCardFreeze, ServiceSlug } from '@/lib/types'
import { cardState, freezeText, openFreeze, unusedText } from '@/lib/packages'
import { invokeAdminPackages } from './adminPackagesApi'
import { RecurringSection } from './RecurringSection'
import { cn } from '@/lib/cn'

const USAGE_LABEL: Record<string, string> = {
  completed: 'הושלם',
  no_show: 'אי-הגעה',
  late_cancel: 'ביטול מאוחר',
  manual: 'ידני',
}

function todayStr(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
  }).format(new Date())
}
function addDaysStr(s: string, n: number): string {
  const d = new Date(`${s}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  const pad = (x: number) => String(x).padStart(2, '0')
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}
function fmt(s: string): string {
  return new Intl.DateTimeFormat('he-IL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date(`${s}T12:00:00Z`))
}

export function ClientPackages({
  clientId,
  onChanged,
}: {
  clientId: string
  onChanged?: () => void
}) {
  const { session } = useAuth()
  const toast = useToast()
  const { cards, usages, freezes, createCard, updateCard, reload } =
    useAdminClientPackages(clientId)
  const { plans } = usePlans()
  const [adding, setAdding] = useState(false)
  const [restoreTarget, setRestoreTarget] = useState<PackageUsageRow | null>(
    null,
  )

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-ink">חבילות ויתרות</h3>
        {!adding && (
          <button
            onClick={() => setAdding(true)}
            className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-semibold text-accent"
          >
            + הוספה
          </button>
        )}
      </div>

      {cards.length === 0 && !adding && (
        <p className="text-sm text-muted">אין עדיין חבילות ללקוחה זו.</p>
      )}

      <div className="space-y-2">
        {cards.map((c) => (
          <CardRow
            key={c.id}
            card={c}
            freeze={openFreeze(freezes, c.id)}
            onChanged={async () => {
              await reload()
              onChanged?.()
            }}
            onSaveRemaining={async (remaining) => {
              const { error } = await updateCard(c.id, {
                remaining,
                status: remaining <= 0 ? 'used_up' : 'active',
              })
              if (error) toast.error('שמירה נכשלה.')
              else {
                toast.success('עודכן')
                onChanged?.()
              }
            }}
          />
        ))}
      </div>

      {adding && plans && (
        <AddForm
          plans={plans}
          onCancel={() => setAdding(false)}
          onCreate={async (payload) => {
            const { error } = await createCard({
              ...payload,
              client_id: clientId,
              created_by: session?.user.id ?? null,
              status: 'active',
            })
            if (error) {
              toast.error('הוספה נכשלה. אפשר לנסות שוב.')
              return
            }
            toast.success('החבילה נוספה')
            setAdding(false)
            onChanged?.()
          }}
        />
      )}

      {usages.length > 0 && (
        <div className="mt-4">
          <div className="mb-1 text-xs font-semibold text-muted">ניצול</div>
          <div className="space-y-1">
            {usages.slice(0, 12).map((u) => {
              const restored = Boolean(u.restored_at)
              return (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-bg px-3 py-1.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="text-ink">
                      {u.booking?.service?.name ?? 'שיעור'}
                      {u.booking?.date && ` · ${fmt(u.booking.date)}`}
                    </div>
                    <div className="text-muted">
                      {restored
                        ? 'הוחזר לחבילה'
                        : `נוכה שיעור מהחבילה · ${USAGE_LABEL[u.usage_type] ?? u.usage_type}`}
                    </div>
                  </div>
                  {!restored && (
                    <button
                      onClick={() => setRestoreTarget(u)}
                      className="shrink-0 font-medium text-accent"
                    >
                      החזרה
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      <RecurringSection clientId={clientId} />

      {restoreTarget && (
        <RestoreSheet
          usage={restoreTarget}
          onClose={() => setRestoreTarget(null)}
          onDone={async () => {
            setRestoreTarget(null)
            await reload()
            onChanged?.()
          }}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// גיליון החזרת שיעור לחבילה (תיקון ניהולי)
// ---------------------------------------------------------------------------
function RestoreSheet({
  usage,
  onClose,
  onDone,
}: {
  usage: PackageUsageRow
  onClose: () => void
  onDone: () => Promise<void>
}) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)

  async function confirm() {
    setSaving(true)
    const { data, error } = await supabase.functions.invoke(
      'restore-punch-card-usage',
      { body: { usage_id: usage.id, reason: reason.trim() || null } },
    )
    setSaving(false)
    if (error || !data?.usage) {
      toast.error('ההחזרה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success('השיעור הוחזר לחבילה')
    await onDone()
  }

  return (
    <Sheet open variant="center" title="החזרת שיעור לחבילה" onClose={onClose}>
      <p className="text-sm text-muted">
        השיעור יוחזר ליתרת החבילה של הלקוחה. פעולה זו מיועדת לתיקון טעות ניהולית.
      </p>
      <Input
        label="סיבת ההחזרה (לא חובה)"
        className="mt-3"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="למשל: סומן בטעות כהושלם"
      />
      <div className="mt-4 flex gap-3">
        <Button fullWidth loading={saving} onClick={confirm}>
          החזרת השיעור
        </Button>
        <Button
          variant="secondary"
          fullWidth
          disabled={saving}
          onClick={onClose}
        >
          ביטול
        </Button>
      </div>
    </Sheet>
  )
}

function CardRow({
  card,
  freeze,
  onChanged,
  onSaveRemaining,
}: {
  card: PunchCardWithPlan
  freeze?: PunchCardFreeze
  onChanged: () => Promise<void>
  onSaveRemaining: (remaining: number) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [val, setVal] = useState(String(card.remaining))
  const [saving, setSaving] = useState(false)
  const state = cardState(card)
  const active = state === 'active'
  const toast = useToast()
  const [freezing, setFreezing] = useState(false)
  const [from, setFrom] = useState(todayStr())
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')

  async function run(body: Record<string, unknown>, done: string) {
    setSaving(true)
    const { error } = await invokeAdminPackages(body)
    setSaving(false)
    if (error) {
      toast.error(error)
      return
    }
    toast.success(done)
    setFreezing(false)
    await onChanged()
  }

  return (
    <div
      className={cn(
        'rounded-2xl border border-line bg-surface px-4 py-3',
        !active && 'opacity-70',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-ink">
            {card.plan?.title ?? 'חבילה'}
          </div>
          <div className="text-xs text-muted">
            נותרו {card.remaining} מתוך {card.total}
            {card.expires_at && ` · עד ${fmt(card.expires_at)}`}
            {state === 'used_up' && ' · נוצלה'}
            {state === 'cancelled' && ' · בוטלה'}
          </div>
          {state === 'expired' && (
            <div className="text-xs font-semibold text-warn">
              פג תוקף · {unusedText(card.remaining)}
            </div>
          )}
          {freeze && <div className="text-xs font-semibold text-accent">{freezeText(freeze)}</div>}
        </div>
        {!editing && active && (
          <button
            onClick={() => {
              setVal(String(card.remaining))
              setEditing(true)
            }}
            className="shrink-0 text-xs font-medium text-accent"
          >
            עריכה
          </button>
        )}
      </div>

      {active && freeze && (
        <button
          type="button"
          disabled={saving}
          onClick={() => run({ action: 'unfreeze', freeze_id: freeze.id }, 'ההקפאה בוטלה')}
          className="mt-2 text-xs font-medium text-accent"
        >
          ביטול ההקפאה
        </button>
      )}
      {active && !freeze && card.expires_at && !freezing && (
        <button
          type="button"
          onClick={() => setFreezing(true)}
          className="mt-2 text-xs font-medium text-accent"
        >
          הקפאה
        </button>
      )}
      {freezing && (
        <div className="mt-2 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Input type="date" label="מתאריך" dir="ltr" value={from} onChange={(e) => setFrom(e.target.value)} />
            <Input type="date" label="עד תאריך" dir="ltr" min={from} value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Input label="סיבה (רשות, המתאמנת יכולה לראות)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <p className="text-xs text-muted">התוקף יתארך במספר ימי ההקפאה.</p>
          <div className="flex gap-2">
            <Button
              size="sm"
              loading={saving}
              disabled={!from || !to || to < from}
              onClick={() => run({ action: 'freeze', card_id: card.id, from, to, reason }, 'הכרטיסייה הוקפאה')}
            >
              שמירת הקפאה
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setFreezing(false)}>
              ביטול
            </Button>
          </div>
        </div>
      )}

      {editing && (
        <div className="mt-2 flex items-center gap-2">
          <Input
            type="number"
            dir="ltr"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            className="h-10 w-24"
          />
          <Button
            size="sm"
            loading={saving}
            onClick={async () => {
              setSaving(true)
              await onSaveRemaining(Math.max(0, Number(val) || 0))
              setSaving(false)
              setEditing(false)
            }}
          >
            שמירה
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
            ביטול
          </Button>
        </div>
      )}
    </div>
  )
}

interface NewCard {
  plan_id: string
  service_slug: ServiceSlug | null
  location_mode: string | null
  total: number
  remaining: number
  purchased_at: string
  expires_at: string | null
}

export function AddForm({
  plans,
  onCreate,
  onCancel,
}: {
  plans: Plan[]
  onCreate: (payload: NewCard) => Promise<void>
  onCancel: () => void
}) {
  const toast = useToast()
  // חבילות/מנויים בלבד (לא שיעור בודד) להקצאה ידנית
  const assignable = plans.filter((p) => p.plan_type !== 'single')
  const [planId, setPlanId] = useState(assignable[0]?.id ?? '')
  const [purchased, setPurchased] = useState(todayStr())
  const [lessons, setLessons] = useState(
    String(assignable[0]?.lessons_count ?? ''),
  )
  const [saving, setSaving] = useState(false)

  const plan = assignable.find((p) => p.id === planId)
  const expires =
    plan?.validity_days != null ? addDaysStr(purchased, plan.validity_days) : null

  async function save() {
    const count = Number(lessons)
    if (!planId || !count || count < 1) {
      toast.error('יש לבחור מסלול ומספר שיעורים.')
      return
    }
    setSaving(true)
    await onCreate({
      plan_id: planId,
      service_slug: plan?.service_slug ?? null,
      location_mode: plan?.location_mode ?? null,
      total: count,
      remaining: count,
      purchased_at: purchased,
      expires_at: expires,
    })
    setSaving(false)
  }

  return (
    <div className="mt-3 space-y-3 rounded-2xl border border-line bg-bg p-3">
      <div>
        <label className="mb-1 block text-sm font-medium text-ink">מסלול</label>
        <select
          value={planId}
          onChange={(e) => {
            setPlanId(e.target.value)
            const p = assignable.find((x) => x.id === e.target.value)
            setLessons(String(p?.lessons_count ?? ''))
          }}
          className="h-12 w-full rounded-2xl border border-line bg-bg px-3 text-[15px] text-ink"
        >
          {assignable.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Input
          type="date"
          label="תאריך רכישה"
          dir="ltr"
          value={purchased}
          onChange={(e) => setPurchased(e.target.value)}
        />
        <Input
          type="number"
          label="מספר שיעורים"
          dir="ltr"
          value={lessons}
          onChange={(e) => setLessons(e.target.value)}
        />
      </div>

      <p className="text-xs text-muted">
        {expires ? `בתוקף עד ${fmt(expires)}` : 'ללא תאריך תפוגה'}
      </p>

      <div className="flex gap-2">
        <Button fullWidth loading={saving} onClick={save}>
          הוספת חבילה
        </Button>
        <Button variant="secondary" fullWidth onClick={onCancel}>
          ביטול
        </Button>
      </div>
    </div>
  )
}
