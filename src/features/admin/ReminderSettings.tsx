import { useEffect, useState } from 'react'
import { Card, Skeleton, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'

type Config = { evening: boolean; morning: boolean }

const OPTIONS = [
  { key: 'evening', label: 'בערב שלפני (18:00)' },
  { key: 'morning', label: 'בבוקר השיעור (07:00)' },
] as const

/** מתי נשלחת תזכורת ללקוחות (settings.reminders). */
export function ReminderSettings() {
  const toast = useToast()
  const [value, setValue] = useState<Config | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    supabase
      .from('settings')
      .select('value')
      .eq('key', 'reminders')
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) setFailed(true)
        else setValue(data.value as Config)
      })
  }, [])

  async function toggle(key: keyof Config) {
    if (!value) return
    const next = { ...value, [key]: !value[key] }
    setValue(next)
    const { data, error } = await supabase
      .from('settings')
      .update({ value: next })
      .eq('key', 'reminders')
      .select('key')
    if (error || !data?.length) {
      setValue(value)
      toast.error('השמירה נכשלה. אפשר לנסות שוב.')
    } else toast.success('נשמר')
  }

  return (
    <Card className="mt-4" title="תזכורת לפני שיעור">
      {failed ? (
        <p className="text-sm text-danger">לא הצלחנו לטעון את ההגדרות.</p>
      ) : !value ? (
        <Skeleton className="h-20" />
      ) : (
        OPTIONS.map((o) => (
          <label key={o.key} className="flex min-h-11 items-center justify-between gap-3 text-sm text-ink">
            {o.label}
            <input
              type="checkbox"
              checked={value[o.key]}
              onChange={() => void toggle(o.key)}
              className="h-5 w-5 accent-[var(--color-accent)]"
            />
          </label>
        ))
      )}
    </Card>
  )
}
