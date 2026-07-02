import { AppShell } from '@/components/AppShell'
import { Card, EmptyState, Skeleton } from '@/components/ui'
import { useAdminPackagesOverview } from '@/hooks/useAdminPackages'

function fmt(s: string): string {
  return new Intl.DateTimeFormat('he-IL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date(`${s}T12:00:00Z`))
}

export function AdminPackages() {
  const { cards, loading } = useAdminPackagesOverview()

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <header>
          <p className="text-sm text-muted">לוח ניהול</p>
          <h1 className="text-2xl font-extrabold text-ink">חבילות פעילות</h1>
        </header>

        <div className="mt-6 space-y-3">
          {loading && [0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}

          {cards && cards.length === 0 && (
            <EmptyState
              icon="🎟️"
              title="אין חבילות פעילות"
              description="חבילות מוקצות מתוך מסך לקוחות ← פרטי לקוחה. כשתוקצה חבילה, היא תופיע כאן עם היתרה."
            />
          )}

          {cards?.map((c) => (
            <Card key={c.id} className="flex items-center justify-between gap-3 border border-line">
              <div className="min-w-0">
                <div className="font-bold text-ink">
                  {c.client?.full_name ?? 'לקוחה'}
                </div>
                <div className="text-xs text-muted">
                  {c.plan?.title ?? 'חבילה'}
                  {c.expires_at && ` · עד ${fmt(c.expires_at)}`}
                </div>
              </div>
              <div className="shrink-0 text-left">
                <span className="text-xl font-extrabold tabular-nums text-accent">
                  {c.remaining}
                </span>
                <span className="text-xs text-muted">/{c.total}</span>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </AppShell>
  )
}
