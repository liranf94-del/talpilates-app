import { useEffect, useState } from 'react'
import { AppShell } from '@/components/AppShell'
import { Page } from '@/components/Page'
import { Button, Card, Skeleton } from '@/components/ui'
import { downloadCsv } from '@/lib/csv'
import { formatPrice, formatTime } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { israelTimeMs, israelToday } from '@/lib/time'

const PLACE: Record<string, string> = {
  tal_kfar_yona: 'כפר יונה',
  tal_oranit: 'אורנית',
  client_home: 'בית הלקוחה',
  consult: 'ייעוץ',
}
const STATUS: Record<string, string> = {
  completed: 'התקיים',
  no_show: 'לא הגיעה',
  cancelled: 'ביטול מאוחר',
  pending: 'ממתין',
  paid: 'שולם',
  waived: 'ויתור',
}
const KIND: Record<string, string> = {
  lesson: 'שיעור',
  no_show: 'אי הגעה',
  late_cancel: 'ביטול מאוחר',
  package: 'כרטיסייה',
  membership: 'מנוי',
  other: 'אחר',
}
const METHOD: Record<string, string> = {
  bit: 'ביט',
  cash: 'מזומן',
  bank_transfer: 'העברה',
  other: 'אחר',
}

interface Lesson {
  date: string
  start_time: string
  status: string
  location_mode: string
  cancellation_type: string | null
  client: { full_name: string } | null
  service: { name: string } | null
}
interface Payment {
  amount_ils: number
  kind: string
  status: string
  method: string | null
  paid_at: string | null
  created_at: string
  client: { full_name: string } | null
}
interface Lead {
  utm_source: string | null
  referrer: string | null
  landing_page: string | null
  referred_by: string | null
}

const dayInIsrael = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(iso))

function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7)
}

function sourceOf(l: Lead): string {
  if (l.referred_by) return 'חברה'
  if (l.utm_source) return l.utm_source
  if (l.referrer) return URL.canParse(l.referrer) ? new URL(l.referrer).hostname.replace(/^www\./, '') : l.referrer
  return l.landing_page ? 'האתר' : 'ישיר'
}

function countBy<T>(rows: T[], key: (row: T) => string): [string, number][] {
  const map = new Map<string, number>()
  for (const r of rows) map.set(key(r), (map.get(key(r)) ?? 0) + 1)
  return [...map].sort((a, b) => b[1] - a[1])
}

async function fetchReport(month: string) {
  const from = `${month}-01`
  const to = `${nextMonth(month)}-01`
  // גבולות החודש לפי שעון ישראל
  const fromAt = new Date(israelTimeMs(from, '00:00')).toISOString()
  const toAt = new Date(israelTimeMs(to, '00:00')).toISOString()
  const within = (column: string) => `and(${column}.gte.${fromAt},${column}.lt.${toAt})`

  const [lessons, payments, leads] = await Promise.all([
    supabase.from('bookings')
      .select('date, start_time, status, location_mode, cancellation_type,' +
        ' client:profiles(full_name), service:services(name)')
      .gte('date', from).lt('date', to)
      .in('status', ['completed', 'no_show', 'cancelled'])
      .order('date').order('start_time'),
    supabase.from('payment_records')
      .select('amount_ils, kind, status, method, paid_at, created_at,' +
        ' client:profiles!payment_records_client_id_fkey(full_name)')
      .or(`${within('created_at')},${within('paid_at')}`)
      .order('created_at'),
    supabase.from('leads')
      .select('utm_source, referrer, landing_page, referred_by')
      .gte('created_at', fromAt).lt('created_at', toAt),
  ])
  const failed = lessons.error ?? payments.error
  if (failed) throw failed

  const inMonth = (iso: string | null) => Boolean(iso) && dayInIsrael(iso!).startsWith(month)
  const rows = (lessons.data ?? []) as unknown as Lesson[]
  const money = (payments.data ?? []) as unknown as Payment[]
  const sum = (list: Payment[]) => list.reduce((s, p) => s + Number(p.amount_ils), 0)
  return {
    // רק ביטולים מאוחרים נספרים
    lessons: rows.filter((l) => l.status !== 'cancelled' || l.cancellation_type === 'late'),
    payments: money,
    paid: sum(money.filter((p) => p.status === 'paid' && inMonth(p.paid_at))),
    pending: sum(money.filter((p) => p.status === 'pending' && inMonth(p.created_at))),
    // לפני מיגרציה 0023 הטבלה לא קיימת
    leads: leads.error ? null : (leads.data as Lead[]),
  }
}

type Report = Awaited<ReturnType<typeof fetchReport>>

export function AdminReport() {
  const [month, setMonth] = useState(() => israelToday().slice(0, 7))
  const [result, setResult] = useState<{ month: string; data: Report | null } | null>(null)

  useEffect(() => {
    let active = true
    fetchReport(month).then(
      (data) => active && setResult({ month, data }),
      () => active && setResult({ month, data: null }),
    )
    return () => {
      active = false
    }
  }, [month])

  const current = result?.month === month ? result : null

  return (
    <AppShell>
      <Page className="flex flex-col gap-3">
        <h1 className="text-[22px] font-extrabold lg:text-[26px]">דוח חודשי</h1>
        <input
          type="month"
          aria-label="חודש"
          value={month}
          max={israelToday().slice(0, 7)}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          className="h-11 rounded-[var(--radius-btn)] border border-line bg-card px-3 text-base"
        />
        {!current ? (
          <>
            <Skeleton className="h-28" />
            <Skeleton className="h-40" />
          </>
        ) : !current.data ? (
          <p className="text-sm text-danger">לא הצלחנו לטעון את הדוח.</p>
        ) : (
          <ReportBody month={month} report={current.data} />
        )}
      </Page>
    </AppShell>
  )
}

function ReportBody({ month, report }: { month: string; report: Report }) {
  const done = report.lessons.filter((l) => l.status === 'completed')
  const count = (status: string) => report.lessons.filter((l) => l.status === status).length
  const name = (r: { client: { full_name: string } | null }) => r.client?.full_name ?? ''

  return (
    <>
      <Card title="שיעורים">
        <Line label="התקיימו" value={done.length} strong />
        <Line label="לא הגיעה" value={count('no_show')} />
        <Line label="ביטולים מאוחרים" value={count('cancelled')} />
      </Card>
      {done.length > 0 && (
        <>
          <Card title="לפי מיקום">
            {countBy(done, (l) => PLACE[l.location_mode] ?? l.location_mode).map(([k, v]) => (
              <Line key={k} label={k} value={v} />
            ))}
          </Card>
          <Card title="לפי שירות">
            {countBy(done, (l) => l.service?.name ?? 'אחר').map(([k, v]) => (
              <Line key={k} label={k} value={v} />
            ))}
          </Card>
        </>
      )}
      <Card title="כספים">
        <Line label="התקבל החודש" value={formatPrice(report.paid)} strong />
        <Line label="חיובים מהחודש שעדיין פתוחים" value={formatPrice(report.pending)} />
      </Card>
      {report.leads && (
        <Card title="מאיפה מגיעות חדשות">
          {report.leads.length === 0 ? (
            <p className="text-sm text-muted">אין הרשמות חדשות בחודש הזה.</p>
          ) : (
            countBy(report.leads, sourceOf).map(([k, v]) => <Line key={k} label={k} value={v} />)
          )}
        </Card>
      )}
      <Button
        fullWidth
        disabled={!report.payments.length}
        onClick={() =>
          downloadCsv(`payments-${month}.csv`, [
            ['תאריך חיוב', 'תאריך תשלום', 'שם', 'סוג', 'סכום', 'סטטוס', 'אמצעי תשלום'],
            ...report.payments.map((p) => [
              dayInIsrael(p.created_at),
              p.paid_at ? dayInIsrael(p.paid_at) : '',
              name(p),
              KIND[p.kind] ?? p.kind,
              Number(p.amount_ils),
              STATUS[p.status] ?? p.status,
              p.method ? METHOD[p.method] : '',
            ]),
          ])
        }
      >
        ייצוא תשלומים (CSV)
      </Button>
      <Button
        variant="secondary"
        fullWidth
        disabled={!report.lessons.length}
        onClick={() =>
          downloadCsv(`lessons-${month}.csv`, [
            ['תאריך', 'שעה', 'שם', 'שירות', 'מיקום', 'סטטוס'],
            ...report.lessons.map((l) => [
              l.date,
              formatTime(l.start_time),
              name(l),
              l.service?.name ?? '',
              PLACE[l.location_mode] ?? l.location_mode,
              STATUS[l.status] ?? l.status,
            ]),
          ])
        }
      >
        ייצוא שיעורים (CSV)
      </Button>
    </>
  )
}

function Line({ label, value, strong }: { label: string; value: string | number; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-line py-2 text-sm first-of-type:border-t-0">
      <span>{label}</span>
      <b className={strong ? 'num text-2xl' : 'num'}>{value}</b>
    </div>
  )
}
