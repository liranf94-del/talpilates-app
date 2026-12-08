/**
 * מאיפה הגיעה פונה חדשה: utm, עמוד נחיתה וקישור "הביאי חברה" (?ref=).
 * נשמר ב-localStorage בכניסה הראשונה, ונכתב ל-leads כשנוצר הפרופיל.
 */
import { supabase } from '@/lib/supabase'

const KEY = 'lead-source'
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export function captureLead(): void {
  try {
    if (localStorage.getItem(KEY)) return // המגע הראשון קובע
    const params = new URLSearchParams(window.location.search)
    const get = (name: string) => params.get(name)?.slice(0, 100) || null
    const ref = params.get('ref')
    const referrer =
      document.referrer && new URL(document.referrer).origin !== window.location.origin
        ? document.referrer.slice(0, 300)
        : null
    const lead = {
      utm_source: get('utm_source'),
      utm_medium: get('utm_medium'),
      utm_campaign: get('utm_campaign'),
      // האתר יכול להעביר את עמוד הנחיתה שלו ב-?lp=
      landing_page: params.get('lp')?.slice(0, 300) || null,
      referrer,
      referred_by: ref && UUID.test(ref) ? ref : null,
    }
    if (Object.values(lead).some(Boolean)) localStorage.setItem(KEY, JSON.stringify(lead))
  } catch {
    /* אחסון חסום — פשוט בלי מקור */
  }
}

/** נקרא אחרי יצירת פרופיל. כשל כאן לא עוצר את ההרשמה. */
export async function saveLead(userId: string): Promise<void> {
  let stored: Record<string, string | null> = {}
  try {
    stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as typeof stored
  } catch {
    /* ללא מקור */
  }
  if (stored.referred_by === userId) stored.referred_by = null
  const insert = (row: typeof stored) => supabase.from('leads').insert({ ...row, client_id: userId })
  const { error } = await insert(stored)
  // מזמינה שלא קיימת (קישור שגוי): שומרים בלי
  if (error?.code === '23503') await insert({ ...stored, referred_by: null })
}
