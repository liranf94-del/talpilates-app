import { useLocation, useNavigate } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { isActive } from './nav'
import type { NavItem } from './nav'

/** סרגל זכוכית צף בתחתית. */
export function GlassTabBar({
  items,
  className,
  onAction,
}: {
  items: NavItem[]
  className?: string
  /** פריט בלי נתיב (path ריק) — פעולה במקום ניווט */
  onAction?: () => void
}) {
  const navigate = useNavigate()
  const { pathname } = useLocation()

  return (
    <nav
      aria-label="ניווט ראשי"
      className={cn(
        'fixed inset-x-4 bottom-[calc(16px+env(safe-area-inset-bottom))] z-40 mx-auto flex h-[66px] max-w-[26rem] items-center justify-around rounded-[var(--radius-bar)] border border-white/85 bg-white/62 px-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_12px_32px_rgba(0,0,0,0.14)] backdrop-blur-[24px] backdrop-saturate-[1.8]',
        className,
      )}
    >
      {items.map((item) => {
        const active = isActive(item, pathname)
        return (
          <button
            key={item.label}
            type="button"
            onClick={() => (item.path ? navigate(item.path) : onAction?.())}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-[52px] w-[66px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-[26px] text-[10px] transition-colors',
              active ? 'bg-black/7 font-bold' : 'font-medium',
              active && !item.primary ? 'text-accent' : 'text-ink',
            )}
          >
            {item.primary ? (
              <span className="grid h-7 w-10 place-items-center rounded-full bg-black text-white">
                {item.icon}
              </span>
            ) : (
              item.icon
            )}
            <span>{item.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
