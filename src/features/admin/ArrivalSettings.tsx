import { useEffect, useState } from 'react'
import { Button, Card, Skeleton, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'

const FIELDS = [
  { key: 'oranit_directions', label: 'אורנית' },
  { key: 'kfar_yona_directions', label: 'כפר יונה' },
] as const

/** הוראות הגעה ב-settings.business_private (admin בלבד לפי RLS). */
export function ArrivalSettings() {
  const toast = useToast()
  const [value, setValue] = useState<Record<string, string> | null>(null)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    supabase
      .from('settings')
      .select('value')
      .eq('key', 'business_private')
      .maybeSingle()
      .then(({ data, error }) => {
        // בלי הערך הקיים לא עורכים, כדי לא לדרוס את הכתובות
        if (error || !data) setFailed(true)
        else setValue(data.value as Record<string, string>)
      })
  }, [])

  async function save() {
    setSaving(true)
    const { data, error } = await supabase
      .from('settings')
      .update({ value })
      .eq('key', 'business_private')
      .select('key')
    setSaving(false)
    if (error || !data?.length) toast.error('השמירה נכשלה. אפשר לנסות שוב.')
    else toast.success('הוראות ההגעה נשמרו')
  }

  return (
    <Card className="mt-4" title="הוראות הגעה">
      <p className="text-sm text-muted">חניה, קומה, מה להביא. מוצג רק למי שיש לה שיעור מאושר.</p>
      {failed ? (
        <p className="mt-3 text-sm text-danger">לא הצלחנו לטעון את ההגדרות.</p>
      ) : !value ? (
        <Skeleton className="mt-3 h-40" />
      ) : (
        <>
          {FIELDS.map((f) => (
            <label key={f.key} className="mt-3 block text-sm font-medium text-ink">
              {f.label}
              <textarea
                rows={3}
                maxLength={500}
                value={value[f.key] ?? ''}
                onChange={(e) => setValue({ ...value, [f.key]: e.target.value })}
                className="mt-1 block w-full rounded-[var(--radius-btn)] border border-line bg-card p-3 text-base font-normal"
              />
            </label>
          ))}
          <Button fullWidth className="mt-4" loading={saving} onClick={save}>
            שמירה
          </Button>
        </>
      )}
    </Card>
  )
}
