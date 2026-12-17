import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Calendar,
  Zap,
  Target,
  Heart,
  Clock,
  Check,
  X,
  Flame,
  Play,
  Sparkles,
  ArrowRight,
  Database,
  ShieldCheck,
  Plus,
  PenSquare,
  FileText,
  Globe,
  KeyRound,
  LogIn,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import {
  fetchActiveCategories,
  fetchFriendProfiles,
  fetchGlobalGameConfig,
  fetchUserCategoryStats,
  fetchUserDailyAttempts,
  seedStarterBankAdmin,
} from '../services/gameService';
import {
  CATEGORY_PRESETS,
  DEFAULT_GAME_CONFIG,
  getLast7DateKeys,
  getTodayDateKey,
  PRESET_AVATARS,
  xpProgress,
} from '../lib/constants';
import { playTone } from '../lib/audio';
import { Avatar } from '../components/ui/Avatar';
import { Modal } from '../components/ui/Modal';
import type { CategoryDoc, DailyAttemptRecord, GameMode, GlobalGameConfig, UserCategoryStats, UserProfile } from '../types/game';

export function HomePage() {
  const {
    firebaseUser,
    profile,
    isGuest,
    needsEmailVerification,
    guestName,
    guestAvatar,
    isAdmin,
    loginWithGoogle,
    resendVerification,
    reloadAuthUser,
  } = useAuth();
  const { settings } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [categories, setCategories] = useState<CategoryDoc[]>([]);
  const [dailyAttempts, setDailyAttempts] = useState<DailyAttemptRecord[]>([]);
  const [userStats, setUserStats] = useState<UserCategoryStats | null>(null);
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [gameConfig, setGameConfig] = useState<GlobalGameConfig>(DEFAULT_GAME_CONFIG);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const [pickerMode, setPickerMode] = useState<Exclude<GameMode, 'daily' | 'friends'> | null>(null);
  const [joinQuizCode, setJoinQuizCode] = useState('');

  const loadHub = async () => {
    setLoading(true);
    try {
      const [cats, cfg] = await Promise.all([fetchActiveCategories(), fetchGlobalGameConfig()]);
      setCategories(cats);
      setGameConfig(cfg);

      if (firebaseUser?.emailVerified && profile) {
        const [attempts, stats, friendDocs] = await Promise.all([
          fetchUserDailyAttempts(firebaseUser.uid).catch(() => []),
          fetchUserCategoryStats(firebaseUser.uid).catch(() => null),
          fetchFriendProfiles(profile.friends || []).catch(() => []),
        ]);
        setDailyAttempts(attempts);
        setUserStats(stats);
        setFriends(friendDocs);
      } else {
        setDailyAttempts([]);
        setUserStats(null);
        setFriends([]);
      }
    } catch (err) {
      console.error('Hub load error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUser?.uid, firebaseUser?.emailVerified, profile?.gamesPlayed]);

  const handleQuickGoogleSignIn = async () => {
    setGoogleBusy(true);
    try {
      await loginWithGoogle();
      showToast('Signed in with Google!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google Sign-In failed.', 'error');
    } finally {
      setGoogleBusy(false);
    }
  };

  const displayName = profile?.username || firebaseUser?.displayName || guestName || 'Trivia Player';
  const avatarUrl = profile?.avatarUrl || firebaseUser?.photoURL || guestAvatar;
  const level = profile?.level ?? 1;
  const xp = profile?.xp ?? 0;
  const streak = profile?.currentStreak ?? 0;
  const { currentInLevel, requiredForNext, percent } = xpProgress(xp, level);

  const todayKey = getTodayDateKey();
  const last7Days = useMemo(() => getLast7DateKeys(), []);
  const completedDaySet = useMemo(() => new Set(dailyAttempts.map((a) => a.dateKey)), [dailyAttempts]);
  const todayAttempt = useMemo(() => dailyAttempts.find((a) => a.dateKey === todayKey), [dailyAttempts, todayKey]);

  const friendShowcaseAvatars = useMemo(() => {
    if (friends.length > 0) {
      return friends.slice(0, 4).map((f) => ({ name: f.username, url: f.avatarUrl }));
    }
    return PRESET_AVATARS.map((a) => ({ name: a.label, url: a.url }));
  }, [friends]);

  const effectiveCategories = useMemo(() => {
    if (categories.length > 0) return categories;
    return CATEGORY_PRESETS.map((c, idx) => ({
      id: c.id,
      name: c.name,
      slug: c.id,
      description: '',
      icon: c.icon,
      color: c.color,
      active: true,
      order: idx + 1,
    }));
  }, [categories]);

  const handleQuickSeed = async () => {
    setSeeding(true);
    try {
      const res = await seedStarterBankAdmin();
      showToast(`Seeded ${res.categoriesAdded} categories and ${res.questionsAdded} trivia questions!`, 'success');
      await loadHub();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Seeding failed.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const launchMode = (mode: Exclude<GameMode, 'daily' | 'friends'>, categoryId: string) => {
    playTone('click', settings.soundEnabled, settings.vibrationEnabled);
    setPickerMode(null);
    navigate(`/play/${mode}?category=${encodeURIComponent(categoryId)}`);
  };

  const soloModes = [
    {
      id: 'classic' as const,
      title: 'Classic',
      summary: `${gameConfig.classicQuestionCount} timed questions`,
      detail: `${gameConfig.classicSecondsPerQuestion}s per question · Pick a category`,
      accentHex: '#60A5FA',
      iconBg: 'bg-[#60A5FA] text-[#07140F]',
      icon: Clock,
    },
    {
      id: 'blitz' as const,
      title: 'Blitz',
      summary: `${gameConfig.blitzDurationSeconds}-second sprint`,
      detail: 'Answer as fast as you can before zero',
      accentHex: '#FB923C',
      iconBg: 'bg-[#FB923C] text-[#07140F]',
      icon: Zap,
    },
    {
      id: 'mastery' as const,
      title: 'Mastery',
      summary: `${gameConfig.masteryQuestionCount} deep questions`,
      detail: 'Single category · Beat your personal best',
      accentHex: '#C084FC',
      iconBg: 'bg-[#C084FC] text-[#07140F]',
      icon: Target,
    },
    {
      id: 'survival' as const,
      title: 'Survival',
      summary: `${gameConfig.survivalLives} lives · Endless run`,
      detail: 'One mistake costs a heart · Survive!',
      accentHex: '#F472B6',
      iconBg: 'bg-[#F472B6] text-[#07140F]',
      icon: Heart,
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* TOP PLAYER HEADER */}
      <header className="qm-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <Avatar src={avatarUrl} name={displayName} size="md" />
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight truncate text-[var(--qm-heading)]">
              Hi, {displayName}!
            </h1>
            <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-xs sm:text-sm text-[var(--qm-secondary)] font-medium mt-0.5">
              <span className="font-bold text-[#20BF78]">Level {level}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[var(--qm-text)]">{xp.toLocaleString()} XP</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#FB923C] font-bold">
                <Flame className="w-3.5 h-3.5 fill-[#FB923C]" />
                {streak} day streak
              </span>
            </div>
          </div>
        </div>

        {/* XP Progress Meter */}
        <div className="sm:w-64 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[var(--qm-muted)]">
            <span>Next level progress</span>
            <span className="font-bold text-[var(--qm-heading)]">
              {currentInLevel}/{requiredForNext} XP
            </span>
          </div>
          <div className="h-3 rounded-full bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#20BF78] transition-all duration-300"
              style={{ width: `${Math.max(8, percent)}%` }}
            />
          </div>
        </div>
      </header>

      {/* GUEST SIGN-IN OR VERIFICATION BANNER */}
      {isGuest ? (
        <section className="qm-card p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-[#60A5FA]/70">
          <div className="space-y-0.5">
            <p className="font-display text-base sm:text-lg font-bold text-[var(--qm-heading)]">
              Playing in Guest Practice Mode
            </p>
            <p className="text-xs sm:text-sm text-[var(--qm-secondary)]">
              Sign in with Google or email to save XP, build streaks, climb leaderboards, and create custom quizzes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={googleBusy}
              onClick={() => void handleQuickGoogleSignIn()}
              className="qm-btn-tactile min-h-[42px] px-4 py-2 rounded-xl bg-[#FFFFFF] text-[#07140F] border-[#E8E4D5] font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              {googleBusy ? 'Connecting...' : 'Continue with Google'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20BF78] text-white border border-[var(--qm-border)] font-extrabold text-xs sm:text-sm hover:brightness-110 transition cursor-pointer"
            >
              Email Sign In / Sign Up
            </button>
          </div>
        </section>
      ) : needsEmailVerification ? (
        <section className="qm-card p-4 sm:px-5 bg-[#FFE681] text-[#17150A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <MailCheck className="w-5 h-5 shrink-0 mt-0.5 text-[#17150A]" />
            <div>
              <p className="font-display text-base font-bold text-[#17150A]">Verify your email to save progress</p>
              <p className="text-xs text-[#51451C] font-semibold">
                Check {firebaseUser?.email} for a verification link, then click Refresh Status.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                void resendVerification()
                  .then(() => showToast('Verification email sent!', 'success'))
                  .catch((e) => showToast(e instanceof Error ? e.message : 'Could not resend email.', 'error'))
              }
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FFF8E7] text-[#17150A] border border-[#17150A] text-xs font-extrabold cursor-pointer"
            >
              Resend Email
            </button>
            <button
              type="button"
              onClick={() =>
                void reloadAuthUser().then((ok) =>
                  showToast(ok ? 'Email verified! Welcome to QuizMaster.' : 'Not verified yet — please click the link in your email.', ok ? 'success' : 'info'),
                )
              }
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#07140F] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Status
            </button>
          </div>
        </section>
      ) : null}

      {/* CREATE YOUR OWN QUIZ STUDIO BAR */}
      <section className="qm-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              playTone('click', settings.soundEnabled, settings.vibrationEnabled);
              navigate('/create-quiz');
            }}
            className="qm-btn-tactile min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#20BF78] text-[#FFFFFF] border-2 border-[var(--qm-border)] font-extrabold text-sm inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            Create Quiz
          </button>

          <button
            type="button"
            onClick={() => navigate('/my-quizzes')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)] text-[var(--qm-heading)] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <PenSquare className="w-4 h-4 text-[#20BF78]" />
            My Quizzes
          </button>

          <button
            type="button"
            onClick={() => navigate('/my-quizzes?tab=drafts')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)] text-[var(--qm-text)] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#FFE681]" />
            Draft Quizzes
          </button>

          <button
            type="button"
            onClick={() => navigate('/my-quizzes?tab=published')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)] text-[var(--qm-text)] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Globe className="w-4 h-4 text-[#60A5FA]" />
            Published Quizzes
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const code = joinQuizCode.trim().toUpperCase();
            if (!code) return;
            navigate(`/quiz/${encodeURIComponent(code)}`);
          }}
          className="flex items-center gap-2 w-full lg:w-auto"
        >
          <div className="relative flex-1 lg:w-48">
            <KeyRound className="w-4 h-4 text-[var(--qm-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={joinQuizCode}
              onChange={(e) => setJoinQuizCode(e.target.value)}
              placeholder="Enter Quiz Code"
              aria-label="Enter Quiz Code"
              className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs sm:text-sm font-bold text-[var(--qm-heading)] placeholder:text-[var(--qm-muted)] uppercase focus:border-[#20BF78] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] hover:border-[#20BF78] text-[var(--qm-heading)] font-extrabold text-xs sm:text-sm whitespace-nowrap transition cursor-pointer"
          >
            Open Quiz
          </button>
        </form>
      </section>

      {/* ADMIN EMPTY BANK HELPER */}
      {!loading && isAdmin && categories.length === 0 && (
        <div className="qm-card p-5 bg-[#FFE681] text-[#51451C] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-6 h-6 shrink-0 mt-0.5 text-[#17150A]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#17150A]">Ready to populate your Trivia Bank?</h2>
              <p className="text-sm font-medium text-[#51451C]">
                Load all 8 categories and 80 starter trivia questions into Firestore with one click, or add custom ones in Admin.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={seeding}
              onClick={handleQuickSeed}
              className="qm-btn-tactile px-4 py-2.5 rounded-xl bg-[#07140F] text-[#FFFFFF] border-[#07140F] font-bold text-sm whitespace-nowrap disabled:opacity-60"
            >
              {seeding ? 'Seeding Bank...' : 'Seed 80 Questions'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="px-4 py-2.5 rounded-xl bg-[#FFF8E7] text-[#17150A] border-2 border-[#17150A] font-bold text-sm whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4" />
              Admin
            </button>
          </div>
        </div>
      )}

      {/* HERO ROW: PLAY WITH FRIENDS (GREEN) + TODAY'S CHALLENGE (YELLOW) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* PLAY WITH FRIENDS — Green Card (#20BF78, Heading #07140F, Body #102D20, Button text #FFFFFF) */}
        <div className="lg:col-span-7 qm-card qm-card-press p-6 sm:p-7 bg-[#20BF78] text-[#102D20] flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide uppercase text-[#102D20]">
                <Users className="w-4 h-4 text-[#07140F]" />
                Live Multiplayer Rooms
              </span>
              <span className="font-mono text-xs font-bold text-[#07140F]">2–12 Players</span>
            </div>

            <h2 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-[#07140F]">
              Play with Friends
            </h2>
            <p className="text-sm sm:text-base font-semibold text-[#102D20] max-w-lg leading-relaxed">
              Create a live trivia lobby with a 6-character room code, invite friends on phone or desktop, and race the live scoreboard together.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
            {/* Overlapping Friend Avatars */}
            <div className="flex items-center gap-3">
              <div className="flex -space-x-2.5">
                {friendShowcaseAvatars.map((f, idx) => (
                  <Avatar
                    key={`${f.name}-${idx}`}
                    src={f.url}
                    name={f.name}
                    size="sm"
                    className="border-[#07140F] ring-2 ring-[#20BF78]"
                  />
                ))}
              </div>
              <span className="text-xs font-bold text-[#102D20]">
                {friends.length > 0 ? `${friends.length} friend${friends.length === 1 ? '' : 's'} connected` : 'Host or join instantly'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                playTone('click', settings.soundEnabled, settings.vibrationEnabled);
                navigate('/friends');
              }}
              className="qm-btn-tactile min-h-[48px] px-6 py-3 rounded-2xl bg-[#07140F] text-[#FFFFFF] border-[#07140F] font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Start a Game
            </button>
          </div>
        </div>

        {/* TODAY'S CHALLENGE — Yellow Card (#FFE681, Heading #17150A, Body #51451C, Button text #17150A) */}
        <div className="lg:col-span-5 qm-card qm-card-press p-6 sm:p-7 bg-[#FFE681] text-[#51451C] flex flex-col justify-between gap-5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs font-extrabold uppercase tracking-wide text-[#51451C]">
              <span className="inline-flex items-center gap-1.5 text-[#17150A]">
                <Calendar className="w-4 h-4" />
                Daily Quiz
              </span>
              <span className="font-mono text-[#51451C]">{gameConfig.dailyQuestionCount} Questions · 1 Attempt</span>
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-[#17150A]">
              Today’s Challenge
            </h2>
            <p className="text-sm font-semibold text-[#51451C]">
              {todayAttempt
                ? `Completed today with ${todayAttempt.correctCount}/${todayAttempt.totalQuestions} right (${todayAttempt.score} pts)!`
                : 'Keep your streak alive with today’s fresh 10-question mix.'}
            </p>
          </div>

          {/* 7-Day Progress Display */}
          <div className="space-y-2">
            <div className="grid grid-cols-7 gap-1.5">
              {last7Days.map((day) => {
                const done = completedDaySet.has(day.dateKey);
                const missed = !day.isToday && !done;
                return (
                  <div key={day.dateKey} className="flex flex-col items-center gap-1">
                    <div
                      title={`${day.dateKey}: ${done ? 'Completed' : day.isToday ? 'Available today' : 'Missed'}`}
                      className={`w-9 h-9 rounded-xl border-2 border-[#17150A] flex items-center justify-center font-bold text-xs ${
                        done
                          ? 'bg-[#20BF78] text-[#07140F]'
                          : day.isToday
                            ? 'bg-[#17150A] text-[#FFE681]'
                            : 'bg-[#F3D86B] text-[#51451C]'
                      }`}
                    >
                      {done ? (
                        <Check className="w-4 h-4 stroke-[3]" />
                      ) : day.isToday ? (
                        <Sparkles className="w-4 h-4" />
                      ) : missed ? (
                        <X className="w-3.5 h-3.5" />
                      ) : null}
                    </div>
                    <span className={`text-[11px] font-bold ${day.isToday ? 'text-[#17150A]' : 'text-[#51451C]'}`}>
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={Boolean(todayAttempt)}
            onClick={() => {
              playTone('click', settings.soundEnabled, settings.vibrationEnabled);
              navigate('/play/daily');
            }}
            className={`qm-btn-tactile w-full min-h-[48px] px-5 py-3 rounded-2xl font-bold text-sm inline-flex items-center justify-center gap-2 border-[#17150A] ${
              todayAttempt
                ? 'bg-[#F3D86B] text-[#51451C] cursor-not-allowed shadow-none'
                : 'bg-[#FFF8E7] text-[#17150A]'
            }`}
          >
            {todayAttempt ? (
              <>
                <Check className="w-4 h-4" />
                Completed Today — Come Back Tomorrow
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                Play Today’s Challenge
              </>
            )}
          </button>
        </div>
      </section>

      {/* PLAY SOLO — 4 GAME-MODE CARDS (Dark cards with vivid blue/orange/purple/pink accents & cream/white text) */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--qm-heading)]">Play Solo</h2>
            <p className="text-sm text-[var(--qm-secondary)]">Choose a game mode and test your trivia speed, depth, or endurance.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {soloModes.map((mode) => {
            const Icon = mode.icon;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  playTone('click', settings.soundEnabled, settings.vibrationEnabled);
                  setPickerMode(mode.id);
                }}
                className="qm-card qm-card-press text-left p-5 flex flex-col justify-between gap-5 min-h-[192px] bg-[var(--qm-surface)] text-[var(--qm-text)]"
                style={{ borderColor: mode.accentHex }}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <div
                    className={`w-11 h-11 rounded-2xl border-2 border-[var(--qm-border)] flex items-center justify-center ${mode.iconBg}`}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <ArrowRight className="w-5 h-5" style={{ color: mode.accentHex }} />
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-display text-2xl font-bold leading-tight text-[var(--qm-heading)]">
                    {mode.title}
                  </h3>
                  <p className="text-sm font-bold" style={{ color: mode.accentHex }}>
                    {mode.summary}
                  </p>
                  <p className="text-xs font-medium text-[var(--qm-muted)] leading-snug">{mode.detail}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* CATEGORY PICKER MODAL FOR SOLO MODES */}
      <Modal
        open={Boolean(pickerMode)}
        onClose={() => setPickerMode(null)}
        title={
          pickerMode === 'classic'
            ? 'Classic Mode — Choose Category'
            : pickerMode === 'blitz'
              ? 'Blitz 60s — Choose Category'
              : pickerMode === 'mastery'
                ? 'Mastery 30 — Choose Category'
                : 'Survival (3 Lives) — Choose Category'
        }
        subtitle={
          pickerMode === 'mastery'
            ? 'Pick one category to master and set your personal best score.'
            : 'Play an all-categories mix or focus on a favorite topic.'
        }
      >
        <div className="space-y-3">
          {pickerMode && pickerMode !== 'mastery' && (
            <button
              type="button"
              onClick={() => launchMode(pickerMode, 'overall')}
              className="qm-btn-tactile w-full p-4 rounded-2xl bg-[#20BF78] text-[#07140F] font-bold text-left flex items-center justify-between gap-3"
            >
              <div>
                <p className="font-display text-lg font-bold text-[#07140F]">All Categories Mix</p>
                <p className="text-xs font-semibold text-[#102D20]">Random questions from every active trivia topic</p>
              </div>
              <Play className="w-5 h-5 fill-current shrink-0 text-[#07140F]" />
            </button>
          )}

          {effectiveCategories.length === 0 ? (
            <div className="p-5 rounded-2xl bg-[var(--qm-surface-alt)] text-center space-y-3">
              <p className="text-sm font-semibold text-[var(--qm-heading)]">No active categories in Firestore yet.</p>
              <p className="text-xs text-[var(--qm-muted)]">
                {isAdmin
                  ? 'Seed the starter question bank from the Play Hub or Admin Dashboard to unlock all 8 categories.'
                  : 'Ask an administrator to add or seed trivia categories in the Admin Dashboard.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {effectiveCategories.map((cat) => {
                const best = userStats?.masteryBest?.[cat.id] ?? 0;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => pickerMode && launchMode(pickerMode, cat.id)}
                    className="p-3.5 rounded-2xl bg-[var(--qm-surface-alt)] hover:bg-[var(--qm-surface)] border-2 border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)] transition-all text-left flex items-center justify-between gap-2 min-h-[56px]"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate text-[var(--qm-heading)]">{cat.name}</p>
                      {pickerMode === 'mastery' && (
                        <p className="text-xs font-mono text-[var(--qm-muted)] tabular-nums">
                          Best: {best.toLocaleString()} pts
                        </p>
                      )}
                    </div>
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/20"
                      style={{ backgroundColor: cat.color || '#20BF78' }}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
