import { IconForward } from '@/components/icons'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import {
  BookingCardSkeleton,
  Button,
  Card,
  EmptyState,
  Sheet,
} from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { lessonStartMs } from '@/lib/cancellation'
import { ArrivalSheet } from './ArrivalSheet'
import { CancelSheet } from './CancelSheet'
import { RescheduleSheet } from './RescheduleSheet'
import { WaitlistList } from './Waitlist'
import { useMyBookings } from '@/hooks/useMyBookings'
import type { MyBooking } from '@/hooks/useMyBookings'
import { useBookingPayment } from '@/hooks/usePayments'
import { useSetting } from '@/hooks/useSetting'
import { normalizeILPhone, waHref } from '@/lib/contact'
import { downloadLessonICS, googleCalendarUrl } from '@/lib/calendar'
import { formatDateLong, formatPrice, formatTimeRange } from '@/lib/format'
import { LOCATION_LABELS } from '@/lib/types'
import { cn } from '@/lib/cn'

/** מפת כתובות מאושרות לפי location_mode (מגיעה מ-Edge Function get-tal-address). */
type AddressMap = Record<string, string>

/** ניתן לבטל: שיעור מאושר/בקשה ממתינה שעדיין לא התקיים. */
function isCancellable(b: MyBooking): boolean {
  return (
    (b.status === 'approved' || b.status === 'pending') &&
    lessonStartMs(b) > Date.now()
  )
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  pending: { label: 'ממתין לתיאום', className: 'bg-accent-soft text-accent' },
  approved: { label: 'נקבע', className: 'bg-accent text-white' },
  declined: { label: 'נדחה', className: 'bg-bg text-muted' },
  expired: { label: 'פג תוקף', className: 'bg-bg text-muted' },
  cancelled: { label: 'בוטל', className: 'bg-bg text-muted' },
  completed: { label: 'הושלם', className: 'bg-accent-soft text-accent' },
  no_show: { label: 'אי-הגעה', className: 'bg-bg text-muted' },
}

export function MyLessons() {
  const navigate = useNavigate()
  const { bookings, loading, reload } = useMyBookings()
  const [addresses, setAddresses] = useState<AddressMap>({})
  const [detail, setDetail] = useState<MyBooking | null>(null)
  const [cancelTarget, setCancelTarget] = useState<MyBooking | null>(null)
  const [moveTarget, setMoveTarget] = useState<MyBooking | null>(null)
  const business = useSetting<{ phone?: string }>('business')
  const talPhone = normalizeILPhone(business?.phone)

  // חשיפת כתובת מדויקת רק לשיעורים מאושרים אצל טל — דרך נתיב שרת מאומת.
  useEffect(() => {
    const hasApprovedTal = (bookings ?? []).some(
      (b) =>
        b.status === 'approved' &&
        (b.location_mode === 'tal_oranit' ||
          b.location_mode === 'tal_kfar_yona'),
    )
    if (!hasApprovedTal) return
    let active = true
    supabase.functions.invoke('get-tal-address').then(({ data }) => {
      if (active && data?.addresses) setAddresses(data.addresses as AddressMap)
    })
    return () => {
      active = false
    }
  }, [bookings])

  const groups = useMemo(() => {
    const pending: MyBooking[] = []
    const approved: MyBooking[] = []
    const past: MyBooking[] = []
    const closed: MyBooking[] = []
    for (const b of bookings ?? []) {
      // שיעור שהוזז מופיע במועד החדש בלבד
      if (b.cancellation_type === 'rescheduled') continue
      if (b.status === 'pending') pending.push(b)
      // דיוק לרמת שעה (לא רק תאריך) — כדי ששיעור של היום שכבר התחיל לא
      // יופיע כ"קרוב" בזמן שגיליון הפרטים כבר לא מציע ביטול/יומן.
      else if (b.status === 'approved' && lessonStartMs(b) > Date.now())
        approved.push(b)
      else if (['approved', 'completed', 'no_show'].includes(b.status))
        past.push(b)
      else closed.push(b) // declined | expired | cancelled
    }
    // שיעורים קרובים הם הלב; "בקשות מיוחדות" (pending, כמו שיקומי) רק אם קיימות.
    return [
      { key: 'approved', title: 'שיעורים קרובים', items: approved },
      { key: 'pending', title: 'בקשות מיוחדות', items: pending },
      { key: 'past', title: 'היסטוריה', items: past },
      { key: 'closed', title: 'בוטלו', items: closed },
    ].filter((g) => g.items.length > 0)
  }, [bookings])

  const empty = bookings && bookings.length === 0

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <header>
          <h1 className="text-2xl font-extrabold text-ink">השיעורים שלי</h1>
          <p className="mt-1 text-sm text-muted">השיעורים שלך, במקום אחד.</p>
        </header>

        {loading && (
          <div className="mt-6 space-y-3">
            <BookingCardSkeleton />
            <BookingCardSkeleton />
          </div>
        )}

        {empty && (
          <div className="mt-10">
            <EmptyState
              icon="🌿"
              title="עדיין אין שיעורים"
              description="כאן יופיעו השיעורים שלך."
              action={
                <Button onClick={() => navigate('/book')}>הזמנת שיעור</Button>
              }
            />
          </div>
        )}

        <WaitlistList />

        {groups.map((group) => (
          <section key={group.key} className="mt-7">
            <h2 className="mb-2 text-sm font-semibold text-ink/70">
              {group.title}
            </h2>
            <div className="space-y-3">
              {group.items.map((b) => (
                <LessonCard
                  key={b.id}
                  booking={b}
                  addresses={addresses}
                  onOpen={() => setDetail(b)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      {detail && (
        <LessonDetailSheet
          booking={detail}
          addresses={addresses}
          talPhone={talPhone}
          onClose={() => setDetail(null)}
          onReschedule={() => {
            setMoveTarget(detail)
            setDetail(null)
          }}
          onCancel={() => {
            setCancelTarget(detail)
            setDetail(null)
          }}
        />
      )}

      {moveTarget && (
        <RescheduleSheet
          booking={moveTarget}
          onDone={reload}
          onClose={() => setMoveTarget(null)}
        />
      )}

      {cancelTarget && (
        <CancelSheet
          booking={cancelTarget}
          onDone={reload}
          onClose={() => setCancelTarget(null)}
        />
      )}
    </AppShell>
  )
}

function LessonCard({
  booking,
  addresses,
  onOpen,
}: {
  booking: MyBooking
  addresses: AddressMap
  onOpen: () => void
}) {
  const badge = STATUS_BADGE[booking.status] ?? {
    label: booking.status,
    className: 'bg-bg text-muted',
  }
  const time = formatTimeRange(
    booking.start_time,
    booking.service?.duration_min ?? 50,
  )
  const locationText = resolveLocation(booking, addresses)

  return (
    <Card
      interactive
      onClick={onOpen}
      className="border border-line text-right"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="font-bold text-ink">
          {booking.service?.name ?? 'שיעור'}
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full px-2.5 py-1 text-xs font-medium',
            badge.className,
          )}
        >
          {badge.label}
        </span>
      </div>

      <div className="mt-1 text-sm text-ink">{formatDateLong(booking.date)}</div>
      <div className="text-sm text-accent">{time}</div>
      {locationText && (
        <div className="mt-1 text-sm text-muted">{locationText}</div>
      )}

      {/* פירוט ביטול — בעדינות גם על הכרטיס */}
      {booking.status === 'cancelled' &&
        (booking.cancellation_type === 'late' ? (
          <div className="mt-2 rounded-xl bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
            ביטול מאוחר — לפי המדיניות, השיעור מחויב במלואו
          </div>
        ) : booking.cancellation_type === 'admin' ? (
          <div className="mt-2 text-xs text-muted">השיעור בוטל על ידי טל</div>
        ) : (
          <div className="mt-2 text-xs text-muted">בוטל ללא חיוב</div>
        ))}

      <div className="mt-2 flex items-center gap-0.5 text-xs font-medium text-accent">
        לפרטי השיעור
        <IconForward size={14} />
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// גיליון פרטי שיעור — כל מה שצריך לדעת על שיעור אחד, במקום אחד
// ---------------------------------------------------------------------------
function LessonDetailSheet({
  booking,
  addresses,
  talPhone,
  onClose,
  onCancel,
  onReschedule,
}: {
  booking: MyBooking
  addresses: AddressMap
  talPhone: string | null
  onClose: () => void
  onCancel: () => void
  onReschedule: () => void
}) {
  const badge = STATUS_BADGE[booking.status] ?? {
    label: booking.status,
    className: 'bg-bg text-muted',
  }
  const [usage, setUsage] = useState<{
    usage_type: string
    restored_at: string | null
  } | null>(null)
  const payment = useBookingPayment(booking.id)
  const [arrival, setArrival] = useState(false)

  // האם השיעור נוכה מחבילה (RLS מחזיר רק את של הלקוחה)
  useEffect(() => {
    let active = true
    supabase
      .from('punch_card_usages')
      .select('usage_type, restored_at')
      .eq('booking_id', booking.id)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setUsage(data)
      })
    return () => {
      active = false
    }
  }, [booking.id])

  const time = formatTimeRange(
    booking.start_time,
    booking.service?.duration_min ?? 50,
  )
  const locationText = resolveLocation(booking, addresses)
  const upcomingApproved =
    booking.status === 'approved' && lessonStartMs(booking) > Date.now()
  const deducted = usage && !usage.restored_at

  const calendarEvent = {
    serviceName: booking.service?.name ?? 'שיעור פילאטיס',
    date: booking.date,
    startTime: booking.start_time,
    durationMin: booking.service?.duration_min ?? 50,
    location: locationText,
    description: 'שיעור עם טל — טל פילאטיס',
  }

  return (
    <Sheet open onClose={onClose} title={booking.service?.name ?? 'שיעור'}>
      <div className="pb-2">
        <span
          className={cn(
            'inline-block rounded-full px-2.5 py-1 text-xs font-medium',
            badge.className,
          )}
        >
          {badge.label}
        </span>

        <div className="mt-3 space-y-2.5">
          <DetailRow icon="📅" text={formatDateLong(booking.date)} />
          <DetailRow icon="🕐" text={time} />
          {locationText && <DetailRow icon="📍" text={locationText} />}
          <DetailRow icon="💰" text={formatPrice(booking.amount)} />
          {deducted && (
            <DetailRow icon="🎟️" text="השיעור נוכה מהחבילה שלך" />
          )}
          {payment && payment.status === 'paid' && (
            <DetailRow icon="✅" text="שולם" />
          )}
          {payment && payment.status === 'pending' && (
            <DetailRow icon="💳" text="לתשלום מול טל" />
          )}
          {booking.status === 'cancelled' &&
            booking.cancellation_type === 'late' &&
            booking.cancellation_fee_amount != null && (
              <DetailRow
                icon="⚠️"
                text={`ביטול מאוחר — חיוב של ${formatPrice(booking.cancellation_fee_amount)}`}
                danger
              />
            )}
          {booking.notes && <DetailRow icon="📝" text={`הערה: ${booking.notes}`} />}
        </div>

        {upcomingApproved && booking.location_mode !== 'client_home' && (
          <Button variant="secondary" fullWidth className="mt-4" onClick={() => setArrival(true)}>
            ניווט והוראות הגעה
          </Button>
        )}
        {arrival && (
          <ArrivalSheet location={booking.location_mode} onClose={() => setArrival(false)} />
        )}

        {/* הוספה ליומן — רק לשיעור מאושר שעוד לא התקיים */}
        {upcomingApproved && (
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => downloadLessonICS(calendarEvent)}
              className="flex-1 rounded-full border border-accent/30 bg-bg px-4 py-2.5 text-center text-sm font-semibold text-accent transition-transform active:scale-[0.98]"
            >
              📅 הוספה ליומן
            </button>
            <a
              href={googleCalendarUrl(calendarEvent)}
              target="_blank"
              rel="noreferrer"
              className="flex-1 rounded-full border border-accent/30 bg-bg px-4 py-2.5 text-center text-sm font-semibold text-accent transition-transform active:scale-[0.98]"
            >
              Google Calendar
            </a>
          </div>
        )}

        {/* תשלום פתוח — CTA ליצירת קשר (בלי תשלום אונליין) */}
        {payment?.status === 'pending' && talPhone && (
          <div className="mt-4 rounded-2xl bg-accent-soft/70 p-4">
            <p className="text-sm text-muted">
              אפשר להסדיר את התשלום ישירות מול טל.
            </p>
            <a
              href={waHref(
                talPhone,
                `היי טל, ראיתי שיש לי תשלום פתוח באפליקציה על ${booking.service?.name ?? 'שיעור'} ב-${formatDateLong(booking.date)}. אשמח להסדיר את זה 🙂`,
              )}
              target="_blank"
              rel="noreferrer"
              className="mt-3 block w-full rounded-full bg-accent px-4 py-2.5 text-center text-sm font-semibold text-white transition-transform active:scale-[0.98]"
            >
              לתשלום מול טל
            </a>
          </div>
        )}

        {isCancellable(booking) && (
          <Button variant="secondary" fullWidth className="mt-4" onClick={onReschedule}>
            החלפת מועד
          </Button>
        )}

        {isCancellable(booking) ? (
          <button
            onClick={onCancel}
            className="mt-4 w-full rounded-full border border-danger/30 bg-bg py-2.5 text-sm font-semibold text-danger transition-transform active:scale-[0.98]"
          >
            ביטול שיעור
          </button>
        ) : (
          // שיעור מאושר/ממתין שכבר התחיל — מסבירים למה אין ביטול במקום להעלים
          (booking.status === 'approved' || booking.status === 'pending') && (
            <p className="mt-4 text-center text-xs text-muted">
              השיעור כבר התקיים — לא ניתן לבטל אותו.
            </p>
          )
        )}

        {talPhone && (
          <a
            href={waHref(
              talPhone,
              `היי טל, שאלה לגבי השיעור ב-${formatDateLong(booking.date)} 🙂`,
            )}
            target="_blank"
            rel="noreferrer"
            className="mt-3 block w-full rounded-2xl bg-accent-soft/70 px-4 py-3 text-center text-sm font-medium text-ink"
          >
            💬 יש שאלה על השיעור? לכתוב לטל
          </a>
        )}

        {upcomingApproved && (
          <p className="mt-4 text-center text-xs text-muted">
            מדיניות ביטולים: עד 24 שעות לפני השיעור — ללא חיוב. פחות מזה —
            חיוב מלא.
          </p>
        )}
      </div>
    </Sheet>
  )
}

function DetailRow({
  icon,
  text,
  danger,
}: {
  icon: string
  text: string
  danger?: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-2.5 text-sm',
        danger ? 'font-medium text-danger' : 'text-ink',
      )}
    >
      <span aria-hidden className="mt-0.5 text-base leading-none">
        {icon}
      </span>
      <span className="min-w-0">{text}</span>
    </div>
  )
}

/**
 * תווית מיקום + פרטיות: כתובת מדויקת של טל נחשפת רק אחרי אישור.
 * - 'אצלך בבית' → כתובת הלקוחה עצמה (שלה, תמיד מוצגת).
 * - מיקום של טל + מאושר → תווית + כתובת מהשרת (get-tal-address בלבד).
 * - ממתין → תווית בלבד (בלי כתובת מדויקת).
 * הכתובות לא נגישות ללקוח דרך settings — מגיעות רק מהנתיב המאומת.
 */
function resolveLocation(b: MyBooking, addresses: AddressMap): string {
  const label = LOCATION_LABELS[b.location_mode] ?? ''
  if (b.location_mode === 'client_home') {
    return b.client_address ? `${label} · ${b.client_address}` : label
  }
  if (b.status === 'approved') {
    const addr = addresses[b.location_mode]
    if (addr) return `${label} · ${addr}`
  }
  return label
}
