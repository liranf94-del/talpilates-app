import { useCallback, useEffect, useState } from 'react'
import { Button, Card, Input, Skeleton, useToast } from '@/components/ui'
import { formatRelative } from '@/lib/format'
import { supabase } from '@/lib/supabase'

interface Source {
  id: string
  label: string | null
  url: string
  last_synced_at: string | null
  last_error: string | null
}

function status(s: Source): { text: string; danger?: boolean } {
  const unsupported = s.last_error?.match(/^unsupported:(\d+)$/)
  if (unsupported) return { text: `${unsupported[1]} אירועים חוזרים לא נקראו עד הסוף`, danger: true }
  if (s.last_error) return { text: 'לא הצלחנו לקרוא את היומן. כדאי לבדוק את הקישור.', danger: true }
  if (s.last_synced_at) return { text: `מחובר ✓ · עודכן ${formatRelative(s.last_synced_at)}` }
  return { text: 'עוד לא סונכרן' }
}

/** יומני Google שהאירועים בהם סוגרים מועדים באפליקציה. */
export function BusyCalendarSettings() {
  const toast = useToast()
  const [sources, setSources] = useState<Source[] | null | undefined>(undefined)
  const [url, setUrl] = useState('')
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState<null | 'add' | 'sync'>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('calendar_sources')
      .select('id, label, url, last_synced_at, last_error')
      .order('created_at')
    setSources(error ? null : (data as Source[]))
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function sync() {
    setBusy('sync')
    const { data, error } = await supabase.functions.invoke<{ closed: number; reopened: number }>(
      'sync-calendar-busy',
    )
    setBusy(null)
    await load()
    if (error || !data) {
      toast.error('הסנכרון נכשל. אפשר לנסות שוב.')
      return
    }
    const parts = [
      data.closed ? `נסגרו ${data.closed} מועדים` : '',
      data.reopened ? `נפתחו ${data.reopened}` : '',
    ].filter(Boolean)
    toast.success(parts.length ? parts.join(' · ') : 'היומן מסונכרן, אין שינויים')
  }

  async function add() {
    const value = url.trim()
    if (!/^https:\/\/\S+$/.test(value)) {
      toast.error('צריך להדביק את הכתובת הסודית, שמתחילה ב־https://')
      return
    }
    setBusy('add')
    const { error } = await supabase
      .from('calendar_sources')
      .insert({ url: value, label: label.trim() || null })
    setBusy(null)
    if (error) {
      toast.error('השמירה נכשלה. אפשר לנסות שוב.')
      return
    }
    setUrl('')
    setLabel('')
    await sync()
  }

  async function remove(s: Source) {
    if (!window.confirm('להסיר את היומן? מועדים שנסגרו בגללו ייפתחו שוב.')) return
    const { error } = await supabase.from('calendar_sources').delete().eq('id', s.id)
    if (error) {
      toast.error('ההסרה נכשלה. אפשר לנסות שוב.')
      return
    }
    await sync()
  }

  return (
    <Card className="mt-4" title="זמנים תפוסים מ־Google Calendar">
      <p className="text-sm text-muted">
        אירוע ביומן שמסומן "עסוק" סוגר את המועדים שחופפים לו, כולל זמן הנסיעה. אירוע "פנוי" או של
        יום שלם לא סוגר. מתעדכן כל חצי שעה.
      </p>
      {sources === undefined ? (
        <Skeleton className="mt-3 h-24" />
      ) : sources === null ? (
        <p className="mt-3 text-sm text-danger">לא הצלחנו לטעון את ההגדרות.</p>
      ) : (
        <>
          {sources.map((s) => {
            const st = status(s)
            return (
              <div key={s.id} className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{s.label || 'יומן Google'}</div>
                  <div className={st.danger ? 'text-xs text-danger' : 'text-xs text-muted'}>{st.text}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void remove(s)}
                  className="shrink-0 rounded-full px-2 py-1 text-sm text-danger hover:bg-surface"
                >
                  הסרה
                </button>
              </div>
            )
          })}
          {sources.length > 0 && (
            <p className="mt-2 text-xs text-muted">הכתובת שמורה, ומוסתרת כאן כי היא סודית.</p>
          )}
          {sources.length > 0 && (
            <Button variant="secondary" fullWidth className="mt-3" loading={busy === 'sync'} onClick={() => void sync()}>
              סנכרון עכשיו
            </Button>
          )}
          <details className="mt-4 text-sm" open={sources.length === 0}>
            <summary className="cursor-pointer font-semibold">{sources.length ? 'הוספת יומן נוסף' : 'הוספת יומן'}</summary>
            <p className="mt-2 text-muted">
              ב־Google Calendar במחשב: הגדרות ← בוחרים את היומן ← "שילוב היומן" ← מעתיקים את "כתובת סודית
              בפורמט iCal". לא לשתף אותה עם אף אחד.
            </p>
            <div className="mt-3 space-y-3">
              <Input label="שם (לא חובה)" value={label} maxLength={50} onChange={(e) => setLabel(e.target.value)} />
              <Input
                label="כתובת סודית בפורמט iCal"
                type="url"
                dir="ltr"
                autoComplete="off"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
              <Button fullWidth loading={busy === 'add'} onClick={() => void add()}>
                הוספה וסנכרון
              </Button>
            </div>
          </details>
        </>
      )}
    </Card>
  )
}
