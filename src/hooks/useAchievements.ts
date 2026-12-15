import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ACHIEVEMENTS,
  TRAVELER_TITLES,
  ZHUYIN_POOL_SKINS,
  getDefaultAdventureStats,
  isValidPoolSkinId,
  isValidTitleId,
  type AchievementDefinition,
  type AdventureStats,
  type PoolSkinId,
  type TravelerTitleId,
} from '../shared/achievements.ts';
import type { BattleState, WordSubmitFeedback } from '../shared/types.ts';
import { sound } from '../utils/sound.ts';

const ACHIEVEMENTS_STORAGE_KEY = 'zhuyin_travelers_achievements_v1';

export interface AchievementProfileState {
  stats: AdventureStats;
  unlockedIds: string[];
  unlockedAt: Record<string, number>;
  equippedTitleId: TravelerTitleId;
  equippedPoolSkinId: PoolSkinId;
}

export interface AchievementToastItem {
  toastKey: string;
  achievement: AchievementDefinition;
}

function getDefaultProfile(): AchievementProfileState {
  return {
    stats: getDefaultAdventureStats(),
    unlockedIds: [],
    unlockedAt: {},
    equippedTitleId: 'wanderer',
    equippedPoolSkinId: 'classic_filigree',
  };
}

function loadProfile(): AchievementProfileState {
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return getDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<AchievementProfileState>;
    const baseStats = getDefaultAdventureStats();
    const mergedStats: AdventureStats = {
      ...baseStats,
      ...(parsed.stats ?? {}),
      clearedStages: Array.isArray(parsed.stats?.clearedStages) ? parsed.stats.clearedStages : [],
      jobsWon: Array.isArray(parsed.stats?.jobsWon) ? parsed.stats.jobsWon : [],
    };
    const unlockedIds = Array.isArray(parsed.unlockedIds)
      ? parsed.unlockedIds.filter((id): id is string => typeof id === 'string')
      : [];
    const unlockedAt: Record<string, number> =
      parsed.unlockedAt && typeof parsed.unlockedAt === 'object' ? parsed.unlockedAt : {};

    const profile: AchievementProfileState = {
      stats: mergedStats,
      unlockedIds,
      unlockedAt,
      equippedTitleId: isValidTitleId(parsed.equippedTitleId) ? parsed.equippedTitleId : 'wanderer',
      equippedPoolSkinId: isValidPoolSkinId(parsed.equippedPoolSkinId)
        ? parsed.equippedPoolSkinId
        : 'classic_filigree',
    };
    return profile;
  } catch {
    return getDefaultProfile();
  }
}

function saveProfile(profile: AchievementProfileState): void {
  try {
    localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore localStorage quota restrictions
  }
}

function evaluateNewUnlocks(
  stats: AdventureStats,
  existingUnlockedIds: string[],
): AchievementDefinition[] {
  const existingSet = new Set(existingUnlockedIds);
  const newlyUnlocked: AchievementDefinition[] = [];
  for (const ach of ACHIEVEMENTS) {
    if (existingSet.has(ach.id)) continue;
    if (ach.getProgress(stats) >= ach.target) {
      newlyUnlocked.push(ach);
    }
  }
  return newlyUnlocked;
}

export interface AchievementsApi {
  profile: AchievementProfileState;
  unlockedTitleIds: Set<TravelerTitleId>;
  unlockedSkinIds: Set<PoolSkinId>;
  toasts: AchievementToastItem[];
  battleNewUnlocks: AchievementDefinition[];
  dismissToast: (toastKey: string) => void;
  clearBattleNewUnlocks: () => void;
  equipTitle: (titleId: TravelerTitleId) => void;
  equipPoolSkin: (skinId: PoolSkinId) => void;
  recordWordEvent: (feedback: WordSubmitFeedback, currentPoolSize: number) => void;
  syncCombatantStats: (battle: BattleState, myCombatantId: string | null) => void;
  recordBattleResult: (battle: BattleState, myCombatantId: string | null) => void;
}

export function useAchievements(): AchievementsApi {
  const [profile, setProfile] = useState<AchievementProfileState>(() => loadProfile());
  const [toasts, setToasts] = useState<AchievementToastItem[]>([]);
  const [battleNewUnlocks, setBattleNewUnlocks] = useState<AchievementDefinition[]>([]);

  // Deduplication sets & per-battle monotonic sync counters so re-renders / WebSocket ticks never double-count or drop events
  const seenWordIdsRef = useRef<Set<string>>(new Set());
  const syncedBattleCountersRef = useRef<
    Map<string, { skillsCast: number; breaksTriggered: number }>
  >(new Map());
  const seenBattleEndIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  const unlockedTitleIds = useMemo(() => {
    const set = new Set<TravelerTitleId>();
    for (const t of Object.values(TRAVELER_TITLES)) {
      if (t.isDefault) set.add(t.id);
    }
    const unlockedSet = new Set(profile.unlockedIds);
    for (const ach of ACHIEVEMENTS) {
      if (unlockedSet.has(ach.id) && ach.rewardTitleId) {
        set.add(ach.rewardTitleId);
      }
    }
    return set;
  }, [profile.unlockedIds]);

  const unlockedSkinIds = useMemo(() => {
    const set = new Set<PoolSkinId>();
    for (const s of Object.values(ZHUYIN_POOL_SKINS)) {
      if (s.isDefault) set.add(s.id);
    }
    const unlockedSet = new Set(profile.unlockedIds);
    for (const ach of ACHIEVEMENTS) {
      if (unlockedSet.has(ach.id) && ach.rewardSkinId) {
        set.add(ach.rewardSkinId);
      }
    }
    return set;
  }, [profile.unlockedIds]);

  const pushUnlocks = useCallback((unlockedList: AchievementDefinition[]) => {
    if (unlockedList.length === 0) return;
    sound.playAchievement();
    const now = Date.now();
    const newToasts: AchievementToastItem[] = unlockedList.map((ach, idx) => ({
      toastKey: `${ach.id}_${now}_${idx}`,
      achievement: ach,
    }));

    setToasts((prev) => [...prev, ...newToasts].slice(-4));
    setBattleNewUnlocks((prev) => {
      const existing = new Set(prev.map((a) => a.id));
      const added = unlockedList.filter((a) => !existing.has(a.id));
      return added.length > 0 ? [...prev, ...added] : prev;
    });

    for (const item of newToasts) {
      setTimeout(() => {
        setToasts((curr) => curr.filter((t) => t.toastKey !== item.toastKey));
      }, 5200);
    }
  }, []);

  const applyStatsUpdate = useCallback(
    (updater: (prev: AdventureStats) => AdventureStats) => {
      let discovered: AchievementDefinition[] = [];
      setProfile((prev) => {
        const nextStats = updater(prev.stats);
        const newlyUnlocked = evaluateNewUnlocks(nextStats, prev.unlockedIds);
        discovered = newlyUnlocked;
        if (newlyUnlocked.length === 0) {
          return { ...prev, stats: nextStats };
        }
        const now = Date.now();
        const nextUnlockedAt = { ...prev.unlockedAt };
        for (const ach of newlyUnlocked) {
          nextUnlockedAt[ach.id] = now;
        }
        return {
          ...prev,
          stats: nextStats,
          unlockedIds: [...prev.unlockedIds, ...newlyUnlocked.map((a) => a.id)],
          unlockedAt: nextUnlockedAt,
        };
      });
      if (discovered.length > 0) {
        pushUnlocks(discovered);
      }
    },
    [pushUnlocks],
  );

  const recordWordEvent = useCallback(
    (feedback: WordSubmitFeedback, currentPoolSize: number) => {
      if (!feedback.ok) return;
      if (seenWordIdsRef.current.has(feedback.id)) return;
      seenWordIdsRef.current.add(feedback.id);
      if (seenWordIdsRef.current.size > 400) {
        const recent = Array.from(seenWordIdsRef.current).slice(-200);
        seenWordIdsRef.current = new Set(recent);
      }

      const isBible =
        feedback.category === 'bible' ||
        Boolean(feedback.isBibleAndIdiom) ||
        Boolean(feedback.bibleRef);
      const isIdiom =
        feedback.category === 'idiom' || Boolean(feedback.isBibleAndIdiom);

      applyStatsUpdate((s) => ({
        ...s,
        totalWords: s.totalWords + 1,
        bibleWords: s.bibleWords + (isBible ? 1 : 0),
        idiomWords: s.idiomWords + (isIdiom ? 1 : 0),
        weaknessHits: s.weaknessHits + (feedback.hitWeakness ? 1 : 0),
        maxPoolSize: Math.max(s.maxPoolSize, currentPoolSize),
      }));
    },
    [applyStatsUpdate],
  );

  const syncCombatantStats = useCallback(
    (battle: BattleState, myCombatantId: string | null) => {
      if (!myCombatantId) return;
      const me = battle.combatants.find((c) => c.id === myCombatantId);
      if (!me) return;

      const curSkills = me.stats?.skillsCast ?? 0;
      const curBreaks = me.stats?.breaksTriggered ?? 0;
      const myPoolSize = battle.poolsByCombatantId[myCombatantId]?.length ?? 13;

      const prev = syncedBattleCountersRef.current.get(battle.id) ?? {
        skillsCast: 0,
        breaksTriggered: 0,
      };
      const skillsDelta = Math.max(0, curSkills - prev.skillsCast);
      const breaksDelta = Math.max(0, curBreaks - prev.breaksTriggered);

      if (skillsDelta === 0 && breaksDelta === 0) {
        return;
      }

      syncedBattleCountersRef.current.set(battle.id, {
        skillsCast: Math.max(prev.skillsCast, curSkills),
        breaksTriggered: Math.max(prev.breaksTriggered, curBreaks),
      });
      if (syncedBattleCountersRef.current.size > 24) {
        const firstKey = syncedBattleCountersRef.current.keys().next().value;
        if (firstKey && firstKey !== battle.id) {
          syncedBattleCountersRef.current.delete(firstKey);
        }
      }

      applyStatsUpdate((s) => ({
        ...s,
        skillsCast: s.skillsCast + skillsDelta,
        totalBreaks: s.totalBreaks + breaksDelta,
        maxPoolSize: Math.max(s.maxPoolSize, myPoolSize),
      }));
    },
    [applyStatsUpdate],
  );

  const recordBattleResult = useCallback(
    (battle: BattleState, myCombatantId: string | null) => {
      if (battle.status === 'ongoing') return;
      if (seenBattleEndIdsRef.current.has(battle.id)) return;
      seenBattleEndIdsRef.current.add(battle.id);

      const me = myCombatantId
        ? battle.combatants.find((c) => c.id === myCombatantId) ?? null
        : null;
      const myPoolSize = myCombatantId
        ? (battle.poolsByCombatantId[myCombatantId]?.length ?? 13)
        : 13;

      const isPvpWin =
        battle.mode === 'pvp' &&
        Boolean(me) &&
        Boolean(battle.winnerTeam) &&
        battle.winnerTeam === me?.team;
      const isBossWin = battle.mode !== 'pvp' && battle.status === 'victory';
      const elapsedSec = Math.max(
        1,
        Math.round((battle.durationMs - battle.timeRemainingMs) / 1000),
      );

      applyStatsUpdate((s) => {
        const nextCleared =
          isBossWin && !s.clearedStages.includes(battle.stageId)
            ? [...s.clearedStages, battle.stageId]
            : s.clearedStages;

        const nextFastest =
          isBossWin
            ? s.fastestBossClearSec === null
              ? elapsedSec
              : Math.min(s.fastestBossClearSec, elapsedSec)
            : s.fastestBossClearSec;

        const nextJobsWon =
          (isBossWin || isPvpWin) && me?.jobId && !s.jobsWon.includes(me.jobId)
            ? [...s.jobsWon, me.jobId]
            : s.jobsWon;

        return {
          ...s,
          maxPoolSize: Math.max(s.maxPoolSize, myPoolSize),
          clearedStages: nextCleared,
          bossVictories: s.bossVictories + (isBossWin ? 1 : 0),
          fastestBossClearSec: nextFastest,
          coopVictories: s.coopVictories + (isBossWin && battle.mode === 'coop' ? 1 : 0),
          pvpVictories: s.pvpVictories + (isPvpWin ? 1 : 0),
          jobsWon: nextJobsWon,
        };
      });
    },
    [applyStatsUpdate],
  );

  const equipTitle = useCallback(
    (titleId: TravelerTitleId) => {
      if (!unlockedTitleIds.has(titleId)) return;
      sound.playConfirm();
      setProfile((prev) => ({ ...prev, equippedTitleId: titleId }));
    },
    [unlockedTitleIds],
  );

  const equipPoolSkin = useCallback(
    (skinId: PoolSkinId) => {
      if (!unlockedSkinIds.has(skinId)) return;
      sound.playConfirm();
      setProfile((prev) => ({ ...prev, equippedPoolSkinId: skinId }));
    },
    [unlockedSkinIds],
  );

  const dismissToast = useCallback((toastKey: string) => {
    setToasts((curr) => curr.filter((t) => t.toastKey !== toastKey));
  }, []);

  const clearBattleNewUnlocks = useCallback(() => {
    setBattleNewUnlocks([]);
  }, []);

  return {
    profile,
    unlockedTitleIds,
    unlockedSkinIds,
    toasts,
    battleNewUnlocks,
    dismissToast,
    clearBattleNewUnlocks,
    equipTitle,
    equipPoolSkin,
    recordWordEvent,
    syncCombatantStats,
    recordBattleResult,
  };
}
