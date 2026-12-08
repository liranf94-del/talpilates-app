import { Routes, Route, Navigate, useSearchParams } from 'react-router-dom'
import { bookingService } from '@/lib/bookingLink'
import type { ReactNode } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { LoginScreen } from '@/features/auth/LoginScreen'
import { CompleteProfile } from '@/features/auth/CompleteProfile'
import { AuthCallback } from '@/features/auth/AuthCallback'
import { HomeScreen } from '@/features/home/HomeScreen'
import { BookingWizard } from '@/features/booking/BookingWizard'
import { MyLessons } from '@/features/client/MyLessons'
import { MyPackage } from '@/features/client/MyPackage'
import { Profile } from '@/features/client/Profile'
import { Messages } from '@/features/client/Messages'
import { AdminDashboard } from '@/features/admin/AdminDashboard'
import { AdminAnnouncements } from '@/features/admin/AdminAnnouncements'
import { AdminPlanRequests } from '@/features/admin/AdminPlanRequests'
import { AdminPayments } from '@/features/admin/AdminPayments'
import { AdminRequests } from '@/features/admin/AdminRequests'
import { AdminCalendar } from '@/features/admin/AdminCalendar'
import { AdminClients } from '@/features/admin/AdminClients'
import { AdminPackages } from '@/features/admin/AdminPackages'
import { AvailabilityManager } from '@/features/admin/AvailabilityManager'
import { NoAccess } from '@/features/admin/NoAccess'
import { ComingSoon } from '@/components/ComingSoon'
import { AppSplash } from '@/components/AppSplash'

export default function App() {
  const { session, profile, loading, isAdmin } = useAuth()

  const [params] = useSearchParams()
  const service = bookingService(params.get('service'))

  if (loading) return <AppSplash />

  // שער כניסה: חייב התחברות + פרופיל מלא לפני כל מסך פנימי.
  const requireAuth = (node: ReactNode): ReactNode => {
    if (!session) return <Navigate to="/login" replace />
    if (!profile) return <CompleteProfile />
    return node
  }
  // מסכי admin בלבד — לא-אדמין מקבל מסך "אין הרשאה".
  const requireAdmin = (node: ReactNode): ReactNode =>
    requireAuth(isAdmin ? node : <NoAccess />)

  return (
    <Routes>
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route
        path="/login"
        element={session ? <Navigate to="/" replace /> : <LoginScreen />}
      />

      {/* לקוחה */}
      <Route
        path="/"
        element={requireAuth(
          isAdmin ? <Navigate to="/admin" replace /> : <HomeScreen />,
        )}
      />
      <Route path="/book" element={!session && service ? <LoginScreen service={service} /> : requireAuth(<BookingWizard />)} />
      <Route path="/my" element={requireAuth(<MyLessons />)} />
      <Route path="/package" element={requireAuth(<MyPackage />)} />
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
        element={requireAdmin(<AdminPlanRequests />)}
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
        path="/admin/packages"
        element={requireAdmin(<AdminPackages />)}
      />
      <Route
        path="/admin/settings"
        element={requireAdmin(<ComingSoon title="הגדרות" />)}
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
