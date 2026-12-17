import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  LogIn,
  Mail,
  RefreshCw,
  Sparkles,
  User,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { TROPHY_EMBLEM_URL } from '../lib/constants';

export function AuthPage({ initialMode = 'login' }: { initialMode?: 'login' | 'signup' }) {
  const {
    firebaseUser,
    needsEmailVerification,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    sendPasswordReset,
    resendVerification,
    reloadAuthUser,
    logout,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>(initialMode);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busyGoogle, setBusyGoogle] = useState(false);
  const [busyForm, setBusyForm] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const returnTo = (location.state as { from?: string } | null)?.from || '/';

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg('');
  }, [initialMode]);

  useEffect(() => {
    if (firebaseUser && firebaseUser.emailVerified) {
      navigate(returnTo, { replace: true });
    }
  }, [firebaseUser, navigate, returnTo]);

  const handleGoogleAuth = async () => {
    setErrorMsg('');
    setBusyGoogle(true);
    try {
      await loginWithGoogle();
      showToast('Signed in with Google!', 'success');
      navigate(returnTo, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBusyGoogle(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusyForm(true);
    try {
      if (mode === 'reset') {
        await sendPasswordReset(email);
        showToast('Password reset email sent! Check your inbox.', 'success');
        setMode('login');
      } else if (mode === 'signup') {
        const user = await registerWithEmail(username, email, password);
        if (user.emailVerified) {
          showToast('Welcome to QuizMaster!', 'success');
          navigate(returnTo, { replace: true });
        } else {
          showToast('Account created! Verify your email via the link we sent you.', 'success');
        }
      } else {
        const user = await loginWithEmail(email, password);
        if (user.emailVerified) {
          showToast('Welcome back!', 'success');
          navigate(returnTo, { replace: true });
        } else {
          showToast('Please verify your email to sync stats & custom quizzes.', 'info');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBusyForm(false);
    }
  };

  // Email verification pending view
  if (firebaseUser && needsEmailVerification) {
    return (
      <div className="min-h-[82vh] flex items-center justify-center py-8 px-4">
        <div className="qm-card p-6 sm:p-8 max-w-md w-full space-y-5 text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FFE681] text-[#17150A] border-2 border-[var(--qm-border)] flex items-center justify-center">
            <Mail className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--qm-heading)]">
              Verify Your Email
            </h1>
            <p className="text-sm text-[var(--qm-secondary)] leading-relaxed">
              We sent a verification link to{' '}
              <strong className="text-[var(--qm-heading)]">{firebaseUser.email}</strong>. Click the link in your inbox, then tap Refresh below.
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={async () => {
                const ok = await reloadAuthUser();
                if (ok) {
                  showToast('Email verified! Welcome to QuizMaster.', 'success');
                  navigate(returnTo, { replace: true });
                } else {
                  showToast('Not verified yet — check your inbox or spam folder.', 'info');
                }
              }}
              className="qm-btn-tactile w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#20BF78] text-[#FFFFFF] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              I Verified My Email — Continue
            </button>

            <button
              type="button"
              onClick={async () => {
                try {
                  await resendVerification();
                  showToast('Verification email resent!', 'success');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Could not resend email.', 'error');
                }
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Resend Verification Email
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              className="text-xs font-bold text-[var(--qm-muted)] hover:text-[var(--qm-heading)] underline pt-2 cursor-pointer"
            >
              Sign out or switch account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[82vh] flex items-center justify-center py-6 px-3 sm:px-4">
      <div className="max-w-md w-full space-y-5">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--qm-secondary)] hover:text-[var(--qm-heading)] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Play Hub
        </button>

        <div className="qm-card p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="text-center space-y-3">
            <div className="w-16 h-16 mx-auto rounded-2xl overflow-hidden border-2 border-[var(--qm-border)] shadow-[0_4px_0_var(--qm-shadow)]">
              <img
                src={TROPHY_EMBLEM_URL}
                alt="QuizMaster"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <h1 className="font-display text-3xl font-bold text-[var(--qm-heading)]">
                {mode === 'signup'
                  ? 'Join QuizMaster'
                  : mode === 'reset'
                    ? 'Reset Password'
                    : 'Welcome Back!'}
              </h1>
              <p className="text-sm text-[var(--qm-secondary)] mt-1">
                {mode === 'signup'
                  ? 'Create an account to save XP, streaks, leaderboards, and custom quizzes.'
                  : mode === 'reset'
                    ? 'Enter your email to receive a password reset link.'
                    : 'Sign in to sync your trivia progress, streaks, and custom quizzes.'}
              </p>
            </div>
          </div>

          {/* Mode Tabs */}
          {mode !== 'reset' && (
            <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg('');
                }}
                className={`min-h-[42px] rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[#20BF78] text-[#FFFFFF] shadow-[0_2px_0_var(--qm-shadow)]'
                    : 'text-[var(--qm-text)] hover:text-[var(--qm-heading)]'
                }`}
              >
                <LogIn className="w-4 h-4" />
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg('');
                }}
                className={`min-h-[42px] rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-[#20BF78] text-[#FFFFFF] shadow-[0_2px_0_var(--qm-shadow)]'
                    : 'text-[var(--qm-text)] hover:text-[var(--qm-heading)]'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                Sign Up
              </button>
            </div>
          )}

          {/* Primary Google Sign-In / Sign-Up Button */}
          {mode !== 'reset' && (
            <>
              <button
                type="button"
                disabled={busyGoogle}
                onClick={handleGoogleAuth}
                className="qm-btn-tactile w-full min-h-[50px] px-5 py-3 rounded-2xl bg-[#FFF8E7] text-[#07140F] border-2 border-[#E8E4D5] font-extrabold text-sm inline-flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>
                  {busyGoogle
                    ? 'Connecting to Google...'
                    : mode === 'signup'
                      ? 'Sign Up with Google'
                      : 'Continue with Google'}
                </span>
              </button>

              <div className="relative flex items-center justify-center">
                <div className="border-t border-[var(--qm-border-subtle)] w-full" />
                <span className="px-3 text-[11px] font-extrabold uppercase tracking-wider text-[var(--qm-muted)] bg-[var(--qm-surface)] whitespace-nowrap">
                  or with email
                </span>
                <div className="border-t border-[var(--qm-border-subtle)] w-full" />
              </div>
            </>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-[#FB7185]/15 border border-[#FB7185] text-xs font-semibold text-[#FFF8E7] leading-relaxed">
              {errorMsg}
            </div>
          )}

          {/* Email / Password Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1.5" htmlFor="auth-username">
                  Player Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[var(--qm-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-username"
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. TriviaAce"
                    className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border-2 border-[var(--qm-border-subtle)] focus:border-[#20BF78] focus:outline-none text-sm font-semibold placeholder:text-[var(--qm-muted)]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1.5" htmlFor="auth-email">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--qm-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border-2 border-[var(--qm-border-subtle)] focus:border-[#20BF78] focus:outline-none text-sm font-semibold placeholder:text-[var(--qm-muted)]"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-[var(--qm-muted)]" htmlFor="auth-password">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setErrorMsg('');
                      }}
                      className="text-xs font-bold text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[var(--qm-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border-2 border-[var(--qm-border-subtle)] focus:border-[#20BF78] focus:outline-none text-sm font-semibold placeholder:text-[var(--qm-muted)]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busyForm}
              className="qm-btn-tactile w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#20BF78] text-[#FFFFFF] font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              {busyForm
                ? 'Please wait...'
                : mode === 'signup'
                  ? 'Create Account'
                  : mode === 'reset'
                    ? 'Send Reset Link'
                    : 'Sign In'}
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full text-xs font-bold text-[var(--qm-secondary)] hover:text-[var(--qm-heading)] cursor-pointer"
              >
                Back to Sign In
              </button>
            )}
          </form>

          <div className="pt-2 border-t border-[var(--qm-border-subtle)] text-center">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs font-bold text-[var(--qm-secondary)] hover:text-[#FFE681] transition cursor-pointer"
            >
              Or continue as Guest (practice rounds without saving)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
