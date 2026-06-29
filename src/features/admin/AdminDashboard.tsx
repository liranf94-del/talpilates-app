import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Button, Card, Skeleton } from '@/components/ui'
import { useAuth } from '@/hooks/useAuth'
import { useAdminDashboard } from '@/hooks/useAdminDashboard'
import { formatDateShort, formatTimeRange } from '@/lib/format'

export function AdminDashboard() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const { data, loading } = useAdminDashboard()
  const firstName = profile?.full_name?.split(' ')[0] ?? 'טל'
  const next = data?.nextBooking

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <div className="flex justify-center">
          <img
            src="/brand/tal-pilates-wordmark.png"
            alt="טל פילאטיס"
            className="h-11 w-auto"
          />
        </div>

        <header className="mt-7">
          <p className="text-sm text-muted">לוח ניהול</p>
          <h1 className="text-2xl font-extrabold text-ink">שלום, {firstName} 👋</h1>
        </header>

        {loading ? (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-20" />
            <div className="grid grid-cols-2 gap-3">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {/* השיעור הבא — המידע המרכזי */}
            <Card className="border border-line">
              <div className="text-sm font-semibold text-muted">השיעור הבא</div>
              {next ? (
                <div className="mt-2">
                  <div className="text-lg font-bold text-ink">
                    {next.client?.full_name ?? 'לקוחה'} ·{' '}
                    {next.service?.name ?? ''}
                  </div>
                  <div className="mt-0.5 text-sm text-accent">
                    {formatDateShort(next.date)} ·{' '}
                    {formatTimeRange(
                      next.start_time,
                      next.service?.duration_min ?? 50,
                    )}
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted">אין שיעורים קרובים.</p>
              )}
            </Card>

            {/* שיעורים היום / השבוע / הזמנות חדשות */}
            <div className="grid grid-cols-3 gap-3">
              <StatTile value={data?.todayCount ?? 0} label="היום" />
              <StatTile value={data?.weekCount ?? 0} label="השבוע" />
              <StatTile value={data?.recentCount ?? 0} label="הזמנות חדשות" />
            </div>

            {/* בקשות מיוחדות — רק אם יש (דורש תיאום ידני) */}
            {data && data.specialPendingCount > 0 && (
              <button
                onClick={() => navigate('/admin/requests')}
                className="flex w-full items-center justify-between rounded-[var(--radius-card)] bg-accent p-5 text-right text-white shadow-pop transition-transform active:scale-[0.99]"
              >
                <div>
                  <div className="text-3xl font-extrabold tabular-nums">
                    {data.specialPendingCount}
                  </div>
                  <div className="text-sm text-white/90">
                    בקשות מיוחדות לטיפול
                  </div>
                </div>
                <span aria-hidden className="text-2xl opacity-80">
                  ←
                </span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <Button onClick={() => navigate('/admin/calendar')}>
                צפייה ביומן
              </Button>
              <Button
                variant="secondary"
                onClick={() => navigate('/admin/availability')}
              >
                ניהול זמינות
              </Button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  )
}

function StatTile({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-soft">
      <div className="text-2xl font-extrabold tabular-nums text-ink">{value}</div>
      <div className="mt-0.5 text-xs text-muted">{label}</div>
    </div>
  )
}
