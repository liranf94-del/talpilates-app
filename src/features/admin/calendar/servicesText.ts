import { SERVICE_LABELS } from '@/lib/types'
import type { ServiceSlug } from '@/lib/types'

export function servicesText(slugs: ServiceSlug[] | null): string {
  if (!slugs || slugs.length === 0) return 'כל השירותים'
  return slugs.map((s) => SERVICE_LABELS[s]).join(' · ')
}
