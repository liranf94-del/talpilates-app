import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button, Input, useToast } from '@/components/ui'
import { Logo } from '@/components/Brand'
import { useAuth } from '@/hooks/useAuth'
import { isSupabaseConfigured } from '@/lib/supabase'
import { safeNext, saveNext } from '@/lib/authNext'

export function LoginScreen({ admin = false }: { admin?: boolean }) {
  const [params] = useSearchParams()
  const next = safeNext(params.get('next')) ?? (admin ? '/admin' : null)
  const { signInWithEmail, signInWithGoogle } = useAuth()
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleEmail(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim()) return
    setSending(true)
    saveNext(next)
    const { error } = await signInWithEmail(email.trim())
    setSending(false)
    if (error) {
      toast.error('שליחת הקישור נכשלה. יש לנסות שוב.')
    } else {
      setSent(true)
    }
  }

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center px-6 py-10">
      <div className="mb-8 text-center animate-fade-in">
        <Logo size={80} className="mx-auto mb-4" />
        <h1 className="text-2xl font-extrabold text-ink">טל פילאטיס</h1>
        <p className="mt-1 text-sm text-muted">
          {admin ? 'כניסה לניהול' : 'הזמנת שיעור פרטי — מהר, מהנייד.'}
        </p>
      </div>

      {!isSupabaseConfigured && (
        <div className="mb-4 rounded-2xl bg-surface px-4 py-3 text-xs text-muted">
          סביבת פיתוח: חסרים מפתחות Supabase. יש למלא את <code>.env.local</code>{' '}
          כדי להתחבר.
        </div>
      )}

      {sent ? (
        <div className="rounded-[var(--radius-card)] border border-line bg-card p-6 text-center animate-slide-up">
          <h2 className="text-lg font-bold text-ink">הקישור בדרך</h2>
          <p className="mt-2 text-sm text-muted">
            שלחנו קישור כניסה אל{' '}
            <strong className="text-ink">{email}</strong>. לוחצים עליו כדי
            להיכנס.
          </p>
          <button
            className="mt-4 text-sm font-medium text-accent"
            onClick={() => setSent(false)}
          >
            כתובת אחרת
          </button>
        </div>
      ) : (
        <div className="space-y-4 animate-slide-up">
          <form onSubmit={handleEmail} className="space-y-3">
            <Input
              type="email"
              inputMode="email"
              autoComplete="email"
              dir="ltr"
              placeholder="you@email.com"
              label="כתובת מייל"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Button
              type="submit"
              fullWidth
              size="lg"
              loading={sending}
              disabled={!isSupabaseConfigured}
            >
              שליחת קישור כניסה
            </Button>
          </form>

          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-line" />
            או
            <span className="h-px flex-1 bg-line" />
          </div>

          <Button
            variant="secondary"
            fullWidth
            size="lg"
            disabled={!isSupabaseConfigured}
            onClick={() => {
              saveNext(next)
              signInWithGoogle()
            }}
          >
            <GoogleIcon />
            המשך עם Google
          </Button>
        </div>
      )}

      <Link
        to={admin ? '/login' : '/admin/login'}
        className="mt-6 text-center text-sm font-semibold underline"
      >
        {admin ? 'כניסה למתאמנות' : 'כניסה לניהול'}
      </Link>

      <p className="mt-4 text-center text-xs text-muted">
        המשך התהליך מהווה הסכמה ל
        <a
          href="https://www.talpilates.co.il"
          className="underline"
          target="_blank"
          rel="noreferrer"
        >
          תנאי השימוש
        </a>{' '}
        ול
        <a
          href="https://www.talpilates.co.il/privacy-policy"
          className="underline"
          target="_blank"
          rel="noreferrer"
        >
          מדיניות הפרטיות
        </a>
        .
      </p>
    </div>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.99.66-2.25 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.05l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38Z"
      />
    </svg>
  )
}
