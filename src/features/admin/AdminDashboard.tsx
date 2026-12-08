import { Link } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Button, Skeleton } from '@/components/ui'
import { useAdminDashboard } from '@/hooks/useAdminDashboard'
import { normalizeILPhone, telHref, waHref } from '@/lib/contact'
import { formatDateLong, formatDateShort, formatPrice, formatTimeRange } from '@/lib/format'
import { LOCATION_LABELS } from '@/lib/types'

const rowStyle = 'flex min-h-12 items-center justify-between gap-3 border-b border-line py-3 text-sm font-medium hover:text-accent'

export function AdminDashboard() {
  const { data, loading, failed, reload } = useAdminDashboard()
  const next = data?.nextBooking
  const phone = normalizeILPhone(next?.client?.phone)
  const hasTasks = data && (data.specialPendingCount + data.planPendingCount + data.pendingPaymentCount > 0)

  return (
    <AppShell>
      <main className="mx-auto max-w-5xl px-5 py-8 md:px-10">
        <header className="flex items-center justify-between gap-4 border-b border-line pb-5">
          <div>
            <p className="text-sm text-ink/75">{formatDateLong(new Date())}</p>
            <h1 className="mt-1 text-3xl font-extrabold">היום בקליניקה</h1>
          </div>
          <img src="/brand/tal-pilates-wordmark.png" alt="טל פילאטיס" className="h-10 w-auto" />
        </header>

        {failed ? (
          <div role="alert" className="mt-6 space-y-3">
            <p>לא הצלחנו לטעון את נתוני היום.</p>
            <Button onClick={reload}>נסי שוב</Button>
          </div>
        ) : loading || !data ? (
          <div aria-label="הנתונים נטענים" className="mt-6 space-y-3">
            <Skeleton className="h-32" /><Skeleton className="h-20" />
          </div>
        ) : (
          <div className="mt-6 grid items-start gap-7 md:grid-cols-[3fr_2fr]">
            <div className="space-y-5">
              <section className="rounded-[var(--radius-card)] border border-line bg-accent-soft p-5 md:p-7">
                <h2 className="text-sm font-bold text-accent">השיעור הבא</h2>
                {next ? (
                  <>
                    <p className="mt-3 text-3xl font-extrabold tabular-nums"><bdi>{formatTimeRange(next.start_time, next.service?.duration_min ?? 50)}</bdi></p>
                    <p className="mt-2 text-lg font-bold">{next.client?.full_name ?? 'לקוחה'} · {next.service?.name}</p>
                    <p className="mt-1 text-sm">{formatDateShort(next.date)} · {LOCATION_LABELS[next.location_mode]}</p>
                    {phone && (
                      <div className="mt-3 flex gap-5 text-sm font-semibold text-accent">
                        <a className="py-3" href={waHref(phone)} target="_blank" rel="noreferrer">וואטסאפ</a>
                        <a className="py-3" href={telHref(phone)}>התקשרות</a>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="mt-2">
                    <p className="text-xl font-bold">אין שיעורים קרובים</p>
                    <Link className="mt-2 inline-block py-2 text-sm font-semibold text-accent underline" to="/admin/availability">פתיחת זמינות</Link>
                  </div>
                )}
              </section>
              <dl className="grid grid-cols-3 gap-2 border-b border-line pb-4">
                {[[data.todayCount, 'מאושרים היום'], [data.weekCount, 'ב־7 הימים הבאים'], [data.recentCount, 'הזמנות חדשות']].map(([value, label]) => (
                  <div key={label} className="flex flex-col-reverse">
                    <dt className="text-xs text-ink/75">{label}</dt>
                    <dd className="text-2xl font-bold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <nav aria-label="פעולות ניהול" className="grid grid-cols-2 gap-2">
                {[
                  ['/admin/calendar', 'צפייה ביומן'], ['/admin/availability', 'ניהול זמינות'],
                  ['/admin/announcements', 'הודעה ללקוחות'], ['/admin/clients', 'לקוחות'],
                ].map(([to, label]) => <Link key={to} to={to} className="rounded-xl border border-line px-3 py-3 text-center text-sm font-semibold hover:bg-surface">{label}</Link>)}
              </nav>
            </div>
            <section>
              <h2 className="text-xl font-bold">לטיפול של טל</h2>
              {data.pendingPaymentCount > 0 && (
                <Link className={rowStyle} to="/admin/payments">
                  <span>חיובים פתוחים ({data.pendingPaymentCount})</span>
                  <span className="text-accent">{data.pendingPaymentTotal === null ? 'לפרטים' : formatPrice(data.pendingPaymentTotal)} ←</span>
                </Link>
              )}
              {data.specialPendingCount > 0 && <Link className={rowStyle} to="/admin/requests">בקשות מיוחדות ({data.specialPendingCount}) ←</Link>}
              {data.planPendingCount > 0 && <Link className={rowStyle} to="/admin/plan-requests">בקשות חבילה ומנוי ({data.planPendingCount}) ←</Link>}
              {!hasTasks && <p className="mt-3 text-sm text-ink/75">אין בקשות או חיובים שממתינים לטיפול.</p>}
              {data.activeAnnouncementCount > 0 && <Link className={rowStyle} to="/admin/announcements">הודעות שמוצגות ללקוחות ({data.activeAnnouncementCount}) ←</Link>}
            </section>
          </div>
        )}
      </main>
    </AppShell>
  )
}
