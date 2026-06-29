import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Button, Card, Skeleton } from '@/components/ui'
import { useAuth } from '@/hooks/useAuth'
import { useServices } from '@/hooks/useServices'
import { useMyPackage } from '@/hooks/usePackages'
import { formatPrice } from '@/lib/format'
import { SERVICE_META } from '@/lib/types'

export function HomeScreen() {
  const navigate = useNavigate()
  const { profile, signOut } = useAuth()
  const { services, loading } = useServices()
  const { totalRemaining } = useMyPackage()
  const firstName = profile?.full_name?.split(' ')[0] ?? ''

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        {/* לוגו האתר (wordmark) למעלה */}
        <div className="flex justify-center">
          <img
            src="/brand/tal-pilates-wordmark.png"
            alt="טל פילאטיס"
            className="h-12 w-auto"
          />
        </div>

        <header className="mt-7 flex items-center justify-between">
          <div>
            <p className="text-sm text-muted">שלום,</p>
            <h1 className="text-2xl font-extrabold text-ink">{firstName} 👋</h1>
          </div>
          <button
            onClick={() => signOut()}
            className="rounded-full px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:bg-surface hover:text-ink"
          >
            התנתקות
          </button>
        </header>

      {/*
        Hero CTA — div ייעודי עם bg-accent בלבד (לא <Card>, שמביא bg-surface
        משלו שמנצח את ה-override כי cn() לא ממזג מחלקות Tailwind). טקסט לבן על
        טיל = ניגודיות גבוהה ונגישה.
      */}
      <div className="relative mt-6 overflow-hidden rounded-[var(--radius-card)] bg-accent p-5 text-white shadow-pop animate-slide-up">
        <span
          aria-hidden
          className="pointer-events-none absolute -top-12 -left-10 h-36 w-36 rounded-full bg-white/15 blur-2xl"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-14 -left-4 h-32 w-32 rounded-full bg-black/10 blur-2xl"
        />
        <div className="relative">
          <h2 className="text-xl font-extrabold leading-tight text-white">
            רוצה לקבוע שיעור?
          </h2>
          <p className="mt-1.5 text-sm text-white/85">
            בוחרים סוג, תאריך ושעה — ומשלמים. בפחות מדקה.
          </p>
          <Button
            variant="onAccent"
            fullWidth
            size="lg"
            className="mt-4"
            onClick={() => navigate('/book')}
          >
            קביעת שיעור
            <span aria-hidden>←</span>
          </Button>
        </div>
      </div>

      {totalRemaining > 0 && (
        <button
          onClick={() => navigate('/package')}
          className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-right transition-transform active:scale-[0.99]"
        >
          <span className="text-sm font-semibold text-ink">
            🎟️ נותרו לך {totalRemaining} שיעורים בכרטיסייה
          </span>
          <span aria-hidden className="text-muted">
            ‹
          </span>
        </button>
      )}

      <section className="mt-8 animate-fade-in">
        <h3 className="mb-3 text-sm font-semibold text-ink/70">השירותים של טל</h3>
        <div className="space-y-3">
          {loading &&
            [0, 1, 2].map((i) => <Skeleton key={i} className="h-[4.5rem]" />)}

          {services?.map((s) => (
            <Card
              key={s.id}
              interactive
              onClick={() => navigate(`/book?service=${s.slug}`)}
              className="flex items-center gap-3 border border-line"
            >
              <span className="text-2xl" aria-hidden>
                {SERVICE_META[s.slug]?.icon}
              </span>
              <span className="flex-1">
                <span className="block font-semibold text-ink">{s.name}</span>
                <span className="block text-xs text-muted">
                  {SERVICE_META[s.slug]?.tagline}
                </span>
              </span>
              <span className="text-sm font-bold text-accent">
                {formatPrice(s.base_price)}
              </span>
            </Card>
          ))}
        </div>
        </section>
      </div>
    </AppShell>
  )
}
