import fs from 'fs';
import path from 'path';
import { DEFAULT_CATEGORIES, TRIVIA_VAULT } from './triviaVault.ts';
import { STARTER_CUSTOM_QUIZZES } from './starterCustomQuizzes.ts';

export interface StoredUserSettings {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  appearance: 'system' | 'light' | 'dark';
  colorTheme:
    | 'forest'
    | 'ocean'
    | 'sunset'
    | 'grape'
    | 'amber'
    | 'bubblegum'
    | 'lime'
    | 'lagoon'
    | 'lemon'
    | 'cherry';
}

export interface StoredUserProfile {
  uid: string;
  email: string;
  username: string;
  avatarUrl: string;
  role: 'player' | 'admin';
  level: number;
  xp: number;
  totalPoints: number;
  gamesPlayed: number;
  questionsAnswered: number;
  correctAnswers: number;
  currentStreak: number;
  bestStreak: number;
  streakFreezes: number;
  lastPlayedDate: string;
  friendCode: string;
  friends: string[];
  unlockedBadges: string[];
  settings: StoredUserSettings;
  isPublicProfile: boolean;
  starterQuizzesProvisioned?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface StoredCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  active: boolean;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface StoredQuestion {
  id: string;
  text: string;
  options: [string, string, string, string];
  categoryId: string;
  difficulty: 'easy' | 'medium' | 'hard';
  points: number;
  imageUrl: string;
  active: boolean;
  promptHash: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface StoredQuestionKey {
  questionId: string;
  correctIndex: number;
  explanation: string;
  updatedAt: number;
}

export interface StoredUserStats {
  uid: string;
  categoryPlayed: Record<string, number>;
  categoryCorrect: Record<string, number>;
  masteryBest: Record<string, number>;
  updatedAt: number;
}

export interface StoredGameConfig {
  classicQuestionCount: number;
  classicSecondsPerQuestion: number;
  blitzDurationSeconds: number;
  masteryQuestionCount: number;
  survivalLives: number;
  dailyQuestionCount: number;
}

export interface StoredDailyAttempt {
  id: string;
  uid: string;
  dateKey: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  completedAt: number;
}

export interface StoredGameSession {
  id: string;
  uid: string;
  mode: 'classic' | 'blitz' | 'mastery' | 'survival' | 'daily' | 'friends';
  categoryId: string;
  categoryName: string;
  score: number;
  correctCount: number;
  incorrectCount: number;
  totalQuestions: number;
  accuracy: number;
  durationSec: number;
  xpEarned: number;
  completedAt: number;
}

export interface StoredLeaderboardEntry {
  id: string;
  uid: string;
  username: string;
  avatarUrl: string;
  categoryId: string;
  mode: 'classic' | 'blitz' | 'mastery' | 'survival' | 'daily' | 'friends';
  points: number;
  accuracy: number;
  periodDay: string;
  periodWeek: string;
  isPublic: boolean;
  createdAt: number;
}

export interface StoredCustomQuiz {
  id: string;
  creatorId: string;
  creatorName: string;
  title: string;
  description: string;
  coverImageUrl: string;
  categoryId: string;
  categoryName: string;
  difficulty: 'easy' | 'medium' | 'hard';
  status: 'draft' | 'published';
  visibility: 'public' | 'private';
  shareCode: string;
  passingPercentage: number;
  maxAttempts: number;
  questionCount: number;
  totalPoints: number;
  settings: {
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    timerEnabled: boolean;
    timerMode: 'per_question' | 'total_quiz';
    timeLimitSeconds: number;
    allowRetakes: boolean;
    showCorrectAnswers: boolean;
    showExplanations: boolean;
    enableLeaderboard: boolean;
  };
  attemptCount: number;
  scorePctSum: number;
  avgScorePct: number;
  createdAt: number;
  updatedAt: number;
}

export interface StoredCustomQuizQuestion {
  id: string;
  questionId: string;
  quizId: string;
  creatorId: string;
  order: number;
  type: 'multiple_choice' | 'true_false' | 'multiple_select' | 'image_based';
  text: string;
  options: string[];
  points: number;
  difficulty: 'easy' | 'medium' | 'hard';
  imageUrl: string;
  updatedAt: number;
}

export interface StoredCustomQuizKey {
  questionId: string;
  quizId: string;
  creatorId: string;
  correctIndices: number[];
  explanation: string;
  updatedAt: number;
}

export interface StoredCustomQuizAttempt {
  id: string;
  uid: string;
  participantName: string;
  participantAvatar: string;
  quizId: string;
  quizTitle: string;
  creatorId: string;
  score: number;
  maxScore: number;
  correctCount: number;
  incorrectCount: number;
  totalQuestions: number;
  percentage: number;
  passed: boolean;
  durationSec: number;
  leaderboardEnabled: boolean;
  questionResults: Array<{
    questionId: string;
    isCorrect: boolean;
    pointsEarned: number;
    maxPoints: number;
  }>;
  completedAt: number;
}

export interface LocalStoreData {
  users: Record<string, StoredUserProfile>;
  userStats: Record<string, StoredUserStats>;
  categories: Record<string, StoredCategory>;
  questions: Record<string, StoredQuestion>;
  questionKeys: Record<string, StoredQuestionKey>;
  gameConfig: StoredGameConfig;
  answerLocks: Record<string, { uid: string; sessionId: string; questionId: string; selectedIndex: number; createdAt: number }>;
  dailyAttempts: Record<string, StoredDailyAttempt>;
  gameSessions: Record<string, StoredGameSession>;
  leaderboardEntries: Record<string, StoredLeaderboardEntry>;
  customQuizzes: Record<string, StoredCustomQuiz>;
  customQuizQuestions: Record<string, Record<string, StoredCustomQuizQuestion>>;
  customQuizKeys: Record<string, Record<string, StoredCustomQuizKey>>;
  customQuizAttempts: Record<string, StoredCustomQuizAttempt>;
  starterCustomQuizzesSeeded?: boolean;
}

const DEFAULT_CONFIG: StoredGameConfig = {
  classicQuestionCount: 20,
  classicSecondsPerQuestion: 20,
  blitzDurationSeconds: 60,
  masteryQuestionCount: 30,
  survivalLives: 3,
  dailyQuestionCount: 10,
};

export function hashPrompt(text: string): string {
  const norm = text.trim().toLowerCase().replace(/\s+/g, ' ');
  let hash = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    hash ^= norm.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `q${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function generateFriendCode(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  const suffix = hash.toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return `QM-${suffix}`;
}

function createEmptyStore(): LocalStoreData {
  return {
    users: {},
    userStats: {},
    categories: {},
    questions: {},
    questionKeys: {},
    gameConfig: { ...DEFAULT_CONFIG },
    answerLocks: {},
    dailyAttempts: {},
    gameSessions: {},
    leaderboardEntries: {},
    customQuizzes: {},
    customQuizQuestions: {},
    customQuizKeys: {},
    customQuizAttempts: {},
    starterCustomQuizzesSeeded: false,
  };
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STORE_FILE = path.join(DATA_DIR, 'quizmaster-store.json');

let storeCache: LocalStoreData | null = null;

function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function seedStarterVaultIntoStore(store: LocalStoreData, createdBy = 'system'): { categoriesAdded: number; questionsAdded: number } {
  const now = Date.now();
  let categoriesAdded = 0;
  let questionsAdded = 0;

  for (const c of DEFAULT_CATEGORIES) {
    if (!store.categories[c.id]) {
      store.categories[c.id] = {
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        icon: c.icon,
        color: c.color,
        active: true,
        order: c.order,
        createdAt: now,
        updatedAt: now,
      };
      categoriesAdded += 1;
    }
  }

  const existingHashes = new Set(Object.values(store.questions).map((q) => q.promptHash));
  for (const q of TRIVIA_VAULT) {
    const h = hashPrompt(q.text);
    if (!store.questions[q.id] && !existingHashes.has(h)) {
      store.questions[q.id] = {
        id: q.id,
        text: q.text,
        options: q.options,
        categoryId: q.categoryId,
        difficulty: q.difficulty,
        points: q.points,
        imageUrl: q.imageUrl || '',
        active: true,
        promptHash: h,
        createdBy,
        createdAt: now,
        updatedAt: now,
      };
      store.questionKeys[q.id] = {
        questionId: q.id,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        updatedAt: now,
      };
      existingHashes.add(h);
      questionsAdded += 1;
    }
  }

  return { categoriesAdded, questionsAdded };
}

function buildStarterQuizShareCode(store: LocalStoreData, preferred?: string): string {
  const used = new Set(Object.values(store.customQuizzes).map((q) => q.shareCode.toUpperCase()));
  if (preferred && !used.has(preferred.toUpperCase())) {
    return preferred.toUpperCase();
  }
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 30; attempt += 1) {
    let part = '';
    for (let i = 0; i < 6; i += 1) {
      part += chars[Math.floor(Math.random() * chars.length)];
    }
    const candidate = `QM-${part}`;
    if (!used.has(candidate)) return candidate;
  }
  return `QM-${Date.now().toString(36).slice(-6).toUpperCase()}`;
}

function writeCustomQuizFromSeed(
  store: LocalStoreData,
  opts: {
    quizId: string;
    creatorId: string;
    creatorName: string;
    shareCode: string;
    visibility: 'public' | 'private';
    seed: (typeof STARTER_CUSTOM_QUIZZES)[number];
    now: number;
  },
): void {
  const { quizId, creatorId, creatorName, shareCode, visibility, seed, now } = opts;
  const qMap: Record<string, StoredCustomQuizQuestion> = {};
  const kMap: Record<string, StoredCustomQuizKey> = {};
  let totalPoints = 0;

  seed.questions.forEach((sq, idx) => {
    const qId = `q_${quizId}_${idx + 1}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    totalPoints += sq.points;
    qMap[qId] = {
      id: qId,
      questionId: qId,
      quizId,
      creatorId,
      order: idx,
      type: 'multiple_choice',
      text: sq.text,
      options: [...sq.options],
      points: sq.points,
      difficulty: sq.difficulty,
      imageUrl: '',
      updatedAt: now,
    };
    kMap[qId] = {
      questionId: qId,
      quizId,
      creatorId,
      correctIndices: [sq.correctIndex],
      explanation: sq.explanation,
      updatedAt: now,
    };
  });

  store.customQuizzes[quizId] = {
    id: quizId,
    creatorId,
    creatorName,
    title: seed.title,
    description: seed.description,
    coverImageUrl: seed.coverImageUrl,
    categoryId: seed.categoryId,
    categoryName: seed.categoryName,
    difficulty: seed.difficulty,
    status: 'published',
    visibility,
    shareCode,
    passingPercentage: 60,
    maxAttempts: 0,
    questionCount: seed.questions.length,
    totalPoints,
    settings: {
      shuffleQuestions: false,
      shuffleOptions: false,
      timerEnabled: true,
      timerMode: 'total_quiz',
      timeLimitSeconds: 600,
      allowRetakes: true,
      showCorrectAnswers: true,
      showExplanations: true,
      enableLeaderboard: true,
    },
    attemptCount: 0,
    scorePctSum: 0,
    avgScorePct: 0,
    createdAt: now,
    updatedAt: now,
  };
  store.customQuizQuestions[quizId] = qMap;
  store.customQuizKeys[quizId] = kMap;
}

export function seedStarterCustomQuizzesIntoStore(store: LocalStoreData): number {
  const now = Date.now();
  let added = 0;
  for (const seed of STARTER_CUSTOM_QUIZZES) {
    const quizId = `quiz_sys_${seed.slug.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    if (!store.customQuizzes[quizId]) {
      writeCustomQuizFromSeed(store, {
        quizId,
        creatorId: 'system',
        creatorName: 'QuizMaster',
        shareCode: buildStarterQuizShareCode(store, seed.shareCode),
        visibility: 'public',
        seed,
        now,
      });
      added += 1;
    }
  }
  store.starterCustomQuizzesSeeded = true;
  return added;
}

export function provisionStarterCustomQuizzesForUser(
  store: LocalStoreData,
  uid: string,
  creatorName: string,
): number {
  const user = store.users[uid];
  if (!user || user.starterQuizzesProvisioned) return 0;

  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'user';
  const now = Date.now();
  let added = 0;

  const existingTitles = new Set(
    Object.values(store.customQuizzes)
      .filter((q) => q.creatorId === uid)
      .map((q) => q.title.trim().toLowerCase()),
  );

  for (const seed of STARTER_CUSTOM_QUIZZES) {
    if (existingTitles.has(seed.title.trim().toLowerCase())) continue;
    const quizId = `quiz_${safeUid}_${seed.slug.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    if (!store.customQuizzes[quizId]) {
      writeCustomQuizFromSeed(store, {
        quizId,
        creatorId: uid,
        creatorName: creatorName || user.username || 'Creator',
        shareCode: buildStarterQuizShareCode(store),
        visibility: 'public',
        seed,
        now,
      });
      added += 1;
    }
  }

  user.starterQuizzesProvisioned = true;
  user.updatedAt = now;
  return added;
}

export function getStore(): LocalStoreData {
  if (storeCache) return storeCache;
  ensureDirectories();
  const base = createEmptyStore();
  if (fs.existsSync(STORE_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8')) as Partial<LocalStoreData>;
      storeCache = {
        ...base,
        ...parsed,
        gameConfig: { ...DEFAULT_CONFIG, ...(parsed.gameConfig || {}) },
      };
    } catch {
      storeCache = base;
    }
  } else {
    storeCache = base;
  }

  let dirty = false;

  // Ensure initial starter bank exists so solo, daily, and friends modes work right away
  if (Object.keys(storeCache.categories).length === 0 && Object.keys(storeCache.questions).length === 0) {
    seedStarterVaultIntoStore(storeCache, 'system');
    dirty = true;
  }

  // Ensure starter My Quizzes pack (General Knowledge, Sports, Computers & Technology) exists
  if (!storeCache.starterCustomQuizzesSeeded) {
    seedStarterCustomQuizzesIntoStore(storeCache);
    dirty = true;
  }

  if (dirty) saveStore();

  return storeCache;
}

export function saveStore(): void {
  if (!storeCache) return;
  ensureDirectories();
  const tmpFile = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(storeCache), 'utf-8');
  fs.renameSync(tmpFile, STORE_FILE);
}
