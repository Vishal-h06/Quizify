const PLAYER_ID_STORAGE_KEY = 'qm_player_id';
const PLAYER_NAME_STORAGE_KEY = 'qm_player_name';
const VALID_PLAYER_ID_REGEX = /^[a-zA-Z0-9_-]{4,128}$/;

export function getOrCreatePlayerId(): string {
  if (typeof window === 'undefined') {
    return 'player_default';
  }
  try {
    const existing = window.localStorage.getItem(PLAYER_ID_STORAGE_KEY);
    if (existing && VALID_PLAYER_ID_REGEX.test(existing)) {
      return existing;
    }
    const rand =
      typeof window.crypto !== 'undefined' && typeof window.crypto.randomUUID === 'function'
        ? window.crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    const nextId = `player_${rand}`;
    window.localStorage.setItem(PLAYER_ID_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return 'player_local';
  }
}

export function setStoredPlayerId(nextId: string): string {
  const clean = nextId.trim();
  if (!VALID_PLAYER_ID_REGEX.test(clean)) {
    throw new Error('Player ID must be 4-128 characters using letters, numbers, underscores, or hyphens.');
  }
  try {
    window.localStorage.setItem(PLAYER_ID_STORAGE_KEY, clean);
  } catch {
    // ignore storage quota errors
  }
  return clean;
}

export function getStoredPlayerName(): string {
  if (typeof window === 'undefined') return 'Trivia Player';
  try {
    return window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY) || 'Trivia Player';
  } catch {
    return 'Trivia Player';
  }
}

export function setStoredPlayerName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, name.trim().slice(0, 40) || 'Trivia Player');
  } catch {
    // ignore
  }
}
