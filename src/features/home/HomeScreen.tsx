import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { PushPrompt } from '@/components/PushPrompt'
import { Button, LessonPass, PunchCard, Skeleton, SlotChip } from '@/components/ui'
import { ArrivalSheet } from '@/features/client/ArrivalSheet'
import { CancelSheet } from '@/features/client/CancelSheet'
import { useActiveAnnouncements } from '@/hooks/useAnnouncements'
import { useAuth } from '@/hooks/useAuth'
import { useAvailability } from '@/hooks/useAvailability'
import { useMyBookings } from '@/hooks/useMyBookings'
import type { MyBooking } from '@/hooks/useMyBookings'
import { useMyPackage } from '@/hooks/usePackages'
import { useSetting } from '@/hooks/useSetting'
import { bookingLink } from '@/lib/bookingLink'
import { downloadLessonICS } from '@/lib/calendar'
import { freeCancelLabel, lessonStartMs } from '@/lib/cancellation'
import { normalizeILPhone, waHref } from '@/lib/contact'
import { formatDateLong } from '@/lib/format'
import { freezeText, openFreeze } from '@/lib/packages'
import { dayMonth, israelTimeMs, weekdayShort } from '@/lib/time'
import { LOCATION_LABELS } from '@/lib/types'
import type { BookingLocation, ServiceSlug } from '@/lib/types'

const dayLabel = (ymd: string) => `${weekdayShort(ymd)} ${dayMonth(ymd)}`

/** bookingLink מחזיר כתובת מלאה (לשיתוף); לניווט פנימי צריך רק את הנתיב. */
function bookingPath(service: ServiceSlug, location?: BookingLocation): string {
  const url = new URL(bookingLink(service, location))
  return url.pathname + url.search
}

export function HomeScreen() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const { bookings, loading, reload } = useMyBookings()
  const { activeCards, freezes } = useMyPackage()
  const { announcements } = useActiveAnnouncements()
  const business = useSetting<{ phone?: string }>('business')
  const talPhone = normalizeILPhone(business?.phone)
  const [openNote, setOpenNote] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<MyBooking | null>(null)
  const [arrival, setArrival] = useState(false)

  const byTime = [...(bookings ?? [])].sort((a, b) => lessonStartMs(a) - lessonStartMs(b))
  const next = byTime.find((b) => b.status === 'approved' && lessonStartMs(b) > Date.now())
  // "השיעור האחרון שלה" קובע את השירות והמיקום של השעות הפנויות
  const last = byTime.findLast((b) => ['approved', 'completed', 'no_show'].includes(b.status))

  const usable = activeCards.filter((c) => c.remaining > 0)
  const card = usable[0] ?? activeCards[0]
  const freeze = card && openFreeze(freezes, card.id)
  const nextCard =
    next &&
    usable.find(
      (c) =>
        (!c.service_slug || c.service_slug === next.service?.slug) &&
        (!c.location_mode || c.location_mode === next.location_mode),
    )

  const availability = useAvailability(last?.service?.slug)
  const slots = (availability.slots ?? [])
    .filter((s) => israelTimeMs(s.date, s.start_time) > Date.now())
    .slice(0, 8)

  const serviceName = next?.service?.name ?? 'שיעור פילאטיס'
  const secondary =
    'flex-1 rounded-[var(--radius-btn)] border border-line bg-card py-2.5 text-sm font-semibold text-ink'

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md space-y-5 px-5 py-6">
        <h1 className="sr-only">
          שלום, {profile?.full_name?.split(' ')[0] ?? ''}
        </h1>

        <PushPrompt />

        {announcements?.map((a) => (
          <button
            key={a.id}
            type="button"
            aria-expanded={openNote === a.id}
            onClick={() => setOpenNote(openNote === a.id ? null : a.id)}
            className="block w-full rounded-[var(--radius-btn)] bg-surface px-3.5 py-2.5 text-right text-sm text-ink"
          >
            <span className={openNote === a.id ? 'block font-bold' : 'block truncate'}>
              הודעה מטל: {a.title}
            </span>
            {openNote === a.id && a.body && (
              <span className="mt-1 block whitespace-pre-line text-muted">{a.body}</span>
            )}
          </button>
        ))}

        {loading && <Skeleton className="h-56" />}

        {next && (
          <div className="space-y-2">
            <LessonPass
              time={next.start_time.slice(0, 5)}
              day={dayLabel(next.date)}
              service={serviceName}
              session={
                nextCard
                  ? `מפגש ${nextCard.total - nextCard.remaining + 1} מתוך ${nextCard.total}`
                  : undefined
              }
              place={LOCATION_LABELS[next.location_mode] ?? ''}
              freeCancelUntil={freeCancelLabel(next)}
              // החלפת מועד אמיתית מגיעה בשלב 7; בינתיים הודעה לטל
              onReschedule={
                talPhone
                  ? () =>
                      window.open(
                        waHref(
                          talPhone,
                          `היי טל, אשמח להחליף את מועד השיעור ב${formatDateLong(next.date)} בשעה ${next.start_time.slice(0, 5)}`,
                        ),
                        '_blank',
                        'noopener',
                      )
                  : undefined
              }
              onCancel={() => setCancelling(next)}
            />
            <div className="flex gap-2">
              {next.location_mode !== 'client_home' && (
                <button type="button" className={secondary} onClick={() => setArrival(true)}>
                  ניווט והגעה
                </button>
              )}
              <button
                type="button"
                className={secondary}
                onClick={() =>
                  downloadLessonICS({
                    serviceName,
                    date: next.date,
                    startTime: next.start_time,
                    durationMin: next.service?.duration_min ?? 50,
                    location: LOCATION_LABELS[next.location_mode],
                  })
                }
              >
                הוספה ליומן
              </button>
            </div>
          </div>
        )}

        {card && (
          <PunchCard
            title={card.plan?.title ?? 'הכרטיסייה שלך'}
            validUntil={card.expires_at ? dayMonth(card.expires_at) : undefined}
            note={freeze ? freezeText(freeze) : undefined}
            total={card.total}
            remaining={card.remaining}
            onBook={
              card.remaining > 0
                ? () =>
                    navigate(
                      card.service_slug
                        ? bookingPath(card.service_slug, (card.location_mode ?? undefined) as BookingLocation | undefined)
                        : '/book',
                    )
                : undefined
            }
          />
        )}

        {last?.service && slots.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-bold text-ink">
              שעות פנויות קרובות · {last.service.name}{' '}
              {(LOCATION_LABELS[last.location_mode] ?? '').replace('אצל טל ', '')}
            </h2>
            <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
              {slots.map((s, i) => (
                <SlotChip
                  key={s.id}
                  day={dayLabel(s.date)}
                  time={s.start_time.slice(0, 5)}
                  primary={i === 0}
                  onClick={() =>
                    navigate(
                      `${bookingPath(last.service!.slug, last.location_mode)}&slot=${s.id}`,
                    )
                  }
                />
              ))}
            </div>
          </section>
        )}

        {!loading && (
          <Button fullWidth size="lg" variant={next || card ? 'secondary' : 'primary'} onClick={() => navigate('/book')}>
            הזמנת שיעור
          </Button>
        )}

        {talPhone && (
          <a
            href={waHref(talPhone, 'היי טל')}
            target="_blank"
            rel="noreferrer"
            className="block text-center text-sm font-semibold text-muted"
          >
            יש שאלה? לכתוב לטל בוואטסאפ
          </a>
        )}
      </div>

      {cancelling && (
        <CancelSheet booking={cancelling} onDone={reload} onClose={() => setCancelling(null)} />
      )}
      {arrival && next && (
        <ArrivalSheet location={next.location_mode} onClose={() => setArrival(false)} />
      )}
    </AppShell>
  )
}
