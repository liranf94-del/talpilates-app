import { useState } from 'react'
import { useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'

/** פתיחת מועדים ל-30 הימים הקרובים מתוך התבנית השבועית. */
export function useGenerateAvailability(onDone: () => void) {
  const toast = useToast()
  const [generating, setGenerating] = useState(false)

  async function generate() {
    if (generating) return
    setGenerating(true)
    const { data, error } = await supabase.functions.invoke<{
      created: number
      skipped_blocked?: number
      message?: string
    }>('generate-availability')
    setGenerating(false)
    if (error || !data) {
      toast.error('פתיחת המועדים נכשלה. אפשר לנסות שוב.')
      return
    }
    if (data.message === 'no_active_rules') {
      toast.error('אין תבנית שבועית פעילה. מגדירים אותה במסך "זמינות".')
      return
    }
    const blocked = data.skipped_blocked ? ` · ${data.skipped_blocked} דולגו בגלל חסימה` : ''
    toast.success(
      data.created ? `נפתחו ${data.created} מועדים${blocked}` : `אין מועדים חדשים לפתוח${blocked}`,
    )
    onDone()
  }

  return { generate, generating }
}
