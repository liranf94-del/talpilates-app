import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Sheet } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/cn'

const PRIVACY_URL = 'https://www.talpilates.co.il/privacy-policy'

/**
 * מעטפת האפליקציה: תוכן + ניווט תחתון קבוע (mobile-first, RTL).
 * 4 פריטים בלבד בניווט; משניים נכנסים ל"עוד" (אדמין) או לתפריט חשבון (לקוחה).
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth()
  return (
    <div className="min-h-svh pb-[calc(5rem+env(safe-area-inset-bottom))]">
      {!isAdmin && <AccountMenu />}
      {children}
      <BottomNav />
    </div>
  )
}

interface NavItem {
  label: string
  icon: ReactNode
  path?: string
  onClick?: () => void
  active: (path: string) => boolean
  badge?: number
}

function BottomNav() {
  const { isAdmin, signOut } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  const [pending, setPending] = useState(0)

  // ספירת בקשות מיוחדות ממתינות — תג על "עוד" כדי לא להסתיר התראות
  useEffect(() => {
    if (!isAdmin) return
    let active = true
    supabase
      .from('bookings')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending')
      .then(({ count }) => {
        if (active) setPending(count ?? 0)
      })
    return () => {
      active = false
    }
  }, [isAdmin])

  const adminItems: NavItem[] = [
    { label: 'בית', path: '/admin', icon: <IconHome />, active: (p) => p === '/admin' },
    { label: 'יומן', path: '/admin/calendar', icon: <IconCalendar />, active: (p) => p.startsWith('/admin/calendar') },
    { label: 'לקוחות', path: '/admin/clients', icon: <IconUsers />, active: (p) => p.startsWith('/admin/clients') },
    {
      label: 'עוד',
      icon: <IconMore />,
      onClick: () => setMoreOpen(true),
      badge: pending,
      active: (p) =>
        p.startsWith('/admin/availability') ||
        p.startsWith('/admin/requests') ||
        p.startsWith('/admin/packages') ||
        p.startsWith('/admin/settings'),
    },
  ]

  const clientItems: NavItem[] = [
    { label: 'בית', path: '/', icon: <IconHome />, active: (p) => p === '/' },
    { label: 'קביעת שיעור', path: '/book', icon: <IconPlus />, active: (p) => p.startsWith('/book') },
    { label: 'השיעורים שלי', path: '/my', icon: <IconList />, active: (p) => p.startsWith('/my') },
    { label: 'כרטיסייה', path: '/package', icon: <IconTicket />, active: (p) => p.startsWith('/package') },
  ]

  const items = isAdmin ? adminItems : clientItems

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-md items-stretch justify-around px-1 pb-[env(safe-area-inset-bottom)]">
          {items.map((item) => {
            const isActive = item.active(pathname)
            return (
              <button
                key={item.label}
                onClick={() =>
                  item.onClick ? item.onClick() : navigate(item.path!)
                }
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors',
                  isActive ? 'text-accent' : 'text-muted hover:text-ink',
                )}
              >
                <span className="relative">
                  {item.icon}
                  {item.badge ? (
                    <span className="absolute -top-1.5 -left-2 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  ) : null}
                </span>
                <span className="leading-none">{item.label}</span>
              </button>
            )
          })}
        </div>
      </nav>

      {/* "עוד" של האדמין — מסכים משניים */}
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="עוד">
        <div className="space-y-1 pb-2">
          <SheetLink
            label="זמינות"
            icon={<IconClock />}
            onClick={() => {
              setMoreOpen(false)
              navigate('/admin/availability')
            }}
          />
          <SheetLink
            label="בקשות מיוחדות"
            icon={<IconInbox />}
            badge={pending}
            onClick={() => {
              setMoreOpen(false)
              navigate('/admin/requests')
            }}
          />
          <SheetLink
            label="כרטיסיות"
            icon={<IconTicket />}
            onClick={() => {
              setMoreOpen(false)
              navigate('/admin/packages')
            }}
          />
          <SheetLink
            label="הגדרות"
            icon={<IconSettings />}
            onClick={() => {
              setMoreOpen(false)
              navigate('/admin/settings')
            }}
          />
          <SheetLink
            label="התנתקות"
            icon={<IconLogout />}
            onClick={() => {
              setMoreOpen(false)
              signOut()
            }}
          />
        </div>
      </Sheet>
    </>
  )
}

/** תפריט חשבון ללקוחה — כפתור קטן בפינה + גיליון. */
function AccountMenu() {
  const navigate = useNavigate()
  const { signOut } = useAuth()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="החשבון שלי"
        className="fixed left-4 top-[calc(0.75rem+env(safe-area-inset-top))] z-40 grid h-10 w-10 place-items-center rounded-full border border-line bg-bg/90 text-ink shadow-soft backdrop-blur"
      >
        <IconUser />
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title="החשבון שלי">
        <div className="space-y-1 pb-2">
          <SheetLink
            label="פרופיל"
            icon={<IconUser />}
            onClick={() => {
              setOpen(false)
              navigate('/profile')
            }}
          />
          <a
            href={PRIVACY_URL}
            target="_blank"
            rel="noreferrer"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-right text-ink transition-colors hover:bg-surface"
          >
            <span className="text-muted">
              <IconShield />
            </span>
            <span className="font-medium">מדיניות פרטיות</span>
          </a>
          <SheetLink
            label="התנתקות"
            icon={<IconLogout />}
            onClick={() => {
              setOpen(false)
              signOut()
            }}
          />
        </div>
      </Sheet>
    </>
  )
}

function SheetLink({
  label,
  icon,
  onClick,
  badge,
}: {
  label: string
  icon: ReactNode
  onClick: () => void
  badge?: number
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-right text-ink transition-colors hover:bg-surface"
    >
      <span className="text-muted">{icon}</span>
      <span className="font-medium">{label}</span>
      {badge ? (
        <span className="mr-auto grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1.5 text-xs font-bold text-white">
          {badge > 9 ? '9+' : badge}
        </span>
      ) : null}
    </button>
  )
}

// ---- icons (stroke, currentColor) ----
const svg = (children: ReactNode) => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {children}
  </svg>
)
const IconHome = () =>
  svg(
    <>
      <path d="M3 10.5 12 4l9 6.5" />
      <path d="M5 9.5V20h14V9.5" />
    </>,
  )
const IconInbox = () =>
  svg(
    <>
      <path d="M4 13l2-7h12l2 7v5H4z" />
      <path d="M4 13h4l1.5 2h5L16 13h4" />
    </>,
  )
const IconCalendar = () =>
  svg(
    <>
      <rect x="3" y="4.5" width="18" height="16" rx="2" />
      <path d="M3 9h18M8 3v3M16 3v3" />
    </>,
  )
const IconClock = () =>
  svg(
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>,
  )
const IconMore = () =>
  svg(
    <>
      <circle cx="5" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="19" cy="12" r="1.4" />
    </>,
  )
const IconPlus = () =>
  svg(
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8.5v7M8.5 12h7" />
    </>,
  )
const IconTicket = () =>
  svg(
    <>
      <path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" />
    </>,
  )
const IconList = () =>
  svg(
    <>
      <path d="M8 6h12M8 12h12M8 18h12" />
      <circle cx="4" cy="6" r="0.6" />
      <circle cx="4" cy="12" r="0.6" />
      <circle cx="4" cy="18" r="0.6" />
    </>,
  )
const IconUser = () =>
  svg(
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5.5 20a6.5 6.5 0 0 1 13 0" />
    </>,
  )
const IconUsers = () =>
  svg(
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M16 5.5a3 3 0 0 1 0 5.5M16.5 13.5a5.5 5.5 0 0 1 4 5.5" />
    </>,
  )
const IconSettings = () =>
  svg(
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8" />
    </>,
  )
const IconShield = () =>
  svg(
    <>
      <path d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
      <path d="M9 12l2 2 4-4" />
    </>,
  )
const IconLogout = () =>
  svg(
    <>
      <path d="M14 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8" />
      <path d="M17 8l4 4-4 4M21 12H10" />
    </>,
  )
