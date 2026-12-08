import { Button } from '@/components/ui'
import type { CalBooking, CalSlot } from '@/hooks/useAdminCalendar'
import { cn } from '@/lib/cn'
import { formatTime, formatTimeRange } from '@/lib/format'
import { LOCATION_LABELS } from '@/lib/types'
import { servicesText } from './servicesText'
import { LOCATION_COLOR, statusMeta } from './statusMeta'

export function BookingItem({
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
    <div className={cn(
        'rounded-2xl border border-r-4 p-3',
        meta.container,
        LOCATION_COLOR[booking.location_mode].border,
      )}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold text-ink">
            <span dir="ltr">{time}</span> · {booking.service?.name ?? ''}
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
          {deducted ? 'נוכה שיעור מהחבילה' : 'שיעור בודד (ללא חבילה)'}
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
// פריט סלוט פתוח — עדין
// ---------------------------------------------------------------------------
export function SlotItem({ slot }: { slot: CalSlot }) {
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
