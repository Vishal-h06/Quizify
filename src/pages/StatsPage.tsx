import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Flame,
  Snowflake,
  Trophy,
  Award,
  Sparkles,
  Crown,
  CalendarCheck,
  Zap,
  Timer,
  Heart,
  Users,
  Gem,
  Medal,
  Lock,
  CheckCircle2,
  TrendingUp,
  LogIn,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { fetchActiveCategories, fetchUserCategoryStats, fetchUserGameSessions } from '../services/gameService';
import { BADGE_CATALOG, CATEGORY_PRESETS, formatDuration, xpProgress } from '../lib/constants';
import { Avatar } from '../components/ui/Avatar';
import type { CategoryDoc, GameSessionRecord, UserCategoryStats } from '../types/game';

const BADGE_ICON_MAP: Record<string, typeof Trophy> = {
  Sparkles,
  Crown,
  CalendarCheck,
  Flame,
  Zap,
  Timer,
  Heart,
  Award,
  Users,
  Gem,
  Medal,
  Trophy,
};

export function StatsPage() {
  const { firebaseUser, profile, isGuest, needsEmailVerification, guestName, guestAvatar, loginWithGoogle } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'progress' | 'badges' | 'categories'>('progress');
  const [sessions, setSessions] = useState<GameSessionRecord[]>([]);
  const [catStats, setCatStats] = useState<UserCategoryStats | null>(null);
  const [categories, setCategories] = useState<CategoryDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [googleBusy, setGoogleBusy] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const cats = await fetchActiveCategories().catch(() => []);
        if (!active) return;
        setCategories(cats);

        if (firebaseUser?.emailVerified && profile) {
          const [sess, stats] = await Promise.all([
            fetchUserGameSessions(firebaseUser.uid).catch(() => []),
            fetchUserCategoryStats(firebaseUser.uid).catch(() => null),
          ]);
          if (!active) return;
          setSessions(sess);
          setCatStats(stats);
        } else if (active) {
          setSessions([]);
          setCatStats(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [firebaseUser, profile]);

  const level = profile?.level ?? 1;
  const xp = profile?.xp ?? 0;
  const { currentInLevel, requiredForNext, percent } = xpProgress(xp, level);
  const totalPoints = profile?.totalPoints ?? 0;
  const gamesPlayed = profile?.gamesPlayed ?? 0;
  const questionsAnswered = profile?.questionsAnswered ?? 0;
  const correctAnswers = profile?.correctAnswers ?? 0;
  const accuracy = questionsAnswered > 0 ? Math.round((correctAnswers / questionsAnswered) * 100) : 0;
  const currentStreak = profile?.currentStreak ?? 0;
  const bestStreak = profile?.bestStreak ?? 0;
  const streakFreezes = profile?.streakFreezes ?? 0;
  const unlockedSet = useMemo(() => new Set(profile?.unlockedBadges || []), [profile?.unlockedBadges]);

  const categoryBreakdown = useMemo(() => {
    const sourceCats =
      categories.length > 0
        ? categories.map((c) => ({ id: c.id, name: c.name, color: c.color }))
        : CATEGORY_PRESETS.map((c) => ({ id: c.id, name: c.name, color: c.color }));

    return sourceCats.map((cat) => {
      const played = Number(catStats?.categoryPlayed?.[cat.id] || 0);
      const correct = Number(catStats?.categoryCorrect?.[cat.id] || 0);
      const acc = played > 0 ? Math.round((correct / played) * 100) : null;
      const masteryBest = Number(catStats?.masteryBest?.[cat.id] || 0);
      return { ...cat, played, correct, accuracy: acc, masteryBest };
    });
  }, [categories, catStats]);

  const playedCategories = useMemo(
    () => categoryBreakdown.filter((c) => c.played > 0 && c.accuracy !== null),
    [categoryBreakdown],
  );
  const bestCategory = useMemo(() => {
    if (!playedCategories.length) return null;
    return [...playedCategories].sort((a, b) => (b.accuracy ?? 0) - (a.accuracy ?? 0) || b.played - a.played)[0];
  }, [playedCategories]);
  const weakestCategory = useMemo(() => {
    if (playedCategories.length < 2) return null;
    return [...playedCategories].sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0) || b.played - a.played)[0];
  }, [playedCategories]);

  const chartSessions = useMemo(() => [...sessions].slice(0, 12).reverse(), [sessions]);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--qm-heading)]">Your Stats</h1>
          <p className="text-sm text-[var(--qm-secondary)] mt-0.5">
            Track your progress, streak milestones, unlocked badges, and category strengths.
          </p>
        </div>
      </div>

      {(isGuest || needsEmailVerification) && (
        <section className="qm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-[#60A5FA]/70">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--qm-heading)]">
              {needsEmailVerification ? 'Verify Email to Sync Match Stats' : 'Sign In to Save Permanent Stats & Badges'}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--qm-secondary)] mt-0.5">
              {needsEmailVerification
                ? 'Verify your email address so QuizMaster can record your XP, streaks, and match history.'
                : 'Guest practice games do not save permanently. Sign in with Google or email to unlock stats & badges.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {isGuest && (
              <button
                type="button"
                disabled={googleBusy}
                onClick={async () => {
                  setGoogleBusy(true);
                  try {
                    await loginWithGoogle();
                    showToast('Signed in with Google!', 'success');
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Google Sign-In failed.', 'error');
                  } finally {
                    setGoogleBusy(false);
                  }
                }}
                className="qm-btn-tactile px-4 py-2 rounded-xl bg-[#FFFFFF] text-[#07140F] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                {googleBusy ? 'Connecting...' : 'Continue with Google'}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="qm-btn-tactile px-4 py-2 rounded-xl bg-[#20BF78] text-white font-extrabold text-xs cursor-pointer"
            >
              {needsEmailVerification ? 'Verify Account' : 'Email Sign In'}
            </button>
          </div>
        </section>
      )}


      {/* TOP PROFILE & STREAK SUMMARY CARD */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Avatar + Total Points + Level/XP */}
        <div className="lg:col-span-7 qm-card p-6 flex flex-col justify-between gap-5">
          <div className="flex items-center gap-4">
            <Avatar src={profile?.avatarUrl || guestAvatar} name={profile?.username || guestName} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--qm-muted)]">Total Points</p>
              <p className="font-display text-4xl sm:text-5xl font-bold text-[#20BF78] tabular-nums leading-none mt-1">
                {totalPoints.toLocaleString()}
              </p>
              <p className="text-sm font-semibold text-[var(--qm-secondary)] mt-1.5 truncate">
                {profile?.username || guestName} · Level {level}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="text-[var(--qm-muted)]">Level {level} XP Progress</span>
              <span className="font-bold text-[var(--qm-heading)]">
                {currentInLevel.toLocaleString()} / {requiredForNext.toLocaleString()} XP
              </span>
            </div>
            <div className="h-3.5 rounded-full bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#20BF78] transition-all duration-300"
                style={{ width: `${Math.max(8, percent)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Streak Trio */}
        <div className="lg:col-span-5 grid grid-cols-3 gap-3">
          <div className="qm-card p-4 bg-[var(--qm-surface)] border-[#FB923C] text-[var(--qm-text)] flex flex-col justify-between items-center text-center gap-2">
            <Flame className="w-7 h-7 text-[#FB923C] fill-[#FB923C]" />
            <p className="font-display text-3xl font-bold tabular-nums leading-none text-[#FB923C]">{currentStreak}</p>
            <p className="text-xs font-extrabold leading-tight text-[var(--qm-heading)]">Daily Streak</p>
          </div>
          <div className="qm-card p-4 bg-[var(--qm-surface)] border-[#FFE681] text-[var(--qm-text)] flex flex-col justify-between items-center text-center gap-2">
            <Trophy className="w-7 h-7 text-[#FFE681]" />
            <p className="font-display text-3xl font-bold tabular-nums leading-none text-[#FFE681]">{bestStreak}</p>
            <p className="text-xs font-extrabold leading-tight text-[var(--qm-heading)]">Best Streak</p>
          </div>
          <div className="qm-card p-4 bg-[var(--qm-surface)] border-[#60A5FA] text-[var(--qm-text)] flex flex-col justify-between items-center text-center gap-2">
            <Snowflake className="w-7 h-7 text-[#60A5FA]" />
            <p className="font-display text-3xl font-bold tabular-nums leading-none text-[#60A5FA]">{streakFreezes}</p>
            <p className="text-xs font-extrabold leading-tight text-[var(--qm-heading)]">Streak Freezes</p>
          </div>
        </div>
      </section>

      {/* THREE SEGMENTED TABS: PROGRESS | BADGES | CATEGORIES */}
      <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-[var(--qm-surface)] border-2 border-[var(--qm-border-subtle)] max-w-md">
        {(
          [
            { id: 'progress', label: 'Progress' },
            { id: 'badges', label: `Badges (${unlockedSet.size}/${BADGE_CATALOG.length})` },
            { id: 'categories', label: 'Categories' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
              tab === t.id
                ? 'bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] border border-[var(--qm-border)]'
                : 'text-[var(--qm-text)] hover:text-[var(--qm-heading)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PROGRESS */}
      {tab === 'progress' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Games Played', value: gamesPlayed.toLocaleString(), accent: 'text-[#20BF78]' },
              { label: 'Questions Answered', value: questionsAnswered.toLocaleString(), accent: 'text-[#60A5FA]' },
              { label: 'Correct Answers', value: correctAnswers.toLocaleString(), accent: 'text-[#34D399]' },
              { label: 'Overall Accuracy', value: `${accuracy}%`, accent: 'text-[#FFE681]' },
            ].map((kpi) => (
              <div key={kpi.label} className="qm-card p-5 space-y-1">
                <p className="text-xs font-bold text-[var(--qm-muted)]">{kpi.label}</p>
                <p className={`font-display text-3xl font-bold tabular-nums ${kpi.accent}`}>{kpi.value}</p>
              </div>
            ))}
          </div>

          {/* Performance Chart */}
          <div className="qm-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-[#20BF78]" />
                <h2 className="font-display text-xl font-bold text-[var(--qm-heading)]">Accuracy Performance Trend</h2>
              </div>
              <span className="text-xs font-mono text-[var(--qm-muted)]">Last {chartSessions.length} matches</span>
            </div>

            {loading ? (
              <div className="h-44 rounded-2xl bg-[var(--qm-surface-alt)] animate-pulse" />
            ) : chartSessions.length === 0 ? (
              <div className="p-8 rounded-2xl bg-[var(--qm-surface-alt)] text-center space-y-3">
                <p className="font-display text-lg font-bold text-[var(--qm-heading)]">No match history yet</p>
                <p className="text-sm text-[var(--qm-secondary)]">
                  Complete any Classic, Blitz, Mastery, Survival, Daily, or Friends match to chart your accuracy.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="qm-btn-tactile px-5 py-2.5 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm"
                >
                  Play Your First Game
                </button>
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <div className="min-w-[320px] h-48 flex items-end gap-2 sm:gap-3 pt-6 pb-2 px-2 bg-[var(--qm-surface-alt)] rounded-2xl border border-[var(--qm-border-subtle)]">
                  {chartSessions.map((s, idx) => (
                    <div key={s.id} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                      <span className="text-[11px] font-mono font-bold text-[var(--qm-heading)] tabular-nums">{s.accuracy}%</span>
                      <div
                        title={`${s.mode.toUpperCase()} (${s.categoryName}): ${s.accuracy}% · ${s.score} pts`}
                        className="w-full max-w-[38px] rounded-t-xl border-2 border-[var(--qm-border)] bg-[#20BF78] transition-all"
                        style={{ height: `${Math.max(10, Math.round(s.accuracy * 0.72))}%` }}
                      />
                      <span className="text-[10px] font-mono text-[var(--qm-muted)] uppercase">
                        #{idx + 1}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Recent Activity */}
          <div className="qm-card p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[var(--qm-heading)]">Recent Activity</h2>
            {sessions.length === 0 ? (
              <p className="text-sm text-[var(--qm-secondary)]">Your recent completed matches will appear here.</p>
            ) : (
              <div className="divide-y divide-[var(--qm-border-subtle)]">
                {sessions.slice(0, 10).map((s) => (
                  <div key={s.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-sm text-[var(--qm-heading)] capitalize">
                        {s.mode} · {s.categoryName}
                      </p>
                      <p className="text-xs text-[var(--qm-muted)] font-mono tabular-nums">
                        {s.correctCount}/{s.totalQuestions} right · {s.accuracy}% · {formatDuration(s.durationSec)}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="font-bold text-sm text-[#20BF78]">{s.score.toLocaleString()} pts</p>
                      <p className="text-xs text-[var(--qm-muted)]">+{s.xpEarned} XP</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: BADGES */}
      {tab === 'badges' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {BADGE_CATALOG.map((badge) => {
            const unlocked = unlockedSet.has(badge.id);
            const Icon = BADGE_ICON_MAP[badge.icon] || Award;
            return (
              <div
                key={badge.id}
                className="qm-card p-5 flex items-start gap-4"
              >
                <div
                  className="w-12 h-12 rounded-2xl border-2 border-[var(--qm-border)] flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: unlocked ? badge.accent : 'var(--qm-surface-alt)',
                    color: unlocked ? '#07140F' : 'var(--qm-muted)',
                  }}
                >
                  {unlocked ? <Icon className="w-6 h-6" /> : <Lock className="w-5 h-5" />}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-bold leading-tight text-[var(--qm-heading)] truncate">{badge.name}</h3>
                    {unlocked ? (
                      <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" />
                    ) : (
                      <span className="text-[11px] font-mono text-[var(--qm-muted)]">Locked</span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--qm-secondary)] leading-relaxed">{badge.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: CATEGORIES */}
      {tab === 'categories' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="qm-card p-5 bg-[#20BF78] text-[#07140F] space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#102D20]">Best Category</p>
              <p className="font-display text-2xl font-bold text-[#07140F]">
                {bestCategory ? bestCategory.name : 'Play a match to discover'}
              </p>
              {bestCategory && (
                <p className="text-xs font-mono font-bold tabular-nums text-[#102D20]">
                  {bestCategory.accuracy}% accuracy ({bestCategory.correct}/{bestCategory.played} answered)
                </p>
              )}
            </div>
            <div className="qm-card p-5 bg-[var(--qm-surface)] border-[#F472B6] text-[var(--qm-text)] space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#F472B6]">Needs Practice</p>
              <p className="font-display text-2xl font-bold text-[var(--qm-heading)]">
                {weakestCategory ? weakestCategory.name : 'Play 2+ categories to compare'}
              </p>
              {weakestCategory && (
                <p className="text-xs font-mono font-bold tabular-nums text-[var(--qm-secondary)]">
                  {weakestCategory.accuracy}% accuracy ({weakestCategory.correct}/{weakestCategory.played} answered)
                </p>
              )}
            </div>
          </div>

          <div className="qm-card p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[var(--qm-heading)]">Category-Wise Performance</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {categoryBreakdown.map((cat) => (
                <div
                  key={cat.id}
                  className="p-4 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[var(--qm-heading)] truncate">{cat.name}</span>
                    <span className="font-mono text-sm font-bold text-[var(--qm-heading)] tabular-nums">
                      {cat.accuracy !== null ? `${cat.accuracy}%` : '—'}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--qm-surface)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${cat.accuracy ?? 0}%`,
                        backgroundColor: cat.color || '#20BF78',
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono text-[var(--qm-muted)] tabular-nums">
                    <span>
                      {cat.correct}/{cat.played} correct
                    </span>
                    <span>Mastery Best: {cat.masteryBest.toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
