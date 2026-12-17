import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './contexts/ToastContext';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AppShell } from './components/layout/AppShell';
import { HomePage } from './pages/HomePage';
import { QuizPlayPage } from './pages/QuizPlayPage';
import { FriendsRoomPage } from './pages/FriendsRoomPage';
import { StatsPage } from './pages/StatsPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { CreateQuizPage } from './pages/CreateQuizPage';
import { MyQuizzesPage } from './pages/MyQuizzesPage';
import { TakeCustomQuizPage } from './pages/TakeCustomQuizPage';
import { QuizAnalyticsPage } from './pages/QuizAnalyticsPage';
import { AuthPage } from './pages/AuthPage';

function AppRoutes() {
  return (
    <Routes>
      {/* Auth Routes */}
      <Route path="/login" element={<AuthPage initialMode="login" />} />
      <Route path="/signup" element={<AuthPage initialMode="signup" />} />

      {/* Main Dashboard Landing Page & App Shell Routes */}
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
