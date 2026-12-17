import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Heart,
  Timer,
  Trophy,
  RotateCcw,
  Home,
  LogOut,
  Sparkles,
  Award,
  Flame,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import {
  checkTodayDailyAttempt,
  fetchActiveCategories,
  fetchDailyChallengeQuestions,
  fetchGlobalGameConfig,
  fetchPlayableQuestions,
  finishGuestGame,
  finishSignedInGame,
  startGuestGame,
  submitGuestAnswer,
  submitSignedInAnswer,
} from '../services/gameService';
import {
  BADGE_CATALOG,
  CATEGORY_PRESETS,
  DEFAULT_GAME_CONFIG,
  formatDuration,
  sanitizeImageUrl,
  TROPHY_EMBLEM_URL,
} from '../lib/constants';
import { playTone } from '../lib/audio';
import { Modal } from '../components/ui/Modal';
import type {
  AnswerCheckResponse,
  DailyAttemptRecord,
  GameFinishResponse,
  GameMode,
  GlobalGameConfig,
  TriviaQuestion,
} from '../types/game';

type PlayableMode = Exclude<GameMode, 'friends'>;

const MODE_META: Record<PlayableMode, { title: string; accent: string }> = {
  classic: { title: 'Classic Trivia', accent: '#60A5FA' },
  blitz: { title: 'Blitz 60s', accent: '#FB923C' },
  mastery: { title: 'Category Mastery', accent: '#C084FC' },
  survival: { title: 'Survival Mode', accent: '#F472B6' },
  daily: { title: "Today's Challenge", accent: '#FFE681' },
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function QuizPlayPage() {
  const { mode: rawMode } = useParams<{ mode: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { firebaseUser, isAdmin, refreshProfile } = useAuth();
  const { settings } = useTheme();
  const { showToast } = useToast();

  const mode: PlayableMode = (['classic', 'blitz', 'mastery', 'survival', 'daily'].includes(rawMode || '')
    ? rawMode
    : 'classic') as PlayableMode;
  const categoryId = mode === 'daily' ? 'overall' : searchParams.get('category') || 'overall';

  const [phase, setPhase] = useState<'LOADING' | 'EMPTY' | 'DAILY_DONE' | 'PLAYING' | 'FINISHED'>('LOADING');
  const [dailyRecord, setDailyRecord] = useState<DailyAttemptRecord | null>(null);
  const [categoryName, setCategoryName] = useState('All Categories Mix');
  const [config, setConfig] = useState<GlobalGameConfig>(DEFAULT_GAME_CONFIG);
  const [sessionId, setSessionId] = useState('');
  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AnswerCheckResponse>>({});
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [score, setScore] = useState(0);
  const [speedBonusTotal, setSpeedBonusTotal] = useState(0);
  const [lives, setLives] = useState(3);
  const [timeLeft, setTimeLeft] = useState(20);
  const [imgFailed, setImgFailed] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [result, setResult] = useState<GameFinishResponse | null>(null);

  const gameStartedAtRef = useRef<number>(Date.now());
  const questionShownAtRef = useRef<number>(Date.now());
  const finishTriggeredRef = useRef<boolean>(false);
  const currentIdxRef = useRef<number>(0);
  currentIdxRef.current = currentIdx;
  const blitzAdvanceTimerRef = useRef<number | null>(null);
  const survivalFinishTimerRef = useRef<number | null>(null);
  const timedOutQuestionIdRef = useRef<string | null>(null);

  const [useLocalFallback, setUseLocalFallback] = useState(false);
  const canPersistVerified = Boolean(firebaseUser && firebaseUser.emailVerified);

  useEffect(() => {
    return () => {
      if (blitzAdvanceTimerRef.current) window.clearTimeout(blitzAdvanceTimerRef.current);
      if (survivalFinishTimerRef.current) window.clearTimeout(survivalFinishTimerRef.current);
    };
  }, []);

  const initGame = useCallback(async () => {
    if (blitzAdvanceTimerRef.current) window.clearTimeout(blitzAdvanceTimerRef.current);
    if (survivalFinishTimerRef.current) window.clearTimeout(survivalFinishTimerRef.current);
    setPhase('LOADING');
    setDailyRecord(null);
    setAnswers({});
    setSelectedChoice(null);
    setCurrentIdx(0);
    setScore(0);
    setSpeedBonusTotal(0);
    setResult(null);
    setImgFailed(false);
    finishTriggeredRef.current = false;
    timedOutQuestionIdRef.current = null;

    try {
      const [cfg, cats] = await Promise.all([fetchGlobalGameConfig(), fetchActiveCategories()]);
      setConfig(cfg);

      if (mode === 'daily' && canPersistVerified && firebaseUser) {
        const alreadyDone = await checkTodayDailyAttempt(firebaseUser.uid);
        if (alreadyDone) {
          setDailyRecord(alreadyDone);
          setPhase('DAILY_DONE');
          return;
        }
      }

      const matchedCat =
        cats.find((c) => c.id === categoryId) ||
        CATEGORY_PRESETS.find((c) => c.id === categoryId);
      setCategoryName(mode === 'daily' ? 'Daily Mix' : matchedCat ? matchedCat.name : 'All Categories Mix');
      setLives(cfg.survivalLives);

      const desiredCount =
        mode === 'daily'
          ? cfg.dailyQuestionCount
          : mode === 'classic'
            ? cfg.classicQuestionCount
            : mode === 'mastery'
              ? cfg.masteryQuestionCount
              : 40;

      let fetched: TriviaQuestion[] = [];
      if (canPersistVerified) {
        fetched =
          mode === 'daily'
            ? await fetchDailyChallengeQuestions(cfg.dailyQuestionCount)
            : await fetchPlayableQuestions(categoryId, desiredCount);
      }

      if (fetched.length > 0 && canPersistVerified) {
        setUseLocalFallback(false);
        setSessionId(`${mode}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
        setQuestions(fetched);
      } else {
        const started = await startGuestGame({ mode, categoryId, count: desiredCount });
        if (!started.questions.length) {
          setPhase('EMPTY');
          return;
        }
        setUseLocalFallback(true);
        setSessionId(started.sessionId);
        setQuestions(started.questions);
      }

      gameStartedAtRef.current = Date.now();
      questionShownAtRef.current = Date.now();
      setTimeLeft(mode === 'blitz' ? cfg.blitzDurationSeconds : cfg.classicSecondsPerQuestion);
      setPhase('PLAYING');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load trivia questions.', 'error');
      setPhase('EMPTY');
    }
  }, [canPersistVerified, categoryId, firebaseUser, mode, showToast]);

  useEffect(() => {
    initGame();
  }, [initGame]);

  const currentQuestion = questions[currentIdx];
  const currentFeedback = currentQuestion ? answers[currentQuestion.id] : undefined;

  const finalizeRun = useCallback(
    async (answeredIdsOverride?: string[], finalSpeedBonus?: number) => {
      if (finishTriggeredRef.current) return;
      finishTriggeredRef.current = true;
      setFinishing(true);
      const durationSec = Math.max(1, Math.round((Date.now() - gameStartedAtRef.current) / 1000));
      const answeredIds = answeredIdsOverride ?? Object.keys(answers);

      try {
        if (answeredIds.length === 0) {
          setResult({
            sessionId,
            score: 0,
            correctCount: 0,
            incorrectCount: 0,
            totalQuestions: questions.length || 1,
            accuracy: 0,
            durationSec,
            xpEarned: 0,
            guestUnsaved: useLocalFallback,
          });
          setPhase('FINISHED');
          return;
        }

        const res = useLocalFallback
          ? await finishGuestGame({ sessionId, durationSec })
          : await finishSignedInGame({
              sessionId,
              mode,
              categoryId,
              categoryName,
              durationSec,
              questionIds: answeredIds,
              speedBonusTotal: finalSpeedBonus ?? speedBonusTotal,
            });

        setResult(res);
        setPhase('FINISHED');
        playTone('finish', settings.soundEnabled, settings.vibrationEnabled);
        if (!useLocalFallback) {
          await refreshProfile();
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not save final results.', 'error');
        finishTriggeredRef.current = false;
      } finally {
        setFinishing(false);
      }
    },
    [
      answers,
      categoryId,
      categoryName,
      mode,
      questions.length,
      refreshProfile,
      sessionId,
      settings.soundEnabled,
      settings.vibrationEnabled,
      showToast,
      speedBonusTotal,
      useLocalFallback,
    ],
  );

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const speedBonusRef = useRef(speedBonusTotal);
  speedBonusRef.current = speedBonusTotal;
  const finalizeRef = useRef(finalizeRun);
  finalizeRef.current = finalizeRun;

  const handleSelectOption = useCallback(
    async (choiceIndex: number) => {
      if (!currentQuestion || currentFeedback || submitting || phase !== 'PLAYING') return;
      setSelectedChoice(choiceIndex);
      setSubmitting(true);
      const elapsedMs = Date.now() - questionShownAtRef.current;

      try {
        const feedback = useLocalFallback
          ? await submitGuestAnswer({
              sessionId,
              questionId: currentQuestion.id,
              selectedIndex: choiceIndex,
              elapsedMs,
            })
          : await submitSignedInAnswer({
              sessionId,
              questionId: currentQuestion.id,
              selectedIndex: choiceIndex,
              elapsedMs,
              mode,
            });

        const nextAnswers = { ...answersRef.current, [currentQuestion.id]: feedback };
        answersRef.current = nextAnswers;
        setAnswers(nextAnswers);
        const bonusDelta = feedback.isCorrect ? Math.max(0, feedback.pointsAwarded - feedback.basePoints) : 0;
        const nextSpeedBonus = speedBonusRef.current + bonusDelta;

        if (feedback.isCorrect) {
          setScore((s) => s + feedback.pointsAwarded);
          setSpeedBonusTotal(nextSpeedBonus);
          playTone('correct', settings.soundEnabled, settings.vibrationEnabled);
        } else {
          playTone('wrong', settings.soundEnabled, settings.vibrationEnabled);
          if (mode === 'survival') {
            const nextLives = Math.max(0, lives - 1);
            setLives(nextLives);
            if (nextLives === 0) {
              survivalFinishTimerRef.current = window.setTimeout(() => {
                void finalizeRef.current(Object.keys(nextAnswers), nextSpeedBonus);
              }, 950);
            }
          }
        }

        // Fast Blitz auto-advance after short feedback flash (side effects kept outside state updaters)
        if (mode === 'blitz') {
          if (blitzAdvanceTimerRef.current) window.clearTimeout(blitzAdvanceTimerRef.current);
          blitzAdvanceTimerRef.current = window.setTimeout(() => {
            const idx = currentIdxRef.current;
            if (idx + 1 >= questions.length) {
              void finalizeRef.current(Object.keys(answersRef.current), nextSpeedBonus);
              return;
            }
            questionShownAtRef.current = Date.now();
            setSelectedChoice(null);
            setImgFailed(false);
            setCurrentIdx(idx + 1);
          }, 480);
        }
      } catch (err) {
        setSelectedChoice(null);
        showToast(err instanceof Error ? err.message : 'Answer submission failed.', 'error');
      } finally {
        setSubmitting(false);
      }
    },
    [
      currentFeedback,
      currentQuestion,
      lives,
      mode,
      phase,
      questions.length,
      sessionId,
      settings.soundEnabled,
      settings.vibrationEnabled,
      showToast,
      submitting,
      useLocalFallback,
    ],
  );

  const handleSelectRef = useRef(handleSelectOption);
  handleSelectRef.current = handleSelectOption;

  // Pure countdown tick (no side effects inside state updater; Blitz never resets on option clicks)
  useEffect(() => {
    if (phase !== 'PLAYING' || exitOpen) return;

    if (mode === 'classic' || mode === 'daily') {
      if (currentFeedback || submitting) return;
      const timer = window.setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) return 0;
          if (prev <= 7) playTone('tick', settings.soundEnabled, false);
          return prev - 1;
        });
      }, 1000);
      return () => window.clearInterval(timer);
    }

    if (mode === 'blitz') {
      const timer = window.setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) return 0;
          if (prev <= 11) playTone('tick', settings.soundEnabled, false);
          return prev - 1;
        });
      }, 1000);
      return () => window.clearInterval(timer);
    }
  }, [phase, exitOpen, mode, currentFeedback, submitting, settings.soundEnabled]);

  // Trigger timeout transition safely outside interval updaters
  useEffect(() => {
    if (phase !== 'PLAYING' || exitOpen || timeLeft !== 0) return;
    if (mode === 'blitz') {
      void finalizeRef.current(Object.keys(answersRef.current), speedBonusRef.current);
      return;
    }
    if ((mode === 'classic' || mode === 'daily') && currentQuestion && !currentFeedback && !submitting) {
      if (timedOutQuestionIdRef.current === currentQuestion.id) return;
      timedOutQuestionIdRef.current = currentQuestion.id;
      void handleSelectRef.current(-1);
    }
  }, [phase, exitOpen, timeLeft, mode, currentQuestion, currentFeedback, submitting]);

  const handleNext = useCallback(() => {
    playTone('click', settings.soundEnabled, settings.vibrationEnabled);
    if (currentIdx + 1 >= questions.length) {
      void finalizeRef.current();
      return;
    }
    const nextIdx = currentIdx + 1;
    const nextQuestion = questions[nextIdx];
    const nextAlreadyAnswered = Boolean(nextQuestion && answersRef.current[nextQuestion.id]);
    setCurrentIdx(nextIdx);
    setSelectedChoice(null);
    setImgFailed(false);
    questionShownAtRef.current = Date.now();
    if ((mode === 'classic' || mode === 'daily') && !nextAlreadyAnswered) {
      timedOutQuestionIdRef.current = null;
      setTimeLeft(config.classicSecondsPerQuestion);
    }
  }, [config.classicSecondsPerQuestion, currentIdx, mode, questions, settings.soundEnabled, settings.vibrationEnabled]);

  const handlePrev = useCallback(() => {
    if (currentIdx <= 0) return;
    playTone('click', settings.soundEnabled, settings.vibrationEnabled);
    setCurrentIdx((i) => i - 1);
    setImgFailed(false);
  }, [currentIdx, settings.soundEnabled, settings.vibrationEnabled]);

  // Keyboard shortcuts (1-4 to answer, Enter for next)
  useEffect(() => {
    if (phase !== 'PLAYING' || exitOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (['1', '2', '3', '4'].includes(e.key) && !currentFeedback && !submitting) {
        handleSelectOption(Number(e.key) - 1);
      } else if (e.key === 'Enter' && currentFeedback && mode !== 'blitz') {
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentFeedback, exitOpen, handleNext, handleSelectOption, mode, phase, submitting]);

  const answeredCount = Object.keys(answers).length;
  const progressPct = questions.length > 0 ? Math.round(((currentIdx + (currentFeedback ? 1 : 0)) / questions.length) * 100) : 0;

  const unlockedBadgeMetas = useMemo(() => {
    const ids = result?.newlyUnlockedBadges || [];
    return BADGE_CATALOG.filter((b) => ids.includes(b.id));
  }, [result?.newlyUnlockedBadges]);

  // LOADING STATE
  if (phase === 'LOADING') {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <div className="qm-card p-8 text-center max-w-sm w-full space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl border-4 border-[var(--qm-primary)] border-t-transparent animate-spin" />
          <h2 className="font-display text-2xl font-bold text-[var(--qm-heading)]">Shuffling Questions...</h2>
          <p className="text-sm text-[var(--qm-secondary)]">Preparing your {MODE_META[mode].title} round.</p>
        </div>
      </div>
    );
  }

  // DAILY ALREADY COMPLETED STATE
  if (phase === 'DAILY_DONE' && dailyRecord) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <div className="qm-card p-7 text-center max-w-md w-full space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFE681] text-[#17150A] border-2 border-[var(--qm-border)] flex items-center justify-center">
            <Trophy className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-bold text-[var(--qm-heading)]">
              Today&apos;s Challenge Completed!
            </h2>
            <p className="text-sm text-[var(--qm-secondary)]">
              You already played today&apos;s 10-question daily quiz. Come back tomorrow for a fresh set!
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs font-semibold text-[var(--qm-muted)]">Score</p>
              <p className="font-mono text-2xl font-bold text-[#FFE681] tabular-nums">
                {dailyRecord.score.toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-[var(--qm-muted)]">Correct</p>
              <p className="font-mono text-2xl font-bold text-[#34D399] tabular-nums">
                {dailyRecord.correctCount}/{dailyRecord.totalQuestions}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="qm-btn-tactile w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm"
          >
            Return to Play Hub
          </button>
        </div>
      </div>
    );
  }

  // EMPTY STATE
  if (phase === 'EMPTY') {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <div className="qm-card p-7 text-center max-w-md w-full space-y-4">
          <h2 className="font-display text-2xl font-bold text-[var(--qm-heading)]">No Questions Ready Yet</h2>
          <p className="text-sm text-[var(--qm-secondary)]">
            {isAdmin
              ? 'Head to the Admin Dashboard or Play Hub to seed the 80 starter trivia questions or add custom questions to this category.'
              : 'No active trivia questions were found for this category yet. Try another category or check back soon.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="qm-btn-tactile px-5 py-2.5 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm"
            >
              Back to Play Hub
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="qm-btn-tactile px-5 py-2.5 rounded-xl bg-[#FFE681] text-[#17150A] font-bold text-sm"
              >
                Open Admin Dashboard
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // RESULTS SCREEN
  if (phase === 'FINISHED' && result) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 py-4">
        <div className="qm-card p-6 sm:p-8 text-center space-y-6">
          <div className="w-20 h-20 mx-auto rounded-3xl overflow-hidden border-2 border-[var(--qm-border)] shadow-[0_5px_0_var(--qm-shadow)]">
            <img
              src={TROPHY_EMBLEM_URL}
              alt="Round Complete"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#20BF78]">
              {MODE_META[mode].title} · {categoryName}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--qm-heading)]">
              {result.accuracy >= 80 ? 'Brilliant Run!' : result.accuracy >= 50 ? 'Nice Trivia Work!' : 'Good Warm-Up!'}
            </h1>
            {result.leveledUp && (
              <p className="inline-flex items-center gap-1.5 text-sm font-bold text-[#FFE681]">
                <Sparkles className="w-4 h-4" />
                Level Up! You reached Level {result.newLevel}!
              </p>
            )}
          </div>

          {/* Primary Score Banner */}
          <div className="p-5 rounded-2xl bg-[#20BF78] text-[#07140F] border-2 border-[var(--qm-border)] shadow-[0_4px_0_var(--qm-shadow)]">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#102D20]">Final Score</p>
            <p className="font-display text-5xl font-bold tabular-nums mt-1 text-[#07140F]">{result.score.toLocaleString()}</p>
            <p className="text-xs font-bold mt-1 font-mono tabular-nums text-[#102D20]">
              +{result.xpEarned} XP Earned
              {result.masteryBest ? ` · Personal Best: ${result.masteryBest.toLocaleString()}` : ''}
            </p>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
            <div className="p-3.5 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)]">
              <p className="text-xs text-[var(--qm-muted)] font-semibold">Correct</p>
              <p className="font-mono text-2xl font-bold text-[#34D399] tabular-nums">{result.correctCount}</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)]">
              <p className="text-xs text-[var(--qm-muted)] font-semibold">Incorrect</p>
              <p className="font-mono text-2xl font-bold text-[#FB7185] tabular-nums">{result.incorrectCount}</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)]">
              <p className="text-xs text-[var(--qm-muted)] font-semibold">Accuracy</p>
              <p className="font-mono text-2xl font-bold text-[var(--qm-heading)] tabular-nums">{result.accuracy}%</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)]">
              <p className="text-xs text-[var(--qm-muted)] font-semibold">Time Taken</p>
              <p className="font-mono text-2xl font-bold text-[var(--qm-heading)] tabular-nums">{formatDuration(result.durationSec)}</p>
            </div>
          </div>

          {/* Newly Unlocked Badges */}
          {unlockedBadgeMetas.length > 0 && (
            <div className="p-4 rounded-2xl bg-[#FFE681] text-[#17150A] border-2 border-[var(--qm-border)] text-left space-y-2">
              <p className="font-display font-bold text-base text-[#17150A] flex items-center gap-2">
                <Award className="w-5 h-5" />
                New Badge{unlockedBadgeMetas.length > 1 ? 's' : ''} Unlocked!
              </p>
              <div className="flex flex-wrap gap-2">
                {unlockedBadgeMetas.map((b) => (
                  <span key={b.id} className="px-3 py-1 rounded-xl bg-[#17150A] text-[#FFE681] text-xs font-bold">
                    {b.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Streak confirmation */}
          {typeof result.currentStreak === 'number' && result.currentStreak > 0 && (
            <p className="text-sm font-semibold text-[var(--qm-secondary)] inline-flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-[#FB923C] fill-[#FB923C]" />
              Daily streak updated to <strong className="text-[var(--qm-heading)]">{result.currentStreak} day{result.currentStreak === 1 ? '' : 's'}</strong>!
            </p>
          )}

          {/* Guest Notice */}
          {result.guestUnsaved && (
            <div className="p-4 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] flex flex-col sm:flex-row items-center justify-between gap-3 text-left">
              <p className="text-xs sm:text-sm text-[var(--qm-secondary)]">
                Playing in Guest practice mode — sign in with Google to save your XP, streaks, badges, and leaderboard rank!
              </p>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="shrink-0 px-4 py-2 rounded-xl bg-[#FFE681] text-[#17150A] font-extrabold text-xs cursor-pointer"
              >
                Sign In to Save
              </button>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            {mode !== 'daily' && (
              <button
                type="button"
                onClick={initGame}
                className="qm-btn-tactile w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-2xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm inline-flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/')}
              className="qm-btn-tactile w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-2xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] font-bold text-sm inline-flex items-center justify-center gap-2"
            >
              <Home className="w-4 h-4" />
              Return Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE PLAYING SCREEN
  return (
    <div className="space-y-5">
      {/* TOP HUD */}
      <div className="qm-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setExitOpen(true)}
            aria-label="Exit quiz"
            className="min-w-[42px] min-h-[42px] rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)] flex items-center justify-center shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="font-display text-lg font-bold leading-tight text-[var(--qm-heading)] truncate">{MODE_META[mode].title}</p>
            <p className="text-xs text-[var(--qm-muted)] truncate">
              {categoryName} · Question {currentIdx + 1}
              {mode === 'blitz' || mode === 'survival' ? ` (${answeredCount} done)` : ` of ${questions.length}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Survival Lives */}
          {mode === 'survival' && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)]">
              {Array.from({ length: config.survivalLives }).map((_, i) => (
                <Heart
                  key={i}
                  className={`w-4 h-4 ${i < lives ? 'text-[#F472B6] fill-[#F472B6]' : 'text-[#526B5C]'}`}
                />
              ))}
              <span className="text-xs font-mono font-bold text-[var(--qm-text)] tabular-nums ml-1">{lives}/{config.survivalLives}</span>
            </div>
          )}

          {/* Countdown Timer */}
          {(mode === 'classic' || mode === 'daily' || mode === 'blitz') && (
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 font-mono font-bold text-sm tabular-nums ${
                timeLeft <= 6
                  ? 'bg-[#FB7185] text-[#1C040A] border-[var(--qm-border)]'
                  : 'bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-[var(--qm-border-subtle)]'
              }`}
            >
              <Timer className="w-4 h-4" />
              <span>{timeLeft}s</span>
            </div>
          )}

          {/* Live Score */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFE681] text-[#17150A] border-2 border-[var(--qm-border)] font-mono font-bold text-sm tabular-nums">
            <Trophy className="w-4 h-4" />
            <span>{score.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* PROGRESS BAR */}
      <div className="h-3 rounded-full bg-[var(--qm-surface)] border-2 border-[var(--qm-border-subtle)] overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${mode === 'blitz' ? Math.round((timeLeft / config.blitzDurationSeconds) * 100) : Math.max(4, progressPct)}%`,
            backgroundColor: MODE_META[mode].accent,
          }}
        />
      </div>

      {/* QUESTION STAGE */}
      {currentQuestion && (
        <div className="qm-card p-5 sm:p-7 space-y-6">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--qm-muted)]">
            <span className="capitalize">
              {currentQuestion.difficulty} difficulty · {currentQuestion.points} base pts
            </span>
            <span className="font-mono tabular-nums">#{currentIdx + 1}</span>
          </div>

          {sanitizeImageUrl(currentQuestion.imageUrl) && !imgFailed && (
            <div className="rounded-2xl overflow-hidden border-2 border-[var(--qm-border-subtle)] max-h-64 bg-black/20 flex items-center justify-center">
              <img
                src={sanitizeImageUrl(currentQuestion.imageUrl)}
                alt="Trivia clue"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full max-h-64 object-cover"
              />
            </div>
          )}

          <h2 className="font-display text-xl sm:text-2xl font-bold leading-snug text-[var(--qm-heading)]">
            {currentQuestion.text}
          </h2>

          {/* 4 ANSWER OPTIONS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {currentQuestion.options.map((opt, idx) => {
              const isLocked = Boolean(currentFeedback);
              const isCorrectOption = isLocked && currentFeedback?.correctIndex === idx;
              const isChosenOption =
                (isLocked && currentFeedback?.lockedChoice === idx) || (!isLocked && selectedChoice === idx);
              const isWrongChosen = isLocked && isChosenOption && !isCorrectOption;

              let tileClass =
                'bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)] hover:-translate-y-0.5';
              let chipClass = 'bg-[var(--qm-surface)] text-[var(--qm-heading)] border border-[var(--qm-border-subtle)]';
              if (isCorrectOption) {
                tileClass = 'bg-[#20BF78] text-[#07140F] border-[var(--qm-border)] shadow-[0_4px_0_var(--qm-shadow)]';
                chipClass = 'bg-[#07140F] text-[#FFFFFF]';
              } else if (isWrongChosen) {
                tileClass = 'bg-[#FB7185] text-[#1C040A] border-[var(--qm-border)] shadow-[0_4px_0_var(--qm-shadow)]';
                chipClass = 'bg-[#1C040A] text-[#FFFFFF]';
              } else if (isChosenOption) {
                tileClass = 'bg-[#FFE681] text-[#17150A] border-[var(--qm-border)]';
                chipClass = 'bg-[#17150A] text-[#FFE681]';
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={isLocked || submitting}
                  onClick={() => handleSelectOption(idx)}
                  className={`min-h-[58px] p-4 rounded-2xl border-2 text-left font-semibold text-sm sm:text-base transition-all flex items-center gap-3.5 disabled:cursor-default ${tileClass}`}
                >
                  <span className={`w-8 h-8 rounded-xl flex items-center justify-center font-mono font-bold text-xs shrink-0 ${chipClass}`}>
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span className="flex-1 leading-snug">{opt}</span>
                  {isCorrectOption && <CheckCircle2 className="w-5 h-5 shrink-0" />}
                  {isWrongChosen && <XCircle className="w-5 h-5 shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* FEEDBACK & EXPLANATION BANNER */}
          {currentFeedback && (
            <div
              className={`p-4 rounded-2xl border-2 space-y-1.5 ${
                currentFeedback.isCorrect
                  ? 'bg-[var(--qm-surface-alt)] border-[#20BF78] text-[var(--qm-text)]'
                  : 'bg-[var(--qm-surface-alt)] border-[#FB7185] text-[var(--qm-text)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-bold text-sm text-[var(--qm-heading)]">
                <span className="inline-flex items-center gap-1.5">
                  {currentFeedback.isCorrect ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#34D399]" />
                      Correct Answer!
                    </>
                  ) : currentFeedback.lockedChoice === -1 ? (
                    <>
                      <XCircle className="w-4 h-4 text-[#FB7185]" />
                      Time’s Up!
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-[#FB7185]" />
                      Not Quite!
                    </>
                  )}
                </span>
                {currentFeedback.pointsAwarded > 0 && (
                  <span className="font-mono text-xs font-bold text-[#34D399] tabular-nums">
                    +{currentFeedback.pointsAwarded} pts
                  </span>
                )}
              </div>
              {currentFeedback.explanation && (
                <p className="text-xs sm:text-sm text-[var(--qm-text)] leading-relaxed">
                  {currentFeedback.explanation}
                </p>
              )}
            </div>
          )}

          {/* CONTROLS FOOTER */}
          <div className="flex items-center justify-between gap-3 pt-2">
            {mode !== 'blitz' && mode !== 'survival' ? (
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={handlePrev}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border border-[var(--qm-border-subtle)] text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-45"
              >
                <ArrowLeft className="w-4 h-4" />
                Previous
              </button>
            ) : (
              <button
                type="button"
                disabled={finishing}
                onClick={() => finalizeRun()}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border border-[var(--qm-border-subtle)] text-xs font-bold"
              >
                End Run Early
              </button>
            )}

            {mode !== 'blitz' && (
              <button
                type="button"
                disabled={!currentFeedback || finishing || (mode === 'survival' && lives === 0)}
                onClick={handleNext}
                className="qm-btn-tactile min-h-[48px] px-6 py-3 rounded-2xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm inline-flex items-center gap-2 disabled:opacity-45"
              >
                <span>
                  {finishing
                    ? 'Saving...'
                    : currentIdx + 1 >= questions.length
                      ? 'See Final Results'
                      : 'Next Question'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* EXIT CONFIRMATION MODAL */}
      <Modal
        open={exitOpen}
        onClose={() => setExitOpen(false)}
        title="Leave this trivia run?"
        subtitle="Your unfinished round progress will be discarded."
      >
        <div className="flex flex-col sm:flex-row justify-end gap-3">
          <button
            type="button"
            onClick={() => setExitOpen(false)}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border border-[var(--qm-border-subtle)] font-bold text-sm"
          >
            Keep Playing
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="qm-btn-tactile min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FB7185] text-[#1C040A] font-bold text-sm"
          >
            Exit to Home
          </button>
        </div>
      </Modal>
    </div>
  );
}
