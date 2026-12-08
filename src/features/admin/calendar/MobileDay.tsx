import { IconForward } from '@/components/icons'
import { Fragment, useEffect, useRef } from 'react'
import type { TouchEvent } from 'react'
import type { CalBooking, CalSlot } from '@/hooks/useAdminCalendar'
import { cn } from '@/lib/cn'
import { formatTime } from '@/lib/format'
import { addDays, israelTimeMs, israelToday, weekdayShort } from '@/lib/time'
import { LOCATION_LABELS } from '@/lib/types'
import { servicesText } from './servicesText'
import { LOCATION_COLOR, statusMeta } from './statusMeta'

export const ACTIVE = ['approved', 'pending', 'completed', 'no_show']
const endTime = (b: CalBooking) => {
  const m = Number(b.start_time.slice(0, 2)) * 60 + Number(b.start_time.slice(3, 5)) + (b.service?.duration_min ?? 50)
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
export const bookingEndMs = (b: CalBooking) =>
  israelTimeMs(b.date, b.start_time) + (b.service?.duration_min ?? 50) * 60_000

/** החלקה אופקית. ב-RTL הבא מגיע משמאל, ולכן גרירה ימינה = קדימה. */
export function useSwipe(onStep: (dir: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: (e: TouchEvent) => {
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
    },
    onTouchEnd: (e: TouchEvent) => {
      const s = start.current
      start.current = null
      if (!s) return
      const dx = e.changedTouches[0].clientX - s.x
      const dy = e.changedTouches[0].clientY - s.y
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) onStep(dx > 0 ? 1 : -1)
    },
  }
}

/** שבוע אחד: יום, תאריך, ונקודה לכל שיעור. */
export function DayStrip({
  weekStart,
  selected,
  counts,
  isBlocked,
  onSelect,
}: {
  weekStart: string
  selected: string
  counts: Record<string, number>
  isBlocked: (date: string) => boolean
  onSelect: (date: string) => void
}) {
  const today = israelToday()
  const swipe = useSwipe((dir) => onSelect(addDays(selected, dir * 7)))
  return (
    <div className="grid grid-cols-7 gap-1" {...swipe}>
      {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((date) => {
        const on = date === selected
        const n = counts[date] ?? 0
        return (
          <button
            key={date}
            type="button"
            aria-pressed={on}
            aria-label={`${weekdayShort(date)} ${Number(date.slice(8))}, ${n} שיעורים`}
            onClick={() => onSelect(date)}
            className={cn(
              'flex h-[62px] flex-col items-center justify-center rounded-[var(--radius-btn)] border',
              on ? 'border-black bg-black text-white' : date === today ? 'border-black bg-card' : 'border-transparent',
              !on && date < today && 'text-muted',
              !on && isBlocked(date) && 'line-through opacity-50',
            )}
          >
            <span className="text-[11px]">{weekdayShort(date)}</span>
            <span className="num text-[17px] leading-tight">{Number(date.slice(8))}</span>
            <span className="flex h-1.5 gap-0.5" aria-hidden>
              {Array.from({ length: Math.min(n, 4) }, (_, k) => (
                <i key={k} className={cn('h-1 w-1 rounded-full', on ? 'bg-white' : 'bg-black')} />
              ))}
            </span>
          </button>
        )
      })}
    </div>
  )
}

type Entry = { kind: 'booking'; at: string; b: CalBooking } | { kind: 'slot'; at: string; s: CalSlot }

/** סדר היום: שעה, פס מיקום, שם. נסיעה בין מקומות ו"עכשיו" בין השורות. */
export function DayAgenda({
  date,
  bookings,
  slots,
  now,
  decidingId,
  onBooking,
  onSlot,
  onDecide,
}: {
  date: string
  bookings: CalBooking[]
  slots: CalSlot[]
  now: number
  decidingId: string | null
  onBooking: (b: CalBooking) => void
  onSlot: (s: CalSlot) => void
  onDecide: (b: CalBooking, d: 'approved' | 'declined') => void
}) {
  const entries: Entry[] = [
    ...bookings.map((b): Entry => ({ kind: 'booking', at: b.start_time, b })),
    ...slots.map((s): Entry => ({ kind: 'slot', at: s.start_time, s })),
  ].sort((a, b) => a.at.localeCompare(b.at))
  const nowRef = useRef<HTMLDivElement>(null)
  const isToday = date === israelToday()
  // השורה של "עכשיו": לפני הפריט הראשון שעוד לא התחיל
  const nowIndex = isToday ? entries.findIndex((e) => israelTimeMs(date, e.at) > now) : -1

  useEffect(() => {
    nowRef.current?.scrollIntoView({ block: 'center' })
  }, [date])

  let lastPlace: string | null = null
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-card px-4">
      {entries.map((e, i) => {
        const nowLine =
          i === nowIndex ? (
            <div ref={nowRef} className="flex items-center gap-2 py-1 text-[11px] font-bold" aria-label="עכשיו">
              <i className="h-2 w-2 rounded-full bg-black" />
              <span className="h-px flex-1 bg-black" />
            </div>
          ) : null
        if (e.kind === 'slot') {
          const s = e.s
          const closed = s.status === 'blocked'
          return (
            <Fragment key={s.id}>
              {nowLine}
              <button
                type="button"
                onClick={() => onSlot(s)}
                className="flex min-h-[52px] w-full items-center gap-3 border-t border-line text-right first:border-t-0"
              >
                <span className={cn('num w-12 shrink-0 text-[15px]', closed ? 'text-muted line-through' : 'text-muted')}>
                  {formatTime(s.start_time)}
                </span>
                <i className="h-8 w-1 shrink-0 rounded-full border border-dashed border-muted" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-sm text-muted">
                  {closed ? (s.calendar_busy ? 'סגור · אירוע ביומן Google' : 'סגור') : `פנוי · ${servicesText(s.allowed_services)}`}
                </span>
                <span className="text-muted" aria-hidden>
                  <IconForward size={16} />
                </span>
              </button>
            </Fragment>
          )
        }
        const b = e.b
        const meta = statusMeta(b)
        const live = ACTIVE.includes(b.status)
        const travel = live && lastPlace !== null && lastPlace !== b.location_mode
        if (live) lastPlace = b.location_mode
        const toMark = b.status === 'approved' && bookingEndMs(b) <= now
        return (
          <Fragment key={b.id}>
            {nowLine}
            {travel && (
              <div className="border-t border-dashed border-line py-1.5 text-xs font-semibold text-muted">
                נסיעה{' '}
                {b.location_mode === 'client_home'
                  ? `לבית של ${b.client?.full_name.split(' ')[0] ?? 'הלקוחה'}`
                  : `ל${LOCATION_LABELS[b.location_mode].replace('אצל טל ב', '')}`}
              </div>
            )}
            <div className="border-t border-line first:border-t-0">
              <button
                type="button"
                onClick={() => onBooking(b)}
                className="flex min-h-[60px] w-full items-center gap-3 py-2 text-right"
              >
                <span className="num w-12 shrink-0 leading-tight">
                  <span className="block text-[15px]">{formatTime(b.start_time)}</span>
                  <span className="block text-[11px] text-muted">{endTime(b)}</span>
                </span>
                <i className={cn('h-9 w-1 shrink-0 rounded-full', LOCATION_COLOR[b.location_mode].bar)} aria-hidden />
                <span className={cn('min-w-0 flex-1', !live && 'opacity-60')}>
                  <span className={cn('block truncate font-bold', b.status === 'cancelled' && 'line-through')}>
                    {b.client?.full_name ?? 'לקוחה'}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {b.service?.name.replace('פילאטיס ', '')} · {LOCATION_LABELS[b.location_mode].replace('אצל טל ב', '')}
                  </span>
                </span>
                {toMark ? (
                  <span className="flex shrink-0 items-center gap-0.5 text-xs font-bold text-warn">
                    לסמן
                    <IconForward size={14} />
                  </span>
                ) : b.status !== 'approved' ? (
                  <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px]', meta.badge)}>{meta.short}</span>
                ) : null}
              </button>
              {b.status === 'pending' && (
                <div className="flex gap-2 pb-3 pr-[4.25rem]">
                  <button
                    type="button"
                    disabled={decidingId === b.id}
                    onClick={() => onDecide(b, 'approved')}
                    className="h-9 flex-1 rounded-[var(--radius-btn)] bg-black text-sm font-bold text-white disabled:opacity-50"
                  >
                    אישור
                  </button>
                  <button
                    type="button"
                    disabled={decidingId === b.id}
                    onClick={() => onDecide(b, 'declined')}
                    className="h-9 flex-1 rounded-[var(--radius-btn)] border border-line text-sm font-semibold"
                  >
                    דחייה
                  </button>
                </div>
              )}
            </div>
          </Fragment>
        )
      })}
      {nowIndex === -1 && isToday && entries.length > 0 && (
        <div ref={nowRef} className="flex items-center gap-2 border-t border-line py-2" aria-label="עכשיו">
          <i className="h-2 w-2 rounded-full bg-black" />
          <span className="h-px flex-1 bg-black" />
        </div>
      )}
    </div>
  )
}
