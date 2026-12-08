import type { ServiceSlug } from './types'

export function bookingService(value: string | null): ServiceSlug | undefined {
  if (value === 'mat' || value === 'equipment' || value === 'rehab') return value
}

export function bookingPath(service?: ServiceSlug) {
  return service ? `/book?service=${service}` : '/book'
}
