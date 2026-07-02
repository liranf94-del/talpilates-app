import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Button, Card, Skeleton } from '@/components/ui'
import { useAuth } from '@/hooks/useAuth'
import { useAdminDashboard } from '@/hooks/useAdminDashboard'
import { normalizeILPhone, telHref, waHref } from '@/lib/contact'
import { formatDateShort, formatTimeRange } from '@/lib/format'
import { LOCATION_LABELS } from '@/lib/types'

/** ברכה לפי שעה בישראל — גם ללוח של טל מגיע בית חם. */
function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'Asia/Jerusalem',
    }).format(new Date()),
  )
  if (hour >= 5 && hour < 12) return 'בוקר טוב'
  if (hour >= 12 && hour < 17) return 'צהריים טובים'
  if (hour >= 17 && hour < 22) return 'ערב טוב'
  return 'לילה טוב'
}

export function AdminDashboard() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const { data, loading } = useAdminDashboard()
  const firstName = profile?.full_name?.split(' ')[0] ?? 'טל'
  const next = data?.nextBooking
  const nextPhone = normalizeILPhone(next?.client?.phone)
  const needsAttention =
    (data?.specialPendingCount ?? 0) + (data?.planPendingCount ?? 0) > 0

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
          <p className="text-sm text-muted">{greeting()},</p>
          <h1 className="text-2xl font-extrabold text-ink">{firstName} 👋</h1>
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
            {/* השיעור הבא — המידע המרכזי, עם קיצורי קשר */}
            <Card className="border border-line border-r-4 border-r-accent">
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
                  <div className="mt-0.5 text-xs text-muted">
                    {LOCATION_LABELS[next.location_mode] ?? ''}
                  </div>
                  {nextPhone && (
                    <div className="mt-3 flex gap-2">
                      <a
                        href={waHref(nextPhone)}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent"
                      >
                        וואטסאפ
                      </a>
                      <a
                        href={telHref(nextPhone)}
                        className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent"
                      >
                        התקשרות
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted">
                  אין שיעורים קרובים. אפשר לפתוח זמינות חדשה 🙂
                </p>
              )}
            </Card>

            {/* שיעורים היום / השבוע / הזמנות חדשות */}
            <div className="grid grid-cols-3 gap-3">
              <StatTile value={data?.todayCount ?? 0} label="היום" />
              <StatTile value={data?.weekCount ?? 0} label="השבוע" />
              <StatTile value={data?.recentCount ?? 0} label="הזמנות חדשות" />
            </div>

            {/* דורש טיפול — בקשות מיוחדות + בקשות חבילה/מנוי */}
            {needsAttention && (
              <div className="space-y-2">
                {(data?.specialPendingCount ?? 0) > 0 && (
                  <AttentionRow
                    count={data!.specialPendingCount}
                    label="בקשות מיוחדות לטיפול"
                    onClick={() => navigate('/admin/requests')}
                  />
                )}
                {(data?.planPendingCount ?? 0) > 0 && (
                  <AttentionRow
                    count={data!.planPendingCount}
                    label="בקשות חבילה ומנוי ממתינות"
                    onClick={() => navigate('/admin/plan-requests')}
                  />
                )}
              </div>
            )}

            {/* הודעות פעילות — מה הלקוחות רואות עכשיו */}
            {(data?.activeAnnouncementCount ?? 0) > 0 && (
              <button
                onClick={() => navigate('/admin/announcements')}
                className="flex w-full items-center justify-between gap-3 rounded-2xl bg-accent-soft/70 px-4 py-3 text-right transition-transform active:scale-[0.99]"
              >
                <span className="text-sm font-medium text-ink">
                  📣{' '}
                  {data!.activeAnnouncementCount === 1
                    ? 'הודעה אחת מוצגת כרגע ללקוחות'
                    : `${data!.activeAnnouncementCount} הודעות מוצגות כרגע ללקוחות`}
                </span>
                <span aria-hidden className="text-accent">
                  ‹
                </span>
              </button>
            )}

            {/* פעולות מהירות */}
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
              <Button
                variant="secondary"
                onClick={() => navigate('/admin/announcements')}
              >
                📣 הודעה ללקוחות
              </Button>
              <Button
                variant="secondary"
                onClick={() => navigate('/admin/clients')}
              >
                לקוחות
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

function AttentionRow({
  count,
  label,
  onClick,
}: {
  count: number
  label: string
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center justify-between rounded-[var(--radius-card)] bg-accent p-4 text-right text-white shadow-pop transition-transform active:scale-[0.99]"
    >
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-xl font-extrabold tabular-nums">
          {count}
        </span>
        <span className="text-sm font-semibold">{label}</span>
      </div>
      <span aria-hidden className="text-xl opacity-80">
        ←
      </span>
    </button>
  )
}
