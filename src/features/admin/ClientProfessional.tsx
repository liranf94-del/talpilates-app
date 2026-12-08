import { useCallback, useEffect, useState } from 'react'
import { Button, Input, useToast } from '@/components/ui'
import { formatDateShort } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { addDays, israelToday } from '@/lib/time'
import { AddButton, Panel, Row } from './client/Panel'

interface Intake {
  goals: string | null
  injuries: string | null
  experience: string | null
}

function useIntake(clientId: string) {
  const [intake, setIntake] = useState<Intake | null>(null)
  useEffect(() => {
    let active = true
    setIntake(null)
    supabase
      .from('intake_answers')
      .select('goals, injuries, experience')
      .eq('client_id', clientId)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setIntake(data)
      })
    return () => {
      active = false
    }
  }, [clientId])
  if (!intake) return []
  return [
    ['מטרות', intake.goals],
    ['פציעות או מגבלות', intake.injuries],
    ['ניסיון קודם', intake.experience],
  ].filter(([, v]) => v) as [string, string][]
}

/** תשובות שאלון השיעור הראשון, בתוך פרטי שיעור ביומן. לא מציג כלום אם לא מולא. */
export function IntakeCard({ clientId }: { clientId: string }) {
  const rows = useIntake(clientId)
  if (rows.length === 0) return null
  return (
    <div className="mt-3 rounded-2xl bg-surface p-3 text-sm">
      <div className="font-semibold text-ink">שאלון היכרות</div>
      {rows.map(([label, value]) => (
        <p key={label} className="mt-1 whitespace-pre-line text-ink">
          <span className="text-muted">{label}: </span>
          {value}
        </p>
      ))}
    </div>
  )
}

/** אותו שאלון, כאזור בעמוד הלקוחה */
export function IntakePanel({ clientId }: { clientId: string }) {
  const rows = useIntake(clientId)
  return (
    <Panel title="שאלון היכרות">
      {rows.length === 0 ? (
        <p className="text-sm text-muted">לא מולא.</p>
      ) : (
        <dl className="space-y-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="whitespace-pre-line">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Panel>
  )
}

/** שמירה עם הודעה וטעינה מחדש */
function useSaver(load: () => Promise<void>) {
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  async function run(action: PromiseLike<{ error: unknown }>, success: string, after?: () => void) {
    setSaving(true)
    const { error } = await action
    setSaving(false)
    if (error) {
      toast.error('השמירה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success(success)
    after?.()
    await load()
  }
  return { saving, run }
}

const removeClass = 'shrink-0 py-1 text-xs font-semibold text-danger'

interface FollowUp {
  id: string
  due_date: string
  note: string | null
}

export function FollowUpsPanel({ clientId }: { clientId: string }) {
  const [items, setItems] = useState<FollowUp[]>([])
  const [adding, setAdding] = useState(false)
  const [due, setDue] = useState(addDays(israelToday(), 2))
  const [note, setNote] = useState('')
  const load = useCallback(async () => {
    const { data } = await supabase
      .from('follow_ups')
      .select('id, due_date, note')
      .eq('client_id', clientId)
      .is('done_at', null)
      .order('due_date')
    setItems((data as FollowUp[]) ?? [])
  }, [clientId])
  useEffect(() => {
    void load()
  }, [load])
  const { saving, run } = useSaver(load)

  return (
    <Panel title="תזכורות מעקב" action={!adding && <AddButton onClick={() => setAdding(true)} />}>
      {items.length === 0 && !adding && <p className="text-sm text-muted">אין תזכורות פתוחות.</p>}
      {items.map((f) => (
        <Row key={f.id}>
          <span className="min-w-0">
            <span className="num font-semibold">{formatDateShort(f.due_date)}</span>
            {f.note && <span className="text-muted"> · {f.note}</span>}
          </span>
          <button
            type="button"
            className={removeClass}
            onClick={() => run(supabase.from('follow_ups').delete().eq('id', f.id), 'התזכורת הוסרה')}
          >
            הסרה
          </button>
        </Row>
      ))}
      {adding && (
        <div className="mt-2 space-y-2 rounded-[var(--radius-btn)] bg-surface p-3">
          <Input label="להזכיר לי בתאריך" type="date" min={israelToday()} value={due} onChange={(e) => setDue(e.target.value)} />
          <Input
            label="על מה להזכיר"
            placeholder="למשל: לבדוק מה שלומה"
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              loading={saving}
              disabled={!due}
              onClick={() =>
                run(
                  supabase.from('follow_ups').insert({ client_id: clientId, due_date: due, note: note.trim() || null }),
                  'התזכורת נשמרה',
                  () => {
                    setNote('')
                    setAdding(false)
                  },
                )
              }
            >
              שמירה
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
              ביטול
            </Button>
          </div>
        </div>
      )}
    </Panel>
  )
}

interface Exercise {
  id: string
  title: string
  url: string
}

export function ExercisesPanel({ clientId }: { clientId: string }) {
  const [items, setItems] = useState<Exercise[]>([])
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const load = useCallback(async () => {
    const { data } = await supabase
      .from('home_exercises')
      .select('id, title, url')
      .eq('client_id', clientId)
      .order('created_at')
    setItems((data as Exercise[]) ?? [])
  }, [clientId])
  useEffect(() => {
    void load()
  }, [load])
  const { saving, run } = useSaver(load)
  const link = url.trim()
  const valid = title.trim() && /^https:\/\/\S+$/.test(link)

  return (
    <Panel title="תרגילים לבית" action={!adding && <AddButton onClick={() => setAdding(true)} />}>
      {items.length === 0 && !adding && (
        <p className="text-sm text-muted">אין תרגילים. מה שמוסיפים כאן מופיע אצל המתאמנת ב"תרגילים".</p>
      )}
      {items.map((x) => (
        <Row key={x.id}>
          <a href={x.url} target="_blank" rel="noreferrer" className="min-w-0 truncate font-semibold underline">
            {x.title}
          </a>
          <button
            type="button"
            className={removeClass}
            onClick={() => run(supabase.from('home_exercises').delete().eq('id', x.id), 'התרגיל הוסר')}
          >
            הסרה
          </button>
        </Row>
      ))}
      {adding && (
        <div className="mt-2 space-y-2 rounded-[var(--radius-btn)] bg-surface p-3">
          <Input label="שם התרגיל" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          <Input
            label="קישור לסרטון"
            placeholder="https://…"
            dir="ltr"
            inputMode="url"
            maxLength={500}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              loading={saving}
              disabled={!valid}
              onClick={() =>
                run(
                  supabase.from('home_exercises').insert({ client_id: clientId, title: title.trim(), url: link }),
                  'התרגיל נוסף',
                  () => {
                    setTitle('')
                    setUrl('')
                    setAdding(false)
                  },
                )
              }
            >
              הוספה
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
              ביטול
            </Button>
          </div>
        </div>
      )}
    </Panel>
  )
}

interface Note {
  id: string
  body: string
  created_at: string
  booking: { date: string } | null
}

/** סיכומי המפגשים (נכתבים ב"התקיים"), מהחדש לישן */
export function SessionNotesPanel({ clientId }: { clientId: string }) {
  const [notes, setNotes] = useState<Note[] | null>(null)
  useEffect(() => {
    let active = true
    supabase
      .from('session_notes')
      .select('id, body, created_at, booking:bookings(date)')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false })
      .limit(30)
      .then(({ data }) => {
        if (active) setNotes((data as unknown as Note[]) ?? [])
      })
    return () => {
      active = false
    }
  }, [clientId])

  return (
    <Panel title="מה עבדנו">
      {notes?.length === 0 && (
        <p className="text-sm text-muted">אין עדיין סיכומים. כותבים אותם כשמסמנים שיעור "התקיים".</p>
      )}
      <ol className="space-y-3">
        {notes?.map((n) => (
          <li key={n.id} className="border-r-2 border-line pr-3 text-sm">
            <div className="num text-xs text-muted">{formatDateShort(n.booking?.date ?? n.created_at)}</div>
            <div className="whitespace-pre-line">{n.body}</div>
          </li>
        ))}
      </ol>
    </Panel>
  )
}
