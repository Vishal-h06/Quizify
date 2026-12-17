import { useLocation, useNavigate, NavLink } from 'react-router-dom';
import {
  Gamepad2,
  BarChart3,
  Trophy,
  Settings,
  ShieldCheck,
  Flame,
  PenSquare,
  Plus,
  LogIn,
  LogOut,
  UserPlus,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { TROPHY_EMBLEM_URL, xpProgress } from '../../lib/constants';
import { Avatar } from '../ui/Avatar';

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    firebaseUser,
    profile,
    isGuest,
    needsEmailVerification,
    guestName,
    guestAvatar,
    isAdmin,
    logout,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const displayName = profile?.username || firebaseUser?.displayName || guestName || 'Player';
  const avatarUrl = profile?.avatarUrl || firebaseUser?.photoURL || guestAvatar;
  const level = profile?.level ?? 1;
  const xp = profile?.xp ?? 0;
  const { percent } = xpProgress(xp, level);
  const streak = profile?.currentStreak ?? 0;

  const isGameplayRoute = location.pathname.startsWith('/play/') && location.pathname !== '/play';

  const handleLogout = async () => {
    await logout();
    showToast('Signed out cleanly.', 'info');
    navigate('/');
  };

  const navItems = [
    { to: '/', label: 'Play', icon: Gamepad2, end: true },
    { to: '/my-quizzes', label: 'My Quizzes', icon: PenSquare },
    { to: '/stats', label: 'Stats', icon: BarChart3 },
    { to: '/leaderboard', label: 'Rankings', icon: Trophy },
    { to: '/settings', label: 'Settings', icon: Settings },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];

  if (isGameplayRoute) {
    return (
      <div className="min-h-screen qm-canvas flex flex-col">
        <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-4 sm:py-8">{children}</main>
      </div>
    );
  }

  return (
    <div className="min-h-screen qm-canvas flex">
      {/* DESKTOP LEFT SIDEBAR (>= 1024px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-68 lg:fixed lg:inset-y-0 lg:left-0 z-30 border-r-2 border-[var(--qm-border-subtle)] bg-[var(--qm-surface)] px-5 py-6 justify-between">
        <div className="space-y-7">
          {/* Brand */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-3 text-left group w-full"
          >
            <div className="w-11 h-11 rounded-2xl overflow-hidden border-2 border-[var(--qm-border)] shadow-[0_3px_0_var(--qm-shadow)] shrink-0">
              <img
                src={TROPHY_EMBLEM_URL}
                alt="QuizMaster"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <span className="font-display text-2xl font-bold tracking-tight block leading-none text-[var(--qm-heading)]">
                QuizMaster
              </span>
              <span className="text-xs text-[var(--qm-muted)] font-medium">Daily Trivia Arena</span>
            </div>
          </button>

          {/* Navigation Links */}
          <nav className="space-y-1.5" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-3.5 px-4 py-3 rounded-2xl font-semibold text-sm transition-all whitespace-nowrap ${
                      isActive
                        ? 'bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] border-2 border-[var(--qm-border)] shadow-[0_3px_0_var(--qm-shadow)] font-bold'
                        : 'text-[var(--qm-text)] hover:bg-[var(--qm-surface-alt)] border-2 border-transparent'
                    }`
                  }
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => navigate('/create-quiz')}
            className="qm-btn-tactile w-full py-3 px-4 rounded-2xl bg-[#20BF78] text-[#FFFFFF] border-2 border-[var(--qm-border)] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Quiz
          </button>
        </div>

        {/* Sidebar Player Summary & Auth Card */}
        <div className="p-4 rounded-2xl bg-[var(--qm-surface-alt)] border-2 border-[var(--qm-border-subtle)] space-y-3">
          <div className="flex items-center gap-3">
            <Avatar src={avatarUrl} name={displayName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-sm truncate text-[var(--qm-heading)]">{displayName}</p>
              <p className="text-xs text-[var(--qm-muted)] font-mono tabular-nums">
                {isGuest ? 'Guest Mode' : `Lv. ${level} · ${xp.toLocaleString()} XP`}
              </p>
            </div>
            <div className="flex items-center gap-1 text-xs font-mono font-bold text-[#FB923C]" title="Daily streak">
              <Flame className="w-4 h-4 fill-[#FB923C]" />
              <span>{streak}</span>
            </div>
          </div>

          <div className="w-full h-2 rounded-full bg-black/30 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#20BF78] transition-all duration-300"
              style={{ width: `${Math.max(6, percent)}%` }}
            />
          </div>

          {isGuest ? (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[var(--qm-surface)] border border-[var(--qm-border)] text-xs font-extrabold text-[var(--qm-heading)] hover:border-[#20BF78] inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-[#20BF78]" />
                Sign In
              </button>
              <button
                type="button"
                onClick={() => navigate('/signup')}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#20BF78] text-white border border-[var(--qm-border)] text-xs font-extrabold hover:brightness-110 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Sign Up
              </button>
            </div>
          ) : (
            <div className="space-y-1.5 pt-1">
              {needsEmailVerification && (
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="w-full min-h-[34px] px-2.5 py-1 rounded-xl bg-[#FFE681] text-[#17150A] border border-[#17150A] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Verify Email
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--qm-surface)] border border-[var(--qm-border-subtle)] hover:border-[#FB7185] text-xs font-bold text-[var(--qm-secondary)] hover:text-[#FB7185] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 lg:pl-68 flex flex-col min-w-0">
        {/* MOBILE COMPACT TOP BAR (< 1024px) */}
        <header className="lg:hidden sticky top-0 z-30 bg-[var(--qm-surface)]/95 backdrop-blur-md border-b-2 border-[var(--qm-border-subtle)] px-4 py-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 text-left min-w-0"
          >
            <div className="w-8 h-8 rounded-xl overflow-hidden border border-[var(--qm-border)] shrink-0">
              <img
                src={TROPHY_EMBLEM_URL}
                alt="QuizMaster"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <span className="font-display text-lg font-bold text-[var(--qm-heading)] truncate">
              QuizMaster
            </span>
          </button>

          {isGuest ? (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-xs font-extrabold text-[var(--qm-heading)] inline-flex items-center gap-1"
              >
                <LogIn className="w-3.5 h-3.5 text-[#20BF78]" />
                Sign In
              </button>
              <button
                type="button"
                onClick={() => navigate('/signup')}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#20BF78] text-white border border-[var(--qm-border)] text-xs font-extrabold inline-flex items-center gap-1"
              >
                Sign Up
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              {needsEmailVerification && (
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#FFE681] text-[#17150A] text-[11px] font-extrabold"
                >
                  Verify
                </button>
              )}
              <Avatar src={avatarUrl} name={displayName} size="xs" />
              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label="Sign Out"
                className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs font-bold text-[var(--qm-text)] inline-flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden xs:inline">Sign Out</span>
              </button>
            </div>
          )}
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:pb-12">
          {children}
        </main>
      </div>

      {/* MOBILE FIXED BOTTOM NAVIGATION (< 1024px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--qm-surface)] border-t-2 border-[var(--qm-border)] px-2 py-1.5"
      >
        <div className={`grid ${isAdmin ? 'grid-cols-6' : 'grid-cols-5'} max-w-lg mx-auto gap-1`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors ${
                    isActive
                      ? 'bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] border border-[var(--qm-border)]'
                      : 'text-[var(--qm-text)] hover:bg-[var(--qm-surface-alt)]'
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
