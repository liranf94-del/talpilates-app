/**
 * "הוספה ליומן" — חינמי ובלי שרת: קובץ ICS שנוצר בדפדפן + קישור Google Calendar.
 * בלי Google API, בלי שירות בתשלום. זמנים "צפים" (מקומיים) — נכונים למשתמשות
 * בישראל, ובגוגל מקובעים עם ctz=Asia/Jerusalem.
 */

export interface LessonEvent {
  serviceName: string
  date: string // YYYY-MM-DD
  startTime: string // HH:MM[:SS]
  durationMin: number
  location?: string
  description?: string
}

function parts(e: LessonEvent) {
  const [h, mi] = e.startTime.split(':').map(Number)
  const start = new Date(`${e.date.slice(0, 10)}T00:00:00Z`)
  start.setUTCMinutes(h * 60 + mi)
  const end = new Date(start.getTime() + e.durationMin * 60_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = (d: Date) =>
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`
  return { start: stamp(start), end: stamp(end) }
}

/** escaping לפי RFC 5545 */
function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
}

export function buildLessonICS(e: LessonEvent): string {
  const { start, end } = parts(e)
  const uid = `${e.date}-${e.startTime.replace(':', '')}@talpilates`
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tal Pilates//He//',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${start}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${esc(`${e.serviceName} — טל פילאטיס`)}`,
    e.location ? `LOCATION:${esc(e.location)}` : '',
    e.description ? `DESCRIPTION:${esc(e.description)}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n')
}

/** מוריד קובץ .ics — נפתח ביומן של המכשיר (iOS/Android/מחשב). */
export function downloadLessonICS(e: LessonEvent) {
  const blob = new Blob([buildLessonICS(e)], {
    type: 'text/calendar;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `tal-pilates-${e.date}.ics`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** קישור יצירת אירוע ב-Google Calendar (בלי API). */
export function googleCalendarUrl(e: LessonEvent): string {
  const { start, end } = parts(e)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${e.serviceName} — טל פילאטיס`,
    dates: `${start}/${end}`,
    ctz: 'Asia/Jerusalem',
  })
  if (e.location) params.set('location', e.location)
  if (e.description) params.set('details', e.description)
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}
