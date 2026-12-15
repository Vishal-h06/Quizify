import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Clock,
  HelpCircle,
  Lock,
  Play,
  Share2,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { sanitizeImageUrl } from '../lib/constants';
import {
  fetchMyAttemptsForQuiz,
  fetchPublishedQuizForPlay,
  fetchQuizLeaderboard,
  formatSecondsCompact,
} from '../services/customQuizService';
import { QuizRunner } from '../components/quiz/QuizRunner';
import { ShareQuizModal } from '../components/quiz/ShareQuizModal';
import type { CustomQuiz, CustomQuizAttempt, CustomQuizQuestion } from '../types/game';

export function TakeCustomQuizPage() {
  const { codeOrId } = useParams<{ codeOrId: string }>();
  const navigate = useNavigate();
  const { firebaseUser, isGuest, needsEmailVerification, refreshVerification } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [quiz, setQuiz] = useState<CustomQuiz | null>(null);
  const [questions, setQuestions] = useState<CustomQuizQuestion[]>([]);
  const [myAttempts, setMyAttempts] = useState<CustomQuizAttempt[]>([]);
  const [leaderboard, setLeaderboard] = useState<CustomQuizAttempt[]>([]);
  const [started, setStarted] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);

  const loadQuizData = useCallback(async () => {
    if (!codeOrId || !firebaseUser || isGuest) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const loaded = await fetchPublishedQuizForPlay(codeOrId);
      if (!loaded) {
        setQuiz(null);
        setQuestions([]);
        return;
      }
      setQuiz(loaded.quiz);
      setQuestions(loaded.questions);

      const [mine, board] = await Promise.all([
        fetchMyAttemptsForQuiz(loaded.quiz.id, firebaseUser.uid),
        loaded.quiz.settings.enableLeaderboard
          ? fetchQuizLeaderboard(loaded.quiz.id)
          : Promise.resolve([]),
      ]);
      setMyAttempts(mine);
      setLeaderboard(board);
    } catch {
      showToast('Could not load this quiz.', 'error');
    } finally {
      setLoading(false);
    }
  }, [codeOrId, firebaseUser, isGuest, showToast]);

  useEffect(() => {
    void loadQuizData();
  }, [loadQuizData]);

  if (isGuest || !firebaseUser) {
    return (
      <div className="max-w-xl mx-auto qm-card p-8 text-center space-y-5 my-8">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#20BF78]/20 border border-[#20BF78] flex items-center justify-center">
          <ShieldCheck className="w-7 h-7 text-[#20BF78]" />
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--qm-heading)]">
          Sign In to Take Quiz
        </h1>
        <p className="text-sm text-[var(--qm-secondary)]">
          Quiz Code: <span className="font-mono font-extrabold text-[#FFE681]">{codeOrId}</span>. Sign in so your score is securely verified and recorded.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            to="/login"
            className="px-6 py-3 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm hover:brightness-110 transition"
          >
            Sign In / Sign Up
          </Link>
          <Link
            to="/"
            className="px-5 py-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-sm"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  if (needsEmailVerification) {
    return (
      <div className="max-w-xl mx-auto qm-card p-8 text-center space-y-4 my-8">
        <h1 className="font-display text-2xl font-extrabold text-[var(--qm-heading)]">
          Verify Email to Play
        </h1>
        <p className="text-sm text-[var(--qm-secondary)]">
          Please verify your email address so your quiz attempt can be securely graded.
        </p>
        <button
          type="button"
          onClick={async () => {
            const ok = await refreshVerification();
            if (ok) void loadQuizData();
            showToast(ok ? 'Verified!' : 'Not verified yet — check your inbox.', ok ? 'success' : 'info');
          }}
          className="px-5 py-3 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm cursor-pointer"
        >
          Refresh Verification Status
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="qm-card p-10 text-center space-y-3">
        <div className="w-9 h-9 mx-auto rounded-xl border-4 border-[#20BF78] border-t-transparent animate-spin" />
        <p className="font-display text-lg font-bold text-[var(--qm-heading)]">Loading Quiz...</p>
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="max-w-xl mx-auto qm-card p-8 text-center space-y-4 my-8">
        <HelpCircle className="w-10 h-10 mx-auto text-[#FB923C]" />
        <h1 className="font-display text-2xl font-extrabold text-[var(--qm-heading)]">
          Quiz Not Found
        </h1>
        <p className="text-sm text-[var(--qm-secondary)]">
          We couldn&apos;t find a published quiz for <span className="font-mono font-bold text-[var(--qm-heading)]">{codeOrId}</span>. Double-check the quiz code or link.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Play Hub
        </Link>
      </div>
    );
  }

  const effectiveMaxAttempts = !quiz.settings.allowRetakes
    ? 1
    : quiz.maxAttempts > 0
      ? quiz.maxAttempts
      : 0;
  const attemptsUsed = myAttempts.length;
  const attemptsRemaining =
    effectiveMaxAttempts > 0 ? Math.max(0, effectiveMaxAttempts - attemptsUsed) : null;
  const limitReached = effectiveMaxAttempts > 0 && attemptsUsed >= effectiveMaxAttempts;
  const isUnpublishedDraft = quiz.status !== 'published';

  // Active Quiz Runner
  if (started) {
    return (
      <div className="max-w-4xl mx-auto pb-8">
        <QuizRunner
          key={runKey}
          quiz={quiz}
          questions={questions}
          isPreview={false}
          onExit={() => {
            setStarted(false);
            void loadQuizData();
          }}
          onSubmitted={() => {
            void loadQuizData();
          }}
          canRetake={
            quiz.settings.allowRetakes &&
            (effectiveMaxAttempts === 0 || attemptsUsed + 1 < effectiveMaxAttempts)
          }
          onRetake={() => {
            setRunKey((k) => k + 1);
          }}
        />
      </div>
    );
  }

  const safeCover = sanitizeImageUrl(quiz.coverImageUrl);

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-8">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="px-3.5 py-2 rounded-xl bg-[var(--qm-surface)] border border-[var(--qm-border-subtle)] text-xs font-extrabold text-[var(--qm-heading)] hover:border-[var(--qm-border)] flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <button
          type="button"
          onClick={() => setShareOpen(true)}
          className="px-3.5 py-2 rounded-xl bg-[var(--qm-surface)] border border-[var(--qm-border-subtle)] text-xs font-extrabold text-[var(--qm-heading)] hover:border-[#20BF78] flex items-center gap-1.5 cursor-pointer"
        >
          <Share2 className="w-4 h-4 text-[#20BF78]" /> Share Quiz
        </button>
      </div>

      {/* Main Quiz Intro Card */}
      <div className="qm-card overflow-hidden">
        {safeCover ? (
          <div className="h-48 sm:h-60 w-full bg-[var(--qm-surface-alt)] border-b border-[var(--qm-border-subtle)] relative">
            <img src={safeCover} alt={quiz.title} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#07140F]/90 via-[#07140F]/25 to-transparent" />
            <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="px-2.5 py-1 rounded-lg bg-[#20BF78] text-white text-xs font-extrabold uppercase">
                  {quiz.categoryName} · {quiz.difficulty}
                </span>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#FFF8E7] mt-2">
                  {quiz.title}
                </h1>
              </div>
              <span className="px-3 py-1 rounded-lg bg-[#07140F]/90 border border-[#E8E4D5]/50 font-mono text-xs font-extrabold text-[#FFE681]">
                {quiz.shareCode}
              </span>
            </div>
          </div>
        ) : (
          <div className="p-6 sm:p-7 border-b border-[var(--qm-border-subtle)] bg-[var(--qm-surface-alt)] flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="px-2.5 py-1 rounded-lg bg-[#20BF78] text-white text-xs font-extrabold uppercase">
                {quiz.categoryName} · {quiz.difficulty}
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--qm-heading)] mt-2">
                {quiz.title}
              </h1>
            </div>
            <span className="px-3 py-1 rounded-lg bg-[var(--qm-surface)] border border-[var(--qm-border-subtle)] font-mono text-xs font-extrabold text-[#FFE681]">
              {quiz.shareCode}
            </span>
          </div>
        )}

        <div className="p-5 sm:p-7 space-y-6">
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[var(--qm-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#20BF78]" /> Created by {quiz.creatorName}
            </span>
            {quiz.visibility === 'private' && (
              <span className="inline-flex items-center gap-1 text-[#FB923C]">
                <Lock className="w-3.5 h-3.5" /> Private Link Quiz
              </span>
            )}
          </div>

          {quiz.description && (
            <p className="text-sm sm:text-base text-[var(--qm-text)] leading-relaxed">
              {quiz.description}
            </p>
          )}

          {/* Specs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] p-3.5">
              <p className="text-[11px] font-extrabold uppercase text-[var(--qm-muted)]">Questions</p>
              <p className="font-display text-xl font-extrabold text-[var(--qm-heading)] mt-0.5">
                {questions.length}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] p-3.5">
              <p className="text-[11px] font-extrabold uppercase text-[var(--qm-muted)]">Timer</p>
              <p className="font-display text-xl font-extrabold text-[#FFE681] mt-0.5 flex items-center gap-1">
                <Clock className="w-4 h-4 shrink-0" />
                {quiz.settings.timerEnabled
                  ? quiz.settings.timerMode === 'per_question'
                    ? `${quiz.settings.timeLimitSeconds}s/Q`
                    : formatSecondsCompact(quiz.settings.timeLimitSeconds)
                  : 'Untimed'}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] p-3.5">
              <p className="text-[11px] font-extrabold uppercase text-[var(--qm-muted)]">Passing Score</p>
              <p className="font-display text-xl font-extrabold text-[#20BF78] mt-0.5">
                {quiz.passingPercentage}%
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] p-3.5">
              <p className="text-[11px] font-extrabold uppercase text-[var(--qm-muted)]">Attempts Left</p>
              <p className="font-display text-xl font-extrabold text-[#60A5FA] mt-0.5">
                {attemptsRemaining === null ? 'Unlimited' : `${attemptsRemaining}/${effectiveMaxAttempts}`}
              </p>
            </div>
          </div>

          {isUnpublishedDraft && (
            <div className="rounded-2xl bg-[#FFE681] text-[#17150A] p-4 text-sm font-extrabold border border-[#E8E4D5]">
              This quiz is currently saved as a Draft. Publish it in Quiz Studio before taking live graded attempts.
            </div>
          )}

          {limitReached && (
            <div className="rounded-2xl bg-[#F472B6]/20 border border-[#F472B6] p-4 text-sm font-bold text-[var(--qm-heading)]">
              You have used all {effectiveMaxAttempts} allowed attempt{effectiveMaxAttempts === 1 ? '' : 's'} for this quiz.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={limitReached || isUnpublishedDraft || questions.length === 0}
              onClick={() => {
                setRunKey((k) => k + 1);
                setStarted(true);
              }}
              className="w-full sm:w-auto px-8 py-3.5 rounded-2xl bg-[#20BF78] text-white font-extrabold text-base hover:brightness-110 transition flex items-center justify-center gap-2 shadow-[0_4px_0_rgba(0,0,0,0.3)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Play className="w-5 h-5 fill-current" />
              {attemptsUsed > 0 ? 'Retake Quiz' : 'Start Quiz'}
            </button>
          </div>
        </div>
      </div>

      {/* Previous Attempts by Current User */}
      {myAttempts.length > 0 && (
        <div className="qm-card p-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-[var(--qm-heading)] flex items-center gap-2">
            <Award className="w-5 h-5 text-[#60A5FA]" /> Your Previous Attempts ({myAttempts.length})
          </h2>
          <div className="space-y-2">
            {myAttempts.slice(0, 5).map((att, idx) => (
              <div
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-sm"
              >
                <span className="font-bold text-[var(--qm-heading)]">
                  Attempt #{myAttempts.length - idx}
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-extrabold text-[var(--qm-text)]">
                    {att.score}/{att.maxScore} pts ({att.percentage}%)
                  </span>
                  <span className="text-xs text-[var(--qm-secondary)]">
                    {formatSecondsCompact(att.durationSec)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-xs font-extrabold ${
                      att.passed
                        ? 'bg-[#20BF78]/20 text-[#20BF78]'
                        : 'bg-[#F472B6]/20 text-[#F472B6]'
                    }`}
                  >
                    {att.passed ? 'Pass' : 'Fail'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Optional Quiz Leaderboard */}
      {quiz.settings.enableLeaderboard && (
        <div className="qm-card p-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-[var(--qm-heading)] flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#FFE681]" /> Quiz Leaderboard
          </h2>
          {leaderboard.length === 0 ? (
            <p className="text-sm text-[var(--qm-secondary)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#20BF78]" /> Be the first participant to set the top score!
            </p>
          ) : (
            <div className="space-y-2">
              {leaderboard.slice(0, 10).map((entry, idx) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                        idx === 0
                          ? 'bg-[#FFE681] text-[#17150A]'
                          : idx === 1
                            ? 'bg-[#E4E9E4] text-[#07140F]'
                            : idx === 2
                              ? 'bg-[#FB923C] text-[#17150A]'
                              : 'bg-[var(--qm-surface)] text-[var(--qm-heading)]'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <span className="font-bold text-sm text-[var(--qm-heading)] truncate">
                      {entry.participantName}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 text-xs sm:text-sm">
                    <span className="font-extrabold text-[#20BF78]">{entry.percentage}%</span>
                    <span className="font-bold text-[var(--qm-text)]">{entry.score} pts</span>
                    <span className="text-[var(--qm-secondary)] hidden sm:inline">
                      {formatSecondsCompact(entry.durationSec)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ShareQuizModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={quiz.title}
        shareCode={quiz.shareCode}
        visibility={quiz.visibility}
        status={quiz.status}
      />
    </div>
  );
}
