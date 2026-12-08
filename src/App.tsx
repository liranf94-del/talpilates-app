import { Routes, Route, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { Suspense, lazy, useEffect } from 'react'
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
import { NoAccess } from '@/features/admin/NoAccess'
import { readNext, safeNext } from '@/lib/authNext'
import { AppSplash } from '@/components/AppSplash'

type AdminPages = typeof import('@/features/admin/pages')
const loadAdmin = () => import('@/features/admin/pages')
const adminPage = <K extends keyof AdminPages>(name: K) =>
  lazy(() => loadAdmin().then((m) => ({ default: m[name] as React.ComponentType })))
const AdminDashboard = adminPage('AdminDashboard')
const AdminAnnouncements = adminPage('AdminAnnouncements')
const AdminPayments = adminPage('AdminPayments')
const AdminRequests = adminPage('AdminRequests')
const AdminCalendar = adminPage('AdminCalendar')
const AdminClients = adminPage('AdminClients')
const ClientPage = adminPage('ClientPage')
const AdminPackages = adminPage('AdminPackages')
const AvailabilityManager = adminPage('AvailabilityManager')
const AdminReport = adminPage('AdminReport')
const AdminSettings = adminPage('AdminSettings')

export default function App() {
  const { session, profile, loading, isAdmin } = useAuth()

  const { pathname, search } = useLocation()
  const [params] = useSearchParams()

  useEffect(() => {
    document.documentElement.classList.toggle('admin-theme', isAdmin)
    // טל: מתחילים להוריד את מסכי הניהול מיד, לפני שהיא לוחצת
    if (isAdmin) void loadAdmin()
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
    <Suspense fallback={<AppSplash />}>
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
    </Suspense>
  )
}
