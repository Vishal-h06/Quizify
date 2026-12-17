export type AppearanceMode = 'system' | 'light' | 'dark';

export type ColorThemeId =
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

export type GameMode = 'classic' | 'blitz' | 'mastery' | 'survival' | 'daily' | 'friends';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export interface UserSettings {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  appearance: AppearanceMode;
  colorTheme: ColorThemeId;
}

export interface UserProfile {
  uid: string;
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
  settings: UserSettings;
  isPublicProfile: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CategoryDoc {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  active: boolean;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TriviaQuestion {
  id: string;
  text: string;
  options: [string, string, string, string];
  categoryId: string;
  difficulty: DifficultyLevel;
  points: number;
  imageUrl: string;
  active?: boolean;
  promptHash?: string;
  createdBy?: string;
}

export interface AdminQuestionWithKey extends TriviaQuestion {
  correctIndex: number;
  explanation: string;
}

export interface GameSessionRecord {
  id: string;
  uid: string;
  mode: GameMode;
  categoryId: string;
  categoryName: string;
  score: number;
  correctCount: number;
  incorrectCount: number;
  totalQuestions: number;
  accuracy: number;
  durationSec: number;
  xpEarned: number;
  completedAt?: unknown;
}

export interface DailyAttemptRecord {
  id: string;
  uid: string;
  dateKey: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  completedAt?: unknown;
}

export interface LeaderboardEntryRecord {
  id: string;
  uid: string;
  username: string;
  avatarUrl: string;
  categoryId: string;
  mode: GameMode;
  points: number;
  accuracy: number;
  periodDay: string;
  periodWeek: string;
  isPublic: boolean;
  createdAt?: unknown;
}

export interface UserCategoryStats {
  uid: string;
  categoryPlayed: Record<string, number>;
  categoryCorrect: Record<string, number>;
  masteryBest: Record<string, number>;
}

export interface GlobalGameConfig {
  classicQuestionCount: number;
  classicSecondsPerQuestion: number;
  blitzDurationSeconds: number;
  masteryQuestionCount: number;
  survivalLives: number;
  dailyQuestionCount: number;
}

export interface AnswerCheckResponse {
  isCorrect: boolean;
  correctIndex: number;
  explanation: string;
  pointsAwarded: number;
  basePoints: number;
  lockedChoice: number;
}

export interface GameFinishResponse {
  sessionId: string;
  score: number;
  correctCount: number;
  incorrectCount: number;
  totalQuestions: number;
  accuracy: number;
  durationSec: number;
  xpEarned: number;
  newLevel?: number;
  leveledUp?: boolean;
  currentStreak?: number;
  newlyUnlockedBadges?: string[];
  masteryBest?: number;
  guestUnsaved?: boolean;
}

export interface RoomPlayerState {
  clientId: string;
  uid: string | null;
  username: string;
  avatarUrl: string;
  ready: boolean;
  isHost: boolean;
  score: number;
  correctCount: number;
  streak: number;
  answeredThisRound: boolean;
  lastDelta: number;
}

export interface LiveRoomState {
  code: string;
  hostClientId: string;
  categoryId: string;
  categoryName: string;
  questionCount: number;
  secondsPerQuestion: number;
  phase: 'LOBBY' | 'QUESTION' | 'REVEAL' | 'PODIUM';
  currentIndex: number;
  totalQuestions: number;
  questionEndsAt: number;
  players: RoomPlayerState[];
  question: TriviaQuestion | null;
  reveal: { correctIndex: number; explanation: string } | null;
}

// ============================================================================
// CREATE YOUR OWN QUIZ TYPES
// ============================================================================
export type CustomQuizQuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'multiple_select'
  | 'image_based';

export type CustomQuizStatus = 'draft' | 'published';
export type CustomQuizVisibility = 'public' | 'private';
export type CustomQuizTimerMode = 'per_question' | 'total_quiz';

export interface CustomQuizSettings {
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  timerEnabled: boolean;
  timerMode: CustomQuizTimerMode;
  timeLimitSeconds: number;
  allowRetakes: boolean;
  showCorrectAnswers: boolean;
  showExplanations: boolean;
  enableLeaderboard: boolean;
}

export interface CustomQuiz {
  id: string;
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
  shareCode: string;
  passingPercentage: number;
  maxAttempts: number; // 0 = unlimited
  questionCount: number;
  totalPoints: number;
  settings: CustomQuizSettings;
  attemptCount: number;
  scorePctSum: number;
  avgScorePct: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomQuizQuestion {
  id: string;
  questionId: string;
  quizId: string;
  creatorId: string;
  order: number;
  type: CustomQuizQuestionType;
  text: string;
  options: string[];
  points: number;
  difficulty: DifficultyLevel;
  imageUrl: string;
  updatedAt?: unknown;
}

export interface CustomQuizQuestionWithKey extends CustomQuizQuestion {
  correctIndices: number[];
  explanation: string;
}

export interface CustomQuizAttemptQuestionResult {
  questionId: string;
  isCorrect: boolean;
  pointsEarned: number;
  maxPoints: number;
}

export interface CustomQuizAttempt {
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
  questionResults: CustomQuizAttemptQuestionResult[];
  completedAt?: unknown;
}

export interface CustomQuizReviewedQuestion {
  questionId: string;
  selectedIndices: number[];
  isCorrect: boolean;
  pointsEarned: number;
  maxPoints: number;
  correctIndices?: number[];
  explanation?: string;
}

export interface CustomQuizSubmitResponse {
  attemptId: string;
  score: number;
  maxScore: number;
  correctCount: number;
  incorrectCount: number;
  totalQuestions: number;
  percentage: number;
  passed: boolean;
  passingPercentage: number;
  durationSec: number;
  showCorrectAnswers: boolean;
  showExplanations: boolean;
  review: CustomQuizReviewedQuestion[];
  isPreview?: boolean;
  guestUnsaved?: boolean;
}

export interface CustomQuizCheckAnswerResponse {
  isCorrect: boolean;
  showCorrectAnswers: boolean;
  correctIndices?: number[];
  explanation?: string;
}

