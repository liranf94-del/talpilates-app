import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { AppShell } from '@/components/AppShell'
import { Button, Card, Input, Sheet, Skeleton, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import {
  useAvailabilityBlocks,
  useAvailabilityRules,
} from '@/hooks/useAvailabilityAdmin'
import type { AvailabilityRule } from '@/hooks/useAvailabilityAdmin'
import { formatDateShort, formatTime, WEEKDAYS } from '@/lib/format'
import { SERVICE_LABELS } from '@/lib/types'
import type { ServiceSlug } from '@/lib/types'
import { ShareAvailability } from './ShareAvailability'
import { cn } from '@/lib/cn'

const SLOT_LENGTHS = [45, 50, 60]
const ALL_SLUGS: ServiceSlug[] = ['mat', 'equipment', 'rehab']
const SERVICE_SHORT: Record<ServiceSlug, string> = {
  mat: 'מזרן',
  equipment: 'מכשירים',
  rehab: 'שיקומי',
}
const LOCATION_OPTIONS: { value: string | null; label: string; short: string }[] = [
  { value: null, label: 'ללא מיקום קבוע', short: '' },
  { value: 'tal_oranit', label: 'אצל טל באורנית', short: 'אורנית' },
  { value: 'tal_kfar_yona', label: 'אצל טל בכפר יונה', short: 'כפר יונה' },
  { value: 'client_home', label: 'אצלך בבית', short: 'בבית' },
  { value: 'consult', label: 'ייעוץ', short: 'ייעוץ' },
]

interface RangeValues {
  weekday: number
  start_time: string
  end_time: string
  slot_minutes: number
  allowed_services: ServiceSlug[] | null
  location_mode: string | null
}

function todayStr(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
  }).format(new Date())
}
function servicesShort(slugs: ServiceSlug[] | null): string {
  if (!slugs || slugs.length === 0) return 'כל השירותים'
  return slugs.map((s) => SERVICE_SHORT[s]).join(', ')
}
function locationShort(mode: string | null): string {
  return LOCATION_OPTIONS.find((o) => o.value === mode)?.short ?? ''
}

type ConfirmState = {
  title: string
  message: string
  confirmLabel: string
  onConfirm: () => void
}

export function AvailabilityManager() {
  const toast = useToast()
  const rules = useAvailabilityRules()
  const blocks = useAvailabilityBlocks()
  const [generating, setGenerating] = useState(false)
  const [rangeSheet, setRangeSheet] = useState<{
    weekday: number
    rule?: AvailabilityRule
  } | null>(null)
  const [oneTimeOpen, setOneTimeOpen] = useState(false)
  const [blockOpen, setBlockOpen] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)

  const rulesByDay = useMemo(() => {
    const map: Record<number, AvailabilityRule[]> = {}
    for (let d = 0; d < 7; d++) map[d] = []
    for (const r of rules.rules ?? []) map[r.weekday]?.push(r)
    return map
  }, [rules.rules])

  async function saveRange(values: RangeValues, ruleId?: string) {
    const payload = {
      weekday: values.weekday,
      start_time: values.start_time,
      end_time: values.end_time,
      slot_minutes: values.slot_minutes,
      allowed_services: values.allowed_services,
      location_mode: values.location_mode,
    }
    const { error } = ruleId
      ? await rules.update(ruleId, payload)
      : await rules.create(payload)
    if (error) {
      toast.error('שמירה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success(ruleId ? 'הטווח עודכן' : 'הטווח נוסף')
    setRangeSheet(null)
  }

  async function generate() {
    setGenerating(true)
    const { data, error } = await supabase.functions.invoke(
      'generate-availability',
      { body: {} },
    )
    setGenerating(false)
    if (error) {
      toast.error('יצירת הזמינות נכשלה. אפשר לנסות שוב.')
      return
    }
    const created = data?.created ?? 0
    toast.success(
      created > 0
        ? `נוצרו ${created} מועדים חדשים`
        : 'לא נוצרו מועדים חדשים — ייתכן שהם כבר קיימים.',
    )
  }

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <header>
          <p className="text-sm text-muted">לוח ניהול</p>
          <h1 className="text-2xl font-extrabold text-ink">זמינות שבועית</h1>
          <p className="mt-1 text-sm text-muted">
            הגדרת ימים ושעות שבהם אפשר לקבוע שיעור.
          </p>
        </header>
        <ShareAvailability />

        {/* לוח שבועי — 7 ימים */}
        <div className="mt-6 space-y-3">
          {rules.loading
            ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)
            : WEEKDAYS.map((name, weekday) => (
                <DayCard
                  key={weekday}
                  dayName={name}
                  ranges={rulesByDay[weekday] ?? []}
                  onAdd={() => setRangeSheet({ weekday })}
                  onEdit={(rule) => setRangeSheet({ weekday, rule })}
                  onRemove={(rule) =>
                    setConfirm({
                      title: 'הסרת טווח',
                      message: `להסיר את הטווח ${formatTime(rule.start_time)}–${formatTime(rule.end_time)}?`,
                      confirmLabel: 'הסרה',
                      onConfirm: () => rules.remove(rule.id),
                    })
                  }
                  onClearDay={() =>
                    setConfirm({
                      title: `סימון יום ${name} כלא זמין`,
                      message: 'כל הטווחים של היום הזה יוסרו. אפשר להוסיף מחדש בכל עת.',
                      confirmLabel: 'סימון כלא זמין',
                      onConfirm: () => rules.removeDay(weekday),
                    })
                  }
                />
              ))}
        </div>

        {/* זמינות חד-פעמית */}
        <Section title="זמינות חד-פעמית" onAdd={() => setOneTimeOpen(true)}>
          <p className="py-1 text-sm text-muted">
            פתיחת תאריך ושעה בודדים — חריג מחוץ ללוח השבועי.
          </p>
        </Section>

        {/* חופשות וימים חסומים */}
        <Section title="חופשות וימים חסומים" onAdd={() => setBlockOpen(true)}>
          {blocks.loading && <Skeleton className="h-12" />}
          {blocks.blocks?.length === 0 && (
            <p className="py-1 text-sm text-muted">
              אין תאריכים חסומים. אפשר לחסום ימי חופשה או ימים לא זמינים.
            </p>
          )}
          <div className="space-y-2">
            {blocks.blocks?.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-2xl bg-surface px-4 py-3"
              >
                <div>
                  <div className="text-sm font-semibold text-ink">
                    {formatDateShort(b.start_date)}
                    {b.end_date !== b.start_date &&
                      ` – ${formatDateShort(b.end_date)}`}
                  </div>
                  {b.reason && (
                    <div className="text-xs text-muted">{b.reason}</div>
                  )}
                </div>
                <button
                  onClick={() =>
                    setConfirm({
                      title: 'הסרת חסימה',
                      message: 'התאריכים האלה יחזרו להיות זמינים ליצירת מועדים.',
                      confirmLabel: 'הסרה',
                      onConfirm: () => blocks.remove(b.id),
                    })
                  }
                  className="rounded-full px-2 py-1 text-sm text-danger hover:bg-bg"
                >
                  הסרה
                </button>
              </div>
            ))}
          </div>
        </Section>

        {/* יצירת מועדים — פעולה ראשית בתחתית */}
        <Card className="mt-8 border border-line">
          <h2 className="font-bold text-ink">יצירת מועדים</h2>
          <p className="mt-1 text-sm text-muted">
            המערכת תיצור מועדים פתוחים לפי הזמינות השבועית שהוגדרה, ל-30 הימים
            הקרובים.
          </p>
          <Button
            fullWidth
            size="lg"
            className="mt-4"
            loading={generating}
            onClick={generate}
          >
            יצירת זמינות לחודש הקרוב
          </Button>
        </Card>
      </div>

      {rangeSheet && (
        <RangeFormSheet
          weekday={rangeSheet.weekday}
          rule={rangeSheet.rule}
          dayName={WEEKDAYS[rangeSheet.weekday]}
          onClose={() => setRangeSheet(null)}
          onSave={saveRange}
        />
      )}
      {oneTimeOpen && <OneTimeSheet onClose={() => setOneTimeOpen(false)} />}
      {blockOpen && (
        <BlockSheet
          onClose={() => setBlockOpen(false)}
          onCreate={blocks.create}
        />
      )}
      {confirm && (
        <ConfirmSheet {...confirm} onClose={() => setConfirm(null)} />
      )}
    </AppShell>
  )
}

// ---------------------------------------------------------------------------
// כרטיס יום
// ---------------------------------------------------------------------------
function DayCard({
  dayName,
  ranges,
  onAdd,
  onEdit,
  onRemove,
  onClearDay,
}: {
  dayName: string
  ranges: AvailabilityRule[]
  onAdd: () => void
  onEdit: (rule: AvailabilityRule) => void
  onRemove: (rule: AvailabilityRule) => void
  onClearDay: () => void
}) {
  const available = ranges.length > 0
  return (
    <Card className="border border-line">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-ink">{`יום ${dayName}`}</h3>
        {available && (
          <button
            onClick={onClearDay}
            className="text-xs font-medium text-muted hover:text-danger"
          >
            סימון כלא זמינה
          </button>
        )}
      </div>

      {available ? (
        <div className="mt-2 divide-y divide-line">
          {ranges.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 py-2.5">
              <button
                onClick={() => onEdit(r)}
                className="flex-1 text-right"
              >
                <div className="font-semibold text-ink">
                  {formatTime(r.start_time)}–{formatTime(r.end_time)}
                </div>
                <div className="text-xs text-muted">
                  כל {r.slot_minutes} דק׳ · {servicesShort(r.allowed_services)}
                  {locationShort(r.location_mode) &&
                    ` · ${locationShort(r.location_mode)}`}
                </div>
              </button>
              <button
                onClick={() => onRemove(r)}
                aria-label="הסרת טווח"
                className="rounded-full px-2 py-1 text-sm text-danger hover:bg-bg"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-1 text-sm text-muted">לא זמינה ביום זה.</p>
      )}

      <button
        onClick={onAdd}
        className="mt-3 w-full rounded-2xl border border-dashed border-line py-2.5 text-sm font-semibold text-accent transition-colors hover:bg-accent-soft"
      >
        + הוספת טווח
      </button>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// בלוקי עזר
// ---------------------------------------------------------------------------
function Section({
  title,
  onAdd,
  children,
}: {
  title: string
  onAdd: () => void
  children: ReactNode
}) {
  return (
    <section className="mt-8">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-bold text-ink">{title}</h2>
        <button
          onClick={onAdd}
          className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-semibold text-accent"
        >
          + הוספה
        </button>
      </div>
      {children}
    </section>
  )
}

function ServiceChips({
  value,
  onChange,
}: {
  value: ServiceSlug[]
  onChange: (v: ServiceSlug[]) => void
}) {
  return (
    <div>
      <div className="mb-1.5 text-sm font-medium text-ink">
        שירותים <span className="font-normal text-muted">(ריק = הכל)</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {ALL_SLUGS.map((s) => {
          const on = value.includes(s)
          return (
            <button
              key={s}
              type="button"
              onClick={() =>
                onChange(on ? value.filter((x) => x !== s) : [...value, s])
              }
              className={cn(
                'rounded-full border px-3 py-1.5 text-sm transition-colors',
                on
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-line text-muted',
              )}
            >
              {SERVICE_LABELS[s]}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function ConfirmSheet({
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
}: ConfirmState & { onClose: () => void }) {
  return (
    <Sheet open onClose={onClose} variant="center" title={title}>
      <p className="text-sm text-muted">{message}</p>
      <div className="mt-5 flex gap-3">
        <Button
          variant="danger"
          fullWidth
          onClick={() => {
            onConfirm()
            onClose()
          }}
        >
          {confirmLabel}
        </Button>
        <Button variant="secondary" fullWidth onClick={onClose}>
          ביטול
        </Button>
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------
// Sheet: הוספת/עריכת טווח
// ---------------------------------------------------------------------------
function RangeFormSheet({
  weekday,
  rule,
  dayName,
  onClose,
  onSave,
}: {
  weekday: number
  rule?: AvailabilityRule
  dayName: string
  onClose: () => void
  onSave: (values: RangeValues, ruleId?: string) => void | Promise<void>
}) {
  const toast = useToast()
  const [start, setStart] = useState(rule ? rule.start_time.slice(0, 5) : '17:00')
  const [end, setEnd] = useState(rule ? rule.end_time.slice(0, 5) : '20:00')
  const [slot, setSlot] = useState(rule?.slot_minutes ?? 60)
  const [services, setServices] = useState<ServiceSlug[]>(
    rule?.allowed_services ?? [],
  )
  const [location, setLocation] = useState<string | null>(
    rule?.location_mode ?? null,
  )
  const [saving, setSaving] = useState(false)

  async function save() {
    if (end <= start) {
      toast.error('שעת הסיום צריכה להיות אחרי ההתחלה.')
      return
    }
    setSaving(true)
    await onSave(
      {
        weekday,
        start_time: start,
        end_time: end,
        slot_minutes: slot,
        allowed_services: services.length ? services : null,
        location_mode: location,
      },
      rule?.id,
    )
    setSaving(false)
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={`${rule ? 'עריכת טווח' : 'הוספת טווח'} · יום ${dayName}`}
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <Input
            type="time"
            label="משעה"
            dir="ltr"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
          <Input
            type="time"
            label="עד שעה"
            dir="ltr"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </div>

        <div>
          <div className="mb-1.5 text-sm font-medium text-ink">משך כל סלוט</div>
          <div className="flex gap-2">
            {SLOT_LENGTHS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSlot(m)}
                className={cn(
                  'flex-1 rounded-2xl border py-2.5 text-sm font-medium',
                  slot === m
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-line text-muted',
                )}
              >
                {m} דק׳
              </button>
            ))}
          </div>
        </div>

        <ServiceChips value={services} onChange={setServices} />

        <div>
          <div className="mb-1.5 text-sm font-medium text-ink">מיקום</div>
          <div className="flex flex-wrap gap-2">
            {LOCATION_OPTIONS.map((o) => (
              <button
                key={o.label}
                type="button"
                onClick={() => setLocation(o.value)}
                className={cn(
                  'rounded-full border px-3 py-1.5 text-sm transition-colors',
                  location === o.value
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-line text-muted',
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <Button fullWidth size="lg" loading={saving} onClick={save}>
          {rule ? 'שמירת הטווח' : 'הוספת הטווח'}
        </Button>
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------
// Sheet: מועד חד-פעמי → שורה בודדת ב-availability
// ---------------------------------------------------------------------------
function OneTimeSheet({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const [date, setDate] = useState('')
  const [start, setStart] = useState('18:00')
  const [end, setEnd] = useState('19:00')
  const [services, setServices] = useState<ServiceSlug[]>([])
  const [saving, setSaving] = useState(false)

  async function save() {
    if (!date) {
      toast.error('יש לבחור תאריך.')
      return
    }
    if (end <= start) {
      toast.error('שעת הסיום צריכה להיות אחרי ההתחלה.')
      return
    }
    setSaving(true)
    const { error } = await supabase.from('availability').insert({
      date,
      start_time: start,
      end_time: end,
      allowed_services: services.length ? services : null,
      status: 'open',
    })
    setSaving(false)
    if (error) {
      toast.error('שמירה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success('המועד נפתח')
    onClose()
  }

  return (
    <Sheet open onClose={onClose} title="פתיחת מועד חד-פעמי">
      <div className="space-y-4">
        <Input
          type="date"
          label="תאריך"
          dir="ltr"
          min={todayStr()}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            type="time"
            label="משעה"
            dir="ltr"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
          <Input
            type="time"
            label="עד שעה"
            dir="ltr"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </div>
        <ServiceChips value={services} onChange={setServices} />
        <Button fullWidth size="lg" loading={saving} onClick={save}>
          פתיחת המועד
        </Button>
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------
// Sheet: חסימת תאריכים
// ---------------------------------------------------------------------------
function BlockSheet({
  onClose,
  onCreate,
}: {
  onClose: () => void
  onCreate: ReturnType<typeof useAvailabilityBlocks>['create']
}) {
  const toast = useToast()
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)

  async function save() {
    if (!startDate || !endDate) {
      toast.error('יש לבחור תאריך התחלה וסיום.')
      return
    }
    if (endDate < startDate) {
      toast.error('תאריך הסיום צריך להיות אחרי ההתחלה.')
      return
    }
    setSaving(true)
    const { error } = await onCreate({
      start_date: startDate,
      end_date: endDate,
      reason: reason.trim() || null,
    })
    setSaving(false)
    if (error) {
      toast.error('שמירה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success('התאריכים נחסמו')
    onClose()
  }

  return (
    <Sheet open onClose={onClose} title="חסימת תאריכים">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input
            type="date"
            label="מתאריך"
            dir="ltr"
            min={todayStr()}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <Input
            type="date"
            label="עד תאריך"
            dir="ltr"
            min={startDate || todayStr()}
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
        <Input
          label="סיבה (לא חובה)"
          placeholder="חופשה, יום אישי…"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <Button fullWidth size="lg" loading={saving} onClick={save}>
          חסימת התאריכים
        </Button>
      </div>
    </Sheet>
  )
}
