import { useState } from 'react'
import { Button, Sheet, useToast } from '@/components/ui'
import { useServices } from '@/hooks/useServices'
import { bookingPath } from '@/lib/bookingLink'
import type { ServiceSlug } from '@/lib/types'

export function ShareAvailability() {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-4">
      <Button variant="secondary" onClick={() => setOpen(true)}>שיתוף שעות פנויות</Button>
      {open && <ShareSheet onClose={() => setOpen(false)} />}
    </div>
  )
}

function ShareSheet({ onClose }: { onClose: () => void }) {
  const { services, loading, error } = useServices()
  const [selection, setSelection] = useState<ServiceSlug | ''>('')
  const toast = useToast()
  const service = services?.find(item => item.slug === selection)
  const link = service ? new URL(bookingPath(service.slug), window.location.origin).href : ''
  const message = service?.requires_approval ? 'לבקשת תיאום' : 'לבחירת מועד'
  const text = `${message} · ${service?.name ?? ''}\n${link}`

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      toast.success('הקישור הועתק')
    } catch {
      toast.show('אפשר לסמן ולהעתיק את הקישור מהשדה.')
    }
  }

  return (
    <Sheet open title="שיתוף שעות פנויות" variant="center" onClose={onClose}>
      <div className="space-y-4">
        {loading ? <p>השירותים נטענים…</p> : error ? <p role="alert">טעינת השירותים נכשלה. אפשר לסגור ולנסות שוב.</p> :
          !services?.length ? <p>אין שירותים פעילים לשיתוף.</p> : (
            <label className="block text-sm font-medium">סוג השיעור
              <select className="mt-1 block min-h-12 w-full rounded-xl border border-line bg-bg px-3" value={selection}
                onChange={e => setSelection(services.find(item => item.slug === e.target.value)?.slug ?? '')}>
                <option value="">בחירת שירות</option>
                {services.map(s => <option key={s.id} value={s.slug}>{s.name}</option>)}
              </select>
            </label>
          )}
        {service && (
          <>
            <p className="text-sm">{service.slug === 'mat' ? 'המתאמנת תבחר בין אורנית לביקור בית.' : 'המפגש אצל טל בכפר יונה.'} {service.requires_approval && 'הבקשה תועבר לטל לתיאום.'}</p>
            <label className="block text-sm">קישור להזמנה
              <input readOnly dir="ltr" value={link} onFocus={e => e.target.select()} className="mt-1 w-full rounded-xl border border-line bg-bg p-3" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={copyLink}>העתקת קישור</Button>
              <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"
                className="grid place-items-center rounded-2xl border border-line font-semibold">פתיחה בוואטסאפ</a>
            </div>
          </>
        )}
        <Button variant="ghost" onClick={onClose}>סגירה</Button>
      </div>
    </Sheet>
  )
}
