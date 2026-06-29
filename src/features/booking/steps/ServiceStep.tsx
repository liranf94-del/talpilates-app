import { Skeleton, EmptyState } from '@/components/ui'
import { formatPrice } from '@/lib/format'
import { SERVICE_META } from '@/lib/types'
import type { Service } from '@/lib/types'
import { SelectCard, StepHeading } from '../SelectCard'

interface ServiceStepProps {
  services: Service[] | null
  loading: boolean
  error: string | null
  selectedId?: string
  onSelect: (service: Service) => void
}

export function ServiceStep({
  services,
  loading,
  error,
  selectedId,
  onSelect,
}: ServiceStepProps) {
  return (
    <div className="animate-slide-in">
      <StepHeading title="איזה שיעור?" subtitle="בחירת סוג השיעור." />

      {loading && (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[4.5rem]" />
          ))}
        </div>
      )}

      {error && (
        <EmptyState
          icon="⚠️"
          title="לא הצלחנו לטעון את השירותים"
          description="יש לנסות שוב עוד רגע."
        />
      )}

      {services && services.length > 0 && (
        <div className="space-y-3">
          {services.map((s) => {
            const meta = SERVICE_META[s.slug]
            return (
              <SelectCard
                key={s.id}
                selected={selectedId === s.id}
                onClick={() => onSelect(s)}
              >
                <span className="text-2xl" aria-hidden>
                  {meta?.icon}
                </span>
                <span className="flex-1">
                  <span className="block font-semibold text-ink">{s.name}</span>
                  <span className="block text-xs text-muted">
                    {meta?.tagline}
                  </span>
                </span>
                <span className="text-sm font-bold text-accent">
                  {formatPrice(s.base_price)}
                </span>
              </SelectCard>
            )
          })}
        </div>
      )}

      {services && services.length === 0 && (
        <EmptyState
          icon="🌱"
          title="אין כרגע שירותים זמינים"
          description="אפשר לנסות שוב מאוחר יותר."
        />
      )}
    </div>
  )
}
