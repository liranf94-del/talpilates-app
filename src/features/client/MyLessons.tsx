import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import {
  BookingCardSkeleton,
  Button,
  Card,
  EmptyState,
  Sheet,
  useToast,
} from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { useMyBookings } from '@/hooks/useMyBookings'
import type { MyBooking } from '@/hooks/useMyBookings'
import { formatDateLong, formatTimeRange } from '@/lib/format'
import { LOCATION_LABELS } from '@/lib/types'
import { cn } from '@/lib/cn'

/** מפת כתובות מאושרות לפי location_mode (מגיעה מ-Edge Function get-tal-address). */
type AddressMap = Record<string, string>

function israelToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
  }).format(new Date())
}

/** מתי מתקיים השיעור (זמן ישראל, +03:00 בקיץ) ושעות שנותרו עד תחילתו. */
function lessonStartMs(b: { date: string; start_time: string }): number {
  return new Date(`${b.date}T${b.start_time}+03:00`).getTime()
}
function hoursUntilLesson(b: { date: string; start_time: string }): number {
  return (lessonStartMs(b) - Date.now()) / 3_600_000
}
/** ניתן לבטל: שיעור מאושר/בקשה ממתינה שעדיין לא התקיים. */
function isCancellable(b: MyBooking): boolean {
  return (
    (b.status === 'approved' || b.status === 'pending') &&
    lessonStartMs(b) > Date.now()
  )
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  pending: { label: 'ממתין לאישור', className: 'bg-accent-soft text-accent' },
  approved: { label: 'אושר', className: 'bg-accent text-white' },
  declined: { label: 'נדחה', className: 'bg-bg text-muted' },
  expired: { label: 'פג תוקף', className: 'bg-bg text-muted' },
  cancelled: { label: 'בוטל', className: 'bg-bg text-muted' },
  completed: { label: 'הושלם', className: 'bg-accent-soft text-accent' },
  no_show: { label: 'אי-הגעה', className: 'bg-bg text-muted' },
}

export function MyLessons() {
  const navigate = useNavigate()
  const toast = useToast()
  const { bookings, loading, reload } = useMyBookings()
  const [addresses, setAddresses] = useState<AddressMap>({})
  const [cancelTarget, setCancelTarget] = useState<MyBooking | null>(null)
  const [canceling, setCanceling] = useState(false)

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
    const today = israelToday()
    const pending: MyBooking[] = []
    const approved: MyBooking[] = []
    const past: MyBooking[] = []
    const closed: MyBooking[] = []
    for (const b of bookings ?? []) {
      if (b.status === 'pending') pending.push(b)
      else if (b.status === 'approved' && b.date >= today) approved.push(b)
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

  async function doCancel() {
    if (!cancelTarget) return
    setCanceling(true)
    const { data, error } = await supabase.functions.invoke('cancel-booking', {
      body: { booking_id: cancelTarget.id },
    })
    setCanceling(false)
    setCancelTarget(null)
    if (error || !data?.booking) {
      toast.error('הביטול נכשל. אפשר לנסות שוב.')
      return
    }
    toast.success(
      data.booking.cancellation_type === 'late'
        ? 'השיעור בוטל (ביטול מאוחר)'
        : 'השיעור בוטל',
    )
    reload()
  }

  const empty = bookings && bookings.length === 0

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <header>
          <h1 className="text-2xl font-extrabold text-ink">השיעורים שלי</h1>
          <p className="mt-1 text-sm text-muted">
            הבקשות והשיעורים שלך, במקום אחד.
          </p>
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
              description="כאן יופיעו הבקשות והשיעורים שלך."
              action={
                <Button onClick={() => navigate('/book')}>קביעת שיעור</Button>
              }
            />
          </div>
        )}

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
                  onCancel={() => setCancelTarget(b)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      {cancelTarget && (
        <CancelSheet
          booking={cancelTarget}
          canceling={canceling}
          onConfirm={doCancel}
          onClose={() => setCancelTarget(null)}
        />
      )}
    </AppShell>
  )
}

// ---------------------------------------------------------------------------
// גיליון ביטול — מודע למדיניות 24 שעות
// ---------------------------------------------------------------------------
function CancelSheet({
  booking,
  canceling,
  onConfirm,
  onClose,
}: {
  booking: MyBooking
  canceling: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  // ביטול מאוחר רק לשיעור מאושר פחות מ-24ש' לפני (בקשה ממתינה = תמיד חינם)
  const late = booking.status === 'approved' && hoursUntilLesson(booking) < 24
  return (
    <Sheet open variant="center" title="ביטול שיעור" onClose={onClose}>
      {late ? (
        <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
          השיעור מתקיים בעוד פחות מ-24 שעות. לפי מדיניות הביטולים, ביטול בשלב זה
          יחויב במלוא עלות השיעור.
        </p>
      ) : (
        <p className="text-sm text-muted">
          ניתן לבטל את השיעור ללא חיוב, בהתאם למדיניות הביטולים.
        </p>
      )}

      <div className="mt-5 flex gap-3">
        <Button
          variant="danger"
          fullWidth
          loading={canceling}
          onClick={onConfirm}
        >
          {late ? 'אני מבינה, לבטל את השיעור' : 'אישור ביטול'}
        </Button>
        <Button
          variant="secondary"
          fullWidth
          disabled={canceling}
          onClick={onClose}
        >
          חזרה
        </Button>
      </div>

      <p className="mt-4 text-center text-xs text-muted">
        מדיניות ביטולים: ניתן לבטל עד 24 שעות לפני השיעור ללא חיוב. ביטול מאוחר
        יותר יחויב במלוא עלות השיעור.
      </p>
    </Sheet>
  )
}

function LessonCard({
  booking,
  addresses,
  onCancel,
}: {
  booking: MyBooking
  addresses: AddressMap
  onCancel: () => void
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
    <Card className="border border-line">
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
      {booking.notes && (
        <div className="mt-1 text-xs text-muted">הערה: {booking.notes}</div>
      )}

      {/* פירוט ביטול */}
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

      {isCancellable(booking) && (
        <button
          onClick={onCancel}
          className="mt-3 text-sm font-medium text-danger hover:underline"
        >
          ביטול שיעור
        </button>
      )}
    </Card>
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
