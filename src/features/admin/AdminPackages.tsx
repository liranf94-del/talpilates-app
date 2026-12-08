import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Page, PageHeader } from '@/components/Page'
import { Button, Card, Sheet, Skeleton, useToast } from '@/components/ui'
import { useAdminPackagesOverview } from '@/hooks/useAdminPackages'
import type { OverviewCard } from '@/hooks/useAdminPackages'
import { useAuth } from '@/hooks/useAuth'
import { usePlans } from '@/hooks/usePackages'
import { usePendingPlanRequestCount } from '@/hooks/usePlanRequests'
import { cn } from '@/lib/cn'
import { cardState, freezeText, openFreeze, unusedText } from '@/lib/packages'
import { supabase } from '@/lib/supabase'
import { dayMonth } from '@/lib/time'
import { AddForm, ClientPackages } from './ClientPackages'
import { PlanRequestsTab } from './PlanRequestsTab'

const TABS = [
  { key: 'pending', label: 'ממתינות לאישור' },
  { key: 'active', label: 'פעילות' },
  { key: 'ended', label: 'הסתיימו' },
] as const

export function AdminPackages() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t.key === params.get('tab'))?.key ?? 'active'
  const { cards, freezes, failed, loading, reload } = useAdminPackagesOverview()
  const [selected, setSelected] = useState<OverviewCard | null>(null)
  const [assigning, setAssigning] = useState(false)
  // נטען מחדש אחרי הכרעה (key) כדי שהמונה יתעדכן
  const [decisions, setDecisions] = useState(0)

  const list = (cards ?? []).filter((c) => (cardState(c) === 'active') === (tab === 'active'))
  // בהסתיימו: קודם מה שפג לאחרונה
  if (tab === 'ended') list.reverse()

  return (
    <AppShell>
      <Page>
        <PageHeader
          title="חבילות"
          subtitle="כרטיסיות ומנויים של הלקוחות"
          action={
            <Button size="sm" onClick={() => setAssigning(true)}>
              הקצאת חבילה
            </Button>
          }
        />

        <div role="tablist" className="grid grid-cols-3 lg:max-w-md gap-1 rounded-full border border-line bg-card p-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setParams({ tab: t.key }, { replace: true })}
              className={cn(
                'rounded-full py-2 text-[13px] font-semibold',
                tab === t.key ? 'bg-black text-white' : 'text-muted',
              )}
            >
              {t.label}
              {t.key === 'pending' && <PendingCount key={decisions} />}
            </button>
          ))}
        </div>

        <div className="mt-4">
          {tab === 'pending' ? (
            <PlanRequestsTab
              onDecided={() => {
                setDecisions((n) => n + 1)
                void reload()
              }}
            />
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {loading && [0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}
              {failed && <p className="text-sm text-danger">לא הצלחנו לטעון את החבילות.</p>}
              {!loading && !failed && list.length === 0 && (
                <p className="text-sm text-muted">
                  {tab === 'active' ? 'אין חבילות פעילות.' : 'אין חבילות שהסתיימו.'}
                </p>
              )}
              {list.map((c) => {
                const state = cardState(c)
                const freeze = openFreeze(freezes, c.id)
                return (
                  <Card
                    key={c.id}
                    interactive
                    onClick={() => setSelected(c)}
                    className="flex items-center justify-between gap-3 text-right"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-ink">{c.client?.full_name ?? 'לקוחה'}</div>
                      <div className="text-xs text-muted">
                        {c.plan?.title ?? 'חבילה'}
                        {c.expires_at && ` · עד ${dayMonth(c.expires_at)}`}
                      </div>
                      {state === 'expired' && (
                        <div className="text-xs font-semibold text-warn">
                          פג תוקף · {unusedText(c.remaining)}
                        </div>
                      )}
                      {state === 'used_up' && <div className="text-xs text-muted">נוצלה</div>}
                      {state === 'cancelled' && <div className="text-xs text-muted">בוטלה</div>}
                      {state === 'active' && freeze && (
                        <div className="text-xs font-semibold text-accent">{freezeText(freeze)}</div>
                      )}
                    </div>
                    <div className="num shrink-0 text-left">
                      <span className="text-xl text-accent">{c.remaining}</span>
                      <span className="text-xs text-muted">/{c.total}</span>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      </Page>

      {selected && (
        <Sheet open onClose={() => setSelected(null)} title={selected.client?.full_name ?? 'לקוחה'}>
          <ClientPackages clientId={selected.client_id} onChanged={() => void reload()} />
        </Sheet>
      )}
      {assigning && (
        <AssignSheet onClose={() => setAssigning(false)} onDone={() => void reload()} />
      )}
    </AppShell>
  )
}

function PendingCount() {
  const count = usePendingPlanRequestCount(true)
  return count > 0 ? <span className="num"> ({count})</span> : null
}

function AssignSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const { session } = useAuth()
  const { plans } = usePlans()
  const [clients, setClients] = useState<{ id: string; full_name: string }[] | null>(null)
  const [clientId, setClientId] = useState('')

  useEffect(() => {
    void supabase
      .from('profiles')
      .select('id, full_name')
      .eq('role', 'client')
      .order('full_name')
      .then(({ data }) => setClients(data ?? []))
  }, [])

  return (
    <Sheet open onClose={onClose} title="הקצאת חבילה">
      <label className="mb-1 block text-sm font-medium text-ink">מתאמנת</label>
      <select
        aria-label="מתאמנת"
        value={clientId}
        onChange={(e) => setClientId(e.target.value)}
        className="h-12 w-full rounded-2xl border border-line bg-bg px-3 text-[15px] text-ink"
      >
        <option value="">{clients ? 'בחירה…' : 'טוען…'}</option>
        {clients?.map((c) => (
          <option key={c.id} value={c.id}>
            {c.full_name}
          </option>
        ))}
      </select>
      {clientId && plans && (
        <AddForm
          plans={plans}
          onCancel={onClose}
          onCreate={async (payload) => {
            const { error } = await supabase.from('punch_cards').insert({
              ...payload,
              client_id: clientId,
              created_by: session?.user.id ?? null,
              status: 'active',
            })
            if (error) {
              toast.error('הוספה נכשלה. אפשר לנסות שוב.')
              return
            }
            toast.success('החבילה נוספה')
            onDone()
            onClose()
          }}
        />
      )}
    </Sheet>
  )
}
