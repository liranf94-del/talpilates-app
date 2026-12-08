/**
 * היעד שאליו חוזרים אחרי כניסה (למשל קישור שיתוף /book?service=…).
 * נשמר ב-localStorage כדי לשרוד את ה-redirect של Magic Link / Google
 * בלי להוסיף פרמטרים לכתובת ה-callback שמוגדרת ב-Supabase.
 */
const KEY = 'auth-next'
const TTL_MS = 60 * 60 * 1000

/** רק נתיב פנימי; מונע הפניה לאתר אחר. */
export function safeNext(path: string | null | undefined): string | null {
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null
  if (/^\/(login|auth|admin\/login)(\/|\?|$)/.test(path)) return null
  return path
}

export function saveNext(path: string | null): void {
  try {
    if (path) localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }))
    else localStorage.removeItem(KEY)
  } catch {
    /* אחסון חסום — פשוט חוזרים לעמוד הבית */
  }
}

export function readNext(): string | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const { path, at } = JSON.parse(raw) as { path: string; at: number }
    return Date.now() - at < TTL_MS ? safeNext(path) : null
  } catch {
    return null
  }
}
