// עותק של israelTimeMs מ-src/lib/time.ts (Deno לא מייבא מ-src).
const TZ = 'Asia/Jerusalem'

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
