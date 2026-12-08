import { IconForward } from '@/components/icons'
import { useEffect, useState } from 'react'
import { AppShell } from '@/components/AppShell'
import { EmptyState, Skeleton } from '@/components/ui'
import { supabase } from '@/lib/supabase'

interface Exercise {
  id: string
  title: string
  url: string
}

export function Exercises() {
  const [items, setItems] = useState<Exercise[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    // RLS מחזיר רק את שלה
    supabase
      .from('home_exercises')
      .select('id, title, url')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setFailed(true)
        else setItems(data as Exercise[])
      })
  }, [])

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <h1 className="text-2xl font-extrabold text-ink">התרגילים שלי</h1>
        <p className="mt-1 text-sm text-muted">סרטונים שטל בחרה בשבילך.</p>

        <div className="mt-6 space-y-3">
          {!items && !failed && <Skeleton className="h-20" />}
          {failed && <EmptyState icon="⚠️" title="לא הצלחנו לטעון" description="יש לנסות שוב עוד רגע." />}
          {items?.length === 0 && (
            <EmptyState icon="🌿" title="אין עדיין תרגילים" description="כשטל תוסיף תרגיל, הוא יופיע כאן." />
          )}
          {items?.map((x) => (
            <a
              key={x.id}
              href={x.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-line bg-card px-4 py-4 text-sm font-bold text-ink"
            >
              <span className="min-w-0">{x.title}</span>
              <span aria-hidden className="shrink-0 text-accent"><IconForward size={16} /></span>
            </a>
          ))}
        </div>
      </div>
    </AppShell>
  )
}
