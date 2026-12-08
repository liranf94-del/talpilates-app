import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui'
import type { CalBooking } from '@/hooks/useAdminCalendar'
import { useBookingPayment } from '@/hooks/usePayments'
import { cn } from '@/lib/cn'
import { normalizeILPhone, telHref, waHref } from '@/lib/contact'
import { formatDateLong, formatPrice, formatTimeRange } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { LOCATION_LABELS, PAYMENT_METHOD_LABELS } from '@/lib/types'
import { statusMeta } from './statusMeta'
import { IntakeCard } from '../ClientProfessional'

interface ClientContext {
  health_declared_at: string | null
  health_declaration: { conditions?: string } | null
  internal_notes: string | null
}

export function LessonDetails({
  booking,
  deducted,
  onActions,
  onDecide,
  deciding,
}: {
  booking: CalBooking
  deducted: boolean
  onActions?: () => void
  onDecide?: (decision: 'approved' | 'declined') => void
  deciding?: boolean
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
      <div className="pb-2">
        <span
          className={cn(
            'inline-block rounded-full px-2.5 py-1 text-xs font-medium',
            meta.badge,
          )}
        >
          {meta.label}
        </span>

        <Link
          to={`/admin/clients/${booking.client_id}`}
          className="mr-2 text-xs font-semibold underline"
        >
          לעמוד הלקוחה
        </Link>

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
              {booking.client?.phone}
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
            <span dir="ltr">
              {formatTimeRange(booking.start_time, booking.service?.duration_min ?? 50)}
            </span>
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
                ? 'נוכה ואז הוחזר לחבילה (תיקון ניהולי)'
                : 'נוכה שיעור מהחבילה'
              : deducted
                ? 'נוכה שיעור מהחבילה'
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

        <IntakeCard clientId={booking.client_id} />

        {onActions && (
          <Button fullWidth className="mt-4" onClick={onActions}>
            פעולות על השיעור
          </Button>
        )}

        {onDecide && booking.status === 'pending' && (
          <div className="mt-4 flex gap-2">
            <Button fullWidth loading={deciding} onClick={() => onDecide('approved')}>
              אישור
            </Button>
            <Button variant="secondary" fullWidth disabled={deciding} onClick={() => onDecide('declined')}>
              דחייה
            </Button>
          </div>
        )}
      </div>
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
