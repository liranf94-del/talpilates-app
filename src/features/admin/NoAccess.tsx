import { useNavigate } from 'react-router-dom'
import { Button, EmptyState } from '@/components/ui'

/** מסך "אין הרשאה" ידידותי — למשתמש שאינו admin שמגיע ל-/admin. */
export function NoAccess() {
  const navigate = useNavigate()
  return (
    <div className="grid min-h-svh place-items-center px-5">
      <EmptyState
        icon="🔒"
        title="אין הרשאה"
        description="העמוד הזה מיועד לטל בלבד."
        action={<Button onClick={() => navigate('/')}>חזרה לעמוד הבית</Button>}
      />
    </div>
  )
}
