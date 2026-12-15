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

const RESCUED_LAMBS_KEY = 'zhuyin_travelers_rescued_lambs_v1';

export interface RescuedLambProgress {
  rescuedStageIds: string[];
  totalRescues: number;
}

export function loadRescuedLambs(): RescuedLambProgress {
  try {
    const raw = localStorage.getItem(RESCUED_LAMBS_KEY);
    if (!raw) return { rescuedStageIds: [], totalRescues: 0 };
    const parsed = JSON.parse(raw) as Partial<RescuedLambProgress>;
    const rescuedStageIds = Array.isArray(parsed.rescuedStageIds)
      ? parsed.rescuedStageIds.filter((id): id is string => typeof id === 'string')
      : [];
    const totalRescues =
      typeof parsed.totalRescues === 'number' && Number.isFinite(parsed.totalRescues)
        ? Math.max(rescuedStageIds.length, Math.floor(parsed.totalRescues))
        : rescuedStageIds.length;
    return { rescuedStageIds, totalRescues };
  } catch {
    return { rescuedStageIds: [], totalRescues: 0 };
  }
}

export function recordRescuedLamb(stageId: string): RescuedLambProgress {
  const current = loadRescuedLambs();
  const rescuedStageIds = current.rescuedStageIds.includes(stageId)
    ? current.rescuedStageIds
    : [...current.rescuedStageIds, stageId];
  const next: RescuedLambProgress = {
    rescuedStageIds,
    totalRescues: current.totalRescues + 1,
  };
  try {
    localStorage.setItem(RESCUED_LAMBS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

