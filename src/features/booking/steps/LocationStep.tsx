import { Button, Input } from '@/components/ui'
import { MAT_LOCATION_OPTIONS } from '@/lib/types'
import type { BookingLocation } from '@/lib/types'
import { SelectCard, StepHeading } from '../SelectCard'

interface LocationStepProps {
  location?: BookingLocation
  address?: string
  serviceAreas: string[]
  onChoose: (location: BookingLocation) => void
  onAddressChange: (address: string) => void
  arrival?: string
  onArrivalChange: (arrival: string) => void
  onNext: () => void
}

export function LocationStep({
  location,
  address,
  serviceAreas,
  onChoose,
  onAddressChange,
  arrival,
  onArrivalChange,
  onNext,
}: LocationStepProps) {
  const isHome = location === 'client_home'
  // בדיקת אזור שירות "רכה" — לא חוסמת, רק רומזת (טל תאשר בסוף).
  const outOfArea =
    isHome &&
    Boolean(address?.trim()) &&
    serviceAreas.length > 0 &&
    !serviceAreas.some((area) => address!.includes(area))

  return (
    <div className="animate-slide-in">
      <StepHeading title="איפה?" subtitle="שיעור מזרן אפשר אצל טל או אצלך." />

      <div className="space-y-3">
        {MAT_LOCATION_OPTIONS.map((opt) => (
          <SelectCard
            key={opt.value}
            selected={location === opt.value}
            onClick={() => {
              if (opt.value === 'client_home') {
                onChoose('client_home') // נחשוף שדה כתובת, בלי לקפוץ קדימה
              } else {
                onChoose(opt.value)
                onNext()
              }
            }}
          >
            <span className="text-2xl" aria-hidden>
              {opt.icon}
            </span>
            <span className="flex-1 font-semibold text-ink">{opt.label}</span>
          </SelectCard>
        ))}
      </div>

      {isHome && (
        <div className="mt-5 space-y-3 animate-slide-up">
          <Input
            label="הכתובת שלך"
            placeholder="רחוב, מספר, יישוב"
            value={address ?? ''}
            onChange={(e) => onAddressChange(e.target.value)}
            hint={
              serviceAreas.length > 0
                ? `אזור השירות: ${serviceAreas.join(' · ')}`
                : undefined
            }
            error={outOfArea ? 'ייתכן שהאזור מחוץ לטווח — טל תבדוק ותאשר' : undefined}
            autoComplete="street-address"
          />
          <Input
            label="פרטי הגעה (לא חובה)"
            placeholder="קוד כניסה, קומה, חניה"
            maxLength={200}
            value={arrival ?? ''}
            onChange={(e) => onArrivalChange(e.target.value)}
          />
          <Button
            fullWidth
            size="lg"
            disabled={!address?.trim()}
            onClick={onNext}
          >
            המשך
          </Button>
        </div>
      )}
    </div>
  )
}
