import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './contexts/ToastContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AppShell } from './components/layout/AppShell';
import { HomePage } from './pages/HomePage';
import { QuizPlayPage } from './pages/QuizPlayPage';
import { FriendsRoomPage } from './pages/FriendsRoomPage';
import { StatsPage } from './pages/StatsPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AuthPage } from './pages/AuthPage';
import { CreateQuizPage } from './pages/CreateQuizPage';
import { MyQuizzesPage } from './pages/MyQuizzesPage';
import { TakeCustomQuizPage } from './pages/TakeCustomQuizPage';
import { QuizAnalyticsPage } from './pages/QuizAnalyticsPage';

function AppRoutes() {
  const { authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen qm-canvas flex items-center justify-center p-6">
        <div className="qm-card p-8 text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-xl border-4 border-[var(--qm-primary)] border-t-transparent animate-spin" />
          <p className="font-display text-xl font-bold text-[var(--qm-heading)]">Loading QuizMaster...</p>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      {/* Dedicated Auth Routes */}
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/signup" element={<AuthPage mode="signup" />} />
      <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />

      {/* Main Responsive App Shell Routes */}
      <Route
        path="/"
        element={
          <AppShell>
            <HomePage />
          </AppShell>
        }
      />
      <Route
        path="/create-quiz"
        element={
          <AppShell>
            <CreateQuizPage />
          </AppShell>
        }
      />
      <Route
        path="/edit-quiz/:quizId"
        element={
          <AppShell>
            <CreateQuizPage />
          </AppShell>
        }
      />
      <Route
        path="/my-quizzes"
        element={
          <AppShell>
            <MyQuizzesPage />
          </AppShell>
        }
      />
      <Route
        path="/my-quizzes/:quizId/results"
        element={
          <AppShell>
            <QuizAnalyticsPage />
          </AppShell>
        }
      />
      <Route
        path="/quiz/:codeOrId"
        element={
          <AppShell>
            <TakeCustomQuizPage />
          </AppShell>
        }
      />
      <Route
        path="/play/:mode"
        element={
          <AppShell>
            <QuizPlayPage />
          </AppShell>
        }
      />
      <Route
        path="/friends"
        element={
          <AppShell>
            <FriendsRoomPage />
          </AppShell>
        }
      />
      <Route
        path="/friends/:roomCode"
        element={
          <AppShell>
            <FriendsRoomPage />
          </AppShell>
        }
      />
      <Route
        path="/stats"
        element={
          <AppShell>
            <StatsPage />
          </AppShell>
        }
      />
      <Route
        path="/leaderboard"
        element={
          <AppShell>
            <LeaderboardPage />
          </AppShell>
        }
      />
      <Route
        path="/settings"
        element={
          <AppShell>
            <SettingsPage />
          </AppShell>
        }
      />
      <Route
        path="/admin"
        element={
          <AppShell>
            <AdminDashboardPage />
          </AppShell>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <ThemeProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </ThemeProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
