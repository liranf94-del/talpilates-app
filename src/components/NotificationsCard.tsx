import { useEffect, useState } from 'react'
import { Button, Card, Skeleton, useToast } from '@/components/ui'
import { disablePush, enablePush, pushState, sendTestPush } from '@/lib/push'
import type { PushState } from '@/lib/push'

/** התקנה למסך הבית והרשאת התראות. */
export function NotificationsCard({ className }: { className?: string }) {
  const toast = useToast()
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    pushState().then(setState, () => setState('unsupported'))
  }, [])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } catch {
      toast.error('הפעולה נכשלה. אפשר לנסות שוב.')
    }
    setBusy(false)
  }

  if (state === 'unconfigured') return null

  return (
    <Card className={className} title="התראות בטלפון">
      {state === null && <Skeleton className="h-16" />}
      {state === 'ios-install' && (
        <>
          <p className="text-sm text-muted">
            באייפון ההתראות עובדות רק כשהאפליקציה על מסך הבית:
          </p>
          <ol className="mt-2 list-inside list-decimal space-y-1 text-sm text-ink">
            <li>פותחים את הכתובת ב־Safari</li>
            <li>לוחצים על כפתור השיתוף</li>
            <li>בוחרים ״הוספה למסך הבית״</li>
            <li>פותחים מהאייקון החדש וחוזרים למסך הזה</li>
          </ol>
        </>
      )}
      {state === 'unsupported' && (
        <p className="text-sm text-muted">הדפדפן הזה לא תומך בהתראות.</p>
      )}
      {state === 'denied' && (
        <p className="text-sm text-muted">
          ההתראות חסומות. אפשר לאשר אותן בהגדרות הטלפון, תחת ״התראות״.
        </p>
      )}
      {state === 'off' && (
        <>
          <p className="text-sm text-muted">תזכורת לפני שיעור ועדכונים חשובים.</p>
          <Button
            fullWidth
            className="mt-3"
            loading={busy}
            onClick={() =>
              run(async () => {
                const next = await enablePush()
                setState(next)
                if (next === 'on') toast.success('ההתראות הופעלו')
              })
            }
          >
            הפעלת התראות
          </Button>
        </>
      )}
      {state === 'on' && (
        <>
          <p className="text-sm text-muted">ההתראות פועלות במכשיר הזה.</p>
          <div className="mt-3 flex gap-2">
            <Button
              variant="secondary"
              fullWidth
              disabled={busy}
              onClick={() =>
                run(async () => {
                  if (await sendTestPush()) toast.success('נשלחה התראת בדיקה')
                  else toast.error('התראת הבדיקה לא נשלחה')
                })
              }
            >
              התראת בדיקה
            </Button>
            <Button
              variant="secondary"
              fullWidth
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await disablePush(true)
                  setState('off')
                  toast.success('ההתראות כובו')
                })
              }
            >
              כיבוי
            </Button>
          </div>
        </>
      )}
    </Card>
  )
}
