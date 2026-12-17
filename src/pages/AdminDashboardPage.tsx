import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Database,
  Plus,
  Pencil,
  Trash2,
  Search,
  Upload,
  Users,
  Sliders,
  FolderKanban,
  HelpCircle,
  BarChart3,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  deleteCategoryAdmin,
  deleteQuestionAdmin,
  fetchAdminQuestionsWithKeys,
  fetchAdminRecentSessions,
  fetchAdminUsers,
  fetchAllCategoriesAdmin,
  fetchGlobalGameConfig,
  saveCategoryAdmin,
  saveGlobalGameConfigAdmin,
  saveQuestionAdmin,
  seedStarterBankAdmin,
  toggleUserAdminRole,
  uploadImageAsset,
} from '../services/gameService';
import { DEFAULT_GAME_CONFIG } from '../lib/constants';
import { Avatar } from '../components/ui/Avatar';
import { Modal } from '../components/ui/Modal';
import type {
  AdminQuestionWithKey,
  CategoryDoc,
  DifficultyLevel,
  GameSessionRecord,
  GlobalGameConfig,
  UserProfile,
} from '../types/game';

type AdminTab = 'overview' | 'questions' | 'categories' | 'timers' | 'users';

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const { authReady, firebaseUser, isAdmin, loginWithGoogle } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const [categories, setCategories] = useState<CategoryDoc[]>([]);
  const [questions, setQuestions] = useState<AdminQuestionWithKey[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [sessions, setSessions] = useState<GameSessionRecord[]>([]);
  const [config, setConfig] = useState<GlobalGameConfig>(DEFAULT_GAME_CONFIG);
  const [savingConfig, setSavingConfig] = useState(false);

  // Filters
  const [qSearch, setQSearch] = useState('');
  const [qCatFilter, setQCatFilter] = useState('all');
  const [qDiffFilter, setQDiffFilter] = useState('all');

  // Question Modal
  const [qModalOpen, setQModalOpen] = useState(false);
  const [editingQId, setEditingQId] = useState<string | undefined>(undefined);
  const [qText, setQText] = useState('');
  const [qOptions, setQOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [qCorrect, setQCorrect] = useState(0);
  const [qExplanation, setQExplanation] = useState('');
  const [qCategory, setQCategory] = useState('');
  const [qDifficulty, setQDifficulty] = useState<DifficultyLevel>('medium');
  const [qPoints, setQPoints] = useState(150);
  const [qImageUrl, setQImageUrl] = useState('');
  const [qActive, setQActive] = useState(true);
  const [savingQ, setSavingQ] = useState(false);
  const [uploadingQImg, setUploadingQImg] = useState(false);

  // Category Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | undefined>(undefined);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catColor, setCatColor] = useState('#34D399');
  const [catOrder, setCatOrder] = useState(1);
  const [catActive, setCatActive] = useState(true);
  const [savingCat, setSavingCat] = useState(false);

  const loadAll = useCallback(async () => {
    if (!authReady || !isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [cats, qs, us, sess, cfg] = await Promise.all([
        fetchAllCategoriesAdmin(),
        fetchAdminQuestionsWithKeys(),
        fetchAdminUsers(),
        fetchAdminRecentSessions(),
        fetchGlobalGameConfig(),
      ]);
      setCategories(cats);
      setQuestions(qs);
      setUsers(us);
      setSessions(sess);
      setConfig(cfg);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed loading admin data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [authReady, isAdmin, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredQuestions = useMemo(() => {
    const term = qSearch.trim().toLowerCase();
    return questions.filter((q) => {
      if (qCatFilter !== 'all' && q.categoryId !== qCatFilter) return false;
      if (qDiffFilter !== 'all' && q.difficulty !== qDiffFilter) return false;
      if (term && !q.text.toLowerCase().includes(term) && !q.options.some((o) => o.toLowerCase().includes(term))) {
        return false;
      }
      return true;
    });
  }, [questions, qSearch, qCatFilter, qDiffFilter]);

  const avgAccuracy = useMemo(() => {
    if (!sessions.length) return 0;
    return Math.round(sessions.reduce((sum, s) => sum + (s.accuracy || 0), 0) / sessions.length);
  }, [sessions]);


  const handleSeedBank = async () => {
    setSeeding(true);
    try {
      const res = await seedStarterBankAdmin();
      showToast(
        res.categoriesAdded === 0 && res.questionsAdded === 0
          ? 'Starter categories and questions are already loaded!'
          : `Added ${res.categoriesAdded} categories and ${res.questionsAdded} questions to Firestore!`,
        'success',
      );
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not seed starter bank.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const openNewQuestion = () => {
    setEditingQId(undefined);
    setQText('');
    setQOptions(['', '', '', '']);
    setQCorrect(0);
    setQExplanation('');
    setQCategory(categories[0]?.id || 'science');
    setQDifficulty('medium');
    setQPoints(150);
    setQImageUrl('');
    setQActive(true);
    setQModalOpen(true);
  };

  const openEditQuestion = (q: AdminQuestionWithKey) => {
    setEditingQId(q.id);
    setQText(q.text);
    setQOptions([q.options[0] || '', q.options[1] || '', q.options[2] || '', q.options[3] || '']);
    setQCorrect(q.correctIndex ?? 0);
    setQExplanation(q.explanation || '');
    setQCategory(q.categoryId);
    setQDifficulty(q.difficulty);
    setQPoints(q.points);
    setQImageUrl(q.imageUrl || '');
    setQActive(q.active !== false);
    setQModalOpen(true);
  };

  const handleUploadQuestionImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQImg(true);
    try {
      const url = await uploadImageAsset(file, 'questions');
      setQImageUrl(url);
      showToast('Question image uploaded!', 'success');
    } catch (err) {
      showToast(
        err instanceof Error
          ? `${err.message} (Enable Firebase Storage in Firebase Console or paste an HTTPS image URL.)`
          : 'Image upload failed.',
        'error',
      );
    } finally {
      setUploadingQImg(false);
    }
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (qOptions.some((o) => !o.trim())) {
      showToast('All 4 answer options are required.', 'error');
      return;
    }
    setSavingQ(true);
    try {
      await saveQuestionAdmin({
        id: editingQId,
        text: qText,
        options: qOptions,
        correctIndex: qCorrect,
        explanation: qExplanation,
        categoryId: qCategory || categories[0]?.id || 'science',
        difficulty: qDifficulty,
        points: qPoints,
        imageUrl: qImageUrl,
        active: qActive,
      });
      showToast(editingQId ? 'Question updated!' : 'Question added to Firestore!', 'success');
      setQModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save question.', 'error');
    } finally {
      setSavingQ(false);
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    try {
      await deleteQuestionAdmin(id);
      setQuestions((prev) => prev.filter((q) => q.id !== id));
      showToast('Question deleted.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const openNewCategory = () => {
    setEditingCatId(undefined);
    setCatName('');
    setCatSlug('');
    setCatDesc('');
    setCatColor('#34D399');
    setCatOrder(categories.length + 1);
    setCatActive(true);
    setCatModalOpen(true);
  };

  const openEditCategory = (c: CategoryDoc) => {
    setEditingCatId(c.id);
    setCatName(c.name);
    setCatSlug(c.slug);
    setCatDesc(c.description);
    setCatColor(c.color);
    setCatOrder(c.order);
    setCatActive(c.active);
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCat(true);
    try {
      const slug = catSlug.trim() || catName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      await saveCategoryAdmin({
        id: editingCatId,
        name: catName,
        slug,
        description: catDesc,
        icon: 'BookOpen',
        color: catColor,
        active: catActive,
        order: catOrder,
      });
      showToast(editingCatId ? 'Category updated!' : 'Category created!', 'success');
      setCatModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save category.', 'error');
    } finally {
      setSavingCat(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await saveGlobalGameConfigAdmin(config);
      showToast('Game mode timers & counts saved!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save config.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  if (!authReady) {
    return (
      <div className="qm-card p-10 text-center space-y-3">
        <div className="w-9 h-9 mx-auto rounded-xl border-4 border-[#20BF78] border-t-transparent animate-spin" />
        <p className="font-display text-lg font-bold text-[var(--qm-heading)]">Checking admin permissions...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto qm-card p-8 text-center space-y-4 my-8">
        <ShieldCheck className="w-11 h-11 mx-auto text-[#FFE681]" />
        <h1 className="font-display text-2xl font-extrabold text-[var(--qm-heading)]">Admin Access Required</h1>
        <p className="text-sm text-[var(--qm-secondary)]">
          {firebaseUser
            ? 'Your current account does not have administrator privileges.'
            : 'Please sign in with an authorized administrator account to manage questions and categories.'}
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
              {googleBusy ? 'Connecting...' : 'Sign In with Google'}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate(firebaseUser ? '/' : '/login')}
            className="qm-btn-tactile px-5 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm cursor-pointer"
          >
            {firebaseUser ? 'Back to Play Hub' : 'Go to Sign In'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--qm-heading)] flex items-center gap-2.5">
            <ShieldCheck className="w-8 h-8 text-[#20BF78]" />
            Admin Dashboard
          </h1>
          <p className="text-sm text-[var(--qm-secondary)] mt-0.5">
            Manage QuizMaster questions, isolated answer keys, categories, mode timers, and players.
          </p>
        </div>

        <button
          type="button"
          disabled={seeding}
          onClick={handleSeedBank}
          className="qm-btn-tactile min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#FFE681] text-[#17150A] font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-55"
        >
          <Database className="w-4 h-4" />
          {seeding ? 'Seeding 80 Questions...' : 'One-Click Seed Starter Bank'}
        </button>
      </div>

      {/* ADMIN NAV TABS */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'overview', label: 'Overview', icon: BarChart3 },
            { id: 'questions', label: `Questions (${questions.length})`, icon: HelpCircle },
            { id: 'categories', label: `Categories (${categories.length})`, icon: FolderKanban },
            { id: 'timers', label: 'Timers & Modes', icon: Sliders },
            { id: 'users', label: `Players (${users.length})`, icon: Users },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 border-2 transition-all ${
                tab === t.id
                  ? 'bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] border-[var(--qm-border)]'
                  : 'bg-[var(--qm-surface)] text-[var(--qm-text)] border-[var(--qm-border-subtle)] hover:text-[var(--qm-heading)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-3xl bg-[var(--qm-surface)] animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* TAB 1: OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                  { label: 'Questions', value: questions.length, color: 'text-[#20BF78]' },
                  { label: 'Categories', value: categories.length, color: 'text-[#60A5FA]' },
                  { label: 'Players', value: users.length, color: 'text-[#FFE681]' },
                  { label: 'Matches Logged', value: sessions.length, color: 'text-[#C084FC]' },
                  { label: 'Avg Accuracy', value: `${avgAccuracy}%`, color: 'text-[#FB923C]' },
                ].map((k) => (
                  <div key={k.label} className="qm-card p-5 space-y-1">
                    <p className="text-xs font-bold text-[var(--qm-muted)]">{k.label}</p>
                    <p className={`font-display text-3xl font-bold tabular-nums ${k.color}`}>{k.value}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Top Players Leaderboard Snapshot */}
                <div className="qm-card p-5 space-y-4">
                  <h2 className="font-display text-xl font-bold text-[var(--qm-heading)]">Top Leaderboard Players</h2>
                  {users.length === 0 ? (
                    <p className="text-sm text-[var(--qm-secondary)]">No registered players yet.</p>
                  ) : (
                    <div className="divide-y divide-[var(--qm-border-subtle)]">
                      {users.slice(0, 8).map((u, idx) => (
                        <div key={u.uid} className="py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono text-xs font-bold text-[var(--qm-muted)] w-6">#{idx + 1}</span>
                            <Avatar src={u.avatarUrl} name={u.username} size="xs" />
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[var(--qm-heading)] truncate">{u.username}</p>
                              <p className="text-xs text-[var(--qm-muted)] font-mono">
                                Lv.{u.level} · {u.gamesPlayed} games
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-sm font-bold text-[#20BF78] tabular-nums">
                            {u.totalPoints.toLocaleString()} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recent Matches */}
                <div className="qm-card p-5 space-y-4">
                  <h2 className="font-display text-xl font-bold text-[var(--qm-heading)]">Recent Gameplay Activity</h2>
                  {sessions.length === 0 ? (
                    <p className="text-sm text-[var(--qm-secondary)]">No matches logged yet.</p>
                  ) : (
                    <div className="divide-y divide-[var(--qm-border-subtle)]">
                      {sessions.slice(0, 8).map((s) => (
                        <div key={s.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <p className="font-bold text-[var(--qm-heading)] capitalize">
                              {s.mode} · {s.categoryName}
                            </p>
                            <p className="text-xs font-mono text-[var(--qm-muted)]">
                              {s.correctCount}/{s.totalQuestions} right · {s.accuracy}%
                            </p>
                          </div>
                          <span className="font-mono font-bold text-[#20BF78] tabular-nums">
                            {s.score.toLocaleString()} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: QUESTIONS MANAGER */}
          {tab === 'questions' && (
            <div className="space-y-4">
              <div className="qm-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-1 flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-[var(--qm-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={qSearch}
                      onChange={(e) => setQSearch(e.target.value)}
                      placeholder="Search trivia questions..."
                      className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-sm"
                    />
                  </div>
                  <select
                    value={qCatFilter}
                    onChange={(e) => setQCatFilter(e.target.value)}
                    className="min-h-[42px] px-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs font-bold"
                  >
                    <option value="all">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={qDiffFilter}
                    onChange={(e) => setQDiffFilter(e.target.value)}
                    className="min-h-[42px] px-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-xs font-bold"
                  >
                    <option value="all">All Difficulties</option>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={openNewQuestion}
                  className="qm-btn-tactile min-h-[42px] px-4 py-2 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add Question
                </button>
              </div>

              {filteredQuestions.length === 0 ? (
                <div className="qm-card p-8 text-center space-y-3">
                  <p className="font-display text-xl font-bold text-[var(--qm-heading)]">No matching questions</p>
                  <p className="text-sm text-[var(--qm-secondary)]">
                    Click “One-Click Seed Starter Bank” above to load 80 trivia questions, or add a new question manually.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredQuestions.map((q) => {
                    const catNameLabel = categories.find((c) => c.id === q.categoryId)?.name || q.categoryId;
                    return (
                      <div key={q.id} className="qm-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="flex items-center flex-wrap gap-x-2 text-xs text-[var(--qm-muted)] font-semibold">
                            <span className="text-[#20BF78] font-bold">{catNameLabel}</span>
                            <span>·</span>
                            <span className="capitalize">{q.difficulty}</span>
                            <span>·</span>
                            <span className="font-mono">{q.points} pts</span>
                            {q.active === false && <span className="text-[#FB7185]">· Hidden</span>}
                          </div>
                          <p className="font-bold text-sm sm:text-base text-[var(--qm-heading)] leading-snug">{q.text}</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                            {q.options.map((o, idx) => (
                              <div
                                key={idx}
                                className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 ${
                                  idx === q.correctIndex
                                    ? 'bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] font-bold border border-[#20BF78]'
                                    : 'bg-[var(--qm-surface-alt)] text-[var(--qm-muted)]'
                                }`}
                              >
                                {idx === q.correctIndex && <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0" />}
                                <span className="truncate">{o}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="flex sm:flex-col gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditQuestion(q)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border border-[var(--qm-border-subtle)] text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteQuestion(q.id)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#2B1219] text-[#FDA4AF] border border-[#FB7185] text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CATEGORIES MANAGER */}
          {tab === 'categories' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={openNewCategory}
                  className="qm-btn-tactile min-h-[44px] px-4 py-2 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  New Category
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {categories.map((c) => (
                  <div key={c.id} className="qm-card p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 font-display text-lg font-bold text-[var(--qm-heading)]">
                          <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: c.color }} />
                          {c.name}
                        </span>
                        <span className="text-xs font-mono text-[var(--qm-muted)]">{c.active ? 'Active' : 'Hidden'}</span>
                      </div>
                      <p className="text-xs text-[var(--qm-secondary)] leading-relaxed">{c.description || 'No description'}</p>
                      <p className="text-xs font-mono text-[var(--qm-muted)]">
                        {questions.filter((q) => q.categoryId === c.id).length} questions
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditCategory(c)}
                        className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border border-[var(--qm-border-subtle)] text-xs font-bold"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteCategoryAdmin(c.id);
                            showToast('Category deleted.', 'info');
                            await loadAll();
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : 'Could not delete category.', 'error');
                          }
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#2B1219] text-[#FDA4AF] border border-[#FB7185] text-xs font-bold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: TIMERS & MODE CONFIG */}
          {tab === 'timers' && (
            <form onSubmit={handleSaveConfig} className="qm-card p-6 max-w-2xl space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-[var(--qm-heading)]">Game Mode Timers & Question Counts</h2>
                <p className="text-xs text-[var(--qm-secondary)]">Adjust live gameplay defaults across all solo modes and Today’s Challenge.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { key: 'classicQuestionCount', label: 'Classic Questions (5–50)', min: 5, max: 50 },
                  { key: 'classicSecondsPerQuestion', label: 'Classic Timer / Q (sec)', min: 5, max: 120 },
                  { key: 'blitzDurationSeconds', label: 'Blitz Total Duration (sec)', min: 15, max: 300 },
                  { key: 'masteryQuestionCount', label: 'Mastery Questions (5–50)', min: 5, max: 50 },
                  { key: 'survivalLives', label: 'Survival Starting Lives', min: 1, max: 10 },
                  { key: 'dailyQuestionCount', label: 'Daily Challenge Questions', min: 5, max: 20 },
                ].map((f) => (
                  <div key={f.key}>
                    <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1.5">{f.label}</label>
                    <input
                      type="number"
                      min={f.min}
                      max={f.max}
                      value={config[f.key as keyof GlobalGameConfig]}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, [f.key]: Number(e.target.value) }))
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border-2 border-[var(--qm-border-subtle)] font-mono font-bold text-sm"
                    />
                  </div>
                ))}
              </div>
              <button
                type="submit"
                disabled={savingConfig}
                className="qm-btn-tactile min-h-[46px] px-6 py-2.5 rounded-2xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm disabled:opacity-50"
              >
                {savingConfig ? 'Saving...' : 'Save Game Settings'}
              </button>
            </form>
          )}

          {/* TAB 5: USERS & ROLES */}
          {tab === 'users' && (
            <div className="qm-card overflow-hidden">
              <div className="px-5 py-4 border-b border-[var(--qm-border-subtle)] flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-[var(--qm-heading)]">Registered Players ({users.length})</h2>
                <span className="text-xs text-[var(--qm-muted)]">Manage roles & review points</span>
              </div>
              <div className="divide-y divide-[var(--qm-border-subtle)]">
                {users.map((u) => (
                  <div key={u.uid} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={u.avatarUrl} name={u.username} size="sm" />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[var(--qm-heading)] truncate">
                          {u.username}{' '}
                          <span className="text-xs font-mono text-[#20BF78]">({u.role})</span>
                        </p>
                        <p className="text-xs font-mono text-[var(--qm-muted)] tabular-nums">
                          Lv.{u.level} · {u.totalPoints.toLocaleString()} pts · {u.gamesPlayed} games · Streak {u.currentStreak}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await toggleUserAdminRole(u, u.role !== 'admin');
                          showToast(`Updated ${u.username}'s role.`, 'success');
                          await loadAll();
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : 'Could not update role.', 'error');
                        }
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border border-[var(--qm-border-subtle)] text-xs font-bold"
                    >
                      {u.role === 'admin' ? 'Revoke Admin' : 'Grant Admin'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* QUESTION EDITOR MODAL */}
      <Modal
        open={qModalOpen}
        onClose={() => setQModalOpen(false)}
        title={editingQId ? 'Edit Trivia Question' : 'Add Trivia Question'}
        subtitle="Correct answer and explanation are saved to the isolated questionKeys collection."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveQuestion} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1">Question Text</label>
            <textarea
              required
              minLength={5}
              maxLength={500}
              rows={3}
              value={qText}
              onChange={(e) => setQText(e.target.value)}
              placeholder="Write a clear, fun trivia question..."
              className="w-full p-3 rounded-xl bg-[var(--qm-surface-alt)] border-2 border-[var(--qm-border-subtle)] text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-[var(--qm-muted)]">
              Four Answer Options (select the radio button for the correct answer)
            </label>
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="flex items-center gap-2.5">
                <input
                  type="radio"
                  name="correctOption"
                  checked={qCorrect === idx}
                  onChange={() => setQCorrect(idx)}
                  aria-label={`Mark option ${idx + 1} as correct`}
                  className="w-4 h-4 accent-[#20BF78]"
                />
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={qOptions[idx]}
                  onChange={(e) => {
                    const next = [...qOptions] as [string, string, string, string];
                    next[idx] = e.target.value;
                    setQOptions(next);
                  }}
                  placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border border-[var(--qm-border-subtle)] text-sm"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1">Answer Explanation</label>
            <textarea
              rows={2}
              maxLength={500}
              value={qExplanation}
              onChange={(e) => setQExplanation(e.target.value)}
              placeholder="Short fun fact shown after the player locks their answer..."
              className="w-full p-3 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border border-[var(--qm-border-subtle)] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1">Category</label>
              <select
                value={qCategory}
                onChange={(e) => setQCategory(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border border-[var(--qm-border-subtle)] text-sm font-semibold"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1">Difficulty</label>
              <select
                value={qDifficulty}
                onChange={(e) => {
                  const d = e.target.value as DifficultyLevel;
                  setQDifficulty(d);
                  setQPoints(d === 'easy' ? 100 : d === 'medium' ? 150 : 200);
                }}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border border-[var(--qm-border-subtle)] text-sm font-semibold"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1">Points</label>
              <input
                type="number"
                min={10}
                max={500}
                value={qPoints}
                onChange={(e) => setQPoints(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border border-[var(--qm-border-subtle)] font-mono text-sm font-bold"
              />
            </div>
          </div>

          {/* Optional Question Image */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[var(--qm-muted)]">Question Image (optional URL or Storage upload)</label>
            <div className="flex gap-2">
              <input
                type="url"
                value={qImageUrl}
                onChange={(e) => setQImageUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border border-[var(--qm-border-subtle)] text-sm"
              />
              <label className="min-h-[42px] px-3.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border border-[var(--qm-border-subtle)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                <Upload className="w-4 h-4" />
                {uploadingQImg ? 'Uploading...' : 'Upload'}
                <input type="file" accept="image/*" onChange={handleUploadQuestionImage} className="hidden" />
              </label>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--qm-text)] cursor-pointer">
            <input type="checkbox" checked={qActive} onChange={(e) => setQActive(e.target.checked)} className="w-4 h-4 accent-[#20BF78]" />
            Active & playable in trivia modes
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setQModalOpen(false)} className="px-4 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border border-[var(--qm-border-subtle)] text-sm font-bold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingQ}
              className="qm-btn-tactile px-5 py-2.5 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] text-sm font-bold disabled:opacity-50"
            >
              {savingQ ? 'Saving...' : 'Save Question'}
            </button>
          </div>
        </form>
      </Modal>

      {/* CATEGORY MODAL */}
      <Modal open={catModalOpen} onClose={() => setCatModalOpen(false)} title={editingCatId ? 'Edit Category' : 'Create Category'}>
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1">Category Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={catName}
              onChange={(e) => {
                setCatName(e.target.value);
                if (!editingCatId) {
                  setCatSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
                }
              }}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1">URL Slug</label>
            <input
              type="text"
              required
              pattern="[a-z0-9-]+"
              value={catSlug}
              onChange={(e) => setCatSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1">Short Description</label>
            <input
              type="text"
              maxLength={220}
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1">Accent Color</label>
              <input
                type="color"
                value={catColor}
                onChange={(e) => setCatColor(e.target.value)}
                className="w-full h-11 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] p-1"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1">Display Order</label>
              <input
                type="number"
                min={0}
                max={1000}
                value={catOrder}
                onChange={(e) => setCatOrder(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] font-mono text-sm"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--qm-text)] cursor-pointer">
            <input type="checkbox" checked={catActive} onChange={(e) => setCatActive(e.target.checked)} className="w-4 h-4 accent-[#20BF78]" />
            Active category
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCatModalOpen(false)} className="px-4 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border border-[var(--qm-border-subtle)] text-sm font-bold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingCat}
              className="qm-btn-tactile px-5 py-2.5 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] text-sm font-bold disabled:opacity-50"
            >
              {savingCat ? 'Saving...' : 'Save Category'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
