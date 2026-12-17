import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from '../lib/firebase';
import { getOrCreatePlayerId } from '../lib/playerIdentity';
import {
  DEFAULT_GAME_CONFIG,
  getISOWeekKey,
  getTodayDateKey,
  hashPrompt,
  sanitizeImageUrl,
} from '../lib/constants';
import type {
  AdminQuestionWithKey,
  AnswerCheckResponse,
  CategoryDoc,
  DailyAttemptRecord,
  GameFinishResponse,
  GameMode,
  GameSessionRecord,
  GlobalGameConfig,
  LeaderboardEntryRecord,
  TriviaQuestion,
  UserCategoryStats,
  UserProfile,
} from '../types/game';


// ============================================================================
// STORAGE UPLOAD
// ============================================================================
export async function uploadImageAsset(file: File, folder: 'avatars' | 'questions'): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, or WebP).');
  }
  if (file.size > 4 * 1024 * 1024) {
    throw new Error('Image must be 4 MB or smaller.');
  }
  const uid = auth?.currentUser?.uid || getOrCreatePlayerId();
  const safeExt = (file.name.split('.').pop() || 'jpg').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || 'jpg';
  const fileRef = ref(storage, `${folder}/${uid}/${Date.now()}.${safeExt}`);
  await uploadBytes(fileRef, file, { contentType: file.type });
  return getDownloadURL(fileRef);
}

async function getVerifiedAuthHeaders(): Promise<Record<string, string>> {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google or your account to continue.');
  }
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before saving or submitting.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

// ============================================================================
// CATEGORIES & GLOBAL CONFIG
// ============================================================================
export async function fetchActiveCategories(): Promise<CategoryDoc[]> {
  const path = 'categories';
  try {
    const q = query(collection(db, path), where('active', '==', true), limit(50));
    const snap = await getDocs(q);
    if (!snap.empty) {
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryDoc, 'id'>) }))
        .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
    }
    const res = await fetch('/api/guest/categories');
    if (!res.ok) return [];
    const data = await res.json();
    return (data.categories || []).map((c: CategoryDoc) => ({ ...c, active: true }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllCategoriesAdmin(): Promise<CategoryDoc[]> {
  const path = 'categories';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryDoc, 'id'>) }))
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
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
  const slug = cat.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const id = cat.id || slug || `cat-${Date.now().toString(36)}`;
  const path = `categories/${id}`;
  try {
    const refDoc = doc(db, 'categories', id);
    const existing = await getDoc(refDoc);
    if (existing.exists()) {
      await updateDoc(refDoc, {
        name: cat.name.trim().slice(0, 60),
        slug: slug.slice(0, 60),
        description: cat.description.trim().slice(0, 220),
        icon: cat.icon.trim().slice(0, 40) || 'BookOpen',
        color: cat.color.trim().slice(0, 30) || '#34D399',
        active: Boolean(cat.active),
        order: Math.max(0, Math.min(1000, Math.round(cat.order))),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(refDoc, {
        name: cat.name.trim().slice(0, 60),
        slug: slug.slice(0, 60),
        description: cat.description.trim().slice(0, 220),
        icon: cat.icon.trim().slice(0, 40) || 'BookOpen',
        color: cat.color.trim().slice(0, 30) || '#34D399',
        active: Boolean(cat.active),
        order: Math.max(0, Math.min(1000, Math.round(cat.order))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCategoryAdmin(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchGlobalGameConfig(): Promise<GlobalGameConfig> {
  try {
    const snap = await getDoc(doc(db, 'gameConfig', 'global'));
    if (!snap.exists()) return DEFAULT_GAME_CONFIG;
    return { ...DEFAULT_GAME_CONFIG, ...(snap.data() as Partial<GlobalGameConfig>) };
  } catch {
    return DEFAULT_GAME_CONFIG;
  }
}

export async function saveGlobalGameConfigAdmin(cfg: GlobalGameConfig): Promise<void> {
  const path = 'gameConfig/global';
  try {
    await setDoc(doc(db, 'gameConfig', 'global'), {
      classicQuestionCount: Math.max(5, Math.min(50, Math.round(cfg.classicQuestionCount))),
      classicSecondsPerQuestion: Math.max(5, Math.min(120, Math.round(cfg.classicSecondsPerQuestion))),
      blitzDurationSeconds: Math.max(15, Math.min(300, Math.round(cfg.blitzDurationSeconds))),
      masteryQuestionCount: Math.max(5, Math.min(50, Math.round(cfg.masteryQuestionCount))),
      survivalLives: Math.max(1, Math.min(10, Math.round(cfg.survivalLives))),
      dailyQuestionCount: Math.max(5, Math.min(20, Math.round(cfg.dailyQuestionCount))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ============================================================================
// QUESTIONS (Player-safe reads & Admin CRUD + Seeding)
// ============================================================================
export async function fetchPlayableQuestions(categoryId: string, desiredCount: number): Promise<TriviaQuestion[]> {
  const path = 'questions';
  try {
    const col = collection(db, path);
    const isSpecificCategory = Boolean(categoryId && categoryId !== 'overall' && categoryId !== 'all');
    // Single-field query avoids requiring a custom Firestore composite index on (active, categoryId)
    const q = isSpecificCategory
      ? query(col, where('categoryId', '==', categoryId), limit(160))
      : query(col, where('active', '==', true), limit(180));
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<TriviaQuestion, 'id'>),
      }))
      .filter((item) => item.active !== false);

    // Shuffle Fisher-Yates
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }

    return items.slice(0, Math.min(desiredCount, items.length));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function checkTodayDailyAttempt(uid: string): Promise<DailyAttemptRecord | null> {
  const todayKey = getTodayDateKey();
  const path = `dailyAttempts/${uid}_${todayKey}`;
  try {
    const snap = await getDoc(doc(db, 'dailyAttempts', `${uid}_${todayKey}`));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<DailyAttemptRecord, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchDailyChallengeQuestions(desiredCount = 10): Promise<TriviaQuestion[]> {
  const todayKey = getTodayDateKey();
  try {
    // Check if admin scheduled a specific daily challenge for today
    const dailySnap = await getDoc(doc(db, 'dailyChallenges', todayKey));
    const allSnap = await getDocs(query(collection(db, 'questions'), where('active', '==', true), limit(160)));
    const allQuestions = allSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TriviaQuestion, 'id'>) }));
    if (allQuestions.length === 0) return [];

    if (dailySnap.exists()) {
      const ids = (dailySnap.data().questionIds || []) as string[];
      const map = new Map(allQuestions.map((q) => [q.id, q]));
      const chosen = ids.map((id) => map.get(id)).filter(Boolean) as TriviaQuestion[];
      if (chosen.length > 0) return chosen.slice(0, desiredCount);
    }

    // Deterministic daily shuffle by dateKey
    let hash = 2166136261;
    for (let i = 0; i < todayKey.length; i++) {
      hash ^= todayKey.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const rand = () => {
      hash += 0x6d2b79f5;
      let t = hash;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const arr = [...allQuestions].sort((a, b) => a.id.localeCompare(b.id));
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr.slice(0, Math.min(desiredCount, arr.length));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'questions');
  }
}

export async function fetchAdminQuestionsWithKeys(): Promise<AdminQuestionWithKey[]> {
  try {
    const [qSnap, kSnap] = await Promise.all([
      getDocs(query(collection(db, 'questions'), limit(300))),
      getDocs(query(collection(db, 'questionKeys'), limit(300))),
    ]);
    const keyMap = new Map<string, { correctIndex: number; explanation: string }>();
    kSnap.docs.forEach((d) => {
      const data = d.data();
      keyMap.set(d.id, {
        correctIndex: Number(data.correctIndex ?? 0),
        explanation: String(data.explanation ?? ''),
      });
    });

    return qSnap.docs.map((d) => {
      const qData = d.data() as Omit<TriviaQuestion, 'id'>;
      const key = keyMap.get(d.id) || { correctIndex: 0, explanation: '' };
      return {
        id: d.id,
        ...qData,
        correctIndex: key.correctIndex,
        explanation: key.explanation,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'questions');
  }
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
  const uid = auth?.currentUser?.uid || getOrCreatePlayerId();

  const id = payload.id || `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanText = payload.text.trim().slice(0, 500);
  const cleanOptions = payload.options.map((o) => o.trim().slice(0, 200)) as [string, string, string, string];
  const cleanImage = sanitizeImageUrl(payload.imageUrl).slice(0, 600);
  const promptHash = hashPrompt(cleanText);

  try {
    const qRef = doc(db, 'questions', id);
    const kRef = doc(db, 'questionKeys', id);
    const existing = await getDoc(qRef);
    const batch = writeBatch(db);

    if (existing.exists()) {
      batch.update(qRef, {
        text: cleanText,
        options: cleanOptions,
        categoryId: payload.categoryId,
        difficulty: payload.difficulty,
        points: Math.max(10, Math.min(500, Math.round(payload.points))),
        imageUrl: cleanImage,
        active: Boolean(payload.active),
        promptHash,
        updatedAt: serverTimestamp(),
      });
      batch.set(kRef, {
        questionId: id,
        correctIndex: Math.max(0, Math.min(3, Math.round(payload.correctIndex))),
        explanation: payload.explanation.trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(qRef, {
        text: cleanText,
        options: cleanOptions,
        categoryId: payload.categoryId,
        difficulty: payload.difficulty,
        points: Math.max(10, Math.min(500, Math.round(payload.points))),
        imageUrl: cleanImage,
        active: Boolean(payload.active),
        promptHash,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(kRef, {
        questionId: id,
        correctIndex: Math.max(0, Math.min(3, Math.round(payload.correctIndex))),
        explanation: payload.explanation.trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `questions/${id}`);
  }
}

export async function deleteQuestionAdmin(questionId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'questions', questionId));
    batch.delete(doc(db, 'questionKeys', questionId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `questions/${questionId}`);
  }
}

export async function seedStarterBankAdmin(): Promise<{ categoriesAdded: number; questionsAdded: number }> {
  const uid = auth?.currentUser?.uid || getOrCreatePlayerId();

  const res = await fetch('/api/seed-vault');
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Could not retrieve starter question vault.');
  }
  const { categories, questions } = await res.json();

  // Check existing docs to avoid duplicates
  const [existingCatSnap, existingQSnap] = await Promise.all([
    getDocs(query(collection(db, 'categories'), limit(100))),
    getDocs(query(collection(db, 'questions'), limit(300))),
  ]);
  const existingCatIds = new Set(existingCatSnap.docs.map((d) => d.id));
  const existingQHashes = new Set(existingQSnap.docs.map((d) => String(d.data().promptHash || '')));
  const existingQIds = new Set(existingQSnap.docs.map((d) => d.id));

  let categoriesAdded = 0;
  let questionsAdded = 0;

  // Commit in batches of <= 400 writes
  const catBatch = writeBatch(db);
  for (const c of categories) {
    if (!existingCatIds.has(c.id)) {
      catBatch.set(doc(db, 'categories', c.id), {
        name: c.name,
        slug: c.slug,
        description: c.description,
        icon: c.icon,
        color: c.color,
        active: true,
        order: c.order,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      categoriesAdded++;
    }
  }
  if (categoriesAdded > 0) await catBatch.commit();

  // Seed questions + isolated questionKeys in chunks of 40 questions (80 writes per batch)
  const toInsert = questions.filter((q: { id: string; text: string }) => {
    const h = hashPrompt(q.text);
    return !existingQIds.has(q.id) && !existingQHashes.has(h);
  });

  for (let i = 0; i < toInsert.length; i += 40) {
    const slice = toInsert.slice(i, i + 40);
    const batch = writeBatch(db);
    for (const q of slice) {
      const h = hashPrompt(q.text);
      batch.set(doc(db, 'questions', q.id), {
        text: q.text,
        options: q.options,
        categoryId: q.categoryId,
        difficulty: q.difficulty,
        points: q.points,
        imageUrl: q.imageUrl || '',
        active: true,
        promptHash: h,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'questionKeys', q.id), {
        questionId: q.id,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        updatedAt: serverTimestamp(),
      });
      questionsAdded++;
    }
    await batch.commit();
  }

  // Ensure default global config exists
  const cfgRef = doc(db, 'gameConfig', 'global');
  const cfgSnap = await getDoc(cfgRef);
  if (!cfgSnap.exists()) {
    await setDoc(cfgRef, { ...DEFAULT_GAME_CONFIG, updatedAt: serverTimestamp() });
  }

  return { categoriesAdded, questionsAdded };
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
  const headers = await getVerifiedAuthHeaders();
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
  const headers = await getVerifiedAuthHeaders();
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
  const headers = await getVerifiedAuthHeaders();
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
export async function fetchUserDailyAttempts(uid: string): Promise<DailyAttemptRecord[]> {
  const path = 'dailyAttempts';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DailyAttemptRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchUserGameSessions(uid: string): Promise<GameSessionRecord[]> {
  const path = 'gameSessions';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(60));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GameSessionRecord, 'id'>) }));
    return rows.sort((a, b) => {
      const ta = (a.completedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
      const tb = (b.completedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
      return tb - ta;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchUserCategoryStats(uid: string): Promise<UserCategoryStats> {
  const path = `userStats/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'userStats', uid));
    if (!snap.exists()) {
      return { uid, categoryPlayed: {}, categoryCorrect: {}, masteryBest: {} };
    }
    const data = snap.data();
    return {
      uid,
      categoryPlayed: (data.categoryPlayed as Record<string, number>) || {},
      categoryCorrect: (data.categoryCorrect as Record<string, number>) || {},
      masteryBest: (data.masteryBest as Record<string, number>) || {},
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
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
  const path = 'leaderboardEntries';
  try {
    // Query real saved leaderboardEntries (strictly filtered with isPublic == true to satisfy security rules)
    const q = query(collection(db, path), where('isPublic', '==', true), limit(400));
    const snap = await getDocs(q);
    const todayKey = getTodayDateKey();
    const weekKey = getISOWeekKey();
    const friendSet = new Set<string>([...params.friendUids, ...(params.currentUid ? [params.currentUid] : [])]);

    const entries = snap.docs.map((d) => d.data() as LeaderboardEntryRecord);
    const filtered = entries.filter((e) => {
      if (params.categoryId !== 'overall' && e.categoryId !== params.categoryId) return false;
      if (params.timeframe === 'today' && e.periodDay !== todayKey) return false;
      if (params.timeframe === 'week' && e.periodWeek !== weekKey) return false;
      if (params.timeframe === 'friends' && !friendSet.has(e.uid)) return false;
      return true;
    });

    const grouped = new Map<string, { uid: string; username: string; avatarUrl: string; points: number; games: number; accSum: number }>();
    for (const e of filtered) {
      const prev = grouped.get(e.uid);
      if (prev) {
        prev.points += Number(e.points || 0);
        prev.games += 1;
        prev.accSum += Number(e.accuracy || 0);
        if (e.username) prev.username = e.username;
        if (e.avatarUrl) prev.avatarUrl = e.avatarUrl;
      } else {
        grouped.set(e.uid, {
          uid: e.uid,
          username: e.username,
          avatarUrl: e.avatarUrl,
          points: Number(e.points || 0),
          games: 1,
          accSum: Number(e.accuracy || 0),
        });
      }
    }

    return Array.from(grouped.values())
      .map((g) => ({
        uid: g.uid,
        username: g.username,
        avatarUrl: g.avatarUrl,
        points: g.points,
        games: g.games,
        avgAccuracy: g.games > 0 ? Math.round(g.accSum / g.games) : 0,
      }))
      .sort((a, b) => b.points - a.points);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchFriendProfiles(friendUids: string[]): Promise<UserProfile[]> {
  if (!friendUids.length) return [];
  try {
    const docs = await Promise.all(
      friendUids.slice(0, 20).map(async (fuid) => {
        const s = await getDoc(doc(db, 'users', fuid));
        return s.exists() ? (s.data() as UserProfile) : null;
      }),
    );
    return docs.filter(Boolean) as UserProfile[];
  } catch {
    return [];
  }
}

export async function fetchAdminUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('totalPoints', 'desc'), limit(150)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    // Fallback without orderBy if composite index isn't warm yet
    try {
      const snap = await getDocs(query(collection(db, path), limit(150)));
      return snap.docs
        .map((d) => d.data() as UserProfile)
        .sort((a, b) => (b.totalPoints || 0) - (a.totalPoints || 0));
    } catch {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }
}

export async function fetchAdminRecentSessions(): Promise<GameSessionRecord[]> {
  const path = 'gameSessions';
  try {
    const snap = await getDocs(query(collection(db, path), limit(150)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<GameSessionRecord, 'id'>) }))
      .sort((a, b) => {
        const ta = (a.completedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        const tb = (b.completedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function toggleUserAdminRole(targetUser: UserProfile, makeAdmin: boolean): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUser.uid), {
      role: makeAdmin ? 'admin' : 'player',
      updatedAt: serverTimestamp(),
    });
    const adminRef = doc(db, 'admins', targetUser.uid);
    if (makeAdmin) {
      batch.set(adminRef, {
        uid: targetUser.uid,
        email: '',
        grantedAt: serverTimestamp(),
        grantedBy: auth?.currentUser?.uid || 'admin',
      });
    } else {
      batch.delete(adminRef);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${targetUser.uid}`);
  }
}
