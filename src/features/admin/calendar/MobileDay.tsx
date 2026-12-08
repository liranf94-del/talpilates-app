import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { addDays, dayMonth, israelToday, weekdayShort } from '@/lib/time'

/** פס ימים נגלל: שבוע לפני השבוע הנבחר, השבוע עצמו ושבוע אחריו. */
export function DayStrip({
  weekStart,
  selected,
  isBlocked,
  onSelect,
}: {
  weekStart: string
  selected: string
  isBlocked: (date: string) => boolean
  onSelect: (date: string) => void
}) {
  const today = israelToday()
  const days = Array.from({ length: 21 }, (_, i) => addDays(weekStart, i - 7))
  const active = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    active.current?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [selected])

  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1">
      {days.map((date) => (
        <button
          key={date}
          ref={date === selected ? active : undefined}
          type="button"
          aria-pressed={date === selected}
          onClick={() => onSelect(date)}
          className={cn(
            'flex w-12 shrink-0 flex-col items-center rounded-[var(--radius-btn)] border py-2',
            date === selected
              ? 'border-black bg-black text-white'
              : date === today
                ? 'border-accent bg-card text-accent'
                : 'border-line bg-card text-ink',
            date !== selected && isBlocked(date) && 'opacity-50',
          )}
        >
          <span className="text-xs">{weekdayShort(date)}</span>
          <span className="num text-sm">{dayMonth(date)}</span>
        </button>
      ))}
    </div>
  )
}

export function DayList({ blockReason, items }: { blockReason?: string | null; items: ReactNode[] }) {
  return (
    <div className="space-y-2">
      {blockReason !== undefined && (
        <div className="rounded-[var(--radius-btn)] bg-surface px-3 py-2 text-sm text-muted">
          לא זמינה{blockReason ? ` · ${blockReason}` : ''}
        </div>
      )}
      {items.length > 0
        ? items
        : blockReason === undefined && <p className="text-sm text-muted">אין מועדים.</p>}
    </div>
  )
}
