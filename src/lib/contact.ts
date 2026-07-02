/**
 * קישורי יצירת קשר חינמיים (wa.me / tel) — בלי API ובלי שירות בתשלום.
 * הטלפון מגיע מ-settings; אם חסר או placeholder ("לעדכון מול טל") —
 * normalizeILPhone מחזיר null וה-UI מסתיר את הכפתורים במקום להציג קישור שבור.
 */

/** מנרמל טלפון ישראלי לספרות בלבד; null אם לא נראה כמו מספר אמיתי. */
export function normalizeILPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const digits = raw.replace(/\D/g, '')
  // 05X-XXXXXXX = ‏10 ספרות; קווי = ‏9. פחות מזה → placeholder/ריק.
  if (digits.length < 9 || digits.length > 12) return null
  return digits
}

/** קישור וואטסאפ (wa.me בלבד). הודעת פתיחה אופציונלית. */
export function waHref(digits: string, text?: string): string {
  const intl = digits.startsWith('972') ? digits : `972${digits.replace(/^0/, '')}`
  const q = text ? `?text=${encodeURIComponent(text)}` : ''
  return `https://wa.me/${intl}${q}`
}

/** קישור חיוג. */
export function telHref(digits: string): string {
  return `tel:${digits.startsWith('972') ? `+${digits}` : digits}`
}
