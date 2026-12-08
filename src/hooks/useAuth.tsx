import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { disablePush, pushState } from '@/lib/push'
import type { Profile } from '@/lib/types'
import { clearMemo } from '@/lib/memo'

interface AuthState {
  session: Session | null
  profile: Profile | null
  loading: boolean
  isAdmin: boolean
  signInWithEmail: (email: string) => Promise<{ error: string | null }>
  signInWithGoogle: () => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

const redirectTo = () => `${window.location.origin}/auth/callback`

// הפרופיל נשמר במכשיר: בפתיחה הבאה האפליקציה עולה מיד, ומתרעננת ברקע
const PROFILE_KEY = 'tp-profile'
function cachedProfile(userId: string): Profile | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null') as Profile | null
    return p?.id === userId ? p : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
    setProfile((data as Profile) ?? null)
    try {
      if (data) localStorage.setItem(PROFILE_KEY, JSON.stringify(data))
    } catch {
      /* אחסון מלא או חסום: פשוט בלי מטמון */
    }
  }, [])

  useEffect(() => {
    let active = true

    // INITIAL_SESSION מגיע מיד עם הסשן השמור; טוענים את הפרופיל פעם אחת בלבד
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (!active) return
      setSession(s)
      if (s?.user) {
        const cached = cachedProfile(s.user.id)
        if (cached) {
          setProfile(cached)
          setLoading(false)
        }
        // TOKEN_REFRESHED/USER_UPDATED לא משנים את הפרופיל
        if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || !cached) {
          // בלי await בתוך ה-callback (נעילה של supabase-js)
          setTimeout(() => {
            void loadProfile(s.user.id).finally(() => active && setLoading(false))
          }, 0)
        }
        // בכל פתיחה: מוודאים שהמנוי להתראות קיים ורשום בשרת
        if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') void pushState().catch(() => {})
      } else {
        setProfile(null)
        setLoading(false)
      }
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [loadProfile])

  const signInWithEmail = useCallback(async (email: string) => {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo() },
    })
    return { error: error?.message ?? null }
  }, [])

  const signInWithGoogle = useCallback(async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectTo() },
    })
    return { error: error?.message ?? null }
  }, [])

  const signOut = useCallback(async () => {
    // המכשיר מפסיק לקבל התראות של מי שהתנתקה; כשל לא מעכב את ההתנתקות
    await Promise.race([
      disablePush().catch(() => {}),
      new Promise((done) => setTimeout(done, 3000)),
    ])
    await supabase.auth.signOut()
    localStorage.removeItem(PROFILE_KEY)
    clearMemo()
    setProfile(null)
  }, [])

  const refreshProfile = useCallback(async () => {
    if (session?.user) await loadProfile(session.user.id)
  }, [session, loadProfile])

  const value: AuthState = {
    session,
    profile,
    loading,
    isAdmin: profile?.role === 'admin',
    signInWithEmail,
    signInWithGoogle,
    signOut,
    refreshProfile,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth חייב להיות בתוך <AuthProvider>')
  return ctx
}
