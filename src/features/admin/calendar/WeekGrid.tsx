import { useEffect, useRef } from 'react'
import type { CalBlock, CalBooking, CalSlot } from '@/hooks/useAdminCalendar'
import { cn } from '@/lib/cn'
import { formatTime } from '@/lib/format'
import { israelToday, weekdayShort } from '@/lib/time'
import { LOCATION_LABELS } from '@/lib/types'
import type { BookingLocation } from '@/lib/types'
import { ACTIVE, bookingEndMs } from './MobileDay'
import { LOCATION_COLOR, statusMeta } from './statusMeta'

const HOUR_PX = 56

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

function minutesInIsrael(ms: number): number {
  return toMinutes(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jerusalem',
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms)),
  )
}

interface Item {
  key: string
  start: number
  end: number
  booking?: CalBooking
  slot?: CalSlot
}

/** פריטים חופפים (למשל ביטול ושיעור חדש באותה שעה) מוצגים זה לצד זה. */
function withLanes(items: Item[]) {
  const sorted = [...items].sort((a, b) => a.start - b.start)
  const out: (Item & { lane: number; lanes: number })[] = []
  let cluster: (Item & { lane: number })[] = []
  let ends: number[] = []
  const flush = () => {
    out.push(...cluster.map((c) => ({ ...c, lanes: ends.length })))
    cluster = []
    ends = []
  }
  for (const item of sorted) {
    if (cluster.length && item.start >= Math.max(...ends)) flush()
    let lane = ends.findIndex((end) => end <= item.start)
    if (lane < 0) lane = ends.length
    ends[lane] = item.end
    cluster.push({ ...item, lane })
  }
  flush()
  return out
}

export function LocationLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {(['tal_kfar_yona', 'tal_oranit', 'client_home'] as BookingLocation[]).map((mode) => (
        <span key={mode} className="flex items-center gap-1.5">
          <span className={cn('h-2.5 w-2.5 rounded-full', LOCATION_COLOR[mode].dot)} />
          {LOCATION_LABELS[mode].replace('אצל טל ב', '')}
        </span>
      ))}
    </div>
  )
}

/** תצוגה שבועית למחשב. ב-RTL העמודה הראשונה (ראשון) בימין. גלילה פנימית, כותרת ימים קבועה. */
export function WeekGrid({
  days,
  bookings,
  slots,
  blockOf,
  selectedDate,
  selectedId,
  now,
  onDay,
  onSelect,
  onSlot,
}: {
  days: string[]
  bookings: CalBooking[]
  slots: CalSlot[]
  blockOf: (date: string) => CalBlock | undefined
  selectedDate: string
  selectedId: string | null
  now: number
  onDay: (date: string) => void
  onSelect: (booking: CalBooking) => void
  onSlot: (slot: CalSlot) => void
}) {
  const today = israelToday()
  const nowMin = minutesInIsrael(now)
  const scroller = useRef<HTMLDivElement>(null)

  const byDay = days.map((date) => [
    ...bookings
      .filter((b) => b.date === date)
      .map((b): Item => {
        const start = toMinutes(b.start_time)
        return { key: b.id, start, end: start + (b.service?.duration_min ?? 50), booking: b }
      }),
    ...slots
      .filter((s) => s.date === date)
      .map((s): Item => ({ key: s.id, start: toMinutes(s.start_time), end: toMinutes(s.end_time), slot: s })),
  ])
  const all = byDay.flat()
  const first = Math.floor(Math.min(7 * 60, ...all.map((i) => i.start)) / 60)
  const last = Math.ceil(Math.max(21 * 60, ...all.map((i) => i.end)) / 60)
  const hours = Array.from({ length: last - first }, (_, i) => first + i)
  const top = (minutes: number) => ((minutes - first * 60) / 60) * HOUR_PX
  const columns = 'grid grid-cols-[3.25rem_repeat(7,minmax(0,1fr))]'

  // פותחים קרוב לשיעור הראשון בשבוע (או לעכשיו, בשבוע הנוכחי), לא בשמונה בבוקר
  const firstBusy = Math.min(
    ...bookings.filter((b) => ACTIVE.includes(b.status)).map((b) => toMinutes(b.start_time)),
    ...(days.includes(today) ? [nowMin] : []),
  )
  const anchor = Number.isFinite(firstBusy) ? firstBusy : 8 * 60
  const scrollTop = Math.max(0, top(anchor) - HOUR_PX)
  const week = days[0]
  useEffect(() => {
    scroller.current?.scrollTo({ top: scrollTop })
  }, [week, scrollTop])

  return (
    <div
      ref={scroller}
      className="max-h-[calc(100dvh-11rem)] overflow-y-auto rounded-[var(--radius-card)] border border-line bg-card"
    >
      <div className={cn(columns, 'sticky top-0 z-20 border-b border-line bg-card')}>
        <span />
        {days.map((date) => {
          const list = bookings.filter((b) => b.date === date && ACTIVE.includes(b.status))
          const free = slots.filter((s) => s.date === date && s.status === 'open').length
          const block = blockOf(date)
          return (
            <button
              key={date}
              type="button"
              onClick={() => onDay(date)}
              className={cn(
                'border-r border-line px-1 py-2 text-center',
                date === selectedDate && 'bg-surface',
                date < today && 'text-muted',
              )}
            >
              <div className="text-xs">{weekdayShort(date)}</div>
              <div
                className={cn(
                  'num mx-auto grid h-8 w-8 place-items-center rounded-full text-[17px]',
                  date === today && 'bg-black text-white',
                )}
              >
                {Number(date.slice(8))}
              </div>
              <div className="truncate text-[11px] text-muted">
                {block
                  ? block.reason || 'לא זמינה'
                  : list.length || free
                    ? [list.length && `${list.length} שיעורים`, free && `${free} פנויים`].filter(Boolean).join(' · ')
                    : '—'}
              </div>
            </button>
          )
        })}
      </div>

      <div className={columns}>
        <div>
          {hours.map((h) => (
            <div key={h} className="num text-center text-[11px] text-muted" style={{ height: HOUR_PX }}>
              {/* התווית יושבת על קו השעה, בלי להזיז את השורות שאחריה */}
              {h > first && <span className="relative -top-2">{`${String(h).padStart(2, '0')}:00`}</span>}
            </div>
          ))}
        </div>
        {days.map((date, i) => (
          <div
            key={date}
            className={cn(
              'relative border-r border-line',
              blockOf(date)
                ? 'bg-[repeating-linear-gradient(135deg,#f2f1ee_0_6px,transparent_6px_12px)]'
                : date < today && 'bg-page/60',
            )}
            style={{ height: hours.length * HOUR_PX }}
          >
            {hours.map((h) => (
              <div key={h} className="border-b border-line/70" style={{ height: HOUR_PX }} />
            ))}

            {withLanes(byDay[i]).map((item) => {
              const style = {
                top: top(item.start),
                height: Math.max(top(item.end) - top(item.start), 30),
                right: `${(item.lane / item.lanes) * 100}%`,
                width: `${100 / item.lanes}%`,
              }
              const s = item.slot
              if (s) {
                const closed = s.status === 'blocked'
                return (
                  <div key={item.key} className="absolute p-0.5" style={style}>
                    <button
                      type="button"
                      onClick={() => onSlot(s)}
                      className={cn(
                        'h-full w-full overflow-hidden rounded-lg px-1.5 text-right text-[11px] text-muted transition-colors',
                        closed
                          ? 'bg-[repeating-linear-gradient(135deg,#eceae5_0_4px,transparent_4px_8px)] hover:bg-surface'
                          : 'border border-dashed border-line hover:border-black hover:text-ink',
                      )}
                    >
                      <span className="num">{formatTime(s.start_time)}</span>{' '}
                      {closed ? (s.calendar_busy ? 'Google' : 'סגור') : 'פנוי'}
                    </button>
                  </div>
                )
              }
              const b = item.booking!
              const meta = statusMeta(b)
              const live = ACTIVE.includes(b.status)
              const toMark = b.status === 'approved' && bookingEndMs(b) <= now
              return (
                <div key={item.key} className="absolute z-10 p-0.5" style={style}>
                  <button
                    type="button"
                    onClick={() => onSelect(b)}
                    aria-label={`${formatTime(b.start_time)} ${b.client?.full_name ?? 'לקוחה'}, ${toMark ? 'לסמן' : meta.label}`}
                    className={cn(
                      'block h-full w-full overflow-hidden rounded-lg border border-r-4 px-1.5 py-0.5 text-right text-xs shadow-[var(--shadow-soft)]',
                      meta.container,
                      LOCATION_COLOR[b.location_mode].border,
                      !live && 'opacity-60',
                      selectedId === b.id && 'ring-2 ring-black ring-offset-1',
                    )}
                  >
                    <div className={cn('truncate font-bold', b.status === 'cancelled' && 'line-through')}>
                      {b.client?.full_name ?? 'לקוחה'}
                    </div>
                    <div className="truncate text-muted">
                      <span className="num">{formatTime(b.start_time)}</span>
                      {' · '}
                      {toMark ? (
                        <span className="font-bold text-warn">לסמן</span>
                      ) : b.status === 'approved' ? (
                        b.service?.name.replace('פילאטיס ', '')
                      ) : (
                        meta.short
                      )}
                    </div>
                  </button>
                </div>
              )
            })}

            {date === today && nowMin >= first * 60 && nowMin <= last * 60 && (
              <div aria-hidden className="pointer-events-none absolute inset-x-0 z-10" style={{ top: top(nowMin) }}>
                <i className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-black" />
                <div className="border-t-2 border-black" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
