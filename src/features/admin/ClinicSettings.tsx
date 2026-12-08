import { useCallback, useEffect, useState } from 'react'
import { Button, Card, Input, Skeleton, useToast } from '@/components/ui'
import { formatPrice } from '@/lib/format'
import { supabase } from '@/lib/supabase'

interface Clinic {
  id: string
  name: string
  rate_ils: number
}

/** קליניקות שטל עובדת בהן. השיעורים נספרים מיומן Google. */
export function ClinicSettings() {
  const toast = useToast()
  const [clinics, setClinics] = useState<Clinic[] | null | undefined>(undefined)
  const [name, setName] = useState('')
  const [rate, setRate] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('clinics').select('id, name, rate_ils').order('created_at')
    setClinics(error ? null : (data as Clinic[]))
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    const value = Number(rate)
    if (name.trim().length < 2 || !rate || !(value >= 0)) {
      toast.error('צריך שם של לפחות שתי אותיות ותעריף לשיעור')
      return
    }
    setSaving(true)
    const { error } = await supabase
      .from('clinics')
      .upsert({ name: name.trim(), rate_ils: value }, { onConflict: 'name' })
    if (!error) await supabase.functions.invoke('sync-calendar-busy')
    setSaving(false)
    if (error) {
      toast.error('השמירה נכשלה. אפשר לנסות שוב.')
      return
    }
    toast.success('נשמר')
    setName('')
    setRate('')
    void load()
  }

  async function remove(c: Clinic) {
    if (!window.confirm(`להסיר את ${c.name}? גם ההכנסות שנרשמו ממנה יימחקו.`)) return
    const { error } = await supabase.from('clinics').delete().eq('id', c.id)
    if (error) {
      toast.error('ההסרה נכשלה. אפשר לנסות שוב.')
      return
    }
    void load()
  }

  return (
    <Card className="mt-4" title="עבודה בקליניקות">
      <p className="text-sm text-muted">
        אירוע ביומן Google ששם הקליניקה מופיע בכותרת שלו נספר אחרי שהסתיים (שעה = שיעור) ונכנס להכנסות
        החודש. צריך יומן מחובר למעלה.
      </p>
      {clinics === undefined ? (
        <Skeleton className="mt-3 h-24" />
      ) : clinics === null ? (
        <p className="mt-3 text-sm text-danger">לא הצלחנו לטעון את הקליניקות.</p>
      ) : (
        <>
          {clinics.map((c) => (
            <div key={c.id} className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{c.name}</div>
                <div className="text-xs text-muted">{formatPrice(Number(c.rate_ils))} לשיעור</div>
              </div>
              <button
                type="button"
                onClick={() => void remove(c)}
                className="shrink-0 rounded-full px-2 py-1 text-sm text-danger hover:bg-surface"
              >
                הסרה
              </button>
            </div>
          ))}
          <div className="mt-4 space-y-3">
            <Input label="שם הקליניקה" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />
            <Input
              label="תעריף לשיעור (₪)"
              type="number"
              inputMode="decimal"
              min={0}
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
            <Button fullWidth loading={saving} onClick={() => void save()}>
              שמירה
            </Button>
          </div>
        </>
      )}
    </Card>
  )
}
