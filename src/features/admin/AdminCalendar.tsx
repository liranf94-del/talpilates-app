import { useEffect, useState } from 'react'
import { AppShell } from '@/components/AppShell'
import { Button, Sheet, Skeleton, useToast } from '@/components/ui'
import { useAdminCalendar } from '@/hooks/useAdminCalendar'
import type { CalBooking } from '@/hooks/useAdminCalendar'
import { cn } from '@/lib/cn'
import { supabase } from '@/lib/supabase'
import { addDays, dayMonth, israelToday, weekdayOf } from '@/lib/time'
import { CancelDaySheet } from './calendar/CancelDaySheet'
import { BookingItem, SlotItem } from './calendar/DayItems'
import { LessonDetails } from './calendar/LessonDetails'
import { DayList, DayStrip } from './calendar/MobileDay'
import { WeekGrid } from './calendar/WeekGrid'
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

/** יומן: בנייד פס ימים ויום נבחר, במחשב גריד שבועי עם פאנל פרטים. */
export function AdminCalendar() {
  const toast = useToast()
  const desktop = useIsDesktop()
  const today = israelToday()
  const [selected, setSelected] = useState(today)
  const weekStart = addDays(selected, -weekdayOf(selected)) // ראשון = תחילת השבוע
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const { data, loading, reload } = useAdminCalendar(weekStart)

  const [decidingId, setDecidingId] = useState<string | null>(null)
  const [actionTarget, setActionTarget] = useState<CalBooking | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  // לפי מזהה, כדי שהפרטים יתעדכנו אחרי פעולה
  const detail = data?.bookings.find((b) => b.id === detailId) ?? null

  async function decide(id: string, decision: 'approved' | 'declined') {
    if (decidingId) return
    setDecidingId(id)
    const { data: res, error } = await supabase.functions.invoke('decide-booking', {
      body: { booking_id: id, decision },
    })
    setDecidingId(null)
    if (error || !res?.booking) {
      toast.error('הפעולה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success(decision === 'approved' ? 'השיעור אושר ✓' : 'הבקשה נדחתה')
    reload()
  }

  const blockOf = (date: string) => data?.blocks.find((b) => date >= b.start_date && date <= b.end_date)

  const dayItems = [
    ...(data?.bookings ?? [])
      .filter((b) => b.date === selected)
      .map((b) => ({
        sort: b.start_time,
        node: (
          <BookingItem
            key={b.id}
            booking={b}
            deciding={decidingId === b.id}
            deducted={data?.deductedBookingIds.has(b.id) ?? false}
            onDecide={(d) => decide(b.id, d)}
            onActions={() => setActionTarget(b)}
            onDetails={() => setDetailId(b.id)}
          />
        ),
      })),
    ...(data?.slots ?? [])
      .filter((s) => s.date === selected)
      .map((s) => ({ sort: s.start_time, node: <SlotItem key={s.id} slot={s} /> })),
  ]
    .sort((a, b) => a.sort.localeCompare(b.sort))
    .map((item) => item.node)

  const details = detail && (
    <LessonDetails
      key={detail.id}
      booking={detail}
      deducted={data?.deductedBookingIds.has(detail.id) ?? false}
      deciding={decidingId === detail.id}
      onDecide={(d) => decide(detail.id, d)}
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

  const nav = 'rounded-[var(--radius-btn)] border border-line bg-card px-3 py-2 text-sm font-semibold'

  return (
    <AppShell>
      <div className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-4 lg:max-w-none lg:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="ml-auto text-2xl font-extrabold lg:ml-0">
            יומן
            <span className="num mr-2 text-sm text-muted">
              {dayMonth(weekStart)} – {dayMonth(addDays(weekStart, 6))}
            </span>
          </h1>
          <div className="flex items-center gap-2 lg:mr-auto">
            <button type="button" className={nav} aria-label="שבוע קודם" onClick={() => setSelected(addDays(selected, -7))}>
              ›
            </button>
            <button type="button" className={cn(nav, selected === today && 'text-muted')} onClick={() => setSelected(today)}>
              היום
            </button>
            <button type="button" className={nav} aria-label="שבוע הבא" onClick={() => setSelected(addDays(selected, 7))}>
              ‹
            </button>
            <input
              type="date"
              aria-label="קפיצה לתאריך"
              value={selected}
              onChange={(e) => e.target.value && setSelected(e.target.value)}
              className={cn(nav, 'num w-36')}
            />
          </div>
        </div>

        {!desktop && (
          <DayStrip weekStart={weekStart} selected={selected} isBlocked={(d) => Boolean(blockOf(d))} onSelect={setSelected} />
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
                selectedId={detailId}
                onSelect={(b) => setDetailId(b.id)}
              />
            </div>
            {detail && (
              <aside className="w-80 shrink-0 rounded-[var(--radius-card)] border border-line bg-page p-4">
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
          <DayList blockReason={blockOf(selected) ? (blockOf(selected)?.reason ?? null) : undefined} items={dayItems} />
        )}

        {(desktop || selected >= today) && (
          <Button variant="secondary" className="self-start" onClick={() => setCancelOpen(true)}>
            ביטול יום שלם
          </Button>
        )}
      </div>

      {!desktop && detail && (
        <Sheet open onClose={() => setDetailId(null)} title={detail.client?.full_name ?? 'לקוחה'}>
          {details}
        </Sheet>
      )}

      {actionTarget && (
        <LessonActionsSheet booking={actionTarget} onDone={reload} onClose={() => setActionTarget(null)} />
      )}

      {cancelOpen && <CancelDaySheet initialDate={selected} onDone={reload} onClose={() => setCancelOpen(false)} />}
    </AppShell>
  )
}
