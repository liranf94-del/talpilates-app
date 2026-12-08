import { useState } from 'react'
import { Button, Input, Sheet, Skeleton, useToast } from '@/components/ui'
import { useAdminPlanRequests } from '@/hooks/usePlanRequests'
import type { AdminPlanRequest } from '@/hooks/usePlanRequests'
import { normalizeILPhone, telHref, waHref } from '@/lib/contact'
import { formatDateShort, formatPrice } from '@/lib/format'
import type { PlanRequestStatus } from '@/lib/types'
import { cn } from '@/lib/cn'

const STATUS_META: Record<
  PlanRequestStatus,
  { label: string; className: string }
> = {
  pending: { label: 'ממתינה לאישור', className: 'bg-accent-soft text-accent' },
  approved: { label: 'אושרה', className: 'bg-accent text-white' },
  declined: { label: 'נדחתה', className: 'bg-bg text-muted' },
  cancelled: { label: 'בוטלה', className: 'bg-bg text-muted' },
}

/** לשונית "ממתינות לאישור" במסך החבילות. */
export function PlanRequestsTab({ onDecided }: { onDecided: () => void }) {
  const { requests, loading, decide } = useAdminPlanRequests()
  const [target, setTarget] = useState<{
    request: AdminPlanRequest
    action: 'approved' | 'declined'
  } | null>(null)
  const toast = useToast()

  const pending = (requests ?? []).filter((r) => r.status === 'pending')
  const decided = (requests ?? []).filter((r) => r.status !== 'pending')

  return (
    <>
      <p className="text-sm text-muted">
        מאשרים אחרי שהתשלום סודר מול הלקוחה (ביט / העברה / מזומן). האישור יוצר לה את
        החבילה אוטומטית.
      </p>

      {loading && <Skeleton className="mt-4 h-28" />}

      {requests && pending.length === 0 && (
        <p className="mt-4 text-sm text-muted">אין בקשות ממתינות.</p>
      )}

      {pending.length > 0 && (
        <div className="mt-4 space-y-3">
          {pending.map((r) => (
            <RequestCard
              key={r.id}
              request={r}
              onApprove={() => setTarget({ request: r, action: 'approved' })}
              onDecline={() => setTarget({ request: r, action: 'declined' })}
            />
          ))}
        </div>
      )}

      {decided.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-semibold text-ink/70">היסטוריית בקשות</h2>
          <div className="space-y-3">
            {decided.slice(0, 20).map((r) => (
              <RequestCard key={r.id} request={r} />
            ))}
          </div>
        </section>
      )}

      {target && (
        <DecideSheet
          request={target.request}
          action={target.action}
          onClose={() => setTarget(null)}
          onConfirm={async (reason, paidMethod) => {
            const { error } = await decide(target.request.id, target.action, reason, paidMethod)
            if (error) {
              toast.error('הפעולה נכשלה. אפשר לבדוק שהחיבור תקין ולנסות שוב.')
              return false
            }
            toast.success(
              target.action === 'approved' ? 'הבקשה אושרה והחבילה נוצרה ללקוחה' : 'הבקשה נדחתה',
            )
            setTarget(null)
            onDecided()
            return true
          }}
        />
      )}
    </>
  )
}

function RequestCard({
  request,
  onApprove,
  onDecline,
}: {
  request: AdminPlanRequest
  onApprove?: () => void
  onDecline?: () => void
}) {
  const meta = STATUS_META[request.status]
  const phone = normalizeILPhone(request.client?.phone)
  const isPending = request.status === 'pending'
  return (
    <div
      className={cn(
        'rounded-2xl border border-line bg-surface p-4',
        !isPending && 'opacity-80',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold text-ink">
            {request.client?.full_name || 'לקוחה ללא שם'}
          </div>
          <div className="mt-0.5 text-sm text-ink">
            {request.plan?.title || 'חבילה לא נמצאה'}
          </div>
          <div className="mt-0.5 text-xs text-muted">
            {request.plan?.price_ils != null
              ? formatPrice(request.plan.price_ils)
              : 'מחיר בתיאום'}
            {' · '}
            {formatDateShort(request.created_at)}
          </div>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full px-2.5 py-1 text-xs font-medium',
            meta.className,
          )}
        >
          {meta.label}
        </span>
      </div>

      {request.note && (
        <div className="mt-2 rounded-xl bg-bg px-3 py-2 text-xs text-ink/80">
          הערת הלקוחה: {request.note}
        </div>
      )}
      {request.status === 'declined' && request.decline_reason && (
        <div className="mt-2 text-xs text-muted">
          סיבת הדחייה: {request.decline_reason}
        </div>
      )}

      {phone && (
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href={waHref(phone)}
            target="_blank"
            rel="noreferrer"
            className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent"
          >
            וואטסאפ
          </a>
          <a
            href={telHref(phone)}
            dir="ltr"
            className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent"
          >
            📞 {request.client?.phone}
          </a>
        </div>
      )}

      {isPending && (
        <div className="mt-3 flex gap-2">
          <Button size="sm" fullWidth onClick={onApprove}>
            אישור ויצירת חבילה
          </Button>
          <Button size="sm" variant="secondary" fullWidth onClick={onDecline}>
            דחייה
          </Button>
        </div>
      )}
    </div>
  )
}

const PAID_OPTIONS: { value: string; label: string }[] = [
  { value: 'bit', label: 'ביט' },
  { value: 'cash', label: 'מזומן' },
  { value: 'bank_transfer', label: 'העברה' },
  { value: 'not_yet', label: 'עדיין לא' },
]

function DecideSheet({
  request,
  action,
  onClose,
  onConfirm,
}: {
  request: AdminPlanRequest
  action: 'approved' | 'declined'
  onClose: () => void
  onConfirm: (reason?: string, paidMethod?: string) => Promise<boolean>
}) {
  const [reason, setReason] = useState('')
  const [paidMethod, setPaidMethod] = useState('bit')
  const [saving, setSaving] = useState(false)
  const approve = action === 'approved'

  return (
    <Sheet
      open
      variant="center"
      title={approve ? 'אישור בקשה' : 'דחיית בקשה'}
      onClose={onClose}
    >
      {approve ? (
        <>
          <p className="text-sm text-muted">
            <b className="text-ink">{request.client?.full_name ?? 'הלקוחה'}</b>{' '}
            תקבל את{' '}
            <b className="text-ink">{request.plan?.title ?? 'החבילה'}</b> עם
            היתרה המלאה.
          </p>
          <div className="mt-3">
            <div className="mb-1 text-sm font-medium text-ink">שולם?</div>
            <div className="flex flex-wrap gap-2">
              {PAID_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  onClick={() => setPaidMethod(o.value)}
                  className={cn(
                    'rounded-full px-3.5 py-2 text-sm font-medium transition-colors',
                    paidMethod === o.value
                      ? 'bg-accent text-white'
                      : 'border border-line bg-bg text-ink',
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">
              {paidMethod === 'not_yet'
                ? 'החבילה תיווצר עכשיו, והחיוב יופיע כ"ממתין" במסך התשלומים.'
                : 'התשלום יירשם בפנקס התשלומים כשולם.'}
            </p>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">
            הבקשה של {request.client?.full_name ?? 'הלקוחה'} ל
            {request.plan?.title ?? 'מסלול'} תידחה. אפשר לצרף סיבה קצרה (רשות).
          </p>
          <Input
            label="סיבת הדחייה (רשות)"
            className="mt-3"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="למשל: נדבר טלפונית על מסלול מתאים יותר"
          />
        </>
      )}
      <div className="mt-4 flex gap-3">
        <Button
          fullWidth
          variant={approve ? 'primary' : 'danger'}
          loading={saving}
          onClick={async () => {
            setSaving(true)
            const ok = await onConfirm(
              approve ? undefined : reason,
              approve ? paidMethod : undefined,
            )
            if (!ok) setSaving(false)
          }}
        >
          {approve ? 'אישור ויצירת חבילה' : 'דחיית הבקשה'}
        </Button>
        <Button variant="secondary" fullWidth disabled={saving} onClick={onClose}>
          חזרה
        </Button>
      </div>
    </Sheet>
  )
}
