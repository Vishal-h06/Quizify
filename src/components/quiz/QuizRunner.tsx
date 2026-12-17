import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  HelpCircle,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { sanitizeImageUrl } from '../../lib/constants';
import {
  checkCustomQuizAnswer,
  formatSecondsCompact,
  submitCustomQuizAttempt,
} from '../../services/customQuizService';
import { useToast } from '../../contexts/ToastContext';
import type {
  CustomQuiz,
  CustomQuizCheckAnswerResponse,
  CustomQuizQuestion,
  CustomQuizQuestionWithKey,
  CustomQuizReviewedQuestion,
  CustomQuizSubmitResponse,
} from '../../types/game';

interface RenderedQuestion {
  question: CustomQuizQuestion;
  /** Maps displayed option index -> original option index */
  optionOrder: number[];
}

interface QuizRunnerProps {
  quiz: CustomQuiz;
  questions: CustomQuizQuestion[];
  /** Only supplied in Preview Mode — never passed in live participant mode */
  previewQuestionsWithKeys?: CustomQuizQuestionWithKey[];
  isPreview?: boolean;
  onExit: () => void;
  onSubmitted?: (result: CustomQuizSubmitResponse) => void;
  onRetake?: () => void;
  canRetake?: boolean;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function QuizRunner({
  quiz,
  questions,
  previewQuestionsWithKeys,
  isPreview = false,
  onExit,
  onSubmitted,
  onRetake,
  canRetake = true,
}: QuizRunnerProps) {
  const { showToast } = useToast();

  // Build initial ordered/shuffled deck once per mount
  const deck = useMemo<RenderedQuestion[]>(() => {
    const base = quiz.settings.shuffleQuestions ? shuffleArray(questions) : [...questions];
    return base.map((q) => {
      const indices = q.options.map((_, idx) => idx);
      const shouldShuffleOpts = quiz.settings.shuffleOptions && q.type !== 'true_false';
      return {
        question: q,
        optionOrder: shouldShuffleOpts ? shuffleArray(indices) : indices,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz.id, questions.length, isPreview]);

  const [currentIdx, setCurrentIdx] = useState(0);
  // Answers keyed by questionId -> original option indices
  const [answers, setAnswers] = useState<Record<string, number[]>>({});
  const [checkedAnswers, setCheckedAnswers] = useState<Record<string, CustomQuizCheckAnswerResponse>>({});
  const [checkingQuestionId, setCheckingQuestionId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CustomQuizSubmitResponse | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const submittedRef = useRef<boolean>(false);

  const timerEnabled = quiz.settings.timerEnabled;
  const timerMode = quiz.settings.timerMode;
  const initialTime = Math.max(5, Number(quiz.settings.timeLimitSeconds) || 300);
  const [timeLeft, setTimeLeft] = useState<number>(initialTime);

  const currentItem = deck[currentIdx];
  const totalQuestions = deck.length;

  const answeredCount = useMemo(
    () =>
      deck.reduce((acc, item) => {
        const sel = answers[item.question.questionId];
        return acc + (sel && sel.length > 0 ? 1 : 0);
      }, 0),
    [answers, deck],
  );

  // Local in-memory grading ONLY for Creator Preview Mode (never touches Firestore)
  const gradePreviewLocally = useCallback(
    (finalAnswers: Record<string, number[]>, durationSec: number): CustomQuizSubmitResponse => {
      const keyMap = new Map<string, CustomQuizQuestionWithKey>();
      (previewQuestionsWithKeys || []).forEach((q) => keyMap.set(q.questionId || q.id, q));

      let score = 0;
      let maxScore = 0;
      let correctCount = 0;
      let incorrectCount = 0;
      const review: CustomQuizReviewedQuestion[] = [];

      for (const item of deck) {
        const qId = item.question.questionId || item.question.id;
        const full = keyMap.get(qId);
        const qPoints = Math.max(1, Number(item.question.points || 10));
        maxScore += qPoints;

        const correctIndices = [...(full?.correctIndices || [0])].sort((a, b) => a - b);
        const selectedIndices = [...(finalAnswers[qId] || [])].sort((a, b) => a - b);
        const isCorrect =
          correctIndices.length > 0 &&
          selectedIndices.length === correctIndices.length &&
          selectedIndices.every((v, idx) => v === correctIndices[idx]);

        const pointsEarned = isCorrect ? qPoints : 0;
        if (isCorrect) {
          score += pointsEarned;
          correctCount += 1;
        } else {
          incorrectCount += 1;
        }

        const rev: CustomQuizReviewedQuestion = {
          questionId: qId,
          selectedIndices,
          isCorrect,
          pointsEarned,
          maxPoints: qPoints,
        };
        if (quiz.settings.showCorrectAnswers) {
          rev.correctIndices = correctIndices;
        }
        if (quiz.settings.showExplanations) {
          rev.explanation = full?.explanation || '';
        }
        review.push(rev);
      }

      const safeMax = Math.max(1, maxScore);
      const percentage = Math.round((score / safeMax) * 100);
      const passed = percentage >= quiz.passingPercentage;

      return {
        attemptId: `preview_${Date.now()}`,
        score,
        maxScore: safeMax,
        correctCount,
        incorrectCount,
        totalQuestions: deck.length,
        percentage,
        passed,
        passingPercentage: quiz.passingPercentage,
        durationSec,
        showCorrectAnswers: quiz.settings.showCorrectAnswers,
        showExplanations: quiz.settings.showExplanations,
        review,
        isPreview: true,
      };
    },
    [deck, previewQuestionsWithKeys, quiz.passingPercentage, quiz.settings],
  );

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const currentIdxRef = useRef(currentIdx);
  currentIdxRef.current = currentIdx;

  const handleSubmit = useCallback(
    async (autoReason?: string) => {
      if (submittedRef.current || submitting) return;
      submittedRef.current = true;
      setSubmitting(true);

      const finalAnswers = answersRef.current;
      const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      try {
        if (isPreview) {
          const previewRes = gradePreviewLocally(finalAnswers, durationSec);
          setResult(previewRes);
          if (autoReason) showToast(autoReason, 'info');
          return;
        }

        const serverRes = await submitCustomQuizAttempt({
          quizId: quiz.id,
          answers: finalAnswers,
          durationSec,
        });
        setResult(serverRes);
        onSubmitted?.(serverRes);
        if (autoReason) {
          showToast(autoReason, 'info');
        } else {
          showToast(serverRes.passed ? 'Quiz submitted — you passed!' : 'Quiz submitted!', 'success');
        }
      } catch (err) {
        submittedRef.current = false;
        showToast(err instanceof Error ? err.message : 'Could not submit quiz.', 'error');
      } finally {
        setSubmitting(false);
      }
    },
    [gradePreviewLocally, isPreview, onSubmitted, quiz.id, showToast, submitting],
  );

  const handleSubmitRef = useRef(handleSubmit);
  handleSubmitRef.current = handleSubmit;

  // Reset per-question timer when navigating questions
  useEffect(() => {
    if (timerEnabled && timerMode === 'per_question' && !result) {
      setTimeLeft(initialTime);
    }
  }, [currentIdx, initialTime, result, timerEnabled, timerMode]);

  // Pure countdown tick (does not reset when user selects answers)
  useEffect(() => {
    if (!timerEnabled || result || submitting || totalQuestions === 0) return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [result, submitting, timerEnabled, totalQuestions]);

  // Handle zero countdown outside setTimeLeft updater
  useEffect(() => {
    if (!timerEnabled || result || submitting || totalQuestions === 0 || timeLeft !== 0) return;
    if (timerMode === 'per_question') {
      const idx = currentIdxRef.current;
      if (idx + 1 < totalQuestions) {
        setTimeLeft(initialTime);
        setCurrentIdx(idx + 1);
      } else {
        void handleSubmitRef.current('Time is up — quiz submitted automatically.');
      }
    } else {
      void handleSubmitRef.current('Time is up — quiz submitted automatically.');
    }
  }, [initialTime, result, submitting, timeLeft, timerEnabled, timerMode, totalQuestions]);

  const verifyQuestionAnswer = useCallback(
    async (qId: string, selectedIndices: number[]) => {
      if (checkedAnswers[qId] || checkingQuestionId === qId || selectedIndices.length === 0) return;

      if (isPreview) {
        const keyMap = new Map<string, CustomQuizQuestionWithKey>();
        (previewQuestionsWithKeys || []).forEach((item) => keyMap.set(item.questionId || item.id, item));
        const full = keyMap.get(qId);
        const correctIndices = [...(full?.correctIndices || [0])].sort((a, b) => a - b);
        const normalizedSel = [...selectedIndices].sort((a, b) => a - b);
        const isCorrect =
          correctIndices.length > 0 &&
          normalizedSel.length === correctIndices.length &&
          normalizedSel.every((v, idx) => v === correctIndices[idx]);
        setCheckedAnswers((prev) => ({
          ...prev,
          [qId]: {
            isCorrect,
            showCorrectAnswers: quiz.settings.showCorrectAnswers,
            correctIndices: quiz.settings.showCorrectAnswers ? correctIndices : undefined,
            explanation: quiz.settings.showExplanations ? full?.explanation || '' : undefined,
          },
        }));
        return;
      }

      setCheckingQuestionId(qId);
      try {
        const feedback = await checkCustomQuizAnswer({
          quizId: quiz.id,
          questionId: qId,
          selectedIndices,
        });
        setCheckedAnswers((prev) => ({ ...prev, [qId]: feedback }));
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not check answer.', 'error');
      } finally {
        setCheckingQuestionId((curr) => (curr === qId ? null : curr));
      }
    },
    [
      checkedAnswers,
      checkingQuestionId,
      isPreview,
      previewQuestionsWithKeys,
      quiz.id,
      quiz.settings.showCorrectAnswers,
      quiz.settings.showExplanations,
      showToast,
    ],
  );

  const toggleOption = (originalOptionIndex: number) => {
    if (!currentItem || result || submitting) return;
    const q = currentItem.question;
    const qId = q.questionId || q.id;
    if (checkedAnswers[qId] || checkingQuestionId === qId) return;

    if (q.type === 'multiple_select') {
      setAnswers((prev) => {
        const existing = prev[qId] || [];
        const next = existing.includes(originalOptionIndex)
          ? existing.filter((i) => i !== originalOptionIndex)
          : [...existing, originalOptionIndex].sort((a, b) => a - b);
        return { ...prev, [qId]: next };
      });
      return;
    }

    const nextSelection = [originalOptionIndex];
    setAnswers((prev) => ({ ...prev, [qId]: nextSelection }));
    void verifyQuestionAnswer(qId, nextSelection);
  };

  if (totalQuestions === 0) {
    return (
      <div className="qm-card p-8 text-center space-y-4">
        <HelpCircle className="w-10 h-10 mx-auto text-[#20BF78]" />
        <h3 className="font-display text-2xl font-bold text-[var(--qm-heading)]">
          No Questions Yet
        </h3>
        <p className="text-sm text-[var(--qm-secondary)]">
          Add at least one question before previewing or playing this quiz.
        </p>
        <button
          type="button"
          onClick={onExit}
          className="px-5 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm cursor-pointer"
        >
          Go Back
        </button>
      </div>
    );
  }

  // ============================================================================
  // RESULTS SCREEN
  // ============================================================================
  if (result) {
    const questionLookup = new Map<string, CustomQuizQuestion>();
    deck.forEach((d) => questionLookup.set(d.question.questionId || d.question.id, d.question));

    return (
      <div className="space-y-6">
        {isPreview && (
          <div className="rounded-2xl bg-[#FFE681] text-[#17150A] border-2 border-[#E8E4D5] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-extrabold">
              <Eye className="w-4 h-4 shrink-0" />
              Preview Mode — Results are simulated locally and not saved to analytics or leaderboards.
            </div>
            <button
              type="button"
              onClick={onExit}
              className="px-3.5 py-1.5 rounded-lg bg-[#17150A] text-[#FFE681] text-xs font-extrabold cursor-pointer"
            >
              Exit Preview
            </button>
          </div>
        )}

        {result.guestUnsaved && (
          <div className="rounded-2xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border border-[var(--qm-border)] px-4 py-3 text-xs sm:text-sm font-bold text-center">
            Played as Guest — sign in with Google or email next time to save your score to the quiz leaderboard.
          </div>
        )}

        {/* Score Hero Card */}
        <div className="qm-card p-6 sm:p-8 text-center space-y-5">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full font-extrabold text-sm border border-[var(--qm-border)] bg-[var(--qm-surface-alt)] text-[var(--qm-heading)]">
            {result.passed ? (
              <>
                <Trophy className="w-4 h-4 text-[#20BF78]" /> PASSED ({result.passingPercentage}% required)
              </>
            ) : (
              <>
                <Award className="w-4 h-4 text-[#FB923C]" /> DID NOT PASS ({result.passingPercentage}% required)
              </>
            )}
          </div>

          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--qm-heading)]">
              {result.percentage}%
            </h2>
            <p className="text-base font-bold text-[var(--qm-text)] mt-1">
              {result.score} / {result.maxScore} points · {quiz.title}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto">
            <div className="rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] p-3.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)]">
                Correct
              </p>
              <p className="font-display text-2xl font-extrabold text-[#20BF78] mt-1">
                {result.correctCount}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] p-3.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)]">
                Incorrect
              </p>
              <p className="font-display text-2xl font-extrabold text-[#F472B6] mt-1">
                {result.incorrectCount}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] p-3.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)]">
                Accuracy
              </p>
              <p className="font-display text-2xl font-extrabold text-[#60A5FA] mt-1">
                {result.totalQuestions > 0
                  ? Math.round((result.correctCount / result.totalQuestions) * 100)
                  : 0}
                %
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] p-3.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)]">
                Time Taken
              </p>
              <p className="font-display text-2xl font-extrabold text-[#FFE681] mt-1">
                {formatSecondsCompact(result.durationSec)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {canRetake && onRetake && (
              <button
                type="button"
                onClick={onRetake}
                className="px-5 py-3 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm hover:brightness-110 transition flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Retake Quiz
              </button>
            )}
            <button
              type="button"
              onClick={onExit}
              className="px-5 py-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-sm hover:border-[#20BF78] transition cursor-pointer"
            >
              {isPreview ? 'Return to Editor' : 'Done'}
            </button>
          </div>
        </div>

        {/* Question-by-Question Review */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl font-bold text-[var(--qm-heading)] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#20BF78]" /> Answer Breakdown
            </h3>
            {!result.showCorrectAnswers && (
              <span className="text-xs font-bold text-[var(--qm-muted)]">
                Correct answers hidden by quiz creator
              </span>
            )}
          </div>

          {result.review.map((rev, idx) => {
            const q = questionLookup.get(rev.questionId);
            if (!q) return null;
            return (
              <div
                key={rev.questionId}
                className="qm-card p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {rev.isCorrect ? (
                      <CheckCircle2 className="w-5 h-5 text-[#20BF78] shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 text-[#F472B6] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)]">
                        Question {idx + 1} · {rev.pointsEarned}/{rev.maxPoints} pts
                      </p>
                      <h4 className="text-base font-bold text-[var(--qm-heading)] mt-0.5">
                        {q.text}
                      </h4>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                      rev.isCorrect
                        ? 'bg-[#20BF78]/20 text-[#20BF78] border border-[#20BF78]/50'
                        : 'bg-[#F472B6]/20 text-[#F472B6] border border-[#F472B6]/50'
                    }`}
                  >
                    {rev.isCorrect ? 'Correct' : 'Incorrect'}
                  </span>
                </div>

                {sanitizeImageUrl(q.imageUrl) && (
                  <img
                    src={sanitizeImageUrl(q.imageUrl)}
                    alt={`Question ${idx + 1}`}
                    className="w-full max-h-56 object-contain rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)]"
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oIdx) => {
                    const isPicked = rev.selectedIndices.includes(oIdx);
                    const isCorrectOpt = result.showCorrectAnswers && rev.correctIndices?.includes(oIdx);
                    let borderClass = 'border-[var(--qm-border-subtle)] bg-[var(--qm-surface-alt)] text-[var(--qm-text)]';
                    if (isCorrectOpt) {
                      borderClass = 'border-[#20BF78] bg-[#20BF78]/15 text-[var(--qm-heading)]';
                    } else if (isPicked && !rev.isCorrect) {
                      borderClass = 'border-[#F472B6] bg-[#F472B6]/15 text-[var(--qm-heading)]';
                    } else if (isPicked) {
                      borderClass = 'border-[#20BF78] bg-[#20BF78]/15 text-[var(--qm-heading)]';
                    }

                    return (
                      <div
                        key={oIdx}
                        className={`px-3.5 py-2.5 rounded-xl border text-sm font-semibold flex items-center justify-between gap-2 ${borderClass}`}
                      >
                        <span>{opt}</span>
                        <span className="text-[11px] font-extrabold uppercase shrink-0">
                          {isCorrectOpt && isPicked
                            ? 'Your Answer ✓'
                            : isCorrectOpt
                              ? 'Correct'
                              : isPicked
                                ? 'Your Answer'
                                : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {!rev.isCorrect && result.showCorrectAnswers && rev.correctIndices && rev.correctIndices.length > 0 && (
                  <div className="rounded-xl bg-[#20BF78]/15 border border-[#20BF78]/50 px-4 py-2.5 text-sm text-[var(--qm-heading)]">
                    <span className="font-extrabold text-[#20BF78]">Correct Answer: </span>
                    <span className="font-bold">
                      {rev.correctIndices
                        .map((cIdx) => q.options[cIdx])
                        .filter((val): val is string => Boolean(val))
                        .join(', ')}
                    </span>
                  </div>
                )}

                {result.showExplanations && rev.explanation && (
                  <div className="rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] px-4 py-3 text-sm text-[var(--qm-text)]">
                    <span className="font-extrabold text-[#FFE681]">Explanation: </span>
                    {rev.explanation}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ============================================================================
  // ACTIVE QUIZ PLAY SCREEN
  // ============================================================================
  const q = currentItem.question;
  const qId = q.questionId || q.id;
  const selectedForCurrent = answers[qId] || [];
  const checkedForCurrent = checkedAnswers[qId];
  const isCheckingCurrent = checkingQuestionId === qId;
  const isMultiSelect = q.type === 'multiple_select';
  const progressPct = Math.round(((currentIdx + 1) / totalQuestions) * 100);
  const timerUrgent = timerEnabled && timeLeft <= 10;
  const safeQuestionImage = sanitizeImageUrl(q.imageUrl);

  const correctDisplayItems = checkedForCurrent?.showCorrectAnswers
    ? currentItem.optionOrder
        .map((origIdx, dispIdx) => ({
          origIdx,
          letter: String.fromCharCode(65 + dispIdx),
          text: q.options[origIdx],
        }))
        .filter((item) => checkedForCurrent.correctIndices?.includes(item.origIdx))
    : [];

  return (
    <div className="space-y-5">
      {isPreview && (
        <div className="rounded-2xl bg-[#FFE681] text-[#17150A] border-2 border-[#E8E4D5] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-extrabold">
            <Eye className="w-4 h-4 shrink-0" />
            Preview Mode — Testing participant view (scores are not saved).
          </div>
          <button
            type="button"
            onClick={onExit}
            className="px-3.5 py-1.5 rounded-lg bg-[#17150A] text-[#FFE681] text-xs font-extrabold cursor-pointer"
          >
            Exit Preview
          </button>
        </div>
      )}

      {/* Top HUD */}
      <div className="qm-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] truncate">
              {quiz.title}
            </p>
            <p className="font-display text-lg font-bold text-[var(--qm-heading)]">
              Question {currentIdx + 1} of {totalQuestions}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="px-3 py-1.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs font-extrabold text-[var(--qm-text)]">
              {answeredCount}/{totalQuestions} Answered
            </span>
            {timerEnabled && (
              <div
                className={`px-3.5 py-1.5 rounded-xl border font-mono text-sm font-black flex items-center gap-1.5 ${
                  timerUrgent
                    ? 'bg-[#F472B6]/20 border-[#F472B6] text-[#F472B6]'
                    : 'bg-[var(--qm-surface-alt)] border-[var(--qm-border)] text-[#FFE681]'
                }`}
              >
                <Clock className="w-4 h-4" />
                {formatClock(timeLeft)}
              </div>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-2.5 w-full rounded-full bg-[var(--qm-surface-alt)] overflow-hidden border border-[var(--qm-border-subtle)]">
          <div
            className="h-full bg-[#20BF78] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Active Question Card */}
      <div className="qm-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="px-3 py-1 rounded-lg bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs font-extrabold text-[#60A5FA] uppercase tracking-wider">
            {q.type === 'multiple_select'
              ? 'Multiple Select (Choose all that apply)'
              : q.type === 'true_false'
                ? 'True or False'
                : q.type === 'image_based'
                  ? 'Image Question'
                  : 'Multiple Choice'}
          </span>
          <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--qm-secondary)]">
            <span className="capitalize px-2.5 py-1 rounded-lg bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)]">
              {q.difficulty}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#20BF78]/20 text-[#20BF78] border border-[#20BF78]/40">
              {q.points} pts
            </span>
          </div>
        </div>

        {safeQuestionImage && (
          <div className="rounded-2xl overflow-hidden bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] flex items-center justify-center p-2">
            <img
              src={safeQuestionImage}
              alt="Question visual"
              className="max-h-72 w-auto object-contain rounded-xl"
            />
          </div>
        )}

        <h3 className="font-display text-xl sm:text-2xl font-bold text-[var(--qm-heading)] leading-snug">
          {q.text}
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {currentItem.optionOrder.map((originalIdx, displayIdx) => {
            const optText = q.options[originalIdx];
            const isSelected = selectedForCurrent.includes(originalIdx);
            const letter = String.fromCharCode(65 + displayIdx);

            const isCorrectOpt = Boolean(
              checkedForCurrent?.showCorrectAnswers &&
                checkedForCurrent.correctIndices?.includes(originalIdx),
            );
            const isWrongPicked = Boolean(
              checkedForCurrent && isSelected && !checkedForCurrent.isCorrect && !isCorrectOpt,
            );

            let cardTone =
              'border-[var(--qm-border-subtle)] bg-[var(--qm-surface-alt)] text-[var(--qm-text)] hover:border-[var(--qm-border)]';
            let badgeTone =
              'bg-[var(--qm-surface)] border-[var(--qm-border-subtle)] text-[var(--qm-heading)]';

            if (checkedForCurrent) {
              if (isCorrectOpt || (isSelected && checkedForCurrent.isCorrect)) {
                cardTone =
                  'border-[#20BF78] bg-[#20BF78]/20 text-[var(--qm-heading)] shadow-[0_4px_0_rgba(32,191,120,0.35)]';
                badgeTone = 'bg-[#20BF78] border-[#20BF78] text-white';
              } else if (isWrongPicked) {
                cardTone =
                  'border-[#FB7185] bg-[#FB7185]/20 text-[var(--qm-heading)] shadow-[0_4px_0_rgba(251,113,133,0.35)]';
                badgeTone = 'bg-[#FB7185] border-[#FB7185] text-white';
              } else {
                cardTone =
                  'border-[var(--qm-border-subtle)] bg-[var(--qm-surface-alt)] text-[var(--qm-secondary)] opacity-60';
              }
            } else if (isSelected) {
              cardTone =
                'border-[#20BF78] bg-[#20BF78]/20 text-[var(--qm-heading)] shadow-[0_4px_0_rgba(32,191,120,0.4)]';
              badgeTone = 'bg-[#20BF78] border-[#20BF78] text-white';
            }

            return (
              <button
                key={`${qId}-${originalIdx}`}
                type="button"
                disabled={Boolean(checkedForCurrent) || isCheckingCurrent}
                onClick={() => toggleOption(originalIdx)}
                className={`w-full text-left p-4 rounded-2xl border-2 transition flex items-start gap-3 ${
                  checkedForCurrent || isCheckingCurrent ? 'cursor-default' : 'cursor-pointer'
                } ${cardTone}`}
              >
                <span
                  className={`shrink-0 w-7 h-7 flex items-center justify-center text-xs font-black border ${
                    isMultiSelect ? 'rounded-lg' : 'rounded-full'
                  } ${badgeTone}`}
                >
                  {checkedForCurrent && isWrongPicked
                    ? '✕'
                    : checkedForCurrent && isCorrectOpt
                      ? '✓'
                      : isSelected && isMultiSelect
                        ? '✓'
                        : letter}
                </span>
                <span className="font-semibold text-sm sm:text-base leading-snug pt-0.5 break-words flex-1">
                  {optText}
                </span>
                {checkedForCurrent && isCorrectOpt && (
                  <span className="shrink-0 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-lg bg-[#20BF78]/25 text-[#20BF78] border border-[#20BF78]/50">
                    Correct
                  </span>
                )}
                {checkedForCurrent && isWrongPicked && (
                  <span className="shrink-0 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-lg bg-[#FB7185]/25 text-[#FB7185] border border-[#FB7185]/50">
                    Wrong
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Multiple-select explicit check button */}
        {isMultiSelect && selectedForCurrent.length > 0 && !checkedForCurrent && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={isCheckingCurrent}
              onClick={() => void verifyQuestionAnswer(qId, selectedForCurrent)}
              className="px-4 py-2 rounded-xl bg-[#FFE681] text-[#17150A] font-extrabold text-xs sm:text-sm hover:brightness-105 transition cursor-pointer disabled:opacity-60"
            >
              {isCheckingCurrent ? 'Checking...' : 'Check Answer'}
            </button>
          </div>
        )}

        {isCheckingCurrent && (
          <div className="rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] px-4 py-3 text-xs font-extrabold text-[var(--qm-secondary)]">
            Checking your answer...
          </div>
        )}

        {/* Instant Answer Feedback (shows Correct Answer if wrong) */}
        {checkedForCurrent && (
          <div
            className={`rounded-2xl border-2 px-4 py-3.5 space-y-1.5 ${
              checkedForCurrent.isCorrect
                ? 'bg-[#20BF78]/15 border-[#20BF78]/60'
                : 'bg-[#FB7185]/15 border-[#FB7185]/60'
            }`}
          >
            <div className="flex items-center gap-2">
              {checkedForCurrent.isCorrect ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-[#20BF78] shrink-0" />
                  <span className="font-display text-base font-extrabold text-[#20BF78]">
                    Correct! +{q.points} pts
                  </span>
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 text-[#FB7185] shrink-0" />
                  <span className="font-display text-base font-extrabold text-[#FB7185]">
                    Incorrect!
                  </span>
                </>
              )}
            </div>

            {!checkedForCurrent.isCorrect && correctDisplayItems.length > 0 && (
              <p className="text-sm font-bold text-[var(--qm-heading)]">
                <span className="text-[#20BF78] font-extrabold">Correct Answer: </span>
                {correctDisplayItems.map((item) => `${item.letter}. ${item.text}`).join(' , ')}
              </p>
            )}

            {checkedForCurrent.explanation && (
              <p className="text-xs sm:text-sm text-[var(--qm-text)] leading-relaxed">
                <span className="font-extrabold text-[#FFE681]">Explanation: </span>
                {checkedForCurrent.explanation}
              </p>
            )}
          </div>
        )}

        {/* Navigation Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--qm-border-subtle)]">
          {!(timerEnabled && timerMode === 'per_question') ? (
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="px-4 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-sm disabled:opacity-40 flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" /> Previous
            </button>
          ) : (
            <span className="text-xs font-bold text-[var(--qm-muted)]">
              Per-question timer active
            </span>
          )}

          <div className="flex items-center gap-2.5 ml-auto">
            {currentIdx + 1 < totalQuestions ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(totalQuestions - 1, i + 1))}
                className="px-5 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm hover:brightness-110 transition flex items-center gap-1.5 cursor-pointer"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="px-6 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm hover:brightness-110 transition flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Grading...' : isPreview ? 'Finish Preview' : 'Submit Quiz'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Question Navigator Palette (available when not locked to per-question timer) */}
      {!(timerEnabled && timerMode === 'per_question') && totalQuestions > 1 && (
        <div className="qm-card p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)]">
              Question Navigator
            </p>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit()}
              className="text-xs font-extrabold text-[#20BF78] hover:underline cursor-pointer"
            >
              Submit Early ({answeredCount}/{totalQuestions})
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {deck.map((item, idx) => {
              const id = item.question.questionId || item.question.id;
              const checkedItem = checkedAnswers[id];
              const hasAns = (answers[id]?.length || 0) > 0;
              const isCurrent = idx === currentIdx;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={`w-9 h-9 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                    isCurrent
                      ? 'bg-[#FFE681] text-[#17150A] border-[#E8E4D5]'
                      : checkedItem
                        ? checkedItem.isCorrect
                          ? 'bg-[#20BF78]/25 text-[#20BF78] border-[#20BF78]'
                          : 'bg-[#FB7185]/25 text-[#FB7185] border-[#FB7185]'
                        : hasAns
                          ? 'bg-[#20BF78]/25 text-[#20BF78] border-[#20BF78]'
                          : 'bg-[var(--qm-surface-alt)] text-[var(--qm-secondary)] border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)]'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
