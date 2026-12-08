import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Card } from './Card'

export interface Stat {
  value: ReactNode
  label: ReactNode
  warn?: boolean
}

/** מספר גדול ותווית; אופציה לשני מספרים עם קו מפריד. */
export function StatCard({
  title,
  stats,
  onAdd,
  addLabel,
  onClick,
}: {
  title: string
  stats: [Stat] | [Stat, Stat]
  onAdd?: () => void
  addLabel?: string
  onClick?: () => void
}) {
  return (
    <Card
      title={title}
      onAdd={onAdd}
      addLabel={addLabel}
      onClick={onClick}
      interactive={Boolean(onClick)}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onClick && e.key === 'Enter' && e.target === e.currentTarget) onClick()
      }}
    >
      <div className={cn('flex', stats.length === 2 && 'divide-x divide-x-reverse divide-line text-center')}>
        {stats.map((s, i) => (
          <div key={i} className="min-w-0 flex-1 px-1">
            <div className={cn('num text-[26px] leading-tight', s.warn && 'text-warn')}>
              {s.value}
            </div>
            <div className="text-xs text-muted">{s.label}</div>
          </div>
        ))}
      </div>
    </Card>
  )
}
