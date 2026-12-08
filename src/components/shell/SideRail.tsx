import { useLocation, useNavigate } from 'react-router-dom'
import { Logo } from '@/components/Brand'
import { IconSettings } from '@/components/icons'
import { cn } from '@/lib/cn'
import { ADMIN_RAIL, isActive } from './nav'
import type { NavItem } from './nav'

const SETTINGS: NavItem = {
  label: 'הגדרות',
  path: '/admin/settings',
  icon: <IconSettings size={20} />,
}

/** סרגל צד שחור (76px) למחשב, טל בלבד. */
export function SideRail() {
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const row = (item: NavItem) => {
    const active = isActive(item, pathname)
    return (
      <button
        key={item.path}
        type="button"
        onClick={() => navigate(item.path)}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex w-[60px] shrink-0 flex-col items-center gap-1 rounded-xl py-2 text-[11px] transition-colors',
          active ? 'bg-white/15 text-white' : 'text-white/70 hover:text-white',
        )}
      >
        {item.icon}
        {item.label}
      </button>
    )
  }

  return (
    <nav
      aria-label="ניווט ראשי"
      className="sticky top-4 hidden h-[calc(100svh-2rem)] w-[76px] shrink-0 flex-col items-center gap-1.5 overflow-y-auto rounded-[20px] bg-black py-3.5 no-scrollbar lg:flex"
    >
      <span className="mb-2.5 grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white">
        <Logo size={38} />
      </span>
      {ADMIN_RAIL.map(row)}
      <span className="flex-1" />
      {row(SETTINGS)}
    </nav>
  )
}
