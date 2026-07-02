import { useState } from 'react'
import { AppShell } from '@/components/AppShell'
import { Button, EmptyState, Input, Sheet, Skeleton, useToast } from '@/components/ui'
import { useAdminAnnouncements } from '@/hooks/useAnnouncements'
import { useAuth } from '@/hooks/useAuth'
import type { Announcement } from '@/lib/types'
import { formatDateShort } from '@/lib/format'
import { cn } from '@/lib/cn'

function israelToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
  }).format(new Date())
}

type AnnStatus = 'live' | 'scheduled' | 'ended' | 'archived'

function statusOf(a: Announcement, today: string): AnnStatus {
  if (!a.active) return 'archived'
  if (today < a.starts_on) return 'scheduled'
  if (today > a.ends_on) return 'ended'
  return 'live'
}

const STATUS_META: Record<AnnStatus, { label: string; className: string }> = {
  live: { label: 'פעילה', className: 'bg-accent text-white' },
  scheduled: { label: 'מתוזמנת', className: 'bg-accent-soft text-accent' },
  ended: { label: 'הסתיימה', className: 'bg-bg text-muted' },
  archived: { label: 'בארכיון', className: 'bg-bg text-muted' },
}

export function AdminAnnouncements() {
  const { session } = useAuth()
  const { announcements, loading, create, update } = useAdminAnnouncements()
  const [editing, setEditing] = useState<Announcement | 'new' | null>(null)
  const toast = useToast()
  const today = israelToday()

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        {/* כותרת מלאה ברוחב — בלי כפתור בצד, כדי לא להתנגש בהמבורגר הקבוע */}
        <header>
          <p className="text-sm text-muted">לוח ניהול</p>
          <h1 className="text-2xl font-extrabold text-ink">הודעות</h1>
          <p className="mt-1 text-sm text-muted">
            הודעה פעילה מוצגת ללקוחות בעמוד הבית ובמסך ההודעות, ונעלמת מעצמה
            בסוף התקופה.
          </p>
        </header>

        {/* CTA ברוחב מלא מתחת להסבר; במצב ריק ה-EmptyState כבר מציע את הכפתור */}
        {(!announcements || announcements.length > 0) && (
          <Button fullWidth className="mt-5" onClick={() => setEditing('new')}>
            + הודעה חדשה
          </Button>
        )}

        {loading && (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        )}

        {announcements && announcements.length === 0 && (
          <div className="mt-10">
            <EmptyState
              icon="📣"
              title="עדיין אין הודעות"
              description={'חופשה? שינוי בלוח? שעות חדשות?\nכאן מפרסמים — והלקוחות רואות מיד.'}
              action={
                <Button onClick={() => setEditing('new')}>הודעה חדשה</Button>
              }
            />
          </div>
        )}

        <div className="mt-6 space-y-3">
          {announcements?.map((a) => {
            const st = statusOf(a, today)
            const meta = STATUS_META[st]
            return (
              <div
                key={a.id}
                className={cn(
                  'rounded-2xl border border-line bg-surface p-4',
                  (st === 'ended' || st === 'archived') && 'opacity-70',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-ink">{a.title}</div>
                    <div className="mt-0.5 text-xs text-muted">
                      {formatDateShort(a.starts_on)} – {formatDateShort(a.ends_on)}
                    </div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2.5 py-1 text-xs font-medium',
                      meta.className,
                    )}
                  >
                    {meta.label}
                  </span>
                </div>
                {a.body && (
                  <p className="mt-2 line-clamp-2 whitespace-pre-line text-sm text-ink/80">
                    {a.body}
                  </p>
                )}
                <div className="mt-3 flex gap-4 text-sm font-medium">
                  <button className="text-accent" onClick={() => setEditing(a)}>
                    עריכה
                  </button>
                  <button
                    className="text-muted"
                    onClick={async () => {
                      const { error } = await update(a.id, { active: !a.active })
                      if (error) toast.error('הפעולה נכשלה. אפשר לנסות שוב.')
                      else
                        toast.success(
                          a.active ? 'ההודעה הועברה לארכיון' : 'ההודעה שוחזרה',
                        )
                    }}
                  >
                    {a.active ? 'לארכיון' : 'שחזור'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {editing && (
        <EditSheet
          announcement={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (payload, id) => {
            const { error } = id
              ? await update(id, payload)
              : await create({ ...payload, created_by: session?.user.id ?? null })
            if (error) {
              toast.error(
                'לא ניתן לשמור את ההודעה כרגע. אפשר לבדוק שהחיבור תקין ולנסות שוב.',
              )
              return false
            }
            toast.success(id ? 'ההודעה עודכנה' : 'ההודעה פורסמה 📣')
            setEditing(null)
            return true
          }}
        />
      )}
    </AppShell>
  )
}

function EditSheet({
  announcement,
  onClose,
  onSave,
}: {
  announcement: Announcement | null
  onClose: () => void
  onSave: (
    payload: { title: string; body: string; starts_on: string; ends_on: string },
    id?: string,
  ) => Promise<boolean>
}) {
  const toast = useToast()
  const today = israelToday()
  const [title, setTitle] = useState(announcement?.title ?? '')
  const [body, setBody] = useState(announcement?.body ?? '')
  const [startsOn, setStartsOn] = useState(announcement?.starts_on ?? today)
  const [endsOn, setEndsOn] = useState(announcement?.ends_on ?? today)
  const [saving, setSaving] = useState(false)

  async function save() {
    if (!title.trim()) {
      toast.error('צריך כותרת להודעה.')
      return
    }
    if (!startsOn || !endsOn || endsOn < startsOn) {
      toast.error('תאריך הסיום צריך להיות אחרי תאריך ההתחלה.')
      return
    }
    setSaving(true)
    const ok = await onSave(
      { title: title.trim(), body: body.trim(), starts_on: startsOn, ends_on: endsOn },
      announcement?.id,
    )
    if (!ok) setSaving(false)
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={announcement ? 'עריכת הודעה' : 'הודעה חדשה'}
    >
      <div className="space-y-3 pb-2">
        <Input
          label="כותרת"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="למשל: אין שיעורים בין 19.9–7.10"
        />
        <div>
          <label className="mb-1 block text-sm font-medium text-ink">
            תוכן ההודעה
          </label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={4}
            placeholder="כמה מילים חמות על מה שחשוב לדעת…"
            className="w-full rounded-2xl border border-line bg-bg px-4 py-3 text-[15px] text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input
            type="date"
            label="מתאריך"
            dir="ltr"
            value={startsOn}
            onChange={(e) => setStartsOn(e.target.value)}
          />
          <Input
            type="date"
            label="עד תאריך"
            dir="ltr"
            value={endsOn}
            onChange={(e) => setEndsOn(e.target.value)}
          />
        </div>
        <p className="text-xs text-muted">
          ההודעה תוצג ללקוחות מ־"מתאריך" ותיעלם מעצמה אחרי "עד תאריך".
        </p>
        <div className="flex gap-3 pt-1">
          <Button fullWidth loading={saving} onClick={save}>
            {announcement ? 'שמירה' : 'פרסום ההודעה'}
          </Button>
          <Button variant="secondary" fullWidth disabled={saving} onClick={onClose}>
            ביטול
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
