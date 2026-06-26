import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { LoginScreen } from '@/features/auth/LoginScreen'
import { CompleteProfile } from '@/features/auth/CompleteProfile'
import { AuthCallback } from '@/features/auth/AuthCallback'
import { HomeScreen } from '@/features/home/HomeScreen'
import { AppSplash } from '@/components/AppSplash'

export default function App() {
  const { session, profile, loading } = useAuth()

  if (loading) return <AppSplash />

  return (
    <Routes>
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route
        path="/login"
        element={session ? <Navigate to="/" replace /> : <LoginScreen />}
      />
      <Route
        path="/"
        element={
          !session ? (
            <Navigate to="/login" replace />
          ) : !profile ? (
            <CompleteProfile />
          ) : (
            <HomeScreen />
          )
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
