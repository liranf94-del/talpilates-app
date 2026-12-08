import { useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Button, EmptyState, Skeleton, useToast } from '@/components/ui'
import { useAdminClient } from '@/hooks/useAdminClient'
import type { ClientData, ClientLesson } from '@/hooks/useAdminClient'
import { useIsDesktop } from '@/hooks/useIsDesktop'
import { cn } from '@/lib/cn'
import { normalizeILPhone, waHref } from '@/lib/contact'
import { formatDateShort, formatPrice, formatTime, formatTimeRange } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { israelToday } from '@/lib/time'
import { BOOKING_STATUS_LABELS, LOCATION_LABELS } from '@/lib/types'
import { ClientPackages } from './ClientPackages'
import { ExercisesPanel, FollowUpsPanel, IntakePanel, SessionNotesPanel } from './ClientProfessional'
import { Panel, Row } from './client/Panel'

type Tab = 'details' | 'lessons' | 'packages' | 'training'
const TAB_LABELS: Record<Tab, string> = {
  details: 'פרטים',
  lessons: 'שיעורים',
  packages: 'חבילות',
  training: 'אימון',
}

const monthYear = (iso: string) =>
  new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric', timeZone: 'Asia/Jerusalem' }).format(new Date(iso))

const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')

/** עמוד לקוחה: פרופיל ומספרים, ולשוניות לשיעורים, חבילות ואימון. במחשב הפרופיל בטור קבוע. */
export function ClientPage() {
  const { id = '' } = useParams()
  const desktop = useIsDesktop()
  const [params, setParams] = useSearchParams()
  const { data, error, loading, reload } = useAdminClient(id)

  const tabs: Tab[] = desktop ? ['lessons', 'packages', 'training'] : ['details', 'lessons', 'packages', 'training']
  const asked = params.get('tab') as Tab | null
  const tab = asked && tabs.includes(asked) ? asked : tabs[0]

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-4 py-4 lg:max-w-6xl lg:px-6 lg:py-6">
        {loading && (
          <div className="space-y-3">
            <Skeleton className="h-28" />
            <Skeleton className="h-20" />
            <Skeleton className="h-64" />
          </div>
        )}
        {error && (
          <EmptyState icon="⚠️" title="לא הצלחנו לטעון את הלקוחה" description="יש לנסות שוב עוד רגע." />
        )}
        {data && (
          <div className="lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-6">
            <div className="space-y-3 lg:sticky lg:top-4">
              <ProfileHeader data={data} />
              <Summary data={data} />
              {desktop && <Details data={data} onSaved={reload} />}
            </div>

            <div className="mt-4 lg:mt-0">
              <div
                role="tablist"
                className="mb-3 flex gap-1 border-b border-line"
              >
                {tabs.map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={t === tab}
                    onClick={() => setParams({ tab: t }, { replace: true })}
                    className={cn(
                      '-mb-px flex-1 border-b-2 px-2 py-3 text-sm font-semibold lg:flex-none lg:px-4',
                      t === tab ? 'border-black text-ink' : 'border-transparent text-muted',
                    )}
                  >
                    {TAB_LABELS[t]}
                  </button>
                ))}
              </div>

              <div role="tabpanel" className="space-y-3">
                {tab === 'details' && <Details data={data} onSaved={reload} />}
                {tab === 'lessons' && <Lessons lessons={data.lessons} />}
                {tab === 'packages' && (
                  <Panel>
                    <ClientPackages clientId={id} onChanged={() => void reload()} />
                  </Panel>
                )}
                {tab === 'training' && (
                  <>
                    <SessionNotesPanel clientId={id} />
                    <FollowUpsPanel clientId={id} />
                    <ExercisesPanel clientId={id} />
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  )
}

function ProfileHeader({ data }: { data: ClientData }) {
  const p = data.profile
  const phone = normalizeILPhone(p.phone)
  const action =
    'flex h-10 flex-1 items-center justify-center rounded-[var(--radius-btn)] border border-line bg-card text-sm font-semibold hover:bg-surface'
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-card p-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-black text-lg font-bold text-white"
        >
          {initials(p.full_name)}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-[22px] font-extrabold leading-tight">{p.full_name}</h1>
          <p className="text-xs text-muted">
            <span dir="ltr" className="num">
              {p.phone}
            </span>
            {' · '}לקוחה מאז {monthYear(p.created_at)}
          </p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <a href={`tel:${p.phone}`} className={action}>
          התקשרות
        </a>
        {phone && (
          <a href={waHref(phone)} target="_blank" rel="noreferrer" className={action}>
            וואטסאפ
          </a>
        )}
        {p.email && (
          <a href={`mailto:${p.email}`} className={action}>
            מייל
          </a>
        )}
      </div>
      {!p.health_declared_at && phone && (
        <a
          href={waHref(
            phone,
            `היי ${p.full_name.split(' ')[0]}, לפני השיעור הבא צריך למלא הצהרת בריאות: ${window.location.origin}/profile`,
          )}
          target="_blank"
          rel="noreferrer"
          className="mt-3 flex items-center justify-between gap-2 rounded-[var(--radius-btn)] bg-orange-100 px-3 py-2.5 text-sm text-warn"
        >
          <span className="font-bold">אין הצהרת בריאות</span>
          <span className="text-xs font-semibold underline">לבקש בוואטסאפ</span>
        </a>
      )}
    </div>
  )
}

function Summary({ data }: { data: ClientData }) {
  const navigate = useNavigate()
  const next = data.upcoming[0]
  const cell = 'flex min-w-0 flex-col items-start bg-card p-3 text-right'
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line">
      <Figure className={cell} label="השיעור הבא" note={next ? formatTime(next.start_time) : 'לא נקבע'}>
        {next ? formatDateShort(next.date) : '—'}
      </Figure>
      <Figure
        className={cell}
        label="נשאר בחבילה"
        note={data.card ? (data.card.expires_at ? `בתוקף עד ${formatDateShort(data.card.expires_at)}` : 'ללא תוקף') : 'אין חבילה פעילה'}
      >
        {data.card ? (
          <span dir="ltr">
            {data.card.remaining}/{data.card.total}
          </span>
        ) : (
          '—'
        )}
      </Figure>
      <Figure className={cell} label="התקיימו" note={`${data.lessons.length} הזמנות בסך הכול`}>
        {data.completed}
      </Figure>
      <button type="button" className={cell} onClick={() => navigate('/admin/payments')}>
        <span className="text-xs text-muted">חוב פתוח</span>
        <span className={cn('num text-[22px] leading-snug', data.debt > 0 && 'text-warn')}>{formatPrice(data.debt)}</span>
        <span className="text-xs text-muted">{data.debt > 0 ? 'לתשלומים' : 'הכול שולם'}</span>
      </button>
    </div>
  )
}

function Figure({ label, note, className, children }: { label: string; note: string; className: string; children: ReactNode }) {
  return (
    <div className={className}>
      <span className="text-xs text-muted">{label}</span>
      <span className="num truncate text-[22px] leading-snug">{children}</span>
      <span className="truncate text-xs text-muted">{note}</span>
    </div>
  )
}

function Details({ data, onSaved }: { data: ClientData; onSaved: () => Promise<void> }) {
  const p = data.profile
  const h = p.health_declaration
  return (
    <>
      <Notes clientId={p.id} value={p.internal_notes} onSaved={onSaved} />
      <Panel title="הצהרת בריאות">
        {p.health_declared_at ? (
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-xs text-muted">מולאה</dt>
              <dd className="num">{formatDateShort(p.health_declared_at)}</dd>
            </div>
            {h?.conditions && (
              <div>
                <dt className="text-xs text-muted">מצבים רפואיים</dt>
                <dd className="whitespace-pre-line">{h.conditions}</dd>
              </div>
            )}
            {h?.injuries && (
              <div>
                <dt className="text-xs text-muted">פציעות</dt>
                <dd className="whitespace-pre-line">{h.injuries}</dd>
              </div>
            )}
            {h?.pregnant && <dd className="font-semibold">בהיריון</dd>}
            {!h?.conditions && !h?.injuries && !h?.pregnant && <dd className="text-muted">לא דווח על מגבלות.</dd>}
          </dl>
        ) : (
          <p className="text-sm text-warn">טרם מולאה.</p>
        )}
      </Panel>
      <IntakePanel clientId={p.id} />
      <Panel title="פרטי קשר">
        <dl className="text-sm">
          <Row>
            <dt className="text-muted">טלפון</dt>
            <dd dir="ltr" className="num">
              {p.phone}
            </dd>
          </Row>
          {p.email && (
            <Row>
              <dt className="text-muted">מייל</dt>
              <dd dir="ltr" className="min-w-0 truncate">
                {p.email}
              </dd>
            </Row>
          )}
          {p.birth_date && (
            <Row>
              <dt className="text-muted">תאריך לידה</dt>
              <dd className="num">{formatDateShort(p.birth_date)}</dd>
            </Row>
          )}
        </dl>
      </Panel>
    </>
  )
}

/** הערות פנימיות: תצוגה, ועריכה רק בלחיצה */
function Notes({ clientId, value, onSaved }: { clientId: string; value: string | null; onSaved: () => Promise<void> }) {
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(value ?? '')
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    // internal_notes: admin בלבד (RLS is_admin + trigger 0004)
    const { error } = await supabase
      .from('profiles')
      .update({ internal_notes: text.trim() || null })
      .eq('id', clientId)
    setSaving(false)
    if (error) {
      toast.error('השמירה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success('ההערות נשמרו')
    setEditing(false)
    await onSaved()
  }

  return (
    <Panel
      title="הערות שלי"
      action={
        !editing && (
          <button
            type="button"
            onClick={() => {
              setText(value ?? '')
              setEditing(true)
            }}
            className="text-sm font-semibold underline"
          >
            {value ? 'עריכה' : 'הוספה'}
          </button>
        )
      }
    >
      {editing ? (
        <>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            autoFocus
            placeholder="מה חשוב לזכור עליה"
            className="w-full rounded-[var(--radius-btn)] border border-line bg-page px-3 py-2.5 text-[15px] focus:border-black focus:outline-none"
          />
          <div className="mt-2 flex gap-2">
            <Button size="sm" loading={saving} onClick={() => void save()}>
              שמירה
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              ביטול
            </Button>
          </div>
        </>
      ) : value ? (
        <p className="whitespace-pre-line text-sm">{value}</p>
      ) : (
        <p className="text-sm text-muted">רק את רואה את ההערות האלה.</p>
      )}
    </Panel>
  )
}

function lessonLabel(b: ClientLesson): { text: string; warn?: boolean } {
  if (b.status === 'completed') return { text: 'התקיים' }
  if (b.status === 'no_show') return { text: 'לא הגיעה', warn: true }
  if (b.status === 'cancelled') {
    if (b.cancellation_type === 'rescheduled') return { text: 'הוזז' }
    if (b.cancellation_type === 'late') return { text: 'ביטול מאוחר', warn: true }
    if (b.cancellation_type === 'admin') return { text: 'בוטל על ידי טל' }
    return { text: 'בוטל' }
  }
  if (b.status === 'pending') return { text: 'ממתין', warn: true }
  return { text: BOOKING_STATUS_LABELS[b.status] }
}

const FILTERS = {
  all: { label: 'הכול', test: () => true },
  done: { label: 'התקיימו', test: (b: ClientLesson) => b.status === 'completed' },
  missed: {
    label: 'ביטולים והחמצות',
    test: (b: ClientLesson) => b.status === 'cancelled' || b.status === 'no_show' || b.status === 'declined',
  },
} as const

function Lessons({ lessons }: { lessons: ClientLesson[] }) {
  const today = israelToday()
  const [filter, setFilter] = useState<keyof typeof FILTERS>('all')
  const upcoming = lessons
    .filter((b) => (b.status === 'approved' || b.status === 'pending') && b.date >= today)
    .reverse()
  const past = lessons.filter((b) => !upcoming.includes(b)).filter(FILTERS[filter].test)

  const row = (b: ClientLesson) => {
    const label = lessonLabel(b)
    return (
      <Row key={b.id}>
        <span className="min-w-0">
          <span className="num block font-semibold">
            {formatDateShort(b.date)} · {formatTimeRange(b.start_time, b.service?.duration_min ?? 50)}
          </span>
          <span className="block truncate text-xs text-muted">
            {b.service?.name} · {LOCATION_LABELS[b.location_mode]}
          </span>
        </span>
        <span className={cn('shrink-0 text-xs', label.warn ? 'font-bold text-warn' : 'text-muted')}>{label.text}</span>
      </Row>
    )
  }

  return (
    <>
      <Panel title="קרובים">
        {upcoming.length ? upcoming.map(row) : <p className="text-sm text-muted">אין שיעורים קרובים.</p>}
      </Panel>
      <Panel
        title="היסטוריה"
        action={
          <div className="flex gap-1">
            {(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={filter === k}
                onClick={() => setFilter(k)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-xs font-semibold',
                  filter === k ? 'border-black bg-black text-white' : 'border-line text-muted',
                )}
              >
                {FILTERS[k].label}
              </button>
            ))}
          </div>
        }
      >
        {past.length ? past.map(row) : <p className="text-sm text-muted">אין שיעורים להצגה.</p>}
      </Panel>
    </>
  )
}
