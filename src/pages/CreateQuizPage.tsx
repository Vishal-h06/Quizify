import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckSquare,
  CircleDot,
  Clock,
  Copy,
  Eye,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  ListChecks,
  Lock,
  Plus,
  Rocket,
  Save,
  Settings2,
  Share2,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { CATEGORY_PRESETS, sanitizeImageUrl } from '../lib/constants';
import { fetchActiveCategories } from '../services/gameService';
import {
  createBlankQuestion,
  DEFAULT_CUSTOM_QUIZ_SETTINGS,
  fetchCustomQuizForEdit,
  generateQuestionId,
  generateQuizShareCode,
  PRESET_COVER_GRADIENTS,
  saveCustomQuiz,
  uploadCustomQuizImage,
} from '../services/customQuizService';
import { QuizRunner } from '../components/quiz/QuizRunner';
import { ShareQuizModal } from '../components/quiz/ShareQuizModal';
import type {
  CategoryDoc,
  CustomQuiz,
  CustomQuizQuestionType,
  CustomQuizQuestionWithKey,
  CustomQuizSettings,
  CustomQuizStatus,
  CustomQuizVisibility,
  DifficultyLevel,
} from '../types/game';

type EditorTab = 'info' | 'questions' | 'settings';

const QUESTION_TYPE_OPTIONS: Array<{
  type: CustomQuizQuestionType;
  label: string;
  short: string;
  desc: string;
}> = [
  {
    type: 'multiple_choice',
    label: 'Multiple Choice',
    short: 'MC',
    desc: '4+ options, one correct answer',
  },
  {
    type: 'true_false',
    label: 'True or False',
    short: 'T/F',
    desc: 'Statement with True or False answer',
  },
  {
    type: 'multiple_select',
    label: 'Multiple Select',
    short: 'Multi',
    desc: 'Multiple options, 1+ correct answers',
  },
  {
    type: 'image_based',
    label: 'Image-Based',
    short: 'Image',
    desc: 'Visual image question with options',
  },
];

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="w-full text-left p-4 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)] transition flex items-center justify-between gap-4 cursor-pointer"
    >
      <div className="min-w-0">
        <p className="font-bold text-sm text-[var(--qm-heading)]">{label}</p>
        <p className="text-xs text-[var(--qm-secondary)] mt-0.5">{description}</p>
      </div>
      <div
        className={`shrink-0 w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
          checked ? 'bg-[#20BF78] justify-end' : 'bg-[var(--qm-surface)] border border-[var(--qm-border-subtle)] justify-start'
        }`}
      >
        <span className="w-5 h-5 rounded-full bg-white shadow" />
      </div>
    </button>
  );
}

export function CreateQuizPage() {
  const { quizId: routeQuizId } = useParams<{ quizId?: string }>();
  const navigate = useNavigate();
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

  const [activeTab, setActiveTab] = useState<EditorTab>('info');
  const [loading, setLoading] = useState(Boolean(routeQuizId));
  const [googleBusy, setGoogleBusy] = useState(false);
  const [savingMode, setSavingMode] = useState<'draft' | 'publish' | null>(null);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>(() => [
    ...CATEGORY_PRESETS.map((c) => ({ id: c.id, name: c.name })),
    { id: 'general-knowledge', name: 'General Knowledge' },
  ]);

  // Quiz Metadata
  const [savedQuizId, setSavedQuizId] = useState<string | undefined>(routeQuizId);
  const [creatorId, setCreatorId] = useState<string>(firebaseUser?.uid || '');
  const [shareCode, setShareCode] = useState<string>(() => generateQuizShareCode());
  const [status, setStatus] = useState<CustomQuizStatus>('draft');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [categoryId, setCategoryId] = useState(CATEGORY_PRESETS[0].id);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [passingPercentage, setPassingPercentage] = useState(60);
  const [maxAttempts, setMaxAttempts] = useState(0);
  const [visibility, setVisibility] = useState<CustomQuizVisibility>('public');
  const [settings, setSettings] = useState<CustomQuizSettings>(DEFAULT_CUSTOM_QUIZ_SETTINGS);

  // Questions State
  const [questions, setQuestions] = useState<CustomQuizQuestionWithKey[]>(() => [
    createBlankQuestion('multiple_choice', 0),
  ]);
  const [selectedQuestionIdx, setSelectedQuestionIdx] = useState(0);
  const [removedQuestionIds, setRemovedQuestionIds] = useState<string[]>([]);

  // Uploads / Modals / Preview
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingQImg, setUploadingQImg] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const questionImgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetchActiveCategories()
      .then((cats: CategoryDoc[]) => {
        if (cats.length > 0) {
          setCategories([
            ...cats.map((c) => ({ id: c.id, name: c.name })),
            { id: 'general-knowledge', name: 'General Knowledge' },
          ]);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!routeQuizId) {
      setLoading(false);
      return;
    }
    if (!authReady) return;
    if (!firebaseUser?.emailVerified) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    fetchCustomQuizForEdit(routeQuizId)
      .then((loaded) => {
        if (!active) return;
        if (!loaded) {
          showToast('Quiz not found.', 'error');
          navigate('/my-quizzes', { replace: true });
          return;
        }
        if (loaded.quiz.creatorId !== firebaseUser.uid && !isAdmin) {
          showToast('You do not have permission to edit this quiz.', 'error');
          navigate('/my-quizzes', { replace: true });
          return;
        }
        setSavedQuizId(loaded.quiz.id);
        setCreatorId(loaded.quiz.creatorId);
        setShareCode(loaded.quiz.shareCode || generateQuizShareCode());
        setStatus(loaded.quiz.status);
        setTitle(loaded.quiz.title);
        setDescription(loaded.quiz.description || '');
        setCoverImageUrl(loaded.quiz.coverImageUrl || '');
        setCategoryId(loaded.quiz.categoryId || CATEGORY_PRESETS[0].id);
        setDifficulty(loaded.quiz.difficulty || 'medium');
        setPassingPercentage(loaded.quiz.passingPercentage ?? 60);
        setMaxAttempts(loaded.quiz.maxAttempts ?? 0);
        setVisibility(loaded.quiz.visibility || 'public');
        setSettings({ ...DEFAULT_CUSTOM_QUIZ_SETTINGS, ...loaded.quiz.settings });
        setQuestions(
          loaded.questions.length > 0
            ? loaded.questions
            : [createBlankQuestion('multiple_choice', 0)],
        );
        setSelectedQuestionIdx(0);
        setRemovedQuestionIds([]);
      })
      .catch(() => {
        if (active) {
          showToast('Could not load quiz for editing.', 'error');
          navigate('/my-quizzes', { replace: true });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, firebaseUser, isAdmin, navigate, routeQuizId, showToast]);

  const activeQuestion = questions[selectedQuestionIdx] || questions[0];
  const totalPoints = useMemo(
    () => questions.reduce((sum, q) => sum + Math.max(1, Number(q.points) || 10), 0),
    [questions],
  );
  const selectedCategoryName = useMemo(
    () => categories.find((c) => c.id === categoryId)?.name || 'General Knowledge',
    [categories, categoryId],
  );

  // Build preview quiz snapshot from live editor state
  const previewQuizSnapshot = useMemo<CustomQuiz>(
    () => ({
      id: savedQuizId || 'preview_quiz',
      creatorId: firebaseUser?.uid || 'preview',
      creatorName: profile?.username || 'You',
      title: title.trim() || 'Untitled Quiz Preview',
      description: description.trim(),
      coverImageUrl,
      categoryId,
      categoryName: selectedCategoryName,
      difficulty,
      status,
      visibility,
      shareCode,
      passingPercentage,
      maxAttempts,
      questionCount: questions.length,
      totalPoints,
      settings,
      attemptCount: 0,
      scorePctSum: 0,
      avgScorePct: 0,
    }),
    [
      categoryId,
      coverImageUrl,
      description,
      difficulty,
      firebaseUser?.uid,
      maxAttempts,
      passingPercentage,
      profile?.username,
      questions.length,
      savedQuizId,
      selectedCategoryName,
      settings,
      shareCode,
      status,
      title,
      totalPoints,
      visibility,
    ],
  );

  // Question CRUD helpers
  const updateActiveQuestion = (patch: Partial<CustomQuizQuestionWithKey>) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === selectedQuestionIdx ? { ...q, ...patch } : q)),
    );
  };

  const handleQuestionTypeChange = (nextType: CustomQuizQuestionType) => {
    if (!activeQuestion) return;
    if (nextType === 'true_false') {
      updateActiveQuestion({
        type: nextType,
        options: ['True', 'False'],
        correctIndices: [activeQuestion.correctIndices[0] === 1 ? 1 : 0],
      });
      return;
    }
    const baseOpts =
      activeQuestion.type === 'true_false' || activeQuestion.options.length < 4
        ? [
            activeQuestion.options[0] || '',
            activeQuestion.options[1] || '',
            activeQuestion.options[2] || '',
            activeQuestion.options[3] || '',
          ]
        : activeQuestion.options;
    const nextCorrect =
      nextType === 'multiple_select'
        ? activeQuestion.correctIndices.length > 0
          ? activeQuestion.correctIndices
          : [0]
        : [Math.min(baseOpts.length - 1, activeQuestion.correctIndices[0] ?? 0)];

    updateActiveQuestion({
      type: nextType,
      options: baseOpts,
      correctIndices: nextCorrect,
    });
  };

  const handleAddQuestion = (type: CustomQuizQuestionType = 'multiple_choice') => {
    const fresh = createBlankQuestion(type, questions.length);
    setQuestions((prev) => [...prev, fresh]);
    setSelectedQuestionIdx(questions.length);
  };

  const handleDuplicateQuestion = (idx: number) => {
    const src = questions[idx];
    if (!src) return;
    const newId = generateQuestionId(questions.length + 1);
    const clone: CustomQuizQuestionWithKey = {
      ...src,
      id: newId,
      questionId: newId,
      options: [...src.options],
      correctIndices: [...src.correctIndices],
    };
    const next = [...questions];
    next.splice(idx + 1, 0, clone);
    setQuestions(next);
    setSelectedQuestionIdx(idx + 1);
    showToast('Question duplicated.', 'info');
  };

  const handleDeleteQuestion = (idx: number) => {
    if (questions.length <= 1) {
      showToast('A quiz must have at least one question.', 'error');
      return;
    }
    const target = questions[idx];
    if (target?.questionId) {
      setRemovedQuestionIds((prev) => [...prev, target.questionId]);
    }
    const next = questions.filter((_, i) => i !== idx);
    setQuestions(next);
    setSelectedQuestionIdx((prev) => Math.max(0, Math.min(prev, next.length - 1)));
  };

  const handleMoveQuestion = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= questions.length) return;
    const next = [...questions];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setQuestions(next);
    setSelectedQuestionIdx(targetIdx);
  };

  const handleOptionTextChange = (optIdx: number, val: string) => {
    if (!activeQuestion) return;
    const nextOpts = [...activeQuestion.options];
    nextOpts[optIdx] = val;
    updateActiveQuestion({ options: nextOpts });
  };

  const handleToggleCorrectOption = (optIdx: number) => {
    if (!activeQuestion) return;
    if (activeQuestion.type === 'multiple_select') {
      const exists = activeQuestion.correctIndices.includes(optIdx);
      if (exists && activeQuestion.correctIndices.length === 1) {
        showToast('At least one correct answer must remain selected.', 'info');
        return;
      }
      const next = exists
        ? activeQuestion.correctIndices.filter((c) => c !== optIdx)
        : [...activeQuestion.correctIndices, optIdx].sort((a, b) => a - b);
      updateActiveQuestion({ correctIndices: next });
    } else {
      updateActiveQuestion({ correctIndices: [optIdx] });
    }
  };

  const handleAddOption = () => {
    if (!activeQuestion || activeQuestion.type === 'true_false') return;
    if (activeQuestion.options.length >= 8) {
      showToast('Maximum 8 options per question.', 'info');
      return;
    }
    updateActiveQuestion({ options: [...activeQuestion.options, ''] });
  };

  const handleRemoveOption = (optIdx: number) => {
    if (!activeQuestion || activeQuestion.type === 'true_false') return;
    if (activeQuestion.options.length <= 4) {
      showToast('Multiple choice questions require at least 4 options.', 'info');
      return;
    }
    const nextOpts = activeQuestion.options.filter((_, i) => i !== optIdx);
    const nextCorrect = activeQuestion.correctIndices
      .filter((c) => c !== optIdx)
      .map((c) => (c > optIdx ? c - 1 : c));
    updateActiveQuestion({
      options: nextOpts,
      correctIndices: nextCorrect.length > 0 ? nextCorrect : [0],
    });
  };

  const handleUploadCover = async (file: File | undefined) => {
    if (!file) return;
    setUploadingCover(true);
    try {
      const url = await uploadCustomQuizImage(file, 'quiz-covers');
      setCoverImageUrl(url);
      showToast('Cover image uploaded!', 'success');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Upload failed — you can also paste an image URL or pick a preset cover.',
        'error',
      );
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  const handleUploadQuestionImage = async (file: File | undefined) => {
    if (!file) return;
    setUploadingQImg(true);
    try {
      const url = await uploadCustomQuizImage(file, 'quiz-questions');
      updateActiveQuestion({ imageUrl: url });
      showToast('Question image uploaded!', 'success');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Upload failed — you can also paste a direct HTTPS image URL.',
        'error',
      );
    } finally {
      setUploadingQImg(false);
      if (questionImgInputRef.current) questionImgInputRef.current.value = '';
    }
  };

  const validateForSave = (targetStatus: CustomQuizStatus): string | null => {
    if (title.trim().length < 2) {
      setActiveTab('info');
      return 'Please enter a quiz title (at least 2 characters).';
    }
    if (targetStatus === 'published' && questions.length === 0) {
      setActiveTab('questions');
      return 'Add at least 1 question before publishing your quiz.';
    }
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      if (q.text.trim().length < 2) {
        if (targetStatus === 'published') {
          setActiveTab('questions');
          setSelectedQuestionIdx(i);
          return `Question ${i + 1} needs question text before publishing.`;
        }
      }
      if (targetStatus === 'published') {
        const emptyOpt = q.options.findIndex((o) => !o.trim());
        if (emptyOpt !== -1) {
          setActiveTab('questions');
          setSelectedQuestionIdx(i);
          return `Question ${i + 1}: Option ${String.fromCharCode(65 + emptyOpt)} cannot be empty.`;
        }
        if (q.correctIndices.length === 0) {
          setActiveTab('questions');
          setSelectedQuestionIdx(i);
          return `Question ${i + 1} needs at least one correct answer selected.`;
        }
        if (q.type === 'image_based' && !sanitizeImageUrl(q.imageUrl)) {
          setActiveTab('questions');
          setSelectedQuestionIdx(i);
          return `Question ${i + 1} is an Image-Based question — please upload or link an image.`;
        }
      }
    }
    return null;
  };

  const handleSave = async (targetStatus: CustomQuizStatus) => {
    if (!firebaseUser?.emailVerified) {
      showToast('Please sign in with a verified account before saving.', 'error');
      navigate('/login');
      return;
    }
    const validationErr = validateForSave(targetStatus);
    if (validationErr) {
      showToast(validationErr, 'error');
      return;
    }

    // For drafts, gracefully pad any incomplete question fields so Firestore schema constraints pass cleanly
    const preparedQuestions =
      targetStatus === 'draft'
        ? questions
            .filter((q) => q.text.trim().length >= 2 || questions.length === 1)
            .map((q, idx) => ({
              ...q,
              text: q.text.trim().length >= 2 ? q.text.trim() : `Draft Question ${idx + 1}`,
              options: q.options.map((opt, oIdx) =>
                opt.trim() ? opt.trim() : q.type === 'true_false' ? (oIdx === 0 ? 'True' : 'False') : `Option ${String.fromCharCode(65 + oIdx)}`,
              ),
            }))
        : questions;

    setSavingMode(targetStatus === 'published' ? 'publish' : 'draft');
    try {
      const result = await saveCustomQuiz({
        quizId: savedQuizId,
        creatorId: creatorId || firebaseUser.uid,
        creatorName: profile?.username || firebaseUser.displayName || 'Quiz Creator',
        title,
        description,
        coverImageUrl,
        categoryId,
        categoryName: selectedCategoryName,
        difficulty,
        status: targetStatus,
        visibility,
        shareCode,
        passingPercentage,
        maxAttempts: settings.allowRetakes ? maxAttempts : 1,
        settings,
        questions: preparedQuestions,
        removedQuestionIds,
      });

      setSavedQuizId(result.quizId);
      setShareCode(result.shareCode);
      setStatus(targetStatus);
      setRemovedQuestionIds([]);
      setQuestions(preparedQuestions);

      if (!routeQuizId) {
        navigate(`/edit-quiz/${result.quizId}`, { replace: true });
      }

      if (targetStatus === 'published') {
        showToast('Quiz published! Share your link or code with participants.', 'success');
        setShareModalOpen(true);
      } else {
        showToast('Draft saved to My Quizzes.', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save quiz.', 'error');
    } finally {
      setSavingMode(null);
    }
  };

  const handleOpenPreview = () => {
    const validForPreview = questions.filter(
      (q) => q.text.trim().length >= 2 && q.options.every((o) => o.trim().length > 0),
    );
    if (validForPreview.length === 0) {
      showToast('Add at least one complete question (text + filled options) to preview.', 'info');
      setActiveTab('questions');
      return;
    }
    setPreviewKey((k) => k + 1);
    setPreviewOpen(true);
  };

  if (!authReady || loading) {
    return (
      <div className="qm-card p-10 text-center space-y-3">
        <div className="w-9 h-9 mx-auto rounded-xl border-4 border-[#20BF78] border-t-transparent animate-spin" />
        <p className="font-display text-lg font-bold text-[var(--qm-heading)]">Loading Quiz Studio...</p>
      </div>
    );
  }

  if (!firebaseUser || needsEmailVerification) {
    return (
      <div className="max-w-xl mx-auto qm-card p-7 sm:p-9 text-center space-y-5 my-6">
        <Layers className="w-11 h-11 mx-auto text-[#20BF78]" />
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--qm-heading)]">
          {needsEmailVerification ? 'Verify Your Email to Create Quizzes' : 'Sign In to Create Your Own Quiz'}
        </h1>
        <p className="text-sm text-[var(--qm-secondary)]">
          {needsEmailVerification
            ? `Verify your email address (${firebaseUser?.email}) so we can save your quizzes securely.`
            : 'Sign in with Google or email to save drafts, publish custom quizzes, and collect participant results.'}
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
                className="qm-btn-tactile min-h-[46px] px-5 py-2.5 rounded-xl bg-[#FFFFFF] text-[#07140F] font-extrabold text-sm cursor-pointer disabled:opacity-60"
              >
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
      </div>
    );
  }

  // Fullscreen In-Page Preview Mode (zero DB writes)
  if (previewOpen) {
    const readyQuestions = questions.filter(
      (q) => q.text.trim().length >= 2 && q.options.every((o) => o.trim().length > 0),
    );
    return (
      <div className="max-w-4xl mx-auto pb-8">
        <QuizRunner
          key={previewKey}
          quiz={{ ...previewQuizSnapshot, questionCount: readyQuestions.length }}
          questions={readyQuestions}
          previewQuestionsWithKeys={readyQuestions}
          isPreview
          onExit={() => setPreviewOpen(false)}
          onRetake={() => setPreviewKey((k) => k + 1)}
          canRetake
        />
      </div>
    );
  }

  const safeCoverPreview = sanitizeImageUrl(coverImageUrl);
  const safeActiveQImg = sanitizeImageUrl(activeQuestion?.imageUrl || '');

  return (
    <div className="space-y-6 pb-8">
      {/* Top Studio Header Bar */}
      <div className="qm-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <Link
            to="/my-quizzes"
            className="shrink-0 w-10 h-10 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)] flex items-center justify-center text-[var(--qm-heading)] transition"
            aria-label="Back to My Quizzes"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--qm-heading)] truncate">
                {savedQuizId ? 'Edit Quiz Studio' : 'Create Your Own Quiz'}
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold uppercase tracking-wider border ${
                  status === 'published'
                    ? 'bg-[#20BF78]/20 text-[#20BF78] border-[#20BF78]/50'
                    : 'bg-[#FFE681] text-[#17150A] border-[#E8E4D5]'
                }`}
              >
                {status}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--qm-secondary)] truncate mt-0.5">
              {title.trim() || 'Untitled Quiz'} · {questions.length} question{questions.length === 1 ? '' : 's'} · {totalPoints} pts
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenPreview}
            className="px-3.5 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-xs sm:text-sm hover:border-[#FFE681] transition flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-4 h-4 text-[#FFE681]" /> Preview
          </button>

          {savedQuizId && (
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="px-3.5 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-xs sm:text-sm hover:border-[#60A5FA] transition flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[#60A5FA]" /> Share
            </button>
          )}

          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => void handleSave('draft')}
            className="px-4 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-xs sm:text-sm hover:border-[#20BF78] transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4 text-[#20BF78]" />
            {savingMode === 'draft' ? 'Saving...' : 'Save Draft'}
          </button>

          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => void handleSave('published')}
            className="px-4 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-xs sm:text-sm hover:brightness-110 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Rocket className="w-4 h-4" />
            {savingMode === 'publish' ? 'Publishing...' : status === 'published' ? 'Update & Share' : 'Publish Quiz'}
          </button>
        </div>
      </div>

      {/* Studio Section Tabs */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {(
          [
            { id: 'info', label: '1. Quiz Info', icon: FileText },
            { id: 'questions', label: `2. Questions (${questions.length})`, icon: ListChecks },
            { id: 'settings', label: '3. Settings', icon: Settings2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 sm:px-4 py-3 rounded-2xl border-2 font-extrabold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer ${
                active
                  ? 'bg-[#20BF78] text-white border-[#E8E4D5] shadow-[0_4px_0_rgba(0,0,0,0.28)]'
                  : 'bg-[var(--qm-surface)] text-[var(--qm-heading)] border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ====================================================================
          TAB 1: QUIZ INFORMATION
      ==================================================================== */}
      {activeTab === 'info' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 qm-card p-5 sm:p-6 space-y-5">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] mb-1.5">
                Quiz Title *
              </label>
              <input
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Ultimate Space Exploration Challenge"
                className="w-full px-4 py-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-[var(--qm-heading)] placeholder:text-[var(--qm-muted)] font-semibold focus:border-[#20BF78] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] mb-1.5">
                Quiz Description
              </label>
              <textarea
                rows={4}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what participants will learn or be tested on..."
                className="w-full px-4 py-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-[var(--qm-heading)] placeholder:text-[var(--qm-muted)] text-sm focus:border-[#20BF78] focus:outline-none resize-y"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] mb-1.5">
                  Category
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-[var(--qm-heading)] font-semibold text-sm focus:border-[#20BF78] focus:outline-none"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id} className="bg-[#12251D] text-[#FFF8E7]">
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] mb-1.5">
                  Difficulty Level
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['easy', 'medium', 'hard'] as DifficultyLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setDifficulty(lvl)}
                      className={`py-2.5 rounded-xl border text-xs font-extrabold capitalize transition cursor-pointer ${
                        difficulty === lvl
                          ? 'bg-[#20BF78] text-white border-[#E8E4D5]'
                          : 'bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] mb-1.5">
                  Time Limit ({settings.timerMode === 'per_question' ? 'sec / question' : 'minutes total'})
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={settings.timerMode === 'per_question' ? 5 : 1}
                    max={settings.timerMode === 'per_question' ? 300 : 240}
                    value={
                      settings.timerMode === 'per_question'
                        ? settings.timeLimitSeconds
                        : Math.max(1, Math.round(settings.timeLimitSeconds / 60))
                    }
                    onChange={(e) => {
                      const raw = Math.max(1, Number(e.target.value) || 1);
                      setSettings((s) => ({
                        ...s,
                        timerEnabled: true,
                        timeLimitSeconds:
                          s.timerMode === 'per_question'
                            ? Math.min(300, Math.max(5, raw))
                            : Math.min(14400, raw * 60),
                      }));
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-[var(--qm-heading)] font-bold text-sm focus:border-[#20BF78] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] mb-1.5">
                  Passing Percentage (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={passingPercentage}
                  onChange={(e) => setPassingPercentage(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-[var(--qm-heading)] font-bold text-sm focus:border-[#20BF78] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] mb-1.5">
                  Max Attempts (0 = Unlimited)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={settings.allowRetakes ? maxAttempts : 1}
                  disabled={!settings.allowRetakes}
                  onChange={(e) => setMaxAttempts(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-[var(--qm-heading)] font-bold text-sm focus:border-[#20BF78] focus:outline-none disabled:opacity-50"
                />
              </div>
            </div>

            {/* Public vs Private */}
            <div className="space-y-2">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)]">
                Quiz Visibility
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setVisibility('public')}
                  className={`p-4 rounded-2xl border-2 text-left transition flex items-start gap-3 cursor-pointer ${
                    visibility === 'public'
                      ? 'border-[#20BF78] bg-[#20BF78]/15'
                      : 'border-[var(--qm-border-subtle)] bg-[var(--qm-surface-alt)]'
                  }`}
                >
                  <Globe className="w-5 h-5 text-[#20BF78] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-extrabold text-sm text-[var(--qm-heading)]">Public Quiz</p>
                    <p className="text-xs text-[var(--qm-secondary)] mt-0.5">
                      Discoverable by community & playable via link or code.
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('private')}
                  className={`p-4 rounded-2xl border-2 text-left transition flex items-start gap-3 cursor-pointer ${
                    visibility === 'private'
                      ? 'border-[#FB923C] bg-[#FB923C]/15'
                      : 'border-[var(--qm-border-subtle)] bg-[var(--qm-surface-alt)]'
                  }`}
                >
                  <Lock className="w-5 h-5 text-[#FB923C] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-extrabold text-sm text-[var(--qm-heading)]">Private Quiz</p>
                    <p className="text-xs text-[var(--qm-secondary)] mt-0.5">
                      Hidden from public listings — only accessible with link or quiz code.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('questions')}
                className="px-5 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm hover:brightness-110 transition cursor-pointer"
              >
                Continue to Questions →
              </button>
            </div>
          </div>

          {/* Right Column: Cover Image Studio */}
          <div className="qm-card p-5 sm:p-6 space-y-4 h-fit">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[var(--qm-heading)] flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-[#20BF78]" /> Cover Image
              </h2>
              {coverImageUrl && (
                <button
                  type="button"
                  onClick={() => setCoverImageUrl('')}
                  className="text-xs font-extrabold text-[#F472B6] hover:underline cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>

            <div className="aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] flex items-center justify-center relative">
              {safeCoverPreview ? (
                <img
                  src={safeCoverPreview}
                  alt="Quiz cover preview"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-4 space-y-1.5">
                  <ImageIcon className="w-8 h-8 mx-auto text-[var(--qm-muted)]" />
                  <p className="text-xs font-bold text-[var(--qm-secondary)]">
                    Upload a cover or pick a preset below
                  </p>
                </div>
              )}
            </div>

            <input
              ref={coverInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => void handleUploadCover(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={uploadingCover}
              onClick={() => coverInputRef.current?.click()}
              className="w-full py-2.5 px-4 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-sm hover:border-[#20BF78] transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#20BF78]" />
              {uploadingCover ? 'Uploading Cover...' : 'Upload Cover Image'}
            </button>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] mb-1">
                Or Paste Image URL
              </label>
              <input
                type="url"
                value={coverImageUrl}
                onChange={(e) => setCoverImageUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs text-[var(--qm-heading)] placeholder:text-[var(--qm-muted)] focus:border-[#20BF78] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)]">
                Quick Preset Covers
              </p>
              <div className="grid grid-cols-3 gap-2">
                {PRESET_COVER_GRADIENTS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setCoverImageUrl(preset.url)}
                    className={`relative aspect-[16/10] rounded-xl overflow-hidden border-2 transition cursor-pointer ${
                      coverImageUrl === preset.url
                        ? 'border-[#20BF78] ring-2 ring-[#20BF78]/40'
                        : 'border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)]'
                    }`}
                    title={preset.label}
                  >
                    <img src={preset.url} alt={preset.label} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 2: UNLIMITED QUESTION EDITOR (Desktop 2-col / Mobile 1-col)
      ==================================================================== */}
      {activeTab === 'questions' && activeQuestion && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Question List */}
          <div className="lg:col-span-4 qm-card p-4 space-y-3 lg:sticky lg:top-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--qm-heading)]">
                  Questions ({questions.length})
                </h2>
                <p className="text-xs text-[var(--qm-secondary)]">Total: {totalPoints} points</p>
              </div>
              <button
                type="button"
                onClick={() => handleAddQuestion('multiple_choice')}
                className="px-3.5 py-2 rounded-xl bg-[#20BF78] text-white font-extrabold text-xs hover:brightness-110 transition flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Question
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {QUESTION_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => handleAddQuestion(opt.type)}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] hover:border-[#20BF78] text-[11px] font-bold text-[var(--qm-text)] transition text-left truncate cursor-pointer"
                >
                  + {opt.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-1">
              {questions.map((q, idx) => {
                const isSelected = idx === selectedQuestionIdx;
                const typeBadge =
                  QUESTION_TYPE_OPTIONS.find((t) => t.type === q.type)?.short || 'MC';
                return (
                  <div
                    key={q.questionId || idx}
                    onClick={() => setSelectedQuestionIdx(idx)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedQuestionIdx(idx);
                      }
                    }}
                    className={`p-3 rounded-xl border-2 transition cursor-pointer ${
                      isSelected
                        ? 'border-[#20BF78] bg-[#20BF78]/15'
                        : 'border-[var(--qm-border-subtle)] bg-[var(--qm-surface-alt)] hover:border-[var(--qm-border)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black text-[#FFE681]">Q{idx + 1}</span>
                          <span className="px-1.5 py-0.5 rounded bg-[var(--qm-surface)] border border-[var(--qm-border-subtle)] text-[10px] font-extrabold text-[#60A5FA]">
                            {typeBadge}
                          </span>
                          <span className="text-[11px] font-bold text-[var(--qm-muted)]">
                            {q.points} pts
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[var(--qm-heading)] truncate mt-1">
                          {q.text.trim() || 'Untitled question...'}
                        </p>
                      </div>

                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveQuestion(idx, -1)}
                          className="p-1 rounded-lg hover:bg-[var(--qm-surface)] text-[var(--qm-secondary)] hover:text-[var(--qm-heading)] disabled:opacity-30 cursor-pointer"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === questions.length - 1}
                          onClick={() => handleMoveQuestion(idx, 1)}
                          className="p-1 rounded-lg hover:bg-[var(--qm-surface)] text-[var(--qm-secondary)] hover:text-[var(--qm-heading)] disabled:opacity-30 cursor-pointer"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateQuestion(idx)}
                          className="p-1 rounded-lg hover:bg-[var(--qm-surface)] text-[var(--qm-secondary)] hover:text-[#60A5FA] cursor-pointer"
                          title="Duplicate"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(idx)}
                          className="p-1 rounded-lg hover:bg-[var(--qm-surface)] text-[var(--qm-secondary)] hover:text-[#F472B6] cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Active Question Editor */}
          <div className="lg:col-span-8 qm-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--qm-border-subtle)]">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#20BF78]">
                  Editing Question {selectedQuestionIdx + 1} of {questions.length}
                </p>
                <h3 className="font-display text-xl font-bold text-[var(--qm-heading)]">
                  Question Builder
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={selectedQuestionIdx === 0}
                  onClick={() => handleMoveQuestion(selectedQuestionIdx, -1)}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs font-bold text-[var(--qm-heading)] disabled:opacity-35 flex items-center gap-1 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" /> Up
                </button>
                <button
                  type="button"
                  disabled={selectedQuestionIdx === questions.length - 1}
                  onClick={() => handleMoveQuestion(selectedQuestionIdx, 1)}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs font-bold text-[var(--qm-heading)] disabled:opacity-35 flex items-center gap-1 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" /> Down
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicateQuestion(selectedQuestionIdx)}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs font-bold text-[#60A5FA] flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteQuestion(selectedQuestionIdx)}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs font-bold text-[#F472B6] flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>

            {/* Question Type Selector */}
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] mb-2">
                Question Type
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {QUESTION_TYPE_OPTIONS.map((opt) => {
                  const active = activeQuestion.type === opt.type;
                  return (
                    <button
                      key={opt.type}
                      type="button"
                      onClick={() => handleQuestionTypeChange(opt.type)}
                      className={`p-3 rounded-xl border-2 text-left transition cursor-pointer ${
                        active
                          ? 'border-[#20BF78] bg-[#20BF78]/15'
                          : 'border-[var(--qm-border-subtle)] bg-[var(--qm-surface-alt)] hover:border-[var(--qm-border)]'
                      }`}
                    >
                      <p className="font-extrabold text-xs text-[var(--qm-heading)]">{opt.label}</p>
                      <p className="text-[11px] text-[var(--qm-secondary)] mt-0.5 leading-tight">
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Question Text */}
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] mb-1.5">
                {activeQuestion.type === 'true_false' ? 'Statement *' : 'Question Text *'}
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={activeQuestion.text}
                onChange={(e) => updateActiveQuestion({ text: e.target.value })}
                placeholder={
                  activeQuestion.type === 'true_false'
                    ? 'Enter a clear statement that is either True or False...'
                    : activeQuestion.type === 'image_based'
                      ? 'Ask a question about the uploaded image...'
                      : 'Write your question here...'
                }
                className="w-full px-4 py-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-[var(--qm-heading)] placeholder:text-[var(--qm-muted)] font-semibold text-sm focus:border-[#20BF78] focus:outline-none resize-y"
              />
            </div>

            {/* Question Image Upload (Required for Image-Based, Optional for others) */}
            <div className="p-4 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-extrabold uppercase tracking-wider text-[var(--qm-heading)] flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-[#20BF78]" />
                  {activeQuestion.type === 'image_based' ? 'Question Image (Required) *' : 'Optional Question Image'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    ref={questionImgInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => void handleUploadQuestionImage(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    disabled={uploadingQImg}
                    onClick={() => questionImgInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-[#20BF78] text-white font-extrabold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingQImg ? 'Uploading...' : 'Upload Image'}
                  </button>
                  {activeQuestion.imageUrl && (
                    <button
                      type="button"
                      onClick={() => updateActiveQuestion({ imageUrl: '' })}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--qm-surface)] border border-[var(--qm-border-subtle)] text-[#F472B6] font-extrabold text-xs cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <input
                type="url"
                value={activeQuestion.imageUrl}
                onChange={(e) => updateActiveQuestion({ imageUrl: e.target.value })}
                placeholder="Or paste an HTTPS image URL..."
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--qm-surface)] border border-[var(--qm-border-subtle)] text-xs text-[var(--qm-heading)] placeholder:text-[var(--qm-muted)] focus:border-[#20BF78] focus:outline-none"
              />

              {safeActiveQImg && (
                <div className="rounded-xl overflow-hidden bg-[var(--qm-surface)] border border-[var(--qm-border-subtle)] p-2 flex justify-center">
                  <img
                    src={safeActiveQImg}
                    alt="Question attachment preview"
                    className="max-h-52 object-contain rounded-lg"
                  />
                </div>
              )}
            </div>

            {/* Answer Options */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)]">
                  Answer Options —{' '}
                  <span className="text-[#20BF78]">
                    {activeQuestion.type === 'multiple_select'
                      ? 'Select ALL correct answers'
                      : 'Select the ONE correct answer'}
                  </span>
                </label>
                {activeQuestion.type !== 'true_false' && activeQuestion.options.length < 8 && (
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="px-3 py-1.5 rounded-lg bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-xs font-extrabold text-[#20BF78] hover:bg-[#20BF78] hover:text-white transition flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Option
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {activeQuestion.options.map((optVal, optIdx) => {
                  const isCorrect = activeQuestion.correctIndices.includes(optIdx);
                  const letter = String.fromCharCode(65 + optIdx);
                  const isTrueFalse = activeQuestion.type === 'true_false';
                  const isMulti = activeQuestion.type === 'multiple_select';

                  return (
                    <div
                      key={optIdx}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border-2 transition ${
                        isCorrect
                          ? 'border-[#20BF78] bg-[#20BF78]/12'
                          : 'border-[var(--qm-border-subtle)] bg-[var(--qm-surface-alt)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleCorrectOption(optIdx)}
                        className={`shrink-0 px-3 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                          isCorrect
                            ? 'bg-[#20BF78] text-white'
                            : 'bg-[var(--qm-surface)] border border-[var(--qm-border-subtle)] text-[var(--qm-secondary)] hover:text-[var(--qm-heading)]'
                        }`}
                        title="Mark as correct answer"
                      >
                        {isMulti ? (
                          <CheckSquare className="w-3.5 h-3.5" />
                        ) : isCorrect ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <CircleDot className="w-3.5 h-3.5" />
                        )}
                        {letter}
                      </button>

                      {isTrueFalse ? (
                        <div className="flex-1 px-2 font-extrabold text-sm text-[var(--qm-heading)]">
                          {optVal}
                        </div>
                      ) : (
                        <input
                          type="text"
                          maxLength={250}
                          value={optVal}
                          onChange={(e) => handleOptionTextChange(optIdx, e.target.value)}
                          placeholder={`Option ${letter}`}
                          className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[var(--qm-surface)] border border-[var(--qm-border-subtle)] text-sm text-[var(--qm-heading)] placeholder:text-[var(--qm-muted)] focus:border-[#20BF78] focus:outline-none"
                        />
                      )}

                      {!isTrueFalse && activeQuestion.options.length > 4 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveOption(optIdx)}
                          className="shrink-0 p-2 rounded-lg text-[var(--qm-secondary)] hover:text-[#F472B6] hover:bg-[var(--qm-surface)] cursor-pointer"
                          title="Remove Option"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Marks, Difficulty & Explanation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] mb-1.5">
                  Marks / Points
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={activeQuestion.points}
                  onChange={(e) =>
                    updateActiveQuestion({
                      points: Math.min(1000, Math.max(1, Number(e.target.value) || 1)),
                    })
                  }
                  className="w-full px-4 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-[var(--qm-heading)] font-bold text-sm focus:border-[#20BF78] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] mb-1.5">
                  Question Difficulty
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['easy', 'medium', 'hard'] as DifficultyLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => updateActiveQuestion({ difficulty: lvl })}
                      className={`py-2.5 rounded-xl border text-xs font-extrabold capitalize transition cursor-pointer ${
                        activeQuestion.difficulty === lvl
                          ? 'bg-[#20BF78] text-white border-[#E8E4D5]'
                          : 'bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-[var(--qm-border-subtle)]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] mb-1.5">
                Answer Explanation (Shown after submission if enabled)
              </label>
              <textarea
                rows={2}
                maxLength={1000}
                value={activeQuestion.explanation}
                onChange={(e) => updateActiveQuestion({ explanation: e.target.value })}
                placeholder="Explain why the correct answer is right..."
                className="w-full px-4 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-sm text-[var(--qm-heading)] placeholder:text-[var(--qm-muted)] focus:border-[#20BF78] focus:outline-none resize-y"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--qm-border-subtle)]">
              <button
                type="button"
                onClick={() => handleAddQuestion(activeQuestion.type)}
                className="px-4 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm hover:brightness-110 transition flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Another Question
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="px-4 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-sm cursor-pointer"
              >
                Review Settings →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 3: QUIZ SETTINGS
      ==================================================================== */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="qm-card p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[var(--qm-heading)] flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-[#20BF78]" /> Gameplay & Randomization
            </h2>

            <ToggleRow
              label="Shuffle Questions"
              description="Randomize the order of questions for every participant."
              checked={settings.shuffleQuestions}
              onChange={(val) => setSettings((s) => ({ ...s, shuffleQuestions: val }))}
            />
            <ToggleRow
              label="Shuffle Answer Options"
              description="Randomize option order (A, B, C, D) for Multiple Choice, Multi-Select, and Image questions."
              checked={settings.shuffleOptions}
              onChange={(val) => setSettings((s) => ({ ...s, shuffleOptions: val }))}
            />
            <ToggleRow
              label="Allow Retakes"
              description="Let participants attempt the quiz more than once."
              checked={settings.allowRetakes}
              onChange={(val) => {
                setSettings((s) => ({ ...s, allowRetakes: val }));
                if (!val) setMaxAttempts(1);
              }}
            />

            {settings.allowRetakes && (
              <div className="p-4 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] flex items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-sm text-[var(--qm-heading)]">Maximum Attempts</p>
                  <p className="text-xs text-[var(--qm-secondary)]">Set to 0 for unlimited attempts.</p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={maxAttempts}
                  onChange={(e) => setMaxAttempts(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                  className="w-24 px-3 py-2 rounded-xl bg-[var(--qm-surface)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-center text-sm"
                />
              </div>
            )}

            <ToggleRow
              label="Enable Quiz Leaderboard"
              description="Display top participant scores on this quiz's landing page."
              checked={settings.enableLeaderboard}
              onChange={(val) => setSettings((s) => ({ ...s, enableLeaderboard: val }))}
            />
          </div>

          <div className="space-y-6">
            <div className="qm-card p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-[var(--qm-heading)] flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#FFE681]" /> Timer Configuration
              </h2>

              <ToggleRow
                label="Enable Countdown Timer"
                description="Automatically advance or submit when time expires."
                checked={settings.timerEnabled}
                onChange={(val) => setSettings((s) => ({ ...s, timerEnabled: val }))}
              />

              {settings.timerEnabled && (
                <div className="space-y-3 p-4 rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)]">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          timerMode: 'total_quiz',
                          timeLimitSeconds: s.timerMode === 'per_question' ? 600 : s.timeLimitSeconds,
                        }))
                      }
                      className={`py-2.5 px-3 rounded-xl border-2 text-xs font-extrabold transition cursor-pointer ${
                        settings.timerMode === 'total_quiz'
                          ? 'border-[#20BF78] bg-[#20BF78]/20 text-[var(--qm-heading)]'
                          : 'border-[var(--qm-border-subtle)] bg-[var(--qm-surface)] text-[var(--qm-secondary)]'
                      }`}
                    >
                      Total Quiz Time
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          timerMode: 'per_question',
                          timeLimitSeconds: s.timerMode === 'total_quiz' ? 30 : s.timeLimitSeconds,
                        }))
                      }
                      className={`py-2.5 px-3 rounded-xl border-2 text-xs font-extrabold transition cursor-pointer ${
                        settings.timerMode === 'per_question'
                          ? 'border-[#20BF78] bg-[#20BF78]/20 text-[var(--qm-heading)]'
                          : 'border-[var(--qm-border-subtle)] bg-[var(--qm-surface)] text-[var(--qm-secondary)]'
                      }`}
                    >
                      Time Per Question
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <label className="text-sm font-bold text-[var(--qm-heading)]">
                      {settings.timerMode === 'per_question' ? 'Seconds per question' : 'Total minutes for quiz'}
                    </label>
                    <input
                      type="number"
                      min={settings.timerMode === 'per_question' ? 5 : 1}
                      max={settings.timerMode === 'per_question' ? 300 : 240}
                      value={
                        settings.timerMode === 'per_question'
                          ? settings.timeLimitSeconds
                          : Math.max(1, Math.round(settings.timeLimitSeconds / 60))
                      }
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value) || 1);
                        setSettings((s) => ({
                          ...s,
                          timeLimitSeconds:
                            s.timerMode === 'per_question'
                              ? Math.min(300, Math.max(5, val))
                              : Math.min(14400, val * 60),
                        }));
                      }}
                      className="w-28 px-3 py-2 rounded-xl bg-[var(--qm-surface)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-center text-sm"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="qm-card p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-[var(--qm-heading)] flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#C084FC]" /> Results & Review Privacy
              </h2>
              <ToggleRow
                label="Show Correct Answers After Submission"
                description="Highlight the right options during the participant's post-quiz review."
                checked={settings.showCorrectAnswers}
                onChange={(val) => setSettings((s) => ({ ...s, showCorrectAnswers: val }))}
              />
              <ToggleRow
                label="Show Explanations After Submission"
                description="Reveal your written answer explanations once the quiz is graded."
                checked={settings.showExplanations}
                onChange={(val) => setSettings((s) => ({ ...s, showExplanations: val }))}
              />
            </div>
          </div>
        </div>
      )}

      <ShareQuizModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        title={title}
        shareCode={shareCode}
        visibility={visibility}
        status={status}
        onOpenQuiz={() => navigate(`/quiz/${shareCode}`)}
      />
    </div>
  );
}
