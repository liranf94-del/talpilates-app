import { Button, useToast } from '@/components/ui'
import { useAuth } from '@/hooks/useAuth'

/** "הביאי חברה": קישור אישי לשיתוף. את ההטבה טל מחליטה. */
export function ReferSheet() {
  const { profile } = useAuth()
  const toast = useToast()
  const link = `${window.location.origin}/?ref=${profile?.id}`
  const text = `אני מתאמנת פילאטיס אצל טל וחשבתי עלייך 🙂 ${link}`

  async function share() {
    try {
      if (navigator.share) await navigator.share({ text })
      else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
    } catch (err) {
      // סגירת חלון השיתוף אינה שגיאה
      if ((err as Error).name !== 'AbortError') toast.error('השיתוף נכשל')
    }
  }

  return (
    <div className="pb-2">
      <p className="text-sm text-muted">שולחות לחברה את הקישור האישי שלך. כשהיא מתחילה להתאמן, טל תדע שזה דרכך.</p>
      <Button fullWidth className="mt-4" onClick={() => void share()}>
        שיתוף הקישור
      </Button>
    </div>
  )
}
