import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './hooks'
import AppShell from './components/layout/AppShell'
import LoginPage from './features/auth/LoginPage'
import SignUpPage from './features/auth/SignUpPage'
import OverviewPage from './features/dashboard/OverviewPage'
import OnboardingPage from './features/onboarding/OnboardingPage'
import {
  AdminPage,
  NotificationsPage,
  ProfilePage,
  RecommendationsPage,
  ReportsPage,
  SavedPage,
  SettingsPage,
  StudioPage,
} from './features/workspace/WorkspacePages'
import {
  CompetitorsPage,
  ContentPage,
  TrendsPage,
} from './features/workspace/MonitoringPages'

function WorkspaceRoutes() {
  return (
    <Routes>
      <Route path="/" element={<OverviewPage />} />
      <Route path="/trends" element={<TrendsPage />} />
      <Route path="/competitors" element={<CompetitorsPage />} />
      <Route path="/content" element={<ContentPage />} />
      <Route path="/studio" element={<StudioPage />} />
      <Route path="/recommendations" element={<RecommendationsPage />} />
      <Route path="/reports" element={<ReportsPage />} />
      <Route path="/saved" element={<SavedPage />} />
      <Route path="/notifications" element={<NotificationsPage />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function AppRoutes() {
  const { isAuthenticated, hasCompletedOnboarding, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-primary">
            <span className="material-symbols-outlined animate-pulse text-[22px] text-white">bubble_chart</span>
          </div>
          <p className="text-body-md text-slate">Loading...</p>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }

  if (!hasCompletedOnboarding) {
    return (
      <Routes>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="*" element={<Navigate to="/onboarding" replace />} />
      </Routes>
    )
  }

  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/signup" element={<Navigate to="/" replace />} />
      <Route path="/onboarding" element={<Navigate to="/" replace />} />
      <Route path="/*" element={<AppShell><WorkspaceRoutes /></AppShell>} />
    </Routes>
  )
}
