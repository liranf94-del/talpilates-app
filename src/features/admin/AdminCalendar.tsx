import { IconBack, IconForward } from '@/components/icons'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Sheet, Skeleton, useToast } from '@/components/ui'
import { useAdminCalendar } from '@/hooks/useAdminCalendar'
import type { CalBooking, CalSlot } from '@/hooks/useAdminCalendar'
import { cn } from '@/lib/cn'
import { formatDateLong } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { addDays, dayMonth, israelToday, weekdayOf } from '@/lib/time'
import { CancelDaySheet } from './calendar/CancelDaySheet'
import { LessonDetails } from './calendar/LessonDetails'
import { ACTIVE, bookingEndMs, DayAgenda, DayStrip, useSwipe } from './calendar/MobileDay'
import { SlotSheet } from './calendar/SlotSheet'
import { LocationLegend, WeekGrid } from './calendar/WeekGrid'
import { LessonActionsSheet } from './LessonActionsSheet'

const DESKTOP = '(min-width: 64rem)' // lg

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP).matches)
  useEffect(() => {
    const query = window.matchMedia(DESKTOP)
    const update = () => setDesktop(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return desktop
}

function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

const monthTitle = (ymd: string) =>
  new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${ymd}T12:00:00Z`),
  )

/** יומן: בנייד שבוע וסדר יום, במחשב גריד שבועי עם פאנל פרטים. */
export function AdminCalendar() {
  const toast = useToast()
  const navigate = useNavigate()
  const desktop = useIsDesktop()
  const now = useNow()
  const today = israelToday()
  const [selected, setSelected] = useState(today)
  const weekStart = addDays(selected, -weekdayOf(selected)) // ראשון = תחילת השבוע
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const { data, loading, reload } = useAdminCalendar(weekStart)
  const picker = useRef<HTMLInputElement>(null)

  const [decidingId, setDecidingId] = useState<string | null>(null)
  const [actionTarget, setActionTarget] = useState<CalBooking | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [slot, setSlot] = useState<CalSlot | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  // לפי מזהה, כדי שהפרטים יתעדכנו אחרי פעולה
  const detail = data?.bookings.find((b) => b.id === detailId) ?? null
  const daySwipe = useSwipe((dir) => setSelected(addDays(selected, dir)))

  async function decide(b: CalBooking, decision: 'approved' | 'declined') {
    if (decidingId) return
    setDecidingId(b.id)
    const { data: res, error } = await supabase.functions.invoke('decide-booking', {
      body: { booking_id: b.id, decision },
    })
    setDecidingId(null)
    if (error || !res?.booking) {
      toast.error('הפעולה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success(decision === 'approved' ? 'השיעור אושר ✓' : 'הבקשה נדחתה')
    reload()
  }

  // שיעור שהסתיים ועוד לא סומן נפתח ישר ל"התקיים"
  function openBooking(b: CalBooking) {
    if (b.status === 'approved' && bookingEndMs(b) <= now) setActionTarget(b)
    else setDetailId(b.id)
  }

  const blockOf = (date: string) => data?.blocks.find((b) => date >= b.start_date && date <= b.end_date)
  const counts: Record<string, number> = {}
  for (const b of data?.bookings ?? []) if (ACTIVE.includes(b.status)) counts[b.date] = (counts[b.date] ?? 0) + 1

  const dayBookings = (data?.bookings ?? []).filter((b) => b.date === selected)
  const daySlots = (data?.slots ?? []).filter((s) => s.date === selected)
  const dayFree = daySlots.filter((s) => s.status === 'open').length
  const dayBlock = blockOf(selected)

  const details = detail && (
    <LessonDetails
      key={detail.id}
      booking={detail}
      deducted={data?.deductedBookingIds.has(detail.id) ?? false}
      deciding={decidingId === detail.id}
      onDecide={(d) => decide(detail, d)}
      onActions={
        detail.status === 'approved'
          ? () => {
              setActionTarget(detail)
              if (!desktop) setDetailId(null)
            }
          : undefined
      }
    />
  )

  const nav =
    'grid h-9 min-w-9 place-items-center rounded-[var(--radius-btn)] border border-line bg-card px-2.5 text-sm font-semibold'

  return (
    <AppShell>
      <div className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-4 lg:max-w-none lg:px-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => picker.current?.showPicker?.()}
            className="ml-auto text-right"
            aria-label="קפיצה לתאריך"
          >
            <h1 className="text-[22px] font-extrabold leading-tight">{monthTitle(selected)} ▾</h1>
            <span className="num block text-xs text-muted">
              {dayMonth(weekStart)} – {dayMonth(addDays(weekStart, 6))}
            </span>
          </button>
          <input
            ref={picker}
            type="date"
            tabIndex={-1}
            aria-hidden
            value={selected}
            onChange={(e) => e.target.value && setSelected(e.target.value)}
            className="pointer-events-none absolute h-0 w-0 opacity-0"
          />
          {desktop && <LocationLegend />}
          {desktop && (
            <button type="button" className={cn(nav, 'mr-2')} onClick={() => setCancelOpen(true)}>
              ביטול יום שלם
            </button>
          )}
          <button type="button" className={nav} aria-label="שבוע קודם" onClick={() => setSelected(addDays(selected, -7))}>
            <IconBack size={18} />
          </button>
          <button
            type="button"
            className={cn(nav, days.includes(today) && 'text-muted')}
            onClick={() => setSelected(today)}
          >
            היום
          </button>
          <button type="button" className={nav} aria-label="שבוע הבא" onClick={() => setSelected(addDays(selected, 7))}>
            <IconForward size={18} />
          </button>
        </div>

        {!desktop && (
          <DayStrip
            weekStart={weekStart}
            selected={selected}
            counts={counts}
            isBlocked={(d) => Boolean(blockOf(d))}
            onSelect={setSelected}
          />
        )}

        {loading ? (
          <Skeleton className="h-96" />
        ) : desktop ? (
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <WeekGrid
                days={days}
                bookings={data?.bookings ?? []}
                slots={data?.slots ?? []}
                blockOf={blockOf}
                selectedDate={selected}
                selectedId={detailId}
                now={now}
                onDay={setSelected}
                onSelect={openBooking}
                onSlot={setSlot}
              />
            </div>
            {detail && (
              <aside className="sticky top-4 w-80 shrink-0 rounded-[var(--radius-card)] border border-line bg-card p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="font-bold">{detail.client?.full_name ?? 'לקוחה'}</h2>
                  <button type="button" className="text-sm font-semibold underline" onClick={() => setDetailId(null)}>
                    סגירה
                  </button>
                </div>
                {details}
              </aside>
            )}
          </div>
        ) : (
          <div {...daySwipe} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold">{formatDateLong(selected)}</h2>
                <p className="text-xs text-muted">
                  {dayBlock
                    ? `לא זמינה${dayBlock.reason ? ` · ${dayBlock.reason}` : ''}`
                    : [
                        counts[selected] ? `${counts[selected]} שיעורים` : 'אין שיעורים',
                        dayFree ? `${dayFree} פנויים` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                </p>
              </div>
              {selected >= today && !dayBlock && (
                <button type="button" onClick={() => setCancelOpen(true)} className="shrink-0 text-xs font-semibold underline">
                  ביטול היום
                </button>
              )}
            </div>
            {dayBookings.length + daySlots.length > 0 ? (
              <DayAgenda
                date={selected}
                bookings={dayBookings}
                slots={daySlots}
                now={now}
                decidingId={decidingId}
                onBooking={openBooking}
                onSlot={setSlot}
                onDecide={(b, d) => void decide(b, d)}
              />
            ) : (
              <div className="rounded-[var(--radius-card)] border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
                אין שיעורים או מועדים ביום הזה.
                {selected >= today && !dayBlock && (
                  <button
                    type="button"
                    onClick={() => navigate('/admin/availability')}
                    className="mt-2 block w-full font-semibold text-ink underline"
                  >
                    פתיחת מועדים
                  </button>
                )}
              </div>
            )}
            <LocationLegend />
          </div>
        )}
      </div>

      {!desktop && detail && (
        <Sheet open onClose={() => setDetailId(null)} title={detail.client?.full_name ?? 'לקוחה'}>
          {details}
        </Sheet>
      )}

      {slot && <SlotSheet slot={slot} center={desktop} onDone={reload} onClose={() => setSlot(null)} />}

      {actionTarget && (
        <LessonActionsSheet booking={actionTarget} onDone={reload} onClose={() => setActionTarget(null)} />
      )}

      {cancelOpen && <CancelDaySheet initialDate={selected} onDone={reload} onClose={() => setCancelOpen(false)} />}
    </AppShell>
  )
}
