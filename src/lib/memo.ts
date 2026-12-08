/**
 * זיכרון קטן בין מסכים: חזרה למסך מציגה מיד את מה שנטען בפעם הקודמת,
 * והמסך מתרענן ברקע. מתאפס בהתנתקות (שלא תראה מישהי אחרת נתונים ישנים).
 */
const store = new Map<string, unknown>()

export function memoGet<T>(key: string): T | null {
  return (store.get(key) as T | undefined) ?? null
}

export function memoSet<T>(key: string, value: T): T {
  store.set(key, value)
  return value
}

export function clearMemo() {
  store.clear()
}
