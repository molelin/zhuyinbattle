import {
  DEFAULT_LAMB_SKILL_BY_STAGE,
  LAMB_STAGE_ORDER,
  isLambStageId,
  isValidLambSkillId,
} from '../shared/lambPets.ts';
import type { EquippedLambPet, LambSkillId, LambStageId } from '../shared/types.ts';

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
  rescuedStageIds: LambStageId[];
  totalRescues: number;
  equippedSkills: Partial<Record<LambStageId, LambSkillId>>;
}

function saveRescuedLambs(next: RescuedLambProgress): void {
  try {
    localStorage.setItem(RESCUED_LAMBS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadRescuedLambs(): RescuedLambProgress {
  try {
    const raw = localStorage.getItem(RESCUED_LAMBS_KEY);
    if (!raw) return { rescuedStageIds: [], totalRescues: 0, equippedSkills: {} };
    const parsed = JSON.parse(raw) as Partial<RescuedLambProgress>;
    const rescuedStageIds = Array.isArray(parsed.rescuedStageIds)
      ? parsed.rescuedStageIds.filter(isLambStageId)
      : [];
    const totalRescues =
      typeof parsed.totalRescues === 'number' && Number.isFinite(parsed.totalRescues)
        ? Math.max(rescuedStageIds.length, Math.floor(parsed.totalRescues))
        : rescuedStageIds.length;
    const rawEquipped =
      parsed.equippedSkills && typeof parsed.equippedSkills === 'object'
        ? parsed.equippedSkills
        : {};
    const equippedSkills: Partial<Record<LambStageId, LambSkillId>> = {};
    for (const st of LAMB_STAGE_ORDER) {
      const candidate = (rawEquipped as Record<string, unknown>)[st];
      if (isValidLambSkillId(candidate)) {
        equippedSkills[st] = candidate;
      } else if (rescuedStageIds.includes(st)) {
        equippedSkills[st] = DEFAULT_LAMB_SKILL_BY_STAGE[st];
      }
    }
    return { rescuedStageIds, totalRescues, equippedSkills };
  } catch {
    return { rescuedStageIds: [], totalRescues: 0, equippedSkills: {} };
  }
}

export function recordRescuedLamb(stageId: LambStageId): RescuedLambProgress {
  const current = loadRescuedLambs();
  const rescuedStageIds = current.rescuedStageIds.includes(stageId)
    ? current.rescuedStageIds
    : [...current.rescuedStageIds, stageId];
  const equippedSkills: Partial<Record<LambStageId, LambSkillId>> = {
    ...current.equippedSkills,
    ...(current.equippedSkills[stageId]
      ? {}
      : { [stageId]: DEFAULT_LAMB_SKILL_BY_STAGE[stageId] }),
  };
  const next: RescuedLambProgress = {
    rescuedStageIds,
    totalRescues: current.totalRescues + 1,
    equippedSkills,
  };
  saveRescuedLambs(next);
  return next;
}

export function setLambEquippedSkill(
  stageId: LambStageId,
  skillId: LambSkillId,
): RescuedLambProgress {
  const current = loadRescuedLambs();
  const next: RescuedLambProgress = {
    ...current,
    equippedSkills: {
      ...current.equippedSkills,
      [stageId]: skillId,
    },
  };
  saveRescuedLambs(next);
  return next;
}

export function getEquippedLambPets(progress?: RescuedLambProgress): EquippedLambPet[] {
  const p = progress ?? loadRescuedLambs();
  const pets: EquippedLambPet[] = [];
  for (const st of LAMB_STAGE_ORDER) {
    if (!p.rescuedStageIds.includes(st)) continue;
    const skillId = p.equippedSkills[st] ?? DEFAULT_LAMB_SKILL_BY_STAGE[st];
    pets.push({ lambId: st, skillId });
  }
  return pets;
}

export function isAbyssUnlocked(progress?: RescuedLambProgress): boolean {
  const p = progress ?? loadRescuedLambs();
  return LAMB_STAGE_ORDER.every((st) => p.rescuedStageIds.includes(st));
}

const BOSS_AWAKENING_CODEX_KEY = 'zhuyin_travelers_boss_awakening_codex_v1';

export interface BossCodexEntry {
  maxPhaseSeen: 0 | 1 | 2 | 3;
  victories: number;
  lastUpdatedAt: number;
}

export type BossAwakeningCodex = Partial<Record<'ancient_forest' | 'ember_ruins' | 'astral_sanctum' | 'babel_abyss', BossCodexEntry>>;

const VALID_CODEX_STAGES = new Set(['ancient_forest', 'ember_ruins', 'astral_sanctum', 'babel_abyss']);

export function loadBossAwakeningCodex(): BossAwakeningCodex {
  try {
    const raw = localStorage.getItem(BOSS_AWAKENING_CODEX_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<BossCodexEntry>>;
    const result: BossAwakeningCodex = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!VALID_CODEX_STAGES.has(k) || !v || typeof v !== 'object') continue;
      const phase =
        v.maxPhaseSeen === 3 || v.maxPhaseSeen === 2 || v.maxPhaseSeen === 1
          ? v.maxPhaseSeen
          : 0;
      const victories =
        typeof v.victories === 'number' && Number.isFinite(v.victories)
          ? Math.max(0, Math.floor(v.victories))
          : 0;
      result[k as keyof BossAwakeningCodex] = {
        maxPhaseSeen: phase,
        victories,
        lastUpdatedAt: typeof v.lastUpdatedAt === 'number' ? v.lastUpdatedAt : Date.now(),
      };
    }
    return result;
  } catch {
    return {};
  }
}

function saveBossAwakeningCodex(next: BossAwakeningCodex): void {
  try {
    localStorage.setItem(BOSS_AWAKENING_CODEX_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordBossPhaseEncounter(
  stageId: 'ancient_forest' | 'ember_ruins' | 'astral_sanctum' | 'babel_abyss',
  phase: 1 | 2 | 3,
): BossAwakeningCodex {
  const current = loadBossAwakeningCodex();
  const prev = current[stageId] ?? { maxPhaseSeen: 0, victories: 0, lastUpdatedAt: Date.now() };
  if (phase <= prev.maxPhaseSeen) return current;
  const next: BossAwakeningCodex = {
    ...current,
    [stageId]: {
      ...prev,
      maxPhaseSeen: phase,
      lastUpdatedAt: Date.now(),
    },
  };
  saveBossAwakeningCodex(next);
  return next;
}

export function recordBossVictory(
  stageId: 'ancient_forest' | 'ember_ruins' | 'astral_sanctum' | 'babel_abyss',
): BossAwakeningCodex {
  const current = loadBossAwakeningCodex();
  const prev = current[stageId] ?? { maxPhaseSeen: 1, victories: 0, lastUpdatedAt: Date.now() };
  const minClearedPhase: 2 | 3 = stageId === 'babel_abyss' ? 3 : 2;
  const next: BossAwakeningCodex = {
    ...current,
    [stageId]: {
      maxPhaseSeen: Math.max(prev.maxPhaseSeen, minClearedPhase) as 0 | 1 | 2 | 3,
      victories: prev.victories + 1,
      lastUpdatedAt: Date.now(),
    },
  };
  saveBossAwakeningCodex(next);
  return next;
}

