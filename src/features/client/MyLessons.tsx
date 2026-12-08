import { IconForward } from '@/components/icons'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { BookingCardSkeleton, Button, EmptyState, Sheet } from '@/components/ui'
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
import { weekdayShort } from '@/lib/time'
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
  const [showAll, setShowAll] = useState<Record<string, boolean>>({})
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
    // השרת מחזיר מהחדש לישן; קרובים ובקשות: מהקרוב לרחוק
    const soonFirst = (a: MyBooking, b: MyBooking) => lessonStartMs(a) - lessonStartMs(b)
    approved.sort(soonFirst)
    pending.sort(soonFirst)
    past.sort((a, b) => lessonStartMs(b) - lessonStartMs(a))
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

        {groups.map((group) => {
          const long = group.key === 'past' || group.key === 'closed'
          const open = showAll[group.key]
          const items = long && !open ? group.items.slice(0, HISTORY_SHOWN) : group.items
          return (
            <section key={group.key} className="mt-7">
              <h2 className="mb-2 text-sm font-semibold text-ink/70">
                {group.title}
                {group.items.length > 1 && <span className="font-normal text-muted"> ({group.items.length})</span>}
              </h2>
              <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
                {items.map((b) => (
                  <LessonRow
                    key={b.id}
                    booking={b}
                    showStatus={group.key !== 'approved'}
                    onOpen={() => setDetail(b)}
                  />
                ))}
                {long && group.items.length > HISTORY_SHOWN && (
                  <button
                    type="button"
                    onClick={() => setShowAll((s) => ({ ...s, [group.key]: !open }))}
                    className="w-full border-t border-line py-3 text-sm font-semibold text-accent"
                  >
                    {open ? 'הצגת פחות' : `הצגת כל ${group.items.length}`}
                  </button>
                )}
              </div>
            </section>
          )
        })}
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

const HISTORY_SHOWN = 5
const MONTH_SHORT = ['ינו׳', 'פבר׳', 'מרץ', 'אפר׳', 'מאי', 'יוני', 'יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳']

/** שורת שיעור: בלוק תאריך, שעה ומקום, וסטטוס כשהוא לא מובן מאליו. */
function LessonRow({
  booking,
  showStatus,
  onOpen,
}: {
  booking: MyBooking
  showStatus: boolean
  onOpen: () => void
}) {
  const badge = STATUS_BADGE[booking.status] ?? { label: booking.status, className: 'bg-bg text-muted' }
  const time = formatTimeRange(booking.start_time, booking.service?.duration_min ?? 50)
  const place = LOCATION_LABELS[booking.location_mode] ?? ''
  const faded = ['cancelled', 'declined', 'expired', 'no_show'].includes(booking.status)
  const note =
    booking.status === 'cancelled'
      ? booking.cancellation_type === 'late'
        ? 'ביטול מאוחר, מחויב'
        : booking.cancellation_type === 'admin'
          ? 'בוטל על ידי טל'
          : 'בוטל ללא חיוב'
      : null

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-start first:border-t-0 active:bg-surface"
    >
      <div
        className={cn(
          'grid w-12 shrink-0 place-items-center rounded-xl py-1.5 leading-tight',
          faded ? 'bg-bg text-muted' : 'bg-accent-soft text-accent',
        )}
      >
        <span className="text-[11px] font-semibold">{weekdayShort(booking.date)}</span>
        <span className="text-lg font-extrabold tabular-nums">{Number(booking.date.slice(8, 10))}</span>
        <span className="text-[11px]">{MONTH_SHORT[Number(booking.date.slice(5, 7)) - 1]}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div dir="ltr" className={cn('text-end font-bold tabular-nums', faded ? 'text-muted' : 'text-ink')}>
          {time}
        </div>
        <div className="truncate text-sm text-muted">
          {[booking.service?.name, place].filter(Boolean).join(', ')}
        </div>
        {note && (
          <div className={cn('text-xs', booking.cancellation_type === 'late' ? 'font-semibold text-danger' : 'text-muted')}>
            {note}
          </div>
        )}
      </div>
      {showStatus && !note && !(booking.status === 'approved' && lessonStartMs(booking) <= Date.now()) && (
        <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-medium', badge.className)}>{badge.label}</span>
      )}
      <span className="shrink-0 text-muted">
        <IconForward size={16} />
      </span>
    </button>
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

        <dl className="mt-3 overflow-hidden rounded-2xl border border-line">
          <DetailRow label="מתי" text={`${formatDateLong(booking.date)}, ${time}`} />
          {locationText && <DetailRow label="איפה" text={locationText} />}
          <DetailRow
            label="מחיר"
            text={
              deducted
                ? 'נוכה מהחבילה'
                : `${formatPrice(booking.amount)}${payment?.status === 'paid' ? ', שולם' : payment?.status === 'pending' ? ', לתשלום מול טל' : ''}`
            }
          />
          {booking.status === 'cancelled' &&
            booking.cancellation_type === 'late' &&
            booking.cancellation_fee_amount != null && (
              <DetailRow
                label="ביטול"
                text={`ביטול מאוחר, חיוב של ${formatPrice(booking.cancellation_fee_amount)}`}
                danger
              />
            )}
          {booking.notes && <DetailRow label="הערה" text={booking.notes} />}
        </dl>

        {isCancellable(booking) && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={onReschedule}>
              החלפת מועד
            </Button>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-full border border-danger/30 bg-bg py-2.5 text-sm font-semibold text-danger active:scale-[0.98]"
            >
              ביטול שיעור
            </button>
          </div>
        )}

        {arrival && (
          <ArrivalSheet location={booking.location_mode} onClose={() => setArrival(false)} />
        )}

        {upcomingApproved && (
          <div className="mt-3 flex gap-2">
            {booking.location_mode !== 'client_home' && (
              <button type="button" onClick={() => setArrival(true)} className={SMALL_ACTION}>
                ניווט והגעה
              </button>
            )}
            <button type="button" onClick={() => downloadLessonICS(calendarEvent)} className={SMALL_ACTION}>
              הוספה ליומן
            </button>
            <a href={googleCalendarUrl(calendarEvent)} target="_blank" rel="noreferrer" className={SMALL_ACTION}>
              Google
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

        {!isCancellable(booking) && (booking.status === 'approved' || booking.status === 'pending') && (
          <p className="mt-4 text-center text-xs text-muted">השיעור כבר התקיים, אי אפשר לבטל אותו.</p>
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
            יש שאלה על השיעור? לכתוב לטל בוואטסאפ
          </a>
        )}

        {upcomingApproved && (
          <p className="mt-4 text-center text-xs text-muted">
            ביטול עד 24 שעות לפני השיעור: בלי חיוב. פחות מזה: חיוב מלא.
          </p>
        )}
      </div>
    </Sheet>
  )
}

const SMALL_ACTION =
  'flex-1 rounded-full border border-line bg-bg px-3 py-2.5 text-center text-sm font-semibold text-ink active:scale-[0.98]'

function DetailRow({ label, text, danger }: { label: string; text: string; danger?: boolean }) {
  return (
    <div className="flex gap-3 border-t border-line px-4 py-2.5 text-sm first:border-t-0">
      <dt className="w-12 shrink-0 text-muted">{label}</dt>
      <dd className={cn('min-w-0', danger ? 'font-semibold text-danger' : 'text-ink')}>{text}</dd>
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
