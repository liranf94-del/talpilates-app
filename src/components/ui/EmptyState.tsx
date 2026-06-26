import type { ReactNode } from 'react'

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
}

/** ריק חכם עם הכוונה — לא דף לבן (עיקרון UI מסעיף 7). */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center animate-fade-in">
      {icon && (
        <div className="grid h-16 w-16 place-items-center rounded-full bg-surface text-3xl text-accent">
          {icon}
        </div>
      )}
      <h3 className="text-lg font-bold text-ink">{title}</h3>
      {description && (
        <p className="max-w-xs text-sm text-muted">{description}</p>
      )}
      {action && <div className="pt-2">{action}</div>}
    </div>
  )
}
