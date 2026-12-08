import type { CalBooking } from '@/hooks/useAdminCalendar'
import type { BookingLocation } from '@/lib/types'

export function statusMeta(b: CalBooking): {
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
    container: 'border-line bg-card',
  }
}

/** צבע לכל מיקום (פס בצד השיעור + מקרא) */
export const LOCATION_COLOR: Record<BookingLocation, { border: string; dot: string }> = {
  tal_kfar_yona: { border: 'border-r-accent', dot: 'bg-accent' },
  tal_oranit: { border: 'border-r-travel', dot: 'bg-travel' },
  client_home: { border: 'border-r-black', dot: 'bg-black' },
  consult: { border: 'border-r-muted', dot: 'bg-muted' },
}
