import { AppShell } from '@/components/AppShell'
import { EmptyState } from '@/components/ui'

/** מסך placeholder לחלקים שעדיין בבנייה — שומר על תחושת אפליקציה שלמה. */
export function ComingSoon({ title }: { title: string }) {
  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <header>
          <h1 className="text-2xl font-extrabold text-ink">{title}</h1>
        </header>
        <div className="mt-8">
          <EmptyState
            icon="🌿"
            title="בקרוב"
            description="החלק הזה בבנייה ויתווסף לאפליקציה בהמשך."
          />
        </div>
      </div>
    </AppShell>
  )
}
