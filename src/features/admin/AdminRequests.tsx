import { useState } from 'react'
import { AppShell } from '@/components/AppShell'
import { BookingCardSkeleton, EmptyState, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { useAdminBookings } from '@/hooks/useAdminBookings'
import { BookingRequestCard } from './BookingRequestCard'

export function AdminRequests() {
  const toast = useToast()
  const { bookings, loading, error, reload } = useAdminBookings()
  const [decidingId, setDecidingId] = useState<string | null>(null)

  async function decide(id: string, decision: 'approved' | 'declined') {
    if (decidingId) return
    setDecidingId(id)
    const { data, error } = await supabase.functions.invoke('decide-booking', {
      body: { booking_id: id, decision },
    })
    setDecidingId(null)

    if (error || !data?.booking) {
      toast.error('הפעולה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success(decision === 'approved' ? 'השיעור אושר ✓' : 'הבקשה נדחתה')
    reload()
  }

  // שחרור ידני שקט: booking → expired + שחרור הסלוט. admin בלבד (RLS is_admin).
  // לא שולח מייל דחייה — לשחרור מועד תקוע בלי להודיע ללקוחה.
  async function expire(id: string, availabilityId: string | null) {
    if (decidingId) return
    setDecidingId(id)
    const { error } = await supabase
      .from('bookings')
      .update({ status: 'expired', expired_at: new Date().toISOString() })
      .eq('id', id)
      .eq('status', 'pending')
    if (!error && availabilityId) {
      await supabase
        .from('availability')
        .update({ status: 'open', hold_expires_at: null })
        .eq('id', availabilityId)
        .eq('status', 'held')
    }
    setDecidingId(null)
    if (error) {
      toast.error('הפעולה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success('המועד שוחרר')
    reload()
  }

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <header>
          <p className="text-sm text-muted">לוח ניהול</p>
          <h1 className="text-2xl font-extrabold text-ink">בקשות מיוחדות</h1>
          <p className="mt-1 text-sm text-muted">
            שיעורים שדורשים תיאום ידני (למשל שיקומי). שיעורים רגילים נקבעים מיד.
          </p>
        </header>

        <div className="mt-6 space-y-3">
          {loading && [0, 1].map((i) => <BookingCardSkeleton key={i} />)}

          {error && (
            <EmptyState
              icon="⚠️"
              title="לא הצלחנו לטעון את הבקשות"
              description="יש לנסות שוב עוד רגע."
            />
          )}

          {bookings && bookings.length === 0 && (
            <EmptyState
              icon="✨"
              title="אין בקשות מיוחדות"
              description="הכול מסודר. בקשות מיוחדות (כמו שיקומי) יופיעו כאן."
            />
          )}

          {bookings?.map((b) => (
            <BookingRequestCard
              key={b.id}
              booking={b}
              deciding={decidingId === b.id}
              onDecide={(decision) => decide(b.id, decision)}
              onExpire={() => expire(b.id, b.availability_id)}
            />
          ))}
        </div>
      </div>
    </AppShell>
  )
}
