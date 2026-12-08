import type { BookingLocation, ServiceSlug } from '@/lib/types'

/** קישור הזמנה לשיתוף. מיקום רלוונטי רק למזרן. */
export function bookingLink(service: ServiceSlug, location?: BookingLocation): string {
  const url = new URL('/book', window.location.origin)
  url.searchParams.set('service', service)
  if (service === 'mat' && location) url.searchParams.set('location', location)
  return url.href
}
