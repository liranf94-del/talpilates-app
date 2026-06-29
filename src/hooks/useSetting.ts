import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

/** קורא ערך בודד מטבלת settings (key-value). מחזיר null עד שנטען / אם חסר. */
export function useSetting<T = unknown>(key: string) {
  const [value, setValue] = useState<T | null>(null)

  useEffect(() => {
    let active = true
    supabase
      .from('settings')
      .select('value')
      .eq('key', key)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setValue((data?.value as T) ?? null)
      })
    return () => {
      active = false
    }
  }, [key])

  return value
}
