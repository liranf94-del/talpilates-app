import { useMemo, useState } from 'react'
import { AppShell } from '@/components/AppShell'
import { Page, PageHeader } from '@/components/Page'
import { IconPlus } from '@/components/icons'
import { AddButton, Panel, Row } from './client/Panel'
import { Button, Input, Sheet, Skeleton, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import {
  useAvailabilityBlocks,
  useAvailabilityRules,
} from '@/hooks/useAvailabilityAdmin'
import type { AvailabilityRule } from '@/hooks/useAvailabilityAdmin'
import { formatDateShort, WEEKDAYS, formatHours } from '@/lib/format'
import { SERVICE_LABELS } from '@/lib/types'
import type { ServiceSlug } from '@/lib/types'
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
      <Page width="wide">
        <PageHeader
          title="זמינות"
          subtitle="השעות הקבועות שבהן אפשר לקבוע שיעור. מהן נפתחים מועדים ל-30 הימים הקרובים."
          action={
            <Button size="sm" loading={generating} onClick={generate}>
              פתיחת מועדים
            </Button>
          }
        />

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* השבוע הקבוע: שורה לכל יום */}
          <Panel title="שבוע קבוע">
            {rules.loading
              ? [0, 1, 2].map((i) => <Skeleton key={i} className="mt-2 h-12" />)
              : WEEKDAYS.map((name, weekday) => (
                  <DayRow
                    key={weekday}
                    dayName={name}
                    ranges={rulesByDay[weekday] ?? []}
                    onAdd={() => setRangeSheet({ weekday })}
                    onEdit={(rule) => setRangeSheet({ weekday, rule })}
                  />
                ))}
          </Panel>

          <div className="space-y-4">
            <Panel title="חופשות וימים סגורים" action={<AddButton onClick={() => setBlockOpen(true)}>חסימה</AddButton>}>
              {blocks.loading && <Skeleton className="h-12" />}
              {blocks.blocks?.length === 0 && (
                <p className="py-1 text-sm text-muted">אין ימים סגורים.</p>
              )}
              {blocks.blocks?.map((b) => (
                <Row key={b.id}>
                  <div className="min-w-0">
                    <div className="font-semibold">
                      {formatDateShort(b.start_date)}
                      {b.end_date !== b.start_date && ` עד ${formatDateShort(b.end_date)}`}
                    </div>
                    {b.reason && <div className="truncate text-xs text-muted">{b.reason}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirm({
                        title: 'פתיחת הימים מחדש',
                        message: 'התאריכים האלה יחזרו להיות פתוחים לשיעורים.',
                        confirmLabel: 'פתיחה מחדש',
                        onConfirm: () => blocks.remove(b.id),
                      })
                    }
                    className="shrink-0 text-sm font-semibold text-muted hover:text-ink"
                  >
                    הסרה
                  </button>
                </Row>
              ))}
            </Panel>

            <Panel title="מועד חד-פעמי" action={<AddButton onClick={() => setOneTimeOpen(true)}>מועד</AddButton>}>
              <p className="text-sm text-muted">פתיחת תאריך ושעה בודדים, מחוץ לשבוע הקבוע.</p>
            </Panel>
          </div>
        </div>
      </Page>

      {rangeSheet && (
        <RangeFormSheet
          weekday={rangeSheet.weekday}
          rule={rangeSheet.rule}
          dayName={WEEKDAYS[rangeSheet.weekday]}
          onClose={() => setRangeSheet(null)}
          onSave={saveRange}
          onRemove={() => {
            const rule = rangeSheet.rule!
            setRangeSheet(null)
            setConfirm({
              title: 'מחיקת שעות',
              message: `למחוק את ${formatHours(rule.start_time, rule.end_time)} ביום ${WEEKDAYS[rule.weekday]}?`,
              confirmLabel: 'מחיקה',
              onConfirm: () => rules.remove(rule.id),
            })
          }}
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
// שורת יום: שם, טווחי השעות (לחיצה = עריכה), והוספה
// ---------------------------------------------------------------------------
function DayRow({
  dayName,
  ranges,
  onAdd,
  onEdit,
}: {
  dayName: string
  ranges: AvailabilityRule[]
  onAdd: () => void
  onEdit: (rule: AvailabilityRule) => void
}) {
  return (
    <div className="flex items-start gap-3 border-t border-line py-2.5 first:border-t-0">
      <div className="w-14 shrink-0 pt-1.5 font-bold">{dayName}</div>
      <div className="flex min-w-0 flex-1 flex-wrap gap-2">
        {ranges.length === 0 && <span className="pt-1.5 text-sm text-muted">סגור</span>}
        {ranges.map((r) => {
          const details = [
            r.slot_minutes !== 60 ? `כל ${r.slot_minutes} דק׳` : null,
            r.allowed_services?.length ? servicesShort(r.allowed_services) : null,
            locationShort(r.location_mode) || null,
          ].filter(Boolean)
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => onEdit(r)}
              className="rounded-xl border border-line bg-card px-3 py-1.5 text-start hover:bg-surface"
            >
              <div dir="ltr" className="text-end text-sm font-bold tabular-nums">
                {formatHours(r.start_time, r.end_time)}
              </div>
              {details.length > 0 && <div className="text-[11px] text-muted">{details.join(', ')}</div>}
            </button>
          )
        })}
      </div>
      <button
        type="button"
        onClick={onAdd}
        aria-label={`הוספת שעות ליום ${dayName}`}
        className="grid size-9 shrink-0 place-items-center rounded-full border border-line hover:bg-surface"
      >
        <IconPlus size={16} />
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// בלוקי עזר
// ---------------------------------------------------------------------------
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
  onRemove,
}: {
  weekday: number
  rule?: AvailabilityRule
  dayName: string
  onClose: () => void
  onRemove?: () => void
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
          {rule ? 'שמירת השעות' : 'הוספת השעות'}
        </Button>
        {rule && onRemove && (
          <button
            type="button"
            disabled={saving}
            onClick={onRemove}
            className="w-full text-center text-sm font-semibold text-danger"
          >
            מחיקת השעות האלה
          </button>
        )}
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
