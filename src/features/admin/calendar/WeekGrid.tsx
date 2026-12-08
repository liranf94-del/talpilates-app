import { useEffect, useState } from 'react'
import type { CalBlock, CalBooking, CalSlot } from '@/hooks/useAdminCalendar'
import { cn } from '@/lib/cn'
import { formatTime, WEEKDAYS } from '@/lib/format'
import { dayMonth, israelToday, weekdayOf } from '@/lib/time'
import { LOCATION_LABELS } from '@/lib/types'
import type { BookingLocation } from '@/lib/types'
import { servicesText } from './servicesText'
import { LOCATION_COLOR, statusMeta } from './statusMeta'

const HOUR_PX = 60

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

function nowInIsrael(): number {
  return toMinutes(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jerusalem',
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date()),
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

/** תצוגה שבועית למחשב. ב-RTL העמודה הראשונה (ראשון) בימין. */
export function WeekGrid({
  days,
  bookings,
  slots,
  blockOf,
  selectedId,
  onSelect,
}: {
  days: string[]
  bookings: CalBooking[]
  slots: CalSlot[]
  blockOf: (date: string) => CalBlock | undefined
  selectedId: string | null
  onSelect: (booking: CalBooking) => void
}) {
  const [now, setNow] = useState(nowInIsrael)
  useEffect(() => {
    const timer = setInterval(() => setNow(nowInIsrael()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const today = israelToday()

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
  const first = Math.floor(Math.min(8 * 60, ...all.map((i) => i.start)) / 60)
  const last = Math.ceil(Math.max(20 * 60, ...all.map((i) => i.end)) / 60)
  const hours = Array.from({ length: last - first }, (_, i) => first + i)
  const top = (minutes: number) => ((minutes - first * 60) / 60) * HOUR_PX
  const columns = 'grid grid-cols-[3rem_repeat(7,minmax(0,1fr))]'

  return (
    <div>
      <div className="mb-2 flex gap-4 text-xs text-muted">
        {(['tal_kfar_yona', 'tal_oranit', 'client_home'] as BookingLocation[]).map((mode) => (
          <span key={mode} className="flex items-center gap-1.5">
            <span className={cn('h-2.5 w-2.5 rounded-full', LOCATION_COLOR[mode].dot)} />
            {LOCATION_LABELS[mode]}
          </span>
        ))}
      </div>

      <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
        <div className={cn(columns, 'border-b border-line')}>
          <span />
          {days.map((date) => (
            <div key={date} className={cn('border-r border-line py-2 text-center', date === today && 'text-accent')}>
              <div className="text-xs">{`יום ${WEEKDAYS[weekdayOf(date)]}`}</div>
              <div className="num text-sm">{dayMonth(date)}</div>
              {blockOf(date) && (
                <div className="truncate px-1 text-xs text-muted">{blockOf(date)?.reason || 'לא זמינה'}</div>
              )}
            </div>
          ))}
        </div>

        <div className={columns}>
          <div>
            {hours.map((h) => (
              <div key={h} className="num pt-0.5 text-center text-xs text-muted" style={{ height: HOUR_PX }}>
                {h}:00
              </div>
            ))}
          </div>
          {days.map((date, i) => (
            <div
              key={date}
              className={cn('relative border-r border-line', blockOf(date) && 'bg-surface')}
              style={{ height: hours.length * HOUR_PX }}
            >
              {hours.map((h) => (
                <div key={h} className="border-b border-line" style={{ height: HOUR_PX }} />
              ))}

              {withLanes(byDay[i]).map((item) => {
                const style = {
                  top: top(item.start),
                  height: Math.max(top(item.end) - top(item.start), 28),
                  right: `${(item.lane / item.lanes) * 100}%`,
                  width: `${100 / item.lanes}%`,
                }
                const b = item.booking
                if (!b)
                  return (
                    <div key={item.key} className="absolute p-0.5" style={style}>
                      <div className="h-full overflow-hidden rounded-lg border border-dashed border-muted/50 px-1.5 text-xs text-muted">
                        <span className="num">{formatTime(item.slot!.start_time)}</span> פנוי
                        <div className="truncate">{servicesText(item.slot!.allowed_services)}</div>
                      </div>
                    </div>
                  )
                const meta = statusMeta(b)
                return (
                  <div key={item.key} className="absolute p-0.5" style={style}>
                    <button
                      type="button"
                      onClick={() => onSelect(b)}
                      aria-label={`${formatTime(b.start_time)} ${b.client?.full_name ?? 'לקוחה'}, ${meta.label}`}
                      className={cn(
                        'block h-full w-full overflow-hidden rounded-lg border border-r-4 px-1.5 text-right text-xs',
                        meta.container,
                        LOCATION_COLOR[b.location_mode].border,
                        selectedId === b.id && 'ring-2 ring-black',
                      )}
                    >
                      <div className="truncate font-bold">
                        <span className="num">{formatTime(b.start_time)}</span> {b.client?.full_name ?? 'לקוחה'}
                      </div>
                      <div className="truncate text-muted">
                        {b.status === 'approved' ? (b.service?.name ?? '') : meta.label}
                      </div>
                    </button>
                  </div>
                )
              })}

              {date === today && now >= first * 60 && now <= last * 60 && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 border-t-2 border-danger"
                  style={{ top: top(now) }}
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
