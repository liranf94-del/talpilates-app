import { Button } from '@/components/ui'
import { formatDateLong, formatPrice, formatTimeRange } from '@/lib/format'
import { LESSON_MINUTES, LOCATION_LABELS } from '@/lib/types'
import type { BookingDraft } from '../types'
import { StepHeading } from '../SelectCard'

interface SummaryStepProps {
  draft: BookingDraft
  amount: number
  requiresApproval: boolean
  submitting: boolean
  onNotesChange: (notes: string) => void
  onSubmit: () => void
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-sm font-semibold text-ink">{value}</span>
    </div>
  )
}

export function SummaryStep({
  draft,
  amount,
  requiresApproval,
  submitting,
  onNotesChange,
  onSubmit,
}: SummaryStepProps) {
  const { service, location, address, date, startTime, notes } = draft

  return (
    <div className="animate-slide-in">
      <StepHeading
        title="סיכום"
        subtitle={
          requiresApproval ? 'שיעור שיקומי — בתיאום עם טל.' : 'עוד מבט אחרון.'
        }
      />

      <div className="divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface px-4 py-1 shadow-soft">
        {service && <Row label="שיעור" value={service.name} />}
        {location && (
          <Row
            label="מיקום"
            value={
              location === 'client_home' && address
                ? `${LOCATION_LABELS[location]} · ${address}`
                : LOCATION_LABELS[location]
            }
          />
        )}
        {date && <Row label="תאריך" value={formatDateLong(date)} />}
        {startTime && (
          <Row
            label="שעה"
            value={`${formatTimeRange(startTime, LESSON_MINUTES)} · 50 דקות`}
          />
        )}
        <Row label="מחיר" value={formatPrice(amount)} />
      </div>

      <div className="mt-5">
        <label className="block text-sm font-medium text-ink">
          הערה לטל <span className="font-normal text-muted">(לא חובה)</span>
        </label>
        <textarea
          value={notes ?? ''}
          onChange={(e) => onNotesChange(e.target.value)}
          rows={2}
          placeholder="משהו שחשוב שטל תדע?"
          className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 text-[15px] text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
        />
      </div>

      <Button
        fullWidth
        size="lg"
        className="mt-5"
        loading={submitting}
        onClick={onSubmit}
      >
        {requiresApproval ? 'שליחת בקשה' : 'הזמנת השיעור'}
      </Button>

      <p className="mt-3 text-center text-xs text-muted">
        {requiresApproval
          ? 'טל תיצור איתך קשר טלפוני לתיאום השיעור.'
          : 'השיעור ייקבע מיד ויופיע ב"השיעורים שלי". אין צורך לשלם עכשיו.'}
      </p>
    </div>
  )
}
