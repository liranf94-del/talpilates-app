import { Routes, Route, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { LoginScreen } from '@/features/auth/LoginScreen'
import { CompleteProfile } from '@/features/auth/CompleteProfile'
import { AuthCallback } from '@/features/auth/AuthCallback'
import { HomeScreen } from '@/features/home/HomeScreen'
import { BookingWizard } from '@/features/booking/BookingWizard'
import { MyLessons } from '@/features/client/MyLessons'
import { MyPackage } from '@/features/client/MyPackage'
import { Exercises } from '@/features/client/Exercises'
import { Profile } from '@/features/client/Profile'
import { Messages } from '@/features/client/Messages'
import { AdminDashboard } from '@/features/admin/AdminDashboard'
import { AdminAnnouncements } from '@/features/admin/AdminAnnouncements'
import { AdminPayments } from '@/features/admin/AdminPayments'
import { AdminRequests } from '@/features/admin/AdminRequests'
import { AdminCalendar } from '@/features/admin/AdminCalendar'
import { AdminClients } from '@/features/admin/AdminClients'
import { ClientPage } from '@/features/admin/ClientPage'
import { AdminPackages } from '@/features/admin/AdminPackages'
import { AvailabilityManager } from '@/features/admin/AvailabilityManager'
import { NoAccess } from '@/features/admin/NoAccess'
import { AdminReport } from '@/features/admin/AdminReport'
import { AdminSettings } from '@/features/admin/AdminSettings'
import { readNext, safeNext } from '@/lib/authNext'
import { AppSplash } from '@/components/AppSplash'

export default function App() {
  const { session, profile, loading, isAdmin } = useAuth()

  const { pathname, search } = useLocation()
  const [params] = useSearchParams()

  useEffect(() => {
    document.documentElement.classList.toggle('admin-theme', isAdmin)
  }, [isAdmin])

  if (loading) return <AppSplash />

  // שער כניסה: חייב התחברות + פרופיל מלא לפני כל מסך פנימי.
  const requireAuth = (node: ReactNode): ReactNode => {
    if (!session) {
      // שומרים את היעד כדי לחזור אליו אחרי הכניסה
      const next = safeNext(pathname + search)
      const login = pathname.startsWith('/admin') ? '/admin/login' : '/login'
      const query = next && next !== '/' ? `?next=${encodeURIComponent(next)}` : ''
      return <Navigate to={login + query} replace />
    }
    if (!profile) return <CompleteProfile />
    return node
  }
  // מסכי admin בלבד — לא-אדמין מקבל מסך "אין הרשאה".
  const requireAdmin = (node: ReactNode): ReactNode =>
    requireAuth(isAdmin ? node : <NoAccess />)

  // מי שכבר מחוברת ומגיעה למסך כניסה ממשיכה ליעד
  const signedInTarget = safeNext(params.get('next')) ?? readNext() ?? '/'

  return (
    <Routes>
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route
        path="/login"
        element={session ? <Navigate to={signedInTarget} replace /> : <LoginScreen />}
      />
      <Route
        path="/admin/login"
        element={session ? <Navigate to={signedInTarget} replace /> : <LoginScreen admin />}
      />

      {/* לקוחה */}
      <Route
        path="/"
        element={requireAuth(
          isAdmin ? <Navigate to="/admin" replace /> : <HomeScreen />,
        )}
      />
      <Route path="/book" element={requireAuth(<BookingWizard />)} />
      <Route path="/my" element={requireAuth(<MyLessons />)} />
      <Route path="/package" element={requireAuth(<MyPackage />)} />
      <Route path="/exercises" element={requireAuth(<Exercises />)} />
      <Route path="/profile" element={requireAuth(<Profile />)} />
      <Route path="/messages" element={requireAuth(<Messages />)} />

      {/* טל (admin) */}
      <Route path="/admin" element={requireAdmin(<AdminDashboard />)} />
      <Route
        path="/admin/announcements"
        element={requireAdmin(<AdminAnnouncements />)}
      />
      <Route
        path="/admin/plan-requests"
        element={<Navigate to="/admin/packages?tab=pending" replace />}
      />
      <Route
        path="/admin/payments"
        element={requireAdmin(<AdminPayments />)}
      />
      <Route path="/admin/requests" element={requireAdmin(<AdminRequests />)} />
      <Route
        path="/admin/availability"
        element={requireAdmin(<AvailabilityManager />)}
      />
      <Route
        path="/admin/calendar"
        element={requireAdmin(<AdminCalendar />)}
      />
      <Route
        path="/admin/clients"
        element={requireAdmin(<AdminClients />)}
      />
      <Route
        path="/admin/clients/:id"
        element={requireAdmin(<ClientPage />)}
      />
      <Route
        path="/admin/packages"
        element={requireAdmin(<AdminPackages />)}
      />
      <Route path="/admin/report" element={requireAdmin(<AdminReport />)} />
      <Route
        path="/admin/settings"
        element={requireAdmin(<AdminSettings />)}
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
