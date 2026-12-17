import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { DEFAULT_CATEGORIES, TRIVIA_VAULT, type VaultQuestion } from './server/triviaVault.ts';
import {
  generateFriendCode,
  getStore,
  hashPrompt,
  provisionStarterCustomQuizzesForUser,
  saveStore,
  seedStarterVaultIntoStore,
  UPLOADS_DIR,
  type StoredCustomQuiz,
  type StoredCustomQuizKey,
  type StoredCustomQuizQuestion,
  type StoredUserProfile,
} from './server/localStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PROJECT_ID = 'quizify-94416';
const BOOTSTRAP_ADMIN_EMAIL = 'surajamrocksat@gmail.com';
const MATCH_HMAC_KEY = process.env.QUIZMASTER_MATCH_SECRET || crypto.randomBytes(32).toString('hex');

const adminAuthApp = getApps().length ? getApps()[0] : initializeApp({ projectId: PROJECT_ID });

const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function isValidId(val: unknown): val is string {
  return typeof val === 'string' && ID_REGEX.test(val);
}

interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string;
}

async function verifyBearerCaller(req: express.Request): Promise<VerifiedCaller | null> {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) return null;
  const idToken = match[1].trim();
  const decoded = await getAuth(adminAuthApp).verifyIdToken(idToken);
  if (!decoded?.uid || !isValidId(decoded.uid)) {
    throw new Error('Invalid authentication token.');
  }
  return {
    uid: decoded.uid,
    email: typeof decoded.email === 'string' ? decoded.email : '',
    emailVerified: Boolean(decoded.email_verified),
    name: typeof decoded.name === 'string' ? decoded.name : '',
    picture: typeof decoded.picture === 'string' ? decoded.picture : '',
  };
}

async function requireAuthenticatedUser(
  req: express.Request,
  res: express.Response,
): Promise<VerifiedCaller | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sign in required to save progress or submit quizzes.' });
    return null;
  }
  try {
    const caller = await verifyBearerCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Sign in required to save progress or submit quizzes.' });
      return null;
    }
    return caller;
  } catch (err) {
    console.warn('verifyIdToken failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
    return null;
  }
}

function isCallerAdmin(caller: VerifiedCaller): boolean {
  const store = getStore();
  if (
    caller.emailVerified &&
    caller.email.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  ) {
    return true;
  }
  return store.users[caller.uid]?.role === 'admin';
}

function sanitizeImageUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/')) return trimmed;
  if (trimmed.startsWith('/uploads/') && !trimmed.includes('..')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function toPublicProfile(u: StoredUserProfile): Omit<StoredUserProfile, 'email'> {
  const { email: _omitted, ...safe } = u;
  return safe;
}

function getDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function getISOWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function daysBetween(dateA: string, dateB: string): number {
  if (!dateA || !dateB) return 999;
  const a = new Date(`${dateA}T00:00:00Z`).getTime();
  const b = new Date(`${dateB}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.round((b - a) / 86400000);
}

function levelFromXp(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(xp / 120)) + 1);
}

function evaluateBadges(params: {
  existingBadges: string[];
  mode: string;
  score: number;
  accuracy: number;
  correctCount: number;
  totalQuestions: number;
  gamesPlayed: number;
  totalPoints: number;
  currentStreak: number;
}): string[] {
  const set = new Set<string>(params.existingBadges);
  if (params.gamesPlayed >= 1) set.add('first-game');
  if (params.accuracy === 100 && params.totalQuestions >= 5) set.add('perfect-round');
  if (params.currentStreak >= 3) set.add('streak-3');
  if (params.currentStreak >= 7) set.add('streak-7');
  if (params.mode === 'blitz' && params.correctCount >= 10) set.add('blitz-sprinter');
  if (params.mode === 'survival' && params.correctCount >= 10) set.add('survivor-pro');
  if (params.mode === 'mastery' && params.accuracy >= 80) set.add('category-master');
  if (params.mode === 'daily') set.add('daily-challenger');
  if (params.mode === 'friends') set.add('social-spark');
  if (params.totalPoints >= 5000) set.add('point-collector');
  if (params.gamesPlayed >= 10) set.add('veteran-player');
  if (params.totalPoints >= 25000) set.add('trivia-legend');
  return Array.from(set).slice(0, 30);
}

function shuffleWithSeed<T>(items: T[], seedStr?: string): T[] {
  const arr = [...items];
  if (seedStr) {
    let hash = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      hash ^= seedStr.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const rand = () => {
      hash += 0x6d2b79f5;
      let t = hash;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ============================================================================
// GUEST EPHEMERAL SESSION STORE (server-authoritative, never leaks answers)
// ============================================================================
interface GuestSession {
  id: string;
  mode: string;
  categoryId: string;
  questions: VaultQuestion[];
  answers: Map<string, { selectedIndex: number; isCorrect: boolean; pointsAwarded: number }>;
  createdAt: number;
}

const guestSessions = new Map<string, GuestSession>();

function pruneGuestSessions(): void {
  const now = Date.now();
  for (const [id, s] of guestSessions.entries()) {
    if (now - s.createdAt > 2 * 60 * 60 * 1000) {
      guestSessions.delete(id);
    }
  }
  if (guestSessions.size > 400) {
    const oldest = Array.from(guestSessions.entries())
      .sort((a, b) => a[1].createdAt - b[1].createdAt)
      .slice(0, 100);
    for (const [id] of oldest) guestSessions.delete(id);
  }
}

function pickVaultQuestions(
  categoryId: string,
  count: number,
  seedStr?: string,
  allowSupplement = false,
): VaultQuestion[] {
  const store = getStore();
  const activeQuestions: VaultQuestion[] = Object.values(store.questions)
    .filter((q) => q.active !== false && store.questionKeys[q.id])
    .map((q) => ({
      id: q.id,
      categoryId: q.categoryId,
      text: q.text,
      options: q.options,
      difficulty: q.difficulty,
      points: q.points,
      imageUrl: q.imageUrl,
      correctIndex: store.questionKeys[q.id].correctIndex,
      explanation: store.questionKeys[q.id].explanation,
    }));

  const poolSource = activeQuestions.length > 0 ? activeQuestions : TRIVIA_VAULT;
  const filtered =
    categoryId === 'overall' || categoryId === 'all' || !categoryId
      ? poolSource
      : poolSource.filter((q) => q.categoryId === categoryId);

  const source = shuffleWithSeed(filtered.length > 0 ? filtered : poolSource, seedStr);

  if (allowSupplement && source.length < count && categoryId !== 'overall' && categoryId !== 'all') {
    const extras = shuffleWithSeed(poolSource.filter((q) => q.categoryId !== categoryId));
    return [...source, ...extras].slice(0, count);
  }
  return source.slice(0, Math.min(count, source.length));
}

function stripQuestionSecret(q: {
  id: string;
  categoryId: string;
  text: string;
  options: [string, string, string, string];
  difficulty: 'easy' | 'medium' | 'hard';
  points: number;
  imageUrl: string;
}) {
  return {
    id: q.id,
    categoryId: q.categoryId,
    text: q.text,
    options: q.options,
    difficulty: q.difficulty,
    points: q.points,
    imageUrl: q.imageUrl,
  };
}

function signMatchResult(payload: {
  uid: string;
  roomCode: string;
  categoryId: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  durationSec: number;
}): string {
  const msg = JSON.stringify(payload);
  return crypto.createHmac('sha256', MATCH_HMAC_KEY).update(msg).digest('hex');
}

// ============================================================================
// REAL-TIME MULTIPLAYER ROOM ENGINE (WebSockets on port 3000)
// ============================================================================
interface RoomPlayer {
  clientId: string;
  uid: string | null;
  username: string;
  avatarUrl: string;
  ready: boolean;
  score: number;
  correctCount: number;
  streak: number;
  answeredThisRound: boolean;
  lastChoice: number | null;
  lastDelta: number;
  ws: WebSocket;
}

interface LiveRoom {
  code: string;
  hostClientId: string;
  categoryId: string;
  categoryName: string;
  questionCount: number;
  secondsPerQuestion: number;
  phase: 'LOBBY' | 'QUESTION' | 'REVEAL' | 'PODIUM';
  players: Map<string, RoomPlayer>;
  questions: VaultQuestion[];
  currentIndex: number;
  questionStartedAt: number;
  questionEndsAt: number;
  matchStartedAt: number;
  timer: NodeJS.Timeout | null;
  createdAt: number;
}

const liveRooms = new Map<string, LiveRoom>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[crypto.randomInt(0, chars.length)];
    }
    if (!liveRooms.has(code)) return code;
  }
  return `QM${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function serializeRoom(room: LiveRoom) {
  const players = Array.from(room.players.values())
    .map((p) => ({
      clientId: p.clientId,
      uid: p.uid,
      username: p.username,
      avatarUrl: p.avatarUrl,
      ready: p.ready,
      isHost: p.clientId === room.hostClientId,
      score: p.score,
      correctCount: p.correctCount,
      streak: p.streak,
      answeredThisRound: p.answeredThisRound,
      lastDelta: p.lastDelta,
    }))
    .sort((a, b) => b.score - a.score);

  const currentQ = room.questions[room.currentIndex];
  return {
    code: room.code,
    hostClientId: room.hostClientId,
    categoryId: room.categoryId,
    categoryName: room.categoryName,
    questionCount: room.questionCount,
    secondsPerQuestion: room.secondsPerQuestion,
    phase: room.phase,
    currentIndex: room.currentIndex,
    totalQuestions: room.questions.length,
    questionEndsAt: room.questionEndsAt,
    players,
    question:
      room.phase === 'QUESTION' || room.phase === 'REVEAL'
        ? currentQ
          ? stripQuestionSecret(currentQ)
          : null
        : null,
    reveal:
      room.phase === 'REVEAL' && currentQ
        ? {
            correctIndex: currentQ.correctIndex,
            explanation: currentQ.explanation,
          }
        : null,
  };
}

function broadcastRoom(room: LiveRoom, type = 'room:state', extra: Record<string, unknown> = {}) {
  const payload = JSON.stringify({ type, room: serializeRoom(room), ...extra });
  for (const player of room.players.values()) {
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(payload);
    }
  }
}

function clearRoomTimer(room: LiveRoom) {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }
}

function startRoomQuestion(room: LiveRoom, index: number) {
  clearRoomTimer(room);
  if (index >= room.questions.length) {
    room.phase = 'PODIUM';
    const durationSec = Math.max(5, Math.round((Date.now() - room.matchStartedAt) / 1000));
    const baseRoom = serializeRoom(room);
    for (const player of room.players.values()) {
      if (player.ws.readyState === WebSocket.OPEN) {
        let saveToken: string | null = null;
        if (player.uid) {
          saveToken = signMatchResult({
            uid: player.uid,
            roomCode: room.code,
            categoryId: room.categoryId,
            score: player.score,
            correctCount: player.correctCount,
            totalQuestions: room.questions.length,
            durationSec,
          });
        }
        player.ws.send(
          JSON.stringify({
            type: 'room:finished',
            room: baseRoom,
            durationSec,
            saveToken,
          }),
        );
      }
    }
    return;
  }

  room.phase = 'QUESTION';
  room.currentIndex = index;
  room.questionStartedAt = Date.now();
  room.questionEndsAt = room.questionStartedAt + room.secondsPerQuestion * 1000;
  for (const p of room.players.values()) {
    p.answeredThisRound = false;
    p.lastChoice = null;
    p.lastDelta = 0;
  }

  broadcastRoom(room, 'room:question');

  room.timer = setTimeout(() => {
    revealRoomQuestion(room);
  }, room.secondsPerQuestion * 1000 + 200);
}

function revealRoomQuestion(room: LiveRoom) {
  if (room.phase !== 'QUESTION') return;
  clearRoomTimer(room);
  room.phase = 'REVEAL';
  const currentQ = room.questions[room.currentIndex];
  for (const p of room.players.values()) {
    if (!p.answeredThisRound) {
      p.streak = 0;
      p.lastDelta = 0;
    }
  }
  broadcastRoom(room, 'room:reveal', {
    correctIndex: currentQ?.correctIndex ?? 0,
    explanation: currentQ?.explanation ?? '',
  });

  room.timer = setTimeout(() => {
    startRoomQuestion(room, room.currentIndex + 1);
  }, 4200);
}

function ensureUserRecord(
  caller: VerifiedCaller,
  preferredName?: string,
  preferredAvatar?: string,
): StoredUserProfile {
  const store = getStore();
  const isBootstrap =
    caller.emailVerified &&
    caller.email.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
  const now = Date.now();

  let user = store.users[caller.uid];
  if (!user) {
    const rawName = (preferredName || caller.name || caller.email.split('@')[0] || 'Trivia Player')
      .replace(/[^a-zA-Z0-9 _.-]/g, '')
      .trim()
      .slice(0, 28);
    const username = rawName.length >= 2 ? rawName : 'Trivia Player';
    const avatarUrl =
      sanitizeImageUrl(preferredAvatar || caller.picture || '') ||
      '/src/assets/images/avatar_forest_fox_1796754443029.jpg';

    user = {
      uid: caller.uid,
      email: caller.email,
      username,
      avatarUrl: avatarUrl.slice(0, 500),
      role: isBootstrap ? 'admin' : 'player',
      level: 1,
      xp: 0,
      totalPoints: 0,
      gamesPlayed: 0,
      questionsAnswered: 0,
      correctAnswers: 0,
      currentStreak: 0,
      bestStreak: 0,
      streakFreezes: 1,
      lastPlayedDate: '',
      friendCode: generateFriendCode(caller.uid),
      friends: [],
      unlockedBadges: [],
      settings: {
        soundEnabled: true,
        vibrationEnabled: true,
        appearance: 'dark',
        colorTheme: 'forest',
      },
      isPublicProfile: true,
      createdAt: now,
      updatedAt: now,
    };
    store.users[caller.uid] = user;
  } else if (isBootstrap && user.role !== 'admin') {
    user.role = 'admin';
    user.updatedAt = now;
  }

  if (!store.userStats[caller.uid]) {
    store.userStats[caller.uid] = {
      uid: caller.uid,
      categoryPlayed: {},
      categoryCorrect: {},
      masteryBest: {},
      updatedAt: now,
    };
  }

  provisionStarterCustomQuizzesForUser(store, caller.uid, user.username);

  saveStore();
  return user;
}

// ============================================================================
// EXPRESS APPLICATION
// ============================================================================
async function startServer() {
  getStore(); // Ensure local store initialized

  const app = express();
  const server = http.createServer(app);
  app.use(express.json({ limit: '8mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'quizmaster', authOnlyFirebase: true, projectId: PROJECT_ID });
  });

  app.get('/healthz', (_req, res) => {
    res.status(200).send('ok');
  });

  // Image asset upload (local storage only, NO Firebase Storage)
  app.post('/api/upload', async (req, res) => {
    try {
      const caller = await requireAuthenticatedUser(req, res);
      if (!caller) return;
      const { folder = 'uploads', contentType = 'image/jpeg', dataBase64 } = req.body || {};
      if (typeof dataBase64 !== 'string' || !dataBase64) {
        return res.status(400).json({ error: 'Missing image data.' });
      }
      const extMap: Record<string, string> = {
        'image/png': 'png',
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/webp': 'webp',
        'image/gif': 'gif',
      };
      const ext = extMap[String(contentType).toLowerCase()];
      if (!ext) {
        return res.status(400).json({ error: 'Unsupported image type. Use PNG, JPG, WebP, or GIF.' });
      }
      const rawBase64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
      const buf = Buffer.from(rawBase64, 'base64');
      if (buf.length > 5 * 1024 * 1024) {
        return res.status(400).json({ error: 'Image must be 5 MB or smaller.' });
      }
      const safeFolder = String(folder).replace(/[^a-zA-Z0-9_-]/g, '') || 'assets';
      const filename = `${safeFolder}_${caller.uid.slice(0, 10)}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
      if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf);
      return res.json({ url: `/uploads/${filename}` });
    } catch (err) {
      console.error('POST /api/upload error:', err);
      return res.status(500).json({ error: 'Could not save uploaded image.' });
    }
  });

  // --------------------------------------------------------------------------
  // USER PROFILE & FRIENDS ENDPOINTS
  // --------------------------------------------------------------------------
  app.post('/api/profile/sync', async (req, res) => {
    try {
      const caller = await requireAuthenticatedUser(req, res);
      if (!caller) return;
      const { preferredName, preferredAvatar } = req.body || {};
      const user = ensureUserRecord(
        caller,
        typeof preferredName === 'string' ? preferredName : undefined,
        typeof preferredAvatar === 'string' ? preferredAvatar : undefined,
      );
      return res.json({ profile: toPublicProfile(user) });
    } catch (err) {
      console.error('POST /api/profile/sync error:', err);
      return res.status(500).json({ error: 'Could not load profile.' });
    }
  });

  app.get('/api/profile', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const user = ensureUserRecord(caller);
    return res.json({ profile: toPublicProfile(user) });
  });

  app.patch('/api/profile', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const user = ensureUserRecord(caller);
    const { username, avatarUrl } = req.body || {};
    if (typeof username === 'string') {
      const clean = username.trim().slice(0, 40);
      if (clean.length < 2) {
        return res.status(400).json({ error: 'Username must be at least 2 characters.' });
      }
      user.username = clean;
    }
    if (typeof avatarUrl === 'string') {
      const cleanImg = sanitizeImageUrl(avatarUrl).slice(0, 500);
      if (cleanImg) user.avatarUrl = cleanImg;
    }
    user.updatedAt = Date.now();
    store.users[caller.uid] = user;
    saveStore();
    return res.json({ profile: toPublicProfile(user) });
  });

  app.patch('/api/profile/settings', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const user = ensureUserRecord(caller);
    const { settings } = req.body || {};
    if (settings && typeof settings === 'object') {
      user.settings = {
        ...user.settings,
        soundEnabled: Boolean(settings.soundEnabled),
        vibrationEnabled: Boolean(settings.vibrationEnabled),
        appearance: ['system', 'light', 'dark'].includes(settings.appearance)
          ? settings.appearance
          : user.settings.appearance,
        colorTheme: typeof settings.colorTheme === 'string' ? settings.colorTheme : user.settings.colorTheme,
      };
      user.updatedAt = Date.now();
      store.users[caller.uid] = user;
      saveStore();
    }
    return res.json({ profile: toPublicProfile(user) });
  });

  app.get('/api/profile/friends', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const user = ensureUserRecord(caller);
    const friends = (user.friends || [])
      .map((fuid) => store.users[fuid])
      .filter((f): f is StoredUserProfile => Boolean(f && f.isPublicProfile))
      .map((f) => toPublicProfile(f));
    return res.json({ friends });
  });

  app.post('/api/profile/friends', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const user = ensureUserRecord(caller);
    const code = String(req.body?.code || '').trim().toUpperCase();
    if (!code || code === user.friendCode) {
      return res.status(400).json({ error: 'Enter a friend’s unique QuizMaster code.' });
    }
    const target = Object.values(store.users).find(
      (u) => u.isPublicProfile && u.friendCode.toUpperCase() === code,
    );
    if (!target) {
      return res.status(404).json({ error: `No player found with code "${code}".` });
    }
    if (user.friends.includes(target.uid)) {
      return res.status(400).json({ error: `${target.username} is already on your friends list.` });
    }
    user.friends = [...user.friends, target.uid].slice(0, 50);
    user.updatedAt = Date.now();
    saveStore();
    return res.json({ friend: toPublicProfile(target), friends: user.friends });
  });

  app.delete('/api/profile/friends/:friendUid', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const user = ensureUserRecord(caller);
    const targetUid = req.params.friendUid;
    user.friends = user.friends.filter((f) => f !== targetUid);
    user.updatedAt = Date.now();
    saveStore();
    return res.json({ friends: user.friends });
  });

  // --------------------------------------------------------------------------
  // CATEGORIES, CONFIG & PUBLIC QUESTIONS (answer keys strictly stripped)
  // --------------------------------------------------------------------------
  app.get('/api/categories', (_req, res) => {
    const store = getStore();
    const active = Object.values(store.categories)
      .filter((c) => c.active)
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
    return res.json({ categories: active });
  });

  app.get('/api/game-config', (_req, res) => {
    const store = getStore();
    return res.json({ config: store.gameConfig });
  });

  app.get('/api/questions/playable', (req, res) => {
    const categoryId = String(req.query.categoryId || 'overall');
    const count = Math.min(80, Math.max(1, Number(req.query.count) || 20));
    const picked = pickVaultQuestions(categoryId, count, undefined, false);
    return res.json({ questions: picked.map(stripQuestionSecret) });
  });

  app.get('/api/questions/daily', (req, res) => {
    const count = Math.min(20, Math.max(1, Number(req.query.count) || 10));
    const picked = pickVaultQuestions('overall', count, `daily-${getDateKey()}`, false);
    return res.json({ questions: picked.map(stripQuestionSecret) });
  });

  app.get('/api/seed-vault', (_req, res) => {
    return res.json({ categories: DEFAULT_CATEGORIES, questions: TRIVIA_VAULT });
  });

  // --------------------------------------------------------------------------
  // USER STATS, DAILY ATTEMPTS & LEADERBOARD
  // --------------------------------------------------------------------------
  app.get('/api/daily/today', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const todayKey = getDateKey();
    const attempt = store.dailyAttempts[`${caller.uid}_${todayKey}`] || null;
    return res.json({ attempt });
  });

  app.get('/api/stats/daily-attempts', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const attempts = Object.values(store.dailyAttempts)
      .filter((a) => a.uid === caller.uid)
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
      .slice(0, 30);
    return res.json({ attempts });
  });

  app.get('/api/stats/sessions', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const sessions = Object.values(store.gameSessions)
      .filter((s) => s.uid === caller.uid)
      .sort((a, b) => b.completedAt - a.completedAt)
      .slice(0, 60);
    return res.json({ sessions });
  });

  app.get('/api/stats/categories', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const stats = store.userStats[caller.uid] || {
      uid: caller.uid,
      categoryPlayed: {},
      categoryCorrect: {},
      masteryBest: {},
      updatedAt: Date.now(),
    };
    return res.json({ stats });
  });

  app.get('/api/leaderboard', (req, res) => {
    const store = getStore();
    const timeframe = String(req.query.timeframe || 'all');
    const categoryId = String(req.query.categoryId || 'overall');
    const currentUid = typeof req.query.currentUid === 'string' ? req.query.currentUid : '';
    const friendUidsParam = typeof req.query.friendUids === 'string' ? req.query.friendUids : '';
    const friendSet = new Set(
      [...friendUidsParam.split(',').filter(Boolean), ...(currentUid ? [currentUid] : [])],
    );

    const todayKey = getDateKey();
    const weekKey = getISOWeekKey();

    const entries = Object.values(store.leaderboardEntries).filter((e) => {
      if (!e.isPublic) return false;
      if (categoryId !== 'overall' && e.categoryId !== categoryId) return false;
      if (timeframe === 'today' && e.periodDay !== todayKey) return false;
      if (timeframe === 'week' && e.periodWeek !== weekKey) return false;
      if (timeframe === 'friends' && !friendSet.has(e.uid)) return false;
      return true;
    });

    const grouped = new Map<
      string,
      { uid: string; username: string; avatarUrl: string; points: number; games: number; accSum: number }
    >();
    for (const e of entries) {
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

    const rows = Array.from(grouped.values())
      .map((g) => ({
        uid: g.uid,
        username: g.username,
        avatarUrl: g.avatarUrl,
        points: g.points,
        games: g.games,
        avgAccuracy: g.games > 0 ? Math.round(g.accSum / g.games) : 0,
      }))
      .sort((a, b) => b.points - a.points);

    return res.json({ rows });
  });

  // --------------------------------------------------------------------------
  // SIGNED-IN SERVER-VERIFIED GAMEPLAY
  // --------------------------------------------------------------------------
  app.post('/api/game/answer', async (req, res) => {
    try {
      const caller = await requireAuthenticatedUser(req, res);
      if (!caller) return;
      const uid = caller.uid;

      const { sessionId, questionId, selectedIndex, elapsedMs, mode } = req.body || {};
      if (!isValidId(sessionId) || !isValidId(questionId)) {
        return res.status(400).json({ error: 'Invalid session or question identifier.' });
      }
      if (typeof selectedIndex !== 'number' || !Number.isInteger(selectedIndex) || selectedIndex < -1 || selectedIndex > 3) {
        return res.status(400).json({ error: 'Invalid answer selection.' });
      }

      const store = getStore();
      const lockId = `${uid}_${sessionId}_${questionId}`;
      const existingLock = store.answerLocks[lockId];
      if (!existingLock) {
        store.answerLocks[lockId] = {
          uid,
          sessionId,
          questionId,
          selectedIndex,
          createdAt: Date.now(),
        };
        saveStore();
      }

      const qDoc = store.questions[questionId];
      const keyDoc = store.questionKeys[questionId];
      if (!qDoc || !keyDoc) {
        return res.status(404).json({ error: 'Question answer key not found.' });
      }

      const finalChoice = existingLock ? existingLock.selectedIndex : selectedIndex;
      const correctIndex = keyDoc.correctIndex;
      const explanation = keyDoc.explanation || '';
      const basePoints = Math.min(500, Math.max(10, Number(qDoc.points || 100)));
      const isCorrect = finalChoice === correctIndex;

      let pointsAwarded = 0;
      if (isCorrect) {
        const clampedMs = typeof elapsedMs === 'number' ? Math.max(0, Math.min(60000, elapsedMs)) : 10000;
        const speedBonus =
          mode === 'blitz' || mode === 'classic' || mode === 'daily'
            ? Math.max(0, Math.round(((15000 - Math.min(15000, clampedMs)) / 15000) * 50))
            : 0;
        pointsAwarded = basePoints + speedBonus;
      }

      return res.json({
        isCorrect,
        correctIndex,
        explanation,
        pointsAwarded,
        basePoints,
        lockedChoice: finalChoice,
      });
    } catch (err) {
      console.error('POST /api/game/answer error:', err);
      return res.status(500).json({ error: 'Unable to verify answer right now.' });
    }
  });

  app.post('/api/game/finish', async (req, res) => {
    try {
      const caller = await requireAuthenticatedUser(req, res);
      if (!caller) return;
      const uid = caller.uid;

      const { sessionId, mode, categoryId, categoryName, durationSec, questionIds, speedBonusTotal } = req.body || {};
      const validModes = ['classic', 'blitz', 'mastery', 'survival', 'daily'];
      if (!isValidId(sessionId) || !validModes.includes(mode)) {
        return res.status(400).json({ error: 'Invalid game completion payload.' });
      }
      if (!Array.isArray(questionIds) || questionIds.length === 0 || questionIds.length > 200) {
        return res.status(400).json({ error: 'No answered questions provided.' });
      }
      const cleanQuestionIds = Array.from(new Set(questionIds.filter((id: unknown): id is string => isValidId(id))));
      if (cleanQuestionIds.length === 0) {
        return res.status(400).json({ error: 'Invalid question identifiers.' });
      }

      const store = getStore();
      const todayKey = getDateKey();

      if (mode === 'daily' && store.dailyAttempts[`${uid}_${todayKey}`]) {
        return res.status(409).json({
          error: "You have already completed Today's Challenge! Come back tomorrow for a new set.",
        });
      }

      const userDoc = ensureUserRecord(caller);
      const statsDoc = store.userStats[uid];

      let correctCount = 0;
      let incorrectCount = 0;
      let baseScore = 0;

      for (const qid of cleanQuestionIds) {
        const lock = store.answerLocks[`${uid}_${sessionId}_${qid}`];
        const q = store.questions[qid];
        const key = store.questionKeys[qid];
        if (!lock || !q || !key) continue;

        const qCat = String(q.categoryId || categoryId || 'overall');
        statsDoc.categoryPlayed[qCat] = (statsDoc.categoryPlayed[qCat] || 0) + 1;
        if (lock.selectedIndex === key.correctIndex) {
          correctCount += 1;
          baseScore += Math.min(500, Math.max(10, Number(q.points || 100)));
          statsDoc.categoryCorrect[qCat] = (statsDoc.categoryCorrect[qCat] || 0) + 1;
        } else {
          incorrectCount += 1;
        }
      }

      const totalQuestions = Math.max(1, correctCount + incorrectCount);
      const accuracy = Math.round((correctCount / totalQuestions) * 100);
      const cappedSpeedBonus = Math.min(correctCount * 50, Math.max(0, Math.round(Number(speedBonusTotal) || 0)));
      const finalScore = baseScore + cappedSpeedBonus;
      const clampedDuration = Math.min(7200, Math.max(1, Math.round(Number(durationSec) || 10)));
      const xpEarned = Math.min(5000, Math.round(finalScore * 0.2 + correctCount * 15 + (accuracy >= 80 ? 50 : 20)));

      if (mode === 'mastery' && typeof categoryId === 'string' && categoryId) {
        statsDoc.masteryBest[categoryId] = Math.max(statsDoc.masteryBest[categoryId] || 0, finalScore);
      }
      statsDoc.updatedAt = Date.now();

      const weekKey = getISOWeekKey();
      const prevDate = userDoc.lastPlayedDate || '';
      let currentStreak = userDoc.currentStreak || 0;
      let bestStreak = userDoc.bestStreak || 0;
      let streakFreezes = userDoc.streakFreezes ?? 1;

      if (!prevDate) {
        currentStreak = 1;
      } else {
        const diff = daysBetween(prevDate, todayKey);
        if (diff === 0) currentStreak = Math.max(1, currentStreak);
        else if (diff === 1) currentStreak += 1;
        else if (diff === 2 && streakFreezes > 0) {
          streakFreezes -= 1;
          currentStreak += 1;
        } else if (diff > 1) currentStreak = 1;
      }
      bestStreak = Math.max(bestStreak, currentStreak);
      if (currentStreak > 0 && currentStreak % 7 === 0 && prevDate !== todayKey && streakFreezes < 5) {
        streakFreezes += 1;
      }

      const newTotalPoints = userDoc.totalPoints + finalScore;
      const newXp = userDoc.xp + xpEarned;
      const newLevel = levelFromXp(newXp);
      const leveledUp = newLevel > userDoc.level;
      const newGamesPlayed = userDoc.gamesPlayed + 1;
      const prevBadges = userDoc.unlockedBadges || [];
      const unlockedBadges = evaluateBadges({
        existingBadges: prevBadges,
        mode,
        score: finalScore,
        accuracy,
        correctCount,
        totalQuestions,
        gamesPlayed: newGamesPlayed,
        totalPoints: newTotalPoints,
        currentStreak,
      });
      const newlyUnlockedBadges = unlockedBadges.filter((b) => !prevBadges.includes(b));

      const safeCatId = typeof categoryId === 'string' && categoryId.trim() ? categoryId.trim().slice(0, 60) : 'overall';
      const safeCatName = typeof categoryName === 'string' && categoryName.trim() ? categoryName.trim().slice(0, 80) : 'Overall Mix';
      const now = Date.now();

      store.gameSessions[sessionId] = {
        id: sessionId,
        uid,
        mode,
        categoryId: safeCatId,
        categoryName: safeCatName,
        score: finalScore,
        correctCount,
        incorrectCount,
        totalQuestions,
        accuracy,
        durationSec: clampedDuration,
        xpEarned,
        completedAt: now,
      };

      store.leaderboardEntries[sessionId] = {
        id: sessionId,
        uid,
        username: userDoc.username,
        avatarUrl: userDoc.avatarUrl,
        categoryId: safeCatId,
        mode,
        points: finalScore,
        accuracy,
        periodDay: todayKey,
        periodWeek: weekKey,
        isPublic: userDoc.isPublicProfile,
        createdAt: now,
      };

      userDoc.level = newLevel;
      userDoc.xp = newXp;
      userDoc.totalPoints = newTotalPoints;
      userDoc.gamesPlayed = newGamesPlayed;
      userDoc.questionsAnswered += totalQuestions;
      userDoc.correctAnswers += correctCount;
      userDoc.currentStreak = currentStreak;
      userDoc.bestStreak = bestStreak;
      userDoc.streakFreezes = streakFreezes;
      userDoc.lastPlayedDate = todayKey;
      userDoc.unlockedBadges = unlockedBadges;
      userDoc.updatedAt = now;

      if (mode === 'daily') {
        store.dailyAttempts[`${uid}_${todayKey}`] = {
          id: `${uid}_${todayKey}`,
          uid,
          dateKey: todayKey,
          score: finalScore,
          correctCount,
          totalQuestions: Math.min(20, totalQuestions),
          completedAt: now,
        };
      }

      saveStore();

      return res.json({
        sessionId,
        score: finalScore,
        correctCount,
        incorrectCount,
        totalQuestions,
        accuracy,
        durationSec: clampedDuration,
        xpEarned,
        newLevel,
        leveledUp,
        currentStreak,
        newlyUnlockedBadges,
        masteryBest: mode === 'mastery' ? statsDoc.masteryBest[safeCatId] : undefined,
      });
    } catch (err) {
      console.error('POST /api/game/finish error:', err);
      return res.status(500).json({ error: 'Could not finalize and save game results.' });
    }
  });

  app.post('/api/game/friends-save', async (req, res) => {
    try {
      const caller = await requireAuthenticatedUser(req, res);
      if (!caller) return;
      const uid = caller.uid;

      const { roomCode, categoryId, categoryName, score, correctCount, totalQuestions, durationSec, saveToken } = req.body || {};
      const expected = signMatchResult({
        uid,
        roomCode: String(roomCode || ''),
        categoryId: String(categoryId || 'overall'),
        score: Number(score || 0),
        correctCount: Number(correctCount || 0),
        totalQuestions: Number(totalQuestions || 1),
        durationSec: Number(durationSec || 10),
      });
      const providedBuf = typeof saveToken === 'string' ? Buffer.from(saveToken) : Buffer.alloc(0);
      const expectedBuf = Buffer.from(expected);
      if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
        return res.status(403).json({ error: 'Invalid multiplayer match verification token.' });
      }

      const store = getStore();
      const userDoc = ensureUserRecord(caller);
      const sessionId = `friends_${roomCode}_${uid.slice(0, 8)}_${Date.now().toString(36)}`;
      const safeTotal = Math.max(1, Number(totalQuestions || 1));
      const safeCorrect = Math.min(safeTotal, Math.max(0, Number(correctCount || 0)));
      const safeIncorrect = Math.max(0, safeTotal - safeCorrect);
      const safeScore = Math.min(50000, Math.max(0, Math.round(Number(score || 0))));
      const accuracy = Math.round((safeCorrect / safeTotal) * 100);
      const xpEarned = Math.min(5000, Math.round(safeScore * 0.25 + safeCorrect * 20 + 40));
      const todayKey = getDateKey();
      const weekKey = getISOWeekKey();
      const now = Date.now();

      const prevDate = userDoc.lastPlayedDate || '';
      let currentStreak = userDoc.currentStreak || 0;
      let streakFreezes = userDoc.streakFreezes ?? 1;
      if (!prevDate) currentStreak = 1;
      else {
        const diff = daysBetween(prevDate, todayKey);
        if (diff === 1) currentStreak += 1;
        else if (diff === 2 && streakFreezes > 0) {
          streakFreezes -= 1;
          currentStreak += 1;
        } else if (diff > 1) currentStreak = 1;
      }

      const newTotalPoints = userDoc.totalPoints + safeScore;
      const newXp = userDoc.xp + xpEarned;
      const newLevel = levelFromXp(newXp);
      const newGamesPlayed = userDoc.gamesPlayed + 1;
      const unlockedBadges = evaluateBadges({
        existingBadges: userDoc.unlockedBadges,
        mode: 'friends',
        score: safeScore,
        accuracy,
        correctCount: safeCorrect,
        totalQuestions: safeTotal,
        gamesPlayed: newGamesPlayed,
        totalPoints: newTotalPoints,
        currentStreak,
      });

      store.gameSessions[sessionId] = {
        id: sessionId,
        uid,
        mode: 'friends',
        categoryId: String(categoryId || 'overall').slice(0, 60),
        categoryName: String(categoryName || 'Play with Friends').slice(0, 80),
        score: safeScore,
        correctCount: safeCorrect,
        incorrectCount: safeIncorrect,
        totalQuestions: safeTotal,
        accuracy,
        durationSec: Math.max(5, Math.min(7200, Math.round(Number(durationSec || 10)))),
        xpEarned,
        completedAt: now,
      };

      store.leaderboardEntries[sessionId] = {
        id: sessionId,
        uid,
        username: userDoc.username,
        avatarUrl: userDoc.avatarUrl,
        categoryId: String(categoryId || 'overall').slice(0, 60),
        mode: 'friends',
        points: safeScore,
        accuracy,
        periodDay: todayKey,
        periodWeek: weekKey,
        isPublic: userDoc.isPublicProfile,
        createdAt: now,
      };

      userDoc.level = newLevel;
      userDoc.xp = newXp;
      userDoc.totalPoints = newTotalPoints;
      userDoc.gamesPlayed = newGamesPlayed;
      userDoc.questionsAnswered += safeTotal;
      userDoc.correctAnswers += safeCorrect;
      userDoc.currentStreak = currentStreak;
      userDoc.bestStreak = Math.max(userDoc.bestStreak, currentStreak);
      userDoc.streakFreezes = streakFreezes;
      userDoc.lastPlayedDate = todayKey;
      userDoc.unlockedBadges = unlockedBadges;
      userDoc.updatedAt = now;

      saveStore();
      return res.json({ saved: true, xpEarned, newLevel });
    } catch (err) {
      console.error('POST /api/game/friends-save error:', err);
      return res.status(500).json({ error: 'Could not save multiplayer result.' });
    }
  });

  // --------------------------------------------------------------------------
  // CUSTOM QUIZZES CRUD & GRADING (local store)
  // --------------------------------------------------------------------------
  app.get('/api/custom-quizzes/mine', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const user = ensureUserRecord(caller);
    if (provisionStarterCustomQuizzesForUser(store, caller.uid, user.username) > 0) {
      saveStore();
    }
    const list = Object.values(store.customQuizzes)
      .filter((q) => q.creatorId === caller.uid)
      .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
    return res.json({ quizzes: list });
  });

  app.get('/api/custom-quizzes/public', (req, res) => {
    const store = getStore();
    const max = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
    const list = Object.values(store.customQuizzes)
      .filter((q) => q.status === 'published' && q.visibility === 'public' && q.creatorId === 'system')
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      .slice(0, max);
    if (list.length > 0) {
      return res.json({ quizzes: list });
    }
    const fallback = Object.values(store.customQuizzes)
      .filter((q) => q.status === 'published' && q.visibility === 'public')
      .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt))
      .slice(0, max);
    return res.json({ quizzes: fallback });
  });

  app.get('/api/custom-quizzes/play/:codeOrId', async (req, res) => {
    const store = getStore();
    const clean = String(req.params.codeOrId || '').trim();
    if (!clean) return res.status(404).json({ error: 'Quiz not found.' });
    const upper = clean.toUpperCase();

    let callerUid: string | null = null;
    try {
      const c = await verifyBearerCaller(req);
      callerUid = c?.uid || null;
    } catch {
      callerUid = null;
    }

    const quiz =
      store.customQuizzes[clean] ||
      Object.values(store.customQuizzes).find(
        (q) => q.shareCode.toUpperCase() === upper || q.id === clean,
      );
    if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });
    if (quiz.status !== 'published' && quiz.creatorId !== callerUid) {
      return res.status(404).json({ error: 'Quiz not found.' });
    }

    const questions = Object.values(store.customQuizQuestions[quiz.id] || {}).sort(
      (a, b) => a.order - b.order,
    );
    return res.json({ quiz, questions });
  });

  app.get('/api/custom-quizzes/:quizId/edit', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const quiz = store.customQuizzes[req.params.quizId];
    if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });
    if (quiz.creatorId !== caller.uid && !isCallerAdmin(caller)) {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    const qMap = store.customQuizQuestions[quiz.id] || {};
    const kMap = store.customQuizKeys[quiz.id] || {};
    const questions = Object.values(qMap)
      .map((q) => ({
        ...q,
        correctIndices: kMap[q.questionId]?.correctIndices || [0],
        explanation: kMap[q.questionId]?.explanation || '',
      }))
      .sort((a, b) => a.order - b.order);
    return res.json({ quiz, questions });
  });

  app.post('/api/custom-quizzes', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const input = req.body || {};
    const existing = input.quizId ? store.customQuizzes[String(input.quizId)] : undefined;
    if (existing && existing.creatorId !== caller.uid && !isCallerAdmin(caller)) {
      return res.status(403).json({ error: 'Permission denied.' });
    }

    const now = Date.now();
    const quizId = existing
      ? existing.id
      : `quiz_${caller.uid.slice(0, 8)}_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    const shareCode = String(input.shareCode || existing?.shareCode || `QM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`)
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '');

    const rawQuestions = Array.isArray(input.questions) ? input.questions : [];
    const ownerId = existing?.creatorId || caller.uid;

    const qRecord: Record<string, StoredCustomQuizQuestion> = {};
    const kRecord: Record<string, StoredCustomQuizKey> = {};
    let totalPoints = 0;

    rawQuestions.forEach((rawQ: Record<string, unknown>, idx: number) => {
      const qId = String(rawQ.questionId || rawQ.id || `q_${now.toString(36)}_${idx}`).replace(/[^a-zA-Z0-9_-]/g, '_');
      const type = ['multiple_choice', 'true_false', 'multiple_select', 'image_based'].includes(String(rawQ.type))
        ? (rawQ.type as StoredCustomQuizQuestion['type'])
        : 'multiple_choice';
      const optsRaw = Array.isArray(rawQ.options) ? rawQ.options.map((o) => String(o).trim()).slice(0, 8) : ['', ''];
      const options = type === 'true_false' ? ['True', 'False'] : optsRaw.length >= 2 ? optsRaw : ['', ''];
      const rawCorrect = Array.isArray(rawQ.correctIndices) ? rawQ.correctIndices : [0];
      const correctIndices = Array.from(
        new Set(rawCorrect.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 0 && n < options.length)),
      ).sort((a, b) => a - b);
      const points = Math.min(1000, Math.max(1, Math.round(Number(rawQ.points) || 10)));
      totalPoints += points;

      qRecord[qId] = {
        id: qId,
        questionId: qId,
        quizId,
        creatorId: ownerId,
        order: idx,
        type,
        text: String(rawQ.text || '').trim(),
        options,
        points,
        difficulty: ['easy', 'medium', 'hard'].includes(String(rawQ.difficulty))
          ? (rawQ.difficulty as 'easy' | 'medium' | 'hard')
          : 'medium',
        imageUrl: sanitizeImageUrl(String(rawQ.imageUrl || '')).slice(0, 800),
        updatedAt: now,
      };
      kRecord[qId] = {
        questionId: qId,
        quizId,
        creatorId: ownerId,
        correctIndices: correctIndices.length > 0 ? correctIndices : [0],
        explanation: String(rawQ.explanation || '').trim().slice(0, 1000),
        updatedAt: now,
      };
    });

    const rawSettings = (input.settings && typeof input.settings === 'object' ? input.settings : {}) as Record<string, unknown>;
    const savedQuiz: StoredCustomQuiz = {
      id: quizId,
      creatorId: ownerId,
      creatorName: String(input.creatorName || existing?.creatorName || 'Creator').trim().slice(0, 50) || 'Creator',
      title: String(input.title || 'Untitled Quiz').trim().slice(0, 120),
      description: String(input.description || '').trim().slice(0, 1000),
      coverImageUrl: sanitizeImageUrl(String(input.coverImageUrl || '')).slice(0, 800),
      categoryId: String(input.categoryId || 'general-knowledge'),
      categoryName: String(input.categoryName || 'General Knowledge').slice(0, 60),
      difficulty: ['easy', 'medium', 'hard'].includes(String(input.difficulty))
        ? (input.difficulty as 'easy' | 'medium' | 'hard')
        : 'medium',
      status: input.status === 'published' ? 'published' : 'draft',
      visibility: input.visibility === 'private' ? 'private' : 'public',
      shareCode,
      passingPercentage: Math.min(100, Math.max(0, Math.round(Number(input.passingPercentage) || 60))),
      maxAttempts: Math.min(100, Math.max(0, Math.round(Number(input.maxAttempts) || 0))),
      questionCount: Object.keys(qRecord).length,
      totalPoints,
      settings: {
        shuffleQuestions: Boolean(rawSettings.shuffleQuestions),
        shuffleOptions: Boolean(rawSettings.shuffleOptions),
        timerEnabled: Boolean(rawSettings.timerEnabled ?? true),
        timerMode: rawSettings.timerMode === 'per_question' ? 'per_question' : 'total_quiz',
        timeLimitSeconds: Math.min(14400, Math.max(5, Math.round(Number(rawSettings.timeLimitSeconds) || 300))),
        allowRetakes: Boolean(rawSettings.allowRetakes ?? true),
        showCorrectAnswers: Boolean(rawSettings.showCorrectAnswers ?? true),
        showExplanations: Boolean(rawSettings.showExplanations ?? true),
        enableLeaderboard: Boolean(rawSettings.enableLeaderboard ?? true),
      },
      attemptCount: existing?.attemptCount || 0,
      scorePctSum: existing?.scorePctSum || 0,
      avgScorePct: existing?.avgScorePct || 0,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    store.customQuizzes[quizId] = savedQuiz;
    store.customQuizQuestions[quizId] = qRecord;
    store.customQuizKeys[quizId] = kRecord;
    saveStore();

    return res.json({ quizId, shareCode });
  });

  app.patch('/api/custom-quizzes/:quizId/status', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const quiz = store.customQuizzes[req.params.quizId];
    if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });
    if (quiz.creatorId !== caller.uid && !isCallerAdmin(caller)) {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    quiz.status = req.body?.status === 'published' ? 'published' : 'draft';
    quiz.updatedAt = Date.now();
    saveStore();
    return res.json({ status: quiz.status });
  });

  app.patch('/api/custom-quizzes/:quizId/visibility', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const quiz = store.customQuizzes[req.params.quizId];
    if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });
    if (quiz.creatorId !== caller.uid && !isCallerAdmin(caller)) {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    quiz.visibility = req.body?.visibility === 'private' ? 'private' : 'public';
    quiz.updatedAt = Date.now();
    saveStore();
    return res.json({ visibility: quiz.visibility });
  });

  app.post('/api/custom-quizzes/:quizId/duplicate', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const src = store.customQuizzes[req.params.quizId];
    if (!src) return res.status(404).json({ error: 'Quiz not found.' });
    if (src.creatorId !== caller.uid && !isCallerAdmin(caller)) {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    const now = Date.now();
    const newId = `quiz_${caller.uid.slice(0, 8)}_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const shareCode = `QM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    store.customQuizzes[newId] = {
      ...src,
      id: newId,
      creatorId: caller.uid,
      creatorName: String(req.body?.creatorName || src.creatorName).slice(0, 50),
      title: `${src.title} (Copy)`.slice(0, 120),
      status: 'draft',
      shareCode,
      attemptCount: 0,
      scorePctSum: 0,
      avgScorePct: 0,
      createdAt: now,
      updatedAt: now,
    };

    const srcQs = Object.values(store.customQuizQuestions[src.id] || {});
    const srcKeys = store.customQuizKeys[src.id] || {};
    const newQs: Record<string, StoredCustomQuizQuestion> = {};
    const newKeys: Record<string, StoredCustomQuizKey> = {};

    srcQs.forEach((q, idx) => {
      const qId = `q_${now.toString(36)}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
      newQs[qId] = { ...q, id: qId, questionId: qId, quizId: newId, creatorId: caller.uid, updatedAt: now };
      const k = srcKeys[q.questionId];
      newKeys[qId] = {
        questionId: qId,
        quizId: newId,
        creatorId: caller.uid,
        correctIndices: k ? [...k.correctIndices] : [0],
        explanation: k ? k.explanation : '',
        updatedAt: now,
      };
    });

    store.customQuizQuestions[newId] = newQs;
    store.customQuizKeys[newId] = newKeys;
    saveStore();
    return res.json({ quizId: newId, shareCode });
  });

  app.delete('/api/custom-quizzes/:quizId', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const quiz = store.customQuizzes[req.params.quizId];
    if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });
    if (quiz.creatorId !== caller.uid && !isCallerAdmin(caller)) {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    delete store.customQuizzes[quiz.id];
    delete store.customQuizQuestions[quiz.id];
    delete store.customQuizKeys[quiz.id];
    saveStore();
    return res.json({ deleted: true });
  });

  app.post('/api/custom-quizzes/check-answer', async (req, res) => {
    try {
      const { quizId, questionId, selectedIndices: rawSelected } = req.body || {};
      if (!isValidId(quizId) || typeof questionId !== 'string' || !questionId.trim()) {
        return res.status(400).json({ error: 'Invalid question lookup.' });
      }

      const store = getStore();
      const quizDoc = store.customQuizzes[quizId];
      if (!quizDoc) return res.status(404).json({ error: 'Quiz not found.' });

      if (quizDoc.status !== 'published') {
        let caller: VerifiedCaller | null = null;
        try {
          caller = await verifyBearerCaller(req);
        } catch {
          caller = null;
        }
        if (!caller || (quizDoc.creatorId !== caller.uid && !isCallerAdmin(caller))) {
          return res.status(403).json({ error: 'This quiz is not published yet.' });
        }
      }

      const qRow = store.customQuizQuestions[quizId]?.[questionId];
      if (!qRow) return res.status(404).json({ error: 'Question not found.' });

      const keyDoc = store.customQuizKeys[quizId]?.[questionId];
      const maxOptionCount = Math.max(2, qRow.options.length);

      const correctIndices = Array.from(
        new Set(
          (keyDoc?.correctIndices || [])
            .map((n) => Number(n))
            .filter((n) => Number.isInteger(n) && n >= 0 && n < maxOptionCount),
        ),
      ).sort((a, b) => a - b);

      const selectedArr = Array.isArray(rawSelected)
        ? rawSelected
        : typeof rawSelected === 'number'
          ? [rawSelected]
          : [];
      const selectedIndices = Array.from(
        new Set(
          selectedArr
            .map((n) => Number(n))
            .filter((n) => Number.isInteger(n) && n >= 0 && n < maxOptionCount),
        ),
      ).sort((a, b) => a - b);

      const isCorrect =
        correctIndices.length > 0 &&
        selectedIndices.length === correctIndices.length &&
        selectedIndices.every((val, idx) => val === correctIndices[idx]);

      const showCorrectAnswers = quizDoc.settings.showCorrectAnswers !== false;
      const showExplanations = quizDoc.settings.showExplanations !== false;

      return res.json({
        isCorrect,
        showCorrectAnswers,
        ...(showCorrectAnswers ? { correctIndices } : {}),
        ...(showExplanations ? { explanation: String(keyDoc?.explanation || '') } : {}),
      });
    } catch (err) {
      console.error('POST /api/custom-quizzes/check-answer error:', err);
      return res.status(500).json({ error: 'Could not check your answer.' });
    }
  });

  app.post('/api/custom-quizzes/submit', async (req, res) => {
    try {
      let caller: VerifiedCaller | null = null;
      const authHeader = req.headers.authorization || '';
      if (authHeader.startsWith('Bearer ')) {
        try {
          caller = await verifyBearerCaller(req);
        } catch (err) {
          console.warn('verifyIdToken failed on submit:', err instanceof Error ? err.message : err);
          return res.status(401).json({ error: 'Your session expired. Please sign in again.' });
        }
      }
      const uid = caller?.uid || null;

      const { quizId, answers, durationSec, participantName: bodyName, participantAvatar: bodyAvatar } = req.body || {};
      if (!isValidId(quizId)) {
        return res.status(400).json({ error: 'Invalid quiz identifier.' });
      }
      if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
        return res.status(400).json({ error: 'Invalid answers payload.' });
      }

      const store = getStore();
      const quizDoc = store.customQuizzes[quizId];
      if (!quizDoc) return res.status(404).json({ error: 'Quiz not found.' });
      if (quizDoc.status !== 'published') {
        return res.status(403).json({ error: 'This quiz is not published yet.' });
      }

      const allowRetakes = quizDoc.settings.allowRetakes !== false;
      const maxAttemptsRaw = Number(quizDoc.maxAttempts || 0);
      const effectiveMaxAttempts = !allowRetakes ? 1 : maxAttemptsRaw > 0 ? maxAttemptsRaw : 0;

      if (uid && effectiveMaxAttempts > 0) {
        const previousForQuiz = Object.values(store.customQuizAttempts).filter(
          (a) => a.uid === uid && a.quizId === quizId,
        );
        if (previousForQuiz.length >= effectiveMaxAttempts) {
          return res.status(403).json({
            error: `You have reached the maximum allowed attempts (${effectiveMaxAttempts}) for this quiz.`,
          });
        }
      }

      const questionRows = Object.values(store.customQuizQuestions[quizId] || {}).sort(
        (a, b) => a.order - b.order,
      );
      if (questionRows.length === 0) {
        return res.status(400).json({ error: 'This quiz has no questions yet.' });
      }

      const keyMap = store.customQuizKeys[quizId] || {};
      const answersObj = answers as Record<string, unknown>;
      const showCorrectAnswers = quizDoc.settings.showCorrectAnswers !== false;
      const showExplanations = quizDoc.settings.showExplanations !== false;
      const enableLeaderboard = quizDoc.settings.enableLeaderboard !== false;

      let score = 0;
      let maxScore = 0;
      let correctCount = 0;
      let incorrectCount = 0;
      const questionResultsForDb: Array<{
        questionId: string;
        isCorrect: boolean;
        pointsEarned: number;
        maxPoints: number;
      }> = [];
      const reviewForClient: Array<{
        questionId: string;
        selectedIndices: number[];
        isCorrect: boolean;
        pointsEarned: number;
        maxPoints: number;
        correctIndices?: number[];
        explanation?: string;
      }> = [];

      for (const qRow of questionRows) {
        const qId = qRow.questionId;
        const qPoints = Math.min(1000, Math.max(1, Math.round(Number(qRow.points || 10))));
        maxScore += qPoints;

        const keyDoc = keyMap[qId];
        const correctIndices = Array.from(
          new Set(
            (keyDoc?.correctIndices || [])
              .map((n) => Number(n))
              .filter((n) => Number.isInteger(n) && n >= 0 && n < Math.max(2, qRow.options.length)),
          ),
        ).sort((a, b) => a - b);

        const rawSelected = answersObj[qId];
        const selectedArr = Array.isArray(rawSelected)
          ? rawSelected
          : typeof rawSelected === 'number'
            ? [rawSelected]
            : [];
        const selectedIndices = Array.from(
          new Set(
            selectedArr
              .map((n) => Number(n))
              .filter((n) => Number.isInteger(n) && n >= 0 && n < Math.max(2, qRow.options.length)),
          ),
        ).sort((a, b) => a - b);

        const isCorrect =
          correctIndices.length > 0 &&
          selectedIndices.length === correctIndices.length &&
          selectedIndices.every((val, idx) => val === correctIndices[idx]);

        const pointsEarned = isCorrect ? qPoints : 0;
        if (isCorrect) {
          score += pointsEarned;
          correctCount += 1;
        } else {
          incorrectCount += 1;
        }

        questionResultsForDb.push({ questionId: qId, isCorrect, pointsEarned, maxPoints: qPoints });
        const reviewItem: {
          questionId: string;
          selectedIndices: number[];
          isCorrect: boolean;
          pointsEarned: number;
          maxPoints: number;
          correctIndices?: number[];
          explanation?: string;
        } = {
          questionId: qId,
          selectedIndices,
          isCorrect,
          pointsEarned,
          maxPoints: qPoints,
        };
        if (showCorrectAnswers) reviewItem.correctIndices = correctIndices;
        if (showExplanations) reviewItem.explanation = String(keyDoc?.explanation || '');
        reviewForClient.push(reviewItem);
      }

      const safeMaxScore = Math.max(1, maxScore);
      const percentage = Math.min(100, Math.max(0, Math.round((score / safeMaxScore) * 100)));
      const passingPercentage = Math.min(100, Math.max(0, Math.round(Number(quizDoc.passingPercentage || 60))));
      const passed = percentage >= passingPercentage;
      const clampedDuration = Math.max(1, Math.min(28800, Math.round(Number(durationSec) || 10)));

      if (!caller || !uid) {
        return res.json({
          attemptId: `guest_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
          score,
          maxScore: safeMaxScore,
          correctCount,
          incorrectCount,
          totalQuestions: questionRows.length,
          percentage,
          passed,
          passingPercentage,
          durationSec: clampedDuration,
          showCorrectAnswers,
          showExplanations,
          review: reviewForClient,
          guestUnsaved: true,
        });
      }

      const userDoc = ensureUserRecord(caller);
      const participantName = String(userDoc.username || bodyName || 'Participant').slice(0, 50);
      const participantAvatar = String(userDoc.avatarUrl || bodyAvatar || '').slice(0, 500);
      const now = Date.now();
      const attemptId = `cqa_${uid.slice(0, 12)}_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

      store.customQuizAttempts[attemptId] = {
        id: attemptId,
        uid,
        participantName,
        participantAvatar,
        quizId,
        quizTitle: quizDoc.title,
        creatorId: quizDoc.creatorId,
        score,
        maxScore: safeMaxScore,
        correctCount,
        incorrectCount,
        totalQuestions: questionRows.length,
        percentage,
        passed,
        durationSec: clampedDuration,
        leaderboardEnabled: enableLeaderboard,
        questionResults: questionResultsForDb,
        completedAt: now,
      };

      quizDoc.attemptCount += 1;
      quizDoc.scorePctSum += percentage;
      quizDoc.avgScorePct = Math.min(100, Math.max(0, Math.round(quizDoc.scorePctSum / quizDoc.attemptCount)));
      quizDoc.updatedAt = now;
      saveStore();

      return res.json({
        attemptId,
        score,
        maxScore: safeMaxScore,
        correctCount,
        incorrectCount,
        totalQuestions: questionRows.length,
        percentage,
        passed,
        passingPercentage,
        durationSec: clampedDuration,
        showCorrectAnswers,
        showExplanations,
        review: reviewForClient,
      });
    } catch (err) {
      console.error('POST /api/custom-quizzes/submit error:', err);
      return res.status(500).json({ error: 'Could not grade and save your quiz submission.' });
    }
  });

  app.get('/api/custom-quizzes/:quizId/my-attempts', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const list = Object.values(store.customQuizAttempts)
      .filter((a) => a.quizId === req.params.quizId && a.uid === caller.uid)
      .sort((a, b) => b.completedAt - a.completedAt);
    return res.json({ attempts: list });
  });

  app.get('/api/custom-quizzes/:quizId/leaderboard', (req, res) => {
    const store = getStore();
    const rows = Object.values(store.customQuizAttempts).filter(
      (a) => a.quizId === req.params.quizId && a.leaderboardEnabled,
    );
    const bestByUid = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      const prev = bestByUid.get(row.uid);
      if (!prev || row.score > prev.score || (row.score === prev.score && row.durationSec < prev.durationSec)) {
        bestByUid.set(row.uid, row);
      }
    }
    const leaderboard = Array.from(bestByUid.values())
      .sort((a, b) => b.score - a.score || a.durationSec - b.durationSec)
      .slice(0, 25);
    return res.json({ leaderboard });
  });

  app.get('/api/custom-quizzes/:quizId/analytics', async (req, res) => {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return;
    const store = getStore();
    const quiz = store.customQuizzes[req.params.quizId];
    if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });
    if (quiz.creatorId !== caller.uid && !isCallerAdmin(caller)) {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    const attempts = Object.values(store.customQuizAttempts)
      .filter((a) => a.quizId === quiz.id)
      .sort((a, b) => b.completedAt - a.completedAt);
    return res.json({ attempts });
  });

  // --------------------------------------------------------------------------
  // ADMIN ROUTES
  // --------------------------------------------------------------------------
  async function requireAdminCaller(req: express.Request, res: express.Response): Promise<VerifiedCaller | null> {
    const caller = await requireAuthenticatedUser(req, res);
    if (!caller) return null;
    ensureUserRecord(caller);
    if (!isCallerAdmin(caller)) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return null;
    }
    return caller;
  }

  app.get('/api/admin/categories', async (req, res) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;
    const store = getStore();
    const categories = Object.values(store.categories).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
    return res.json({ categories });
  });

  app.post('/api/admin/categories', async (req, res) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;
    const store = getStore();
    const cat = req.body || {};
    const slug = String(cat.slug || '')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    const id = String(cat.id || slug || `cat-${Date.now().toString(36)}`);
    const now = Date.now();
    store.categories[id] = {
      id,
      name: String(cat.name || '').trim().slice(0, 60),
      slug: slug.slice(0, 60),
      description: String(cat.description || '').trim().slice(0, 220),
      icon: String(cat.icon || 'BookOpen').trim().slice(0, 40) || 'BookOpen',
      color: String(cat.color || '#34D399').trim().slice(0, 30) || '#34D399',
      active: Boolean(cat.active),
      order: Math.max(0, Math.min(1000, Math.round(Number(cat.order) || 1))),
      createdAt: store.categories[id]?.createdAt || now,
      updatedAt: now,
    };
    saveStore();
    return res.json({ id });
  });

  app.delete('/api/admin/categories/:id', async (req, res) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;
    const store = getStore();
    delete store.categories[req.params.id];
    saveStore();
    return res.json({ deleted: true });
  });

  app.put('/api/admin/game-config', async (req, res) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;
    const store = getStore();
    const cfg = req.body || {};
    store.gameConfig = {
      classicQuestionCount: Math.max(5, Math.min(50, Math.round(Number(cfg.classicQuestionCount) || 20))),
      classicSecondsPerQuestion: Math.max(5, Math.min(120, Math.round(Number(cfg.classicSecondsPerQuestion) || 20))),
      blitzDurationSeconds: Math.max(15, Math.min(300, Math.round(Number(cfg.blitzDurationSeconds) || 60))),
      masteryQuestionCount: Math.max(5, Math.min(50, Math.round(Number(cfg.masteryQuestionCount) || 30))),
      survivalLives: Math.max(1, Math.min(10, Math.round(Number(cfg.survivalLives) || 3))),
      dailyQuestionCount: Math.max(5, Math.min(20, Math.round(Number(cfg.dailyQuestionCount) || 10))),
    };
    saveStore();
    return res.json({ config: store.gameConfig });
  });

  app.get('/api/admin/questions', async (req, res) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;
    const store = getStore();
    const questions = Object.values(store.questions).map((q) => {
      const k = store.questionKeys[q.id];
      return {
        ...q,
        correctIndex: k?.correctIndex ?? 0,
        explanation: k?.explanation ?? '',
      };
    });
    return res.json({ questions });
  });

  app.post('/api/admin/questions', async (req, res) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;
    const store = getStore();
    const payload = req.body || {};
    const id = String(payload.id || `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
    const cleanText = String(payload.text || '').trim().slice(0, 500);
    const rawOpts = Array.isArray(payload.options) ? payload.options : ['', '', '', ''];
    const cleanOptions = [0, 1, 2, 3].map((i) => String(rawOpts[i] || '').trim().slice(0, 200)) as [
      string,
      string,
      string,
      string,
    ];
    const now = Date.now();
    store.questions[id] = {
      id,
      text: cleanText,
      options: cleanOptions,
      categoryId: String(payload.categoryId || 'science'),
      difficulty: ['easy', 'medium', 'hard'].includes(String(payload.difficulty)) ? payload.difficulty : 'medium',
      points: Math.max(10, Math.min(500, Math.round(Number(payload.points) || 100))),
      imageUrl: sanitizeImageUrl(String(payload.imageUrl || '')).slice(0, 600),
      active: payload.active !== false,
      promptHash: hashPrompt(cleanText),
      createdBy: store.questions[id]?.createdBy || caller.uid,
      createdAt: store.questions[id]?.createdAt || now,
      updatedAt: now,
    };
    store.questionKeys[id] = {
      questionId: id,
      correctIndex: Math.max(0, Math.min(3, Math.round(Number(payload.correctIndex) || 0))),
      explanation: String(payload.explanation || '').trim().slice(0, 500),
      updatedAt: now,
    };
    saveStore();
    return res.json({ id });
  });

  app.delete('/api/admin/questions/:id', async (req, res) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;
    const store = getStore();
    delete store.questions[req.params.id];
    delete store.questionKeys[req.params.id];
    saveStore();
    return res.json({ deleted: true });
  });

  app.post('/api/admin/seed-vault', async (req, res) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;
    const store = getStore();
    const result = seedStarterVaultIntoStore(store, caller.uid);
    saveStore();
    return res.json(result);
  });

  app.get('/api/admin/users', async (req, res) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;
    const store = getStore();
    const users = Object.values(store.users)
      .map(toPublicProfile)
      .sort((a, b) => (b.totalPoints || 0) - (a.totalPoints || 0))
      .slice(0, 150);
    return res.json({ users });
  });

  app.get('/api/admin/sessions', async (req, res) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;
    const store = getStore();
    const sessions = Object.values(store.gameSessions)
      .sort((a, b) => b.completedAt - a.completedAt)
      .slice(0, 150);
    return res.json({ sessions });
  });

  app.get('/api/admin/custom-quizzes', async (req, res) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;
    const store = getStore();
    const quizzes = Object.values(store.customQuizzes)
      .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt))
      .slice(0, 250);
    return res.json({ quizzes });
  });

  app.post('/api/admin/users/:uid/role', async (req, res) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;
    const store = getStore();
    const target = store.users[req.params.uid];
    if (!target) return res.status(404).json({ error: 'User not found.' });
    target.role = req.body?.makeAdmin ? 'admin' : 'player';
    target.updatedAt = Date.now();
    saveStore();
    return res.json({ role: target.role });
  });

  // --------------------------------------------------------------------------
  // GUEST MODE SERVER-AUTHORITATIVE ENDPOINTS (zero answer exposure)
  // --------------------------------------------------------------------------
  app.get('/api/guest/categories', (_req, res) => {
    res.json({ categories: DEFAULT_CATEGORIES });
  });

  app.post('/api/guest/start', (req, res) => {
    pruneGuestSessions();
    const { mode = 'classic', categoryId = 'overall', count } = req.body || {};
    const targetCount =
      mode === 'daily'
        ? 10
        : mode === 'classic'
          ? Number(count) || 20
          : mode === 'mastery'
            ? Number(count) || 30
            : mode === 'blitz' || mode === 'survival'
              ? 40
              : 15;
    const questions = pickVaultQuestions(
      String(categoryId || 'overall'),
      Math.min(80, Math.max(5, targetCount)),
      mode === 'daily' ? `daily-${getDateKey()}` : undefined,
      mode === 'blitz' || mode === 'survival',
    );
    const sessionId = `guest_${crypto.randomBytes(8).toString('hex')}`;
    guestSessions.set(sessionId, {
      id: sessionId,
      mode: String(mode),
      categoryId: String(categoryId || 'overall'),
      questions,
      answers: new Map(),
      createdAt: Date.now(),
    });
    res.json({
      sessionId,
      questions: questions.map(stripQuestionSecret),
    });
  });

  app.post('/api/guest/answer', (req, res) => {
    const { sessionId, questionId, selectedIndex, elapsedMs } = req.body || {};
    const session = typeof sessionId === 'string' ? guestSessions.get(sessionId) : undefined;
    if (!session) return res.status(404).json({ error: 'Guest session expired. Start a new round.' });

    const q = session.questions.find((item) => item.id === questionId);
    if (!q) return res.status(404).json({ error: 'Question not in session.' });

    const existing = session.answers.get(q.id);
    if (existing) {
      return res.json({
        isCorrect: existing.isCorrect,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        pointsAwarded: existing.pointsAwarded,
        basePoints: q.points,
        lockedChoice: existing.selectedIndex,
      });
    }

    const choice = typeof selectedIndex === 'number' ? selectedIndex : -1;
    const isCorrect = choice === q.correctIndex;
    const clampedMs = typeof elapsedMs === 'number' ? Math.max(0, Math.min(60000, elapsedMs)) : 10000;
    const speedBonus =
      isCorrect && (session.mode === 'blitz' || session.mode === 'classic' || session.mode === 'daily')
        ? Math.max(0, Math.round(((15000 - Math.min(15000, clampedMs)) / 15000) * 50))
        : 0;
    const pointsAwarded = isCorrect ? q.points + speedBonus : 0;

    session.answers.set(q.id, { selectedIndex: choice, isCorrect, pointsAwarded });
    return res.json({
      isCorrect,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      pointsAwarded,
      basePoints: q.points,
      lockedChoice: choice,
    });
  });

  app.post('/api/guest/finish', (req, res) => {
    const { sessionId, durationSec } = req.body || {};
    const session = typeof sessionId === 'string' ? guestSessions.get(sessionId) : undefined;
    if (!session) return res.status(404).json({ error: 'Guest session not found.' });

    let correctCount = 0;
    let incorrectCount = 0;
    let score = 0;
    for (const ans of session.answers.values()) {
      if (ans.isCorrect) {
        correctCount += 1;
        score += ans.pointsAwarded;
      } else {
        incorrectCount += 1;
      }
    }
    const totalQuestions = Math.max(1, correctCount + incorrectCount);
    const accuracy = Math.round((correctCount / totalQuestions) * 100);
    const xpEarned = Math.round(score * 0.2 + correctCount * 15);
    guestSessions.delete(sessionId);

    return res.json({
      sessionId,
      score,
      correctCount,
      incorrectCount,
      totalQuestions,
      accuracy,
      durationSec: Math.max(1, Math.round(Number(durationSec) || 10)),
      xpEarned,
      guestUnsaved: true,
    });
  });

  // --------------------------------------------------------------------------
  // WEBSOCKET SERVER FOR "PLAY WITH FRIENDS"
  // --------------------------------------------------------------------------
  const wss = new WebSocketServer({ server, path: '/ws/rooms' });

  wss.on('connection', (ws) => {
    const clientId = crypto.randomBytes(6).toString('hex');
    let joinedRoomCode: string | null = null;

    ws.send(JSON.stringify({ type: 'connected', clientId }));

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'room:create') {
          const code = generateRoomCode();
          const categoryId = String(msg.categoryId || 'overall');
          const catObj = DEFAULT_CATEGORIES.find((c) => c.id === categoryId);
          const questionCount = Math.min(20, Math.max(5, Number(msg.questionCount) || 10));
          const secondsPerQuestion = Math.min(30, Math.max(8, Number(msg.secondsPerQuestion) || 15));
          const username = String(msg.username || 'Host').trim().slice(0, 32) || 'Host';
          const avatarUrl = String(msg.avatarUrl || '').slice(0, 500);
          const uid = typeof msg.uid === 'string' && isValidId(msg.uid) ? msg.uid : null;

          const room: LiveRoom = {
            code,
            hostClientId: clientId,
            categoryId,
            categoryName: catObj ? catObj.name : 'All Categories Mix',
            questionCount,
            secondsPerQuestion,
            phase: 'LOBBY',
            players: new Map(),
            questions: [],
            currentIndex: 0,
            questionStartedAt: 0,
            questionEndsAt: 0,
            matchStartedAt: 0,
            timer: null,
            createdAt: Date.now(),
          };
          room.players.set(clientId, {
            clientId,
            uid,
            username,
            avatarUrl,
            ready: true,
            score: 0,
            correctCount: 0,
            streak: 0,
            answeredThisRound: false,
            lastChoice: null,
            lastDelta: 0,
            ws,
          });
          liveRooms.set(code, room);
          joinedRoomCode = code;
          broadcastRoom(room, 'room:state');
          return;
        }

        if (msg.type === 'room:join') {
          const code = String(msg.code || '').trim().toUpperCase();
          const room = liveRooms.get(code);
          if (!room) {
            ws.send(JSON.stringify({ type: 'room:error', message: `Room "${code}" not found. Check the 6-character code.` }));
            return;
          }
          if (room.phase !== 'LOBBY') {
            ws.send(JSON.stringify({ type: 'room:error', message: 'This match has already started.' }));
            return;
          }
          if (room.players.size >= 12) {
            ws.send(JSON.stringify({ type: 'room:error', message: 'Room is full (max 12 players).' }));
            return;
          }
          const username = String(msg.username || 'Player').trim().slice(0, 32) || 'Player';
          const avatarUrl = String(msg.avatarUrl || '').slice(0, 500);
          const uid = typeof msg.uid === 'string' && isValidId(msg.uid) ? msg.uid : null;

          if (!room.players.has(clientId)) {
            room.players.set(clientId, {
              clientId,
              uid,
              username,
              avatarUrl,
              ready: false,
              score: 0,
              correctCount: 0,
              streak: 0,
              answeredThisRound: false,
              lastChoice: null,
              lastDelta: 0,
              ws,
            });
          }
          joinedRoomCode = code;
          broadcastRoom(room, 'room:state');
          return;
        }

        if (!joinedRoomCode) return;
        const room = liveRooms.get(joinedRoomCode);
        if (!room) return;
        const player = room.players.get(clientId);
        if (!player) return;

        if (msg.type === 'room:ready' && room.phase === 'LOBBY') {
          player.ready = Boolean(msg.ready);
          broadcastRoom(room, 'room:state');
          return;
        }

        if (msg.type === 'room:start' && room.phase === 'LOBBY' && room.hostClientId === clientId) {
          room.questions = pickVaultQuestions(room.categoryId, room.questionCount);
          room.matchStartedAt = Date.now();
          for (const p of room.players.values()) {
            p.score = 0;
            p.correctCount = 0;
            p.streak = 0;
          }
          startRoomQuestion(room, 0);
          return;
        }

        if (msg.type === 'room:answer' && room.phase === 'QUESTION') {
          if (player.answeredThisRound) return;
          const choice = Number(msg.selectedIndex);
          if (!Number.isInteger(choice) || choice < 0 || choice > 3) return;
          const currentQ = room.questions[room.currentIndex];
          if (!currentQ) return;

          player.answeredThisRound = true;
          player.lastChoice = choice;
          const isCorrect = choice === currentQ.correctIndex;
          if (isCorrect) {
            const elapsed = Math.max(0, Date.now() - room.questionStartedAt);
            const totalMs = room.secondsPerQuestion * 1000;
            const speedBonus = Math.round(Math.max(0, (totalMs - elapsed) / totalMs) * 75);
            const streakBonus = Math.min(50, player.streak * 15);
            const delta = currentQ.points + speedBonus + streakBonus;
            player.score += delta;
            player.correctCount += 1;
            player.streak += 1;
            player.lastDelta = delta;
          } else {
            player.streak = 0;
            player.lastDelta = 0;
          }

          broadcastRoom(room, 'room:player_answered', { answeredClientId: clientId });

          const everyoneAnswered = Array.from(room.players.values()).every((p) => p.answeredThisRound);
          if (everyoneAnswered) {
            revealRoomQuestion(room);
          }
          return;
        }

        if (msg.type === 'room:next' && room.phase === 'REVEAL' && room.hostClientId === clientId) {
          startRoomQuestion(room, room.currentIndex + 1);
          return;
        }

        if (msg.type === 'room:restart' && room.phase === 'PODIUM' && room.hostClientId === clientId) {
          clearRoomTimer(room);
          room.phase = 'LOBBY';
          room.questions = [];
          room.currentIndex = 0;
          for (const p of room.players.values()) {
            p.score = 0;
            p.correctCount = 0;
            p.streak = 0;
            p.ready = p.clientId === room.hostClientId;
          }
          broadcastRoom(room, 'room:state');
        }
      } catch {
        // Ignore malformed WS payloads
      }
    });

    ws.on('close', () => {
      if (!joinedRoomCode) return;
      const room = liveRooms.get(joinedRoomCode);
      if (!room) return;
      room.players.delete(clientId);
      if (room.players.size === 0) {
        clearRoomTimer(room);
        liveRooms.delete(joinedRoomCode);
        return;
      }
      if (room.hostClientId === clientId) {
        const nextHost = room.players.values().next().value;
        if (nextHost) {
          room.hostClientId = nextHost.clientId;
          nextHost.ready = true;
        }
      }
      broadcastRoom(room, 'room:state');
    });
  });

  // --------------------------------------------------------------------------
  // VITE MIDDLEWARE (DEV) OR STATIC DIST (PROD / RENDER)
  // --------------------------------------------------------------------------
  const isRender = Boolean(
    process.env.RENDER || process.env.RENDER_SERVICE_ID || process.env.RENDER_EXTERNAL_URL,
  );
  const isProd = process.env.NODE_ENV === 'production' || isRender;
  const distDir = path.resolve(__dirname, 'dist');
  const indexHtmlPath = path.join(distDir, 'index.html');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    if (!fs.existsSync(indexHtmlPath)) {
      console.log('dist/index.html missing in production — running Vite build...');
      const { build } = await import('vite');
      await build({ root: __dirname });
    }
    app.use(express.static(distDir, { index: 'index.html' }));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'API route not found.' });
      }
      return res.sendFile(indexHtmlPath);
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`QuizMaster server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start QuizMaster server:', err);
  process.exit(1);
});
