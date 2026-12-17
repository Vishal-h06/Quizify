import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Copy,
  Edit3,
  Eye,
  FileText,
  Globe,
  KeyRound,
  Lock,
  LogIn,
  PenSquare,
  Play,
  Plus,
  Rocket,
  Search,
  Share2,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { CATEGORY_PRESETS, sanitizeImageUrl } from '../lib/constants';
import {
  deleteCustomQuiz,
  duplicateCustomQuiz,
  fetchAllCustomQuizzesAdmin,
  fetchCreatorQuizzes,
  fetchCustomQuizForEdit,
  fetchPublicPublishedQuizzes,
  updateCustomQuizStatus,
} from '../services/customQuizService';
import { Modal } from '../components/ui/Modal';
import { ShareQuizModal } from '../components/quiz/ShareQuizModal';
import { QuizRunner } from '../components/quiz/QuizRunner';
import type { CustomQuiz, CustomQuizQuestionWithKey } from '../types/game';

type StatusTab = 'all' | 'draft' | 'published';

export function MyQuizzesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    authReady,
    firebaseUser,
    profile,
    isAdmin,
    needsEmailVerification,
    loginWithGoogle,
    resendVerification,
    reloadAuthUser,
  } = useAuth();
  const { showToast } = useToast();

  const initialTabParam = searchParams.get('tab');
  const [statusTab, setStatusTab] = useState<StatusTab>(
    initialTabParam === 'drafts' || initialTabParam === 'draft'
      ? 'draft'
      : initialTabParam === 'published'
        ? 'published'
        : 'all',
  );
  const [adminScope, setAdminScope] = useState<'mine' | 'all'>('mine');
  const [quizzes, setQuizzes] = useState<CustomQuiz[]>([]);
  const [starterQuizzes, setStarterQuizzes] = useState<CustomQuiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [joinCodeInput, setJoinCodeInput] = useState('');

  // Actions state
  const [busyQuizId, setBusyQuizId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomQuiz | null>(null);
  const [shareTarget, setShareTarget] = useState<CustomQuiz | null>(null);

  // Preview state (runs strictly in-memory)
  const [previewData, setPreviewData] = useState<{
    quiz: CustomQuiz;
    questions: CustomQuizQuestionWithKey[];
  } | null>(null);
  const [previewKey, setPreviewKey] = useState(0);

  const loadQuizzes = useCallback(async () => {
    if (!authReady) return;
    if (!firebaseUser) {
      setQuizzes([]);
      try {
        const pub = await fetchPublicPublishedQuizzes(12);
        setStarterQuizzes(pub);
      } catch {
        setStarterQuizzes([]);
      } finally {
        setLoading(false);
      }
      return;
    }
    setLoading(true);
    try {
      const list =
        isAdmin && adminScope === 'all'
          ? await fetchAllCustomQuizzesAdmin()
          : await fetchCreatorQuizzes(firebaseUser.uid);
      setQuizzes(list);
    } catch {
      showToast('Could not load your quizzes.', 'error');
    } finally {
      setLoading(false);
    }
  }, [adminScope, authReady, firebaseUser, isAdmin, showToast]);

  useEffect(() => {
    void loadQuizzes();
  }, [loadQuizzes]);

  useEffect(() => {
    const param = searchParams.get('tab');
    if (param === 'drafts' || param === 'draft') setStatusTab('draft');
    else if (param === 'published') setStatusTab('published');
    else if (param === 'all') setStatusTab('all');
  }, [searchParams]);

  const changeTab = (next: StatusTab) => {
    setStatusTab(next);
    if (next === 'all') setSearchParams({});
    else setSearchParams({ tab: next === 'draft' ? 'drafts' : 'published' });
  };

  const counts = useMemo(
    () => ({
      all: quizzes.length,
      draft: quizzes.filter((q) => q.status === 'draft').length,
      published: quizzes.filter((q) => q.status === 'published').length,
    }),
    [quizzes],
  );

  const filteredQuizzes = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return quizzes.filter((q) => {
      if (statusTab !== 'all' && q.status !== statusTab) return false;
      if (categoryFilter !== 'all' && q.categoryId !== categoryFilter) return false;
      if (term) {
        const hay = `${q.title} ${q.categoryName} ${q.shareCode} ${q.creatorName}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [categoryFilter, quizzes, searchQuery, statusTab]);

  const handleTogglePublish = async (quiz: CustomQuiz) => {
    if (quiz.status === 'draft' && quiz.questionCount < 1) {
      showToast('Add at least one question before publishing this quiz.', 'error');
      navigate(`/edit-quiz/${quiz.id}`);
      return;
    }
    const nextStatus = quiz.status === 'published' ? 'draft' : 'published';
    setBusyQuizId(quiz.id);
    try {
      await updateCustomQuizStatus(quiz.id, nextStatus);
      setQuizzes((prev) =>
        prev.map((item) => (item.id === quiz.id ? { ...item, status: nextStatus } : item)),
      );
      showToast(
        nextStatus === 'published' ? 'Quiz published and ready to share!' : 'Quiz moved to Drafts.',
        'success',
      );
    } catch {
      showToast('Could not update quiz status.', 'error');
    } finally {
      setBusyQuizId(null);
    }
  };

  const handleDuplicate = async (quiz: CustomQuiz) => {
    setBusyQuizId(quiz.id);
    try {
      await duplicateCustomQuiz(quiz.id, profile?.username || firebaseUser?.displayName || 'Creator');
      showToast('Quiz duplicated as a new Draft!', 'success');
      await loadQuizzes();
    } catch {
      showToast('Could not duplicate quiz.', 'error');
    } finally {
      setBusyQuizId(null);
    }
  };

  const handlePreview = async (quiz: CustomQuiz) => {
    setBusyQuizId(quiz.id);
    try {
      const full = await fetchCustomQuizForEdit(quiz.id);
      if (!full || full.questions.length === 0) {
        showToast('This quiz has no questions to preview yet.', 'info');
        return;
      }
      setPreviewKey((k) => k + 1);
      setPreviewData(full);
    } catch {
      showToast('Could not open preview.', 'error');
    } finally {
      setBusyQuizId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyQuizId(deleteTarget.id);
    try {
      await deleteCustomQuiz(deleteTarget.id);
      setQuizzes((prev) => prev.filter((q) => q.id !== deleteTarget.id));
      showToast('Quiz deleted.', 'success');
      setDeleteTarget(null);
    } catch {
      showToast('Could not delete quiz.', 'error');
    } finally {
      setBusyQuizId(null);
    }
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;
    navigate(`/quiz/${encodeURIComponent(code)}`);
  };

  // In-page preview overlay
  if (previewData) {
    return (
      <div className="max-w-4xl mx-auto pb-8">
        <QuizRunner
          key={previewKey}
          quiz={previewData.quiz}
          questions={previewData.questions}
          previewQuestionsWithKeys={previewData.questions}
          isPreview
          onExit={() => setPreviewData(null)}
          onRetake={() => setPreviewKey((k) => k + 1)}
          canRetake
        />
      </div>
    );
  }

  if (!authReady) {
    return (
      <div className="qm-card p-10 text-center space-y-3">
        <div className="w-9 h-9 mx-auto rounded-xl border-4 border-[#20BF78] border-t-transparent animate-spin" />
        <p className="font-display text-lg font-bold text-[var(--qm-heading)]">Checking session...</p>
      </div>
    );
  }

  if (!firebaseUser || needsEmailVerification) {
    return (
      <div className="space-y-6 pb-8">
        <div className="max-w-xl mx-auto qm-card p-7 sm:p-9 text-center space-y-5 my-4">
          <PenSquare className="w-11 h-11 mx-auto text-[#20BF78]" />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--qm-heading)]">
            {needsEmailVerification ? 'Verify Your Email to Access Studio' : 'Sign In to Build & Manage Quizzes'}
          </h1>
          <p className="text-sm text-[var(--qm-secondary)]">
            {needsEmailVerification
              ? `Open the verification link sent to ${firebaseUser?.email} so you can create, publish, and analyze custom quizzes.`
              : 'Sign in with Google or email to edit these starter quizzes, create unlimited quizzes, save drafts, and track participant analytics.'}
          </p>

          <div className="flex flex-wrap justify-center gap-2.5">
            {!firebaseUser ? (
              <>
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
                  className="qm-btn-tactile min-h-[46px] px-5 py-2.5 rounded-xl bg-[#FFFFFF] text-[#07140F] font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" />
                  {googleBusy ? 'Connecting...' : 'Continue with Google'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="qm-btn-tactile min-h-[46px] px-5 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm cursor-pointer"
                >
                  Email Sign In / Sign Up
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    void resendVerification()
                      .then(() => showToast('Verification email sent!', 'success'))
                      .catch((e) => showToast(e instanceof Error ? e.message : 'Could not resend.', 'error'))
                  }
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-sm font-extrabold text-[var(--qm-heading)] cursor-pointer"
                >
                  Resend Email
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void reloadAuthUser().then((ok) =>
                      showToast(ok ? 'Email verified!' : 'Not verified yet — check your inbox.', ok ? 'success' : 'info'),
                    )
                  }
                  className="qm-btn-tactile min-h-[44px] px-5 py-2 rounded-xl bg-[#20BF78] text-white text-sm font-extrabold cursor-pointer"
                >
                  I Verified — Continue
                </button>
              </>
            )}
          </div>

          <form
            onSubmit={handleJoinByCode}
            className="pt-4 border-t border-[var(--qm-border-subtle)] flex items-center justify-center gap-2"
          >
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value)}
              placeholder="Have a Quiz Code?"
              className="w-44 px-3.5 py-2 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs font-bold text-[var(--qm-heading)] placeholder:text-[var(--qm-muted)] uppercase"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-xs font-extrabold text-[var(--qm-heading)] cursor-pointer"
            >
              Open
            </button>
          </form>
        </div>

        {starterQuizzes.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-[var(--qm-heading)]">
                Starter Quizzes ({starterQuizzes.length})
              </h2>
              <span className="text-xs font-bold text-[var(--qm-secondary)]">
                Sign in to edit or create your own
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {starterQuizzes.map((quiz) => {
                const safeCover = sanitizeImageUrl(quiz.coverImageUrl);
                return (
                  <article key={quiz.id} className="qm-card overflow-hidden flex flex-col justify-between">
                    <div>
                      <div className="relative h-36 bg-[var(--qm-surface-alt)] border-b border-[var(--qm-border-subtle)] overflow-hidden">
                        {safeCover ? (
                          <img src={safeCover} alt={quiz.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#192D24] to-[#0B1E16]">
                            <Sparkles className="w-10 h-10 text-[#20BF78]" />
                          </div>
                        )}
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg text-[11px] font-extrabold uppercase bg-[#20BF78] text-white border border-[#E8E4D5]">
                          {quiz.status}
                        </span>
                        <span className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-lg bg-[#07140F]/85 text-[#FFE681] font-mono text-xs font-extrabold border border-[#E8E4D5]/40">
                          {quiz.shareCode}
                        </span>
                      </div>
                      <div className="p-4 space-y-2">
                        <p className="text-xs font-extrabold text-[#60A5FA] uppercase tracking-wider">
                          {quiz.categoryName} · {quiz.difficulty}
                        </p>
                        <h3 className="font-display text-lg font-bold text-[var(--qm-heading)]">
                          {quiz.title}
                        </h3>
                        <p className="text-xs text-[var(--qm-secondary)] line-clamp-2">
                          {quiz.description}
                        </p>
                      </div>
                    </div>
                    <div className="px-4 pb-4 pt-2 border-t border-[var(--qm-border-subtle)] flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[var(--qm-muted)]">
                        {quiz.questionCount} Questions · {quiz.totalPoints} pts
                      </span>
                      <Link
                        to={`/quiz/${quiz.shareCode}`}
                        className="px-4 py-2 rounded-xl bg-[#20BF78] text-white font-extrabold text-xs hover:brightness-110 transition inline-flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" /> Play Quiz
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Header Banner */}
      <div className="qm-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#20BF78]">
            Quiz Creator Studio
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--qm-heading)] mt-0.5">
            My Quizzes
          </h1>
          <p className="text-sm text-[var(--qm-secondary)] mt-1">
            Build, preview, publish, share, and analyze your custom trivia quizzes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <form onSubmit={handleJoinByCode} className="flex items-center gap-2">
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[var(--qm-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                placeholder="Enter Quiz Code"
                className="w-40 sm:w-44 pl-9 pr-3 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs sm:text-sm font-bold text-[var(--qm-heading)] placeholder:text-[var(--qm-muted)] uppercase focus:border-[#20BF78] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-xs sm:text-sm hover:border-[#20BF78] transition cursor-pointer"
            >
              Join
            </button>
          </form>

          <Link
            to="/create-quiz"
            className="px-5 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm hover:brightness-110 transition flex items-center gap-2 shadow-[0_4px_0_rgba(0,0,0,0.28)]"
          >
            <Plus className="w-4 h-4" /> Create Quiz
          </Link>
        </div>
      </div>

      {/* Filters & Status Tabs */}
      <div className="qm-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'published', label: `Published (${counts.published})` },
              { id: 'draft', label: `Drafts (${counts.draft})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => changeTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition cursor-pointer ${
                statusTab === tab.id
                  ? 'bg-[#20BF78] text-white border-[#E8E4D5]'
                  : 'bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)]'
              }`}
            >
              {tab.label}
            </button>
          ))}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setAdminScope((s) => (s === 'mine' ? 'all' : 'mine'))}
              className={`px-3 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 transition cursor-pointer ${
                adminScope === 'all'
                  ? 'bg-[#C084FC]/20 text-[#C084FC] border-[#C084FC]'
                  : 'bg-[var(--qm-surface-alt)] text-[var(--qm-secondary)] border-[var(--qm-border-subtle)]'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              {adminScope === 'all' ? 'Admin: All Quizzes' : 'Admin: My Quizzes'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-none">
            <Search className="w-4 h-4 text-[var(--qm-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title or code..."
              className="w-full sm:w-52 pl-9 pr-3 py-2 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs sm:text-sm text-[var(--qm-heading)] placeholder:text-[var(--qm-muted)] focus:border-[#20BF78] focus:outline-none"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs sm:text-sm font-bold text-[var(--qm-heading)] focus:border-[#20BF78] focus:outline-none"
          >
            <option value="all" className="bg-[#12251D] text-[#FFF8E7]">
              All Categories
            </option>
            {CATEGORY_PRESETS.map((cat) => (
              <option key={cat.id} value={cat.id} className="bg-[#12251D] text-[#FFF8E7]">
                {cat.name}
              </option>
            ))}
            <option value="general-knowledge" className="bg-[#12251D] text-[#FFF8E7]">
              General Knowledge
            </option>
          </select>
        </div>
      </div>

      {/* Quiz Grid */}
      {loading ? (
        <div className="qm-card p-10 text-center space-y-3">
          <div className="w-9 h-9 mx-auto rounded-xl border-4 border-[#20BF78] border-t-transparent animate-spin" />
          <p className="font-display text-lg font-bold text-[var(--qm-heading)]">Loading your quizzes...</p>
        </div>
      ) : filteredQuizzes.length === 0 ? (
        <div className="qm-card p-10 text-center space-y-4">
          <FileText className="w-10 h-10 mx-auto text-[#20BF78]" />
          <h2 className="font-display text-2xl font-bold text-[var(--qm-heading)]">
            {quizzes.length === 0 ? 'Create Your First Custom Quiz' : 'No Quizzes Match Your Filter'}
          </h2>
          <p className="text-sm text-[var(--qm-secondary)] max-w-md mx-auto">
            {quizzes.length === 0
              ? 'Design unlimited multiple-choice, true/false, multiple-select, and image-based questions, then share a link or code with friends or students.'
              : 'Try clearing your search or switching status tabs.'}
          </p>
          <Link
            to="/create-quiz"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm hover:brightness-110 transition"
          >
            <Plus className="w-4 h-4" /> Create New Quiz
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredQuizzes.map((quiz) => {
            const safeCover = sanitizeImageUrl(quiz.coverImageUrl);
            const busy = busyQuizId === quiz.id;
            return (
              <article
                key={quiz.id}
                className="qm-card overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {/* Cover */}
                  <div className="relative h-36 bg-[var(--qm-surface-alt)] border-b border-[var(--qm-border-subtle)] overflow-hidden">
                    {safeCover ? (
                      <img
                        src={safeCover}
                        alt={quiz.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#192D24] to-[#0B1E16]">
                        <Sparkles className="w-10 h-10 text-[#20BF78]" />
                      </div>
                    )}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold uppercase border ${
                          quiz.status === 'published'
                            ? 'bg-[#20BF78] text-white border-[#E8E4D5]'
                            : 'bg-[#FFE681] text-[#17150A] border-[#E8E4D5]'
                        }`}
                      >
                        {quiz.status}
                      </span>
                      <span className="px-2 py-1 rounded-lg text-[11px] font-extrabold bg-[#07140F]/85 text-[#FFF8E7] border border-[#E8E4D5]/40 inline-flex items-center gap-1">
                        {quiz.visibility === 'public' ? (
                          <>
                            <Globe className="w-3 h-3 text-[#20BF78]" /> Public
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3 text-[#FB923C]" /> Private
                          </>
                        )}
                      </span>
                    </div>
                    <span className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-lg bg-[#07140F]/85 text-[#FFE681] font-mono text-xs font-extrabold border border-[#E8E4D5]/40">
                      {quiz.shareCode}
                    </span>
                  </div>

                  {/* Body */}
                  <div className="p-4 space-y-3">
                    <div>
                      <p className="text-xs font-extrabold text-[#60A5FA] uppercase tracking-wider">
                        {quiz.categoryName} · {quiz.difficulty}
                      </p>
                      <h3 className="font-display text-lg font-bold text-[var(--qm-heading)] line-clamp-2 mt-0.5">
                        {quiz.title}
                      </h3>
                      {adminScope === 'all' && (
                        <p className="text-xs text-[var(--qm-muted)] mt-0.5">
                          By {quiz.creatorName}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] p-2">
                        <p className="text-[10px] font-extrabold uppercase text-[var(--qm-muted)]">
                          Questions
                        </p>
                        <p className="font-display text-base font-extrabold text-[var(--qm-heading)]">
                          {quiz.questionCount}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] p-2">
                        <p className="text-[10px] font-extrabold uppercase text-[var(--qm-muted)]">
                          Attempts
                        </p>
                        <p className="font-display text-base font-extrabold text-[#60A5FA]">
                          {quiz.attemptCount || 0}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] p-2">
                        <p className="text-[10px] font-extrabold uppercase text-[var(--qm-muted)]">
                          Avg Score
                        </p>
                        <p className="font-display text-base font-extrabold text-[#20BF78]">
                          {quiz.attemptCount > 0 ? `${quiz.avgScorePct || 0}%` : '—'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="px-4 pb-4 pt-2 border-t border-[var(--qm-border-subtle)] space-y-2">
                  {quiz.status === 'published' && (
                    <Link
                      to={`/quiz/${quiz.shareCode}`}
                      className="w-full py-2.5 px-3 rounded-xl bg-[#20BF78] text-white font-extrabold text-xs sm:text-sm hover:brightness-110 transition flex items-center justify-center gap-1.5 shadow-[0_3px_0_rgba(0,0,0,0.28)]"
                    >
                      <Play className="w-4 h-4 fill-current" /> Play Quiz
                    </Link>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <Link
                      to={`/edit-quiz/${quiz.id}`}
                      className="py-2 px-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] hover:border-[#20BF78] text-xs font-extrabold text-[var(--qm-heading)] flex items-center justify-center gap-1 transition"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#20BF78]" /> Edit
                    </Link>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handlePreview(quiz)}
                      className="py-2 px-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] hover:border-[#FFE681] text-xs font-extrabold text-[var(--qm-heading)] flex items-center justify-center gap-1 transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#FFE681]" /> Preview
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setShareTarget(quiz)}
                      className="py-2 px-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] hover:border-[#60A5FA] text-xs font-extrabold text-[var(--qm-heading)] flex items-center justify-center gap-1 transition cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#60A5FA]" /> Share
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      to={`/my-quizzes/${quiz.id}/results`}
                      className="py-2 px-3 rounded-xl bg-[#20BF78]/15 border border-[#20BF78]/50 hover:bg-[#20BF78] hover:text-white text-xs font-extrabold text-[#20BF78] flex items-center justify-center gap-1.5 transition"
                    >
                      <BarChart3 className="w-3.5 h-3.5" /> View Results
                    </Link>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleTogglePublish(quiz)}
                      className="py-2 px-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] hover:border-[#20BF78] text-xs font-extrabold text-[var(--qm-heading)] flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Rocket className="w-3.5 h-3.5 text-[#20BF78]" />
                      {quiz.status === 'published' ? 'Unpublish' : 'Publish'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDuplicate(quiz)}
                      className="text-xs font-bold text-[var(--qm-secondary)] hover:text-[#60A5FA] flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> Duplicate
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setDeleteTarget(quiz)}
                      className="text-xs font-bold text-[#F472B6] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Share Modal */}
      {shareTarget && (
        <ShareQuizModal
          open={Boolean(shareTarget)}
          onClose={() => setShareTarget(null)}
          title={shareTarget.title}
          shareCode={shareTarget.shareCode}
          visibility={shareTarget.visibility}
          status={shareTarget.status}
          onOpenQuiz={() => navigate(`/quiz/${shareTarget.shareCode}`)}
        />
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Quiz?"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--qm-text)]">
            Are you sure you want to permanently delete{' '}
            <span className="font-extrabold text-[var(--qm-heading)]">
              &ldquo;{deleteTarget?.title}&rdquo;
            </span>
            ? All of its questions and answer keys will be removed.
          </p>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-sm font-extrabold text-[var(--qm-heading)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyQuizId !== null}
              onClick={() => void handleConfirmDelete()}
              className="px-4 py-2 rounded-xl bg-[#F472B6] text-[#17150A] text-sm font-extrabold cursor-pointer"
            >
              {busyQuizId ? 'Deleting...' : 'Delete Permanently'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
