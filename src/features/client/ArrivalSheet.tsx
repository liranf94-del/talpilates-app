import { useEffect, useState } from 'react'
import { Sheet, Skeleton } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { LOCATION_LABELS } from '@/lib/types'
import type { BookingLocation } from '@/lib/types'

interface TalPlace {
  addresses?: Record<string, string>
  directions?: Record<string, string>
}

/**
 * ניווט והוראות הגעה למיקום של טל. הכתובת נמשכת רק בפתיחה, ורק דרך
 * get-tal-address (שמחזירה אותה רק למי שיש לה שיעור מאושר שם).
 */
export function ArrivalSheet({
  location,
  onClose,
}: {
  location: BookingLocation
  onClose: () => void
}) {
  const [data, setData] = useState<TalPlace | null>(null)

  useEffect(() => {
    let active = true
    supabase.functions.invoke<TalPlace>('get-tal-address').then(({ data }) => {
      if (active) setData(data ?? {})
    })
    return () => {
      active = false
    }
  }, [])

  const address = data?.addresses?.[location]
  const directions = data?.directions?.[location]
  const link =
    'flex-1 rounded-[var(--radius-btn)] bg-black py-3 text-center text-sm font-bold text-white'

  return (
    <Sheet open onClose={onClose} title={LOCATION_LABELS[location] ?? 'הגעה'}>
      {!data ? (
        <Skeleton className="h-24" />
      ) : (
        <div className="space-y-4 pb-2">
          <p className="font-semibold text-ink">
            {address ?? 'הכתובת עדיין לא זמינה. אפשר לכתוב לטל.'}
          </p>
          {directions && (
            <p className="whitespace-pre-line text-sm text-muted">{directions}</p>
          )}
          {address && (
            <div className="flex gap-2">
              <a
                className={link}
                target="_blank"
                rel="noreferrer"
                href={`https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes`}
              >
                Waze
              </a>
              <a
                className={link}
                target="_blank"
                rel="noreferrer"
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
              >
                Google Maps
              </a>
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}
