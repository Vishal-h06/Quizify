import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, User as UserIcon, ArrowRight, Sparkles, KeyRound } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { TROPHY_EMBLEM_URL } from '../lib/constants';
import { isFirebaseConfigured, firebaseProjectId } from '../lib/firebase';

type AuthMode = 'login' | 'signup' | 'forgot';

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${host}" is not authorized for Firebase Authentication in project "${firebaseProjectId || 'your project'}". Add "${host}" under Authentication -> Settings -> Authorized domains in Firebase Console.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return `Email/Password sign-in is not yet enabled in Firebase Console (${firebaseProjectId || 'your project'}). Enable Email/Password under Authentication -> Sign-in method, or use Continue with Google.`;
  }
  if (code === 'auth/email-already-in-use') return 'An account with this email already exists. Try signing in.';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  if (code === 'auth/weak-password') return 'Choose a password with at least 6 characters.';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google Sign-In window was closed before completing. Please try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by your browser. Allow popups for this site and try again.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with the same email using a different sign-in method.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while contacting Firebase. Check your connection and try again.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (code === 'permission-denied') {
    return 'Signed in, but profile setup was blocked by Firestore rules. Please try signing in again.';
  }
  return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
}

export function AuthPage({ mode }: { mode: AuthMode }) {
  const { signInWithGoogle, signInWithEmail, registerWithEmail, sendPasswordReset, enterGuestMode } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        showToast('Welcome back to QuizMaster!', 'success');
        navigate('/');
      } else if (mode === 'signup') {
        await registerWithEmail(username, email, password);
        showToast('Account created! Check your inbox to verify your email.', 'success');
        navigate('/');
      } else {
        await sendPasswordReset(email);
        setResetSent(true);
        showToast('Password reset link sent to your email.', 'success');
      }
    } catch (err) {
      console.error('Email auth error:', err);
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      await signInWithGoogle();
      showToast('Signed in with Google!', 'success');
      navigate('/');
    } catch (err) {
      console.error('Google auth error:', err);
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = () => {
    enterGuestMode(username.trim() || 'Guest Explorer');
    showToast('Entered Guest Mode — sign up anytime to save your scores!', 'info');
    navigate('/');
  };

  return (
    <div className="min-h-screen qm-canvas flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left playful green hero panel */}
        <div className="lg:col-span-5 qm-card p-6 sm:p-8 bg-[#20BF78] text-[#102D20] flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-[#07140F] shadow-[0_4px_0_rgba(7,20,15,0.45)]">
              <img
                src={TROPHY_EMBLEM_URL}
                alt="QuizMaster Trophy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-[#07140F]">
              QuizMaster
            </h1>
            <p className="text-sm sm:text-base font-semibold text-[#102D20] leading-relaxed">
              Play Today’s Challenge, sprint through 60-second Blitz rounds, master your favorite categories, and battle friends in live trivia rooms.
            </p>
          </div>

          <div className="space-y-2.5 text-xs font-bold text-[#07140F]">
            <div className="flex items-center justify-between py-2 border-t border-[#07140F]/25">
              <span>5 Game Modes + Live Friends</span>
              <span className="font-mono">8 Categories</span>
            </div>
            <div className="flex items-center justify-between py-2 border-t border-[#07140F]/25">
              <span>Streaks, XP & Badges</span>
              <span className="font-mono">10 Themes</span>
            </div>
          </div>
        </div>

        {/* Right auth card */}
        <div className="lg:col-span-7 qm-card p-6 sm:p-8 flex flex-col justify-center">
          {!isFirebaseConfigured && (
            <div className="mb-5 p-4 rounded-2xl bg-[#FFE681] text-[#51451C] border-2 border-[var(--qm-border)] text-xs font-semibold space-y-1">
              <p className="font-bold text-[#17150A]">Firebase configuration missing</p>
              <p>
                Configure your Firebase project in firebase-applet-config.json to save accounts, leaderboards, and stats. You can still test gameplay in Guest Mode below.
              </p>
            </div>
          )}

          <div className="mb-6">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--qm-heading)]">
              {mode === 'login' && 'Welcome back!'}
              {mode === 'signup' && 'Create your player profile'}
              {mode === 'forgot' && 'Reset your password'}
            </h2>
            <p className="text-sm text-[var(--qm-secondary)] mt-1">
              {mode === 'login' && 'Sign in to keep your streaks, XP level, and leaderboard rank.'}
              {mode === 'signup' && 'Join QuizMaster for free to unlock badges and climb the podium.'}
              {mode === 'forgot' && 'Enter your email and we will send you a password reset link.'}
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3.5 rounded-2xl bg-[#FB7185]/20 border-2 border-[#FB7185] text-sm font-medium text-[var(--qm-heading)] space-y-2">
              <p>{errorMsg}</p>
              {errorMsg.includes('Authorized domains') && firebaseProjectId && (
                <a
                  href={`https://console.firebase.google.com/project/${firebaseProjectId}/authentication/settings`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs font-bold text-[#60A5FA] underline"
                >
                  Open Firebase Authorized Domains →
                </a>
              )}
              {errorMsg.includes('Sign-in method') && firebaseProjectId && (
                <a
                  href={`https://console.firebase.google.com/project/${firebaseProjectId}/authentication/providers`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs font-bold text-[#60A5FA] underline"
                >
                  Open Firebase Sign-in Providers →
                </a>
              )}
            </div>
          )}

          {resetSent && mode === 'forgot' && (
            <div className="mb-4 p-3.5 rounded-2xl bg-[#20BF78]/20 border-2 border-[#20BF78] text-sm font-medium text-[var(--qm-heading)]">
              Check your email inbox for the reset link, then return to sign in.
            </div>
          )}

          {mode !== 'forgot' && (
            <div className="mb-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={loading || !isFirebaseConfigured}
                  onClick={handleGoogle}
                  className="qm-btn-tactile min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#FFF8E7] text-[#07140F] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
                    <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.8-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24z" />
                    <path fill="#FBBC05" d="M5.2 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.7H1.2C.4 8.3 0 10.1 0 12s.4 3.7 1.2 5.3l4-3.1z" />
                    <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.7l4 3.1c1-2.9 3.6-5 6.8-5z" />
                  </svg>
                  Continue with Google
                </button>

                <button
                  type="button"
                  onClick={handleGuest}
                  className="qm-btn-tactile min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#FFE681] text-[#17150A] font-bold text-sm flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  Play as Guest
                </button>
              </div>

              <div className="flex items-center gap-3 mt-5 text-xs font-semibold text-[var(--qm-muted)]">
                <span className="h-px flex-1 bg-[var(--qm-border-subtle)]" />
                <span>or use email &amp; password</span>
                <span className="h-px flex-1 bg-[var(--qm-border-subtle)]" />
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1.5" htmlFor="qm-username">
                  Username
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[var(--qm-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="qm-username"
                    type="text"
                    required
                    minLength={2}
                    maxLength={32}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. CleverFox"
                    className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-2 border-[var(--qm-border-subtle)] focus:border-[#20BF78] focus:outline-none text-sm font-medium"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1.5" htmlFor="qm-email">
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--qm-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="qm-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-2 border-[var(--qm-border-subtle)] focus:border-[#20BF78] focus:outline-none text-sm font-medium"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-[var(--qm-muted)]" htmlFor="qm-password">
                    Password
                  </label>
                  {mode === 'login' && (
                    <Link to="/forgot-password" className="text-xs font-bold text-[#60A5FA] hover:underline">
                      Forgot password?
                    </Link>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--qm-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="qm-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-2 border-[var(--qm-border-subtle)] focus:border-[#20BF78] focus:outline-none text-sm font-medium"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !isFirebaseConfigured}
              className="qm-btn-tactile w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {mode === 'forgot' ? <KeyRound className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              <span>
                {loading
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign In'
                    : mode === 'signup'
                      ? 'Create Account'
                      : 'Send Reset Link'}
              </span>
            </button>
          </form>

          <div className="mt-6 text-center text-sm text-[var(--qm-secondary)]">
            {mode === 'login' && (
              <>
                New to QuizMaster?{' '}
                <Link to="/signup" className="font-bold text-[#60A5FA] hover:underline">
                  Create an account
                </Link>
              </>
            )}
            {mode === 'signup' && (
              <>
                Already have an account?{' '}
                <Link to="/login" className="font-bold text-[#60A5FA] hover:underline">
                  Sign in
                </Link>
              </>
            )}
            {mode === 'forgot' && (
              <Link to="/login" className="font-bold text-[#60A5FA] hover:underline">
                Back to Sign In
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
