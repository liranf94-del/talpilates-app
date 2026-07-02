import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Button, Card, Skeleton } from '@/components/ui'
import { useAuth } from '@/hooks/useAuth'
import { useServices } from '@/hooks/useServices'
import { useMyPackage } from '@/hooks/usePackages'
import { useMyBookings } from '@/hooks/useMyBookings'
import { useActiveAnnouncements } from '@/hooks/useAnnouncements'
import { useSetting } from '@/hooks/useSetting'
import { AnnouncementCard } from '@/features/client/Messages'
import { normalizeILPhone, waHref } from '@/lib/contact'
import { formatPrice, formatDateLong, formatTimeRange } from '@/lib/format'
import { LOCATION_LABELS, SERVICE_META } from '@/lib/types'

/** ברכה לפי שעה בישראל — בית שמרגיש אישי, לא תפריט. */
function greeting(): { text: string; emoji: string } {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'Asia/Jerusalem',
    }).format(new Date()),
  )
  if (hour >= 5 && hour < 12) return { text: 'בוקר טוב', emoji: '☀️' }
  if (hour >= 12 && hour < 17) return { text: 'צהריים טובים', emoji: '🌤️' }
  if (hour >= 17 && hour < 22) return { text: 'ערב טוב', emoji: '🌙' }
  return { text: 'לילה טוב', emoji: '✨' }
}

function israelToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
  }).format(new Date())
}

export function HomeScreen() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const { services, loading } = useServices()
  const { totalRemaining } = useMyPackage()
  const { bookings } = useMyBookings()
  const { announcements } = useActiveAnnouncements()
  const business = useSetting<{ phone?: string }>('business')
  const talPhone = normalizeILPhone(business?.phone)
  const firstName = profile?.full_name?.split(' ')[0] ?? ''
  const hi = greeting()

  // השיעור הקרוב ביותר שעוד לא התקיים
  const today = israelToday()
  const nextLesson = (bookings ?? [])
    .filter((b) => b.status === 'approved' && b.date >= today)
    .sort((a, b) =>
      a.date === b.date
        ? a.start_time.localeCompare(b.start_time)
        : a.date.localeCompare(b.date),
    )[0]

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

        <header className="mt-7">
          <p className="text-sm text-muted">{hi.text},</p>
          <h1 className="text-2xl font-extrabold text-ink">
            {firstName} {hi.emoji}
          </h1>
        </header>

        {/* הודעות פעילות מטל — גלויות בעמוד הבית, לא רק במסך ההודעות */}
        {announcements && announcements.length > 0 && (
          <div className="mt-5 space-y-2 animate-fade-in">
            {announcements.map((a) => (
              <AnnouncementCard key={a.id} a={a} />
            ))}
          </div>
        )}

        {/* השיעור הבא — "מה שחשוב עכשיו" לפני כל דבר אחר */}
        {nextLesson && (
          <button
            onClick={() => navigate('/my')}
            className="mt-5 w-full rounded-[var(--radius-card)] border border-line border-r-4 border-r-accent bg-surface p-4 text-right shadow-soft transition-transform active:scale-[0.99] animate-fade-in"
          >
            <div className="text-xs font-semibold text-muted">
              השיעור הבא שלך
            </div>
            <div className="mt-1 font-bold text-ink">
              {nextLesson.service?.name ?? 'שיעור'}
            </div>
            <div className="mt-0.5 text-sm text-accent">
              {formatDateLong(nextLesson.date)} ·{' '}
              {formatTimeRange(
                nextLesson.start_time,
                nextLesson.service?.duration_min ?? 50,
              )}
            </div>
            <div className="mt-0.5 text-xs text-muted">
              {LOCATION_LABELS[nextLesson.location_mode] ?? ''}
            </div>
          </button>
        )}

      {/*
        Hero CTA — div ייעודי עם bg-accent בלבד (לא <Card>, שמביא bg-surface
        משלו שמנצח את ה-override כי cn() לא ממזג מחלקות Tailwind). טקסט לבן על
        טיל = ניגודיות גבוהה ונגישה.
      */}
      <div className="relative mt-5 overflow-hidden rounded-[var(--radius-card)] bg-accent p-5 text-white shadow-pop animate-slide-up">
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
            {nextLesson ? 'רוצה לקבוע עוד שיעור?' : 'רוצה לקבוע שיעור?'}
          </h2>
          <p className="mt-1.5 text-sm text-white/85">
            בוחרים סוג, תאריך ושעה — והשיעור נקבע. פחות מדקה.
          </p>
          <Button
            variant="onAccent"
            fullWidth
            size="lg"
            className="mt-4"
            onClick={() => navigate('/book')}
          >
            הזמנת שיעור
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
            🎟️ נותרו לך {totalRemaining} שיעורים בחבילה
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

        {/* יצירת קשר — שורה אישית וחמה בסוף הבית */}
        {talPhone && (
          <a
            href={waHref(talPhone, 'היי טל 🙂')}
            target="_blank"
            rel="noreferrer"
            className="mt-6 flex w-full items-center justify-between gap-3 rounded-2xl bg-accent-soft/70 px-4 py-3.5 text-right transition-transform active:scale-[0.99]"
          >
            <span className="text-sm font-semibold text-ink">
              💬 יש שאלה? לכתוב לטל בוואטסאפ
            </span>
            <span aria-hidden className="text-accent">
              ‹
            </span>
          </a>
        )}
      </div>
    </AppShell>
  )
}
