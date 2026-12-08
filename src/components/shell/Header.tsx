import type { ReactNode } from 'react'
import { Logo } from '@/components/Brand'
import { IconBack } from '@/components/icons'
import { cn } from '@/lib/cn'

/** כותרת עליונה לבנה (60px). במסך פנימי כפתור חזרה מחליף את הלוגו. */
export function Header({
  subtitle,
  onBack,
  actions,
  className,
}: {
  subtitle: string
  onBack?: () => void
  actions: ReactNode
  className?: string
}) {
  return (
    <header
      className={cn(
        'sticky top-0 z-30 border-b border-line bg-card pt-[env(safe-area-inset-top)]',
        className,
      )}
    >
      <div className="flex h-[60px] items-center justify-between gap-3 px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="חזרה"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line"
            >
              <IconBack size={20} />
            </button>
          ) : (
            <Logo size={38} className="border border-line" />
          )}
          <div className="min-w-0 leading-tight">
            <div className="text-[15px] font-extrabold">טל פילאטיס</div>
            <div className="truncate text-xs text-muted">{subtitle}</div>
          </div>
        </div>
        <div className="flex shrink-0 items-center">{actions}</div>
      </div>
    </header>
  )
}

/** כפתור פעולה בכותרת, עם מונה או נקודה. */
export function HeaderAction({
  label,
  icon,
  badge,
  onClick,
}: {
  label: string
  icon: ReactNode
  badge?: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={badge ? `${label}, ${badge} חדשות` : label}
      className="relative grid h-11 w-10 place-items-center text-ink"
    >
      {icon}
      {!!badge && (
        <span className="absolute end-0.5 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold tabular-nums text-white">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </button>
  )
}
