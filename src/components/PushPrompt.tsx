import { useEffect, useState } from 'react'
import { Sheet } from '@/components/ui'
import { pushState } from '@/lib/push'
import { NotificationsCard } from './NotificationsCard'

const KEY = 'push-prompt-dismissed'

function dismissed(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/** שורה בבית שמציעה להפעיל התראות; אפשר לסגור לתמיד. */
export function PushPrompt() {
  const [show, setShow] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (dismissed()) return
    pushState().then(
      (s) => setShow(s === 'off' || s === 'ios-install'),
      () => {},
    )
  }, [])

  if (!show) return null
  return (
    <div className="flex items-center gap-3 rounded-[var(--radius-btn)] bg-surface px-3.5 py-2.5 text-sm">
      <button type="button" className="flex-1 text-right font-bold text-ink" onClick={() => setOpen(true)}>
        לקבל תזכורת לפני שיעור
      </button>
      <button
        type="button"
        className="text-muted"
        onClick={() => {
          try {
            localStorage.setItem(KEY, '1')
          } catch {
            // מצב פרטי: ההצעה תחזור בפעם הבאה
          }
          setShow(false)
        }}
      >
        לא עכשיו
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="תזכורות">
        <NotificationsCard />
      </Sheet>
    </div>
  )
}
