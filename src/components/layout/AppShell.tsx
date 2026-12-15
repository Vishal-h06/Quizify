import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Gamepad2,
  BarChart3,
  Trophy,
  Settings,
  ShieldCheck,
  MailCheck,
  LogIn,
  Flame,
  Sparkles,
  PenSquare,
  Plus,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { TROPHY_EMBLEM_URL, xpProgress } from '../../lib/constants';
import { Avatar } from '../ui/Avatar';

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    profile,
    isGuest,
    guestName,
    guestAvatar,
    isAdmin,
    needsEmailVerification,
    resendVerification,
    refreshVerification,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [checkingVerify, setCheckingVerify] = useState(false);

  const displayName = profile?.username || (isGuest ? guestName : 'Player');
  const avatarUrl = profile?.avatarUrl || guestAvatar;
  const level = profile?.level ?? 1;
  const xp = profile?.xp ?? 0;
  const { percent } = xpProgress(xp, level);
  const streak = profile?.currentStreak ?? 0;

  const isGameplayRoute = location.pathname.startsWith('/play/') && location.pathname !== '/play';

  const navItems = [
    { to: '/', label: 'Play', icon: Gamepad2, end: true },
    { to: '/my-quizzes', label: 'My Quizzes', icon: PenSquare },
    { to: '/stats', label: 'Stats', icon: BarChart3 },
    { to: '/leaderboard', label: 'Rankings', icon: Trophy },
    { to: '/settings', label: 'Settings', icon: Settings },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];

  const handleResend = async () => {
    try {
      await resendVerification();
      showToast('Verification email sent! Check your inbox.', 'success');
    } catch {
      showToast('Could not resend verification email right now.', 'error');
    }
  };

  const handleRefreshVerify = async () => {
    setCheckingVerify(true);
    try {
      const verified = await refreshVerification();
      if (verified) {
        showToast('Email verified! Your progress will now save.', 'success');
      } else {
        showToast('Not verified yet — click the link in your email inbox first.', 'info');
      }
    } finally {
      setCheckingVerify(false);
    }
  };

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

        {/* Sidebar Player Summary Card */}
        <div className="p-4 rounded-2xl bg-[var(--qm-surface-alt)] border-2 border-[var(--qm-border-subtle)] space-y-3">
          <div className="flex items-center gap-3">
            <Avatar src={avatarUrl} name={displayName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-sm truncate text-[var(--qm-heading)]">{displayName}</p>
              <p className="text-xs text-[var(--qm-muted)] font-mono tabular-nums">
                {isGuest ? 'Guest Mode' : `Lv. ${level} · ${xp.toLocaleString()} XP`}
              </p>
            </div>
            {!isGuest && (
              <div className="flex items-center gap-1 text-xs font-mono font-bold text-[#FB923C]" title="Daily streak">
                <Flame className="w-4 h-4 fill-[#FB923C]" />
                <span>{streak}</span>
              </div>
            )}
          </div>
          {!isGuest ? (
            <div className="w-full h-2 rounded-full bg-black/30 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#20BF78] transition-all duration-300"
                style={{ width: `${Math.max(6, percent)}%` }}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/signup')}
              className="qm-btn-tactile w-full py-2 px-3 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              Save Progress — Sign Up
            </button>
          )}
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 lg:pl-68 flex flex-col min-w-0">
        {/* Email Verification Notice (Yellow) */}
        {needsEmailVerification && (
          <div className="bg-[#FFE681] text-[#17150A] border-b-2 border-[var(--qm-border)] px-4 py-3">
            <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-sm font-semibold">
              <div className="flex items-center gap-2 text-[#17150A]">
                <MailCheck className="w-5 h-5 shrink-0" />
                <span>Verify your email address to save scores, streaks, and leaderboard rankings.</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResend}
                  className="px-3 py-1.5 rounded-xl bg-[#FFF8E7] text-[#17150A] border border-[#17150A] text-xs font-bold whitespace-nowrap"
                >
                  Resend Email
                </button>
                <button
                  type="button"
                  disabled={checkingVerify}
                  onClick={handleRefreshVerify}
                  className="px-3 py-1.5 rounded-xl bg-[#07140F] text-[#FFFFFF] text-xs font-bold whitespace-nowrap disabled:opacity-60"
                >
                  {checkingVerify ? 'Checking...' : "I've Verified"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Guest Mode Banner */}
        {isGuest && (
          <div className="bg-[var(--qm-surface)] border-b-2 border-[var(--qm-border-subtle)] px-4 py-2.5">
            <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="text-[var(--qm-text)] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FFE681] shrink-0" />
                Playing as <strong className="text-[var(--qm-heading)]">{guestName}</strong>. Create a free account to save XP, streaks, and climb the leaderboard.
              </span>
              <button
                type="button"
                onClick={() => navigate('/signup')}
                className="px-3.5 py-1.5 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-xs border border-[var(--qm-border)] whitespace-nowrap"
              >
                Create Account
              </button>
            </div>
          </div>
        )}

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
