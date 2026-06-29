import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface SelectCardProps {
  selected?: boolean
  onClick: () => void
  children: ReactNode
  className?: string
}

/** כרטיס-כפתור נגיש לבחירה בזרימת ההזמנה (שירות / מיקום). */
export function SelectCard({
  selected = false,
  onClick,
  children,
  className,
}: SelectCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        'flex w-full items-center gap-3 rounded-[var(--radius-card)] border bg-surface p-4 text-right shadow-soft',
        'transition-[transform,border-color,box-shadow] duration-150 ease-[var(--ease-out-soft)]',
        'hover:-translate-y-0.5 active:scale-[0.99]',
        selected
          ? 'border-accent ring-2 ring-accent/30'
          : 'border-line hover:border-accent/40',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** כותרת שלב אחידה ל-wizard. */
export function StepHeading({
  title,
  subtitle,
}: {
  title: string
  subtitle?: string
}) {
  return (
    <div className="mb-5">
      <h2 className="text-xl font-extrabold text-ink">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
    </div>
  )
}
