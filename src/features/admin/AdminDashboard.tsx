import { IconForward } from '@/components/icons'
import { Fragment, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import {
  Button,
  HeroCard,
  ListRow,
  Sheet,
  Skeleton,
  useToast,
  TodoItem,
  TravelRow,
} from '@/components/ui'
import { cardFor, lessonEnd, lessonStart, useAdminDashboard } from '@/hooks/useAdminDashboard'
import type { DashboardData, DashLesson, GrowthTodo } from '@/hooks/useAdminDashboard'
import { useAuth } from '@/hooks/useAuth'
import { useSetting } from '@/hooks/useSetting'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/cn'
import { normalizeILPhone, waHref } from '@/lib/contact'
import { formatDateLong, formatDateShort, formatPrice, formatTime } from '@/lib/format'
import { addDays, dayMonth, israelToday, weekdayShort } from '@/lib/time'
import { LessonActionsSheet } from './LessonActionsSheet'
import { ShareSheet } from './ShareSheet'
import { useGenerateAvailability } from './useGenerateAvailability'

const PLACE: Record<string, string> = {
  tal_kfar_yona: 'כפר יונה',
  tal_oranit: 'אורנית',
  client_home: 'בית הלקוחה',
  consult: 'ייעוץ',
}
const HORIZON_DAYS = 14

const firstName = (l: DashLesson) => l.client?.full_name.split(' ')[0] ?? 'לקוחה'
const serviceShort = (l: DashLesson) => l.service?.name.replace('פילאטיס ', '') ?? ''
const lessonLabel = (l: DashLesson) =>
  `${firstName(l)} ${l.date === israelToday() ? '' : `${dayMonth(l.date)} `}${formatTime(l.start_time)}`

/** "בעוד 20 דק׳" / "עכשיו" / null כשרחוק */
function countdown(l: DashLesson, now: number): string | null {
  const minutes = Math.round((lessonStart(l) - now) / 60_000)
  if (minutes <= 0) return 'עכשיו'
  if (minutes < 60) return `בעוד ${minutes} דק׳`
  return null
}

interface Todo {
  key: string
  kind: 'charge' | 'mark' | 'request' | 'health' | 'horizon' | 'card' | 'birthday' | 'absent' | 'followup' | 'referral' | 'review' | 'conflict'
  label: string
  /** נוסח קצר לפס "לטיפול" */
  short: string
  value?: string
  onClick: () => void
}

const TOUCH: Todo['kind'][] = ['followup', 'card', 'birthday', 'absent', 'referral', 'review']
const SHOWN = 4

export function AdminDashboard() {
  const navigate = useNavigate()
  const toast = useToast()
  const { profile } = useAuth()
  const { data, failed, reload } = useAdminDashboard()
  const [marking, setMarking] = useState<DashLesson | null>(null)
  const [sheet, setSheet] = useState<null | 'todo' | 'touch' | 'debts' | 'share'>(null)
  const [following, setFollowing] = useState<DashboardData['followUps'][number] | null>(null)
  const [growing, setGrowing] = useState<GrowthTodo | null>(null)
  const { generate, generating } = useGenerateAvailability(() => void reload())

  const todos = data ? buildTodos(data) : []
  const followPhone = normalizeILPhone(following?.client?.phone)

  async function finishFollowUp(id: string) {
    const { error } = await supabase.from('follow_ups')
      .update({ done_at: new Date().toISOString() }).eq('id', id)
    if (error) {
      toast.error('השמירה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success('סומן כטופל')
    setFollowing(null)
    void reload()
  }

  async function finishGrowth(g: GrowthTodo) {
    const at = new Date().toISOString()
    const query =
      g.kind === 'referral'
        ? supabase.from('leads').update({ rewarded_at: at }).eq('client_id', g.client_id)
        : supabase.from('profiles').update({ review_requested_at: at }).eq('id', g.client_id)
    const { error } = await query
    if (error) {
      toast.error('השמירה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success('סומן כטופל')
    setGrowing(null)
    void reload()
  }

  function buildTodos(d: DashboardData): Todo[] {
    const list: Todo[] = []
    for (const f of d.followUps) {
      const name = f.client?.full_name.split(' ')[0] ?? 'לקוחה'
      list.push({
        key: `f-${f.id}`,
        kind: 'followup',
        label: `מעקב · ${name}${f.note ? ` · ${f.note}` : ''}`,
        short: `מעקב אחרי ${name}`,
        onClick: () => {
          setSheet(null)
          setFollowing(f)
        },
      })
    }
    for (const c of d.conflicts) {
      const name = c.client?.full_name.split(' ')[0] ?? 'לקוחה'
      list.push({
        key: `x-${c.id}`,
        kind: 'conflict',
        label: `התנגשות ביומן · ${name} ${dayMonth(c.date)} ${formatTime(c.start_time)}`,
        short: `התנגשות ביומן ב־${dayMonth(c.date)}`,
        onClick: () => navigate('/admin/calendar'),
      })
    }
    for (const l of d.unmarked)
      list.push({
        key: `m-${l.id}`,
        kind: 'mark',
        label: `לסמן התקיים · ${lessonLabel(l)}`,
        short: `לסמן את ${lessonLabel(l)}`,
        onClick: () => {
          setSheet(null)
          setMarking(l)
        },
      })
    if (d.charges.count)
      list.push({
        key: 'charges',
        kind: 'charge',
        label: d.charges.count === 1 ? 'חיוב פתוח אחד' : `${d.charges.count} חיובים פתוחים`,
        short: 'חיובים פתוחים',
        value: formatPrice(d.charges.total),
        onClick: () => navigate('/admin/payments'),
      })
    for (const l of d.requests)
      list.push({
        key: `r-${l.id}`,
        kind: 'request',
        label: `בקשת תיאום ${serviceShort(l)} · ${firstName(l)}`,
        short: `בקשת ${serviceShort(l)}`,
        onClick: () => navigate('/admin/requests'),
      })
    if (d.planRequests)
      list.push({
        key: 'plans',
        kind: 'request',
        label: d.planRequests === 1 ? 'בקשת חבילה אחת' : `${d.planRequests} בקשות חבילה`,
        short: 'בקשות חבילה',
        onClick: () => navigate('/admin/packages?tab=pending'),
      })
    for (const l of d.health) {
      const phone = normalizeILPhone(l.client?.phone)
      const old = Boolean(l.client?.health_declared_at)
      list.push({
        key: `h-${l.client_id}`,
        kind: 'health',
        label: `הצהרת בריאות ${old ? 'ישנה' : 'חסרה'} · ${firstName(l)}`,
        short: `הצהרה ${old ? 'ישנה' : 'חסרה'} · ${firstName(l)}`,
        onClick: () => {
          // טיוטה בוואטסאפ: טל עורכת ושולחת בעצמה
          if (phone)
            window.open(
              waHref(
                phone,
                `היי ${firstName(l)}, לפני השיעור ב${formatDateShort(l.date)} צריך ${old ? 'לעדכן' : 'למלא'} הצהרת בריאות: ${window.location.origin}/profile`,
              ),
              '_blank',
              'noopener',
            )
          else navigate('/admin/clients')
        },
      })
    }
    for (const c of d.ending) {
      const name = c.client?.full_name.split(' ')[0] ?? 'לקוחה'
      const phone = normalizeILPhone(c.client?.phone)
      const last = c.remaining === 1
      const until = c.expires_at ? dayMonth(c.expires_at) : ''
      list.push({
        key: `c-${c.id}`,
        kind: 'card',
        label: `כרטיסייה · ${name} · ${last ? 'נשאר מפגש אחד' : `בתוקף עד ${until}`}`,
        short: `כרטיסייה של ${name}`,
        onClick: () => {
          // טיוטה בוואטסאפ: טל עורכת ושולחת בעצמה
          if (phone)
            window.open(
              waHref(
                phone,
                last
                  ? `היי ${name}, נשאר לך מפגש אחד בכרטיסייה. רוצה לחדש?`
                  : `היי ${name}, הכרטיסייה שלך בתוקף עד ${until} ונשארו בה ${c.remaining} מפגשים. נקבע?`,
              ),
              '_blank',
              'noopener',
            )
          else navigate('/admin/packages')
        },
      })
    }
    for (const g of d.growth) {
      // בלי קישור ביקורת בהגדרות אין מה לשלוח
      if (g.kind === 'review' && !d.reviewUrl) continue
      const name = g.full_name.split(' ')[0]
      const referrer = g.referrer_name?.split(' ')[0]
      list.push({
        key: `g-${g.kind}-${g.client_id}`,
        kind: g.kind,
        label: g.kind === 'referral' ? `הביאי חברה · ${name} הגיעה דרך ${referrer}` : `לבקש ביקורת · ${name}`,
        short: g.kind === 'referral' ? `הטבה ל${referrer}` : `ביקורת מ${name}`,
        onClick: () => {
          setSheet(null)
          setGrowing(g)
        },
      })
    }
    // טיוטה בוואטסאפ: טל עורכת ושולחת בעצמה
    const draft = (phone: string | null, text: string) => {
      const to = normalizeILPhone(phone)
      if (to) window.open(waHref(to, text), '_blank', 'noopener')
      else navigate('/admin/clients')
    }
    for (const p of d.birthdays) {
      const name = p.full_name.split(' ')[0]
      list.push({
        key: `b-${p.id}`,
        kind: 'birthday',
        label: `יום הולדת היום · ${name}`,
        short: `יום הולדת ל${name}`,
        onClick: () => draft(p.phone, `${name}, יום הולדת שמח! 🎂 שתהיה שנה של בריאות ותנועה.`),
      })
    }
    for (const p of d.absent) {
      const name = p.full_name.split(' ')[0]
      list.push({
        key: `a-${p.id}`,
        kind: 'absent',
        label: `לא הגיעה מאז ${dayMonth(p.lastVisit)} · ${name}`,
        short: `${name} לא קבעה`,
        onClick: () =>
          draft(p.phone, `היי ${name}, מזמן לא התראינו. רוצה לקבוע שיעור? ${window.location.origin}/book`),
      })
    }
    if (!d.openUntil || d.openUntil < addDays(israelToday(), HORIZON_DAYS))
      list.push({
        key: 'horizon',
        kind: 'horizon',
        label: d.openUntil ? `פתוח להזמנה רק עד ${dayMonth(d.openUntil)}` : 'אין מועדים פתוחים',
        short: 'לפתוח מועדים',
        onClick: () => void generate(),
      })
    return list
  }

  const rows = (list: Todo[]) =>
    list.map((t) => <TodoItem key={t.key} kind={t.kind} label={t.label} value={t.value} onClick={t.onClick} />)
  // לחיובים יש אזור משלהם ("מי חייבת")
  const actions = todos.filter((t) => !TOUCH.includes(t.kind) && t.kind !== 'charge')
  const touch = todos.filter((t) => TOUCH.includes(t.kind))

  return (
    <AppShell>
      <div className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-4 lg:max-w-none lg:px-6">
        <header>
          <h1 className="text-[22px] font-extrabold">
            היי, {profile?.full_name?.split(' ')[0] ?? 'טל'}
          </h1>
          <p className="text-[13px] text-muted">
            {formatDateLong(israelToday())}
            {data && ` · ${todaySummary(data)}`}
          </p>
        </header>

        {failed && (
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] bg-danger-soft px-4 py-3 text-sm text-danger">
            <span>{data ? 'הנתונים לא התעדכנו.' : 'לא הצלחנו לטעון את הנתונים.'}</span>
            <button type="button" className="font-bold underline" onClick={() => void reload()}>
              ניסיון חוזר
            </button>
          </div>
        )}

        {!data ? (
          !failed && (
            <div className="space-y-3">
              <Skeleton className="h-44" />
              <Skeleton className="h-24" />
              <Skeleton className="h-40" />
            </div>
          )
        ) : (
          <>
            <NextLesson data={data} onMark={setMarking} />
            {/* גיליון אחד שמחולק בקווים, לא ערימת כרטיסים */}
            <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-line">
              <div className="grid grid-cols-2 gap-px lg:grid-cols-4">
                <Figure
                  label="הכנסות החודש"
                  value={formatPrice(data.income.total)}
                  note={
                    data.income.clinics > 0
                      ? `מזה ${formatPrice(data.income.clinics)} מקליניקות`
                      : `בחודש שעבר ${formatPrice(data.income.previous)}`
                  }
                  extra={data.income.clinics > 0 ? `בחודש שעבר ${formatPrice(data.income.previous)}` : undefined}
                  onClick={() => navigate('/admin/report')}
                />
                <Figure
                  label="חובות פתוחים"
                  value={formatPrice(data.charges.total)}
                  warn={data.charges.total > 0}
                  note={data.debtors.length === 1 ? 'מתאמנת אחת' : `${data.debtors.length} מתאמנות`}
                  onClick={() => navigate('/admin/payments')}
                />
                <Figure
                  label="שיעורים החודש"
                  value={data.monthLessons.done}
                  note={`${data.monthLessons.cancelled} ביטולים`}
                  onClick={() => navigate('/admin/report')}
                />
                <Figure
                  label="מתאמנות פעילות"
                  value={data.clients.active}
                  note={`${data.clients.new} חדשות החודש`}
                  onClick={() => navigate('/admin/clients')}
                />
              </div>
              <div className="mt-px grid gap-px lg:grid-cols-2">
                <TodayLessons data={data} onMark={setMarking} />
                <Section title="לטיפול">
                  {actions.length === 0 && <p className="text-sm text-muted">הכול מטופל.</p>}
                  {rows(actions.slice(0, SHOWN))}
                  <More count={actions.length - SHOWN} onClick={() => setSheet('todo')} />
                </Section>
                <Section title="מי חייבת">
                  {data.debtors.length === 0 && <p className="text-sm text-muted">אין חובות פתוחים.</p>}
                  {data.debtors.slice(0, SHOWN).map((d) => (
                    <DebtRow key={d.client_id} name={d.name} total={d.total} onClick={() => navigate('/admin/payments')} />
                  ))}
                  <More count={data.debtors.length - SHOWN} onClick={() => setSheet('debts')} />
                </Section>
                <Section title="לשמור על קשר">
                  {touch.length === 0 && <p className="text-sm text-muted">אין למי לחזור היום.</p>}
                  {rows(touch.slice(0, SHOWN))}
                  <More count={touch.length - SHOWN} onClick={() => setSheet('touch')} />
                </Section>
              </div>
              <div className="mt-px">
                <Week
                  data={data}
                  generating={generating}
                  onGenerate={() => void generate()}
                  onShare={() => setSheet('share')}
                />
              </div>
            </div>
          </>
        )}
      </div>

      <Sheet open={sheet === 'todo'} onClose={() => setSheet(null)} title="לטיפול">
        {actions.length ? rows(actions) : <p className="text-sm text-muted">הכול מטופל.</p>}
      </Sheet>
      <Sheet open={sheet === 'touch'} onClose={() => setSheet(null)} title="לשמור על קשר">
        {rows(touch)}
      </Sheet>
      <Sheet open={sheet === 'debts'} onClose={() => setSheet(null)} title="מי חייבת">
        {data?.debtors.map((d) => (
          <DebtRow key={d.client_id} name={d.name} total={d.total} onClick={() => navigate('/admin/payments')} />
        ))}
      </Sheet>
      {following && (
        <Sheet open title={`מעקב · ${following.client?.full_name ?? 'לקוחה'}`} onClose={() => setFollowing(null)}>
          {following.note && <p className="mb-3 text-sm text-ink">{following.note}</p>}
          {followPhone && (
            <a
              href={waHref(followPhone, `היי ${following.client?.full_name.split(' ')[0]}, מה שלומך?`)}
              target="_blank"
              rel="noreferrer"
              className="mb-3 block rounded-[var(--radius-btn)] border border-line py-2.5 text-center text-sm font-semibold"
            >
              וואטסאפ
            </a>
          )}
          <Button fullWidth onClick={() => void finishFollowUp(following.id)}>
            טופל
          </Button>
        </Sheet>
      )}
      {growing && (
        <Sheet
          open
          title={growing.kind === 'referral' ? 'הביאי חברה' : `ביקורת · ${growing.full_name}`}
          onClose={() => setGrowing(null)}
        >
          <p className="mb-3 text-sm text-ink">
            {growing.kind === 'referral'
              ? `${growing.full_name} הגיעה דרך ${growing.referrer_name} וסיימה שיעור ראשון. ההטבה לשיקולך.`
              : 'חמישה שיעורים ומעלה. אחרי השליחה לסמן "טופל", והתזכורת לא תחזור.'}
          </p>
          {growing.kind === 'review' && normalizeILPhone(growing.phone) && (
            <a
              href={waHref(
                normalizeILPhone(growing.phone)!,
                `היי ${growing.full_name.split(' ')[0]}, כיף להתאמן איתך! אם בא לך, ביקורת קצרה בגוגל תעזור לי מאוד: ${data?.reviewUrl}`,
              )}
              target="_blank"
              rel="noreferrer"
              className="mb-3 block rounded-[var(--radius-btn)] border border-line py-2.5 text-center text-sm font-semibold"
            >
              וואטסאפ
            </a>
          )}
          <Button fullWidth onClick={() => void finishGrowth(growing)}>
            טופל
          </Button>
        </Sheet>
      )}
      {sheet === 'share' && <ShareSheet onClose={() => setSheet(null)} />}
      {marking && (
        <LessonActionsSheet
          booking={marking}
          initialMode="complete"
          onDone={() => void reload()}
          onClose={() => setMarking(null)}
        />
      )}
    </AppShell>
  )
}

function todaySummary(d: DashboardData): string {
  const total = d.today.length
  if (!total) return 'אין שיעורים היום'
  const left = d.today.filter((l) => l.status === 'approved' && lessonEnd(l) > d.now).length
  const all = total === 1 ? 'שיעור אחד היום' : `${total} שיעורים היום`
  return left && left < total ? `${all}, נשארו ${left}` : all
}

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 bg-card p-4">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

function More({ count, onClick }: { count: number; onClick: () => void }) {
  if (count <= 0) return null
  return (
    <button type="button" onClick={onClick} className="min-h-[38px] text-sm font-semibold underline">
      עוד {count}
    </button>
  )
}

function DebtRow({ name, total, onClick }: { name: string; total: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[42px] w-full items-center justify-between gap-3 border-t border-line text-right text-sm"
    >
      <span className="min-w-0 truncate">{name}</span>
      <span className="num shrink-0">{formatPrice(total)}</span>
    </button>
  )
}

/** מספר גדול ותווית, לחיץ */
function Figure({
  value,
  label,
  note,
  extra,
  warn,
  onClick,
}: {
  value: ReactNode
  label: string
  note: string
  extra?: string
  warn?: boolean
  onClick: () => void
}) {
  return (
    <button type="button" onClick={onClick} className="flex min-w-0 flex-col items-start bg-card p-4 text-right">
      <span className="text-xs text-muted">{label}</span>
      <span className={cn('num text-[26px] leading-snug', warn && 'text-warn')}>{value}</span>
      <span className="text-xs text-muted">{note}</span>
      {extra && <span className="text-xs text-muted">{extra}</span>}
    </button>
  )
}

function NextLesson({ data, onMark }: { data: DashboardData; onMark: (l: DashLesson) => void }) {
  const l = data.next
  if (!l)
    return (
      <HeroCard>
        <div className="text-sm font-bold">השיעור הבא</div>
        <p className="mt-3 text-sm text-white/70">אין שיעורים קרובים.</p>
      </HeroCard>
    )
  const card = cardFor(data.cards, l)
  const phone = normalizeILPhone(l.client?.phone)
  const soon = countdown(l, data.now)
  return (
    <HeroCard>
      <div className="flex items-center justify-between gap-2 text-sm font-bold">
        <span>השיעור הבא</span>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-black tabular-nums">
          {soon ?? (l.date === israelToday() ? 'היום' : formatDateShort(l.date))}
        </span>
      </div>
      <div className="mt-2 flex items-baseline gap-2.5">
        <span className="num text-4xl">{formatTime(l.start_time)}</span>
        <span className="min-w-0 truncate text-[17px] font-bold">{l.client?.full_name}</span>
      </div>
      <div className="text-[13px] text-white/70">
        {l.service?.name} · {PLACE[l.location_mode]} ·{' '}
        {card ? `נשארו ${card.remaining} מתוך ${card.total}` : 'שיעור בודד'}
      </div>
      {(data.nextInfo.injuries || data.nextInfo.lastNote) && (
        <div className="mt-2.5 space-y-0.5 border-t border-white/15 pt-2 text-xs leading-relaxed">
          {data.nextInfo.injuries && (
            <p className="line-clamp-2">לשים לב: {data.nextInfo.injuries}</p>
          )}
          {data.nextInfo.lastNote && (
            <p className="line-clamp-2 text-white/70">בפעם הקודמת: {data.nextInfo.lastNote}</p>
          )}
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => onMark(l)}
          className="h-[42px] flex-1 rounded-[var(--radius-btn)] bg-white text-sm font-bold text-black lg:max-w-60"
        >
          ✓ התקיים
        </button>
        {phone && (
          <a
            href={waHref(phone)}
            target="_blank"
            rel="noreferrer"
            className="grid h-[42px] place-items-center rounded-[var(--radius-btn)] border border-white/25 px-4 text-sm"
          >
            וואטסאפ
          </a>
        )}
        {l.location_mode === 'client_home' && l.client_address && (
          <a
            href={`https://waze.com/ul?q=${encodeURIComponent(l.client_address)}&navigate=yes`}
            target="_blank"
            rel="noreferrer"
            className="grid h-[42px] place-items-center rounded-[var(--radius-btn)] border border-white/25 px-4 text-sm"
          >
            ניווט
          </a>
        )}
      </div>
    </HeroCard>
  )
}

function TodayLessons({ data, onMark }: { data: DashboardData; onMark: (l: DashLesson) => void }) {
  const navigate = useNavigate()
  const [place, setPlace] = useState('all')
  const travel = useSetting<number>('travel_buffer_min')
  const places = [...new Set(data.today.map((l) => l.location_mode))]
  // סינון שנשאר על מיקום שאין היום שקול ל"הכל"
  const active = places.some((p) => p === place) ? place : 'all'
  const lessons = data.today.filter((l) => active === 'all' || l.location_mode === active)

  return (
    <Section
      title="היום"
      aside={
        <button type="button" onClick={() => navigate('/admin/calendar')} className="text-xs font-semibold underline">
          ליומן
        </button>
      }
    >
      {places.length > 1 && (
        <select
          aria-label="סינון לפי מיקום"
          value={active}
          onChange={(e) => setPlace(e.target.value)}
          className="mb-2 hidden rounded-full border border-line bg-card px-2.5 py-1 text-xs lg:block"
        >
          <option value="all">כל המיקומים</option>
          {places.map((p) => (
            <option key={p} value={p}>
              {PLACE[p]}
            </option>
          ))}
        </select>
      )}
      {lessons.length === 0 && <p className="text-sm text-muted">אין שיעורים היום.</p>}
      {lessons.map((l, i) => {
        const prev = lessons[i - 1]
        const moved = active === 'all' && prev && prev.location_mode !== l.location_mode
        const card = cardFor(data.cards, l)
        const toMark = l.status === 'approved' && lessonEnd(l) <= data.now
        return (
          <Fragment key={l.id}>
            {moved && (
              <TravelRow
                to={l.location_mode === 'client_home' ? `לבית של ${firstName(l)}` : `ל${PLACE[l.location_mode]}`}
                minutes={typeof travel === 'number' ? travel : undefined}
              />
            )}
            <ListRow
              time={formatTime(l.start_time)}
              title={l.client?.full_name ?? 'לקוחה'}
              subtitle={`${serviceShort(l)} · ${PLACE[l.location_mode]}`}
              statusWarn={toMark}
              status={
                l.status === 'completed' ? 'התקיים' : l.status === 'no_show' ? 'לא הגיעה' : toMark ? <span className="flex items-center gap-0.5">לסמן<IconForward size={14} /></span> : 'בודד'
              }
              progress={
                l.status === 'approved' && !toMark && card
                  ? { value: card.remaining, total: card.total }
                  : undefined
              }
              onClick={toMark ? () => onMark(l) : () => navigate('/admin/calendar')}
            />
          </Fragment>
        )
      })}
      {data.tomorrow.length > 0 && (
        <button
          type="button"
          onClick={() => navigate('/admin/calendar')}
          className="flex min-h-[42px] w-full items-center justify-between border-t border-line text-right text-sm text-muted"
        >
          <span>
            מחר: {data.tomorrow.length === 1 ? 'שיעור אחד, ב־' : `${data.tomorrow.length} שיעורים, ראשון ב־`}
            {formatTime(data.tomorrow[0].start_time)}
          </span>
          <IconForward size={16} />
        </button>
      )}
    </Section>
  )
}

function Week({
  data,
  generating,
  onGenerate,
  onShare,
}: {
  data: DashboardData
  generating: boolean
  onGenerate: () => void
  onShare: () => void
}) {
  const max = Math.max(1, ...data.week.map((d) => d.open + d.taken))
  const free = data.occupancy.total - data.occupancy.taken
  return (
    <Section
      title="7 הימים הקרובים"
      aside={
        <span className="text-xs text-muted">
          {data.occupancy.taken} תפוסים, {free} פנויים
        </span>
      }
    >
      <div
        role="img"
        aria-label={data.week.map((d) => `${weekdayShort(d.date)}: ${d.taken} תפוסים, ${d.open} פנויים`).join('. ')}
        className="mt-2 grid grid-cols-7 gap-1.5"
      >
        {data.week.map((d) => (
          <div key={d.date} className="text-center text-[11px] text-muted">
            <div className="flex h-[84px] flex-col justify-end">
              {d.open > 0 && <i className="border border-black" style={{ height: `${(d.open / max) * 100}%` }} />}
              {d.taken > 0 && <i className="bg-black" style={{ height: `${(d.taken / max) * 100}%` }} />}
            </div>
            <div className="mt-1">{weekdayShort(d.date)}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className={cn('text-xs', data.openUntil ? 'text-muted' : 'text-warn')}>
          {data.openUntil ? `מלא: תפוס. ריק: פנוי. פתוח להזמנה עד ${dayMonth(data.openUntil)}` : 'אין מועדים פתוחים'}
        </p>
        <button type="button" onClick={onGenerate} className="text-xs font-semibold underline">
          {generating ? 'פותחת מועדים…' : 'פתיחת מועדים'}
        </button>
      </div>
      <Button fullWidth size="sm" className="mt-3 lg:w-auto" onClick={onShare}>
        שיתוף שעות פנויות בוואטסאפ
      </Button>
    </Section>
  )
}
