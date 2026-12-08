import { dayMonth, israelToday } from './time'
import type { PunchCard, PunchCardFreeze } from './types'

export type CardState = 'active' | 'expired' | 'used_up' | 'cancelled'

/** מצב אפקטיבי: תוקף שעבר נחשב גם לפני שה-job היומי עדכן את הסטטוס. */
export function cardState(
  c: Pick<PunchCard, 'status' | 'remaining' | 'expires_at'>,
  today = israelToday(),
): CardState {
  if (c.status === 'cancelled') return 'cancelled'
  if (c.status === 'used_up' || c.remaining <= 0) return 'used_up'
  if (c.status === 'expired' || (c.expires_at != null && c.expires_at < today)) return 'expired'
  return 'active'
}

export function unusedText(remaining: number): string {
  return remaining === 1 ? 'שיעור אחד לא נוצל' : `${remaining} שיעורים לא נוצלו`
}

/** ההקפאה הפעילה או הקרובה של כרטיסייה. */
export function openFreeze(
  freezes: PunchCardFreeze[],
  cardId: string,
  today = israelToday(),
): PunchCardFreeze | undefined {
  return freezes
    .filter((f) => f.card_id === cardId && f.to_date >= today)
    .sort((a, b) => a.from_date.localeCompare(b.from_date))[0]
}

export function freezeText(f: PunchCardFreeze, today = israelToday()): string {
  return f.from_date <= today
    ? `מוקפאת עד ${dayMonth(f.to_date)}`
    : `הקפאה ${dayMonth(f.from_date)} עד ${dayMonth(f.to_date)}`
}
