import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** אזור בעמוד הלקוחה: כותרת, פעולה בצד, ותוכן. */
export function Panel({
  title,
  action,
  className,
  children,
}: {
  title?: string
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section className={cn('rounded-[var(--radius-card)] border border-line bg-card p-4', className)}>
      {(title || action) && (
        <div className="mb-2 flex min-h-7 items-center justify-between gap-2">
          {title && <h2 className="text-[15px] font-bold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

/** "+ הוספה" קטן בכותרת אזור */
export function AddButton({ onClick, children = 'הוספה' }: { onClick: () => void; children?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full border border-line px-3 py-1 text-sm font-semibold hover:bg-surface"
    >
      + {children}
    </button>
  )
}

export function Row({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-h-[46px] items-center justify-between gap-3 border-t border-line py-2 text-sm first:border-t-0', className)}>
      {children}
    </div>
  )
}
