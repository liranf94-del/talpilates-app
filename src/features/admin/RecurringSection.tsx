import { useCallback, useEffect, useState } from 'react'
import { Button, Input, useToast } from '@/components/ui'
import { useServices } from '@/hooks/useServices'
import { supabase } from '@/lib/supabase'
import { LOCATION_LABELS } from '@/lib/types'
import type { RecurringBooking } from '@/lib/types'
import { invokeAdminPackages } from './adminPackagesApi'

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
const SELECT_CLASS = 'h-12 w-full rounded-2xl border border-line bg-bg px-3 text-[15px] text-ink'

/** שיעור שבועי קבוע של מתאמנת (admin). */
export function RecurringSection({ clientId }: { clientId: string }) {
  const toast = useToast()
  const { services } = useServices()
  const [rules, setRules] = useState<RecurringBooking[]>([])
  const [adding, setAdding] = useState(false)
  const [ending, setEnding] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [serviceId, setServiceId] = useState('')
  const [weekday, setWeekday] = useState('0')
  const [time, setTime] = useState('')
  const [location, setLocation] = useState('tal_oranit')
  const [address, setAddress] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('recurring_bookings')
      .select('*')
      .eq('client_id', clientId)
      .eq('status', 'active')
      .order('weekday')
    setRules((data as RecurringBooking[]) ?? [])
  }, [clientId])

  useEffect(() => {
    void load()
  }, [load])

  const service = services?.find((s) => s.id === serviceId) ?? services?.[0]
  const isMat = service?.slug === 'mat'

  async function create() {
    setSaving(true)
    const { data, error } = await invokeAdminPackages({
      action: 'recurring_create',
      client_id: clientId,
      service_id: service?.id,
      weekday: Number(weekday),
      start_time: time,
      location,
      address,
    })
    setSaving(false)
    if (error) {
      toast.error(error)
      return
    }
    const booked = Number(data?.booked ?? 0)
    toast.success(
      booked
        ? `נשמר. נקבעו ${booked} שיעורים ב-4 השבועות הקרובים`
        : 'נשמר. אין כרגע מועד פתוח מתאים, השיעורים ייקבעו כשייפתח',
    )
    setAdding(false)
    await load()
  }

  async function end(id: string) {
    setSaving(true)
    const { data, error } = await invokeAdminPackages({ action: 'recurring_cancel', recurring_id: id })
    setSaving(false)
    if (error) {
      toast.error(error)
      return
    }
    toast.success(`השיעור הקבוע הסתיים. בוטלו ${Number(data?.cancelled ?? 0)} שיעורים עתידיים`)
    setEnding(null)
    await load()
  }

  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-ink">שיעור קבוע</h3>
        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-semibold text-accent"
          >
            + קביעה
          </button>
        )}
      </div>

      {rules.length === 0 && !adding && <p className="text-sm text-muted">אין שיעור קבוע.</p>}

      <div className="space-y-2">
        {rules.map((r) => (
          <div key={r.id} className="rounded-2xl border border-line bg-surface px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-ink">
                  יום {DAYS[r.weekday]} ב-<span className="num">{r.start_time.slice(0, 5)}</span>
                </div>
                <div className="text-xs text-muted">
                  {services?.find((s) => s.id === r.service_id)?.name}
                  {' · '}
                  {r.location_mode === 'client_home' ? 'בבית הלקוחה' : LOCATION_LABELS[r.location_mode]}
                </div>
              </div>
              {ending !== r.id && (
                <button
                  type="button"
                  onClick={() => setEnding(r.id)}
                  className="shrink-0 text-xs font-medium text-danger"
                >
                  סיום
                </button>
              )}
            </div>
            {ending === r.id && (
              <div className="mt-2">
                <p className="text-xs text-muted">השיעורים העתידיים שנקבעו ממנו יבוטלו בלי חיוב.</p>
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="danger" loading={saving} onClick={() => end(r.id)}>
                    סיום וביטול
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEnding(null)}>
                    חזרה
                  </Button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {adding && (
        <div className="mt-3 space-y-3 rounded-2xl border border-line bg-bg p-3">
          <select aria-label="שירות" className={SELECT_CLASS} value={service?.id ?? ''} onChange={(e) => setServiceId(e.target.value)}>
            {services?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">יום</label>
              <select aria-label="יום" className={SELECT_CLASS} value={weekday} onChange={(e) => setWeekday(e.target.value)}>
                {DAYS.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <Input type="time" label="שעה" dir="ltr" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          {isMat && (
            <select aria-label="מיקום" className={SELECT_CLASS} value={location} onChange={(e) => setLocation(e.target.value)}>
              <option value="tal_oranit">אצל טל באורנית</option>
              <option value="client_home">בבית הלקוחה</option>
            </select>
          )}
          {isMat && location === 'client_home' && (
            <Input label="כתובת" value={address} onChange={(e) => setAddress(e.target.value)} />
          )}
          <p className="text-xs text-muted">
            נקבע רק כשיש מועד פתוח באותה שעה. ויתור על שבוע בודד: מבטלים את אותו שיעור.
          </p>
          <div className="flex gap-2">
            <Button fullWidth loading={saving} disabled={!time || !service} onClick={create}>
              שמירה
            </Button>
            <Button variant="secondary" fullWidth onClick={() => setAdding(false)}>
              ביטול
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
