import type { GlobalGameConfig } from '../types/game';

export const BOOTSTRAP_ADMIN_EMAIL = 'surajamrocksat@gmail.com';

export const PRESET_AVATARS = [
  { id: 'fox', label: 'Scholar Fox', url: '/src/assets/images/avatar_forest_fox_1796754443029.jpg' },
  { id: 'owl', label: 'Wise Owl', url: '/src/assets/images/avatar_wise_owl_1796754442697.jpg' },
  { id: 'cat', label: 'Astro Cat', url: '/src/assets/images/avatar_astro_cat_1796754444781.jpg' },
  { id: 'panda', label: 'Explorer Panda', url: '/src/assets/images/avatar_panda_explorer_1796754444667.jpg' },
];

export const TROPHY_EMBLEM_URL = '/src/assets/images/quizmaster_emblem_trophy_1796754443879.jpg';

export const DEFAULT_GAME_CONFIG: GlobalGameConfig = {
  classicQuestionCount: 20,
  classicSecondsPerQuestion: 20,
  blitzDurationSeconds: 60,
  masteryQuestionCount: 30,
  survivalLives: 3,
  dailyQuestionCount: 10,
};

export interface BadgeMeta {
  id: string;
  name: string;
  description: string;
  accent: string;
  icon: string;
}

export const BADGE_CATALOG: BadgeMeta[] = [
  { id: 'first-game', name: 'First Spark', description: 'Complete your very first trivia run.', accent: '#34D399', icon: 'Sparkles' },
  { id: 'perfect-round', name: 'Flawless Victory', description: 'Score 100% accuracy in a run of 5+ questions.', accent: '#FACC15', icon: 'Crown' },
  { id: 'daily-challenger', name: 'Daily Habit', description: 'Complete Today’s Challenge.', accent: '#FFE681', icon: 'CalendarCheck' },
  { id: 'streak-3', name: 'Hot Streak', description: 'Maintain a 3-day trivia streak.', accent: '#FB923C', icon: 'Flame' },
  { id: 'streak-7', name: 'Unstoppable Week', description: 'Reach a 7-day daily streak.', accent: '#F43F5E', icon: 'Zap' },
  { id: 'blitz-sprinter', name: 'Blitz Sprinter', description: 'Answer 10+ questions right in a 60s Blitz.', accent: '#FB923C', icon: 'Timer' },
  { id: 'survivor-pro', name: 'Last One Standing', description: 'Answer 10+ questions right in Survival.', accent: '#F472B6', icon: 'Heart' },
  { id: 'category-master', name: 'Category Ace', description: 'Hit 80%+ accuracy in Mastery mode.', accent: '#C084FC', icon: 'Award' },
  { id: 'social-spark', name: 'Party Host', description: 'Finish a live Play with Friends match.', accent: '#20BF78', icon: 'Users' },
  { id: 'point-collector', name: 'High Roller', description: 'Accumulate 5,000 total career points.', accent: '#60A5FA', icon: 'Gem' },
  { id: 'veteran-player', name: 'Trivia Regular', description: 'Complete 10 full trivia games.', accent: '#38BDF8', icon: 'Medal' },
  { id: 'trivia-legend', name: 'Grand Legend', description: 'Accumulate 25,000 total career points.', accent: '#FBBF24', icon: 'Trophy' },
];

export const CATEGORY_PRESETS = [
  { id: 'arts-literature', name: 'Arts & Literature', color: '#F472B6', icon: 'BookOpen' },
  { id: 'film-tv', name: 'Film & TV', color: '#A78BFA', icon: 'Clapperboard' },
  { id: 'food-drink', name: 'Food & Drink', color: '#FB923C', icon: 'UtensilsCrossed' },
  { id: 'science', name: 'Science', color: '#34D399', icon: 'Atom' },
  { id: 'history', name: 'History', color: '#FBBF24', icon: 'Landmark' },
  { id: 'sports', name: 'Sports', color: '#60A5FA', icon: 'Trophy' },
  { id: 'technology', name: 'Technology', color: '#38BDF8', icon: 'Cpu' },
  { id: 'geography', name: 'Geography', color: '#4ADE80', icon: 'Globe2' },
];

export function sanitizeImageUrl(url: string): string {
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

export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return (level - 1) * (level - 1) * 120;
}

export function xpProgress(xp: number, level: number): { currentInLevel: number; requiredForNext: number; percent: number } {
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  const span = Math.max(120, next - floor);
  const currentInLevel = Math.max(0, xp - floor);
  const percent = Math.min(100, Math.round((currentInLevel / span) * 100));
  return { currentInLevel, requiredForNext: span, percent };
}

export function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getLast7DateKeys(): { dateKey: string; label: string; isToday: boolean }[] {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const out: { dateKey: string; label: string; isToday: boolean }[] = [];
  const now = new Date();
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset));
    out.push({
      dateKey: d.toISOString().slice(0, 10),
      label: days[d.getUTCDay()],
      isToday: offset === 0,
    });
  }
  return out;
}

export function getISOWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function hashPrompt(text: string): string {
  const norm = text.trim().toLowerCase().replace(/\s+/g, ' ');
  let hash = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    hash ^= norm.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `q${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
}

export function generateFriendCode(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  const suffix = hash.toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return `QM-${suffix}`;
}
