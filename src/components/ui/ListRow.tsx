import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** שעה בטור קבוע, שם ושורת משנה, ומשמאל סטטוס או התקדמות חבילה. */
export function ListRow({
  time,
  title,
  subtitle,
  status,
  statusWarn,
  progress,
  onClick,
}: {
  time: string
  title: string
  subtitle?: string
  status?: ReactNode
  statusWarn?: boolean
  /** התקדמות חבילה, למשל 3 מתוך 10 */
  progress?: { value: number; total: number }
  onClick?: () => void
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className="grid min-h-[50px] w-full grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-2.5 border-t border-line text-right"
    >
      <span className="num text-[15px]">{time}</span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold">{title}</span>
        {subtitle && <span className="block truncate text-xs text-muted">{subtitle}</span>}
      </span>
      {progress ? (
        <span className="w-[70px]">
          <span dir="ltr" className="num block text-left text-xs">
            {progress.value}/{progress.total}
          </span>
          <span className="mt-1 block h-[5px] overflow-hidden rounded-full bg-line">
            <span
              className="block h-full bg-accent"
              style={{ width: `${progress.total ? Math.min(100, (progress.value / progress.total) * 100) : 0}%` }}
            />
          </span>
        </span>
      ) : (
        <span className={cn('text-xs', statusWarn ? 'font-bold text-warn' : 'text-muted')}>
          {status}
        </span>
      )}
    </Tag>
  )
}
