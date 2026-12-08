/** תאריכים ושעות לפי שעון ישראל. תאריך = "YYYY-MM-DD". */
const TZ = 'Asia/Jerusalem'

export function israelToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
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
