import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Button, Card, EmptyState, Skeleton } from '@/components/ui'
import { useMyPackage, usePlans } from '@/hooks/usePackages'
import type { PackageUsageRow, PunchCardWithPlan } from '@/hooks/usePackages'
import { formatPrice } from '@/lib/format'
import type { Plan } from '@/lib/types'

const USAGE_LABEL: Record<string, string> = {
  completed: 'שיעור שהושלם',
  no_show: 'אי-הגעה',
  late_cancel: 'ביטול מאוחר',
  manual: 'התאמה ידנית',
}

function formatYmd(s: string): string {
  return new Intl.DateTimeFormat('he-IL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date(`${s}T12:00:00Z`))
}

export function MyPackage() {
  const navigate = useNavigate()
  const { activeCards, usages, loading } = useMyPackage()
  const { plans } = usePlans()
  const catalog = (plans ?? []).filter((p) => p.plan_type !== 'single')

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <header>
          <h1 className="text-2xl font-extrabold text-ink">הכרטיסייה שלי</h1>
          <p className="mt-1 text-sm text-muted">
            יתרת השיעורים והמסלולים שלך.
          </p>
        </header>

        {loading ? (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-28" />
          </div>
        ) : activeCards.length > 0 ? (
          <div className="mt-6 space-y-3">
            {activeCards.map((c) => (
              <ActiveCard key={c.id} card={c} />
            ))}
          </div>
        ) : (
          <div className="mt-8">
            <EmptyState
              icon="🎟️"
              title="אין כרטיסייה פעילה"
              description="לרכישה או חידוש כרטיסייה אפשר לדבר עם טל. בינתיים אפשר לקבוע שיעור בודד."
              action={
                <Button onClick={() => navigate('/book')}>קביעת שיעור</Button>
              }
            />
          </div>
        )}

        {usages.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-2 text-sm font-semibold text-ink/70">
              היסטוריית ניצול
            </h2>
            <div className="space-y-2">
              {usages.map((u) => (
                <UsageRow key={u.id} usage={u} />
              ))}
            </div>
          </section>
        )}

        {catalog.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-2 text-sm font-semibold text-ink/70">מסלולים</h2>
            <div className="space-y-2">
              {catalog.map((p) => (
                <PlanRow key={p.id} plan={p} />
              ))}
            </div>
            <p className="mt-3 text-center text-xs text-muted">
              לרכישה או חידוש — דברי עם טל.
            </p>
          </section>
        )}
      </div>
    </AppShell>
  )
}

function ActiveCard({ card }: { card: PunchCardWithPlan }) {
  const pct = card.total > 0 ? Math.round((card.remaining / card.total) * 100) : 0
  return (
    <Card className="border border-line">
      <div className="font-bold text-ink">{card.plan?.title ?? 'כרטיסייה'}</div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="text-3xl font-extrabold tabular-nums text-accent">
          {card.remaining}
        </span>
        <span className="text-sm text-muted">מתוך {card.total} שיעורים</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-bg">
        <div
          className="h-full rounded-full bg-accent"
          style={{ width: `${pct}%` }}
        />
      </div>
      {card.expires_at && (
        <div className="mt-2 text-xs text-muted">
          בתוקף עד {formatYmd(card.expires_at)}
        </div>
      )}
    </Card>
  )
}

function UsageRow({ usage }: { usage: PackageUsageRow }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2 text-sm">
      <span className="text-ink">
        {usage.booking?.service?.name ?? 'שיעור'}
        {usage.booking?.date && ` · ${formatYmd(usage.booking.date)}`}
      </span>
      <span className="shrink-0 text-xs text-muted">
        {USAGE_LABEL[usage.usage_type] ?? usage.usage_type}
      </span>
    </div>
  )
}

function PlanRow({ plan }: { plan: Plan }) {
  const months = plan.validity_days ? Math.round(plan.validity_days / 30) : null
  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-4 py-3">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-ink">{plan.title}</div>
        <div className="text-xs text-muted">
          {plan.lessons_count ? `${plan.lessons_count} שיעורים` : ''}
          {months ? ` · תוקף ${months} חודשים` : ''}
        </div>
      </div>
      <div className="shrink-0 text-sm font-bold text-accent">
        {plan.price_ils == null ? 'לפי תיאום' : formatPrice(plan.price_ils)}
      </div>
    </div>
  )
}
