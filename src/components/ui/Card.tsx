import type { HTMLAttributes, ReactNode } from 'react'
import { IconPlus } from '@/components/icons'
import { cn } from '@/lib/cn'

interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  interactive?: boolean
  title?: ReactNode
  /** כפתור + עגול קטן בפינה */
  onAdd?: () => void
  addLabel?: string
}

/** כרטיס לבן עם מסגרת דקה. */
export function Card({
  className,
  interactive = false,
  title,
  onAdd,
  addLabel = 'הוספה',
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius-card)] border border-line bg-card p-4',
        interactive &&
          'cursor-pointer transition-transform duration-150 ease-[var(--ease-out-soft)] active:scale-[0.99]',
        className,
      )}
      {...props}
    >
      {(title || onAdd) && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold">{title}</h2>
          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              aria-label={addLabel}
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line"
            >
              <IconPlus size={14} />
            </button>
          )}
        </div>
      )}
      {children}
    </div>
  )
}
