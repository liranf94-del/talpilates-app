import { useState } from 'react'
import { Button, Sheet, useToast } from '@/components/ui'
import { useLessonPackageCoverage } from '@/hooks/usePackages'
import { cn } from '@/lib/cn'
import { formatTimeRange } from '@/lib/format'
import { supabase } from '@/lib/supabase'

type Action = 'complete' | 'no_show' | 'admin_cancel'

export interface ActionLesson {
  id: string
  client_id: string
  start_time: string
  location_mode: string
  client_address?: string | null
  notes?: string | null
  client: { full_name: string } | null
  service: { slug: string; duration_min: number } | null
}

/** usage/card/payment מגיעים רק אחרי פריסת הגרסה החדשה של הפונקציה. */
interface ActionResult {
  booking?: { id: string }
  usage?: { deducted: boolean }
  card?: { remaining: number } | null
  payment?: { status: 'pending' | 'paid' | 'waived' } | null
}

function resultText(action: Action, r: ActionResult): string {
  if (action === 'admin_cancel') return 'השיעור בוטל'
  const base = action === 'complete' ? 'סומן כהתקיים' : 'סומן כאי-הגעה'
  if (r.usage?.deducted)
    return r.card ? `${base}. נוכה מפגש, נשארו ${r.card.remaining}` : `${base}. נוכה מפגש`
  if (r.payment)
    return `${base}. שיעור בודד, ${r.payment.status === 'pending' ? 'ממתין לתשלום' : 'נרשם כשולם'}`
  return base
}

// ---------------------------------------------------------------------------
// גיליון פעולות אדמין על שיעור מאושר
// ---------------------------------------------------------------------------
const PAID_OPTIONS: { value: string; label: string }[] = [
  { value: 'bit', label: 'ביט' },
  { value: 'cash', label: 'מזומן' },
  { value: 'bank_transfer', label: 'העברה' },
  { value: 'not_yet', label: 'עדיין לא' },
]

export function LessonActionsSheet({
  booking,
  initialMode = 'menu',
  onDone,
  onClose,
}: {
  booking: ActionLesson
  /** 'complete' — כניסה ישרה מכפתור "התקיים" */
  initialMode?: 'menu' | 'complete'
  onDone: () => void
  onClose: () => void
}) {
  const toast = useToast()
  const [acting, setActing] = useState(false)
  const [mode, setMode] = useState<'menu' | Action | 'note'>(initialMode)
  const [note, setNote] = useState('')
  const [paidMethod, setPaidMethod] = useState('bit')

  async function onAction(action: Action, paid?: string) {
    setActing(true)
    const { data, error } = await supabase.functions.invoke<ActionResult>(
      'admin-update-booking-status',
      {
        body: {
          booking_id: booking.id,
          action,
          // "שולם?" — רלוונטי רק להושלם; קובע אם החיוב נרשם כשולם או ממתין
          ...(action === 'complete' && paid ? { paid_method: paid } : {}),
        },
      },
    )
    setActing(false)
    if (error || !data?.booking) {
      onClose()
      toast.error('הפעולה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success(resultText(action, data))
    // אחרי "התקיים" נשארים לסיכום קצר; הרענון קורה בסגירה
    if (action === 'complete') {
      setMode('note')
      return
    }
    onClose()
    onDone()
  }

  function finish() {
    onClose()
    onDone()
  }

  async function saveNote() {
    setActing(true)
    const { error } = await supabase
      .from('session_notes')
      .insert({ client_id: booking.client_id, booking_id: booking.id, body: note.trim() })
    setActing(false)
    if (error) {
      toast.error('שמירת הסיכום נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success('הסיכום נשמר')
    finish()
  }

  // האם יש חבילה פעילה שמכסה את השיעור? קובע אם בכלל שואלים "שולם?"
  const coverage = useLessonPackageCoverage({
    clientId: booking.client_id,
    serviceSlug: booking.service?.slug ?? null,
    locationMode: booking.location_mode,
    enabled: mode === 'complete',
  })

  if (mode === 'note') {
    return (
      <Sheet open variant="center" title="מה עבדנו היום?" onClose={finish}>
        <textarea
          aria-label="סיכום המפגש"
          rows={3}
          maxLength={2000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="נשמר בכרטיס הלקוחה, לא נראה לה"
          className="w-full rounded-2xl border border-line bg-bg px-4 py-3 text-[15px] text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
        />
        <div className="mt-4 flex gap-3">
          <Button fullWidth loading={acting} disabled={!note.trim()} onClick={saveNote}>
            שמירה
          </Button>
          <Button variant="secondary" fullWidth disabled={acting} onClick={finish}>
            דילוג
          </Button>
        </div>
      </Sheet>
    )
  }

  if (mode === 'complete') {
    const covered = coverage === 'covered'
    return (
      <Sheet open variant="center" title="סימון כהושלם" onClose={onClose}>
        {coverage === 'checking' ? (
          <p className="text-sm text-muted">בודקת אם יש חבילה פעילה…</p>
        ) : covered ? (
          // מכוסה בחבילה: אין שאלת תשלום — הרכישה של החבילה היא התשלום
          <p className="rounded-2xl bg-accent-soft/70 px-4 py-3 text-sm font-medium text-ink">
            🎟️ השיעור ינוכה מהחבילה הפעילה של הלקוחה — לא יירשם חיוב.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted">
              אין ללקוחה חבילה פעילה לשיעור הזה — נרשם תשלום על שיעור בודד.
            </p>
            <div className="mt-4">
              <div className="mb-1 text-sm font-medium text-ink">שולם?</div>
              <div className="flex flex-wrap gap-2">
                {PAID_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    onClick={() => setPaidMethod(o.value)}
                    className={cn(
                      'rounded-full px-3.5 py-2 text-sm font-medium transition-colors',
                      paidMethod === o.value
                        ? 'bg-accent text-white'
                        : 'border border-line bg-bg text-ink',
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              {paidMethod === 'not_yet' && (
                <p className="mt-2 text-xs text-muted">
                  יירשם חיוב ממתין — יופיע במסך "תשלומים" עד שיסומן כשולם.
                </p>
              )}
            </div>
          </>
        )}
        <div className="mt-5 flex gap-3">
          <Button
            fullWidth
            loading={acting}
            disabled={coverage === 'checking'}
            onClick={() =>
              onAction('complete', covered ? undefined : paidMethod)
            }
          >
            סימון כהושלם
          </Button>
          <Button
            variant="secondary"
            fullWidth
            disabled={acting}
            onClick={() => setMode('menu')}
          >
            חזרה
          </Button>
        </div>
      </Sheet>
    )
  }

  if (mode === 'no_show') {
    return (
      <Sheet open variant="center" title="סימון אי-הגעה" onClose={onClose}>
        <p className="text-sm text-muted">
          הלקוחה תסומן כאי-הגעה — ייחשב כשיעור שנוצל. אם אין חבילה פעילה,
          יירשם חיוב ממתין במסך "תשלומים" (אפשר לוותר עליו שם).
        </p>
        <div className="mt-5 flex gap-3">
          <Button
            variant="danger"
            fullWidth
            loading={acting}
            onClick={() => onAction('no_show')}
          >
            סימון אי-הגעה
          </Button>
          <Button
            variant="secondary"
            fullWidth
            disabled={acting}
            onClick={() => setMode('menu')}
          >
            חזרה
          </Button>
        </div>
      </Sheet>
    )
  }

  if (mode === 'admin_cancel') {
    return (
      <Sheet open variant="center" title="ביטול שיעור" onClose={onClose}>
        <p className="text-sm text-muted">
          השיעור יבוטל על ידי טל והמועד יתפנה להזמנה מחדש.
        </p>
        <div className="mt-5 flex gap-3">
          <Button
            variant="danger"
            fullWidth
            loading={acting}
            onClick={() => onAction('admin_cancel')}
          >
            ביטול השיעור
          </Button>
          <Button
            variant="secondary"
            fullWidth
            disabled={acting}
            onClick={() => setMode('menu')}
          >
            חזרה
          </Button>
        </div>
      </Sheet>
    )
  }

  const time = formatTimeRange(
    booking.start_time,
    booking.service?.duration_min ?? 50,
  )
  return (
    <Sheet
      open
      title={`${booking.client?.full_name ?? 'לקוחה'} · ${time}`}
      onClose={onClose}
    >
      <div className="space-y-1 pb-2">
        {(booking.client_address || booking.notes) && (
          <p className="mb-2 whitespace-pre-line rounded-2xl bg-surface px-4 py-3 text-sm text-ink">
            {[booking.client_address, booking.notes].filter(Boolean).join('\n')}
          </p>
        )}
        <ActionRow
          label="סימון כהושלם"
          loading={acting}
          onClick={() => setMode('complete')}
        />
        <ActionRow label="סימון אי-הגעה" onClick={() => setMode('no_show')} />
        <ActionRow
          label="ביטול שיעור"
          danger
          onClick={() => setMode('admin_cancel')}
        />
      </div>
    </Sheet>
  )
}

function ActionRow({
  label,
  onClick,
  danger,
  loading,
}: {
  label: string
  onClick: () => void
  danger?: boolean
  loading?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className={cn(
        'block w-full rounded-2xl px-4 py-3.5 text-right font-medium transition-colors disabled:opacity-50',
        danger ? 'text-danger hover:bg-danger/5' : 'text-ink hover:bg-surface',
      )}
    >
      {label}
    </button>
  )
}
