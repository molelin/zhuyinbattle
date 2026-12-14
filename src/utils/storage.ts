const NICKNAME_KEY = 'zhuyin_travelers_nickname_v1';
const PLAYER_ID_KEY = 'zhuyin_travelers_player_id_v1';

export function loadNickname(): string {
  try {
    const saved = localStorage.getItem(NICKNAME_KEY);
    if (saved && saved.trim()) return saved.slice(0, 14);
    return '旅人';
  } catch {
    return '旅人';
  }
}

export function saveNickname(nickname: string): void {
  try {
    localStorage.setItem(NICKNAME_KEY, nickname.slice(0, 14));
  } catch {
    // Ignore storage quota errors
  }
}

export function getOrCreatePlayerId(): string {
  try {
    const existing = sessionStorage.getItem(PLAYER_ID_KEY);
    if (existing) return existing;
    const created = `plr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    sessionStorage.setItem(PLAYER_ID_KEY, created);
    return created;
  } catch {
    return `plr_${Math.random().toString(36).slice(2, 9)}`;
  }
}
