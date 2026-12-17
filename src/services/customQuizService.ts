import { auth } from '../lib/firebase';
import { getStoredPlayerName } from '../lib/playerIdentity';
import type {
  CustomQuiz,
  CustomQuizAttempt,
  CustomQuizCheckAnswerResponse,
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

async function getOptionalAuthHeaders(): Promise<Record<string, string>> {
  const user = auth?.currentUser;
  if (!user) return {};
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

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
  const options = type === 'true_false' ? ['True', 'False'] : ['', '', '', ''];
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
  const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  if (!allowed.includes(file.type)) {
    throw new Error('Please upload a PNG, JPG, WebP, or GIF image.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be 5 MB or smaller.');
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
  const headers = await getAuthHeaders();
  const res = await fetch('/api/custom-quizzes', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not save quiz.');
  return data as { quizId: string; shareCode: string };
}

export async function fetchCreatorQuizzes(_uid: string): Promise<CustomQuiz[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/custom-quizzes/mine', { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not load your quizzes.');
  return (data.quizzes || []) as CustomQuiz[];
}

export async function fetchAllCustomQuizzesAdmin(): Promise<CustomQuiz[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/custom-quizzes', { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not load custom quizzes.');
  return (data.quizzes || []) as CustomQuiz[];
}

export async function fetchPublicPublishedQuizzes(max = 12): Promise<CustomQuiz[]> {
  try {
    const res = await fetch(`/api/custom-quizzes/public?limit=${encodeURIComponent(String(max))}`);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.quizzes || []) as CustomQuiz[];
  } catch {
    return [];
  }
}

export async function fetchCustomQuizForEdit(
  quizId: string,
): Promise<{ quiz: CustomQuiz; questions: CustomQuizQuestionWithKey[] } | null> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/custom-quizzes/${encodeURIComponent(quizId)}/edit`, { headers });
  if (res.status === 404) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not load quiz for editing.');
  return data as { quiz: CustomQuiz; questions: CustomQuizQuestionWithKey[] };
}

export async function fetchPublishedQuizForPlay(
  codeOrId: string,
): Promise<{ quiz: CustomQuiz; questions: CustomQuizQuestion[] } | null> {
  const clean = codeOrId.trim();
  if (!clean) return null;
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`/api/custom-quizzes/play/${encodeURIComponent(clean)}`, { headers });
  if (res.status === 404) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not load quiz.');
  return data as { quiz: CustomQuiz; questions: CustomQuizQuestion[] };
}

export async function updateCustomQuizStatus(
  quizId: string,
  status: CustomQuizStatus,
): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/custom-quizzes/${encodeURIComponent(quizId)}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not update quiz status.');
}

export async function updateCustomQuizVisibility(
  quizId: string,
  visibility: CustomQuizVisibility,
): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/custom-quizzes/${encodeURIComponent(quizId)}/visibility`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ visibility }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not update quiz visibility.');
}

export async function duplicateCustomQuiz(
  sourceQuizId: string,
  creatorName: string,
): Promise<{ quizId: string; shareCode: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/custom-quizzes/${encodeURIComponent(sourceQuizId)}/duplicate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ creatorName }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not duplicate quiz.');
  return data as { quizId: string; shareCode: string };
}

export async function deleteCustomQuiz(quizId: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/custom-quizzes/${encodeURIComponent(quizId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not delete quiz.');
}

export async function checkCustomQuizAnswer(params: {
  quizId: string;
  questionId: string;
  selectedIndices: number[];
}): Promise<CustomQuizCheckAnswerResponse> {
  const authHeaders = await getOptionalAuthHeaders();
  const res = await fetch('/api/custom-quizzes/check-answer', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not check answer.');
  }
  return data as CustomQuizCheckAnswerResponse;
}

export async function submitCustomQuizAttempt(params: {
  quizId: string;
  answers: Record<string, number[]>;
  durationSec: number;
  participantName?: string;
  participantAvatar?: string;
}): Promise<CustomQuizSubmitResponse> {
  const user = auth?.currentUser;
  const authHeaders = await getOptionalAuthHeaders();
  const res = await fetch('/api/custom-quizzes/submit', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify({
      ...params,
      participantName: params.participantName || user?.displayName || getStoredPlayerName(),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not submit quiz answers.');
  }
  return data as CustomQuizSubmitResponse;
}

export async function fetchMyAttemptsForQuiz(quizId: string, _uid: string): Promise<CustomQuizAttempt[]> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/custom-quizzes/${encodeURIComponent(quizId)}/my-attempts`, { headers });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.attempts || []) as CustomQuizAttempt[];
  } catch {
    return [];
  }
}

export async function fetchQuizLeaderboard(quizId: string): Promise<CustomQuizAttempt[]> {
  try {
    const res = await fetch(`/api/custom-quizzes/${encodeURIComponent(quizId)}/leaderboard`);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.leaderboard || []) as CustomQuizAttempt[];
  } catch {
    return [];
  }
}

export async function fetchQuizAttemptsForAnalytics(
  quizId: string,
  _creatorId: string,
  _isAdmin = false,
): Promise<CustomQuizAttempt[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/custom-quizzes/${encodeURIComponent(quizId)}/analytics`, { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not load analytics.');
  return (data.attempts || []) as CustomQuizAttempt[];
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
