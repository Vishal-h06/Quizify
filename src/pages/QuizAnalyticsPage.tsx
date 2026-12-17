import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  Edit3,
  Share2,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  escapeCsvCell,
  fetchCustomQuizForEdit,
  fetchQuizAttemptsForAnalytics,
  formatSecondsCompact,
} from '../services/customQuizService';
import { ShareQuizModal } from '../components/quiz/ShareQuizModal';
import type { CustomQuiz, CustomQuizAttempt, CustomQuizQuestionWithKey } from '../types/game';

function formatAttemptDate(ts: unknown): string {
  if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
    return new Date(ts).toLocaleString();
  }
  if (typeof ts === 'string' && ts.trim()) {
    const parsed = Date.parse(ts);
    if (!Number.isNaN(parsed)) return new Date(parsed).toLocaleString();
  }
  const millis = (ts as { toMillis?: () => number })?.toMillis?.();
  if (!millis) return 'Just now';
  return new Date(millis).toLocaleString();
}

export function QuizAnalyticsPage() {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();
  const { authReady, firebaseUser, needsEmailVerification, isAdmin, loginWithGoogle } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [quiz, setQuiz] = useState<CustomQuiz | null>(null);
  const [questions, setQuestions] = useState<CustomQuizQuestionWithKey[]>([]);
  const [attempts, setAttempts] = useState<CustomQuizAttempt[]>([]);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!quizId || !authReady) return;
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    fetchCustomQuizForEdit(quizId)
      .then(async (loaded) => {
        if (!active) return;
        if (!loaded) {
          showToast('Quiz not found.', 'error');
          navigate('/my-quizzes', { replace: true });
          return;
        }
        if (loaded.quiz.creatorId !== firebaseUser.uid && !isAdmin) {
          showToast('You do not have permission to view analytics for this quiz.', 'error');
          navigate('/my-quizzes', { replace: true });
          return;
        }
        setQuiz(loaded.quiz);
        setQuestions(loaded.questions);
        const rows = await fetchQuizAttemptsForAnalytics(quizId, loaded.quiz.creatorId, isAdmin);
        if (active) setAttempts(rows);
      })
      .catch(() => {
        if (active) showToast('Could not load quiz analytics.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, firebaseUser, isAdmin, navigate, quizId, showToast]);

  const metrics = useMemo(() => {
    const totalAttempts = attempts.length;
    if (totalAttempts === 0) {
      return {
        totalAttempts: 0,
        uniqueParticipants: 0,
        avgPct: 0,
        highestPct: 0,
        lowestPct: 0,
        passRate: 0,
      };
    }
    const uniqueParticipants = new Set(attempts.map((a) => a.uid)).size;
    const sumPct = attempts.reduce((acc, a) => acc + (a.percentage || 0), 0);
    const highestPct = Math.max(...attempts.map((a) => a.percentage || 0));
    const lowestPct = Math.min(...attempts.map((a) => a.percentage || 0));
    const passedCount = attempts.filter((a) => a.passed).length;
    return {
      totalAttempts,
      uniqueParticipants,
      avgPct: Math.round(sumPct / totalAttempts),
      highestPct,
      lowestPct,
      passRate: Math.round((passedCount / totalAttempts) * 100),
    };
  }, [attempts]);

  const questionBreakdown = useMemo(() => {
    return questions.map((q, idx) => {
      let seen = 0;
      let correct = 0;
      for (const att of attempts) {
        const match = (att.questionResults || []).find((r) => r.questionId === q.questionId);
        if (match) {
          seen += 1;
          if (match.isCorrect) correct += 1;
        }
      }
      const accuracy = seen > 0 ? Math.round((correct / seen) * 100) : 0;
      return {
        index: idx + 1,
        question: q,
        seen,
        correct,
        incorrect: seen - correct,
        accuracy,
      };
    });
  }, [attempts, questions]);

  const handleExportCsv = () => {
    if (!quiz) return;
    const headers = [
      'Participant Name',
      'Score',
      'Max Score',
      'Percentage (%)',
      'Correct Answers',
      'Incorrect Answers',
      'Status',
      'Time Taken (sec)',
      'Completed At',
    ];
    const rows = attempts.map((a) => [
      escapeCsvCell(a.participantName),
      escapeCsvCell(a.score),
      escapeCsvCell(a.maxScore),
      escapeCsvCell(a.percentage),
      escapeCsvCell(a.correctCount),
      escapeCsvCell(a.incorrectCount),
      escapeCsvCell(a.passed ? 'Pass' : 'Fail'),
      escapeCsvCell(a.durationSec),
      escapeCsvCell(formatAttemptDate(a.completedAt)),
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeSlug = quiz.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'quiz-results';
    link.href = url;
    link.download = `${safeSlug}-results.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Results exported as CSV!', 'success');
  };

  if (!authReady || loading) {
    return (
      <div className="qm-card p-10 text-center space-y-3">
        <div className="w-9 h-9 mx-auto rounded-xl border-4 border-[#20BF78] border-t-transparent animate-spin" />
        <p className="font-display text-lg font-bold text-[var(--qm-heading)]">Loading Analytics...</p>
      </div>
    );
  }

  if (!firebaseUser || needsEmailVerification) {
    return (
      <div className="max-w-xl mx-auto qm-card p-8 text-center space-y-4 my-6">
        <BarChart3 className="w-10 h-10 mx-auto text-[#20BF78]" />
        <h1 className="font-display text-2xl font-extrabold text-[var(--qm-heading)]">
          Sign In to View Quiz Results
        </h1>
        <p className="text-sm text-[var(--qm-secondary)]">
          Quiz results and CSV exports are restricted to verified quiz creators and administrators.
        </p>
        <div className="flex flex-wrap justify-center gap-2.5">
          {!firebaseUser && (
            <button
              type="button"
              disabled={googleBusy}
              onClick={async () => {
                setGoogleBusy(true);
                try {
                  await loginWithGoogle();
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Google Sign-In failed.', 'error');
                } finally {
                  setGoogleBusy(false);
                }
              }}
              className="qm-btn-tactile px-5 py-2.5 rounded-xl bg-[#FFFFFF] text-[#07140F] font-extrabold text-sm cursor-pointer disabled:opacity-60"
            >
              {googleBusy ? 'Connecting...' : 'Continue with Google'}
            </button>
          )}
          <Link
            to="/login"
            className="qm-btn-tactile px-5 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm"
          >
            Go to Sign In
          </Link>
        </div>
      </div>
    );
  }

  if (!quiz) return null;

  return (
    <div className="space-y-6 pb-8">
      {/* Top Bar */}
      <div className="qm-card p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <Link
            to="/my-quizzes"
            className="shrink-0 w-10 h-10 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)] flex items-center justify-center text-[var(--qm-heading)]"
            aria-label="Back to My Quizzes"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#20BF78]">
              Quiz Results &amp; Analytics
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--qm-heading)] truncate">
              {quiz.title}
            </h1>
            <p className="text-xs text-[var(--qm-secondary)]">
              Code: <span className="font-mono font-bold text-[#FFE681]">{quiz.shareCode}</span> · Pass mark: {quiz.passingPercentage}%
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/edit-quiz/${quiz.id}`}
            className="px-3.5 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-xs sm:text-sm flex items-center gap-1.5"
          >
            <Edit3 className="w-4 h-4 text-[#20BF78]" /> Edit Quiz
          </Link>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="px-3.5 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-4 h-4 text-[#60A5FA]" /> Share
          </button>
          <button
            type="button"
            disabled={attempts.length === 0}
            onClick={handleExportCsv}
            className="px-4 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-xs sm:text-sm hover:brightness-110 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="qm-card p-4">
          <p className="text-[11px] font-extrabold uppercase text-[var(--qm-muted)] flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-[#60A5FA]" /> Attempts
          </p>
          <p className="font-display text-2xl font-extrabold text-[var(--qm-heading)] mt-1">
            {metrics.totalAttempts}
          </p>
        </div>
        <div className="qm-card p-4">
          <p className="text-[11px] font-extrabold uppercase text-[var(--qm-muted)]">Participants</p>
          <p className="font-display text-2xl font-extrabold text-[#60A5FA] mt-1">
            {metrics.uniqueParticipants}
          </p>
        </div>
        <div className="qm-card p-4">
          <p className="text-[11px] font-extrabold uppercase text-[var(--qm-muted)] flex items-center gap-1">
            <BarChart3 className="w-3.5 h-3.5 text-[#20BF78]" /> Avg Score
          </p>
          <p className="font-display text-2xl font-extrabold text-[#20BF78] mt-1">
            {metrics.avgPct}%
          </p>
        </div>
        <div className="qm-card p-4">
          <p className="text-[11px] font-extrabold uppercase text-[var(--qm-muted)] flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-[#FFE681]" /> Highest
          </p>
          <p className="font-display text-2xl font-extrabold text-[#FFE681] mt-1">
            {metrics.highestPct}%
          </p>
        </div>
        <div className="qm-card p-4">
          <p className="text-[11px] font-extrabold uppercase text-[var(--qm-muted)] flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5 text-[#FB923C]" /> Lowest
          </p>
          <p className="font-display text-2xl font-extrabold text-[#FB923C] mt-1">
            {metrics.lowestPct}%
          </p>
        </div>
        <div className="qm-card p-4">
          <p className="text-[11px] font-extrabold uppercase text-[var(--qm-muted)] flex items-center gap-1">
            <Award className="w-3.5 h-3.5 text-[#C084FC]" /> Pass Rate
          </p>
          <p className="font-display text-2xl font-extrabold text-[#C084FC] mt-1">
            {metrics.passRate}%
          </p>
        </div>
      </div>

      {/* Question-Wise Performance */}
      <div className="qm-card p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-[var(--qm-heading)] flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-[#20BF78]" /> Question-Wise Performance
        </h2>

        {questionBreakdown.length === 0 ? (
          <p className="text-sm text-[var(--qm-secondary)]">No questions found in this quiz.</p>
        ) : (
          <div className="space-y-3">
            {questionBreakdown.map((row) => (
              <div
                key={row.question.questionId}
                className="p-4 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold uppercase text-[#FFE681]">
                      Q{row.index} · {row.question.points} pts · {row.question.difficulty}
                    </p>
                    <p className="text-sm font-bold text-[var(--qm-heading)] mt-0.5">
                      {row.question.text}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-display text-lg font-extrabold text-[#20BF78]">
                      {row.seen > 0 ? `${row.accuracy}%` : '—'}
                    </p>
                    <p className="text-[11px] font-bold text-[var(--qm-secondary)]">
                      {row.correct} right · {row.incorrect} wrong
                    </p>
                  </div>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--qm-surface)] overflow-hidden">
                  <div
                    className="h-full bg-[#20BF78] transition-all"
                    style={{ width: `${row.accuracy}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Participant Results List */}
      <div className="qm-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-[var(--qm-heading)]">
            Participant Results ({attempts.length})
          </h2>
          {attempts.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="text-xs font-extrabold text-[#20BF78] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Download CSV
            </button>
          )}
        </div>

        {attempts.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-center space-y-3">
            <p className="font-display text-lg font-bold text-[var(--qm-heading)]">
              No Submissions Yet
            </p>
            <p className="text-sm text-[var(--qm-secondary)]">
              Share your quiz link or code <span className="font-mono font-bold text-[#FFE681]">{quiz.shareCode}</span> so participants can play and appear here.
            </p>
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="px-4 py-2 rounded-xl bg-[#20BF78] text-white font-extrabold text-xs cursor-pointer"
            >
              Share Quiz Now
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[var(--qm-border-subtle)] text-[11px] font-extrabold uppercase tracking-wider text-[var(--qm-muted)]">
                  <th className="py-2.5 pr-3">Participant</th>
                  <th className="py-2.5 px-3">Score</th>
                  <th className="py-2.5 px-3">Percentage</th>
                  <th className="py-2.5 px-3">Result</th>
                  <th className="py-2.5 px-3">Time Taken</th>
                  <th className="py-2.5 pl-3">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--qm-border-subtle)] text-sm">
                {attempts.map((a) => (
                  <tr key={a.id} className="hover:bg-[var(--qm-surface-alt)]/70">
                    <td className="py-3 pr-3 font-bold text-[var(--qm-heading)]">
                      {a.participantName}
                    </td>
                    <td className="py-3 px-3 font-semibold text-[var(--qm-text)]">
                      {a.score} / {a.maxScore}
                    </td>
                    <td className="py-3 px-3 font-extrabold text-[#20BF78]">
                      {a.percentage}%
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold ${
                          a.passed
                            ? 'bg-[#20BF78]/20 text-[#20BF78]'
                            : 'bg-[#F472B6]/20 text-[#F472B6]'
                        }`}
                      >
                        {a.passed ? 'Pass' : 'Fail'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[var(--qm-secondary)] font-semibold">
                      {formatSecondsCompact(a.durationSec)}
                    </td>
                    <td className="py-3 pl-3 text-xs text-[var(--qm-secondary)]">
                      {formatAttemptDate(a.completedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ShareQuizModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={quiz.title}
        shareCode={quiz.shareCode}
        visibility={quiz.visibility}
        status={quiz.status}
        onOpenQuiz={() => navigate(`/quiz/${quiz.shareCode}`)}
      />
    </div>
  );
}
