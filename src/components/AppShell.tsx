import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Sheet } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useSetting } from '@/hooks/useSetting'
import { useActiveAnnouncements } from '@/hooks/useAnnouncements'
import { usePendingPlanRequestCount } from '@/hooks/usePlanRequests'
import { usePendingPaymentsCount } from '@/hooks/usePayments'
import { normalizeILPhone, telHref, waHref } from '@/lib/contact'
import { cn } from '@/lib/cn'

const PRIVACY_URL = 'https://www.talpilates.co.il/privacy-policy'

/**
 * מעטפת האפליקציה: תפריט עליון (המבורגר) + תוכן + ניווט תחתון קבוע.
 * הניווט התחתון = 4 פעולות יומיומיות בלבד; כל השאר בתפריט.
 * Mobile-first, RTL.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh pb-[calc(5rem+env(safe-area-inset-bottom))]">
      <TopMenu />
      {children}
      <BottomNav />
    </div>
  )
}

// ---------------------------------------------------------------------------
// ניווט תחתון — 4 פריטים, מצב פעיל בגלולה רכה
// ---------------------------------------------------------------------------
interface NavItem {
  label: string
  icon: ReactNode
  path: string
  active: (path: string) => boolean
}

function BottomNav() {
  const { isAdmin } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const adminNav: NavItem[] = [
    { label: 'בית', path: '/admin', icon: <IconHome />, active: (p) => p === '/admin' },
    { label: 'יומן', path: '/admin/calendar', icon: <IconCalendar />, active: (p) => p.startsWith('/admin/calendar') },
    { label: 'לקוחות', path: '/admin/clients', icon: <IconUsers />, active: (p) => p.startsWith('/admin/clients') },
    { label: 'חבילות', path: '/admin/packages', icon: <IconTicket />, active: (p) => p.startsWith('/admin/packages') },
  ]

  const clientNav: NavItem[] = [
    { label: 'בית', path: '/', icon: <IconHome />, active: (p) => p === '/' },
    { label: 'הזמנת שיעור', path: '/book', icon: <IconPlus />, active: (p) => p.startsWith('/book') },
    { label: 'השיעורים שלי', path: '/my', icon: <IconList />, active: (p) => p.startsWith('/my') },
    { label: 'חבילות', path: '/package', icon: <IconTicket />, active: (p) => p.startsWith('/package') },
  ]

  const items = isAdmin ? adminNav : clientNav

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-md items-stretch justify-around px-2 pb-[env(safe-area-inset-bottom)]">
        {items.map((item) => {
          const isActive = item.active(pathname)
          return (
            <button
              key={item.label}
              onClick={() => navigate(item.path)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'group flex flex-1 flex-col items-center gap-1 pb-2 pt-1.5 text-[11px] transition-colors',
                isActive
                  ? 'font-semibold text-accent'
                  : 'font-medium text-muted hover:text-ink',
              )}
            >
              <span
                className={cn(
                  'grid h-8 w-14 place-items-center rounded-full transition-colors',
                  isActive
                    ? 'bg-accent-soft'
                    : 'bg-transparent group-hover:bg-surface',
                )}
              >
                {item.icon}
              </span>
              <span className="leading-none">{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

// ---------------------------------------------------------------------------
// תפריט עליון (המבורגר) — לקוחה ואדמין
// ---------------------------------------------------------------------------
function TopMenu() {
  const { isAdmin, profile, signOut } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(0)
  const firstName = profile?.full_name?.split(' ')[0] ?? ''

  // טלפון ציבורי של טל (settings.business) — אם חסר/placeholder לא מציגים קשר
  const business = useSetting<{ phone?: string }>('business')
  const phone = normalizeILPhone(business?.phone)

  // הודעות פעילות שטרם נקראו (לקוחה) — נקודה על ההמבורגר + מונה בתפריט
  const { unseenCount } = useActiveAnnouncements(!isAdmin)

  // בקשות חבילה/מנוי ממתינות (אדמין) — תג בתפריט + נקודה על ההמבורגר
  const planPending = usePendingPlanRequestCount(isAdmin)

  // חיובים ממתינים (אדמין) — תג על שורת "תשלומים" בלבד (בלי נקודה: לא דחוף)
  const paymentsPending = usePendingPaymentsCount(isAdmin)

  // ספירת בקשות מיוחדות ממתינות — נקודה על ההמבורגר + מונה בתפריט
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

  const go = (path: string) => {
    setOpen(false)
    navigate(path)
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="תפריט"
        className="fixed left-4 top-[calc(0.75rem+env(safe-area-inset-top))] z-40 grid h-10 w-10 place-items-center rounded-full border border-line bg-bg/90 text-ink shadow-soft backdrop-blur transition-transform active:scale-95"
      >
        <IconMenu />
        {(isAdmin ? pending + planPending > 0 : unseenCount > 0) && (
          <span
            className={cn(
              'absolute -left-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-bg',
              isAdmin ? 'bg-danger' : 'bg-accent',
            )}
            aria-label={isAdmin ? 'יש בקשות שממתינות' : 'יש הודעות חדשות'}
          />
        )}
      </button>

      <Sheet open={open} onClose={() => setOpen(false)}>
        <div className="pb-2">
          {/* כותרת חמה */}
          <header className="px-1 pb-4 pt-1">
            <h2 className="text-xl font-extrabold text-ink">
              {firstName ? `היי ${firstName} 🌿` : 'תפריט'}
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {isAdmin ? 'כל הניהול, במקום אחד.' : 'טל פילאטיס — כאן בשבילך.'}
            </p>
          </header>

          {isAdmin ? (
            <div className="space-y-1">
              <MenuRow
                label="הודעות"
                icon={<IconMegaphone />}
                onClick={() => go('/admin/announcements')}
              />
              <MenuRow
                label="זמינות"
                icon={<IconClock />}
                onClick={() => go('/admin/availability')}
              />
              <MenuRow
                label="בקשות מיוחדות"
                icon={<IconInbox />}
                badge={pending}
                onClick={() => go('/admin/requests')}
              />
              <MenuRow
                label="בקשות חבילה ומנוי"
                icon={<IconTicket />}
                badge={planPending}
                onClick={() => go('/admin/plan-requests')}
              />
              <MenuRow
                label="תשלומים"
                icon={<IconCoins />}
                badge={paymentsPending}
                onClick={() => go('/admin/payments')}
              />
            </div>
          ) : (
            <div className="space-y-1">
              <MenuRow
                label="הודעות"
                icon={<IconMegaphone />}
                badge={unseenCount}
                onClick={() => go('/messages')}
              />
              <MenuRow
                label="פרופיל"
                icon={<IconUser />}
                onClick={() => go('/profile')}
              />

              {/* יצירת קשר — רק כשיש טלפון אמיתי ב-settings */}
              {phone && (
                <div className="my-3 rounded-2xl bg-accent-soft/70 p-4">
                  <div className="text-sm font-semibold text-ink">
                    יש שאלה? טל כאן בשבילך 💬
                  </div>
                  <div className="mt-3 flex gap-2">
                    <a
                      href={waHref(phone, 'היי טל 🙂')}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setOpen(false)}
                      className="flex-1 rounded-full bg-accent px-4 py-2.5 text-center text-sm font-semibold text-white transition-transform active:scale-[0.98]"
                    >
                      וואטסאפ
                    </a>
                    <a
                      href={telHref(phone)}
                      onClick={() => setOpen(false)}
                      className="flex-1 rounded-full border border-accent/30 bg-bg px-4 py-2.5 text-center text-sm font-semibold text-accent transition-transform active:scale-[0.98]"
                    >
                      התקשרי
                    </a>
                  </div>
                </div>
              )}

              <a
                href={PRIVACY_URL}
                target="_blank"
                rel="noreferrer"
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-right transition-colors hover:bg-surface"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface text-accent">
                  <IconShield />
                </span>
                <span className="flex-1 font-medium text-ink">מדיניות פרטיות</span>
                <span aria-hidden className="text-muted">‹</span>
              </a>
            </div>
          )}

          {/* התנתקות — משנית, מופרדת */}
          <div className="mt-3 border-t border-line pt-3">
            <button
              onClick={() => {
                setOpen(false)
                signOut()
              }}
              className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-right text-muted transition-colors hover:bg-surface hover:text-ink"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface">
                <IconLogout />
              </span>
              <span className="text-sm font-medium">התנתקות</span>
            </button>
          </div>
        </div>
      </Sheet>
    </>
  )
}

/** שורת תפריט: אייקון בעיגול רך, תווית, מונה/תג "בקרוב", חץ המשך. */
function MenuRow({
  label,
  icon,
  onClick,
  badge,
  soon,
}: {
  label: string
  icon: ReactNode
  onClick?: () => void
  badge?: number
  soon?: boolean
}) {
  return (
    <button
      onClick={soon ? undefined : onClick}
      disabled={soon}
      className={cn(
        'flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-right transition-colors',
        soon ? 'cursor-default opacity-55' : 'hover:bg-surface',
      )}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
        {icon}
      </span>
      <span className="flex-1 font-medium text-ink">{label}</span>
      {badge ? (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1.5 text-xs font-bold text-white">
          {badge > 9 ? '9+' : badge}
        </span>
      ) : soon ? (
        <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted">
          בקרוב
        </span>
      ) : (
        <span aria-hidden className="text-muted">‹</span>
      )}
    </button>
  )
}

// ---- icons (stroke, currentColor) ----
const svg = (children: ReactNode, size = 22) => (
  <svg
    width={size}
    height={size}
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
const IconMenu = () => svg(<path d="M4 7h16M4 12h16M4 17h10" />, 20)
const IconCoins = () =>
  svg(
    <>
      <circle cx="9" cy="9" r="5.5" />
      <path d="M14.5 7.5a5.5 5.5 0 1 1-4 9.9" />
    </>,
    20,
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
    20,
  )
const IconMegaphone = () =>
  svg(
    <>
      <path d="M3 11v2a1 1 0 0 0 1 1h2l4 4V6L6 10H4a1 1 0 0 0-1 1z" />
      <path d="M14 8.5a4 4 0 0 1 0 7M17 6a8 8 0 0 1 0 12" />
    </>,
    20,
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
    20,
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
    <path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" />,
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
    20,
  )
const IconUsers = () =>
  svg(
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M16 5.5a3 3 0 0 1 0 5.5M16.5 13.5a5.5 5.5 0 0 1 4 5.5" />
    </>,
  )
const IconShield = () =>
  svg(
    <>
      <path d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
      <path d="M9 12l2 2 4-4" />
    </>,
    20,
  )
const IconLogout = () =>
  svg(
    <>
      <path d="M14 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8" />
      <path d="M17 8l4 4-4 4M21 12H10" />
    </>,
    20,
  )
