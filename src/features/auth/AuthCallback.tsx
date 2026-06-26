import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'

/**
 * יעד החזרה מ-Magic Link / Google OAuth.
 * supabase-js (detectSessionInUrl) מטפל בטוקן; אנחנו רק ממתינים וממשיכים.
 */
export function AuthCallback() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (loading) return
    navigate(session ? '/' : '/login', { replace: true })
  }, [session, loading, navigate])

  return (
    <div className="grid min-h-svh place-items-center">
      <div className="flex flex-col items-center gap-3 text-muted">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        <p className="text-sm">רגע, מתחברים…</p>
      </div>
    </div>
  )
}
