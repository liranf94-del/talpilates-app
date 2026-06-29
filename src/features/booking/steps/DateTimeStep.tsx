import { Calendar, Skeleton, EmptyState } from '@/components/ui'
import { cn } from '@/lib/cn'
import { formatTimeRange } from '@/lib/format'
import type { Availability } from '@/lib/types'
import { StepHeading } from '../SelectCard'

interface DateTimeStepProps {
  availableDates: Set<string>
  slotsForDate: (date: string) => Availability[]
  selectedDate?: string
  selectedSlotId?: string
  durationMin: number
  loading: boolean
  error: string | null
  onPickDate: (date: string) => void
  onPickSlot: (slot: Availability) => void
}

export function DateTimeStep({
  availableDates,
  slotsForDate,
  selectedDate,
  selectedSlotId,
  durationMin,
  loading,
  error,
  onPickDate,
  onPickSlot,
}: DateTimeStepProps) {
  if (loading) {
    return (
      <div className="animate-slide-in">
        <StepHeading title="מתי?" />
        <Skeleton className="h-72" />
      </div>
    )
  }

  if (error) {
    return (
      <EmptyState
        icon="⚠️"
        title="לא הצלחנו לטעון מועדים"
        description="יש לנסות שוב עוד רגע."
      />
    )
  }

  if (availableDates.size === 0) {
    return (
      <EmptyState
        icon="🗓️"
        title="אין כרגע מועדים פנויים"
        description="טל מעדכנת זמינות באופן שוטף — אפשר לנסות שוב מאוחר יותר."
      />
    )
  }

  const times = selectedDate ? slotsForDate(selectedDate) : []

  return (
    <div className="animate-slide-in">
      <StepHeading title="מתי?" subtitle="בחירת יום ושעה מתוך הזמינות." />

      <div className="rounded-[var(--radius-card)] border border-line bg-surface p-3 shadow-soft">
        <Calendar
          value={selectedDate}
          onChange={onPickDate}
          availableDates={availableDates}
        />
      </div>

      {selectedDate && (
        <div className="mt-5 animate-slide-up">
          <h3 className="mb-2 text-sm font-semibold text-ink">שעות פנויות</h3>
          <div className="grid grid-cols-3 gap-2">
            {times.map((slot) => (
              <button
                key={slot.id}
                type="button"
                onClick={() => onPickSlot(slot)}
                className={cn(
                  'rounded-2xl border px-2 py-3 text-sm font-semibold transition-colors',
                  selectedSlotId === slot.id
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-line bg-bg text-ink hover:border-accent/40',
                )}
              >
                {formatTimeRange(slot.start_time, durationMin)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
