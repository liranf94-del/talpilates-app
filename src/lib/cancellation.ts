import { israelTimeMs } from './time'

/**
 * מדיניות הביטולים בצד הלקוח. משקף את supabase/functions/cancel-booking
 * (השרת קובע בפועל). שינוי כאן מחייב שינוי שם.
 */
export const FREE_CANCEL_HOURS = 24

type Lesson = { date: string; start_time: string }

export function lessonStartMs(b: Lesson): number {
  return israelTimeMs(b.date, b.start_time)
}

export function freeCancelDeadlineMs(b: Lesson): number {
  return lessonStartMs(b) - FREE_CANCEL_HOURS * 3_600_000
}

/** ביטול מאוחר = שיעור מאושר פחות מ-24 שעות לפני. בקשה ממתינה תמיד חינם. */
export function isLateCancel(b: Lesson & { status: string }): boolean {
  return b.status === 'approved' && Date.now() > freeCancelDeadlineMs(b)
}

/** "ג׳ 07:00", או "חלף" */
export function freeCancelLabel(b: Lesson): string {
  const ms = freeCancelDeadlineMs(b)
  if (Date.now() > ms) return 'חלף'
  const fmt = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', ...o }).format(ms)
  const day = 'אבגדהוש'[
    new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(ms)}T12:00:00Z`).getUTCDay()
  ]
  return `${day}׳ ${fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`
}
