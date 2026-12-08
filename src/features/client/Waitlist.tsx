import { useCallback, useEffect, useState } from 'react'
import { formatHours } from '@/lib/format'
import { Button, Input, Sheet, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { addDays, dayMonth, israelToday } from '@/lib/time'
import type { BookingLocation, ServiceSlug } from '@/lib/types'

const HOURS = Array.from({ length: 16 }, (_, i) => `${String(i + 7).padStart(2, '0')}:00`)
const SERVICE_NAMES: Record<ServiceSlug, string> = {
  mat: 'מזרן',
  equipment: 'מכשירים',
  rehab: 'שיקומי',
}

interface Props {
  service: ServiceSlug
  location: BookingLocation
  onDone: () => void
}

/** "עדכנו אותי אם מתפנה": טווח ימים ושעות. ההודעות נשלחות מ-waitlist-notify. */
export function WaitlistForm({ service, location, onDone }: Props) {
  const toast = useToast()
  const today = israelToday()
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(addDays(today, 14))
  const [timeFrom, setTimeFrom] = useState(HOURS[0])
  const [timeTo, setTimeTo] = useState(HOURS[HOURS.length - 1])
  const [saving, setSaving] = useState(false)

  const valid = from >= today && to >= from && to <= addDays(from, 60) && timeTo >= timeFrom

  async function save() {
    setSaving(true)
    const { error } = await supabase.from('waitlist_requests').insert({
      service_slug: service,
      location_mode: location,
      date_from: from,
      date_to: to,
      time_from: timeFrom,
      time_to: timeTo,
    })
    setSaving(false)
    if (error) {
      toast.error(
        error.message.includes('waitlist_limit')
          ? 'יש כבר 5 בקשות פתוחות. אפשר להסיר אחת ב"השיעורים שלי".'
          : 'השמירה נכשלה. אפשר לנסות שוב.',
      )
      return
    }
    toast.success('נעדכן אותך כשיתפנה מועד')
    onDone()
  }

  const hourSelect = (label: string, value: string, onChange: (v: string) => void) => (
    <label className="block min-w-0 flex-1 text-sm font-medium text-ink">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 h-12 w-full rounded-[var(--radius-btn)] border border-line bg-card px-3 text-base text-ink"
      >
        {HOURS.map((h) => (
          <option key={h}>{h}</option>
        ))}
      </select>
    </label>
  )

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        כשמתפנה מועד בטווח הזה נשלחת הודעה. מי שמזמינה ראשונה מקבלת.
      </p>
      <div className="flex gap-3">
        <div className="min-w-0 flex-1">
          <Input label="מתאריך" type="date" min={today} value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="min-w-0 flex-1">
          <Input label="עד תאריך" type="date" min={from} max={addDays(from || today, 60)} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      <div className="flex gap-3">
        {hourSelect('משעה', timeFrom, setTimeFrom)}
        {hourSelect('עד שעה', timeTo, setTimeTo)}
      </div>
      <Button fullWidth loading={saving} disabled={!valid} onClick={save}>
        עדכנו אותי
      </Button>
    </div>
  )
}

/** כפתור שפותח את הטופס בגיליון. */
export function WaitlistButton({ service, location }: Omit<Props, 'onDone'>) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="ghost" fullWidth className="mt-4" onClick={() => setOpen(true)}>
        לא מצאת שעה? עדכנו אותי אם מתפנה
      </Button>
      {open && (
        <Sheet open title="עדכנו אותי אם מתפנה" onClose={() => setOpen(false)}>
          <WaitlistForm service={service} location={location} onDone={() => setOpen(false)} />
        </Sheet>
      )}
    </>
  )
}

interface Row {
  id: string
  service_slug: ServiceSlug
  date_from: string
  date_to: string
  time_from: string
  time_to: string
}

/** הבקשות הפתוחות, עם הסרה. */
export function WaitlistList() {
  const toast = useToast()
  const [rows, setRows] = useState<Row[]>([])

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('waitlist_requests')
      .select('id, service_slug, date_from, date_to, time_from, time_to')
      .eq('status', 'active')
      .gte('date_to', israelToday())
      .order('created_at')
    setRows((data as Row[]) ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function remove(id: string) {
    const { error } = await supabase.from('waitlist_requests').delete().eq('id', id)
    if (error) toast.error('ההסרה נכשלה. אפשר לנסות שוב.')
    else toast.success('הבקשה הוסרה')
    load()
  }

  if (rows.length === 0) return null

  return (
    <section className="mt-7">
      <h2 className="mb-2 text-sm font-semibold text-ink/70">מחכה שיתפנה</h2>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li
            key={r.id}
            className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-line bg-card px-4 py-3 text-sm"
          >
            <span className="min-w-0 text-ink">
              <span className="font-bold">{SERVICE_NAMES[r.service_slug]}</span>
              <span className="block tabular-nums text-muted">
                {dayMonth(r.date_from)} עד {dayMonth(r.date_to)} ·{' '}
                <bdi dir="ltr">
                  {formatHours(r.time_from, r.time_to)}
                </bdi>
              </span>
            </span>
            <button type="button" className="shrink-0 py-2 font-semibold text-danger" onClick={() => remove(r.id)}>
              הסרה
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
