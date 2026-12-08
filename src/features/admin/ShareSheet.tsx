import { useState } from 'react'
import { Sheet, Skeleton } from '@/components/ui'
import { useAvailability } from '@/hooks/useAvailability'
import { bookingLink } from '@/lib/bookingLink'
import { cn } from '@/lib/cn'
import { formatDateShort, formatTime } from '@/lib/format'
import { israelTimeMs } from '@/lib/time'
import { SERVICE_LABELS } from '@/lib/types'
import type { BookingLocation, ServiceSlug } from '@/lib/types'

const PLACE: Record<string, string> = {
  tal_oranit: 'אצל טל באורנית',
  client_home: 'אצלך בבית',
}

/** שיתוף שעות פנויות בוואטסאפ. אין עמוד ציבורי: הקישור דורש כניסה. */
export function ShareSheet({ onClose }: { onClose: () => void }) {
  const [service, setService] = useState<ServiceSlug>('equipment')
  const [location, setLocation] = useState<BookingLocation>('tal_oranit')
  const [edited, setEdited] = useState<string | null>(null)
  const [now] = useState(() => Date.now())
  const { slots, loading, error } = useAvailability(service)

  const upcoming = (slots ?? [])
    .filter((s) => israelTimeMs(s.date, s.start_time) > now)
    .slice(0, 3)
  const link = bookingLink(service, location)
  const times = upcoming
    .map((s) => `${formatDateShort(s.date)} ב־${formatTime(s.start_time)}`)
    .join('\n')
  const draft = [
    `היי, יש לי מועדים פנויים ל${SERVICE_LABELS[service]}${service === 'mat' ? ` ${PLACE[location]}` : ''}:`,
    times,
    `להזמנה: ${link}`,
  ]
    .filter(Boolean)
    .join('\n')
  const text = edited ?? draft

  const pill = (active: boolean) =>
    cn(
      'rounded-full border px-3.5 py-2 text-sm font-medium',
      active ? 'border-black bg-black text-white' : 'border-line bg-card',
    )

  return (
    <Sheet open onClose={onClose} title="שיתוף שעות פנויות">
      <div className="space-y-3 pb-2">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(SERVICE_LABELS) as ServiceSlug[]).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === service}
              className={pill(s === service)}
              onClick={() => {
                setService(s)
                setEdited(null)
              }}
            >
              {SERVICE_LABELS[s]}
            </button>
          ))}
        </div>
        {service === 'mat' && (
          <div className="flex gap-2">
            {(['tal_oranit', 'client_home'] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={l === location}
                className={pill(l === location)}
                onClick={() => {
                  setLocation(l)
                  setEdited(null)
                }}
              >
                {PLACE[l]}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <Skeleton className="h-32" />
        ) : (
          <>
            {error && <p className="text-sm text-danger">לא הצלחנו לטעון מועדים.</p>}
            {!error && upcoming.length === 0 && (
              <p className="text-sm text-warn">אין מועדים פנויים לשירות הזה.</p>
            )}
            <label className="block text-sm font-bold">
              ההודעה (אפשר לערוך)
              <textarea
                rows={7}
                value={text}
                onChange={(e) => setEdited(e.target.value)}
                className="mt-1 w-full rounded-[var(--radius-btn)] border border-line bg-card p-3 text-sm font-normal"
              />
            </label>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(text)}`}
              target="_blank"
              rel="noreferrer"
              onClick={onClose}
              className="block rounded-[var(--radius-btn)] bg-black py-3.5 text-center text-sm font-bold text-white"
            >
              שליחה בוואטסאפ
            </a>
          </>
        )}
      </div>
    </Sheet>
  )
}
