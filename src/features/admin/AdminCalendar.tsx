import { israelToday } from '@/lib/time'
import { useEffect, useMemo, useState } from 'react'
import { AppShell } from '@/components/AppShell'
import { Button, Card, Sheet, Skeleton, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { useAdminCalendar } from '@/hooks/useAdminCalendar'
import type { CalBlock, CalBooking, CalSlot } from '@/hooks/useAdminCalendar'
import { useBookingPayment } from '@/hooks/usePayments'
import { LessonActionsSheet } from './LessonActionsSheet'
import { PAYMENT_METHOD_LABELS } from '@/lib/types'
import { formatPrice } from '@/lib/format'
import { normalizeILPhone, telHref, waHref } from '@/lib/contact'
import { formatDateLong, formatTime, formatTimeRange, WEEKDAYS } from '@/lib/format'
import { LOCATION_LABELS, SERVICE_LABELS } from '@/lib/types'
import type { ServiceSlug } from '@/lib/types'
import { cn } from '@/lib/cn'

const pad = (n: number) => String(n).padStart(2, '0')
function ymd(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}
function addDays(s: string, n: number): string {
  const d = new Date(`${s}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return ymd(d)
}
function weekStartOf(s: string): string {
  const d = new Date(`${s}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - d.getUTCDay()) // ראשון = תחילת השבוע
  return ymd(d)
}
function weekdayOf(s: string): number {
  return new Date(`${s}T12:00:00Z`).getUTCDay()
}
/** "1.7" מתוך "2026-07-01" */
function dm(s: string): string {
  const [, m, d] = s.split('-')
  return `${+d}.${+m}`
}
function servicesText(slugs: ServiceSlug[] | null): string {
  if (!slugs || slugs.length === 0) return 'כל השירותים'
  return slugs.map((s) => SERVICE_LABELS[s]).join(' · ')
}

export function AdminCalendar() {
  const toast = useToast()
  const [weekStart, setWeekStart] = useState(() =>
    weekStartOf(israelToday()),
  )
  const { data, loading, reload } = useAdminCalendar(weekStart)
  const [decidingId, setDecidingId] = useState<string | null>(null)
  const [actionTarget, setActionTarget] = useState<CalBooking | null>(null)
  const [detailTarget, setDetailTarget] = useState<CalBooking | null>(null)

  const isCurrentWeek = weekStart === weekStartOf(israelToday())
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  )

  async function decide(id: string, decision: 'approved' | 'declined') {
    if (decidingId) return
    setDecidingId(id)
    const { data: res, error } = await supabase.functions.invoke(
      'decide-booking',
      { body: { booking_id: id, decision } },
    )
    setDecidingId(null)
    if (error || !res?.booking) {
      toast.error('הפעולה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success(decision === 'approved' ? 'השיעור אושר ✓' : 'הבקשה נדחתה')
    reload()
  }

  function isBlocked(date: string): CalBlock | undefined {
    return data?.blocks.find(
      (b) => date >= b.start_date && date <= b.end_date,
    )
  }

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <header>
          <p className="text-sm text-muted">לוח ניהול</p>
          <h1 className="text-2xl font-extrabold text-ink">יומן</h1>
          <p className="mt-1 text-sm text-muted">
            {dm(weekStart)} – {dm(addDays(weekStart, 6))}
          </p>
        </header>

        {/* ניווט שבועי */}
        <div className="mt-4 flex items-center gap-2">
          <button
            onClick={() => setWeekStart((w) => addDays(w, -7))}
            className="flex-1 rounded-2xl border border-line bg-surface py-2.5 text-sm font-semibold text-ink"
          >
            שבוע קודם
          </button>
          <button
            onClick={() => setWeekStart(weekStartOf(israelToday()))}
            disabled={isCurrentWeek}
            className={cn(
              'flex-1 rounded-2xl py-2.5 text-sm font-semibold transition-colors',
              isCurrentWeek
                ? 'bg-surface text-muted'
                : 'bg-accent text-white',
            )}
          >
            השבוע
          </button>
          <button
            onClick={() => setWeekStart((w) => addDays(w, 7))}
            className="flex-1 rounded-2xl border border-line bg-surface py-2.5 text-sm font-semibold text-ink"
          >
            שבוע הבא
          </button>
        </div>

        <div className="mt-6 space-y-3">
          {loading
            ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)
            : days.map((date) => {
                const block = isBlocked(date)
                const dayBookings =
                  data?.bookings.filter((b) => b.date === date) ?? []
                const daySlots =
                  data?.slots.filter((s) => s.date === date) ?? []
                const items = [
                  ...dayBookings.map((b) => ({
                    key: `b-${b.id}`,
                    sort: b.start_time,
                    node: (
                      <BookingItem
                        key={`b-${b.id}`}
                        booking={b}
                        deciding={decidingId === b.id}
                        deducted={data?.deductedBookingIds.has(b.id) ?? false}
                        onDecide={(d) => decide(b.id, d)}
                        onActions={() => setActionTarget(b)}
                        onDetails={() => setDetailTarget(b)}
                      />
                    ),
                  })),
                  ...daySlots.map((s) => ({
                    key: `s-${s.id}`,
                    sort: s.start_time,
                    node: <SlotItem key={`s-${s.id}`} slot={s} />,
                  })),
                ].sort((a, b) => a.sort.localeCompare(b.sort))

                return (
                  <Card key={date} className="border border-line">
                    <div className="flex items-baseline justify-between">
                      <h3 className="font-bold text-ink">
                        {`יום ${WEEKDAYS[weekdayOf(date)]}`}
                      </h3>
                      <span className="text-xs text-muted">{dm(date)}</span>
                    </div>

                    {block && (
                      <div className="mt-2 rounded-xl bg-bg px-3 py-2 text-sm text-muted">
                        🌴 לא זמינה{block.reason ? ` · ${block.reason}` : ''}
                      </div>
                    )}

                    {items.length > 0 ? (
                      <div className="mt-3 space-y-2">
                        {items.map((it) => it.node)}
                      </div>
                    ) : (
                      !block && (
                        <p className="mt-2 text-sm text-muted">אין מועדים.</p>
                      )
                    )}
                  </Card>
                )
              })}
        </div>
      </div>

      {actionTarget && (
        <LessonActionsSheet
          booking={actionTarget}
          onDone={reload}
          onClose={() => setActionTarget(null)}
        />
      )}

      {detailTarget && (
        <AdminLessonDetailSheet
          booking={detailTarget}
          deducted={data?.deductedBookingIds.has(detailTarget.id) ?? false}
          onClose={() => setDetailTarget(null)}
          onActions={
            detailTarget.status === 'approved'
              ? () => {
                  setActionTarget(detailTarget)
                  setDetailTarget(null)
                }
              : undefined
          }
        />
      )}
    </AppShell>
  )
}

// ---------------------------------------------------------------------------
// פריט הזמנה — מאושר (ראשי) / ממתין (מודגש עם פעולות)
// ---------------------------------------------------------------------------
function statusMeta(b: CalBooking): {
  label: string
  badge: string
  container: string
} {
  if (b.status === 'cancelled') {
    return b.cancellation_type === 'late'
      ? {
          label: 'ביטול מאוחר — חיוב מלא',
          badge: 'bg-danger/10 text-danger',
          container: 'border-danger/30 bg-danger/5',
        }
      : {
          label: 'בוטל על ידי טל',
          badge: 'bg-bg text-muted',
          container: 'border-line bg-bg opacity-80',
        }
  }
  if (b.status === 'completed')
    return {
      label: 'הושלם',
      badge: 'bg-accent-soft text-accent',
      container: 'border-line bg-surface opacity-80',
    }
  if (b.status === 'no_show')
    return {
      label: 'אי-הגעה',
      badge: 'bg-danger/10 text-danger',
      container: 'border-line bg-bg opacity-80',
    }
  if (b.status === 'pending')
    return {
      label: 'ממתין לאישור',
      badge: 'bg-white/70 text-accent',
      container: 'border-accent bg-accent-soft',
    }
  return {
    label: 'מאושר',
    badge: 'bg-accent-soft text-accent',
    container: 'border-line border-r-4 border-r-accent bg-surface',
  }
}

function BookingItem({
  booking,
  deciding,
  deducted,
  onDecide,
  onActions,
  onDetails,
}: {
  booking: CalBooking
  deciding: boolean
  deducted: boolean
  onDecide: (decision: 'approved' | 'declined') => void
  onActions: () => void
  onDetails: () => void
}) {
  const pending = booking.status === 'pending'
  const approved = booking.status === 'approved'
  const terminal =
    booking.status === 'completed' ||
    booking.status === 'no_show' ||
    (booking.status === 'cancelled' && booking.cancellation_type === 'late')
  const time = formatTimeRange(
    booking.start_time,
    booking.service?.duration_min ?? 50,
  )
  const locationText =
    booking.location_mode === 'client_home' && booking.client_address
      ? `${LOCATION_LABELS[booking.location_mode]} · ${booking.client_address}`
      : LOCATION_LABELS[booking.location_mode]
  const meta = statusMeta(booking)

  return (
    <div className={cn('rounded-2xl border p-3', meta.container)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold text-ink">
            {time} · {booking.service?.name ?? ''}
          </div>
          <div className="mt-0.5 text-sm text-ink">
            {booking.client?.full_name ?? 'לקוחה'}
          </div>
          {booking.client?.phone && (
            <a
              href={`tel:${booking.client.phone}`}
              className="text-sm text-accent"
              dir="ltr"
            >
              {booking.client.phone}
            </a>
          )}
          <div className="mt-0.5 text-xs text-muted">{locationText}</div>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full px-2.5 py-1 text-xs font-medium',
            meta.badge,
          )}
        >
          {meta.label}
        </span>
      </div>

      {terminal && (
        <div className="mt-2 text-xs text-muted">
          {deducted ? '🎟️ נוכה שיעור מהחבילה' : 'שיעור בודד (ללא חבילה)'}
        </div>
      )}

      {pending && (
        <div className="mt-3 flex gap-2">
          <Button
            size="sm"
            fullWidth
            loading={deciding}
            onClick={() => onDecide('approved')}
          >
            אישור
          </Button>
          <Button
            size="sm"
            variant="secondary"
            fullWidth
            disabled={deciding}
            onClick={() => onDecide('declined')}
          >
            דחייה
          </Button>
        </div>
      )}

      {approved ? (
        <div className="mt-3 flex gap-2">
          <button
            onClick={onActions}
            className="flex-1 rounded-xl border border-line bg-bg py-2 text-sm font-semibold text-ink transition-colors hover:bg-surface"
          >
            פעולות
          </button>
          <button
            onClick={onDetails}
            className="flex-1 rounded-xl border border-line bg-bg py-2 text-sm font-semibold text-ink transition-colors hover:bg-surface"
          >
            פרטים
          </button>
        </div>
      ) : (
        <button
          onClick={onDetails}
          className="mt-2 text-xs font-medium text-accent"
        >
          פרטי שיעור ולקוחה ‹
        </button>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// גיליון פרטי שיעור (אדמין) — לקוחה, קשר, בריאות, חבילה והערות במקום אחד
// ---------------------------------------------------------------------------
interface ClientContext {
  health_declared_at: string | null
  health_declaration: { conditions?: string } | null
  internal_notes: string | null
}

function AdminLessonDetailSheet({
  booking,
  deducted,
  onClose,
  onActions,
}: {
  booking: CalBooking
  deducted: boolean
  onClose: () => void
  onActions?: () => void
}) {
  const [ctx, setCtx] = useState<ClientContext | null>(null)
  const [usage, setUsage] = useState<{
    usage_type: string
    restored_at: string | null
  } | null>(null)
  const phone = normalizeILPhone(booking.client?.phone)
  const meta = statusMeta(booking)

  // הקשר לקוחה (בריאות/הערות) + ניצול חבילה — נטען רק בפתיחה
  useEffect(() => {
    let active = true
    supabase
      .from('profiles')
      .select('health_declared_at, health_declaration, internal_notes')
      .eq('id', booking.client_id)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setCtx((data as ClientContext) ?? null)
      })
    supabase
      .from('punch_card_usages')
      .select('usage_type, restored_at')
      .eq('booking_id', booking.id)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setUsage(data)
      })
    return () => {
      active = false
    }
  }, [booking.id, booking.client_id])

  const locationText =
    booking.location_mode === 'client_home' && booking.client_address
      ? `${LOCATION_LABELS[booking.location_mode]} · ${booking.client_address}`
      : LOCATION_LABELS[booking.location_mode]

  return (
    <Sheet open onClose={onClose} title={booking.client?.full_name ?? 'לקוחה'}>
      <div className="pb-2">
        <span
          className={cn(
            'inline-block rounded-full px-2.5 py-1 text-xs font-medium',
            meta.badge,
          )}
        >
          {meta.label}
        </span>

        {/* קשר מהיר */}
        {phone && (
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={waHref(phone)}
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent"
            >
              וואטסאפ
            </a>
            <a
              href={telHref(phone)}
              dir="ltr"
              className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent"
            >
              📞 {booking.client?.phone}
            </a>
          </div>
        )}

        {/* השיעור */}
        <div className="mt-4 rounded-2xl bg-surface p-3.5 text-sm">
          <div className="font-semibold text-ink">
            {booking.service?.name ?? 'שיעור'}
          </div>
          <div className="mt-1 text-ink">
            {formatDateLong(booking.date)} ·{' '}
            {formatTimeRange(
              booking.start_time,
              booking.service?.duration_min ?? 50,
            )}
          </div>
          <div className="mt-0.5 text-muted">{locationText}</div>
          {booking.notes && (
            <div className="mt-2 rounded-xl bg-bg px-3 py-2 text-xs text-ink/80">
              הערת הלקוחה: {booking.notes}
            </div>
          )}
        </div>

        {/* חבילה — ניכוי/החזרה */}
        <div className="mt-3 rounded-2xl bg-surface p-3.5 text-sm">
          <div className="font-semibold text-ink">חבילה</div>
          <div className="mt-1 text-muted">
            {usage
              ? usage.restored_at
                ? '🎟️ נוכה ואז הוחזר לחבילה (תיקון ניהולי)'
                : '🎟️ נוכה שיעור מהחבילה'
              : deducted
                ? '🎟️ נוכה שיעור מהחבילה'
                : 'ללא ניכוי מחבילה'}
          </div>
        </div>

        {/* תשלום — מוצג רק אם קיימת שורה בפנקס (תצוגה בלבד; ניהול במסך תשלומים) */}
        <PaymentContext bookingId={booking.id} />

        {/* בריאות + הערות פנימיות */}
        <div className="mt-3 rounded-2xl bg-surface p-3.5 text-sm">
          <div className="font-semibold text-ink">הצהרת בריאות</div>
          {ctx === null ? (
            <div className="mt-1 text-muted">טוען…</div>
          ) : ctx.health_declared_at ? (
            <>
              <div className="mt-1 text-muted">הושלמה ✓</div>
              {ctx.health_declaration?.conditions && (
                <div className="mt-1 text-ink/85">
                  {ctx.health_declaration.conditions}
                </div>
              )}
            </>
          ) : (
            <div className="mt-1 font-medium text-danger">טרם מולאה</div>
          )}
          {ctx?.internal_notes && (
            <div className="mt-2 border-t border-line pt-2">
              <div className="text-xs font-semibold text-muted">
                הערות פנימיות (נראה לך בלבד)
              </div>
              <div className="mt-0.5 text-ink/85">{ctx.internal_notes}</div>
            </div>
          )}
        </div>

        {onActions && (
          <Button fullWidth className="mt-4" onClick={onActions}>
            פעולות על השיעור
          </Button>
        )}
      </div>
    </Sheet>
  )
}

/** סטטוס תשלום של השיעור בפנקס — תצוגה בלבד. */
function PaymentContext({ bookingId }: { bookingId: string }) {
  const payment = useBookingPayment(bookingId)
  if (!payment) return null
  return (
    <div className="mt-3 rounded-2xl bg-surface p-3.5 text-sm">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-semibold text-ink">תשלום</div>
          <div className="mt-1 text-muted">
            {formatPrice(Number(payment.amount_ils))}
            {payment.status === 'paid' && payment.method
              ? ` · ${PAYMENT_METHOD_LABELS[payment.method]}`
              : ''}
          </div>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full px-2.5 py-1 text-xs font-medium',
            payment.status === 'paid'
              ? 'bg-accent-soft text-accent'
              : payment.status === 'waived'
                ? 'bg-bg text-muted'
                : 'bg-danger/10 text-danger',
          )}
        >
          {payment.status === 'paid'
            ? 'שולם ✓'
            : payment.status === 'waived'
              ? 'ויתור'
              : 'ממתין לתשלום'}
        </span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// פריט סלוט פתוח — עדין
// ---------------------------------------------------------------------------
function SlotItem({ slot }: { slot: CalSlot }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl border border-dashed border-line px-3 py-2.5">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-ink" dir="ltr">
          {formatTime(slot.start_time)}–{formatTime(slot.end_time)}
        </div>
        <div className="truncate text-xs text-muted">
          {servicesText(slot.allowed_services)}
        </div>
      </div>
      <span className="shrink-0 rounded-full bg-bg px-2.5 py-1 text-xs font-medium text-muted">
        פתוח
      </span>
    </div>
  )
}
