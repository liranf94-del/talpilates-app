import { useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ShareSheet } from '@/features/admin/ShareSheet'
import { ReferSheet } from '@/features/client/ReferSheet'
import { IconBell, IconChat, IconClipboard, IconClock, IconInbox, IconLogout, IconMenu, IconSearch, IconPayment, IconSettings, IconShield, IconTicket, IconUser, IconUsers, IconForward } from '@/components/icons'
import { GlassTabBar } from '@/components/shell/GlassTabBar'
import { Header, HeaderAction } from '@/components/shell/Header'
import { SideRail } from '@/components/shell/SideRail'
import { ADMIN_RAIL, ADMIN_TABS, CLIENT_TABS, isActive } from '@/components/shell/nav'
import { Sheet } from '@/components/ui'
import { useActiveAnnouncements } from '@/hooks/useAnnouncements'
import { useAuth } from '@/hooks/useAuth'
import { usePendingPaymentsCount } from '@/hooks/usePayments'
import { usePendingPlanRequestCount } from '@/hooks/usePlanRequests'
import { usePendingRequestCount } from '@/hooks/useAdminBookings'
import { useSetting } from '@/hooks/useSetting'
import { cn } from '@/lib/cn'
import { normalizeILPhone, telHref, waHref } from '@/lib/contact'

const PRIVACY_URL = 'https://www.talpilates.co.il/privacy-policy'

/** כותרות לסרגל העליון במחשב */
const PAGE_TITLES: Record<string, string> = {
  '/admin/requests': 'בקשות מיוחדות',
  '/admin/settings': 'הגדרות',
  '/admin/report': 'דוח חודשי',
}

/**
 * מעטפת האפליקציה: אין מסך בלי ניווט.
 * מובייל: Header + GlassTabBar. מחשב (lg) אצל טל: SideRail + פאנל לבן.
 * מתאמנת במחשב: ממשק המובייל ברוחב max-w-md.
 */
export function AppShell({
  children,
  onBack,
}: {
  children: ReactNode
  /** חזרה מותאמת (למשל שלב קודם באשף) */
  onBack?: () => void
}) {
  const { isAdmin, profile } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { pathname } = location
  const [sheet, setSheet] = useState<null | 'menu' | 'alerts' | 'share'>(null)

  const { unseenCount } = useActiveAnnouncements(!isAdmin)
  const requests = usePendingRequestCount(isAdmin)
  const planRequests = usePendingPlanRequestCount(isAdmin)
  const alerts = requests + planRequests

  const tabs = isAdmin ? ADMIN_TABS : CLIENT_TABS
  const isRoot = tabs.some((t) => t.path === pathname)
  const home = isAdmin ? '/admin' : '/'
  // location.key === 'default' → כניסה ישירה, אין לאן לחזור
  const back =
    onBack ??
    (isRoot
      ? undefined
      : () => (location.key === 'default' ? navigate(home) : navigate(-1)))

  const firstName = profile?.full_name?.split(' ')[0]
  const subtitle = isAdmin
    ? 'כפר יונה · אורנית'
    : firstName
      ? `שלום, ${firstName}`
      : 'פילאטיס פרטי'

  const bell = (
    <HeaderAction
      label="התראות"
      icon={<IconBell size={21} />}
      badge={alerts}
      onClick={() => setSheet('alerts')}
    />
  )

  const title =
    ADMIN_RAIL.find((item) => isActive(item, pathname))?.label ??
    PAGE_TITLES[pathname] ??
    'טל פילאטיס'

  return (
    <div className={cn('min-h-svh', isAdmin && 'lg:flex lg:gap-3 lg:p-4')}>
      {isAdmin && <SideRail />}

      <div
        className={cn(
          'min-w-0',
          isAdmin
            ? 'lg:flex-1 lg:rounded-[20px] lg:bg-card'
            : 'mx-auto max-w-md',
        )}
      >
        <Header
          subtitle={subtitle}
          onBack={back}
          className={cn(isAdmin && 'lg:hidden')}
          actions={
            <>
              {isAdmin ? (
                bell
              ) : (
                <HeaderAction
                  label="הודעות"
                  icon={<IconChat size={21} />}
                  badge={unseenCount}
                  onClick={() => navigate('/messages')}
                />
              )}
              <HeaderAction
                label="תפריט"
                icon={<IconMenu size={21} />}
                onClick={() => setSheet('menu')}
              />
            </>
          }
        />

        {isAdmin && (
          <div className="hidden h-[54px] items-center justify-between border-b border-line px-6 lg:flex">
            <span className="text-[15px] font-bold">{title}</span>
            <div className="flex items-center">
              <HeaderAction
                label="חיפוש לקוחה"
                icon={<IconSearch size={19} />}
                onClick={() => navigate('/admin/clients')}
              />
              {bell}
            </div>
          </div>
        )}

        <main
          className={cn(
            'pb-[calc(106px+env(safe-area-inset-bottom))]',
            isAdmin && 'lg:pb-6',
          )}
        >
          {children}
        </main>
      </div>

      <GlassTabBar
        items={tabs}
        className={cn(isAdmin && 'lg:hidden')}
        onAction={() => setSheet('share')}
      />
      {sheet === 'share' && <ShareSheet onClose={() => setSheet(null)} />}

      <Sheet open={sheet === 'menu'} onClose={() => setSheet(null)} title="תפריט">
        <Menu onClose={() => setSheet(null)} />
      </Sheet>

      {isAdmin && (
        <Sheet
          open={sheet === 'alerts'}
          onClose={() => setSheet(null)}
          title="התראות"
          variant="center"
        >
          <Alerts
            requests={requests}
            planRequests={planRequests}
            onClose={() => setSheet(null)}
          />
        </Sheet>
      )}
    </div>
  )
}

function Alerts({
  requests,
  planRequests,
  onClose,
}: {
  requests: number
  planRequests: number
  onClose: () => void
}) {
  const navigate = useNavigate()
  const payments = usePendingPaymentsCount(true)
  const go = (path: string) => {
    onClose()
    navigate(path)
  }

  return (
    <div className="space-y-1">
      <MenuRow label="בקשות מיוחדות" icon={<IconInbox size={20} />} badge={requests} onClick={() => go('/admin/requests')} />
      <MenuRow label="בקשות חבילה ומנוי" icon={<IconTicket size={20} />} badge={planRequests} onClick={() => go('/admin/packages?tab=pending')} />
      <MenuRow label="חיובים ממתינים" icon={<IconPayment size={20} />} badge={payments} onClick={() => go('/admin/payments')} />
    </div>
  )
}

function Menu({ onClose }: { onClose: () => void }) {
  const { isAdmin, signOut } = useAuth()
  const navigate = useNavigate()
  // טלפון ציבורי של טל (settings.business) — אם חסר/placeholder לא מציגים קשר
  const [referring, setReferring] = useState(false)
  const business = useSetting<{ phone?: string }>('business')
  const phone = normalizeILPhone(business?.phone)

  const go = (path: string) => {
    onClose()
    navigate(path)
  }

  return (
    <div className="space-y-1 pb-2">
      {referring ? (
        <ReferSheet />
      ) : isAdmin ? (
        <>
          <MenuRow label="חבילות" icon={<IconTicket size={20} />} onClick={() => go('/admin/packages')} />
          <MenuRow label="זמינות" icon={<IconClock size={20} />} onClick={() => go('/admin/availability')} />
          <MenuRow label="הודעות" icon={<IconChat size={20} />} onClick={() => go('/admin/announcements')} />
          <MenuRow label="דוח חודשי" icon={<IconClipboard size={20} />} onClick={() => go('/admin/report')} />
          <MenuRow label="הגדרות" icon={<IconSettings size={20} />} onClick={() => go('/admin/settings')} />
        </>
      ) : (
        <>
          <MenuRow label="הודעות" icon={<IconChat size={20} />} onClick={() => go('/messages')} />
          <MenuRow label="התרגילים שלי" icon={<IconClipboard size={20} />} onClick={() => go('/exercises')} />
          <MenuRow label="הביאי חברה" icon={<IconUsers size={20} />} onClick={() => setReferring(true)} />
          <MenuRow label="פרופיל" icon={<IconUser size={20} />} onClick={() => go('/profile')} />

          {phone && (
            <div className="my-3 rounded-[var(--radius-card)] border border-line bg-card p-4">
              <div className="text-sm font-bold">יש שאלה? טל כאן בשבילך</div>
              <div className="mt-3 flex gap-2">
                <a
                  href={waHref(phone, 'היי טל 🙂')}
                  target="_blank"
                  rel="noreferrer"
                  onClick={onClose}
                  className="flex-1 rounded-[var(--radius-btn)] bg-black px-4 py-2.5 text-center text-sm font-semibold text-white"
                >
                  וואטסאפ
                </a>
                <a
                  href={telHref(phone)}
                  onClick={onClose}
                  className="flex-1 rounded-[var(--radius-btn)] border border-line px-4 py-2.5 text-center text-sm font-semibold"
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
            onClick={onClose}
            className={ROW}
          >
            <span className={ROW_ICON}>
              <IconShield size={20} />
            </span>
            <span className="flex-1 font-medium">מדיניות פרטיות</span>
          </a>
        </>
      )}

      <div className="mt-3 border-t border-line pt-3">
        <MenuRow
          label="התנתקות"
          icon={<IconLogout size={20} />}
          onClick={async () => {
            onClose()
            await signOut()
            // בלי next — כדי שהכניסה הבאה לא תחזור למסך שממנו התנתקו
            navigate('/login', { replace: true })
          }}
        />
      </div>
    </div>
  )
}

const ROW =
  'flex w-full items-center gap-3 rounded-[var(--radius-card)] px-2 py-3 text-right transition-colors hover:bg-surface'
const ROW_ICON = 'grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-btn)] bg-surface'

function MenuRow({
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
    <button type="button" onClick={onClick} className={ROW}>
      <span className={ROW_ICON}>{icon}</span>
      <span className="flex-1 font-medium">{label}</span>
      {badge ? (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1.5 text-xs font-bold text-white">
          {badge > 9 ? '9+' : badge}
        </span>
      ) : (
        <span aria-hidden className="text-muted"><IconForward size={16} /></span>
      )}
    </button>
  )
}
