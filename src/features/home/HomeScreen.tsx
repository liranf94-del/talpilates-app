import { Button, Card } from '@/components/ui'
import { useAuth } from '@/hooks/useAuth'
import { SERVICE_LABELS } from '@/lib/types'

/**
 * מסך בית זמני ל-Phase 0 — מאשר שהאימות + העיצוב עובדים.
 * זרימת ההזמנה המלאה (wizard) נבנית ב-Phase 1.
 */
export function HomeScreen() {
  const { profile, signOut } = useAuth()
  const firstName = profile?.full_name?.split(' ')[0] ?? ''

  return (
    <div className="mx-auto w-full max-w-md px-5 py-8">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted">שלום,</p>
          <h1 className="text-2xl font-extrabold text-ink">{firstName} 👋</h1>
        </div>
        <button
          onClick={() => signOut()}
          className="text-sm font-medium text-muted hover:text-ink"
        >
          התנתקות
        </button>
      </header>

      <Card className="mt-6 bg-accent text-accent-ink animate-slide-up">
        <h2 className="text-lg font-bold">מוכנה לקבוע שיעור?</h2>
        <p className="mt-1 text-sm opacity-90">
          בוחרים סוג, תאריך ושעה — ומשלמים. בפחות מדקה.
        </p>
        <Button
          variant="secondary"
          className="mt-4 bg-bg"
          disabled
          title="נבנה ב-Phase 1"
        >
          קביעת שיעור (בקרוב)
        </Button>
      </Card>

      <section className="mt-8 animate-fade-in">
        <h3 className="mb-3 text-sm font-semibold text-muted">השירותים</h3>
        <div className="space-y-3">
          {Object.entries(SERVICE_LABELS).map(([slug, name]) => (
            <Card key={slug} interactive className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                ✦
              </span>
              <span className="font-medium text-ink">{name}</span>
            </Card>
          ))}
        </div>
      </section>

      <p className="mt-10 text-center text-xs text-muted">
        טל פילאטיס · Phase 0 — התשתית עובדת ✅
      </p>
    </div>
  )
}
