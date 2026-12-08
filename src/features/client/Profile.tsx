import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { NotificationsCard } from '@/components/NotificationsCard'
import { Button, Card, Input, Skeleton, useToast } from '@/components/ui'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { healthCurrent, israelToday } from '@/lib/time'
import type { HealthDeclaration } from '@/lib/types'

const PRIVACY_URL = 'https://www.talpilates.co.il/privacy-policy'

function formatHealthDate(iso: string): string {
  return new Intl.DateTimeFormat('he-IL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date(iso))
}

export function Profile() {
  const navigate = useNavigate()
  const toast = useToast()
  const { session, profile, refreshProfile, signOut } = useAuth()

  if (!profile || !session) {
    return (
      <AppShell>
        <div className="mx-auto w-full max-w-md space-y-3 px-5 py-8">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-40" />
          <Skeleton className="h-28" />
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <header>
          <h1 className="text-2xl font-extrabold text-ink">פרופיל</h1>
          <p className="mt-1 text-sm text-muted">הפרטים והחשבון שלך.</p>
        </header>

        <PersonalDetails
          userId={session.user.id}
          fullNameInit={profile.full_name}
          phoneInit={profile.phone}
          email={profile.email ?? session.user.email ?? ''}
          birthDateInit={profile.birth_date ?? ''}
          onSaved={refreshProfile}
          toastSuccess={() => toast.success('הפרטים נשמרו')}
          toastError={() => toast.error('שמירה נכשלה. אפשר לנסות שוב.')}
        />

        <NotificationsCard className="mt-6" />

        <EmailReminders
          userId={session.user.id}
          prefs={profile.notify_prefs ?? {}}
          onSaved={refreshProfile}
        />

        <HealthSection
          userId={session.user.id}
          declaredAt={profile.health_declared_at}
          declaration={profile.health_declaration}
          onSaved={refreshProfile}
          toastSuccess={() => toast.success('ההצהרה עודכנה')}
          toastError={() => toast.error('שמירה נכשלה. אפשר לנסות שוב.')}
        />

        {/* חשבון */}
        <Card className="mt-6 border border-line">
          <h2 className="font-bold text-ink">חשבון</h2>
          <div className="mt-3 space-y-3">
            <Button fullWidth onClick={() => navigate('/book')}>
              הזמנת שיעור
            </Button>
            <a
              href={PRIVACY_URL}
              target="_blank"
              rel="noreferrer"
              className="block rounded-2xl bg-surface px-4 py-3 text-center text-sm font-medium text-ink transition-colors hover:bg-line"
            >
              מדיניות פרטיות
            </a>
            <button
              onClick={() => signOut()}
              className="block w-full rounded-2xl px-4 py-3 text-center text-sm font-medium text-danger transition-colors hover:bg-bg"
            >
              התנתקות
            </button>
          </div>
        </Card>
      </div>
    </AppShell>
  )
}

// ---------------------------------------------------------------------------
// פרטים אישיים — שם + טלפון נערכים; אימייל לקריאה בלבד
// ---------------------------------------------------------------------------
function PersonalDetails({
  userId,
  fullNameInit,
  phoneInit,
  email,
  birthDateInit,
  onSaved,
  toastSuccess,
  toastError,
}: {
  userId: string
  fullNameInit: string
  phoneInit: string
  email: string
  birthDateInit: string
  onSaved: () => Promise<void>
  toastSuccess: () => void
  toastError: () => void
}) {
  const [fullName, setFullName] = useState(fullNameInit)
  const [phone, setPhone] = useState(phoneInit)
  const [birthDate, setBirthDate] = useState(birthDateInit)
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({})
  const [saving, setSaving] = useState(false)

  const dirty =
    fullName !== fullNameInit || phone !== phoneInit || birthDate !== birthDateInit

  async function save() {
    const next: typeof errors = {}
    if (fullName.trim().length < 2) next.name = 'נא להזין שם מלא'
    if (!/^0\d{8,9}$/.test(phone.replace(/[-\s]/g, '')))
      next.phone = 'מספר טלפון לא תקין'
    setErrors(next)
    if (Object.keys(next).length) return

    setSaving(true)
    // נשלחים רק שדות מותרים — לא role / internal_notes (מוגן גם ע"י trigger 0004)
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        phone: phone.replace(/[-\s]/g, ''),
        // רק כשהשתנה, כדי ששמירה רגילה לא תלויה בעמודה החדשה
        ...(birthDate !== birthDateInit && { birth_date: birthDate || null }),
      })
      .eq('id', userId)
    setSaving(false)
    if (error) {
      toastError()
      return
    }
    await onSaved()
    toastSuccess()
  }

  return (
    <Card className="mt-6 border border-line">
      <h2 className="font-bold text-ink">הפרטים שלי</h2>
      <div className="mt-3 space-y-4">
        <Input
          label="שם מלא"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={errors.name}
        />
        <Input
          label="טלפון"
          type="tel"
          inputMode="tel"
          dir="ltr"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          error={errors.phone}
        />
        <Input
          label="תאריך לידה (לא חובה)"
          type="date"
          min="1920-01-01"
          max={israelToday()}
          value={birthDate}
          onChange={(e) => setBirthDate(e.target.value)}
        />
        <Input
          label="אימייל"
          value={email}
          dir="ltr"
          readOnly
          disabled
          hint="האימייל מקושר לחשבון ולא ניתן לשינוי כאן."
          className="opacity-70"
        />
        <Button
          fullWidth
          size="lg"
          loading={saving}
          disabled={!dirty}
          onClick={save}
        >
          שמירת שינויים
        </Button>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// תזכורות במייל — אפשר לכבות
// ---------------------------------------------------------------------------
function EmailReminders({
  userId,
  prefs,
  onSaved,
}: {
  userId: string
  prefs: { push?: boolean; email?: boolean }
  onSaved: () => Promise<void>
}) {
  const toast = useToast()
  const [saving, setSaving] = useState(false)

  async function toggle(email: boolean) {
    setSaving(true)
    const { error } = await supabase
      .from('profiles')
      .update({ notify_prefs: { ...prefs, email } })
      .eq('id', userId)
    if (error) toast.error('שמירה נכשלה. אפשר לנסות שוב.')
    else {
      await onSaved()
      toast.success('נשמר')
    }
    setSaving(false)
  }

  return (
    <Card className="mt-6">
      <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium text-ink">
        תזכורות גם במייל
        <input
          type="checkbox"
          checked={prefs.email !== false}
          disabled={saving}
          onChange={(e) => void toggle(e.target.checked)}
          className="h-5 w-5 accent-[var(--color-accent)]"
        />
      </label>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// הצהרת בריאות — סטטוס + עדכון פשוט (צ'קבוקס + הערה אופציונלית)
// ---------------------------------------------------------------------------
function HealthSection({
  userId,
  declaredAt,
  declaration,
  onSaved,
  toastSuccess,
  toastError,
}: {
  userId: string
  declaredAt: string | null
  declaration: HealthDeclaration | null
  onSaved: () => Promise<void>
  toastSuccess: () => void
  toastError: () => void
}) {
  const [open, setOpen] = useState(false)
  const [conditions, setConditions] = useState(declaration?.conditions ?? '')
  const [approved, setApproved] = useState(false)
  const [saving, setSaving] = useState(false)

  async function save() {
    if (!approved) return
    setSaving(true)
    const next: HealthDeclaration = {
      conditions: conditions.trim() || undefined,
      approvedTerms: true,
    }
    const { error } = await supabase
      .from('profiles')
      .update({
        health_declaration: next,
        health_declared_at: new Date().toISOString(),
      })
      .eq('id', userId)
    setSaving(false)
    if (error) {
      toastError()
      return
    }
    await onSaved()
    toastSuccess()
    setApproved(false)
    setOpen(false)
  }

  return (
    <Card className="mt-6 border border-line">
      <h2 className="font-bold text-ink">הצהרת בריאות</h2>

      {declaredAt ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-ink">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-accent-soft text-accent">
            ✓
          </span>
          הצהרת הבריאות הושלמה · {formatHealthDate(declaredAt)}
        </p>
      ) : (
        <p className="mt-2 text-sm text-muted">טרם מולאה הצהרת בריאות.</p>
      )}

      {declaredAt && !healthCurrent(declaredAt) && (
        <p className="mt-2 text-sm font-semibold text-warn">עברה שנה, צריך לעדכן את ההצהרה.</p>
      )}
      <p className="mt-2 text-xs text-muted">הריון, פציעה או שינוי אחר? כדאי לעדכן.</p>

      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="mt-3 text-sm font-semibold text-accent hover:underline"
        >
          {declaredAt ? 'עדכון ההצהרה' : 'מילוי ההצהרה'}
        </button>
      )}

      {open && (
        <div className="mt-3 space-y-3 animate-slide-up">
          <div>
            <label className="block text-sm font-medium text-ink">
              מגבלות / פציעות / רקע רפואי{' '}
              <span className="font-normal text-muted">(לא חובה)</span>
            </label>
            <textarea
              value={conditions}
              onChange={(e) => setConditions(e.target.value)}
              rows={3}
              placeholder="למשל: כאבי גב תחתון, ניתוח ברך, הריון…"
              className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 text-[15px] text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </div>

          <label className="flex items-start gap-3 rounded-2xl bg-surface p-3">
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => setApproved(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-accent)]"
            />
            <span className="text-sm text-ink">
              ידוע לי שמצב בריאותי מאפשר פעילות גופנית, ואעדכן את טל על כל שינוי
              רלוונטי.
            </span>
          </label>

          <div className="flex gap-3">
            <Button fullWidth loading={saving} disabled={!approved} onClick={save}>
              שמירת ההצהרה
            </Button>
            <Button
              variant="secondary"
              fullWidth
              disabled={saving}
              onClick={() => {
                setOpen(false)
                setApproved(false)
              }}
            >
              ביטול
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
