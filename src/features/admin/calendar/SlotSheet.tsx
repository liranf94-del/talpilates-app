import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Sheet, useToast } from '@/components/ui'
import type { CalSlot } from '@/hooks/useAdminCalendar'
import { formatDateShort, formatHours } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { servicesText } from './servicesText'

/** מועד ביומן: סגירה או פתיחה מחדש. */
export function SlotSheet({
  slot,
  center,
  onDone,
  onClose,
}: {
  slot: CalSlot
  /** במחשב: דיאלוג במרכז */
  center?: boolean
  onDone: () => void
  onClose: () => void
}) {
  const toast = useToast()
  const navigate = useNavigate()
  const [saving, setSaving] = useState(false)
  const open = slot.status === 'open'

  async function toggle() {
    setSaving(true)
    const { error } = await supabase
      .from('availability')
      .update(open ? { status: 'blocked', calendar_busy: false } : { status: 'open' })
      .eq('id', slot.id)
      .eq('status', open ? 'open' : 'blocked')
    setSaving(false)
    if (error) {
      toast.error('השמירה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success(open ? 'המועד נסגר' : 'המועד נפתח')
    onDone()
    onClose()
  }

  return (
    <Sheet open variant={center ? 'center' : 'bottom'} onClose={onClose} title={`${formatDateShort(slot.date)} · ${formatHours(slot.start_time, slot.end_time)}`}>
      <p className="text-sm text-muted">
        {open
          ? `פנוי להזמנה · ${servicesText(slot.allowed_services)}`
          : slot.calendar_busy
            ? 'נסגר בגלל אירוע ביומן Google. ייפתח מעצמו כשהאירוע יימחק.'
            : 'המועד סגור ומתאמנות לא רואות אותו.'}
      </p>
      {!slot.calendar_busy && (
        <Button fullWidth variant={open ? 'secondary' : 'primary'} className="mt-4" loading={saving} onClick={() => void toggle()}>
          {open ? 'סגירת המועד' : 'פתיחת המועד'}
        </Button>
      )}
      <button
        type="button"
        onClick={() => navigate('/admin/availability')}
        className="mt-3 w-full py-2 text-sm font-semibold underline"
      >
        לניהול הזמינות
      </button>
    </Sheet>
  )
}
