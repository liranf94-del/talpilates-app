/** Web Push בצד הדפדפן. */
import { supabase } from '@/lib/supabase'

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY

export type PushState =
  | 'unconfigured' // אין מפתח VAPID בבנייה
  | 'ios-install' // אייפון: צריך קודם להוסיף למסך הבית
  | 'unsupported'
  | 'denied'
  | 'off'
  | 'on'

const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true

/** כיבוי מפורש במכשיר הזה: אז לא מחדשים לבד */
const OFF_KEY = 'push-off'
const setOff = (off: boolean) => {
  try {
    if (off) localStorage.setItem(OFF_KEY, '1')
    else localStorage.removeItem(OFF_KEY)
  } catch {
    /* אחסון חסום */
  }
}
const isOff = () => {
  try {
    return localStorage.getItem(OFF_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * ה-service worker הפעיל; null כשאין (למשל בפיתוח). getRegistration לבדו
 * עלול לחזור לפני שה-worker עלה (פתיחה קרה ממסך הבית), לכן מחכים ל-ready.
 */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  const timeout = new Promise<null>((done) => setTimeout(() => done(null), 4000))
  return (
    (await Promise.race([navigator.serviceWorker.ready, timeout])) ??
    (await navigator.serviceWorker.getRegistration()) ??
    null
  )
}

const subscribe = (reg: ServiceWorkerRegistration) =>
  reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) })

async function save(sub: PushSubscription): Promise<void> {
  const { keys } = sub.toJSON()
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: sub.endpoint,
    p_p256dh: keys?.p256dh,
    p_auth: keys?.auth,
  })
  if (error) throw error
}

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const raw = atob(base64.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export async function pushState(): Promise<PushState> {
  if (!VAPID) return 'unconfigured'
  if (isIOS() && !isStandalone()) return 'ios-install'
  if (!('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  const reg = await registration()
  if (!reg) return 'unsupported'
  let sub = await reg.pushManager.getSubscription()
  // ההרשאה קיימת אבל המנוי אבד (באייפון, למשל אחרי עדכון גרסה): מחדשים בשקט
  if (!sub && Notification.permission === 'granted' && !isOff()) {
    sub = await subscribe(reg).catch(() => null)
  }
  if (!sub) return 'off'
  // השרת תמיד מעודכן במנוי של המכשיר הזה
  await save(sub).catch(() => {})
  return 'on'
}

/** חייב להיקרא מתוך לחיצה (דרישת iOS). */
export async function enablePush(): Promise<PushState> {
  if ((await Notification.requestPermission()) !== 'granted') return pushState()
  const reg = await registration()
  if (!reg) return 'unsupported'
  const sub = await subscribe(reg)
  try {
    await save(sub)
  } catch (error) {
    await sub.unsubscribe()
    throw error
  }
  setOff(false)
  return 'on'
}

/**
 * כיבוי במכשיר הזה. byUser: לחיצה על "כיבוי", ואז לא מחדשים לבד.
 * בהתנתקות (בלי byUser) ההתראות חוזרות בכניסה הבאה.
 */
export async function disablePush(byUser = false): Promise<void> {
  if (byUser) setOff(true)
  const sub = await (await registration())?.pushManager.getSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

export async function sendTestPush(): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke('send-reminders', {
    body: { action: 'test' },
  })
  return !error && (data as { sent?: number } | null)?.sent !== 0
}
