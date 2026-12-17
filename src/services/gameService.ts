import { auth } from '../lib/firebase';
import { DEFAULT_GAME_CONFIG } from '../lib/constants';
import type {
  AdminQuestionWithKey,
  AnswerCheckResponse,
  CategoryDoc,
  DailyAttemptRecord,
  GameFinishResponse,
  GameMode,
  GlobalGameConfig,
  TriviaQuestion,
  UserCategoryStats,
  UserProfile,
} from '../types/game';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google or your account to continue.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// IMAGE UPLOAD (LOCAL SERVER ENDPOINT — NO FIREBASE STORAGE)
// ============================================================================
export async function uploadImageAsset(file: File, folder: 'avatars' | 'questions'): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, or WebP).');
  }
  if (file.size > 4 * 1024 * 1024) {
    throw new Error('Image must be 4 MB or smaller.');
  }
  const headers = await getAuthHeaders();
  const dataBase64 = await readFileAsBase64(file);
  const res = await fetch('/api/upload', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      folder,
      fileName: file.name,
      contentType: file.type,
      dataBase64,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.url) {
    throw new Error(body.error || 'Could not upload image.');
  }
  return body.url as string;
}

// ============================================================================
// CATEGORIES & GLOBAL CONFIG
// ============================================================================
export async function fetchActiveCategories(): Promise<CategoryDoc[]> {
  try {
    const res = await fetch('/api/categories');
    if (!res.ok) return [];
    const data = await res.json();
    return (data.categories || []) as CategoryDoc[];
  } catch {
    return [];
  }
}

export async function fetchAllCategoriesAdmin(): Promise<CategoryDoc[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/categories', { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not load categories.');
  return (data.categories || []) as CategoryDoc[];
}

export async function saveCategoryAdmin(cat: {
  id?: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  active: boolean;
  order: number;
}): Promise<string> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/categories', {
    method: 'POST',
    headers,
    body: JSON.stringify(cat),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not save category.');
  return data.id as string;
}

export async function deleteCategoryAdmin(categoryId: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/admin/categories/${encodeURIComponent(categoryId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not delete category.');
}

export async function fetchGlobalGameConfig(): Promise<GlobalGameConfig> {
  try {
    const res = await fetch('/api/game-config');
    if (!res.ok) return DEFAULT_GAME_CONFIG;
    const data = await res.json();
    return { ...DEFAULT_GAME_CONFIG, ...(data.config || {}) };
  } catch {
    return DEFAULT_GAME_CONFIG;
  }
}

export async function saveGlobalGameConfigAdmin(cfg: GlobalGameConfig): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/game-config', {
    method: 'PUT',
    headers,
    body: JSON.stringify(cfg),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not save game configuration.');
}

// ============================================================================
// QUESTIONS (Player-safe reads & Admin CRUD + Seeding)
// ============================================================================
export async function fetchPlayableQuestions(categoryId: string, desiredCount: number): Promise<TriviaQuestion[]> {
  const qs = new URLSearchParams({
    categoryId: categoryId || 'overall',
    count: String(desiredCount),
  });
  const res = await fetch(`/api/questions/playable?${qs.toString()}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not load questions.');
  return (data.questions || []) as TriviaQuestion[];
}

export async function checkTodayDailyAttempt(_uid: string): Promise<DailyAttemptRecord | null> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/daily/today', { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return null;
  return (data.attempt || null) as DailyAttemptRecord | null;
}

export async function fetchDailyChallengeQuestions(desiredCount = 10): Promise<TriviaQuestion[]> {
  const res = await fetch(`/api/questions/daily?count=${encodeURIComponent(String(desiredCount))}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not load daily questions.');
  return (data.questions || []) as TriviaQuestion[];
}

export async function fetchAdminQuestionsWithKeys(): Promise<AdminQuestionWithKey[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/questions', { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not load questions.');
  return (data.questions || []) as AdminQuestionWithKey[];
}

export async function saveQuestionAdmin(payload: {
  id?: string;
  text: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  categoryId: string;
  difficulty: 'easy' | 'medium' | 'hard';
  points: number;
  imageUrl: string;
  active: boolean;
}): Promise<string> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/questions', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not save question.');
  return data.id as string;
}

export async function deleteQuestionAdmin(questionId: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/admin/questions/${encodeURIComponent(questionId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not delete question.');
}

export async function seedStarterBankAdmin(): Promise<{ categoriesAdded: number; questionsAdded: number }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/seed-vault', {
    method: 'POST',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not seed starter vault.');
  return data as { categoriesAdded: number; questionsAdded: number };
}

// ============================================================================
// SERVER-VERIFIED GAMEPLAY API (Signed-In & Guest)
// ============================================================================
export async function submitSignedInAnswer(params: {
  sessionId: string;
  questionId: string;
  selectedIndex: number;
  elapsedMs: number;
  mode: GameMode;
}): Promise<AnswerCheckResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/game/answer', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not verify answer.');
  return data;
}

export async function finishSignedInGame(params: {
  sessionId: string;
  mode: Exclude<GameMode, 'friends'>;
  categoryId: string;
  categoryName: string;
  durationSec: number;
  questionIds: string[];
  speedBonusTotal: number;
}): Promise<GameFinishResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/game/finish', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not save game results.');
  return data;
}

export async function startGuestGame(params: {
  mode: GameMode;
  categoryId: string;
  count?: number;
}): Promise<{ sessionId: string; questions: TriviaQuestion[] }> {
  const res = await fetch('/api/guest/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not start guest round.');
  return data;
}

export async function submitGuestAnswer(params: {
  sessionId: string;
  questionId: string;
  selectedIndex: number;
  elapsedMs: number;
}): Promise<AnswerCheckResponse> {
  const res = await fetch('/api/guest/answer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not check answer.');
  return data;
}

export async function finishGuestGame(params: {
  sessionId: string;
  durationSec: number;
}): Promise<GameFinishResponse> {
  const res = await fetch('/api/guest/finish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not summarize guest round.');
  return data;
}

export async function saveFriendsMatchResult(params: {
  roomCode: string;
  categoryId: string;
  categoryName: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  durationSec: number;
  saveToken: string;
}): Promise<{ saved: boolean; xpEarned: number; newLevel: number }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/game/friends-save', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not save match score.');
  return data;
}

// ============================================================================
// STATS, DAILY ATTEMPTS & LEADERBOARD QUERIES
// ============================================================================
export async function fetchUserDailyAttempts(_uid: string): Promise<DailyAttemptRecord[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/stats/daily-attempts', { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return [];
  return (data.attempts || []) as DailyAttemptRecord[];
}

export async function fetchUserGameSessions(_uid: string) {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/stats/sessions', { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return [];
  return data.sessions || [];
}

export async function fetchUserCategoryStats(uid: string): Promise<UserCategoryStats> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/stats/categories', { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.stats) {
    return { uid, categoryPlayed: {}, categoryCorrect: {}, masteryBest: {} };
  }
  return data.stats as UserCategoryStats;
}

export interface AggregatedRankRow {
  uid: string;
  username: string;
  avatarUrl: string;
  points: number;
  games: number;
  avgAccuracy: number;
}

export async function fetchLeaderboard(params: {
  timeframe: 'all' | 'week' | 'today' | 'friends';
  categoryId: string;
  friendUids: string[];
  currentUid?: string;
}): Promise<AggregatedRankRow[]> {
  const qs = new URLSearchParams({
    timeframe: params.timeframe,
    categoryId: params.categoryId,
    friendUids: params.friendUids.join(','),
    currentUid: params.currentUid || '',
  });
  const res = await fetch(`/api/leaderboard?${qs.toString()}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return [];
  return (data.rows || []) as AggregatedRankRow[];
}

export async function fetchFriendProfiles(_friendUids: string[]): Promise<UserProfile[]> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/profile/friends', { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return [];
    return (data.friends || []) as UserProfile[];
  } catch {
    return [];
  }
}

export async function fetchAdminUsers(): Promise<UserProfile[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/users', { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not load users.');
  return (data.users || []) as UserProfile[];
}

export async function fetchAdminRecentSessions() {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/sessions', { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not load sessions.');
  return data.sessions || [];
}

export async function toggleUserAdminRole(targetUser: UserProfile, makeAdmin: boolean): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/admin/users/${encodeURIComponent(targetUser.uid)}/role`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ makeAdmin }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not update role.');
}
