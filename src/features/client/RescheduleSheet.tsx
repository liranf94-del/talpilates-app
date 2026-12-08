import { useState } from 'react'
import { Button, Sheet, useToast } from '@/components/ui'
import { DateTimeStep } from '@/features/booking/steps/DateTimeStep'
import { useAvailability } from '@/hooks/useAvailability'
import type { MyBooking } from '@/hooks/useMyBookings'
import { useSetting } from '@/hooks/useSetting'
import { isLateCancel } from '@/lib/cancellation'
import { normalizeILPhone, waHref } from '@/lib/contact'
import { formatDateLong } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { israelTimeMs } from '@/lib/time'
import type { Availability } from '@/lib/types'
import { WaitlistForm } from './Waitlist'

const when = (date: string, time: string) =>
  `${formatDateLong(date)} בשעה ${time.slice(0, 5)}`

/** החלפת מועד. הבדיקות וההחלפה עצמה ב-reschedule-booking. */
export function RescheduleSheet({
  booking,
  onDone,
  onClose,
}: {
  booking: MyBooking
  onDone: () => void
  onClose: () => void
}) {
  const toast = useToast()
  const business = useSetting<{ phone?: string }>('business')
  const talPhone = normalizeILPhone(business?.phone)
  const availability = useAvailability(booking.service?.slug)
  const [date, setDate] = useState<string>()
  const [slot, setSlot] = useState<Availability>()
  const [saving, setSaving] = useState(false)
  const [waitlist, setWaitlist] = useState(false)
  // פחות מ-24 שעות: חסום (אותו כלל כמו ביטול בחינם)
  const late = isLateCancel(booking)

  const upcoming = (availability.slots ?? []).filter(
    (s) => israelTimeMs(s.date, s.start_time) > Date.now(),
  )

  async function confirm() {
    if (!slot) return
    setSaving(true)
    const { data, error } = await supabase.functions.invoke('reschedule-booking', {
      body: { booking_id: booking.id, availability_id: slot.id },
    })
    setSaving(false)
    if (error || !data?.booking) {
      let code = ''
      try {
        code = (await (error as { context?: Response })?.context?.json())?.error ?? ''
      } catch {
        /* תקלת רשת — הודעה כללית */
      }
      toast.error(
        code === 'slot_taken'
          ? 'המועד הזה כבר נתפס. אפשר לבחור מועד אחר.'
          : code === 'too_late'
            ? 'נשארו פחות מ-24 שעות, אי אפשר להחליף מועד.'
            : 'ההחלפה נכשלה. אפשר לנסות שוב.',
      )
      // רענון: אולי המועד נתפס, או שההחלפה בוצעה והתשובה אבדה
      onDone()
      onClose()
      return
    }
    toast.success('המועד הוחלף ✓')
    onDone()
    onClose()
  }

  return (
    <Sheet open title="החלפת מועד" onClose={onClose}>
      <p className="mb-3 text-sm text-muted">
        השיעור הנוכחי: {when(booking.date, booking.start_time)}
      </p>

      {late ? (
        <>
          <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
            נשארו פחות מ-24 שעות לשיעור, ולכן אי אפשר להחליף מועד באפליקציה.
          </p>
          {talPhone && (
            <a
              href={waHref(talPhone, `היי טל, לגבי השיעור ב${when(booking.date, booking.start_time)}`)}
              target="_blank"
              rel="noreferrer"
              className="mt-4 block text-center text-sm font-semibold text-accent"
            >
              לכתוב לטל בוואטסאפ
            </a>
          )}
        </>
      ) : waitlist && booking.service ? (
        <WaitlistForm
          service={booking.service.slug}
          location={booking.location_mode}
          onDone={onClose}
        />
      ) : slot ? (
        <>
          <p className="rounded-2xl bg-accent-soft px-4 py-3 text-sm font-bold text-ink">
            המועד החדש: {when(slot.date, slot.start_time)}
          </p>
          <p className="mt-2 text-sm text-muted">בלי חיוב. המועד הקודם משתחרר.</p>
          <div className="mt-5 flex gap-3">
            <Button fullWidth loading={saving} onClick={confirm}>
              אישור החלפה
            </Button>
            <Button variant="secondary" fullWidth disabled={saving} onClick={() => setSlot(undefined)}>
              חזרה
            </Button>
          </div>
        </>
      ) : (
        <>
          <DateTimeStep
            availableDates={new Set(upcoming.map((s) => s.date))}
            slotsForDate={(d) => upcoming.filter((s) => s.date === d)}
            selectedDate={date}
            durationMin={booking.service?.duration_min ?? 50}
            loading={availability.loading}
            error={availability.error}
            onPickDate={setDate}
            onPickSlot={setSlot}
          />
          {booking.service && (
            <Button variant="ghost" fullWidth className="mt-4" onClick={() => setWaitlist(true)}>
              לא מצאת שעה? עדכנו אותי אם מתפנה
            </Button>
          )}
        </>
      )}
    </Sheet>
  )
}
