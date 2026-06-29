import { Button, Card } from '@/components/ui'
import {
  formatDateLong,
  formatPrice,
  formatRelative,
  formatTimeRange,
} from '@/lib/format'
import { LOCATION_LABELS } from '@/lib/types'
import type { AdminBooking } from '@/hooks/useAdminBookings'

interface BookingRequestCardProps {
  booking: AdminBooking
  deciding: boolean
  onDecide: (decision: 'approved' | 'declined') => void
  onExpire: () => void
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <span className="shrink-0 text-sm text-muted">{label}</span>
      <span className="text-left text-sm font-medium text-ink">{value}</span>
    </div>
  )
}

export function BookingRequestCard({
  booking,
  deciding,
  onDecide,
  onExpire,
}: BookingRequestCardProps) {
  const { client, service, location_mode, client_address, notes } = booking
  const locationText =
    location_mode === 'client_home' && client_address
      ? `${LOCATION_LABELS[location_mode]} · ${client_address}`
      : LOCATION_LABELS[location_mode]

  return (
    <Card className="border border-line animate-fade-in">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-bold text-ink">
            {client?.full_name ?? 'לקוחה'}
          </div>
          {client?.phone && (
            <div className="mt-0.5 flex items-center gap-2 text-sm">
              <a href={`tel:${client.phone}`} className="text-accent" dir="ltr">
                {client.phone}
              </a>
              <a
                href={`https://wa.me/972${client.phone.replace(/^0/, '').replace(/\D/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="text-muted underline"
              >
                וואטסאפ
              </a>
            </div>
          )}
        </div>
        <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent">
          {formatRelative(booking.created_at)}
        </span>
      </div>

      <div className="mt-3 divide-y divide-line border-y border-line">
        {service && <Row label="שיעור" value={service.name} />}
        <Row label="תאריך" value={formatDateLong(booking.date)} />
        <Row
          label="שעה"
          value={formatTimeRange(
            booking.start_time,
            service?.duration_min ?? 50,
          )}
        />
        <Row label="מיקום" value={locationText} />
        {notes && <Row label="הערה" value={notes} />}
        <Row label="מחיר" value={formatPrice(booking.amount)} />
      </div>

      <div className="mt-4 flex gap-3">
        <Button
          fullWidth
          loading={deciding}
          onClick={() => onDecide('approved')}
        >
          אישור
        </Button>
        <Button
          variant="secondary"
          fullWidth
          disabled={deciding}
          onClick={() => onDecide('declined')}
        >
          דחייה
        </Button>
      </div>

      {/* שחרור שקט — סימון כפג תוקף בלי הודעת דחייה ללקוחה */}
      <button
        disabled={deciding}
        onClick={onExpire}
        className="mt-2 block w-full text-center text-xs font-medium text-muted hover:text-ink disabled:opacity-50"
      >
        שחרור המועד (סימון כפג תוקף)
      </button>
    </Card>
  )
}
