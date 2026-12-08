import type { CalBooking } from '@/hooks/useAdminCalendar'
import type { BookingLocation } from '@/lib/types'

export function statusMeta(b: CalBooking): {
  label: string
  /** תווית קצרה לשורה ביומן */
  short: string
  badge: string
  container: string
} {
  if (b.status === 'cancelled') {
    return b.cancellation_type === 'late'
      ? {
          label: 'ביטול מאוחר — חיוב מלא',
          short: 'ביטול מאוחר',
          badge: 'bg-danger/10 text-danger',
          container: 'border-danger/30 bg-danger/5',
        }
      : {
          label: 'בוטל על ידי טל',
          short: 'בוטל',
          badge: 'bg-bg text-muted',
          container: 'border-line bg-bg opacity-80',
        }
  }
  if (b.status === 'completed')
    return {
      label: 'הושלם',
      short: 'התקיים',
      badge: 'bg-accent-soft text-accent',
      container: 'border-line bg-surface opacity-80',
    }
  if (b.status === 'no_show')
    return {
      label: 'אי-הגעה',
      short: 'לא הגיעה',
      badge: 'bg-danger/10 text-danger',
      container: 'border-line bg-bg opacity-80',
    }
  if (b.status === 'pending')
    return {
      label: 'ממתין לאישור',
      short: 'ממתין',
      badge: 'border border-dashed border-black text-ink',
      container: 'border-dashed border-black bg-card',
    }
  return {
    label: 'מאושר',
      short: 'מאושר',
    badge: 'bg-accent-soft text-accent',
    container: 'border-line bg-card',
  }
}

/** סימון לכל מיקום (פס בצד השיעור + מקרא), בגווני שחור־אפור כמו שאר צד הניהול */
export const LOCATION_COLOR: Record<BookingLocation, { border: string; dot: string; bar: string }> = {
  tal_kfar_yona: { border: 'border-r-black', dot: 'bg-black', bar: 'bg-black' },
  tal_oranit: { border: 'border-r-[#9a9a9a]', dot: 'bg-[#9a9a9a]', bar: 'bg-[#9a9a9a]' },
  client_home: {
    border: 'border-r-black [border-right-style:dashed]',
    dot: 'border-2 border-black bg-card',
    bar: 'bg-[repeating-linear-gradient(#000_0_4px,transparent_4px_7px)]',
  },
  consult: { border: 'border-r-line', dot: 'bg-line', bar: 'bg-line' },
}
