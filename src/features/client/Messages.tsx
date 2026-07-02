import { useEffect } from 'react'
import { AppShell } from '@/components/AppShell'
import { EmptyState, Skeleton } from '@/components/ui'
import { useActiveAnnouncements } from '@/hooks/useAnnouncements'
import type { Announcement } from '@/lib/types'
import { formatDateShort } from '@/lib/format'

/** מסך "הודעות" ללקוחה — הודעות פעילות בלבד (RLS מסנן לפי חלון תאריכים). */
export function Messages() {
  const { announcements, loading, markAllSeen } = useActiveAnnouncements()

  // כניסה למסך = ההודעות נקראו (מכבה את הנקודה על ההמבורגר)
  useEffect(() => {
    markAllSeen()
  }, [markAllSeen])

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <header>
          <h1 className="text-2xl font-extrabold text-ink">הודעות</h1>
          <p className="mt-1 text-sm text-muted">עדכונים חשובים מטל.</p>
        </header>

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
              title="אין הודעות כרגע"
              description="כשטל תפרסם עדכון — שינויים בלוח, חופשה או שעות חדשות — הוא יופיע כאן."
            />
          </div>
        )}

        <div className="mt-6 space-y-3">
          {announcements?.map((a) => <AnnouncementCard key={a.id} a={a} />)}
        </div>
      </div>
    </AppShell>
  )
}

export function AnnouncementCard({ a }: { a: Announcement }) {
  const sameDay = a.starts_on === a.ends_on
  return (
    <div className="rounded-[var(--radius-card)] border border-accent/20 bg-accent-soft/60 p-4">
      <div className="flex items-start gap-3">
        <span aria-hidden className="mt-0.5 text-xl">
          📣
        </span>
        <div className="min-w-0">
          <div className="font-bold text-ink">{a.title}</div>
          {a.body && (
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink/80">
              {a.body}
            </p>
          )}
          <div className="mt-2 text-xs text-muted">
            {sameDay
              ? formatDateShort(a.starts_on)
              : `${formatDateShort(a.starts_on)} – ${formatDateShort(a.ends_on)}`}
          </div>
        </div>
      </div>
    </div>
  )
}
