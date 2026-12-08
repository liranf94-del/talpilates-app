import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { IconForward } from '@/components/icons'
import { AppShell } from '@/components/AppShell'
import { EmptyState, Input, Skeleton } from '@/components/ui'
import { useAdminClients } from '@/hooks/useAdminClients'
import type { ClientRow } from '@/hooks/useAdminClients'
import { formatDateShort } from '@/lib/format'
import { cn } from '@/lib/cn'

export function AdminClients() {
  const { clients, loading, error } = useAdminClients()
  const [query, setQuery] = useState('')
  const [onlyUpcoming, setOnlyUpcoming] = useState(false)
  const [onlyMissingHealth, setOnlyMissingHealth] = useState(false)
  const navigate = useNavigate()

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
      <div className="mx-auto w-full max-w-md px-4 py-4 lg:max-w-3xl lg:px-6 lg:py-6">
        <header>
          <h1 className="text-[22px] font-extrabold">
            לקוחות
            {clients && <span className="num mr-2 text-sm font-normal text-muted">{clients.length}</span>}
          </h1>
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

        <div className="mt-4 space-y-3">
          {loading && [0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}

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

          {filtered.length > 0 && (
            <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
              {filtered.map((c) => (
                <ClientListItem key={c.id} client={c} onClick={() => navigate(`/admin/clients/${c.id}`)} />
              ))}
            </div>
          )}
        </div>
      </div>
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
          ? 'border-black bg-black text-white'
          : 'border-line text-muted',
      )}
    >
      {children}
    </button>
  )
}

function ClientListItem({ client, onClick }: { client: ClientRow; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[68px] w-full items-center gap-3 border-t border-line px-4 py-2.5 text-right first:border-t-0 hover:bg-surface/60"
    >
      <span
        aria-hidden
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface text-sm font-bold"
      >
        {client.full_name
          .split(' ')
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0])
          .join('')}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{client.full_name}</span>
        <span className="block truncate text-xs text-muted">
          <span dir="ltr" className="num">
            {client.phone}
          </span>
          {' · '}
          {client.bookingCount} שיעורים
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1 text-xs">
        {client.nextApproved && <span className="num">הבא: {formatDateShort(client.nextApproved.date)}</span>}
        {!client.health_declared_at && <span className="font-bold text-warn">אין הצהרה</span>}
      </span>
      <span aria-hidden className="shrink-0 text-muted">
        <IconForward size={16} />
      </span>
    </button>
  )
}
