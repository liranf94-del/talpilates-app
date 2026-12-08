import { IconForward } from '@/components/icons'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Button, EmptyState, Sheet, Skeleton, useToast } from '@/components/ui'
import { useMyPackage, usePlans } from '@/hooks/usePackages'
import type { PackageUsageRow, PunchCardWithPlan } from '@/hooks/usePackages'
import { useMyPlanRequests } from '@/hooks/usePlanRequests'
import type { PlanRequestWithPlan } from '@/hooks/usePlanRequests'
import { useSetting } from '@/hooks/useSetting'
import { normalizeILPhone, waHref } from '@/lib/contact'
import { formatPrice, formatDateShort } from '@/lib/format'
import { freezeText, openFreeze } from '@/lib/packages'
import type { Plan, PlanMetadata, PlanRequestStatus, PunchCardFreeze } from '@/lib/types'
import { cn } from '@/lib/cn'

const USAGE_LABEL: Record<string, string> = {
  completed: 'שיעור שהושלם',
  no_show: 'אי-הגעה',
  late_cancel: 'ביטול מאוחר',
  manual: 'התאמה ידנית',
}

const REQUEST_STATUS: Record<
  PlanRequestStatus,
  { label: string; className: string }
> = {
  pending: { label: 'ממתין לאישור', className: 'bg-accent-soft text-accent' },
  approved: { label: 'אושר 🎉', className: 'bg-accent text-white' },
  declined: { label: 'נדחה', className: 'bg-bg text-muted' },
  cancelled: { label: 'בוטל', className: 'bg-bg text-muted' },
}

function formatYmd(s: string): string {
  return new Intl.DateTimeFormat('he-IL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date(`${s}T12:00:00Z`))
}

function isMembership(plan: Plan): boolean {
  return plan.plan_type === 'monthly' || plan.plan_type === 'contact'
}

export function MyPackage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { activeCards, usages, freezes, loading } = useMyPackage()
  const { plans } = usePlans()
  const { requests, pendingPlanIds, paymentStatusByRequestId, createRequest } =
    useMyPlanRequests()
  const [selected, setSelected] = useState<Plan | null>(null)
  const [sent, setSent] = useState(false)
  const business = useSetting<{ phone?: string }>('business')
  const talPhone = normalizeILPhone(business?.phone)

  const packages = (plans ?? []).filter((p) => p.plan_type === 'package')
  const memberships = (plans ?? []).filter(isMembership)
  // בבקשות מציגים ממתינות + הכרעות אחרונות (לא מציפים היסטוריה ישנה)
  const visibleRequests = (requests ?? []).filter(
    (r) => r.status === 'pending' || r.decided_at,
  ).slice(0, 5)

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <header>
          <h1 className="text-2xl font-extrabold text-ink">חבילות ומנויים</h1>
          <p className="mt-1 text-sm text-muted">
            היתרה שלך, החבילות והמנויים — במקום אחד.
          </p>
        </header>

        {loading ? (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-36" />
          </div>
        ) : activeCards.length > 0 ? (
          <section className="mt-6">
            <h2 className="mb-2 text-sm font-semibold text-ink/70">
              החבילה הפעילה שלי
            </h2>
            <div className="space-y-3">
              {activeCards.map((c) => (
                <ActiveCard key={c.id} card={c} freeze={openFreeze(freezes, c.id)} />
              ))}
            </div>
          </section>
        ) : (
          <div className="mt-8">
            <EmptyState
              icon="🎟️"
              title="עדיין אין חבילה פעילה"
              description="בוחרים חבילה או מנוי מהרשימה כאן למטה ושולחים בקשה — טל תחזור אלייך לאישור ותשלום."
              action={
                <Button onClick={() => navigate('/book')}>הזמנת שיעור</Button>
              }
            />
          </div>
        )}

        {visibleRequests.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-2 text-sm font-semibold text-ink/70">
              הבקשות שלי
            </h2>
            <div className="space-y-2">
              {visibleRequests.map((r) => (
                <RequestRow
                  key={r.id}
                  request={r}
                  paymentStatus={paymentStatusByRequestId.get(r.id) ?? null}
                  talPhone={talPhone}
                />
              ))}
            </div>
          </section>
        )}

        {usages.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-2 text-sm font-semibold text-ink/70">
              היסטוריית שימוש
            </h2>
            <div className="space-y-2">
              {usages.map((u) => (
                <UsageRow key={u.id} usage={u} />
              ))}
            </div>
          </section>
        )}

        {packages.length > 0 && (
          <CatalogSection
            title="חבילות"
            subtitle="חוסכים על כל שיעור, בקצב שלך."
            plans={packages}
            pendingPlanIds={pendingPlanIds}
            onSelect={(p) => {
              setSent(false)
              setSelected(p)
            }}
          />
        )}
        {memberships.length > 0 && (
          <CatalogSection
            title="מנויים"
            subtitle="קביעות חודשית — הדרך הכי טובה להתמיד."
            plans={memberships}
            pendingPlanIds={pendingPlanIds}
            onSelect={(p) => {
              setSent(false)
              setSelected(p)
            }}
          />
        )}

        {(packages.length > 0 || memberships.length > 0) && (
          <p className="mt-5 rounded-2xl bg-surface px-4 py-3 text-center text-xs leading-relaxed text-muted">
            אין תשלום באפליקציה — אחרי שליחת בקשה, טל תחזור אלייך לאישור
            ותשלום (ביט, העברה או מזומן).
          </p>
        )}
      </div>

      {selected && (
        <PlanSheet
          plan={selected}
          pending={pendingPlanIds.has(selected.id)}
          sent={sent}
          onClose={() => setSelected(null)}
          onRequest={async (note) => {
            const { error } = await createRequest(selected.id, note)
            if (error) {
              const dup = /duplicate|23505/i.test(String(error.message ?? error))
              toast.error(
                dup
                  ? 'כבר יש לך בקשה ממתינה למסלול הזה — טל תחזור אלייך בקרוב.'
                  : 'לא ניתן לשלוח את הבקשה כרגע. אפשר לבדוק שהחיבור תקין ולנסות שוב.',
              )
              return false
            }
            setSent(true)
            return true
          }}
        />
      )}
    </AppShell>
  )
}

/** כרטיס היתרה הפעילה — hero בצבע המותג, עם יתרה גדולה ופס התקדמות. */
function ActiveCard({
  card,
  freeze,
}: {
  card: PunchCardWithPlan
  freeze?: PunchCardFreeze
}) {
  const pct =
    card.total > 0 ? Math.round((card.remaining / card.total) * 100) : 0
  return (
    <div className="relative overflow-hidden rounded-[var(--radius-card)] bg-accent p-5 text-white shadow-pop">
      <span
        aria-hidden
        className="pointer-events-none absolute -top-12 -left-10 h-36 w-36 rounded-full bg-white/15 blur-2xl"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-14 -right-6 h-32 w-32 rounded-full bg-black/10 blur-2xl"
      />
      <div className="relative">
        <div className="text-sm font-medium text-white/85">
          {card.plan?.title ?? 'חבילה'}
        </div>
        <div className="mt-2.5 flex items-baseline gap-1.5">
          <span className="text-4xl font-extrabold tabular-nums leading-none">
            {card.remaining}
          </span>
          <span className="text-sm text-white/80">
            מתוך {card.total} שיעורים
          </span>
        </div>
        <div className="mt-3.5 h-2 overflow-hidden rounded-full bg-white/25">
          <div
            className="h-full rounded-full bg-white transition-[width]"
            style={{ width: `${pct}%` }}
          />
        </div>
        {card.expires_at && (
          <div className="mt-2.5 text-xs text-white/80">
            בתוקף עד {formatYmd(card.expires_at)}
          </div>
        )}
        {freeze && <div className="mt-1 text-xs font-semibold">{freezeText(freeze)}</div>}
      </div>
    </div>
  )
}

function RequestRow({
  request,
  paymentStatus,
  talPhone,
}: {
  request: PlanRequestWithPlan
  paymentStatus: string | null
  talPhone: string | null
}) {
  const meta = REQUEST_STATUS[request.status]
  const owes = request.status === 'approved' && paymentStatus === 'pending'
  return (
    <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="min-w-0 font-medium text-ink">
          {request.plan?.title ?? 'מסלול'}
          <span className="font-normal text-muted">
            {' '}
            · {formatDateShort(request.created_at)}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {request.status === 'approved' && paymentStatus === 'paid' && (
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
              שולם ✓
            </span>
          )}
          {owes && (
            <span className="rounded-full bg-bg px-2 py-0.5 text-[11px] font-medium text-muted">
              לתשלום מול טל
            </span>
          )}
          <span
            className={cn(
              'rounded-full px-2.5 py-1 text-xs font-medium',
              meta.className,
            )}
          >
            {meta.label}
          </span>
        </span>
      </div>
      {request.status === 'declined' && request.decline_reason && (
        <div className="mt-1 text-xs text-muted">{request.decline_reason}</div>
      )}
      {/* תשלום פתוח על חבילה שאושרה — CTA וואטסאפ (בלי תשלום אונליין) */}
      {owes && talPhone && (
        <a
          href={waHref(
            talPhone,
            `היי טל, ראיתי שיש לי תשלום פתוח באפליקציה על ${request.plan?.title ?? 'החבילה'}. אשמח להסדיר את זה 🙂`,
          )}
          target="_blank"
          rel="noreferrer"
          className="mt-2 block w-full rounded-full bg-accent px-4 py-2 text-center text-sm font-semibold text-white transition-transform active:scale-[0.98]"
        >
          לתשלום מול טל
        </a>
      )}
    </div>
  )
}

/** שורת שימוש; החזרה ניהולית מוצגת בבירור כ"הוחזר לחבילה" ולא כניכוי. */
function UsageRow({ usage }: { usage: PackageUsageRow }) {
  const restored = Boolean(usage.restored_at)
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm">
      <span className="min-w-0 text-ink">
        {usage.booking?.service?.name ?? 'שיעור'}
        {usage.booking?.date && (
          <span className="text-muted"> · {formatYmd(usage.booking.date)}</span>
        )}
      </span>
      {restored ? (
        <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent">
          הוחזר לחבילה
        </span>
      ) : (
        <span className="shrink-0 text-xs text-muted">
          {USAGE_LABEL[usage.usage_type] ?? usage.usage_type}
        </span>
      )}
    </div>
  )
}

function CatalogSection({
  title,
  subtitle,
  plans,
  pendingPlanIds,
  onSelect,
}: {
  title: string
  subtitle: string
  plans: Plan[]
  pendingPlanIds: Set<string>
  onSelect: (plan: Plan) => void
}) {
  return (
    <section className="mt-8">
      <h2 className="text-sm font-semibold text-ink/70">{title}</h2>
      <p className="mb-2 text-xs text-muted">{subtitle}</p>
      <div className="space-y-2">
        {plans.map((p) => (
          <PlanRow
            key={p.id}
            plan={p}
            pending={pendingPlanIds.has(p.id)}
            onClick={() => onSelect(p)}
          />
        ))}
      </div>
    </section>
  )
}

function planDetails(plan: Plan): string[] {
  const months = plan.validity_days ? Math.round(plan.validity_days / 30) : null
  return [
    plan.lessons_count ? `${plan.lessons_count} שיעורים` : null,
    plan.price_per_lesson
      ? `${formatPrice(plan.price_per_lesson)} לשיעור`
      : null,
    months ? (months === 1 ? 'תוקף חודש' : `תוקף ${months} חודשים`) : null,
  ].filter(Boolean) as string[]
}

function PlanRow({
  plan,
  pending,
  onClick,
}: {
  plan: Plan
  pending: boolean
  onClick: () => void
}) {
  const details = planDetails(plan)
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 text-right transition-transform active:scale-[0.99]"
    >
      <div className="min-w-0">
        <div className="text-sm font-semibold text-ink">{plan.title}</div>
        {details.length > 0 && (
          <div className="mt-0.5 text-xs text-muted">{details.join(' · ')}</div>
        )}
        {pending && (
          <span className="mt-1.5 inline-block rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent">
            ממתין לאישור של טל
          </span>
        )}
      </div>
      <div className="shrink-0 text-left">
        <div className="text-sm font-bold text-accent">
          {plan.price_ils == null ? 'בתיאום עם טל' : formatPrice(plan.price_ils)}
        </div>
        {isMembership(plan) && plan.price_ils != null && (
          <div className="text-[10px] text-muted">לחודש</div>
        )}
        <span aria-hidden className="text-muted">
          <IconForward size={16} />
        </span>
      </div>
    </button>
  )
}

// ---------------------------------------------------------------------------
// גיליון פרטי מסלול + שליחת בקשה
// ---------------------------------------------------------------------------
function PlanSheet({
  plan,
  pending,
  sent,
  onClose,
  onRequest,
}: {
  plan: Plan
  pending: boolean
  sent: boolean
  onClose: () => void
  onRequest: (note: string | null) => Promise<boolean>
}) {
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const meta = (plan.metadata ?? {}) as PlanMetadata
  const membership = isMembership(plan)
  const details = planDetails(plan)

  return (
    <Sheet open onClose={onClose} title={plan.title}>
      <div className="pb-2">
        {sent ? (
          // אישור שליחה — מצב "נשלח" חם וברור
          <div className="py-6 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-accent-soft text-2xl">
              ✓
            </div>
            <div className="mt-3 text-lg font-bold text-ink">הבקשה נשלחה!</div>
            <p className="mx-auto mt-1 max-w-[16rem] text-sm text-muted">
              טל תחזור אלייך לאישור ותשלום.
            </p>
            <Button className="mt-5" fullWidth onClick={onClose}>
              סגירה
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-extrabold text-accent">
                {plan.price_ils == null
                  ? 'בתיאום עם טל'
                  : formatPrice(plan.price_ils)}
              </span>
              {membership && plan.price_ils != null && (
                <span className="text-sm text-muted">לחודש</span>
              )}
            </div>

            {details.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {details.map((d) => (
                  <div
                    key={d}
                    className="flex items-center gap-2 text-sm text-ink"
                  >
                    <span aria-hidden className="text-accent">
                      ✓
                    </span>
                    {d}
                  </div>
                ))}
              </div>
            )}

            {(meta.description || meta.suitable_for) && (
              <div className="mt-3 rounded-2xl bg-surface px-4 py-3 text-sm leading-relaxed text-ink/85">
                {meta.description}
                {meta.description && meta.suitable_for && <br />}
                {meta.suitable_for && (
                  <span className="text-muted">
                    מתאים ל: {meta.suitable_for}
                  </span>
                )}
              </div>
            )}
            {meta.notes && (
              <p className="mt-2 text-xs text-muted">{meta.notes}</p>
            )}

            {pending ? (
              <div className="mt-5 rounded-2xl bg-accent-soft/70 px-4 py-3 text-center text-sm font-medium text-accent">
                כבר שלחת בקשה למסלול הזה — טל תחזור אלייך בקרוב 🙂
              </div>
            ) : (
              <>
                <div className="mt-4">
                  <label className="mb-1 block text-sm font-medium text-ink">
                    הערה לטל <span className="font-normal text-muted">(רשות)</span>
                  </label>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={2}
                    placeholder="שאלה, בקשה מיוחדת, מתי נוח לך שתחזור אלייך…"
                    className="w-full rounded-2xl border border-line bg-bg px-4 py-3 text-[15px] text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
                  />
                </div>
                <Button
                  fullWidth
                  size="lg"
                  className="mt-3"
                  loading={sending}
                  onClick={async () => {
                    setSending(true)
                    const ok = await onRequest(note.trim() || null)
                    setSending(false)
                    if (!ok) return
                  }}
                >
                  {membership ? 'בקשת הצטרפות' : 'בקשת רכישה'}
                </Button>
                <p className="mt-2 text-center text-xs text-muted">
                  ללא תשלום עכשיו — טל תחזור אלייך לאישור ותשלום.
                </p>
              </>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}
