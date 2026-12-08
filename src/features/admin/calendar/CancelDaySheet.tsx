import { useEffect, useState } from 'react'
import { Button, Input, Sheet, Skeleton, useToast } from '@/components/ui'
import { bookingLink } from '@/lib/bookingLink'
import { normalizeILPhone, waHref } from '@/lib/contact'
import { formatDateLong, formatTime } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { israelTimeMs, israelToday } from '@/lib/time'
import type { BookingLocation, ServiceSlug } from '@/lib/types'

interface Affected {
  id: string
  start_time: string
  status: string
  client: { full_name: string } | null
}

interface Cancelled {
  booking_id: string
  name: string
  phone: string | null
  service_slug: ServiceSlug | null
  location_mode: BookingLocation
  time: string
  alternatives: string[]
}

function draft(c: Cancelled, date: string): string {
  const first = c.name.split(' ')[0]
  const options = c.alternatives.length
    ? `\nמועדים פנויים קרובים:\n${c.alternatives.map((a) => `• ${a}`).join('\n')}`
    : ''
  const link = c.service_slug ? `\nלבחירת מועד: ${bookingLink(c.service_slug, c.location_mode)}` : ''
  return `היי ${first}, נאלצתי לבטל את השיעור ב${formatDateLong(date)} בשעה ${c.time}. לא יהיה חיוב.${options}${link}`
}

/** ביטול יום שלם: בחירת יום וסיבה, תצוגת מי תתבטל, ואחרי הביטול טיוטות וואטסאפ. */
export function CancelDaySheet({
  initialDate,
  onDone,
  onClose,
}: {
  initialDate: string
  onDone: () => void
  onClose: () => void
}) {
  const toast = useToast()
  const today = israelToday()
  const [date, setDate] = useState(initialDate < today ? today : initialDate)
  const [reason, setReason] = useState('')
  const [preview, setPreview] = useState<{ date: string; rows: Affected[] | null } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [acting, setActing] = useState(false)
  const [result, setResult] = useState<Cancelled[] | null>(null)

  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today
  const current = preview?.date === date ? preview : null

  useEffect(() => {
    if (!validDate) return
    let active = true
    supabase
      .from('bookings')
      .select('id, start_time, status, client:profiles(full_name)')
      .eq('date', date)
      .in('status', ['approved', 'pending'])
      .order('start_time')
      .then(({ data, error }) => {
        if (!active) return
        const rows = error
          ? null
          : (data as unknown as Affected[]).filter((r) => israelTimeMs(date, r.start_time) > Date.now())
        setPreview({ date, rows })
      })
    return () => {
      active = false
    }
  }, [date, validDate, attempt])

  async function cancelDay() {
    setActing(true)
    const { data, error } = await supabase.functions.invoke<{ cancelled: Cancelled[] }>('admin-cancel-day', {
      body: { date, reason },
    })
    setActing(false)
    if (error || !data?.cancelled) {
      toast.error('לא התקבל אישור מהשרת. כדאי לבדוק ביומן לפני שמנסים שוב.')
      onDone()
      return
    }
    const n = data.cancelled.length
    toast.success(n === 0 ? 'היום נחסם' : n === 1 ? 'שיעור אחד בוטל' : `בוטלו ${n} שיעורים`)
    setResult(data.cancelled)
    onDone()
  }

  if (result) {
    return (
      <Sheet open variant="center" title={`${formatDateLong(date)} נחסם`} onClose={onClose}>
        {result.length === 0 ? (
          <p className="text-sm text-muted">לא היו שיעורים לבטל.</p>
        ) : (
          <>
            <p className="text-sm text-muted">אפשר לשלוח לכל אחת גם הודעת וואטסאפ. הטקסט ניתן לעריכה לפני השליחה.</p>
            <ul className="mt-3 space-y-2">
              {result.map((c) => {
                const phone = normalizeILPhone(c.phone)
                return (
                  <li key={c.booking_id} className="flex items-center gap-3 rounded-[var(--radius-btn)] border border-line bg-card p-3">
                    <span className="num text-sm">{c.time}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.name}</span>
                    {phone ? (
                      <a
                        href={waHref(phone, draft(c, date))}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-[var(--radius-btn)] bg-black px-3 py-2 text-sm font-semibold text-white"
                      >
                        וואטסאפ
                      </a>
                    ) : (
                      <span className="text-xs text-muted">אין טלפון</span>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}
        <Button fullWidth variant="secondary" className="mt-4" onClick={onClose}>
          סגירה
        </Button>
      </Sheet>
    )
  }

  const rows = current?.rows
  return (
    <Sheet open variant="center" title="ביטול יום שלם" onClose={onClose}>
      <div className="space-y-3">
        <Input label="תאריך" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
        <Input
          label="סיבה (תופיע במייל למתאמנות)"
          value={reason}
          maxLength={200}
          onChange={(e) => setReason(e.target.value)}
        />

        {!validDate ? (
          <p className="text-sm text-danger">יש לבחור תאריך מהיום והלאה.</p>
        ) : !current ? (
          <Skeleton className="h-16" />
        ) : !rows ? (
          <div className="text-sm text-danger">
            טעינת השיעורים נכשלה.{' '}
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => {
                setPreview(null)
                setAttempt((n) => n + 1)
              }}
            >
              ניסיון נוסף
            </button>
          </div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted">אין שיעורים ביום הזה. המועדים הפנויים ייחסמו.</p>
        ) : (
          <div className="text-sm">
            <p className="font-semibold">יבוטלו, בלי חיוב ובלי ניכוי:</p>
            <ul className="mt-1 space-y-1">
              {rows.map((r) => (
                <li key={r.id}>
                  <span className="num">{formatTime(r.start_time)}</span> {r.client?.full_name ?? 'לקוחה'}
                  {r.status === 'pending' && <span className="text-muted"> (בקשה ממתינה)</span>}
                </li>
              ))}
            </ul>
          </div>
        )}

        <Button fullWidth variant="danger" loading={acting} disabled={!validDate || !rows} onClick={cancelDay}>
          {rows?.length ? `ביטול היום (${rows.length})` : 'חסימת היום'}
        </Button>
      </div>
    </Sheet>
  )
}
