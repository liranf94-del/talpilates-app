/** תאריכים ושעות לפי שעון ישראל. תאריך = "YYYY-MM-DD". */
const TZ = 'Asia/Jerusalem'

/** הצהרת בריאות תקפה שנה */
export function healthCurrent(declaredAt: string | null | undefined): boolean {
  return Boolean(declaredAt) && Date.parse(declaredAt!) > Date.now() - 365 * 86_400_000
}

export function israelToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
}

/** תאריך ישראלי (YYYY-MM-DD) של רגע ISO */
export function israelDate(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso))
}

export function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function weekdayOf(ymd: string): number {
  return new Date(`${ymd}T12:00:00Z`).getUTCDay()
}

/** "1.7" */
export function dayMonth(ymd: string): string {
  const [, m, d] = ymd.split('-')
  return `${+d}.${+m}`
}

/** "ג׳" */
export function weekdayShort(ymd: string): string {
  return `${'אבגדהוש'[weekdayOf(ymd)]}׳`
}

/** רגע (ms) של תאריך+שעה בשעון ישראל, כולל שעון קיץ/חורף. */
export function israelTimeMs(ymd: string, time: string): number {
  const utc = Date.parse(`${ymd}T${time.slice(0, 5)}:00Z`)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(utc))
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]))
  const shown = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`)
  return utc - (shown - utc)
}

/** מי שנולדה ב-29.2 חוגגת ב-28.2 בשנה רגילה (כמו ב-send-reminders). */
export function isBirthday(birth: string, today: string): boolean {
  const md = birth.slice(5)
  if (md === today.slice(5)) return true
  return md === '02-29' && today.slice(5) === '02-28' && addDays(today, 1).slice(5) === '03-01'
}
