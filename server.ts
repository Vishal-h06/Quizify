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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase applet config (non-secret client identifiers used for Firestore REST path)
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = fs.existsSync(firebaseConfigPath)
  ? JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'))
  : { projectId: '', firestoreDatabaseId: '(default)' };

const PROJECT_ID: string = firebaseConfig.projectId || '';
const DATABASE_ID: string = firebaseConfig.firestoreDatabaseId || '(default)';

const MATCH_HMAC_KEY = process.env.QUIZMASTER_MATCH_SECRET || crypto.randomBytes(32).toString('hex');

const adminAuthApp =
  PROJECT_ID && PROJECT_ID !== 'remixed-project-id'
    ? getApps().length
      ? getApps()[0]
      : initializeApp({ projectId: PROJECT_ID })
    : null;

interface VerifiedCaller {
  uid: string;
  email: string;
  idToken: string;
}

async function requireVerifiedUser(req: express.Request, res: express.Response): Promise<VerifiedCaller | null> {
  if (!adminAuthApp) {
    res.status(503).json({ error: 'Authentication service is not configured.' });
    return null;
  }
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    res.status(401).json({ error: 'Sign in required to save progress or submit quizzes.' });
    return null;
  }
  const idToken = match[1].trim();
  try {
    const decoded = await getAuth(adminAuthApp).verifyIdToken(idToken);
    if (!decoded?.uid || !isValidId(decoded.uid)) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return null;
    }
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Please verify your email address before continuing.' });
      return null;
    }
    return {
      uid: decoded.uid,
      email: typeof decoded.email === 'string' ? decoded.email : '',
      idToken,
    };
  } catch (err) {
    console.warn('verifyIdToken failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
    return null;
  }
}

const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function isValidId(val: unknown): val is string {
  return typeof val === 'string' && ID_REGEX.test(val);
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

// ============================================================================
// FIRESTORE REST HELPERS
// ============================================================================
function firestoreBaseUrl(): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/${encodeURIComponent(DATABASE_ID)}`;
}

function docName(docPath: string): string {
  return `projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents/${docPath}`;
}

type FsValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { timestampValue: string }
  | { arrayValue: { values?: FsValue[] } }
  | { mapValue: { fields?: Record<string, FsValue> } };

function toFsValue(val: unknown): FsValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFsValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FsValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = toFsValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFsValue(v: FsValue | undefined): unknown {
  if (!v) return undefined;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map((x) => fromFsValue(x));
  if ('mapValue' in v) {
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(v.mapValue.fields || {})) {
      out[k] = fromFsValue(fv);
    }
    return out;
  }
  return undefined;
}

function parseFsDoc(doc: { name?: string; fields?: Record<string, FsValue> } | null | undefined): Record<string, unknown> | null {
  if (!doc || !doc.fields) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    out[k] = fromFsValue(v);
  }
  return out;
}

function toFsFields(obj: Record<string, unknown>): Record<string, FsValue> {
  const fields: Record<string, FsValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = toFsValue(v);
  }
  return fields;
}

async function fsGetDoc(docPath: string, idToken?: string): Promise<Record<string, unknown> | null> {
  const res = await fetch(`${firestoreBaseUrl()}/documents/${docPath}`, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : undefined,
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore GET ${docPath} failed (${res.status}): ${text}`);
  }
  const data = await res.json();
  return parseFsDoc(data);
}

async function fsBatchGet(docPaths: string[], idToken?: string): Promise<Map<string, Record<string, unknown>>> {
  const result = new Map<string, Record<string, unknown>>();
  if (!docPaths.length) return result;
  const uniquePaths = Array.from(new Set(docPaths));
  const chunkSize = 80;
  for (let i = 0; i < uniquePaths.length; i += chunkSize) {
    const chunk = uniquePaths.slice(i, i + chunkSize);
    const res = await fetch(`${firestoreBaseUrl()}/documents:batchGet`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({
        documents: chunk.map((p) => docName(p)),
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Firestore batchGet failed (${res.status}): ${text}`);
    }
    const items = (await res.json()) as Array<{ found?: { name: string; fields?: Record<string, FsValue> } }>;
    for (const item of items) {
      if (item.found?.name) {
        const prefix = `projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents/`;
        const rel = item.found.name.startsWith(prefix) ? item.found.name.slice(prefix.length) : item.found.name;
        const parsed = parseFsDoc(item.found);
        if (parsed) result.set(rel, parsed);
      }
    }
  }
  return result;
}

async function fsCommit(writes: unknown[], idToken?: string): Promise<void> {
  const res = await fetch(`${firestoreBaseUrl()}/documents:commit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({ writes }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore commit failed (${res.status}): ${text}`);
  }
}

async function fsListCollection(
  collectionPath: string,
  idToken?: string,
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const out: Array<{ id: string; data: Record<string, unknown> }> = [];
  let pageToken = '';
  const prefix = `projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents/${collectionPath}/`;
  for (let page = 0; page < 10; page += 1) {
    const qs = new URLSearchParams({ pageSize: '300' });
    if (pageToken) qs.set('pageToken', pageToken);
    const res = await fetch(`${firestoreBaseUrl()}/documents/${collectionPath}?${qs.toString()}`, {
      headers: idToken ? { Authorization: `Bearer ${idToken}` } : undefined,
    });
    if (res.status === 404) break;
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Firestore LIST ${collectionPath} failed (${res.status}): ${text}`);
    }
    const body = (await res.json()) as {
      documents?: Array<{ name: string; fields?: Record<string, FsValue> }>;
      nextPageToken?: string;
    };
    for (const rawDoc of body.documents || []) {
      const parsed = parseFsDoc(rawDoc);
      if (parsed && rawDoc.name) {
        const id = rawDoc.name.startsWith(prefix)
          ? rawDoc.name.slice(prefix.length)
          : rawDoc.name.split('/').pop() || '';
        out.push({ id, data: parsed });
      }
    }
    if (!body.nextPageToken) break;
    pageToken = body.nextPageToken;
  }
  return out;
}

async function fsRunQuery(
  structuredQuery: Record<string, unknown>,
  idToken?: string,
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const res = await fetch(`${firestoreBaseUrl()}/documents:runQuery`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({ structuredQuery }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore runQuery failed (${res.status}): ${text}`);
  }
  const rows = (await res.json()) as Array<{ document?: { name: string; fields?: Record<string, FsValue> } }>;
  const out: Array<{ id: string; data: Record<string, unknown> }> = [];
  for (const row of rows) {
    if (row.document?.name) {
      const parsed = parseFsDoc(row.document);
      if (parsed) {
        const id = row.document.name.split('/').pop() || '';
        out.push({ id, data: parsed });
      }
    }
  }
  return out;
}

// ============================================================================
// BADGE EVALUATION ENGINE
// ============================================================================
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
  const pool =
    categoryId === 'overall' || categoryId === 'all' || !categoryId
      ? [...TRIVIA_VAULT]
      : TRIVIA_VAULT.filter((q) => q.categoryId === categoryId);

  const source = pool.length > 0 ? [...pool] : [...TRIVIA_VAULT];

  // Deterministic shuffle for daily challenge, random shuffle otherwise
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
    for (let i = source.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [source[i], source[j]] = [source[j], source[i]];
    }
  } else {
    for (let i = source.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [source[i], source[j]] = [source[j], source[i]];
    }
  }

  // Only supplement with extra categories when explicitly allowed (e.g., Blitz/Survival endurance)
  if (allowSupplement && source.length < count && categoryId !== 'overall' && categoryId !== 'all') {
    const extras = TRIVIA_VAULT.filter((q) => q.categoryId !== categoryId);
    for (let i = extras.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [extras[i], extras[j]] = [extras[j], extras[i]];
    }
    return [...source, ...extras].slice(0, count);
  }
  return source.slice(0, Math.min(count, source.length));
}

function stripQuestionSecret(q: VaultQuestion) {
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
    question: room.phase === 'QUESTION' || room.phase === 'REVEAL' ? (currentQ ? stripQuestionSecret(currentQ) : null) : null,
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

// ============================================================================
// EXPRESS APPLICATION
// ============================================================================
async function startServer() {
  const app = express();
  const server = http.createServer(app);
  app.use(express.json({ limit: '512kb' }));

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'quizmaster', firebaseConfigured: Boolean(PROJECT_ID && PROJECT_ID !== 'remixed-project-id') });
  });

  app.get('/healthz', (_req, res) => {
    res.status(200).send('ok');
  });

  // Starter seed vault
  app.get('/api/seed-vault', async (_req, res) => {
    try {
      return res.json({ categories: DEFAULT_CATEGORIES, questions: TRIVIA_VAULT });
    } catch (err) {
      console.error('seed-vault error:', err);
      return res.status(500).json({ error: 'Could not load starter vault.' });
    }
  });

  // --------------------------------------------------------------------------
  // SERVER-VERIFIED ANSWER LOCK & CHECK
  // --------------------------------------------------------------------------
  app.post('/api/game/answer', async (req, res) => {
    try {
      const caller = await requireVerifiedUser(req, res);
      if (!caller) return;
      const uid = caller.uid;

      const { sessionId, questionId, selectedIndex, elapsedMs, mode } = req.body || {};
      if (!isValidId(sessionId) || !isValidId(questionId)) {
        return res.status(400).json({ error: 'Invalid session or question identifier.' });
      }
      if (typeof selectedIndex !== 'number' || !Number.isInteger(selectedIndex) || selectedIndex < -1 || selectedIndex > 3) {
        return res.status(400).json({ error: 'Invalid answer selection.' });
      }

      const lockId = `${uid}_${sessionId}_${questionId}`;
      const unlockId = `${uid}_${questionId}`;

      // Check if already answered in this session (prevents double-submission)
      const existingLock = await fsGetDoc(`answerLocks/${lockId}`, caller.idToken);
      if (!existingLock) {
        // Check if unlock doc already exists to use update vs create
        const existingUnlock = await fsGetDoc(`userAnswerUnlocks/${unlockId}`, caller.idToken);
        const writes: unknown[] = [
          {
            update: {
              name: docName(`answerLocks/${lockId}`),
              fields: toFsFields({
                uid,
                sessionId,
                questionId,
                selectedIndex,
              }),
            },
            currentDocument: { exists: false },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
          },
          existingUnlock
            ? {
                update: {
                  name: docName(`userAnswerUnlocks/${unlockId}`),
                  fields: toFsFields({
                    uid,
                    questionId,
                    lastSessionId: sessionId,
                  }),
                },
                updateMask: { fieldPaths: ['uid', 'questionId', 'lastSessionId'] },
                updateTransforms: [{ fieldPath: 'unlockedAt', setToServerValue: 'REQUEST_TIME' }],
              }
            : {
                update: {
                  name: docName(`userAnswerUnlocks/${unlockId}`),
                  fields: toFsFields({
                    uid,
                    questionId,
                    lastSessionId: sessionId,
                  }),
                },
                currentDocument: { exists: false },
                updateTransforms: [{ fieldPath: 'unlockedAt', setToServerValue: 'REQUEST_TIME' }],
              },
        ];

        await fsCommit(writes, caller.idToken);
      }

      // Now read question + isolated answer key
      const docs = await fsBatchGet([`questions/${questionId}`, `questionKeys/${questionId}`], caller.idToken);
      const qDoc = docs.get(`questions/${questionId}`);
      const keyDoc = docs.get(`questionKeys/${questionId}`);
      if (!qDoc || !keyDoc) {
        return res.status(404).json({ error: 'Question answer key not found.' });
      }

      const finalChoice = existingLock ? Number(existingLock.selectedIndex) : selectedIndex;
      const correctIndex = Number(keyDoc.correctIndex);
      const explanation = String(keyDoc.explanation || '');
      const basePoints = Math.min(500, Math.max(10, Number(qDoc.points || 100)));
      const isCorrect = finalChoice === correctIndex;

      let pointsAwarded = 0;
      if (isCorrect) {
        const clampedMs = typeof elapsedMs === 'number' ? Math.max(0, Math.min(60000, elapsedMs)) : 10000;
        const speedBonus = mode === 'blitz' || mode === 'classic' || mode === 'daily'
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

  // --------------------------------------------------------------------------
  // SERVER-VERIFIED GAME FINISH (commits session, stats, streaks, badges, leaderboard)
  // --------------------------------------------------------------------------
  app.post('/api/game/finish', async (req, res) => {
    try {
      const caller = await requireVerifiedUser(req, res);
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

      const todayKey = getDateKey();

      // Batch fetch all answerLocks, questions, questionKeys, user profile, userStats, and dailyAttempt
      const fetchPaths = [
        `users/${uid}`,
        `userStats/${uid}`,
        ...(mode === 'daily' ? [`dailyAttempts/${uid}_${todayKey}`] : []),
        ...cleanQuestionIds.map((qid) => `answerLocks/${uid}_${sessionId}_${qid}`),
        ...cleanQuestionIds.map((qid) => `questions/${qid}`),
        ...cleanQuestionIds.map((qid) => `questionKeys/${qid}`),
      ];
      const docs = await fsBatchGet(fetchPaths, caller.idToken);
      if (mode === 'daily' && docs.has(`dailyAttempts/${uid}_${todayKey}`)) {
        return res.status(409).json({
          error: "You have already completed Today's Challenge! Come back tomorrow for a new set.",
        });
      }

      const userDoc = docs.get(`users/${uid}`);
      const statsDoc = docs.get(`userStats/${uid}`);

      let correctCount = 0;
      let incorrectCount = 0;
      let baseScore = 0;
      const catPlayed: Record<string, number> = { ...((statsDoc?.categoryPlayed as Record<string, number>) || {}) };
      const catCorrect: Record<string, number> = { ...((statsDoc?.categoryCorrect as Record<string, number>) || {}) };
      const masteryBest: Record<string, number> = { ...((statsDoc?.masteryBest as Record<string, number>) || {}) };

      for (const qid of cleanQuestionIds) {
        const lock = docs.get(`answerLocks/${uid}_${sessionId}_${qid}`);
        const q = docs.get(`questions/${qid}`);
        const key = docs.get(`questionKeys/${qid}`);
        if (!lock || !q || !key) continue;

        const qCat = String(q.categoryId || categoryId || 'overall');
        catPlayed[qCat] = (Number(catPlayed[qCat]) || 0) + 1;

        if (Number(lock.selectedIndex) === Number(key.correctIndex)) {
          correctCount += 1;
          baseScore += Math.min(500, Math.max(10, Number(q.points || 100)));
          catCorrect[qCat] = (Number(catCorrect[qCat]) || 0) + 1;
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
        masteryBest[categoryId] = Math.max(Number(masteryBest[categoryId]) || 0, finalScore);
      }

      // Compute streak & streak freeze logic
      const weekKey = getISOWeekKey();
      const prevDate = String(userDoc?.lastPlayedDate || '');
      let currentStreak = Number(userDoc?.currentStreak || 0);
      let bestStreak = Number(userDoc?.bestStreak || 0);
      let streakFreezes = Number(userDoc?.streakFreezes ?? 1);

      if (!prevDate) {
        currentStreak = 1;
      } else {
        const diff = daysBetween(prevDate, todayKey);
        if (diff === 0) {
          currentStreak = Math.max(1, currentStreak);
        } else if (diff === 1) {
          currentStreak += 1;
        } else if (diff === 2 && streakFreezes > 0) {
          streakFreezes -= 1;
          currentStreak += 1;
        } else if (diff > 1) {
          currentStreak = 1;
        }
      }
      bestStreak = Math.max(bestStreak, currentStreak);
      if (currentStreak > 0 && currentStreak % 7 === 0 && prevDate !== todayKey && streakFreezes < 5) {
        streakFreezes += 1;
      }

      const newTotalPoints = Number(userDoc?.totalPoints || 0) + finalScore;
      const newXp = Number(userDoc?.xp || 0) + xpEarned;
      const newLevel = levelFromXp(newXp);
      const newGamesPlayed = Number(userDoc?.gamesPlayed || 0) + 1;
      const newQuestionsAnswered = Number(userDoc?.questionsAnswered || 0) + totalQuestions;
      const newCorrectAnswers = Number(userDoc?.correctAnswers || 0) + correctCount;
      const prevBadges = Array.isArray(userDoc?.unlockedBadges) ? (userDoc?.unlockedBadges as string[]) : [];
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

      const writes: unknown[] = [
        // 1. GameSession record
        {
          update: {
            name: docName(`gameSessions/${sessionId}`),
            fields: toFsFields({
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
            }),
          },
          currentDocument: { exists: false },
          updateTransforms: [{ fieldPath: 'completedAt', setToServerValue: 'REQUEST_TIME' }],
        },
        // 2. LeaderboardEntry record
        {
          update: {
            name: docName(`leaderboardEntries/${sessionId}`),
            fields: toFsFields({
              uid,
              username: String(userDoc?.username || 'Player'),
              avatarUrl: String(userDoc?.avatarUrl || ''),
              categoryId: safeCatId,
              mode,
              points: finalScore,
              accuracy,
              periodDay: todayKey,
              periodWeek: weekKey,
              isPublic: true,
            }),
          },
          currentDocument: { exists: false },
          updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
        },
        // 3. UserStats document
        {
          update: {
            name: docName(`userStats/${uid}`),
            fields: toFsFields({
              uid,
              categoryPlayed: catPlayed,
              categoryCorrect: catCorrect,
              masteryBest,
            }),
          },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ];

      if (userDoc) {
        // 4. UserProfile progression update
        writes.push({
          update: {
            name: docName(`users/${uid}`),
            fields: toFsFields({
              level: newLevel,
              xp: newXp,
              totalPoints: newTotalPoints,
              gamesPlayed: newGamesPlayed,
              questionsAnswered: newQuestionsAnswered,
              correctAnswers: newCorrectAnswers,
              currentStreak,
              bestStreak,
              streakFreezes,
              lastPlayedDate: todayKey,
              unlockedBadges,
            }),
          },
          updateMask: {
            fieldPaths: [
              'level',
              'xp',
              'totalPoints',
              'gamesPlayed',
              'questionsAnswered',
              'correctAnswers',
              'currentStreak',
              'bestStreak',
              'streakFreezes',
              'lastPlayedDate',
              'unlockedBadges',
            ],
          },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        });
      }

      if (mode === 'daily') {
        writes.push({
          update: {
            name: docName(`dailyAttempts/${uid}_${todayKey}`),
            fields: toFsFields({
              uid,
              dateKey: todayKey,
              score: finalScore,
              correctCount,
              totalQuestions: Math.min(20, totalQuestions),
            }),
          },
          currentDocument: { exists: false },
          updateTransforms: [{ fieldPath: 'completedAt', setToServerValue: 'REQUEST_TIME' }],
        });
      }

      await fsCommit(writes, caller.idToken);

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
        leveledUp: newLevel > Number(userDoc?.level || 1),
        currentStreak,
        newlyUnlockedBadges,
        masteryBest: mode === 'mastery' ? masteryBest[safeCatId] : undefined,
      });
    } catch (err) {
      console.error('POST /api/game/finish error:', err);
      return res.status(500).json({ error: 'Could not finalize and save game results.' });
    }
  });

  // --------------------------------------------------------------------------
  // MULTIPLAYER MATCH RESULT SAVE (verified via HMAC match token)
  // --------------------------------------------------------------------------
  app.post('/api/game/friends-save', async (req, res) => {
    try {
      const caller = await requireVerifiedUser(req, res);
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

      const userDoc = await fsGetDoc(`users/${uid}`, caller.idToken);

      const sessionId = `friends_${roomCode}_${uid.slice(0, 8)}_${Date.now().toString(36)}`;
      const safeTotal = Math.max(1, Number(totalQuestions || 1));
      const safeCorrect = Math.min(safeTotal, Math.max(0, Number(correctCount || 0)));
      const safeIncorrect = Math.max(0, safeTotal - safeCorrect);
      const safeScore = Math.min(50000, Math.max(0, Math.round(Number(score || 0))));
      const accuracy = Math.round((safeCorrect / safeTotal) * 100);
      const xpEarned = Math.min(5000, Math.round(safeScore * 0.25 + safeCorrect * 20 + 40));
      const todayKey = getDateKey();
      const weekKey = getISOWeekKey();

      const prevDate = String(userDoc?.lastPlayedDate || '');
      let currentStreak = Number(userDoc?.currentStreak || 0);
      let streakFreezes = Number(userDoc?.streakFreezes ?? 1);
      if (!prevDate) currentStreak = 1;
      else {
        const diff = daysBetween(prevDate, todayKey);
        if (diff === 1) currentStreak += 1;
        else if (diff === 2 && streakFreezes > 0) {
          streakFreezes -= 1;
          currentStreak += 1;
        } else if (diff > 1) currentStreak = 1;
      }
      const bestStreak = Math.max(Number(userDoc?.bestStreak || 0), currentStreak);
      const newTotalPoints = Number(userDoc?.totalPoints || 0) + safeScore;
      const newXp = Number(userDoc?.xp || 0) + xpEarned;
      const newLevel = levelFromXp(newXp);
      const newGamesPlayed = Number(userDoc?.gamesPlayed || 0) + 1;
      const prevBadges = Array.isArray(userDoc?.unlockedBadges) ? (userDoc?.unlockedBadges as string[]) : [];
      const unlockedBadges = evaluateBadges({
        existingBadges: prevBadges,
        mode: 'friends',
        score: safeScore,
        accuracy,
        correctCount: safeCorrect,
        totalQuestions: safeTotal,
        gamesPlayed: newGamesPlayed,
        totalPoints: newTotalPoints,
        currentStreak,
      });

      const writes: unknown[] = [
        {
          update: {
            name: docName(`gameSessions/${sessionId}`),
            fields: toFsFields({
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
            }),
          },
          currentDocument: { exists: false },
          updateTransforms: [{ fieldPath: 'completedAt', setToServerValue: 'REQUEST_TIME' }],
        },
        {
          update: {
            name: docName(`leaderboardEntries/${sessionId}`),
            fields: toFsFields({
              uid,
              username: String(userDoc?.username || 'Player'),
              avatarUrl: String(userDoc?.avatarUrl || ''),
              categoryId: String(categoryId || 'overall').slice(0, 60),
              mode: 'friends',
              points: safeScore,
              accuracy,
              periodDay: todayKey,
              periodWeek: weekKey,
              isPublic: true,
            }),
          },
          currentDocument: { exists: false },
          updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ];

      if (userDoc) {
        writes.push({
          update: {
            name: docName(`users/${uid}`),
            fields: toFsFields({
              level: newLevel,
              xp: newXp,
              totalPoints: newTotalPoints,
              gamesPlayed: newGamesPlayed,
              questionsAnswered: Number(userDoc.questionsAnswered || 0) + safeTotal,
              correctAnswers: Number(userDoc.correctAnswers || 0) + safeCorrect,
              currentStreak,
              bestStreak,
              streakFreezes,
              lastPlayedDate: todayKey,
              unlockedBadges,
            }),
          },
          updateMask: {
            fieldPaths: [
              'level', 'xp', 'totalPoints', 'gamesPlayed', 'questionsAnswered',
              'correctAnswers', 'currentStreak', 'bestStreak', 'streakFreezes',
              'lastPlayedDate', 'unlockedBadges',
            ],
          },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        });
      }

      await fsCommit(writes, caller.idToken);

      return res.json({ saved: true, xpEarned, newLevel });
    } catch (err) {
      console.error('POST /api/game/friends-save error:', err);
      return res.status(500).json({ error: 'Could not save multiplayer result.' });
    }
  });

  // --------------------------------------------------------------------------
  // CUSTOM QUIZ SERVER-AUTHORITATIVE SCORING & SUBMISSION
  // --------------------------------------------------------------------------
  app.post('/api/custom-quizzes/submit', async (req, res) => {
    try {
      const caller = await requireVerifiedUser(req, res);
      if (!caller) return;
      const uid = caller.uid;

      const { quizId, answers, durationSec, participantName: bodyParticipantName, participantAvatar: bodyParticipantAvatar } = req.body || {};
      if (!isValidId(quizId)) {
        return res.status(400).json({ error: 'Invalid quiz identifier.' });
      }
      if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
        return res.status(400).json({ error: 'Invalid answers payload.' });
      }

      // 1. Load quiz metadata and ensure it is published
      const quizDoc = await fsGetDoc(`customQuizzes/${quizId}`, caller.idToken);
      if (!quizDoc) {
        return res.status(404).json({ error: 'Quiz not found.' });
      }
      if (quizDoc.status !== 'published') {
        return res.status(403).json({ error: 'This quiz is not published yet.' });
      }

      const settings = (quizDoc.settings && typeof quizDoc.settings === 'object'
        ? (quizDoc.settings as Record<string, unknown>)
        : {}) as Record<string, unknown>;
      const allowRetakes = settings.allowRetakes !== false;
      const maxAttemptsRaw = Number(quizDoc.maxAttempts || 0);
      const effectiveMaxAttempts = !allowRetakes ? 1 : maxAttemptsRaw > 0 ? maxAttemptsRaw : 0;

      // 2. Enforce attempt limit server-side (single-field uid filter avoids composite index & satisfies rules)
      if (effectiveMaxAttempts > 0) {
        const userAttempts = await fsRunQuery(
          {
            from: [{ collectionId: 'customQuizAttempts' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'uid' },
                op: 'EQUAL',
                value: { stringValue: uid },
              },
            },
            limit: 300,
          },
          caller.idToken,
        );
        const previousForQuiz = userAttempts.filter((row) => String(row.data.quizId || '') === quizId);
        if (previousForQuiz.length >= effectiveMaxAttempts) {
          return res.status(403).json({
            error: `You have reached the maximum allowed attempts (${effectiveMaxAttempts}) for this quiz.`,
          });
        }
      }

      // 3. Fetch public questions for the quiz
      const questionRows = await fsListCollection(`customQuizzes/${quizId}/questions`, caller.idToken);
      if (questionRows.length === 0) {
        return res.status(400).json({ error: 'This quiz has no questions yet.' });
      }
      questionRows.sort((a, b) => Number(a.data.order || 0) - Number(b.data.order || 0));

      // 4. Atomically write immutable submission proof + unlock receipt
      const suffix = `${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
      const submissionId = `${uid.slice(0, 16)}_${quizId.slice(0, 24)}_${suffix}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      const unlockId = `${uid}_${quizId}`;
      const existingUnlock = await fsGetDoc(`customQuizUnlocks/${unlockId}`, caller.idToken);

      await fsCommit(
        [
          {
            update: {
              name: docName(`customQuizSubmissions/${submissionId}`),
              fields: toFsFields({
                uid,
                quizId,
                questionCount: Math.min(500, questionRows.length),
              }),
            },
            currentDocument: { exists: false },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
          },
          existingUnlock
            ? {
                update: {
                  name: docName(`customQuizUnlocks/${unlockId}`),
                  fields: toFsFields({
                    uid,
                    quizId,
                    lastSubmissionId: submissionId,
                  }),
                },
                updateMask: { fieldPaths: ['uid', 'quizId', 'lastSubmissionId'] },
                updateTransforms: [{ fieldPath: 'unlockedAt', setToServerValue: 'REQUEST_TIME' }],
              }
            : {
                update: {
                  name: docName(`customQuizUnlocks/${unlockId}`),
                  fields: toFsFields({
                    uid,
                    quizId,
                    lastSubmissionId: submissionId,
                  }),
                },
                currentDocument: { exists: false },
                updateTransforms: [{ fieldPath: 'unlockedAt', setToServerValue: 'REQUEST_TIME' }],
              },
        ],
        caller.idToken,
      );

      // 5. Read isolated answer keys
      const keyPaths = questionRows.map((q) => `customQuizzes/${quizId}/answerKeys/${q.id}`);
      const keyMap = await fsBatchGet(keyPaths, caller.idToken);

      // 6. Score every question strictly server-side
      const answersObj = answers as Record<string, unknown>;
      const showCorrectAnswers = settings.showCorrectAnswers !== false;
      const showExplanations = settings.showExplanations !== false;
      const enableLeaderboard = settings.enableLeaderboard !== false;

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
        const qId = qRow.id;
        const qOptions = Array.isArray(qRow.data.options) ? qRow.data.options : [];
        const qPoints = Math.min(1000, Math.max(1, Math.round(Number(qRow.data.points || 10))));
        maxScore += qPoints;

        const keyDoc = keyMap.get(`customQuizzes/${quizId}/answerKeys/${qId}`);
        const rawCorrect = Array.isArray(keyDoc?.correctIndices) ? keyDoc.correctIndices : [];
        const correctIndices = Array.from(
          new Set(
            rawCorrect
              .map((n) => Number(n))
              .filter((n) => Number.isInteger(n) && n >= 0 && n < Math.max(2, qOptions.length)),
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
              .filter((n) => Number.isInteger(n) && n >= 0 && n < Math.max(2, qOptions.length)),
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

        if (questionResultsForDb.length < 500) {
          questionResultsForDb.push({
            questionId: qId,
            isCorrect,
            pointsEarned,
            maxPoints: qPoints,
          });
        }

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
        if (showCorrectAnswers) {
          reviewItem.correctIndices = correctIndices;
        }
        if (showExplanations) {
          reviewItem.explanation = String(keyDoc?.explanation || '');
        }
        reviewForClient.push(reviewItem);
      }

      const safeMaxScore = Math.max(1, maxScore);
      const percentage = Math.min(100, Math.max(0, Math.round((score / safeMaxScore) * 100)));
      const passingPercentage = Math.min(100, Math.max(0, Math.round(Number(quizDoc.passingPercentage || 60))));
      const passed = percentage >= passingPercentage;
      const clampedDuration = Math.max(1, Math.min(28800, Math.round(Number(durationSec) || 10)));

      // 7. Load participant display name & avatar
      const userDoc = await fsGetDoc(`users/${uid}`, caller.idToken);
      const participantName = String(userDoc?.username || bodyParticipantName || 'Participant').slice(0, 50);
      const participantAvatar = String(userDoc?.avatarUrl || bodyParticipantAvatar || '').slice(0, 500);

      const attemptId = `cqa_${uid.slice(0, 12)}_${suffix}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      const prevAttemptCount = Number(quizDoc.attemptCount || 0);
      const prevScorePctSum = Number(quizDoc.scorePctSum || 0);
      const nextAttemptCount = prevAttemptCount + 1;
      const nextScorePctSum = prevScorePctSum + percentage;
      const nextAvgScorePct = Math.min(100, Math.max(0, Math.round(nextScorePctSum / nextAttemptCount)));

      // 8. Commit immutable attempt + aggregate quiz metrics
      await fsCommit(
        [
          {
            update: {
              name: docName(`customQuizAttempts/${attemptId}`),
              fields: toFsFields({
                uid,
                participantName,
                participantAvatar,
                quizId,
                quizTitle: String(quizDoc.title || 'Custom Quiz').slice(0, 120),
                creatorId: String(quizDoc.creatorId || ''),
                score,
                maxScore: safeMaxScore,
                correctCount,
                incorrectCount,
                totalQuestions: Math.min(500, questionRows.length),
                percentage,
                passed,
                durationSec: clampedDuration,
                leaderboardEnabled: enableLeaderboard,
                questionResults: questionResultsForDb,
              }),
            },
            currentDocument: { exists: false },
            updateTransforms: [{ fieldPath: 'completedAt', setToServerValue: 'REQUEST_TIME' }],
          },
          {
            update: {
              name: docName(`customQuizzes/${quizId}`),
              fields: toFsFields({
                attemptCount: nextAttemptCount,
                scorePctSum: nextScorePctSum,
                avgScorePct: nextAvgScorePct,
              }),
            },
            updateMask: { fieldPaths: ['attemptCount', 'scorePctSum', 'avgScorePct'] },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          },
        ],
        caller.idToken,
      );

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
      return res.status(500).json({ error: 'Could not grade and save your quiz submission. Please try again.' });
    }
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
    const speedBonus = isCorrect && (session.mode === 'blitz' || session.mode === 'classic' || session.mode === 'daily')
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
