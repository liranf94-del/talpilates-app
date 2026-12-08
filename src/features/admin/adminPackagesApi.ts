import { supabase } from '@/lib/supabase'

const ERRORS: Record<string, string> = {
  card_not_freezable: 'אפשר להקפיא רק כרטיסייה פעילה עם תאריך תוקף.',
  invalid_range: 'טווח התאריכים לא תקין.',
  overlap: 'כבר יש הקפאה בתאריכים האלה.',
  freeze_over: 'ההקפאה כבר הסתיימה.',
  already_exists: 'כבר יש שיעור קבוע ביום ובשעה האלה.',
  address_required: 'צריך כתובת לשיעור בבית.',
}

/** קריאה ל-Edge Function admin-packages. error = טקסט מוכן להצגה. */
export async function invokeAdminPackages(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('admin-packages', { body })
  if (!error) return { data, error: null }
  const detail = await (error as { context?: Response }).context?.json?.().catch(() => null)
  return {
    data: null,
    error: ERRORS[(detail as { error?: string } | null)?.error ?? ''] ?? 'הפעולה נכשלה. אפשר לנסות שוב.',
  }
}
