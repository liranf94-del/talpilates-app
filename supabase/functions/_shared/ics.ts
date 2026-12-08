// ============================================================================
// קריאת קובץ iCal (ICS) לזמנים תפוסים. בלי ספרייה חיצונית.
// נתמך: אירועים רגילים, אירועים חוזרים (DAILY/WEEKLY/MONTHLY/YEARLY עם
// INTERVAL, COUNT, UNTIL, BYDAY, BYMONTHDAY, BYMONTH), EXDATE, ושינוי של
// מופע בודד (RECURRENCE-ID). לא חוסמים: אירוע "פנוי" (TRANSPARENT),
// אירוע מבוטל, ואירוע של יום שלם.
// ============================================================================

export interface Busy {
  start: number
  end: number
  title: string
}

const DEFAULT_TZ = 'Asia/Jerusalem'
const DAY = 86_400_000
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

interface Prop {
  name: string
  params: Record<string, string>
  value: string
}

interface When {
  ymd: string
  hms: string
  /** 'UTC', או שם אזור זמן */
  tz: string
  allDay: boolean
}

interface Ev {
  uid: string
  title: string
  start: When
  duration: number
  rrule: string | null
  exdates: Set<number>
  exdays: Set<string>
  recurrenceId: number | null
  free: boolean
}

function parseProps(text: string): Prop[] {
  const out: Prop[] = []
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    let i = 0
    let quoted = false
    for (; i < line.length; i++) {
      if (line[i] === '"') quoted = !quoted
      else if (line[i] === ':' && !quoted) break
    }
    if (i >= line.length) continue
    const [name, ...rest] = line.slice(0, i).split(';')
    const params: Record<string, string> = {}
    for (const p of rest) {
      const eq = p.indexOf('=')
      if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '')
    }
    out.push({ name: name.toUpperCase(), params, value: line.slice(i + 1).trim() })
  }
  return out
}

/** רגע (ms) של שעון מקומי באזור זמן, כולל שעון קיץ. */
export function zonedMs(ymd: string, hms: string, tz: string): number {
  const utc = Date.parse(`${ymd}T${hms}Z`)
  let fmt: Intl.DateTimeFormat
  try {
    fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    // אזור זמן לא מוכר (למשל שמות של Windows)
    return tz === DEFAULT_TZ ? utc : zonedMs(ymd, hms, DEFAULT_TZ)
  }
  const offset = (ms: number) => {
    const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
    return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`) - ms
  }
  return utc - offset(utc - offset(utc))
}

function parseWhen(value: string, tzid: string | undefined, calTz: string): When | null {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/)
  if (!m) return null
  const ymd = `${m[1]}-${m[2]}-${m[3]}`
  if (!m[4]) return { ymd, hms: '00:00:00', tz: calTz, allDay: true }
  return { ymd, hms: `${m[4]}:${m[5]}:${m[6]}`, tz: m[7] ? 'UTC' : (tzid ?? calTz), allDay: false }
}

const msOf = (w: When) =>
  w.tz === 'UTC' ? Date.parse(`${w.ymd}T${w.hms}Z`) : zonedMs(w.ymd, w.hms, w.tz)

function parseDuration(v: string): number | null {
  const m = v.match(/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/)
  if (!m) return null
  const [w, d, h, mi, s] = m.slice(1).map((x) => Number(x ?? 0))
  return ((((w * 7 + d) * 24 + h) * 60 + mi) * 60 + s) * 1000
}

function readEvents(text: string): Ev[] {
  const props = parseProps(text)
  const calTz = props.find((p) => p.name === 'X-WR-TIMEZONE')?.value || DEFAULT_TZ
  const events: Ev[] = []
  let cur: Prop[] | null = null
  let nested = 0
  for (const p of props) {
    if (p.name === 'BEGIN') {
      if (p.value === 'VEVENT' && !cur) cur = []
      else if (cur) nested++
      continue
    }
    if (p.name === 'END') {
      if (cur && nested > 0) nested--
      else if (cur && p.value === 'VEVENT') {
        const ev = toEvent(cur, calTz)
        if (ev) events.push(ev)
        cur = null
      }
      continue
    }
    if (cur && nested === 0) cur.push(p)
  }
  return events
}

function toEvent(props: Prop[], calTz: string): Ev | null {
  const get = (n: string) => props.find((p) => p.name === n)
  const dtstart = get('DTSTART')
  const start = dtstart && parseWhen(dtstart.value, dtstart.params.TZID, calTz)
  if (!start) return null
  const dtend = get('DTEND')
  const end = dtend && parseWhen(dtend.value, dtend.params.TZID, calTz)
  const dur = get('DURATION')
  const duration = end
    ? msOf(end) - msOf(start)
    : dur
      ? (parseDuration(dur.value) ?? 0)
      : start.allDay
        ? DAY
        : 0
  const exdates = new Set<number>()
  const exdays = new Set<string>()
  for (const p of props.filter((x) => x.name === 'EXDATE')) {
    for (const v of p.value.split(',')) {
      const w = parseWhen(v.trim(), p.params.TZID, calTz)
      if (!w) continue
      if (w.allDay) exdays.add(w.ymd)
      else exdates.add(msOf(w))
    }
  }
  const rid = get('RECURRENCE-ID')
  const ridWhen = rid && parseWhen(rid.value, rid.params.TZID, calTz)
  return {
    uid: get('UID')?.value ?? '',
    title: (get('SUMMARY')?.value ?? '').replace(/\\([,;\\])/g, '$1'),
    start,
    duration,
    rrule: get('RRULE')?.value ?? null,
    exdates,
    exdays,
    recurrenceId: ridWhen ? msOf(ridWhen) : null,
    free:
      get('TRANSP')?.value.toUpperCase() === 'TRANSPARENT' ||
      get('STATUS')?.value.toUpperCase() === 'CANCELLED' ||
      start.allDay,
  }
}

/** מופעים (ms של התחלה + תאריך) עד limit. null = כלל לא נתמך. */
function expand(ev: Ev, limit: number): { start: number; ymd: string }[] | null {
  const r: Record<string, string> = {}
  for (const kv of ev.rrule!.split(';')) {
    const [k, v] = kv.split('=')
    if (k && v) r[k.toUpperCase()] = v
  }
  const freq = r.FREQ
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq) || r.BYSETPOS) return null
  const interval = Math.max(1, Number(r.INTERVAL) || 1)
  const count = r.COUNT ? Number(r.COUNT) : Infinity
  let until = Infinity
  if (r.UNTIL) {
    const w = parseWhen(r.UNTIL, undefined, ev.start.tz === 'UTC' ? DEFAULT_TZ : ev.start.tz)
    if (w) until = w.allDay ? zonedMs(w.ymd, '23:59:59', w.tz) : msOf(w)
  }
  const byday = r.BYDAY?.split(',').flatMap((s) => {
    const m = s.match(/^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/)
    return m ? [{ n: m[1] ? Number(m[1]) : 0, wd: WEEKDAYS.indexOf(m[2]) }] : []
  })
  const bymonthday = r.BYMONTHDAY?.split(',').map(Number)
  const bymonth = r.BYMONTH?.split(',').map(Number)
  const wkst = Math.max(0, WEEKDAYS.indexOf(r.WKST ?? 'MO'))

  const base = Date.parse(`${ev.start.ymd}T12:00:00Z`)
  const b = new Date(base)
  const weekStart = (t: number) => t - ((new Date(t).getUTCDay() - wkst + 7) % 7) * DAY

  const matches = (t: number): boolean => {
    const d = new Date(t)
    const y = d.getUTCFullYear()
    const mo = d.getUTCMonth() + 1
    const day = d.getUTCDate()
    const wd = d.getUTCDay()
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate()
    const dayOk = (fallback: boolean) =>
      bymonthday
        ? bymonthday.some((n) => (n > 0 ? n === day : last + n + 1 === day))
        : byday
          ? byday.some(
              (x) =>
                x.wd === wd &&
                (x.n === 0 ||
                  (x.n > 0 ? Math.ceil(day / 7) === x.n : Math.ceil((last - day + 1) / 7) === -x.n)),
            )
          : fallback
    if (bymonth && !bymonth.includes(mo)) return false
    switch (freq) {
      case 'DAILY':
        return Math.round((t - base) / DAY) % interval === 0 && (!byday || byday.some((x) => x.wd === wd))
      case 'WEEKLY':
        return (
          Math.round((weekStart(t) - weekStart(base)) / (7 * DAY)) % interval === 0 &&
          (byday ? byday.some((x) => x.wd === wd) : wd === b.getUTCDay())
        )
      case 'MONTHLY':
        return (
          ((y - b.getUTCFullYear()) * 12 + mo - 1 - b.getUTCMonth()) % interval === 0 &&
          dayOk(day === b.getUTCDate())
        )
      default:
        return (
          (y - b.getUTCFullYear()) % interval === 0 &&
          (bymonth ? true : mo === b.getUTCMonth() + 1) &&
          dayOk(day === b.getUTCDate())
        )
    }
  }

  const out: { start: number; ymd: string }[] = []
  let n = 0
  // עד 30 שנה אחורה מהמופע הראשון
  for (let t = base; n < count && t - base < 30 * 366 * DAY; t += DAY) {
    const ymd = new Date(t).toISOString().slice(0, 10)
    const start =
      ev.start.tz === 'UTC' ? Date.parse(`${ymd}T${ev.start.hms}Z`) : zonedMs(ymd, ev.start.hms, ev.start.tz)
    if (start > until || start > limit) break
    if (!matches(t)) continue
    n++
    out.push({ start, ymd })
  }
  return out
}

/** הזמנים התפוסים בין from ל-to, ומספר האירועים החוזרים שלא נקראו במלואם. */
export function busyTimes(text: string, from: number, to: number): { busy: Busy[]; unsupported: number } {
  const events = readEvents(text)
  const overridden = new Set(
    events.filter((e) => e.recurrenceId != null).map((e) => `${e.uid}|${e.recurrenceId}`),
  )
  const busy: Busy[] = []
  let unsupported = 0
  const add = (start: number, duration: number, title: string) => {
    if (duration > 0 && start < to && start + duration > from) busy.push({ start, end: start + duration, title })
  }
  for (const e of events) {
    if (e.recurrenceId != null || !e.rrule) {
      // מופע ששונה מוחלף בעצמו; מופע שבוטל פשוט לא נוסף
      if (!e.free) add(msOf(e.start), e.duration, e.title)
      continue
    }
    if (e.free) continue
    const list = expand(e, to)
    if (!list) {
      unsupported++
      add(msOf(e.start), e.duration, e.title)
      continue
    }
    for (const o of list) {
      if (e.exdates.has(o.start) || e.exdays.has(o.ymd) || overridden.has(`${e.uid}|${o.start}`)) continue
      add(o.start, e.duration, e.title)
    }
  }
  return { busy, unsupported }
}
