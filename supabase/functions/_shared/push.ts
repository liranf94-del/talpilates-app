// Web Push (VAPID). בלי המפתחות מדלגים בשקט.
// env: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto: או https:)
import webpush from 'npm:web-push@3.6.7'
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

export interface PushMessage {
  title: string
  body: string
  /** נתיב באפליקציה שנפתח בלחיצה */
  url: string
}

/** שולח לכל המכשירים של המשתמשת. מחזיר לכמה מכשירים נשלח. */
export async function sendPush(
  admin: SupabaseClient,
  userId: string,
  message: PushMessage,
): Promise<number> {
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY')
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY')
  const subject = Deno.env.get('VAPID_SUBJECT')
  if (!publicKey || !privateKey || !subject) {
    console.log('[push] מדלג — חסרים מפתחות VAPID')
    return 0
  }
  const { data: subs } = await admin
    .from('push_subscriptions')
    .select('endpoint, p256dh, auth')
    .eq('user_id', userId)

  let sent = 0
  for (const s of subs ?? []) {
    try {
      const req = webpush.generateRequestDetails(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(message),
        { TTL: 12 * 3600, vapidDetails: { subject, publicKey, privateKey } },
      )
      const res = await fetch(req.endpoint, {
        method: 'POST',
        headers: req.headers as Record<string, string>,
        body: req.body as unknown as BodyInit,
      })
      if (res.ok) sent++
      // מנוי שפג: מוחקים
      else if (res.status === 404 || res.status === 410)
        await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
      else console.error('[push] שליחה נכשלה:', res.status, await res.text().catch(() => ''))
    } catch (err) {
      console.error('[push] שגיאת שליחה:', err)
    }
  }
  return sent
}
