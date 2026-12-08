import { useState } from 'react'
import { Button, Sheet, useToast } from '@/components/ui'
import { isLateCancel } from '@/lib/cancellation'
import { supabase } from '@/lib/supabase'

/** גיליון ביטול, מודע למדיניות 24 שעות. הביטול עצמו ב-cancel-booking. */
export function CancelSheet({
  booking,
  onDone,
  onClose,
}: {
  booking: { id: string; date: string; start_time: string; status: string }
  onDone: () => void
  onClose: () => void
}) {
  const toast = useToast()
  const [canceling, setCanceling] = useState(false)
  const late = isLateCancel(booking)

  async function doCancel() {
    setCanceling(true)
    const { data, error } = await supabase.functions.invoke('cancel-booking', {
      body: { booking_id: booking.id },
    })
    setCanceling(false)
    onClose()
    if (error || !data?.booking) {
      toast.error('הביטול נכשל. אפשר לנסות שוב.')
      return
    }
    toast.success(
      data.booking.cancellation_type === 'late'
        ? 'השיעור בוטל (ביטול מאוחר)'
        : 'השיעור בוטל',
    )
    onDone()
  }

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
        <Button variant="danger" fullWidth loading={canceling} onClick={doCancel}>
          {late ? 'אני מבינה, לבטל את השיעור' : 'אישור ביטול'}
        </Button>
        <Button variant="secondary" fullWidth disabled={canceling} onClick={onClose}>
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
