import { IconBack, IconForward } from '@/components/icons'
import { useMemo, useState } from 'react'
import { cn } from '@/lib/cn'

interface CalendarProps {
  /** תאריך נבחר "YYYY-MM-DD" */
  value?: string
  onChange: (date: string) => void
  /** תאריכים פנויים "YYYY-MM-DD". אם undefined — כל יום עתידי לחיץ. */
  availableDates?: Set<string>
  /** תאריך מינימלי לחיץ (ברירת מחדל: היום) */
  minDate?: Date
}

const MONTHS = [
  'ינואר',
  'פברואר',
  'מרץ',
  'אפריל',
  'מאי',
  'יוני',
  'יולי',
  'אוגוסט',
  'ספטמבר',
  'אוקטובר',
  'נובמבר',
  'דצמבר',
]

function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
function pad(n: number) {
  return n.toString().padStart(2, '0')
}

/** לוח חודשי RTL. שבוע מתחיל ביום ראשון (סטנדרט ישראלי). */
export function Calendar({
  value,
  onChange,
  availableDates,
  minDate,
}: CalendarProps) {
  const today = useMemo(() => {
    const d = minDate ?? new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }, [minDate])

  const [view, setView] = useState(() => {
    const base = value ? new Date(value) : today
    return new Date(base.getFullYear(), base.getMonth(), 1)
  })

  const grid = useMemo(() => {
    const year = view.getFullYear()
    const month = view.getMonth()
    const firstWeekday = new Date(year, month, 1).getDay() // 0=ראשון
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const cells: (Date | null)[] = []
    for (let i = 0; i < firstWeekday; i++) cells.push(null)
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d))
    return cells
  }, [view])

  function isSelectable(d: Date): boolean {
    if (d < today) return false
    if (availableDates) return availableDates.has(ymd(d))
    return true
  }

  function changeMonth(delta: number) {
    setView((v) => new Date(v.getFullYear(), v.getMonth() + delta, 1))
  }

  const canGoPrev =
    view.getFullYear() > today.getFullYear() ||
    (view.getFullYear() === today.getFullYear() &&
      view.getMonth() > today.getMonth())

  return (
    <div className="select-none">
      <div className="flex items-center justify-between px-1 pb-3">
        {/* בכיוון RTL: "חודש קודם" בצד ימין */}
        <button
          type="button"
          onClick={() => changeMonth(-1)}
          disabled={!canGoPrev}
          aria-label="חודש קודם"
          className="grid h-10 w-10 place-items-center rounded-full text-ink disabled:opacity-30 hover:bg-surface"
        >
          <IconBack size={18} />
        </button>
        <div className="font-bold text-ink">
          {MONTHS[view.getMonth()]} {view.getFullYear()}
        </div>
        <button
          type="button"
          onClick={() => changeMonth(1)}
          aria-label="חודש הבא"
          className="grid h-10 w-10 place-items-center rounded-full text-ink hover:bg-surface"
        >
          <IconForward size={18} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 pb-1 text-center text-xs text-muted">
        {[...'אבגדהוש'].map((letter) => (
          <div key={letter}>{letter}׳</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {grid.map((d, i) => {
          if (!d) return <div key={`e${i}`} />
          const key = ymd(d)
          const selectable = isSelectable(d)
          const selected = value === key
          const isToday = key === ymd(today)
          return (
            <button
              key={key}
              type="button"
              disabled={!selectable}
              onClick={() => onChange(key)}
              className={cn(
                'relative grid aspect-square place-items-center rounded-xl text-sm transition-colors',
                selected && 'bg-accent text-accent-ink font-bold',
                !selected && selectable && 'text-ink hover:bg-surface',
                !selectable && 'text-muted/40 cursor-not-allowed',
                !selected && isToday && 'ring-1 ring-accent/40',
              )}
            >
              {d.getDate()}
              {!selected && selectable && availableDates?.has(key) && (
                <span className="absolute bottom-1 h-1 w-1 rounded-full bg-accent" />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
