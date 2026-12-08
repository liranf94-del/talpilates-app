import { IconForward } from '@/components/icons'
import { israelToday } from '@/lib/time'
import { useMemo, useState } from 'react'
import { AppShell } from '@/components/AppShell'
import {
  Button,
  Card,
  EmptyState,
  Input,
  Sheet,
  Skeleton,
  useToast,
} from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { useAdminClients } from '@/hooks/useAdminClients'
import type { ClientBooking, ClientRow } from '@/hooks/useAdminClients'
import { formatDateShort, formatTimeRange } from '@/lib/format'
import { BOOKING_STATUS_LABELS } from '@/lib/types'
import { cn } from '@/lib/cn'
import { ClientPackages } from './ClientPackages'
import { ClientProfessional, IntakeCard } from './ClientProfessional'

function waLink(phone: string): string {
  return `https://wa.me/972${phone.replace(/^0/, '').replace(/\D/g, '')}`
}

export function AdminClients() {
  const { clients, loading, error, reload } = useAdminClients()
  const [query, setQuery] = useState('')
  const [onlyUpcoming, setOnlyUpcoming] = useState(false)
  const [onlyMissingHealth, setOnlyMissingHealth] = useState(false)
  const [selected, setSelected] = useState<ClientRow | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (clients ?? []).filter((c) => {
      if (onlyUpcoming && !c.nextApproved) return false
      if (onlyMissingHealth && c.health_declared_at) return false
      if (!q) return true
      return (
        c.full_name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.email ?? '').toLowerCase().includes(q)
      )
    })
  }, [clients, query, onlyUpcoming, onlyMissingHealth])

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-8">
        <header>
          <p className="text-sm text-muted">לוח ניהול</p>
          <h1 className="text-2xl font-extrabold text-ink">לקוחות</h1>
        </header>

        <div className="mt-5">
          <Input
            placeholder="חיפוש לפי שם, טלפון או אימייל"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="mt-3 flex gap-2">
            <FilterChip
              active={onlyUpcoming}
              onClick={() => setOnlyUpcoming((v) => !v)}
            >
              עם שיעור קרוב
            </FilterChip>
            <FilterChip
              active={onlyMissingHealth}
              onClick={() => setOnlyMissingHealth((v) => !v)}
            >
              ללא הצהרת בריאות
            </FilterChip>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          {loading && [0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}

          {error && (
            <EmptyState
              icon="⚠️"
              title="לא הצלחנו לטעון את הלקוחות"
              description="יש לנסות שוב עוד רגע."
            />
          )}

          {clients && filtered.length === 0 && (
            <EmptyState
              icon="🔍"
              title={query || onlyUpcoming || onlyMissingHealth ? 'אין תוצאות' : 'אין עדיין לקוחות'}
              description={
                query || onlyUpcoming || onlyMissingHealth
                  ? 'אפשר לנקות את החיפוש או הסינון.'
                  : 'לקוחות יופיעו כאן אחרי ההרשמה הראשונה.'
              }
            />
          )}

          {filtered.map((c) => (
            <ClientListItem
              key={c.id}
              client={c}
              onClick={() => setSelected(c)}
            />
          ))}
        </div>
      </div>

      {selected && (
        <ClientDetailSheet
          client={selected}
          onClose={() => setSelected(null)}
          onSaved={reload}
        />
      )}
    </AppShell>
  )
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
        active
          ? 'border-accent bg-accent-soft text-accent'
          : 'border-line text-muted',
      )}
    >
      {children}
    </button>
  )
}

function ClientListItem({
  client,
  onClick,
}: {
  client: ClientRow
  onClick: () => void
}) {
  return (
    <Card
      interactive
      onClick={onClick}
      className="flex items-center justify-between gap-3 border border-line"
    >
      <div className="min-w-0">
        <div className="font-bold text-ink">{client.full_name}</div>
        <div className="text-sm text-muted" dir="ltr">
          {client.phone}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted">{client.bookingCount} שיעורים</span>
          {client.nextApproved && (
            <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent">
              הבא: {formatDateShort(client.nextApproved.date)}
            </span>
          )}
          {!client.health_declared_at && (
            <span className="rounded-full bg-bg px-2 py-0.5 font-medium text-danger">
              ללא הצהרה
            </span>
          )}
        </div>
      </div>
      <span aria-hidden className="shrink-0 text-muted">
        <IconForward size={16} />
      </span>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// גיליון פרטי לקוחה
// ---------------------------------------------------------------------------
function ClientDetailSheet({
  client,
  onClose,
  onSaved,
}: {
  client: ClientRow
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const toast = useToast()
  const [notes, setNotes] = useState(client.internal_notes ?? '')
  const [savingNotes, setSavingNotes] = useState(false)

  async function saveNotes() {
    setSavingNotes(true)
    // internal_notes — admin בלבד (RLS is_admin + trigger 0004 מתיר ל-admin)
    const { error } = await supabase
      .from('profiles')
      .update({ internal_notes: notes.trim() || null })
      .eq('id', client.id)
    setSavingNotes(false)
    if (error) {
      toast.error('שמירת ההערות נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success('ההערות נשמרו')
    await onSaved()
  }

  const groups = groupBookings(client.bookings)

  return (
    <Sheet open onClose={onClose} title={client.full_name}>
      <div className="space-y-5 pb-2">
        {/* קשר */}
        <div className="flex flex-wrap gap-2">
          <a
            href={`tel:${client.phone}`}
            className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent"
            dir="ltr"
          >
            📞 {client.phone}
          </a>
          <a
            href={waLink(client.phone)}
            target="_blank"
            rel="noreferrer"
            className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent"
          >
            וואטסאפ
          </a>
          {client.email && (
            <a
              href={`mailto:${client.email}`}
              className="rounded-full bg-surface px-3 py-1.5 text-sm font-medium text-ink"
              dir="ltr"
            >
              {client.email}
            </a>
          )}
        </div>

        {/* הצהרת בריאות */}
        <div className="rounded-2xl bg-surface p-3">
          <div className="text-sm font-semibold text-ink">הצהרת בריאות</div>
          {client.health_declared_at ? (
            <>
              <div className="mt-1 text-sm text-muted">
                הושלמה · {formatDateShort(client.health_declared_at)}
              </div>
              {client.health_declaration?.conditions && (
                <div className="mt-1 text-sm text-ink">
                  {client.health_declaration.conditions}
                </div>
              )}
            </>
          ) : (
            <div className="mt-1 text-sm text-danger">טרם מולאה</div>
          )}
        </div>

        <IntakeCard clientId={client.id} />

        {/* הערות פנימיות (admin בלבד) */}
        <div>
          <label className="block text-sm font-semibold text-ink">
            הערות פנימיות{' '}
            <span className="font-normal text-muted">(נראה לטל בלבד)</span>
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="הערות לשימוש פנימי…"
            className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 text-[15px] text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
          <Button
            className="mt-2"
            size="sm"
            loading={savingNotes}
            disabled={notes === (client.internal_notes ?? '')}
            onClick={saveNotes}
          >
            שמירת הערות
          </Button>
        </div>

        {/* חבילות / יתרת שיעורים */}
        <ClientPackages clientId={client.id} />

        <ClientProfessional clientId={client.id} />

        {/* היסטוריית הזמנות */}
        <div>
          <div className="mb-2 text-sm font-semibold text-ink">
            היסטוריית שיעורים
          </div>
          {client.bookings.length === 0 ? (
            <p className="text-sm text-muted">אין עדיין שיעורים.</p>
          ) : (
            <div className="space-y-4">
              {groups.map((g) => (
                <div key={g.title}>
                  <div className="mb-1 text-xs font-semibold text-muted">
                    {g.title}
                  </div>
                  <div className="space-y-1.5">
                    {g.items.map((bk) => (
                      <HistoryRow key={bk.id} booking={bk} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Sheet>
  )
}

function historyLabel(b: ClientBooking): { text: string; danger: boolean } {
  if (b.status === 'completed') return { text: 'הושלם', danger: false }
  if (b.status === 'no_show') return { text: 'אי-הגעה', danger: true }
  if (b.status === 'cancelled') {
    if (b.cancellation_type === 'rescheduled') return { text: 'הוזז למועד אחר', danger: false }
    if (b.cancellation_type === 'late')
      return { text: 'ביטול מאוחר — חיוב מלא', danger: true }
    if (b.cancellation_type === 'admin')
      return { text: 'בוטל על ידי טל', danger: false }
    return { text: 'בוטל ללא חיוב', danger: false }
  }
  return { text: BOOKING_STATUS_LABELS[b.status], danger: false }
}

function HistoryRow({ booking }: { booking: ClientBooking }) {
  const label = historyLabel(booking)
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2 text-sm">
      <span className="text-ink">
        {formatDateShort(booking.date)} ·{' '}
        {formatTimeRange(booking.start_time, booking.service?.duration_min ?? 50)}
      </span>
      <span
        className={cn(
          'shrink-0 text-xs',
          label.danger ? 'font-semibold text-danger' : 'text-muted',
        )}
      >
        {booking.service?.name ?? ''} · {label.text}
      </span>
    </div>
  )
}

function groupBookings(
  bookings: ClientBooking[],
): { title: string; items: ClientBooking[] }[] {
  const today = israelToday()
  const pending: ClientBooking[] = []
  const upcoming: ClientBooking[] = []
  const past: ClientBooking[] = []
  const closed: ClientBooking[] = []
  for (const b of bookings) {
    if (b.status === 'pending') pending.push(b)
    else if (b.status === 'approved' && b.date >= today) upcoming.push(b)
    else if (['approved', 'completed', 'no_show'].includes(b.status)) past.push(b)
    else closed.push(b)
  }
  return [
    { title: 'ממתינות', items: pending },
    { title: 'מאושרות / קרובות', items: upcoming },
    { title: 'שעברו', items: past },
    { title: 'נדחו / בוטלו', items: closed },
  ].filter((g) => g.items.length > 0)
}
