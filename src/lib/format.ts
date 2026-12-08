// ============================================================================
// פורמט תאריך / שעה / מחיר בעברית (he-IL). Asia/Jerusalem.
// ============================================================================

const TZ = 'Asia/Jerusalem'

/** Current local date and clock time for Postgres date/time columns. */
export function israelClock(at = new Date()) {
  return {
    date: new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(at),
    time: new Intl.DateTimeFormat('en-GB', {
      timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).format(at),
  }
}

/** "יום שלישי, 1 ביולי" */
export function formatDateLong(date: string | Date): string {
  const d = typeof date === 'string' ? parseDateOnly(date) : date
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('he-IL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: TZ,
  }).format(d)
}

/** "ג׳ 1.7" — קצר לרשימות */
export function formatDateShort(date: string | Date): string {
  const d = typeof date === 'string' ? parseDateOnly(date) : date
  if (Number.isNaN(d.getTime())) return ''
  const weekday = new Intl.DateTimeFormat('he-IL', {
    weekday: 'short',
    timeZone: TZ,
  }).format(d)
  const dm = new Intl.DateTimeFormat('he-IL', {
    day: 'numeric',
    month: 'numeric',
    timeZone: TZ,
  }).format(d)
  return `${weekday} ${dm}`
}

/** "18:00" מתוך "18:00:00" */
export function formatTime(time: string): string {
  return time.slice(0, 5)
}

/** "18:00–18:50" לפי משך בדקות */
export function formatTimeRange(start: string, durationMin: number): string {
  const [h, m] = start.split(':').map(Number)
  const startMins = h * 60 + m
  const endMins = startMins + durationMin
  const end = `${pad(Math.floor(endMins / 60) % 24)}:${pad(endMins % 60)}`
  return `${formatTime(start)}–${end}`
}

/** "₪220" / "לפי הערכה" כש-null */
export function formatPrice(amount: number | null | undefined): string {
  if (amount == null) return 'לפי הערכה'
  return new Intl.NumberFormat('he-IL', {
    style: 'currency',
    currency: 'ILS',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount)
}

/** ימי השבוע 0..6 → שמות */
export const WEEKDAYS = [
  'ראשון',
  'שני',
  'שלישי',
  'רביעי',
  'חמישי',
  'שישי',
  'שבת',
] as const

export function weekdayName(weekday: number): string {
  return WEEKDAYS[weekday] ?? ''
}

/** "כל יום שלישי, 18:00" */
export function formatRecurring(weekday: number, start: string): string {
  return `כל יום ${weekdayName(weekday)}, ${formatTime(start)}`
}

/** מרחק זמן יחסי: "בעוד שעתיים", "לפני 3 דקות" */
export function formatRelative(iso: string): string {
  const diffMs = new Date(iso).getTime() - Date.now()
  const rtf = new Intl.RelativeTimeFormat('he-IL', { numeric: 'auto' })
  const mins = Math.round(diffMs / 60000)
  if (Math.abs(mins) < 60) return rtf.format(mins, 'minute')
  const hours = Math.round(mins / 60)
  if (Math.abs(hours) < 24) return rtf.format(hours, 'hour')
  return rtf.format(Math.round(hours / 24), 'day')
}

// ---- helpers ----

/**
 * מפרש תאריך מקומי (לא UTC) כדי למנוע הזזת יום. מקבל גם timestamptz מלא
 * (למשל "2026-06-28T10:00:00+00:00") — לוקח רק את חלק התאריך (10 התווים הראשונים).
 */
function parseDateOnly(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

function pad(n: number): string {
  return n.toString().padStart(2, '0')
}
