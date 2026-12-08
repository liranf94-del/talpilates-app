// שיעורים בקליניקות אחרות, מתוך אירועי היומן: אירוע שהסתיים ושם הקליניקה
// מופיע בכותרת שלו. אירוע ארוך נספר כמה שיעורים (שעה = שיעור).

export interface Clinic {
  id: string
  name: string
  rate_ils: number
}

export interface ClinicLesson {
  clinic_id: string
  starts_at: string
  lessons: number
  amount_ils: number
}

export function clinicLessons(
  events: { start: number; end: number; title: string }[],
  clinics: Clinic[],
  now: number,
): ClinicLesson[] {
  const out = new Map<string, ClinicLesson>()
  for (const e of events) {
    if (e.end > now) continue
    const title = e.title.toLowerCase()
    // השם הארוך קודם, כדי ש"מור" לא יתפוס את "מור הרצליה"
    const clinic = [...clinics]
      .sort((a, b) => b.name.length - a.name.length)
      .find((c) => title.includes(c.name.trim().toLowerCase()))
    if (!clinic) continue
    const lessons = Math.max(1, Math.round((e.end - e.start) / 3_600_000))
    const starts_at = new Date(e.start).toISOString()
    out.set(`${clinic.id}|${starts_at}`, {
      clinic_id: clinic.id,
      starts_at,
      lessons,
      amount_ils: lessons * Number(clinic.rate_ils),
    })
  }
  return [...out.values()]
}
