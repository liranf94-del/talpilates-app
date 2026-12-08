import { useCallback, useEffect, useState } from 'react'
import { Button, Input, useToast } from '@/components/ui'
import { formatDateShort } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { addDays, israelToday } from '@/lib/time'

interface Intake {
  goals: string | null
  injuries: string | null
  experience: string | null
}

/** תשובות שאלון השיעור הראשון. לא מציג כלום אם לא מולא. */
export function IntakeCard({ clientId }: { clientId: string }) {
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

  if (!intake) return null
  const rows = [
    ['מטרות', intake.goals],
    ['פציעות או מגבלות', intake.injuries],
    ['ניסיון קודם', intake.experience],
  ].filter(([, v]) => v)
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

interface FollowUp {
  id: string
  due_date: string
  note: string | null
}
interface Exercise {
  id: string
  title: string
  url: string
}
interface Note {
  id: string
  body: string
  created_at: string
  booking: { date: string } | null
}

/** בכרטיס הלקוחה: תזכורת מעקב, תרגילים לבית וציר סיכומי המפגשים. */
export function ClientProfessional({ clientId }: { clientId: string }) {
  const toast = useToast()
  const [followUps, setFollowUps] = useState<FollowUp[]>([])
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [due, setDue] = useState(addDays(israelToday(), 2))
  const [followNote, setFollowNote] = useState('')
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const [f, e, n] = await Promise.all([
      supabase.from('follow_ups').select('id, due_date, note')
        .eq('client_id', clientId).is('done_at', null).order('due_date'),
      supabase.from('home_exercises').select('id, title, url')
        .eq('client_id', clientId).order('created_at'),
      supabase.from('session_notes').select('id, body, created_at, booking:bookings(date)')
        .eq('client_id', clientId).order('created_at', { ascending: false }).limit(30),
    ])
    setFollowUps((f.data as FollowUp[]) ?? [])
    setExercises((e.data as Exercise[]) ?? [])
    setNotes((n.data as unknown as Note[]) ?? [])
  }, [clientId])

  useEffect(() => {
    void load()
  }, [load])

  async function run(
    action: PromiseLike<{ error: unknown }>,
    success: string,
    after?: () => void,
  ) {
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

  const link = url.trim()
  const validLink = /^https:\/\/\S+$/.test(link)
  const remove = 'shrink-0 py-1 text-xs font-semibold text-danger'
  const row = 'flex items-center justify-between gap-3 rounded-xl bg-surface px-3 py-2 text-sm'

  return (
    <>
      <div className="space-y-2">
        <div className="text-sm font-semibold text-ink">תזכורת מעקב</div>
        {followUps.map((f) => (
          <div key={f.id} className={row}>
            <span className="min-w-0 text-ink">
              {formatDateShort(f.due_date)}
              {f.note && ` · ${f.note}`}
            </span>
            <button
              type="button"
              className={remove}
              onClick={() => run(supabase.from('follow_ups').delete().eq('id', f.id), 'התזכורת הוסרה')}
            >
              הסרה
            </button>
          </div>
        ))}
        <Input label="להזכיר לי בתאריך" type="date" min={israelToday()} value={due} onChange={(e) => setDue(e.target.value)} />
        <Input aria-label="על מה להזכיר" placeholder="למשל: לבדוק מה שלומה" maxLength={300} value={followNote} onChange={(e) => setFollowNote(e.target.value)} />
        <Button
          size="sm"
          loading={saving}
          disabled={!due}
          onClick={() =>
            run(
              supabase.from('follow_ups').insert({ client_id: clientId, due_date: due, note: followNote.trim() || null }),
              'התזכורת נשמרה',
              () => setFollowNote(''),
            )
          }
        >
          הוספת תזכורת
        </Button>
      </div>

      <div className="space-y-2">
        <div className="text-sm font-semibold text-ink">תרגילים לבית</div>
        {exercises.map((x) => (
          <div key={x.id} className={row}>
            <a href={x.url} target="_blank" rel="noreferrer" className="min-w-0 truncate font-medium text-accent">
              {x.title}
            </a>
            <button
              type="button"
              className={remove}
              onClick={() => run(supabase.from('home_exercises').delete().eq('id', x.id), 'התרגיל הוסר')}
            >
              הסרה
            </button>
          </div>
        ))}
        <Input aria-label="שם התרגיל" placeholder="שם התרגיל" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        <Input aria-label="קישור לסרטון" placeholder="https://…" dir="ltr" inputMode="url" maxLength={500} value={url} onChange={(e) => setUrl(e.target.value)} />
        <Button
          size="sm"
          loading={saving}
          disabled={!title.trim() || !validLink}
          onClick={() =>
            run(
              supabase.from('home_exercises').insert({ client_id: clientId, title: title.trim(), url: link }),
              'התרגיל נוסף',
              () => {
                setTitle('')
                setUrl('')
              },
            )
          }
        >
          הוספת תרגיל
        </Button>
      </div>

      <div className="space-y-2">
        <div className="text-sm font-semibold text-ink">מה עבדנו</div>
        {notes.length === 0 && <p className="text-sm text-muted">אין עדיין סיכומי מפגש.</p>}
        {notes.map((n) => (
          <div key={n.id} className="rounded-xl bg-surface px-3 py-2 text-sm">
            <div className="text-xs text-muted">{formatDateShort(n.booking?.date ?? n.created_at)}</div>
            <div className="whitespace-pre-line text-ink">{n.body}</div>
          </div>
        ))}
      </div>
    </>
  )
}
