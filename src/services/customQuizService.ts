import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from '../lib/firebase';
import { getOrCreatePlayerId, getStoredPlayerName } from '../lib/playerIdentity';
import { sanitizeImageUrl } from '../lib/constants';
import type {
  CustomQuiz,
  CustomQuizAttempt,
  CustomQuizQuestion,
  CustomQuizQuestionType,
  CustomQuizQuestionWithKey,
  CustomQuizSettings,
  CustomQuizStatus,
  CustomQuizSubmitResponse,
  CustomQuizVisibility,
  DifficultyLevel,
} from '../types/game';

export const DEFAULT_CUSTOM_QUIZ_SETTINGS: CustomQuizSettings = {
  shuffleQuestions: false,
  shuffleOptions: false,
  timerEnabled: true,
  timerMode: 'total_quiz',
  timeLimitSeconds: 600,
  allowRetakes: true,
  showCorrectAnswers: true,
  showExplanations: true,
  enableLeaderboard: true,
};

export const PRESET_COVER_GRADIENTS = [
  {
    id: 'emerald-pulse',
    label: 'Emerald Arena',
    url: 'https://images.unsplash.com/photo-1557683316-973673baf926?auto=format&fit=crop&w=1000&q=80',
  },
  {
    id: 'cosmic-trivia',
    label: 'Cosmic Night',
    url: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1000&q=80',
  },
  {
    id: 'science-lab',
    label: 'Science Lab',
    url: 'https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&w=1000&q=80',
  },
  {
    id: 'world-map',
    label: 'World Explorer',
    url: 'https://images.unsplash.com/photo-1526778548025-fa2f459cd5c1?auto=format&fit=crop&w=1000&q=80',
  },
  {
    id: 'code-neon',
    label: 'Tech Studio',
    url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1000&q=80',
  },
  {
    id: 'cinema-lights',
    label: 'Pop & Cinema',
    url: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1000&q=80',
  },
];

export function generateQuizShareCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let part = '';
  for (let i = 0; i < 6; i += 1) {
    part += chars[Math.floor(Math.random() * chars.length)];
  }
  return `QM-${part}`;
}

export function generateQuestionId(index: number): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `q_${Date.now().toString(36)}_${index}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function createBlankQuestion(
  type: CustomQuizQuestionType = 'multiple_choice',
  order = 0,
): CustomQuizQuestionWithKey {
  const id = generateQuestionId(order);
  const options =
    type === 'true_false'
      ? ['True', 'False']
      : ['', '', '', ''];
  return {
    id,
    questionId: id,
    quizId: '',
    creatorId: '',
    order,
    type,
    text: '',
    options,
    correctIndices: [0],
    explanation: '',
    points: 10,
    difficulty: 'medium',
    imageUrl: '',
  };
}

export async function uploadCustomQuizImage(
  file: File,
  folder: 'quiz-covers' | 'quiz-questions',
): Promise<string> {
  const uid = auth?.currentUser?.uid || getOrCreatePlayerId();
  const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  if (!allowed.includes(file.type)) {
    throw new Error('Please upload a PNG, JPG, WebP, or GIF image.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be 5 MB or smaller.');
  }
  const safeExt = file.type.split('/')[1] || 'jpg';
  const path = `${folder}/${uid}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
}

export interface SaveCustomQuizInput {
  quizId?: string;
  creatorId: string;
  creatorName: string;
  title: string;
  description: string;
  coverImageUrl: string;
  categoryId: string;
  categoryName: string;
  difficulty: DifficultyLevel;
  status: CustomQuizStatus;
  visibility: CustomQuizVisibility;
  shareCode?: string;
  passingPercentage: number;
  maxAttempts: number;
  settings: CustomQuizSettings;
  questions: CustomQuizQuestionWithKey[];
  removedQuestionIds?: string[];
}

export async function saveCustomQuiz(input: SaveCustomQuizInput): Promise<{ quizId: string; shareCode: string }> {
  const uid = auth?.currentUser?.uid || input.creatorId || getOrCreatePlayerId();

  const isUpdate = Boolean(input.quizId);
  const quizId =
    input.quizId ||
    `quiz_${uid.slice(0, 8)}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`.replace(
      /[^a-zA-Z0-9_-]/g,
      '_',
    );
  const shareCode = (input.shareCode || generateQuizShareCode()).toUpperCase().replace(/[^A-Z0-9-]/g, '');

  const normalizedQuestions = input.questions.map((q, idx) => {
    const cleanOptions =
      q.type === 'true_false'
        ? ['True', 'False']
        : q.options.map((o) => o.trim()).slice(0, 8);
    const validOptions = cleanOptions.length >= 2 ? cleanOptions : ['', ''];
    const cleanCorrect = Array.from(
      new Set(
        q.correctIndices.filter((c) => Number.isInteger(c) && c >= 0 && c < validOptions.length),
      ),
    ).sort((a, b) => a - b);

    return {
      ...q,
      questionId: q.questionId || q.id || generateQuestionId(idx),
      order: idx,
      text: q.text.trim(),
      options: validOptions,
      correctIndices: cleanCorrect.length > 0 ? cleanCorrect : [0],
      explanation: (q.explanation || '').trim().slice(0, 1000),
      points: Math.min(1000, Math.max(1, Math.round(Number(q.points) || 10))),
      imageUrl: sanitizeImageUrl(q.imageUrl || '').slice(0, 800),
    };
  });

  const totalPoints = normalizedQuestions.reduce((acc, q) => acc + q.points, 0);
  const cleanTitle = input.title.trim().slice(0, 120);
  const cleanDescription = input.description.trim().slice(0, 1000);
  const cleanCover = sanitizeImageUrl(input.coverImageUrl || '').slice(0, 800);
  const cleanSettings: CustomQuizSettings = {
    shuffleQuestions: Boolean(input.settings.shuffleQuestions),
    shuffleOptions: Boolean(input.settings.shuffleOptions),
    timerEnabled: Boolean(input.settings.timerEnabled),
    timerMode: input.settings.timerMode === 'per_question' ? 'per_question' : 'total_quiz',
    timeLimitSeconds: Math.min(14400, Math.max(5, Math.round(Number(input.settings.timeLimitSeconds) || 300))),
    allowRetakes: Boolean(input.settings.allowRetakes),
    showCorrectAnswers: Boolean(input.settings.showCorrectAnswers),
    showExplanations: Boolean(input.settings.showExplanations),
    enableLeaderboard: Boolean(input.settings.enableLeaderboard),
  };

  try {
    const quizRef = doc(db, 'customQuizzes', quizId);
    if (!isUpdate) {
      await setDoc(quizRef, {
        creatorId: uid,
        creatorName: (input.creatorName || 'Creator').trim().slice(0, 50) || 'Creator',
        title: cleanTitle,
        description: cleanDescription,
        coverImageUrl: cleanCover,
        categoryId: input.categoryId || 'general-knowledge',
        categoryName: (input.categoryName || 'General Knowledge').slice(0, 60),
        difficulty: input.difficulty || 'medium',
        status: input.status,
        visibility: input.visibility || 'public',
        shareCode,
        passingPercentage: Math.min(100, Math.max(0, Math.round(Number(input.passingPercentage) || 60))),
        maxAttempts: Math.min(100, Math.max(0, Math.round(Number(input.maxAttempts) || 0))),
        questionCount: normalizedQuestions.length,
        totalPoints,
        settings: cleanSettings,
        attemptCount: 0,
        scorePctSum: 0,
        avgScorePct: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(quizRef, {
        creatorName: (input.creatorName || 'Creator').trim().slice(0, 50) || 'Creator',
        title: cleanTitle,
        description: cleanDescription,
        coverImageUrl: cleanCover,
        categoryId: input.categoryId || 'general-knowledge',
        categoryName: (input.categoryName || 'General Knowledge').slice(0, 60),
        difficulty: input.difficulty || 'medium',
        status: input.status,
        visibility: input.visibility || 'public',
        shareCode,
        passingPercentage: Math.min(100, Math.max(0, Math.round(Number(input.passingPercentage) || 60))),
        maxAttempts: Math.min(100, Math.max(0, Math.round(Number(input.maxAttempts) || 0))),
        questionCount: normalizedQuestions.length,
        totalPoints,
        settings: cleanSettings,
        updatedAt: serverTimestamp(),
      });
    }

    // Write questions + isolated answer keys in batches of 150 (300 ops < 500 Firestore batch limit)
    const ownerId = input.creatorId || uid;
    const chunkSize = 150;
    for (let i = 0; i < normalizedQuestions.length; i += chunkSize) {
      const slice = normalizedQuestions.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const q of slice) {
        const qRef = doc(db, 'customQuizzes', quizId, 'questions', q.questionId);
        const kRef = doc(db, 'customQuizzes', quizId, 'answerKeys', q.questionId);
        batch.set(qRef, {
          questionId: q.questionId,
          quizId,
          creatorId: ownerId,
          order: q.order,
          type: q.type,
          text: q.text,
          options: q.options,
          points: q.points,
          difficulty: q.difficulty,
          imageUrl: q.imageUrl,
          updatedAt: serverTimestamp(),
        });
        batch.set(kRef, {
          questionId: q.questionId,
          quizId,
          creatorId: ownerId,
          correctIndices: q.correctIndices,
          explanation: q.explanation,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    // Delete any removed questions & answer keys
    const removed = (input.removedQuestionIds || []).filter(
      (id) => !normalizedQuestions.some((q) => q.questionId === id),
    );
    for (let i = 0; i < removed.length; i += 200) {
      const slice = removed.slice(i, i + 200);
      const batch = writeBatch(db);
      for (const remId of slice) {
        batch.delete(doc(db, 'customQuizzes', quizId, 'questions', remId));
        batch.delete(doc(db, 'customQuizzes', quizId, 'answerKeys', remId));
      }
      await batch.commit();
    }

    return { quizId, shareCode };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `customQuizzes/${quizId}`);
  }
}

function sortByUpdatedDesc<T extends { updatedAt?: unknown; createdAt?: unknown }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ta =
      (a.updatedAt as { toMillis?: () => number })?.toMillis?.() ??
      (a.createdAt as { toMillis?: () => number })?.toMillis?.() ??
      0;
    const tb =
      (b.updatedAt as { toMillis?: () => number })?.toMillis?.() ??
      (b.createdAt as { toMillis?: () => number })?.toMillis?.() ??
      0;
    return tb - ta;
  });
}

export async function fetchCreatorQuizzes(uid: string): Promise<CustomQuiz[]> {
  const path = 'customQuizzes';
  try {
    const q = query(collection(db, path), where('creatorId', '==', uid), limit(200));
    const snap = await getDocs(q);
    return sortByUpdatedDesc(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomQuiz, 'id'>) })));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllCustomQuizzesAdmin(): Promise<CustomQuiz[]> {
  const path = 'customQuizzes';
  try {
    const snap = await getDocs(query(collection(db, path), limit(250)));
    return sortByUpdatedDesc(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomQuiz, 'id'>) })));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchPublicPublishedQuizzes(max = 12): Promise<CustomQuiz[]> {
  const path = 'customQuizzes';
  try {
    // Single-field filter avoids composite index requirements
    const q = query(collection(db, path), where('status', '==', 'published'), limit(120));
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CustomQuiz, 'id'>) }))
      .filter((quiz) => quiz.visibility === 'public');
    return sortByUpdatedDesc(items).slice(0, max);
  } catch {
    return [];
  }
}

export async function fetchCustomQuizForEdit(
  quizId: string,
): Promise<{ quiz: CustomQuiz; questions: CustomQuizQuestionWithKey[] } | null> {
  const path = `customQuizzes/${quizId}`;
  try {
    const quizSnap = await getDoc(doc(db, 'customQuizzes', quizId));
    if (!quizSnap.exists()) return null;
    const quiz = { id: quizSnap.id, ...(quizSnap.data() as Omit<CustomQuiz, 'id'>) };

    const [qSnap, kSnap] = await Promise.all([
      getDocs(collection(db, 'customQuizzes', quizId, 'questions')),
      getDocs(collection(db, 'customQuizzes', quizId, 'answerKeys')),
    ]);

    const keyMap = new Map<string, { correctIndices: number[]; explanation: string }>();
    kSnap.forEach((kd) => {
      const data = kd.data();
      keyMap.set(kd.id, {
        correctIndices: Array.isArray(data.correctIndices) ? (data.correctIndices as number[]) : [0],
        explanation: String(data.explanation || ''),
      });
    });

    const questions: CustomQuizQuestionWithKey[] = qSnap.docs
      .map((qd) => {
        const data = qd.data() as Omit<CustomQuizQuestion, 'id'>;
        const key = keyMap.get(qd.id);
        return {
          id: qd.id,
          ...data,
          correctIndices: key?.correctIndices || [0],
          explanation: key?.explanation || '',
        };
      })
      .sort((a, b) => (a.order || 0) - (b.order || 0));

    return { quiz, questions };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchPublishedQuizForPlay(
  codeOrId: string,
): Promise<{ quiz: CustomQuiz; questions: CustomQuizQuestion[] } | null> {
  const clean = codeOrId.trim();
  if (!clean) return null;
  try {
    let quiz: CustomQuiz | null = null;
    const upperCode = clean.toUpperCase();

    // Direct doc ID lookup first if ID format looks like a Firestore quizId
    if (/^[a-zA-Z0-9_-]{8,128}$/.test(clean) && !upperCode.startsWith('QM-')) {
      const byIdSnap = await getDoc(doc(db, 'customQuizzes', clean));
      if (byIdSnap.exists()) {
        const data = byIdSnap.data() as Omit<CustomQuiz, 'id'>;
        const currentUid = auth?.currentUser?.uid || getOrCreatePlayerId();
        if (data.status === 'published' || data.creatorId === currentUid) {
          quiz = { id: byIdSnap.id, ...data };
        }
      }
    }

    // Single-field published query + shareCode / id match (avoids composite index)
    if (!quiz) {
      const pubQuery = query(collection(db, 'customQuizzes'), where('status', '==', 'published'), limit(250));
      const pubSnap = await getDocs(pubQuery);
      const matched = pubSnap.docs.find((d) => {
        const data = d.data() as Omit<CustomQuiz, 'id'>;
        return String(data.shareCode || '').toUpperCase() === upperCode || d.id === clean;
      });
      if (matched) {
        quiz = { id: matched.id, ...(matched.data() as Omit<CustomQuiz, 'id'>) };
      }
    }

    if (!quiz && /^[a-zA-Z0-9_-]{1,128}$/.test(clean)) {
      const byIdSnap = await getDoc(doc(db, 'customQuizzes', clean));
      if (byIdSnap.exists()) {
        const data = byIdSnap.data() as Omit<CustomQuiz, 'id'>;
        const currentUid = auth?.currentUser?.uid || getOrCreatePlayerId();
        if (data.status === 'published' || data.creatorId === currentUid) {
          quiz = { id: byIdSnap.id, ...data };
        }
      }
    }

    if (!quiz) return null;

    // Fetch ONLY participant-safe public questions (never answerKeys!)
    const qSnap = await getDocs(collection(db, 'customQuizzes', quiz.id, 'questions'));
    const questions: CustomQuizQuestion[] = qSnap.docs
      .map((qd) => ({ id: qd.id, ...(qd.data() as Omit<CustomQuizQuestion, 'id'>) }))
      .sort((a, b) => (a.order || 0) - (b.order || 0));

    return { quiz, questions };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `customQuizzes/${clean}`);
  }
}

export async function updateCustomQuizStatus(
  quizId: string,
  status: CustomQuizStatus,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'customQuizzes', quizId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `customQuizzes/${quizId}`);
  }
}

export async function updateCustomQuizVisibility(
  quizId: string,
  visibility: CustomQuizVisibility,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'customQuizzes', quizId), {
      visibility,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `customQuizzes/${quizId}`);
  }
}

export async function duplicateCustomQuiz(
  sourceQuizId: string,
  creatorName: string,
): Promise<{ quizId: string; shareCode: string }> {
  const uid = auth?.currentUser?.uid || getOrCreatePlayerId();
  const loaded = await fetchCustomQuizForEdit(sourceQuizId);
  if (!loaded) throw new Error('Quiz not found.');

  const clonedQuestions: CustomQuizQuestionWithKey[] = loaded.questions.map((q, idx) => {
    const newId = generateQuestionId(idx);
    return {
      ...q,
      id: newId,
      questionId: newId,
      quizId: '',
      creatorId: uid,
      order: idx,
    };
  });

  return saveCustomQuiz({
    creatorId: uid,
    creatorName,
    title: `${loaded.quiz.title} (Copy)`.slice(0, 120),
    description: loaded.quiz.description,
    coverImageUrl: loaded.quiz.coverImageUrl,
    categoryId: loaded.quiz.categoryId,
    categoryName: loaded.quiz.categoryName,
    difficulty: loaded.quiz.difficulty,
    status: 'draft',
    visibility: loaded.quiz.visibility,
    passingPercentage: loaded.quiz.passingPercentage,
    maxAttempts: loaded.quiz.maxAttempts,
    settings: loaded.quiz.settings,
    questions: clonedQuestions,
  });
}

export async function deleteCustomQuiz(quizId: string): Promise<void> {
  try {
    const [qSnap, kSnap] = await Promise.all([
      getDocs(collection(db, 'customQuizzes', quizId, 'questions')),
      getDocs(collection(db, 'customQuizzes', quizId, 'answerKeys')),
    ]);

    const deleteRefs = [...qSnap.docs.map((d) => d.ref), ...kSnap.docs.map((d) => d.ref)];
    for (let i = 0; i < deleteRefs.length; i += 400) {
      const batch = writeBatch(db);
      for (const r of deleteRefs.slice(i, i + 400)) {
        batch.delete(r);
      }
      await batch.commit();
    }

    await deleteDoc(doc(db, 'customQuizzes', quizId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `customQuizzes/${quizId}`);
  }
}

export async function submitCustomQuizAttempt(params: {
  quizId: string;
  answers: Record<string, number[]>;
  durationSec: number;
  participantName?: string;
  participantAvatar?: string;
}): Promise<CustomQuizSubmitResponse> {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google or your account before submitting this quiz.');
  }
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before submitting answers.');
  }
  const token = await user.getIdToken();

  const res = await fetch('/api/custom-quizzes/submit', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      ...params,
      participantName: params.participantName || user.displayName || getStoredPlayerName(),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not submit quiz answers.');
  }
  return data as CustomQuizSubmitResponse;
}

export async function fetchMyAttemptsForQuiz(quizId: string, uid: string): Promise<CustomQuizAttempt[]> {
  try {
    // Single-field query satisfies owner rules and avoids composite index
    const q = query(collection(db, 'customQuizAttempts'), where('uid', '==', uid), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CustomQuizAttempt, 'id'>) }))
      .filter((a) => a.quizId === quizId)
      .sort((a, b) => {
        const ta = (a.completedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        const tb = (b.completedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        return tb - ta;
      });
  } catch {
    return [];
  }
}

export async function fetchQuizLeaderboard(quizId: string): Promise<CustomQuizAttempt[]> {
  try {
    // Single-field query satisfies leaderboardEnabled security rule without requiring composite index
    const q = query(
      collection(db, 'customQuizAttempts'),
      where('leaderboardEnabled', '==', true),
      limit(300),
    );
    const snap = await getDocs(q);
    const rows = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CustomQuizAttempt, 'id'>) }))
      .filter((a) => a.quizId === quizId);
    // Keep best score per participant
    const bestByUid = new Map<string, CustomQuizAttempt>();
    for (const row of rows) {
      const prev = bestByUid.get(row.uid);
      if (
        !prev ||
        row.score > prev.score ||
        (row.score === prev.score && row.durationSec < prev.durationSec)
      ) {
        bestByUid.set(row.uid, row);
      }
    }
    return Array.from(bestByUid.values())
      .sort((a, b) => b.score - a.score || a.durationSec - b.durationSec)
      .slice(0, 25);
  } catch {
    return [];
  }
}

export async function fetchQuizAttemptsForAnalytics(
  quizId: string,
  creatorId: string,
  isAdmin = false,
): Promise<CustomQuizAttempt[]> {
  const path = 'customQuizAttempts';
  try {
    // Single-field query avoids composite index on (quizId, creatorId)
    const q = isAdmin
      ? query(collection(db, path), where('quizId', '==', quizId), limit(500))
      : query(collection(db, path), where('creatorId', '==', creatorId), limit(500));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CustomQuizAttempt, 'id'>) }))
      .filter((a) => a.quizId === quizId)
      .sort((a, b) => {
        const ta = (a.completedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        const tb = (b.completedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function buildQuizShareUrl(shareCodeOrId: string): string {
  if (typeof window === 'undefined') return `/quiz/${shareCodeOrId}`;
  return `${window.location.origin}/quiz/${shareCodeOrId}`;
}

export function formatSecondsCompact(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}

/**
 * Safely escapes a CSV cell and neutralizes Excel/Sheets formula injection (=, +, -, @).
 */
export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
