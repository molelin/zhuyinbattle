import {
  TIME_OF_DAY_DEFS,
  WEATHER_DEFS,
  computeAtmosphereForElapsed,
  createInitialAtmosphere,
} from './atmosphere.ts';
import {
  findCuratedFormableWords,
  generatePersonalPool,
  getCategoryLabel,
  getHitWeaknesses,
  reshufflePoolPreservingCount,
  unlockNextZhuyinSymbol,
} from './dictionary.ts';
import {
  JOBS,
  STAGES,
  generateVocabularyWeaknesses,
  getBossPartyScaling,
} from './jobs.ts';
import { LAMB_SKILLS, LOST_LAMB_DEFS } from './lambPets.ts';
import type {
  ActionAnimation,
  AstralDecreeKind,
  BattleLambPetState,
  BattleLogEntry,
  BattleMvpSummary,
  BattlePing,
  BattlePingKind,
  BattleState,
  BossIntent,
  BossMechanicState,
  Combatant,
  CombatantBattleStats,
  CombatantRadarScores,
  CombatantRankingRow,
  CombatantWordMix,
  CreativeAwardTone,
  DictionarySettings,
  EquippedLambPet,
  FloatingEvent,
  GameMode,
  HeatedTileEntry,
  JobId,
  RoomSlot,
  StageId,
  TeamSide,
  TeamSynergyEvent,
  TeamSynergyState,
  Weakness,
  WordEntry,
  WordSubmitFeedback,
  ZhuyinTile,
} from './types.ts';

const STAGE1_REGEN_CHANNEL_MS = 8_000;
const STAGE1_REGEN_TICK_MS = 2_000;
const STAGE1_REGEN_COOLDOWN_MS = 22_000;

const STAGE2_BREATH_CHARGE_P1_MS = 14_000;
const STAGE2_BREATH_CHARGE_P2_MS = 12_000;
const STAGE2_BREATH_COOLDOWN_P1_MS = 26_000;
const STAGE2_BREATH_COOLDOWN_P2_MS = 22_000;
const STAGE2_LAVA_TILE_DURATION_MS = 22_000;
const STAGE2_LAVA_COOLDOWN_P1_MS = 17_000;
const STAGE2_LAVA_COOLDOWN_P2_MS = 14_000;

const STAGE3_DECREE_DURATION_MS = 18_000;
const STAGE3_ABSORB_INTERVAL_MS = 20_000;
const STAGE3_MIN_SAFE_POOL_SIZE = 8;

const ABYSS_BREATH_CHARGE_MS = 12_500;
const ABYSS_BREATH_COOLDOWN_MS = 24_000;
const ABYSS_VOID_PULSE_INTERVAL_MS = 10_000;

export const REVIVE_BASE_DURATION_MS = 8_000;
export const REVIVE_LAMB_SPEED_MULTIPLIER = 0.5;
const REVIVE_DECAY_RATE = 0.35;
const REVIVE_POST_INVINCIBLE_MS = 3_000;
const REVIVE_HP_RATIO_COOP = 0.48;
const REVIVE_HP_RATIO_PVP = 0.35;

export function getActiveSilencedSymbol(bossMechanic?: BossMechanicState): string | null {
  if (bossMechanic?.activeDecree === 'silence_symbol' && bossMechanic.silencedSymbol) {
    return bossMechanic.silencedSymbol;
  }
  return null;
}

export function getEffectivePoolForVerification(
  pool: ZhuyinTile[],
  bossMechanic?: BossMechanicState,
): ZhuyinTile[] {
  const silenced = getActiveSilencedSymbol(bossMechanic);
  if (!silenced) return pool;
  return pool.filter((t) => t.kind === 'wildcard' || t.symbol !== silenced);
}

function getAstralDecreeLabel(decree: AstralDecreeKind, silencedSymbol?: string | null): string {
  if (decree === 'long_word') return '長言之律（3字+增傷破盾）';
  if (decree === 'bible_trial') return '聖言試煉（僅聖經詞有效・爆發回血）';
  return silencedSymbol ? `失語靜默（封鎖「${silencedSymbol}」）` : '失語靜默';
}

function pickSilenceSymbolFromPools(
  poolsByCombatantId: Record<string, ZhuyinTile[]>,
  combatants: Combatant[],
  prevSymbol?: string | null,
): string | null {
  const heroes = combatants.filter((c) => c.alive && c.team === 'party');
  const freq = new Map<string, number>();
  for (const hero of heroes) {
    const pool = (poolsByCombatantId[hero.id] ?? []).filter((t) => t.kind !== 'wildcard');
    if (pool.length <= STAGE3_MIN_SAFE_POOL_SIZE) continue;
    for (const tile of pool) {
      if (tile.kind === 'medial') continue; // never silence medials ㄧㄨㄩ
      freq.set(tile.symbol, (freq.get(tile.symbol) ?? 0) + 1);
    }
  }
  const candidates = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([sym]) => sym)
    .filter((sym) => sym !== prevSymbol);
  if (candidates.length === 0) return null;
  const topSlice = candidates.slice(0, Math.min(5, candidates.length));
  return topSlice[Math.floor(Math.random() * topSlice.length)];
}

function pickNextAstralDecree(
  prevDecree: AstralDecreeKind | null | undefined,
  prevSilenced: string | null | undefined,
  dictSettings: DictionarySettings,
  poolsByCombatantId: Record<string, ZhuyinTile[]>,
  combatants: Combatant[],
): { decree: AstralDecreeKind; silencedSymbol: string | null } {
  const order: AstralDecreeKind[] = dictSettings.bible
    ? ['long_word', 'bible_trial', 'silence_symbol']
    : ['long_word', 'silence_symbol'];
  const prevIdx = prevDecree ? order.indexOf(prevDecree) : -1;
  const nextDecree = order[(prevIdx + 1) % order.length];
  if (nextDecree === 'silence_symbol') {
    const sym = pickSilenceSymbolFromPools(poolsByCombatantId, combatants, prevSilenced);
    if (!sym) {
      return { decree: 'long_word', silencedSymbol: null };
    }
    return { decree: 'silence_symbol', silencedSymbol: sym };
  }
  return { decree: nextDecree, silencedSymbol: null };
}

function pickAbsorbableTileFromPool(pool: ZhuyinTile[]): ZhuyinTile | null {
  const nonWild = pool.filter((t) => t.kind !== 'wildcard');
  if (nonWild.length <= STAGE3_MIN_SAFE_POOL_SIZE) return null;

  const initials = nonWild.filter((t) => t.kind === 'initial');
  const medials = nonWild.filter((t) => t.kind === 'medial');
  const finals = nonWild.filter((t) => t.kind === 'final');

  const removable: ZhuyinTile[] = [];
  if (initials.length > 3) removable.push(...initials);
  if (finals.length > 3) removable.push(...finals);
  if (removable.length === 0 && medials.length > 2) removable.push(...medials);
  if (removable.length === 0) {
    if (initials.length > 2) removable.push(...initials);
    if (finals.length > 2) removable.push(...finals);
  }
  if (removable.length === 0) return null;
  return removable[Math.floor(Math.random() * removable.length)];
}

function createInitialBossMechanic(
  mode: GameMode,
  stageId: StageId,
): BossMechanicState | undefined {
  if (mode === 'pvp') return undefined;
  if (stageId === 'ancient_forest') {
    return {
      regenCooldownMs: 0,
      regenChannelMs: 0,
      regenChannelMaxMs: STAGE1_REGEN_CHANNEL_MS,
      regenTickAccumMs: 0,
    };
  }
  if (stageId === 'ember_ruins') {
    return {
      breathCooldownMs: 20_000,
      breathChargeMs: 0,
      breathChargeMaxMs: STAGE2_BREATH_CHARGE_P1_MS,
      lavaCooldownMs: 12_000,
      heatedTilesByCombatantId: {},
    };
  }
  if (stageId === 'babel_abyss') {
    // Deep Abyss Phase 1: Embers + Astral Decrees simultaneously
    return {
      activeDecree: 'long_word',
      decreeRemainingMs: STAGE3_DECREE_DURATION_MS,
      decreeMaxMs: STAGE3_DECREE_DURATION_MS,
      silencedSymbol: null,
      lavaCooldownMs: 12_000,
      heatedTilesByCombatantId: {},
      breathCooldownMs: 18_000,
      breathChargeMs: 0,
      breathChargeMaxMs: ABYSS_BREATH_CHARGE_MS,
      absorbCooldownMs: STAGE3_ABSORB_INTERVAL_MS,
      absorbIntervalMs: STAGE3_ABSORB_INTERVAL_MS,
      lastAbsorbedEvent: null,
      absorbedCountByCombatantId: {},
      abyssVoidPulseMs: ABYSS_VOID_PULSE_INTERVAL_MS,
      abyssVoidPulseIntervalMs: ABYSS_VOID_PULSE_INTERVAL_MS,
      lambResonanceActive: false,
    };
  }
  // astral_sanctum: Phase 1 starts immediately with 星界律法 (長言之律)
  return {
    activeDecree: 'long_word',
    decreeRemainingMs: STAGE3_DECREE_DURATION_MS,
    decreeMaxMs: STAGE3_DECREE_DURATION_MS,
    silencedSymbol: null,
    absorbCooldownMs: STAGE3_ABSORB_INTERVAL_MS,
    absorbIntervalMs: STAGE3_ABSORB_INTERVAL_MS,
    lastAbsorbedEvent: null,
    absorbedCountByCombatantId: {},
  };
}

function createEmptyBattleStats(): CombatantBattleStats {
  return {
    damageDealt: 0,
    healingDone: 0,
    shieldGranted: 0,
    shieldsBroken: 0,
    breaksTriggered: 0,
    weaknessHits: 0,
    skillsCast: 0,
    partySupportCount: 0,
    highestSingleHit: 0,
    bibleWordsCount: 0,
    idiomWordsCount: 0,
    generalWordsCount: 0,
    ultimatesCast: 0,
    damageTaken: 0,
    lastActionElapsedMs: 0,
    longestIdleMs: 0,
    landedKillingBlow: false,
  };
}

export const MATCH_DURATION_MS = 240_000; // 4 minutes for Solo / Co-op PvE raids
export const ABYSS_MATCH_DURATION_MS = 300_000; // 5 minutes for 3-phase Abyss final boss
export const PVP_MATCH_DURATION_MS = 180_000; // 3 minutes for PvP arena
export const BREAK_DURATION_MS = 10_000; // 10s Boss BREAK stun window
export const PVP_BREAK_DURATION_MS = 6_000; // 6s PvP BREAK window (fairer & tactical)
export const REDRAW_COOLDOWN_MS = 12_000; // 12s manual pool shuffle cooldown

let uidSeq = 1;
function nextId(prefix: string): string {
  uidSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidSeq}`;
}

function getElapsedMs(battle: BattleState): number {
  return Math.max(0, battle.durationMs - battle.timeRemainingMs);
}

function getElapsedSec(battle: BattleState): number {
  return Math.max(0, Math.round(getElapsedMs(battle) / 1000));
}

function formatBreakLabel(breakMs: number): string {
  const sec = breakMs / 1000;
  return `BREAK 破防 ${Number.isInteger(sec) ? sec : sec.toFixed(1)}s!`;
}

function getBossRecoveryAtb(partySize: number): number {
  if (partySize >= 4) return 45;
  if (partySize === 3) return 35;
  if (partySize === 2) return 22;
  return 10;
}

function getAllEnemyWeaknesses(combatants: Combatant[], actorTeam: TeamSide): Weakness[] {
  const enemies = combatants.filter((c) => c.alive && c.team !== actorTeam);
  return enemies.flatMap((e) => e.weaknesses);
}

function getJobPreferredCategory(jobId?: JobId): 'general' | 'bible' | 'idiom' | undefined {
  if (jobId === 'scholar') return 'idiom';
  if (jobId === 'cleric') return 'bible';
  return undefined;
}

function createHeroCombatant(
  slot: RoomSlot,
  mode: GameMode,
  dictSettings: DictionarySettings,
): Combatant {
  const job = JOBS[slot.jobId];
  const maxHp = Math.round(job.maxHp * (mode === 'pvp' ? 3.2 : 1.0));
  const shields = mode === 'pvp' ? 5 : 3;
  const weaknesses = mode === 'pvp' ? [] : generateVocabularyWeaknesses(3, dictSettings);
  const revealedWeaknessIds = weaknesses.map((w) => w.id);

  return {
    id: slot.id,
    playerId: slot.playerId,
    name: slot.name,
    titleId: slot.titleId,
    isBot: slot.isBot,
    isMonster: false,
    jobId: slot.jobId,
    team: mode === 'pvp' ? slot.team : 'party',
    hp: maxHp,
    maxHp,
    atk: job.atk,
    energy: 3,
    maxEnergy: 10,
    atb: 0,
    shields,
    maxShields: shields,
    weaknesses,
    revealedWeaknessIds,
    isBroken: false,
    breakRemainingMs: 0,
    redrawCooldownMs: 0,
    wordsSubmittedCount: 0,
    stats: createEmptyBattleStats(),
    buffs: {
      atkUpMs: 0,
      atkDownMs: 0,
      hasteMs: 0,
      guardMs: 0,
      invincibleMs: 0,
      vulnMs: 0,
      shieldHp: 0,
      poisonMs: 0,
      poisonTickAccumMs: 0,
      poisonDmgPerTick: 0,
      burnMs: 0,
      burnTickAccumMs: 0,
      burnDmgPerTick: 0,
    },
    alive: true,
  };
}

function createBossCombatant(
  stageId: StageId,
  partySize: number,
  dictSettings: DictionarySettings,
): Combatant {
  const bp = STAGES[stageId].boss;
  const scaling = getBossPartyScaling(partySize);

  const maxHp = Math.round(bp.baseHp * scaling.hpMultiplier);
  const maxShields = Math.max(3, bp.baseShields + scaling.shieldBonus);
  const weaknesses = generateVocabularyWeaknesses(
    bp.weaknessCount,
    dictSettings,
    bp.preferredInitials,
    [],
    stageId,
  );
  const revealedWeaknessIds = weaknesses.map((w) => w.id);

  return {
    id: `boss_${bp.key}`,
    playerId: null,
    name: bp.name,
    isBot: true,
    isMonster: true,
    monsterKey: bp.key,
    team: 'enemy',
    hp: maxHp,
    maxHp,
    atk: Math.round(bp.baseAtk * scaling.atkMultiplier),
    energy: 0,
    maxEnergy: 10,
    atb: 15,
    nextIntent: bp.phase1Intents[0],
    shields: maxShields,
    maxShields,
    weaknesses,
    revealedWeaknessIds,
    isBroken: false,
    breakRemainingMs: 0,
    redrawCooldownMs: 0,
    wordsSubmittedCount: 0,
    stats: createEmptyBattleStats(),
    buffs: {
      atkUpMs: 0,
      atkDownMs: 0,
      hasteMs: 0,
      guardMs: 0,
      invincibleMs: 0,
      vulnMs: 0,
      shieldHp: 0,
      poisonMs: 0,
      poisonTickAccumMs: 0,
      poisonDmgPerTick: 0,
      burnMs: 0,
      burnTickAccumMs: 0,
      burnDmgPerTick: 0,
    },
    alive: true,
  };
}

export function createInitialBattleState(params: {
  mode: GameMode;
  stageId: StageId;
  dictSettings: DictionarySettings;
  slots: RoomSlot[];
  lambPets?: EquippedLambPet[];
}): BattleState {
  const { mode, stageId, dictSettings, slots, lambPets: equippedLambs } = params;
  const heroes = slots.map((s) => createHeroCombatant(s, mode, dictSettings));
  const boss = mode === 'pvp' ? [] : [createBossCombatant(stageId, heroes.length, dictSettings)];
  const combatants = [...heroes, ...boss];

  const poolsByCombatantId: Record<string, ZhuyinTile[]> = {};
  const hintWordByCombatantId: Record<string, string> = {};
  const lastUnlockedByCombatantId: Record<string, { symbol: string; timestamp: number } | null> = {};

  for (const hero of heroes) {
    const enemyWeaknesses = getAllEnemyWeaknesses(combatants, hero.team);
    const { pool, hintSeedWord } = generatePersonalPool(dictSettings, enemyWeaknesses, {
      preferCategory: getJobPreferredCategory(hero.jobId),
      targetInitials: 6,
      targetMedials: 2,
      targetFinals: 5,
    });
    poolsByCombatantId[hero.id] = pool;
    hintWordByCombatantId[hero.id] = hintSeedWord;
    lastUnlockedByCombatantId[hero.id] = null;
  }

  const activeLambPets: BattleLambPetState[] =
    mode !== 'pvp' && Array.isArray(equippedLambs) && equippedLambs.length > 0
      ? equippedLambs
          .filter((cfg) => Boolean(LAMB_SKILLS[cfg.skillId]))
          .slice(0, 3)
          .map((cfg, idx) => {
            const def = LOST_LAMB_DEFS[cfg.lambId];
            const skill = LAMB_SKILLS[cfg.skillId];
            const maxCooldownMs = skill.cooldownSec * 1000;
            return {
              id: `lamb_${cfg.lambId}`,
              lambId: cfg.lambId,
              name: def.name,
              skillId: cfg.skillId,
              team: 'party',
              cooldownMs: Math.min(maxCooldownMs, 7_000 + idx * 6_000),
              maxCooldownMs,
              actionState: 'idle',
              targetCombatantId: null,
              actionTimerMs: 0,
            };
          })
      : [];

  const stage = STAGES[stageId];
  const partySize = Math.max(1, heroes.length);
  const scaling = getBossPartyScaling(partySize);
  const bossUnit = boss[0];
  const initialAtmosphere = createInitialAtmosphere(stageId);
  const atmoIntro = initialAtmosphere
    ? ` 天象：【${TIME_OF_DAY_DEFS[initialAtmosphere.timeOfDay].name}】・【${WEATHER_DEFS[initialAtmosphere.weather].name}】`
    : '';
  const lambIntro =
    activeLambPets.length > 0
      ? ` 同行小羊：${activeLambPets
          .map((p) => `${p.name}（${LAMB_SKILLS[p.skillId].name}）`)
          .join('、')}`
      : '';
  const matchDurationMs =
    mode === 'pvp'
      ? PVP_MATCH_DURATION_MS
      : stageId === 'babel_abyss'
        ? ABYSS_MATCH_DURATION_MS
        : MATCH_DURATION_MS;
  const durationMinutes = Math.round(matchDurationMs / 60_000);
  const introText =
    mode === 'pvp'
      ? `3 分鐘即時競技開始！連續打字集滿 0–10 能量、每詞解鎖 +1 注音，隨時施放技能對決！${atmoIntro}`
      : `【${scaling.tierLabel}・${partySize}人】${durationMinutes} 分鐘討伐「${stage.boss.name}」（HP ${bossUnit.maxHp.toLocaleString()}・護盾 ${bossUnit.maxShields}・攻勢 ×${scaling.atbSpeedMultiplier.toFixed(2)}）開始！${atmoIntro}${lambIntro}`;

  return {
    id: nextId('battle'),
    mode,
    stageId,
    dictSettings,
    partySize,
    breakDurationMs: mode === 'pvp' ? PVP_BREAK_DURATION_MS : scaling.breakDurationMs,
    durationMs: matchDurationMs,
    timeRemainingMs: matchDurationMs,
    introDurationMs: mode === 'pvp' ? 4_600 : 7_200,
    introRemainingMs: mode === 'pvp' ? 4_600 : 7_200,
    bossPhase: 1,
    phaseBanner: null,
    bossMechanic: createInitialBossMechanic(mode, stageId),
    atmosphere: initialAtmosphere,
    combatants,
    poolsByCombatantId,
    hintWordByCombatantId,
    lastUnlockedByCombatantId,
    usedWords: [],
    spelledWordsByCombatantId: {},
    paused: false,
    pausedBy: null,
    status: 'ongoing',
    logs: [{ id: nextId('log'), elapsedSec: 0, text: introText, accent: 'gold' }],
    lastAnimation: null,
    lastWordEvent: null,
    recentFloatingEvents: [],
    totalBreaks: 0,
    totalDamageDealt: 0,
    castHistory: [],
    ...(activeLambPets.length > 0 ? { lambPets: activeLambPets } : {}),
  };
}

/**
 * Strips private personal card pools of OTHER players before sending state over WebSocket.
 */
export function sanitizeBattleForPlayer(
  battle: BattleState,
  viewerCombatantId: string | null,
): BattleState {
  const poolsByCombatantId: Record<string, ZhuyinTile[]> = {};
  const hintWordByCombatantId: Record<string, string> = {};
  const lastUnlockedByCombatantId: Record<string, { symbol: string; timestamp: number } | null> = {};

  if (viewerCombatantId && battle.poolsByCombatantId[viewerCombatantId]) {
    poolsByCombatantId[viewerCombatantId] = battle.poolsByCombatantId[viewerCombatantId];
    hintWordByCombatantId[viewerCombatantId] =
      battle.hintWordByCombatantId[viewerCombatantId] ?? '';
    lastUnlockedByCombatantId[viewerCombatantId] =
      battle.lastUnlockedByCombatantId[viewerCombatantId] ?? null;
  }

  let sanitizedBossMechanic = battle.bossMechanic;
  if (battle.bossMechanic) {
    const heatedMap = battle.bossMechanic.heatedTilesByCombatantId;
    const filteredHeated: Record<string, HeatedTileEntry[]> | undefined = heatedMap
      ? viewerCombatantId && heatedMap[viewerCombatantId]
        ? { [viewerCombatantId]: heatedMap[viewerCombatantId] }
        : {}
      : undefined;

    const lastAbs = battle.bossMechanic.lastAbsorbedEvent;
    const filteredAbsorbed =
      lastAbs && viewerCombatantId
        ? {
            ...lastAbs,
            symbolsByCombatantId: lastAbs.symbolsByCombatantId[viewerCombatantId]
              ? { [viewerCombatantId]: lastAbs.symbolsByCombatantId[viewerCombatantId] }
              : {},
          }
        : lastAbs ?? null;

    const lastLavaExp = battle.bossMechanic.lastLavaExplodedEvent;
    const filteredLavaExp =
      lastLavaExp && viewerCombatantId
        ? {
            ...lastLavaExp,
            symbolsByCombatantId: lastLavaExp.symbolsByCombatantId[viewerCombatantId]
              ? { [viewerCombatantId]: lastLavaExp.symbolsByCombatantId[viewerCombatantId] }
              : {},
          }
        : lastLavaExp ?? null;

    sanitizedBossMechanic = {
      ...battle.bossMechanic,
      ...(filteredHeated !== undefined ? { heatedTilesByCombatantId: filteredHeated } : {}),
      ...(lastAbs !== undefined ? { lastAbsorbedEvent: filteredAbsorbed } : {}),
      ...(lastLavaExp !== undefined ? { lastLavaExplodedEvent: filteredLavaExp } : {}),
    };
  }

  return {
    ...battle,
    bossMechanic: sanitizedBossMechanic,
    poolsByCombatantId,
    hintWordByCombatantId,
    lastUnlockedByCombatantId,
  };
}

function appendLog(
  logs: BattleLogEntry[],
  elapsedSec: number,
  text: string,
  accent: BattleLogEntry['accent'] = 'neutral',
): BattleLogEntry[] {
  return [...logs.slice(-34), { id: nextId('log'), elapsedSec, text, accent }];
}

function pushFloatingEvents(
  existing: FloatingEvent[],
  added: Omit<FloatingEvent, 'id' | 'timestamp'>[],
  now: number,
): FloatingEvent[] {
  const fresh = existing.filter((e) => now - e.timestamp < 2000);
  const next = added.map((item) => ({
    ...item,
    id: nextId('flt'),
    timestamp: now,
  }));
  return [...fresh.slice(-18), ...next];
}

function applyDamageWithShield(target: Combatant, rawDamage: number): {
  hpDamage: number;
  absorbed: number;
  blockedByInvincible: boolean;
  nextShieldHp: number;
  nextHp: number;
  nextAlive: boolean;
} {
  let remaining = Math.max(1, Math.round(rawDamage));
  let shieldHp = target.buffs.shieldHp;
  let absorbed = 0;

  if (target.buffs.invincibleMs > 0) {
    return {
      hpDamage: 0,
      absorbed: remaining,
      blockedByInvincible: true,
      nextShieldHp: shieldHp,
      nextHp: target.hp,
      nextAlive: target.alive,
    };
  }

  if (target.buffs.vulnMs > 0) {
    remaining = Math.max(1, Math.round(remaining * 1.2));
  }

  if (target.buffs.guardMs > 0) {
    remaining = Math.max(1, Math.round(remaining * 0.58));
  }

  if (shieldHp > 0) {
    absorbed = Math.min(shieldHp, remaining);
    shieldHp -= absorbed;
    remaining -= absorbed;
  }

  const nextHp = Math.max(0, target.hp - remaining);
  return {
    hpDamage: remaining,
    absorbed,
    blockedByInvincible: false,
    nextShieldHp: shieldHp,
    nextHp,
    nextAlive: nextHp > 0,
  };
}

function evaluateBattleEnd(battle: BattleState): BattleState {
  if (battle.status !== 'ongoing') return battle;

  if (battle.mode === 'pvp') {
    const redAlive = battle.combatants.some((c) => c.team === 'red' && c.alive);
    const blueAlive = battle.combatants.some((c) => c.team === 'blue' && c.alive);
    if (!redAlive || !blueAlive) {
      const winnerTeam: TeamSide = redAlive ? 'red' : 'blue';
      return {
        ...battle,
        status: 'victory',
        endReason: 'pvp_ko',
        winnerTeam,
        logs: appendLog(
          battle.logs,
          getElapsedSec(battle),
          winnerTeam === 'red' ? '紅隊擊潰對手，贏得競技勝利！' : '藍隊擊潰對手，贏得競技勝利！',
          'gold',
        ),
      };
    }
    return battle;
  }

  const partyAlive = battle.combatants.some((c) => c.team === 'party' && c.alive);
  const bossAlive = battle.combatants.some((c) => c.team === 'enemy' && c.alive);

  if (!bossAlive) {
    const stage = STAGES[battle.stageId];
    return {
      ...battle,
      status: 'victory',
      endReason: 'boss_defeated',
      winnerTeam: 'party',
      logs: appendLog(
        battle.logs,
        getElapsedSec(battle),
        `成功在限時內討伐「${stage.boss.name}」，旅人隊伍凱旋勝利！`,
        'emerald',
      ),
    };
  }

  if (!partyAlive) {
    return {
      ...battle,
      status: 'defeat',
      endReason: 'party_wiped',
      winnerTeam: 'enemy',
      logs: appendLog(
        battle.logs,
        getElapsedSec(battle),
        '旅人隊伍全數倒下，討伐失敗…',
        'crimson',
      ),
    };
  }

  return battle;
}

/**
 * Checks Boss phase transitions:
 * - Chapters 1–3: Phase 1 -> Phase 2 at <= 50% HP
 * - Abyss (babel_abyss): Phase 1 -> Phase 2 at <= 65% HP, Phase 2 -> Phase 3 at <= 30% HP
 *   (Phase 3 triggers Shepherd's Resonance, halving all active rescued lambs' skill cooldowns!)
 */
function checkBossPhaseTransition(battle: BattleState, now: number): BattleState {
  if (battle.mode === 'pvp' || battle.status !== 'ongoing') {
    return battle;
  }

  let current = battle;
  const stageBoss = STAGES[current.stageId].boss;
  const scaling = getBossPartyScaling(current.partySize);

  // Transition 1 -> 2
  if (current.bossPhase === 1) {
    const bossIdx = current.combatants.findIndex((c) => c.isMonster && c.alive);
    if (bossIdx < 0) return current;
    const boss = current.combatants[bossIdx];
    const phase2Threshold = current.stageId === 'babel_abyss' ? 0.65 : 0.5;
    if (boss.hp <= boss.maxHp * phase2Threshold) {
      const oldWeakIds = boss.weaknesses.map((w) => w.id);
      const newWeaknesses = generateVocabularyWeaknesses(
        stageBoss.weaknessCount,
        current.dictSettings,
        stageBoss.phase2Initials,
        oldWeakIds,
        current.stageId,
      );
      const revealedWeaknessIds = newWeaknesses.map((w) => w.id);
      const nextMaxShields = boss.maxShields + scaling.phase2ShieldBonus;

      const updatedBoss: Combatant = {
        ...boss,
        maxShields: nextMaxShields,
        shields: boss.isBroken ? 0 : nextMaxShields,
        weaknesses: newWeaknesses,
        revealedWeaknessIds,
        nextIntent: stageBoss.phase2Intents[0],
      };

      const combatants = current.combatants.map((c, idx) => (idx === bossIdx ? updatedBoss : c));
      let nextBossMechanic: BossMechanicState | undefined = current.bossMechanic
        ? { ...current.bossMechanic }
        : createInitialBossMechanic(current.mode, current.stageId);
      let phase2MechanicNote = '攻勢加速！';

      if (current.stageId === 'ancient_forest') {
        nextBossMechanic = {
          ...nextBossMechanic,
          regenCooldownMs: 10_000,
          regenChannelMs: 0,
          regenChannelMaxMs: STAGE1_REGEN_CHANNEL_MS,
          regenTickAccumMs: 0,
        };
        phase2MechanicNote = '「古木再生」覺醒，定期詠唱回血（破盾可中斷）！';
      } else if (current.stageId === 'ember_ruins') {
        nextBossMechanic = {
          ...nextBossMechanic,
          breathCooldownMs:
            (nextBossMechanic?.breathChargeMs ?? 0) > 0
              ? 0
              : Math.min(nextBossMechanic?.breathCooldownMs ?? 20_000, 8_000),
          lavaCooldownMs: Math.min(nextBossMechanic?.lavaCooldownMs ?? 12_000, 6_000),
        };
        phase2MechanicNote = '龍息蓄力與熔岩注音全面加速！';
      } else if (current.stageId === 'astral_sanctum') {
        nextBossMechanic = {
          ...nextBossMechanic,
          activeDecree: null,
          decreeRemainingMs: 0,
          silencedSymbol: null,
          absorbCooldownMs: STAGE3_ABSORB_INTERVAL_MS,
          absorbIntervalMs: STAGE3_ABSORB_INTERVAL_MS,
          lastAbsorbedEvent: null,
        };
        phase2MechanicNote = '【星界吞噬】啟動：每 20 秒將吸收旅人的一顆注音！';
      } else if (current.stageId === 'babel_abyss') {
        nextBossMechanic = {
          ...nextBossMechanic,
          activeDecree: null,
          decreeRemainingMs: 0,
          silencedSymbol: null,
          heatedTilesByCombatantId: {},
          absorbCooldownMs: STAGE3_ABSORB_INTERVAL_MS,
          absorbIntervalMs: STAGE3_ABSORB_INTERVAL_MS,
          lastAbsorbedEvent: null,
          breathCooldownMs: 9_000,
          breathChargeMs: 0,
          breathChargeMaxMs: ABYSS_BREATH_CHARGE_MS,
        };
        phase2MechanicNote =
          '每 20 秒吞噬注音並啟動【巴別寂滅吐息】，虛空漩渦、裂顎重咬與黑炎吐息全面覺醒！';
      }

      const phase2FormName =
        current.stageId === 'ancient_forest'
          ? '毒霧森皇態'
          : current.stageId === 'ember_ruins'
            ? '紅蓮熔核態'
            : current.stageId === 'astral_sanctum'
              ? '虛空審判態'
              : '裂界吞噬態';

      const bannerText = `${boss.name} 狂暴進化【${phase2FormName}】（二階段）！護盾上限 +${scaling.phase2ShieldBonus}，弱點全面切換，${phase2MechanicNote}`;

      current = {
        ...current,
        bossPhase: 2,
        phaseBanner: { text: bannerText, timestamp: now },
        bossMechanic: nextBossMechanic,
        combatants,
        logs: appendLog(current.logs, getElapsedSec(current), bannerText, 'crimson'),
        recentFloatingEvents: pushFloatingEvents(
          current.recentFloatingEvents,
          [
            {
              targetId: boss.id,
              value: `狂暴進化：${phase2FormName}！`,
              tone: 'break',
            },
          ],
          now,
        ),
      };
    }
  }

  // Transition 2 -> 3 (Abyss exclusive final desperation + Shepherd's Resonance!)
  if (current.stageId === 'babel_abyss' && current.bossPhase === 2) {
    const bossIdx = current.combatants.findIndex((c) => c.isMonster && c.alive);
    if (bossIdx < 0) return current;
    const boss = current.combatants[bossIdx];
    if (boss.hp <= boss.maxHp * 0.3) {
      const oldWeakIds = boss.weaknesses.map((w) => w.id);
      const newWeaknesses = generateVocabularyWeaknesses(
        stageBoss.weaknessCount,
        current.dictSettings,
        stageBoss.phase3Initials ?? stageBoss.preferredInitials,
        oldWeakIds,
        current.stageId,
      );
      const revealedWeaknessIds = newWeaknesses.map((w) => w.id);
      const shieldAdd = Math.max(1, scaling.phase2ShieldBonus);
      const nextMaxShields = boss.maxShields + shieldAdd;
      const phase3Intents = stageBoss.phase3Intents ?? stageBoss.phase2Intents;

      const updatedBoss: Combatant = {
        ...boss,
        maxShields: nextMaxShields,
        shields: boss.isBroken ? 0 : nextMaxShields,
        weaknesses: newWeaknesses,
        revealedWeaknessIds,
        nextIntent: phase3Intents[0],
      };

      const combatants = current.combatants.map((c, idx) => (idx === bossIdx ? updatedBoss : c));
      const nextBossMechanic: BossMechanicState = {
        ...(current.bossMechanic ?? {}),
        abyssVoidPulseMs: ABYSS_VOID_PULSE_INTERVAL_MS,
        abyssVoidPulseIntervalMs: ABYSS_VOID_PULSE_INTERVAL_MS,
        lambResonanceActive: true,
      };

      // Shepherd's Resonance: halve all active lambs' maxCooldownMs & clamp current cooldown!
      const nextLambPets = current.lambPets?.map((pet, idx) => {
        const halvedMax = Math.max(3_000, Math.round(LAMB_SKILLS[pet.skillId].cooldownSec * 500));
        return {
          ...pet,
          maxCooldownMs: halvedMax,
          cooldownMs: Math.min(pet.cooldownMs, halvedMax),
          ...(idx === 0
            ? {
                speechText: '咩～牧者共鳴！冷卻減半！',
                speechExpiresAt: now + 2_600,
                lastSpeechAt: now,
              }
            : {}),
        };
      });

      const hasLambs = Boolean(nextLambPets && nextLambPets.length > 0);
      const bannerText = hasLambs
        ? `${boss.name} 覺醒【終末崩滅態】（三階段）！六翼展開、深淵脈衝與滅世絕技齊發；小羊綻放【牧者共鳴】技能冷卻全面減半！`
        : `${boss.name} 覺醒【終末崩滅態】（三階段）！護盾上限 +${shieldAdd}、六翼展開、深淵脈衝與終末絕技全面狂暴！`;

      const fltAdds: Omit<FloatingEvent, 'id' | 'timestamp'>[] = [
        { targetId: boss.id, value: '形態轉變：終末崩滅態！', tone: 'break' },
      ];
      if (hasLambs) {
        const firstLivingHero = combatants.find((c) => c.alive && c.team === 'party');
        if (firstLivingHero) {
          fltAdds.push({
            targetId: firstLivingHero.id,
            value: '牧者共鳴！小羊冷卻減半',
            tone: 'buff',
          });
        }
      }

      current = {
        ...current,
        bossPhase: 3,
        phaseBanner: { text: bannerText, timestamp: now },
        bossMechanic: nextBossMechanic,
        combatants,
        ...(nextLambPets ? { lambPets: nextLambPets } : {}),
        logs: appendLog(current.logs, getElapsedSec(current), bannerText, 'gold'),
        recentFloatingEvents: pushFloatingEvents(current.recentFloatingEvents, fltAdds, now),
      };
    }
  }

  return current;
}

/**
 * Resolves Boss-specific BREAK interrupt payoffs whenever a Boss's shields hit 0
 * (invoked from both word submissions and job skill casts).
 */
function applyBossBreakMechanicTrigger(
  battle: BattleState,
  actorId: string,
  now: number,
): BattleState {
  if (battle.mode === 'pvp' || !battle.bossMechanic) return battle;
  const bossIdx = battle.combatants.findIndex((c) => c.isMonster && c.alive);
  if (bossIdx < 0) return battle;
  const boss = battle.combatants[bossIdx];
  const mech = battle.bossMechanic;
  const elapsedSec = getElapsedSec(battle);

  // Stage 1: Interrupt 古木再生
  if (battle.stageId === 'ancient_forest' && (mech.regenChannelMs ?? 0) > 0) {
    return {
      ...battle,
      bossMechanic: {
        ...mech,
        regenChannelMs: 0,
        regenTickAccumMs: 0,
        regenCooldownMs: STAGE1_REGEN_COOLDOWN_MS,
      },
      logs: appendLog(
        battle.logs,
        elapsedSec,
        `破防成功！打斷了 ${boss.name} 的【古木再生】詠唱！`,
        'gold',
      ),
      recentFloatingEvents: pushFloatingEvents(
        battle.recentFloatingEvents,
        [{ targetId: boss.id, value: '中斷古木再生!', tone: 'break' }],
        now,
      ),
    };
  }

  // Stage 2 & Abyss Phase 2+: Interrupt Breath Charge -> Backlash bonus damage!
  if (
    (battle.stageId === 'ember_ruins' || battle.stageId === 'babel_abyss') &&
    (mech.breathChargeMs ?? 0) > 0
  ) {
    const isAbyss = battle.stageId === 'babel_abyss';
    const backlashDmg = Math.max(80, Math.round(boss.maxHp * 0.08));
    const dmgRes = applyDamageWithShield(boss, backlashDmg);
    const combatants = battle.combatants.map((c, idx) => {
      if (idx === bossIdx) {
        const prevStats = c.stats ?? createEmptyBattleStats();
        return {
          ...c,
          hp: dmgRes.nextHp,
          alive: dmgRes.nextAlive,
          stats: {
            ...prevStats,
            damageTaken: (prevStats.damageTaken ?? 0) + dmgRes.hpDamage,
          },
          buffs: { ...c.buffs, shieldHp: dmgRes.nextShieldHp },
        };
      }
      if (c.id === actorId) {
        const prevStats = c.stats ?? createEmptyBattleStats();
        return {
          ...c,
          stats: {
            ...prevStats,
            damageDealt: prevStats.damageDealt + dmgRes.hpDamage,
            highestSingleHit: Math.max(prevStats.highestSingleHit, dmgRes.hpDamage),
            landedKillingBlow: Boolean(prevStats.landedKillingBlow || (boss.alive && !dmgRes.nextAlive)),
          },
        };
      }
      return c;
    });

    return {
      ...battle,
      combatants,
      totalDamageDealt: battle.totalDamageDealt + dmgRes.hpDamage,
      bossMechanic: {
        ...mech,
        breathChargeMs: 0,
        breathCooldownMs: isAbyss
          ? ABYSS_BREATH_COOLDOWN_MS
          : battle.bossPhase >= 2
            ? STAGE2_BREATH_COOLDOWN_P2_MS
            : STAGE2_BREATH_COOLDOWN_P1_MS,
      },
      logs: appendLog(
        battle.logs,
        elapsedSec,
        isAbyss
          ? `【深淵反噬】成功破防打斷巴別寂滅吐息！虛空能量倒灌，對 ${boss.name} 造成額外 ${dmgRes.hpDamage} 點重傷！`
          : `【龍息反噬】成功破防打斷焚城龍息！熾熱能量倒灌，對 ${boss.name} 造成額外 ${dmgRes.hpDamage} 點重傷！`,
        'gold',
      ),
      recentFloatingEvents: pushFloatingEvents(
        battle.recentFloatingEvents,
        [
          {
            targetId: boss.id,
            value: `${isAbyss ? '深淵反噬' : '龍息反噬'} -${dmgRes.hpDamage}!`,
            tone: 'crit',
          },
        ],
        now,
      ),
    };
  }

  // Stage 3 & Abyss Phase 1: Breaking boss immediately dispels 失語靜默
  if (
    (battle.stageId === 'astral_sanctum' || battle.stageId === 'babel_abyss') &&
    battle.bossPhase === 1 &&
    mech.activeDecree === 'silence_symbol' &&
    mech.silencedSymbol
  ) {
    const freed = mech.silencedSymbol;
    return {
      ...battle,
      bossMechanic: {
        ...mech,
        silencedSymbol: null,
      },
      logs: appendLog(
        battle.logs,
        elapsedSec,
        `破防成功！星界結界粉碎，解除了注音「${freed}」的失語靜默！`,
        'gold',
      ),
      recentFloatingEvents: pushFloatingEvents(
        battle.recentFloatingEvents,
        [{ targetId: boss.id, value: '破除靜默!', tone: 'buff' }],
        now,
      ),
    };
  }

  return battle;
}

function getDefaultEnemyTarget(battle: BattleState, actor: Combatant, preferredId?: string): Combatant | null {
  const enemies = battle.combatants.filter((c) => c.alive && c.team !== actor.team);
  if (enemies.length === 0) return null;
  if (preferredId) {
    const exact = enemies.find((e) => e.id === preferredId);
    if (exact) return exact;
  }
  return enemies[0];
}

export interface SubmitWordParams {
  actorId: string;
  targetId?: string;
  verifiedWord: WordEntry;
}

/**
 * Continuous real-time word submission!
 * - Charges integer Energy (0–10): 2字 +1、3字 +2、成語/聖經 +3（雙重 +4）、命中弱點額外 +1
 * - Immediately breaks Boss/target shields if the word matches a weakness
 * - Unlocks +1 brand-new Zhuyin symbol in the player's personal pool!
 */
export function submitHeroWord(
  battle: BattleState,
  params: SubmitWordParams,
): { battle: BattleState; feedback: WordSubmitFeedback } {
  const now = Date.now();
  const actor = battle.combatants.find((c) => c.id === params.actorId);
  const makeError = (message: string): { battle: BattleState; feedback: WordSubmitFeedback } => ({
    battle,
    feedback: {
      id: nextId('wfb'),
      ok: false,
      actorId: params.actorId,
      actorName: actor?.name ?? '旅人',
      word: params.verifiedWord.word,
      message,
      energyGain: 0,
      unlockedSymbol: null,
      hitWeakness: false,
      shieldsBroken: 0,
      triggeredBreak: false,
      timestamp: now,
    },
  });

  if (battle.status !== 'ongoing') return makeError('戰鬥已經結束。');
  if (battle.paused) return makeError('遊戲暫停中，請先按繼續戰鬥。');
  if (!actor || !actor.alive) return makeError('角色無法行動。');
  if (battle.reviveState?.activeRescuerToTarget?.[actor.id]) {
    return makeError('正在長按復活隊友中，放開後才能輸入送詞！');
  }
  if (battle.usedWords.includes(params.verifiedWord.word)) {
    return makeError(`「${params.verifiedWord.word}」本場已經使用過了，請換一個詞！`);
  }

  const word = params.verifiedWord;
  const isBibleAndIdiom = Boolean(word.isBible && word.isIdiom);
  const isIdiom = Boolean(word.isIdiom || word.category === 'idiom');
  const isBible = Boolean(word.isBible || word.category === 'bible');

  // Stage 3 Phase 1: 失語靜默 guard (authoritative check)
  const silencedSym = getActiveSilencedSymbol(battle.bossMechanic);
  if (silencedSym && word.tiles.includes(silencedSym)) {
    return makeError(`【失語靜默】目前封鎖了注音「${silencedSym}」，請避開此注音組詞或破盾解除！`);
  }

  // 1. Compute base integer Energy gain (0–10 scale)
  let energyGain = word.word.length >= 4 ? 3 : word.word.length === 3 ? 2 : 1;
  if (isBibleAndIdiom) energyGain = 4;
  else if (isIdiom || isBible) energyGain = Math.max(energyGain, 3);

  // 2. Check weakness hit against target (Boss in Solo/Co-op only; PvP has no weaknesses)
  const target = getDefaultEnemyTarget(battle, actor, params.targetId);
  const hitWeaknesses =
    battle.mode === 'pvp' || !target ? [] : getHitWeaknesses(word, target.weaknesses);
  const hitWeakness = hitWeaknesses.length > 0;

  let passiveNote: string | undefined;
  let shieldsToBreak = 0;

  if (hitWeakness) {
    energyGain += 1;
    shieldsToBreak = isBibleAndIdiom || hitWeaknesses.length >= 2 ? 2 : 1;
  }

  // 2b. Boss signature mechanic word modifiers (Stage 2 Overheated Lava Tiles & Stage 3 Phase 1 Astral Decrees)
  let bossMechanicDmgMult = 1.0;
  let astralBiblePartyBonus = false;
  let blockedByBibleTrial = false;
  let consumedLavaSymbols: string[] = [];
  let nextBossMechanic: BossMechanicState | undefined = battle.bossMechanic
    ? { ...battle.bossMechanic }
    : undefined;
  const mechanicNotes: string[] = [];

  if (battle.mode !== 'pvp' && nextBossMechanic) {
    // Stage 2 & Abyss Phase 1: 過熱熔岩注音 — consuming >=1 heated tile grants +30% DMG & +1 shield break!
    if (
      (battle.stageId === 'ember_ruins' ||
        (battle.stageId === 'babel_abyss' && battle.bossPhase === 1)) &&
      nextBossMechanic.heatedTilesByCombatantId
    ) {
      const myHeated = nextBossMechanic.heatedTilesByCombatantId[actor.id] ?? [];
      const matched = myHeated.filter((h) => word.tiles.includes(h.symbol));
      if (matched.length > 0) {
        consumedLavaSymbols = matched.map((h) => h.symbol);
        const remainingHeated = myHeated.filter((h) => !consumedLavaSymbols.includes(h.symbol));
        nextBossMechanic = {
          ...nextBossMechanic,
          heatedTilesByCombatantId: {
            ...nextBossMechanic.heatedTilesByCombatantId,
            [actor.id]: remainingHeated,
          },
        };
        bossMechanicDmgMult *= 1.3;
        shieldsToBreak += 1;
        mechanicNotes.push(`熔岩注音「${consumedLavaSymbols.join('、')}」增傷 +30%・破盾 +1`);
      }
    }

    // Stage 3 & Abyss Phase 1: 星界律法
    if (
      (battle.stageId === 'astral_sanctum' || battle.stageId === 'babel_abyss') &&
      battle.bossPhase === 1
    ) {
      if (nextBossMechanic.activeDecree === 'long_word') {
        if (word.word.length >= 3) {
          bossMechanicDmgMult *= 1.45;
          shieldsToBreak += 1;
          mechanicNotes.push('長言之律：3字+增傷 +45%・破盾 +1');
        } else {
          bossMechanicDmgMult *= 0.8;
          mechanicNotes.push('長言之律：二字詞威力 -20%');
        }
      } else if (nextBossMechanic.activeDecree === 'bible_trial') {
        if (isBible) {
          bossMechanicDmgMult *= 1.55;
          shieldsToBreak += 1;
          astralBiblePartyBonus = true;
          mechanicNotes.push('聖言試煉：律法反震 +55%・全隊回血充能');
        } else {
          blockedByBibleTrial = true;
          mechanicNotes.push('聖言試煉：非聖經詞無傷害（仍獲能量與注音）');
        }
      } else if (nextBossMechanic.activeDecree === 'silence_symbol' && silencedSym) {
        energyGain += 1;
        mechanicNotes.push('突破失語靜默：額外能量 +1');
      }
    }
  }

  // 3. Apply Job word-charging passives (all integer; PvP substitutes 3+ char / idiom / bible words for weakness triggers)
  const nextWordCount = actor.wordsSubmittedCount + 1;
  const isPvpPowerWord = battle.mode === 'pvp' && (word.word.length >= 3 || isIdiom || isBible);
  let clericMiniHeal = false;
  let bardPartyCharge = false;

  if (actor.jobId === 'warrior' && (hitWeakness || isPvpPowerWord)) {
    shieldsToBreak += 1;
    passiveNote = isPvpPowerWord
      ? '誓約鐵衛：長詞／成語／聖經破盾 +1'
      : '誓約鐵衛：弱點追加破盾 +1';
  } else if (actor.jobId === 'scholar' && isIdiom) {
    energyGain += 2;
    passiveNote = '博學共鳴：四字成語額外能量 +2';
  } else if (actor.jobId === 'cleric' && isBible) {
    energyGain += 1;
    clericMiniHeal = true;
    passiveNote = '恩典共鳴：聖經詞語能量 +1 並治癒全隊';
  } else if (actor.jobId === 'hunter' && word.word.length >= 3) {
    energyGain += 1;
    passiveNote = '蒼林連擊：長詞額外能量 +1';
  } else if (actor.jobId === 'thief' && (hitWeakness || isPvpPowerWord)) {
    energyGain += 1;
    passiveNote = isPvpPowerWord
      ? '暗影疾速：長詞／成語／聖經額外能量 +1'
      : '暗影疾速：命中弱點額外能量 +1';
  } else if (actor.jobId === 'bard' && nextWordCount % 2 === 0) {
    bardPartyCharge = true;
    energyGain += 1;
    passiveNote = '拂曉餘韻：每 2 詞替全隊回復 +1 能量';
  }

  // Scholar's 星圖增幅陣 buff: +1 extra energy on weakness words (or 3+ char / idiom / bible words in PvP)
  if (actor.buffs.hasteMs > 0 && (hitWeakness || isPvpPowerWord)) {
    energyGain += 1;
    const hasteLabel = isPvpPowerWord
      ? '星圖增幅陣：長詞／成語／聖經額外能量 +1'
      : '星圖增幅陣：弱點詞額外能量 +1';
    passiveNote = passiveNote ? `${passiveNote}・星圖增幅 +1` : hasteLabel;
  }

  if (mechanicNotes.length > 0) {
    const joined = mechanicNotes.join('・');
    passiveNote = passiveNote ? `${passiveNote}｜${joined}` : joined;
  }

  // 4. Unlock +1 new Zhuyin symbol in this player's personal pool (no extra energy bonus when all 37 unlocked)
  const currentPool = battle.poolsByCombatantId[actor.id] ?? [];
  const enemyWeaknesses = getAllEnemyWeaknesses(battle.combatants, actor.team);
  const { nextPool, unlockedSymbol } = unlockNextZhuyinSymbol(currentPool, enemyWeaknesses);

  const nextPoolsByCombatantId: Record<string, ZhuyinTile[]> = {
    ...battle.poolsByCombatantId,
    [actor.id]: nextPool,
  };
  const nextLastUnlockedByCombatantId = {
    ...battle.lastUnlockedByCombatantId,
    [actor.id]: unlockedSymbol ? { symbol: unlockedSymbol, timestamp: now } : null,
  };

  // Refresh hint word from updated pool
  const formableAfter = findCuratedFormableWords(
    nextPool,
    battle.dictSettings,
    [...battle.usedWords, word.word],
    0,
  );
  const nextHintWordByCombatantId = {
    ...battle.hintWordByCombatantId,
    [actor.id]: formableAfter[0]?.word ?? battle.hintWordByCombatantId[actor.id] ?? '',
  };

  // 5. Mutate combatants (basic ATK-based word damage, energy, shield break, cleric heal, bard charge)
  let triggeredBreak = false;
  let actualShieldsBroken = 0;
  let wordDamageDealt = 0;
  let wordIsCrit = false;
  let blockedByInvincible = false;
  const floatingAdds: Omit<FloatingEvent, 'id' | 'timestamp'>[] = [];
  const elapsedSec = getElapsedSec(battle);
  let logs = [...battle.logs];

  // Basic word attack damage scales directly with hero ATK, word length/tier, weakness, ATK UP & BREAK
  const wordLenMult = isBibleAndIdiom
    ? 1.25
    : isIdiom || isBible || word.word.length >= 4
      ? 1.05
      : word.word.length === 3
        ? 0.85
        : 0.65;
  const atkBuffMult =
    (actor.buffs.atkUpMs > 0 ? 1.3 : 1.0) * (actor.buffs.atkDownMs > 0 ? 0.72 : 1.0);
  const weakDmgMult = hitWeakness ? 1.2 : 1.0;
  const pvpWordMult = battle.mode === 'pvp' ? 0.8 : 1.0;
  const miniHealAmt = battle.mode === 'pvp' ? 12 : 24;

  let wordHealingTotal = 0;
  let wordSupportCount = 0;
  let wordKilledEnemy = false;
  const elapsedMs = getElapsedMs(battle);

  const combatants = battle.combatants.map((c) => {
    // Update actor resources
    if (c.id === actor.id) {
      const astralBonusEnergy = astralBiblePartyBonus ? 1 : 0;
      const nextEnergy = Math.min(c.maxEnergy, c.energy + energyGain + astralBonusEnergy);
      const healExtra = (clericMiniHeal ? miniHealAmt : 0) + (astralBiblePartyBonus ? 36 : 0);
      const actualHeal = Math.max(0, Math.min(c.maxHp, c.hp + healExtra) - c.hp);
      wordHealingTotal += actualHeal;
      return {
        ...c,
        hp: Math.min(c.maxHp, c.hp + healExtra),
        energy: nextEnergy,
        wordsSubmittedCount: nextWordCount,
        lastCastWord: word.word,
        lastCastCategory: word.category,
      };
    }

    // Cleric Bible mini-heal, Bard 2-word party energy surge, or Stage 3 聖言試煉 party blessing
    if (c.alive && c.team === actor.team) {
      let nextHp = c.hp;
      let nextEnergy = c.energy;
      if (clericMiniHeal) {
        nextHp = Math.min(c.maxHp, nextHp + miniHealAmt);
        wordHealingTotal += Math.max(0, nextHp - c.hp);
        floatingAdds.push({ targetId: c.id, value: `+${miniHealAmt} 恩典`, tone: 'heal' });
      }
      if (astralBiblePartyBonus) {
        const before = nextHp;
        nextHp = Math.min(c.maxHp, nextHp + 36);
        wordHealingTotal += Math.max(0, nextHp - before);
        nextEnergy = Math.min(c.maxEnergy, nextEnergy + 1);
        wordSupportCount += 1;
        floatingAdds.push({ targetId: c.id, value: '+36 HP · 聖言', tone: 'heal' });
      }
      if (bardPartyCharge) {
        nextEnergy = Math.min(c.maxEnergy, nextEnergy + 1);
        wordSupportCount += 1;
        floatingAdds.push({ targetId: c.id, value: '+1 能量', tone: 'energy' });
      }
      return { ...c, hp: nextHp, energy: nextEnergy };
    }

    // Target basic word damage + weakness reveal & shield break
    if (target && c.id === target.id) {
      const breakDmgMult = c.isBroken ? (battle.mode === 'pvp' ? 1.35 : 1.6) : 1.0;
      const critRoll =
        !blockedByBibleTrial &&
        (isBibleAndIdiom ||
          (c.isBroken && hitWeakness) ||
          Math.random() < (hitWeakness ? 0.34 : 0.16));
      const critDmgMult = critRoll ? 1.35 : 1.0;
      const rawWordDmg = blockedByBibleTrial
        ? 0
        : actor.atk *
          wordLenMult *
          atkBuffMult *
          weakDmgMult *
          breakDmgMult *
          critDmgMult *
          bossMechanicDmgMult *
          pvpWordMult *
          (0.95 + Math.random() * 0.1);
      const dmgRes = blockedByBibleTrial
        ? {
            hpDamage: 0,
            absorbed: 0,
            blockedByInvincible: false,
            nextShieldHp: c.buffs.shieldHp,
            nextHp: c.hp,
            nextAlive: c.alive,
          }
        : applyDamageWithShield(c, rawWordDmg);
      wordDamageDealt = dmgRes.hpDamage;
      blockedByInvincible = dmgRes.blockedByInvincible;
      wordIsCrit = critRoll && !dmgRes.blockedByInvincible && dmgRes.hpDamage > 0;
      if (c.alive && !dmgRes.nextAlive) {
        wordKilledEnemy = true;
      }

      const revealedSet = new Set(c.revealedWeaknessIds);
      if (hitWeakness) {
        for (const hw of hitWeaknesses) revealedSet.add(hw.id);
      }

      let nextShields = c.shields;
      let nextBroken = c.isBroken;
      let nextBreakMs = c.breakRemainingMs;
      let nextAtb = c.atb;

      if ((hitWeakness || shieldsToBreak > 0) && !c.isBroken && shieldsToBreak > 0 && dmgRes.nextAlive && !dmgRes.blockedByInvincible) {
        actualShieldsBroken = Math.min(c.shields, shieldsToBreak);
        nextShields = Math.max(0, c.shields - shieldsToBreak);
        if (nextShields === 0) {
          nextBroken = true;
          nextBreakMs = battle.breakDurationMs ?? BREAK_DURATION_MS;
          nextAtb = 0;
          triggeredBreak = true;
        }
      }

      const prevTargetStats = c.stats ?? createEmptyBattleStats();
      return {
        ...c,
        hp: dmgRes.nextHp,
        alive: dmgRes.nextAlive,
        revealedWeaknessIds: Array.from(revealedSet),
        shields: nextShields,
        isBroken: nextBroken,
        breakRemainingMs: nextBreakMs,
        atb: nextAtb,
        stats: {
          ...prevTargetStats,
          damageTaken: (prevTargetStats.damageTaken ?? 0) + dmgRes.hpDamage,
        },
        buffs: {
          ...c.buffs,
          shieldHp: dmgRes.nextShieldHp,
        },
      };
    }

    return c;
  });

  floatingAdds.push({
    targetId: actor.id,
    value: `+${energyGain + (astralBiblePartyBonus ? 1 : 0)} 能量${unlockedSymbol ? ` · +${unlockedSymbol}` : ''}`,
    tone: 'energy',
  });
  if (clericMiniHeal) {
    floatingAdds.push({ targetId: actor.id, value: `+${miniHealAmt} 恩典`, tone: 'heal' });
  }
  if (astralBiblePartyBonus) {
    floatingAdds.push({ targetId: actor.id, value: '聖言反震 +36 HP!', tone: 'heal' });
  }
  if (consumedLavaSymbols.length > 0) {
    floatingAdds.push({ targetId: actor.id, value: '熔岩增幅 +30%!', tone: 'crit' });
  }

  let finalCombatants = combatants;
  if (triggeredBreak && battle.mode === 'solo' && battle.partySize === 1) {
    finalCombatants = combatants.map((c) => {
      if (c.id === actor.id && c.alive) {
        const recover = Math.round(c.maxHp * 0.22);
        const nextHp = Math.min(c.maxHp, c.hp + recover);
        wordHealingTotal += Math.max(0, nextHp - c.hp);
        floatingAdds.push({ targetId: c.id, value: `破防回氣 +${recover}`, tone: 'heal' });
        return { ...c, hp: nextHp };
      }
      return c;
    });
  }

  // Record per-combatant contribution metrics for accurate Victory MVP scoring
  finalCombatants = finalCombatants.map((c) => {
    if (c.id !== actor.id) return c;
    const prev = c.stats ?? createEmptyBattleStats();
    const isBestWord =
      !prev.bestWord || (wordDamageDealt > 0 && wordDamageDealt >= (prev.bestWordDamage ?? 0));
    const gapMs = Math.max(0, elapsedMs - (prev.lastActionElapsedMs ?? 0));
    return {
      ...c,
      stats: {
        ...prev,
        damageDealt: prev.damageDealt + wordDamageDealt,
        healingDone: prev.healingDone + wordHealingTotal,
        shieldsBroken: prev.shieldsBroken + actualShieldsBroken,
        breaksTriggered: prev.breaksTriggered + (triggeredBreak ? 1 : 0),
        weaknessHits: prev.weaknessHits + (hitWeakness ? 1 : 0),
        partySupportCount: prev.partySupportCount + wordSupportCount,
        highestSingleHit: Math.max(prev.highestSingleHit, wordDamageDealt),
        bestWord: isBestWord ? word.word : prev.bestWord,
        bestWordDamage: isBestWord ? wordDamageDealt : prev.bestWordDamage,
        bibleWordsCount: (prev.bibleWordsCount ?? 0) + (word.category === 'bible' ? 1 : 0),
        idiomWordsCount: (prev.idiomWordsCount ?? 0) + (word.category === 'idiom' ? 1 : 0),
        generalWordsCount: (prev.generalWordsCount ?? 0) + (word.category === 'general' ? 1 : 0),
        lastActionElapsedMs: elapsedMs,
        longestIdleMs: Math.max(prev.longestIdleMs ?? 0, gapMs),
        landedKillingBlow: Boolean(prev.landedKillingBlow || wordKilledEnemy),
      },
    };
  });

  if (target) {
    floatingAdds.push({
      targetId: target.id,
      value: blockedByInvincible
        ? '聖城免疫!'
        : blockedByBibleTrial
          ? '0 · 聖言免疫'
          : `-${wordDamageDealt}${wordIsCrit ? ' 暴擊!' : hitWeakness ? ' 弱點!' : ''}`,
      tone:
        blockedByInvincible || blockedByBibleTrial
          ? 'buff'
          : wordIsCrit
            ? 'crit'
            : hitWeakness
              ? 'weak'
              : 'damage',
    });

    if (hitWeakness || actualShieldsBroken > 0 || triggeredBreak) {
      if (triggeredBreak) {
        floatingAdds.push({
          targetId: target.id,
          value: formatBreakLabel(battle.breakDurationMs ?? BREAK_DURATION_MS),
          tone: 'break',
        });
      } else if (actualShieldsBroken > 0) {
        floatingAdds.push({
          targetId: target.id,
          value: `破盾 -${actualShieldsBroken}`,
          tone: 'weak',
        });
      }
    }
  }

  const catTag = isBibleAndIdiom ? '聖經×成語' : getCategoryLabel(word.category);
  const logSummary = `${actor.name} 詠唱【${word.word}】(${catTag})：${
    blockedByBibleTrial ? '遭「聖言試煉」免疫（0 傷害）' : `造成 ${wordDamageDealt} 傷害`
  }、能量 +${energyGain}${
    unlockedSymbol ? `、解鎖「${unlockedSymbol}」` : ''
  }${actualShieldsBroken > 0 ? `，擊碎 ${actualShieldsBroken} 層護盾` : ''}${
    triggeredBreak ? '，觸發 BREAK 破防！' : ''
  }`;
  logs = appendLog(
    logs,
    elapsedSec,
    logSummary,
    triggeredBreak ? 'gold' : hitWeakness ? 'sky' : 'neutral',
  );

  const feedback: WordSubmitFeedback = {
    id: nextId('wfb'),
    ok: true,
    actorId: actor.id,
    actorName: actor.name,
    targetId: target?.id,
    word: word.word,
    category: word.category,
    message: logSummary,
    damage: wordDamageDealt,
    isCrit: wordIsCrit,
    energyGain,
    unlockedSymbol,
    hitWeakness,
    shieldsBroken: actualShieldsBroken,
    triggeredBreak,
    dictDef: word.meaning,
    bibleRef: word.bibleRef,
    bibleSnippet: word.bibleSnippet,
    isBibleAndIdiom,
    passiveNote,
    timestamp: now,
  };

  let nextBattle: BattleState = {
    ...battle,
    bossMechanic: nextBossMechanic,
    combatants: finalCombatants,
    poolsByCombatantId: nextPoolsByCombatantId,
    hintWordByCombatantId: nextHintWordByCombatantId,
    lastUnlockedByCombatantId: nextLastUnlockedByCombatantId,
    usedWords: [...battle.usedWords, word.word],
    spelledWordsByCombatantId: {
      ...(battle.spelledWordsByCombatantId ?? {}),
      [actor.id]: [...(battle.spelledWordsByCombatantId?.[actor.id] ?? []), word.word],
    },
    logs,
    lastWordEvent: feedback,
    recentFloatingEvents: pushFloatingEvents(battle.recentFloatingEvents, floatingAdds, now),
    totalBreaks: battle.totalBreaks + (triggeredBreak ? 1 : 0),
    totalDamageDealt: battle.totalDamageDealt + wordDamageDealt,
    castHistory: [
      ...battle.castHistory,
      {
        actorName: actor.name,
        word: word.word,
        category: word.category,
        damage: wordDamageDealt,
        energyGain,
        hitWeakness,
        bibleRef: word.bibleRef,
        meaning: word.meaning,
      },
    ],
  };

  if (triggeredBreak) {
    nextBattle = applyBossBreakMechanicTrigger(nextBattle, actor.id, now);
  }
  if (nextBattle.mode !== 'solo') {
    nextBattle = applyTeamSynergyOnWord(nextBattle, {
      actorId: actor.id,
      word,
      targetId: target?.id,
      wordDamageDealt,
      hitWeakness,
      triggeredBreak,
      blockedByInvincible,
      blockedByBibleTrial,
      now,
    });
  }
  if (nextBattle.lambPets && nextBattle.lambPets.length > 0) {
    // Clear any active lamb hint targeting this actor now that they submitted a word
    const hadHintForActor = nextBattle.lambPets.some(
      (p) => p.activeHint?.targetCombatantId === actor.id,
    );
    if (hadHintForActor) {
      nextBattle = {
        ...nextBattle,
        lambPets: nextBattle.lambPets.map((p) =>
          p.activeHint?.targetCombatantId === actor.id
            ? { ...p, activeHint: undefined }
            : p,
        ),
      };
    }
  }
  nextBattle = checkBossPhaseTransition(nextBattle, now);
  nextBattle = evaluateBattleEnd(nextBattle);

  return { battle: nextBattle, feedback };
}

export interface CastSkillParams {
  actorId: string;
  skillId: string;
  targetId?: string;
}

/**
 * Real-time clickable Job Skill execution!
 * Spends exact integer Energy (2–9) anytime — no BP or Boost complexity.
 */
export function castHeroSkill(battle: BattleState, params: CastSkillParams): BattleState {
  if (battle.status !== 'ongoing' || battle.paused) return battle;
  const now = Date.now();
  const actor = battle.combatants.find((c) => c.id === params.actorId);
  if (!actor || !actor.alive || !actor.jobId) return battle;
  if (battle.reviveState?.activeRescuerToTarget?.[actor.id]) return battle;

  const job = JOBS[actor.jobId];
  const skill = job.skills.find((s) => s.id === params.skillId);
  if (!skill) return battle;
  if (actor.energy < skill.energyCost) return battle;

  const isUltimate = skill.energyCost >= 8;
  const atkBuffMult =
    (actor.buffs.atkUpMs > 0 ? 1.3 : 1.0) * (actor.buffs.atkDownMs > 0 ? 0.72 : 1.0);

  let combatants = battle.combatants.map((c) =>
    c.id === actor.id
      ? {
          ...c,
          energy: Math.max(0, c.energy - skill.energyCost),
        }
      : c,
  );

  let poolsByCombatantId = { ...battle.poolsByCombatantId };
  let lastUnlockedByCombatantId = { ...battle.lastUnlockedByCombatantId };
  const floatingAdds: Omit<FloatingEvent, 'id' | 'timestamp'>[] = [];
  const targetIds: string[] = [];
  let triggeredBreak = false;
  let skillIsCrit = false;
  let totalSkillDamage = 0;
  let maxSkillSingleHit = 0;
  let skillShieldsBroken = 0;
  let skillHealingTotal = 0;
  let skillShieldGranted = 0;
  let skillSupportCount = 0;
  let extraBreaks = 0;
  let skillKilledEnemy = false;
  const elapsedMs = getElapsedMs(battle);
  const elapsedSec = getElapsedSec(battle);
  let logs = [...battle.logs];

  const allies = combatants.filter((c) => c.alive && c.team === actor.team);
  const enemies = combatants.filter((c) => c.alive && c.team !== actor.team);

  const pickEnemyTargets = (): Combatant[] => {
    if (skill.targetType === 'all_enemies') return enemies;
    const single = getDefaultEnemyTarget({ ...battle, combatants }, actor, params.targetId);
    return single ? [single] : [];
  };

  if (skill.kind === 'attack' || skill.kind === 'analyze' || skill.kind === 'disrupt') {
    const targets = pickEnemyTargets();
    const totalBreakPower = skill.bonusBreak;

    for (const enemy of targets) {
      targetIds.push(enemy.id);
      const breakMult = enemy.isBroken
        ? battle.mode === 'pvp'
          ? skill.id === 'warrior_ultimate'
            ? 1.7
            : skill.id === 'hunter_rain'
              ? 1.6
              : 1.45
          : skill.id === 'warrior_ultimate'
            ? 2.2
            : skill.id === 'thief_phantom' || skill.id === 'hunter_rain'
              ? 2.05
              : 1.8
        : 1.0;
      const pvpSkillMult = battle.mode === 'pvp' ? 0.78 : 1.0;
      const critRoll =
        isUltimate ||
        enemy.isBroken ||
        skill.id === 'hunter_rain' ||
        skill.id === 'thief_phantom' ||
        Math.random() < 0.22;
      const critSkillMult =
        critRoll && !enemy.isBroken
          ? skill.id === 'hunter_rain'
            ? 1.38
            : 1.25
          : 1.0;
      const rawDamage =
        actor.atk *
        skill.powerMultiplier *
        atkBuffMult *
        breakMult *
        critSkillMult *
        pvpSkillMult *
        (0.95 + Math.random() * 0.1);
      const dmgRes = applyDamageWithShield(enemy, rawDamage);
      totalSkillDamage += dmgRes.hpDamage;
      maxSkillSingleHit = Math.max(maxSkillSingleHit, dmgRes.hpDamage);
      const hitCrit = critRoll && !dmgRes.blockedByInvincible && dmgRes.hpDamage > 0;
      if (hitCrit) skillIsCrit = true;
      if (enemy.alive && !dmgRes.nextAlive) {
        skillKilledEnemy = true;
      }

      let nextShields = enemy.shields;
      let nextBroken = enemy.isBroken;
      let nextBreakMs = enemy.breakRemainingMs;
      let nextAtb = enemy.atb;
      let nextEnemyEnergy = enemy.energy;
      let nextRevealed = enemy.revealedWeaknessIds;
      let nextAtkDownMs = enemy.buffs.atkDownMs;
      let nextVulnMs = enemy.buffs.vulnMs;
      let nextPoisonMs = enemy.buffs.poisonMs ?? 0;
      let nextPoisonDmg = enemy.buffs.poisonDmgPerTick ?? 0;
      let nextBurnMs = enemy.buffs.burnMs ?? 0;
      let nextBurnDmg = enemy.buffs.burnDmgPerTick ?? 0;

      if (skill.kind === 'analyze') {
        nextRevealed = enemy.weaknesses.map((w) => w.id);
        nextVulnMs = Math.max(nextVulnMs, 12_000);
        skillSupportCount += 1;
        floatingAdds.push({ targetId: enemy.id, value: '破防看破 +20%!', tone: 'debuff' });
      } else if (skill.id === 'warrior_slash' && !dmgRes.blockedByInvincible) {
        nextVulnMs = Math.max(nextVulnMs, 8_000);
        floatingAdds.push({ targetId: enemy.id, value: '破防!', tone: 'debuff' });
      }

      if (skill.id === 'hunter_snare') {
        if (!dmgRes.blockedByInvincible) {
          nextVulnMs = Math.max(nextVulnMs, 8_000);
        }
        if (battle.mode === 'pvp') {
          if (!dmgRes.blockedByInvincible) {
            nextEnemyEnergy = Math.max(0, nextEnemyEnergy - 2);
            floatingAdds.push({ targetId: enemy.id, value: '破防＆奪能 -2!', tone: 'debuff' });
          }
        } else {
          nextAtb = Math.max(0, nextAtb - 35);
          floatingAdds.push({ targetId: enemy.id, value: '破防＆擊退!', tone: 'debuff' });
        }
        skillSupportCount += 1;
      } else if (skill.id === 'thief_pilfer') {
        if (battle.mode === 'pvp') {
          if (!dmgRes.blockedByInvincible) {
            nextEnemyEnergy = Math.max(0, nextEnemyEnergy - 1);
          }
        } else {
          nextAtb = Math.max(0, nextAtb - 20);
        }
        nextAtkDownMs = Math.max(nextAtkDownMs, battle.mode === 'pvp' ? 12_000 : 15_000);
        if (!dmgRes.blockedByInvincible && dmgRes.nextAlive) {
          const pvpDotMult = battle.mode === 'pvp' ? 0.75 : 1.0;
          nextPoisonMs = Math.max(nextPoisonMs, 12_000);
          nextPoisonDmg = Math.max(
            nextPoisonDmg,
            Math.max(14, Math.round(actor.atk * 0.55 * pvpDotMult)),
          );
          floatingAdds.push({
            targetId: enemy.id,
            value: battle.mode === 'pvp' ? '劇毒＆降攻-1能!' : '劇毒＆降攻!',
            tone: 'poison',
          });
        } else {
          floatingAdds.push({ targetId: enemy.id, value: '降攻＆緩速', tone: 'debuff' });
        }
        skillSupportCount += 1;
      } else if (
        (skill.id === 'warrior_ultimate' || skill.id === 'scholar_meteor') &&
        !dmgRes.blockedByInvincible &&
        dmgRes.nextAlive
      ) {
        const pvpDotMult = battle.mode === 'pvp' ? 0.75 : 1.0;
        nextBurnMs = Math.max(nextBurnMs, 10_000);
        nextBurnDmg = Math.max(
          nextBurnDmg,
          Math.max(16, Math.round(actor.atk * 0.6 * pvpDotMult)),
        );
        floatingAdds.push({ targetId: enemy.id, value: '灼燒!', tone: 'burn' });
      }

      if (!enemy.isBroken && totalBreakPower > 0 && dmgRes.nextAlive && !dmgRes.blockedByInvincible) {
        const brokenLayers = Math.min(enemy.shields, totalBreakPower);
        skillShieldsBroken += brokenLayers;
        nextShields = Math.max(0, enemy.shields - totalBreakPower);
        if (nextShields === 0) {
          nextBroken = true;
          nextBreakMs = battle.breakDurationMs ?? BREAK_DURATION_MS;
          nextAtb = 0;
          triggeredBreak = true;
          extraBreaks += 1;
        }
      }

      combatants = combatants.map((c) => {
        if (c.id !== enemy.id) return c;
        const prevEnemyStats = c.stats ?? createEmptyBattleStats();
        return {
          ...c,
          hp: dmgRes.nextHp,
          energy: nextEnemyEnergy,
          alive: dmgRes.nextAlive,
          shields: nextShields,
          isBroken: nextBroken,
          breakRemainingMs: nextBreakMs,
          atb: nextAtb,
          revealedWeaknessIds: nextRevealed,
          stats: {
            ...prevEnemyStats,
            damageTaken: (prevEnemyStats.damageTaken ?? 0) + dmgRes.hpDamage,
          },
          buffs: {
            ...c.buffs,
            shieldHp: dmgRes.nextShieldHp,
            atkDownMs: nextAtkDownMs,
            vulnMs: nextVulnMs,
            poisonMs: nextPoisonMs,
            poisonDmgPerTick: nextPoisonDmg,
            burnMs: nextBurnMs,
            burnDmgPerTick: nextBurnDmg,
          },
        };
      });

      floatingAdds.push({
        targetId: enemy.id,
        value: dmgRes.blockedByInvincible
          ? '聖城免疫!'
          : `-${dmgRes.hpDamage}${enemy.isBroken ? ' BREAK!' : hitCrit ? ' 暴擊!' : ''}`,
        tone: dmgRes.blockedByInvincible
          ? 'buff'
          : enemy.isBroken
            ? 'break'
            : hitCrit
              ? 'crit'
              : 'damage',
      });
      if (triggeredBreak) {
        floatingAdds.push({
          targetId: enemy.id,
          value: formatBreakLabel(battle.breakDurationMs ?? BREAK_DURATION_MS),
          tone: 'break',
        });
      }
    }

    if (triggeredBreak && battle.mode === 'solo' && battle.partySize === 1) {
      combatants = combatants.map((c) => {
        if (c.id === actor.id && c.alive) {
          const recover = Math.round(c.maxHp * 0.22);
          const nextHp = Math.min(c.maxHp, c.hp + recover);
          skillHealingTotal += Math.max(0, nextHp - c.hp);
          floatingAdds.push({ targetId: c.id, value: `破防回氣 +${recover}`, tone: 'heal' });
          return { ...c, hp: nextHp };
        }
        return c;
      });
    }

    // Secondary bonus effects on hybrid attack skills
    if (skill.id === 'cleric_smite' && totalSkillDamage > 0) {
      const healVal =
        battle.mode === 'pvp'
          ? Math.max(15, Math.round(totalSkillDamage * 0.16))
          : Math.max(32, Math.round(totalSkillDamage * 0.3));
      combatants = combatants.map((c) => {
        if (c.alive && c.team === actor.team) {
          const nextHp = Math.min(c.maxHp, c.hp + healVal);
          skillHealingTotal += Math.max(0, nextHp - c.hp);
          floatingAdds.push({ targetId: c.id, value: `+${healVal} HP`, tone: 'heal' });
          return { ...c, hp: nextHp };
        }
        return c;
      });
    } else if (skill.id === 'bard_finale') {
      const healVal = battle.mode === 'pvp' ? 36 : 52;
      skillSupportCount += Math.max(1, allies.length);
      combatants = combatants.map((c) => {
        if (c.alive && c.team === actor.team) {
          const nextHp = Math.min(c.maxHp, c.hp + healVal);
          skillHealingTotal += Math.max(0, nextHp - c.hp);
          floatingAdds.push({ targetId: c.id, value: `+${healVal} & 攻UP`, tone: 'heal' });
          return {
            ...c,
            hp: nextHp,
            buffs: { ...c.buffs, atkUpMs: Math.max(c.buffs.atkUpMs, 18_000) },
          };
        }
        return c;
      });
    }

    logs = appendLog(
      logs,
      elapsedSec,
      `${actor.name} 施放【${skill.name}】造成 ${totalSkillDamage} 傷害${
        triggeredBreak ? '並擊破護盾！' : '！'
      }`,
      isUltimate || triggeredBreak ? 'gold' : 'sky',
    );
  } else if (skill.kind === 'heal') {
    const pvpHealMult = battle.mode === 'pvp' ? 0.56 : 1.0;
    const healAmount = Math.round(actor.atk * 2.55 * skill.powerMultiplier * pvpHealMult);
    for (const ally of allies) {
      targetIds.push(ally.id);
      floatingAdds.push({ targetId: ally.id, value: `+${healAmount} HP`, tone: 'heal' });
    }
    combatants = combatants.map((c) => {
      if (c.alive && c.team === actor.team) {
        const nextHp = Math.min(c.maxHp, c.hp + healAmount);
        skillHealingTotal += Math.max(0, nextHp - c.hp);
        return { ...c, hp: nextHp };
      }
      return c;
    });
    skillSupportCount += 1;
    logs = appendLog(
      logs,
      elapsedSec,
      `${actor.name} 施放【${skill.name}】為全隊回復 ${healAmount} HP！`,
      'emerald',
    );
  } else if (skill.kind === 'shield') {
    const isHolyCity = skill.id === 'cleric_aegis';
    if (isHolyCity) {
      // 遙遠的聖城：PvE 維持全隊大回血 + 12 秒無敵；PvP 競技場平衡為 4 秒無敵與適度回血
      const isPvp = battle.mode === 'pvp';
      const invincMs = isPvp ? 3_500 : 12_000;
      const invincSec = isPvp ? 3.5 : 12;
      const healVal = Math.round(actor.atk * (isPvp ? 1.25 : 2.8));
      for (const ally of allies) {
        targetIds.push(ally.id);
        floatingAdds.push({
          targetId: ally.id,
          value: `+${healVal} & 無敵${invincSec}s!`,
          tone: 'heal',
        });
      }
      skillSupportCount += Math.max(2, allies.length + 1);
      combatants = combatants.map((c) => {
        if (c.alive && c.team === actor.team) {
          const nextHp = Math.min(c.maxHp, c.hp + healVal);
          skillHealingTotal += Math.max(0, nextHp - c.hp);
          return {
            ...c,
            hp: nextHp,
            buffs: {
              ...c.buffs,
              invincibleMs: Math.max(c.buffs.invincibleMs, invincMs),
            },
          };
        }
        return c;
      });
      logs = appendLog(
        logs,
        elapsedSec,
        isPvp
          ? `${actor.name} 施放【遙遠的聖城】為全隊回復 ${healVal} HP，並展開 ${invincSec} 秒無敵聖光護盾（競技平衡）！`
          : `${actor.name} 施放【遙遠的聖城】為全隊回復 ${healVal} HP，並展開 12 秒無敵聖光護盾！`,
        'gold',
      );
    } else {
      // 鋼鐵聖壁
      const shieldVal = battle.mode === 'pvp' ? 135 : 95;
      const guardDuration = 10_000;
      for (const ally of allies) {
        targetIds.push(ally.id);
        floatingAdds.push({
          targetId: ally.id,
          value: `聖壁 +${shieldVal}`,
          tone: 'buff',
        });
      }
      skillShieldGranted += shieldVal * allies.length;
      skillSupportCount += Math.max(1, allies.length);
      combatants = combatants.map((c) =>
        c.alive && c.team === actor.team
          ? {
              ...c,
              buffs: {
                ...c.buffs,
                shieldHp: Math.min(c.maxHp, c.buffs.shieldHp + shieldVal),
                guardMs: Math.max(c.buffs.guardMs, guardDuration),
              },
            }
          : c,
      );
      logs = appendLog(
        logs,
        elapsedSec,
        `${actor.name} 施放【${skill.name}】替全隊附加 ${shieldVal} 護盾與 10 秒減傷！`,
        'emerald',
      );
    }
  } else if (skill.kind === 'buff') {
    if (skill.id === 'scholar_haste') {
      const dur = 15_000;
      for (const ally of allies) {
        targetIds.push(ally.id);
        floatingAdds.push({
          targetId: ally.id,
          value: battle.mode === 'pvp' ? '攻UP＆長詞+1能' : '攻UP＆弱點+1能',
          tone: 'buff',
        });
      }
      skillSupportCount += Math.max(1, allies.length);
      combatants = combatants.map((c) =>
        c.alive && c.team === actor.team
          ? {
              ...c,
              buffs: {
                ...c.buffs,
                atkUpMs: Math.max(c.buffs.atkUpMs, dur),
                hasteMs: Math.max(c.buffs.hasteMs, dur),
              },
            }
          : c,
      );
      logs = appendLog(
        logs,
        elapsedSec,
        battle.mode === 'pvp'
          ? `${actor.name} 展開【${skill.name}】，全隊獲得 15 秒攻擊提升與長詞／成語／聖經額外 +1 能量！`
          : `${actor.name} 展開【${skill.name}】，全隊獲得 15 秒攻擊提升與弱點詞額外 +1 能量！`,
        'sky',
      );
    } else {
      // 讚美詩 (bard_charge)
      const otherAllies = allies.filter((a) => a.id !== actor.id);
      if (otherAllies.length > 0) {
        for (const ally of otherAllies) {
          targetIds.push(ally.id);
          floatingAdds.push({ targetId: ally.id, value: '+2 能量', tone: 'energy' });
        }
        skillSupportCount += otherAllies.length * 2;
        combatants = combatants.map((c) =>
          c.alive && c.team === actor.team && c.id !== actor.id
            ? {
                ...c,
                energy: Math.min(c.maxEnergy, c.energy + 2),
              }
            : c,
        );
        logs = appendLog(
          logs,
          elapsedSec,
          `${actor.name} 吟唱【${skill.name}】，替所有隊友回復 +2 能量！`,
          'gold',
        );
      } else {
        // 單人／1v1 模式：避免自我無限循環，改為音波打擊 + 自身回血 + 10 秒增傷
        const soloHeal = battle.mode === 'pvp' ? 39 : 60;
        const soloTarget = getDefaultEnemyTarget({ ...battle, combatants }, actor, params.targetId);
        let sonicDmg = 0;
        targetIds.push(actor.id);
        floatingAdds.push({ targetId: actor.id, value: `+${soloHeal} & 攻UP`, tone: 'heal' });
        combatants = combatants.map((c) => {
          if (c.id === actor.id) {
            const nextHp = Math.min(c.maxHp, c.hp + soloHeal);
            skillHealingTotal += Math.max(0, nextHp - c.hp);
            return {
              ...c,
              hp: nextHp,
              buffs: { ...c.buffs, atkUpMs: Math.max(c.buffs.atkUpMs, 10_000) },
            };
          }
          if (soloTarget && c.id === soloTarget.id) {
            const breakMult = c.isBroken ? 1.6 : 1.0;
            const pvpSoloMult = battle.mode === 'pvp' ? 0.78 : 1.0;
            const res = applyDamageWithShield(
              c,
              actor.atk *
                (battle.mode === 'pvp' ? 1.1 : 1.15) *
                atkBuffMult *
                breakMult *
                pvpSoloMult *
                (0.95 + Math.random() * 0.1),
            );
            sonicDmg = res.hpDamage;
            totalSkillDamage += res.hpDamage;
            maxSkillSingleHit = Math.max(maxSkillSingleHit, res.hpDamage);
            targetIds.push(c.id);
            floatingAdds.push({
              targetId: c.id,
              value: res.blockedByInvincible ? '聖城免疫!' : `-${res.hpDamage}`,
              tone: res.blockedByInvincible ? 'buff' : c.isBroken ? 'break' : 'damage',
            });
            return {
              ...c,
              hp: res.nextHp,
              alive: res.nextAlive,
              buffs: { ...c.buffs, shieldHp: res.nextShieldHp },
            };
          }
          return c;
        });
        skillSupportCount += 1;
        logs = appendLog(
          logs,
          elapsedSec,
          `${actor.name} 獨唱【${skill.name}】，以音波造成 ${sonicDmg} 傷害，回復 ${soloHeal} HP 並獲得 10 秒增傷！`,
          'gold',
        );
      }
    }
  } else if (skill.kind === 'unlock_symbol') {
    // 普天頌讚 (bard_inspire)
    const enemyWeaknesses = getAllEnemyWeaknesses(combatants, actor.team);
    for (const ally of allies) {
      targetIds.push(ally.id);
      const pool = poolsByCombatantId[ally.id] ?? [];
      const res = unlockNextZhuyinSymbol(pool, enemyWeaknesses);
      poolsByCombatantId[ally.id] = res.nextPool;
      if (res.unlockedSymbol) {
        skillSupportCount += 1;
        lastUnlockedByCombatantId[ally.id] = { symbol: res.unlockedSymbol, timestamp: now };
        floatingAdds.push({
          targetId: ally.id,
          value: `解鎖「${res.unlockedSymbol}」`,
          tone: 'buff',
        });
      }
    }
    logs = appendLog(
      logs,
      elapsedSec,
      `${actor.name} 奏出【${skill.name}】，全隊立即解鎖 +1 個全新注音符號！`,
      'gold',
    );
  }

  // Record skill contribution metrics on the caster for accurate Victory MVP scoring
  combatants = combatants.map((c) => {
    if (c.id !== actor.id) return c;
    const prev = c.stats ?? createEmptyBattleStats();
    const gapMs = Math.max(0, elapsedMs - (prev.lastActionElapsedMs ?? 0));
    return {
      ...c,
      stats: {
        ...prev,
        damageDealt: prev.damageDealt + totalSkillDamage,
        healingDone: prev.healingDone + skillHealingTotal,
        shieldGranted: prev.shieldGranted + skillShieldGranted,
        shieldsBroken: prev.shieldsBroken + skillShieldsBroken,
        breaksTriggered: prev.breaksTriggered + extraBreaks,
        skillsCast: prev.skillsCast + 1,
        ultimatesCast: (prev.ultimatesCast ?? 0) + (isUltimate ? 1 : 0),
        partySupportCount: prev.partySupportCount + skillSupportCount,
        highestSingleHit: Math.max(prev.highestSingleHit, maxSkillSingleHit),
        lastActionElapsedMs: elapsedMs,
        longestIdleMs: Math.max(prev.longestIdleMs ?? 0, gapMs),
        landedKillingBlow: Boolean(prev.landedKillingBlow || skillKilledEnemy),
      },
    };
  });

  const anim: ActionAnimation = {
    id: nextId('anim'),
    actorId: actor.id,
    actorName: actor.name,
    targetIds,
    skillId: skill.id,
    skillName: skill.name,
    isAoe: skill.targetType === 'all_enemies' || skill.targetType === 'all_allies',
    isUltimate,
    isCrit: skillIsCrit,
    triggeredBreak,
    hitWeakness: false,
    timestamp: now,
  };

  let nextBattle: BattleState = {
    ...battle,
    combatants,
    poolsByCombatantId,
    lastUnlockedByCombatantId,
    logs,
    lastAnimation: anim,
    recentFloatingEvents: pushFloatingEvents(battle.recentFloatingEvents, floatingAdds, now),
    totalBreaks: battle.totalBreaks + extraBreaks,
    totalDamageDealt: battle.totalDamageDealt + totalSkillDamage,
  };

  if (triggeredBreak) {
    nextBattle = applyBossBreakMechanicTrigger(nextBattle, actor.id, now);
  }
  nextBattle = checkBossPhaseTransition(nextBattle, now);
  nextBattle = evaluateBattleEnd(nextBattle);
  return nextBattle;
}

/**
 * Manual personal pool reshuffle with 12-second cooldown, preserving unlocked symbol count!
 */
export function redrawPersonalPool(battle: BattleState, combatantId: string): BattleState {
  if (battle.status !== 'ongoing' || battle.paused) return battle;
  const actor = battle.combatants.find((c) => c.id === combatantId);
  if (!actor || !actor.alive || actor.redrawCooldownMs > 0) return battle;

  const currentPool = battle.poolsByCombatantId[combatantId] ?? [];
  const enemyWeaknesses = getAllEnemyWeaknesses(battle.combatants, actor.team);
  const { pool, hintSeedWord } = reshufflePoolPreservingCount(
    currentPool,
    battle.dictSettings,
    enemyWeaknesses,
    {
      preferCategory: getJobPreferredCategory(actor.jobId),
      usedWords: battle.usedWords,
    },
  );

  const nextBossMechanic =
    battle.bossMechanic?.heatedTilesByCombatantId?.[combatantId]
      ? {
          ...battle.bossMechanic,
          heatedTilesByCombatantId: {
            ...battle.bossMechanic.heatedTilesByCombatantId,
            [combatantId]: [],
          },
        }
      : battle.bossMechanic;

  return {
    ...battle,
    bossMechanic: nextBossMechanic,
    combatants: battle.combatants.map((c) =>
      c.id === combatantId ? { ...c, redrawCooldownMs: REDRAW_COOLDOWN_MS } : c,
    ),
    poolsByCombatantId: {
      ...battle.poolsByCombatantId,
      [combatantId]: pool,
    },
    hintWordByCombatantId: {
      ...battle.hintWordByCombatantId,
      [combatantId]: hintSeedWord,
    },
    logs: appendLog(
      battle.logs,
      getElapsedSec(battle),
      `${actor.name} 重洗了個人注音卡池（保留 ${pool.length} 個已解鎖注音）。`,
      'neutral',
    ),
  };
}

function pickWeightedBossIntent(pool: BossIntent[], aoeWeight: number): BossIntent {
  const weights = pool.map((intent) => (intent.target === 'all' ? aoeWeight : 1.0));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let roll = Math.random() * totalWeight;
  for (let i = 0; i < pool.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

function resolveBossSkillId(monsterKey: string | undefined, intent: BossIntent): string {
  if (monsterKey === 'babel_leviathan') {
    if (intent.name.includes('鎖鏈')) return 'boss_babel_chains';
    if (intent.name.includes('漩渦')) return 'boss_babel_vortex';
    if (intent.name.includes('裂顎')) return 'boss_babel_jaw';
    if (intent.name.includes('黑炎') || intent.name.includes('餘燼')) return 'boss_babel_blackflame';
    if (intent.name.includes('崩滅')) return 'boss_babel_cataclysm';
    if (intent.name.includes('審判')) return 'boss_babel_judgment';
    if (intent.name.includes('洪流')) return 'boss_babel_torrent';
  }
  return `boss_${monsterKey ?? 'generic'}_${intent.target}`;
}

function executeBossAtbAttack(battle: BattleState, boss: Combatant, now: number): BattleState {
  const stageBoss = STAGES[battle.stageId].boss;
  const scaling = getBossPartyScaling(battle.partySize);
  const intentPool =
    battle.bossPhase === 3 && stageBoss.phase3Intents
      ? stageBoss.phase3Intents
      : battle.bossPhase >= 2
        ? stageBoss.phase2Intents
        : stageBoss.phase1Intents;
  const intent: BossIntent = boss.nextIntent ?? intentPool[0];
  const nextIntent = pickWeightedBossIntent(intentPool, scaling.aoeIntentWeight);

  const livingHeroes = battle.combatants.filter((c) => c.alive && c.team === 'party');
  if (livingHeroes.length === 0) return evaluateBattleEnd(battle);

  const targets =
    intent.target === 'all'
      ? livingHeroes
      : [livingHeroes[Math.floor(Math.random() * livingHeroes.length)]];

  const atkDebuff = boss.buffs.atkDownMs > 0 ? 0.72 : 1.0;
  const atkBoost = boss.buffs.atkUpMs > 0 ? 1.25 : 1.0;
  const floatingAdds: Omit<FloatingEvent, 'id' | 'timestamp'>[] = [];
  let totalDealt = 0;
  let drainedAnyHero = false;
  let blackflameIgnitedAny = false;
  const isBabel = boss.monsterKey === 'babel_leviathan';
  const isBabelJaw = isBabel && intent.name.includes('裂顎');
  const isBabelChains = isBabel && intent.name.includes('鎖鏈');
  const isBabelVortex = isBabel && intent.name.includes('漩渦');
  const isBabelBlackflame = isBabel && intent.name.includes('黑炎');
  const isBabelCataclysm = isBabel && intent.name.includes('崩滅');
  const isBabelJudgment = isBabel && intent.name.includes('審判');
  const isBabelTorrent = isBabel && intent.name.includes('洪流');

  const nextHeatedMap: Record<string, HeatedTileEntry[]> | null =
    isBabelBlackflame && battle.bossMechanic
      ? { ...(battle.bossMechanic.heatedTilesByCombatantId ?? {}) }
      : null;

  const combatantsAfterHits = battle.combatants.map((c) => {
    if (c.id === boss.id) {
      return {
        ...c,
        atb: 0,
        nextIntent,
      };
    }
    const isHit = targets.some((t) => t.id === c.id);
    if (!isHit) return c;

    const shieldShredMult = isBabelJaw && c.buffs.shieldHp > 0 ? 1.35 : 1.0;
    const rawDmg =
      boss.atk *
      intent.powerMultiplier *
      atkDebuff *
      atkBoost *
      shieldShredMult *
      (0.92 + Math.random() * 0.16);
    const res = applyDamageWithShield(c, rawDmg);
    totalDealt += res.hpDamage;
    floatingAdds.push({
      targetId: c.id,
      value: res.blockedByInvincible ? '聖城免疫!' : res.hpDamage > 0 ? `-${res.hpDamage}` : '格擋!',
      tone: res.hpDamage > 0 ? 'damage' : 'buff',
    });
    if (shieldShredMult > 1 && !res.blockedByInvincible) {
      floatingAdds.push({ targetId: c.id, value: '護盾粉碎!', tone: 'debuff' });
    }

    // Boss signature status afflictions (Poison, Burn, DEF Down, ATK Down, Energy Drain)
    let nextPoisonMs = c.buffs.poisonMs ?? 0;
    let nextPoisonDmg = c.buffs.poisonDmgPerTick ?? 0;
    let nextBurnMs = c.buffs.burnMs ?? 0;
    let nextBurnDmg = c.buffs.burnDmgPerTick ?? 0;
    let nextVulnMs = c.buffs.vulnMs;
    let nextAtkDownMs = c.buffs.atkDownMs;
    let nextEnergy = c.energy;

    if (!res.blockedByInvincible && res.nextAlive) {
      if (
        boss.monsterKey === 'forest_treant' &&
        (intent.name.includes('孢子') || intent.name.includes('藤蔓'))
      ) {
        nextPoisonMs = Math.max(nextPoisonMs, 10_000);
        nextPoisonDmg = Math.max(nextPoisonDmg, Math.max(10, Math.round(boss.atk * 0.28)));
        floatingAdds.push({ targetId: c.id, value: '中毒!', tone: 'poison' });
      } else if (
        boss.monsterKey === 'ember_drake' &&
        (intent.name.includes('熱浪') ||
          intent.name.includes('龍息') ||
          intent.name.includes('熔核') ||
          intent.name.includes('烈焰'))
      ) {
        nextBurnMs = Math.max(nextBurnMs, 10_000);
        nextBurnDmg = Math.max(nextBurnDmg, Math.max(12, Math.round(boss.atk * 0.32)));
        floatingAdds.push({ targetId: c.id, value: '灼燒!', tone: 'burn' });
      } else if (
        boss.monsterKey === 'astral_archon' &&
        (intent.name.includes('鎮壓') || intent.name.includes('裂解') || intent.name.includes('星雨'))
      ) {
        nextVulnMs = Math.max(nextVulnMs, 10_000);
        floatingAdds.push({ targetId: c.id, value: '破防!', tone: 'debuff' });
      } else if (isBabel) {
        if (intent.name.includes('餘燼') || isBabelBlackflame || isBabelCataclysm) {
          nextBurnMs = Math.max(nextBurnMs, 10_000);
          nextBurnDmg = Math.max(nextBurnDmg, Math.max(12, Math.round(boss.atk * 0.3)));
          floatingAdds.push({ targetId: c.id, value: '深淵灼燒!', tone: 'burn' });
        }
        if (isBabelJudgment || isBabelCataclysm || isBabelChains || isBabelJaw) {
          nextVulnMs = Math.max(nextVulnMs, 10_000);
          floatingAdds.push({ targetId: c.id, value: '破防!', tone: 'debuff' });
        }
        if (isBabelChains && nextEnergy > 0) {
          nextEnergy = Math.max(0, nextEnergy - 1);
          floatingAdds.push({ targetId: c.id, value: '能量枷鎖 -1', tone: 'debuff' });
        }
        if (isBabelVortex && nextEnergy > 0) {
          nextEnergy = Math.max(0, nextEnergy - 1);
          drainedAnyHero = true;
          floatingAdds.push({ targetId: c.id, value: '虛空虹吸 -1能', tone: 'debuff' });
        }
        if (isBabelJudgment) {
          const drained = Math.min(nextEnergy, 2);
          if (drained > 0) {
            nextEnergy = Math.max(0, nextEnergy - drained);
            floatingAdds.push({ targetId: c.id, value: `失語剝奪 -${drained}能`, tone: 'debuff' });
          }
          nextAtkDownMs = Math.max(nextAtkDownMs, 8_000);
          floatingAdds.push({ targetId: c.id, value: '降攻!', tone: 'debuff' });
        }
        if (isBabelBlackflame && nextHeatedMap) {
          const curList = nextHeatedMap[c.id] ?? [];
          if (curList.length < 1) {
            const alreadySet = new Set(curList.map((e) => e.symbol));
            const candidates = (battle.poolsByCombatantId[c.id] ?? []).filter(
              (t) =>
                t.kind !== 'wildcard' &&
                !alreadySet.has(t.symbol) &&
                t.symbol !== battle.bossMechanic?.silencedSymbol,
            );
            if (candidates.length > 0) {
              const picked = candidates[Math.floor(Math.random() * candidates.length)];
              nextHeatedMap[c.id] = [
                ...curList,
                {
                  symbol: picked.symbol,
                  remainingMs: STAGE2_LAVA_TILE_DURATION_MS,
                  maxMs: STAGE2_LAVA_TILE_DURATION_MS,
                },
              ];
              blackflameIgnitedAny = true;
              floatingAdds.push({ targetId: c.id, value: `黑炎點燃「${picked.symbol}」!`, tone: 'burn' });
            }
          }
        }
      }
    }

    const prevStats = c.stats ?? createEmptyBattleStats();
    return {
      ...c,
      hp: res.nextHp,
      alive: res.nextAlive,
      energy: nextEnergy,
      stats: {
        ...prevStats,
        damageTaken: (prevStats.damageTaken ?? 0) + res.hpDamage,
      },
      buffs: {
        ...c.buffs,
        shieldHp: res.nextShieldHp,
        vulnMs: nextVulnMs,
        atkDownMs: nextAtkDownMs,
        poisonMs: nextPoisonMs,
        poisonDmgPerTick: nextPoisonDmg,
        burnMs: nextBurnMs,
        burnDmgPerTick: nextBurnDmg,
      },
    };
  });

  // Post-hit Boss self-effects for Babel Abyss Phase 2/3 signature skills
  let bossHealAmount = 0;
  const bossAtbBonus = isBabelVortex && drainedAnyHero ? 12 : 0;
  const grantBossCataclysmAtkUp = isBabelCataclysm;
  if (isBabelTorrent && totalDealt > 0) {
    bossHealAmount = Math.min(Math.round(boss.maxHp * 0.03), Math.round(totalDealt * 0.6));
  }

  const combatants =
    bossAtbBonus > 0 || grantBossCataclysmAtkUp || bossHealAmount > 0
      ? combatantsAfterHits.map((c) => {
          if (c.id !== boss.id) return c;
          const nextHp = Math.min(c.maxHp, c.hp + bossHealAmount);
          return {
            ...c,
            hp: nextHp,
            atb: Math.min(100, c.atb + bossAtbBonus),
            buffs: {
              ...c.buffs,
              atkUpMs: grantBossCataclysmAtkUp
                ? Math.max(c.buffs.atkUpMs, 6_000)
                : c.buffs.atkUpMs,
            },
          };
        })
      : combatantsAfterHits;

  if (bossAtbBonus > 0) {
    floatingAdds.push({ targetId: boss.id, value: '虛空加速 +12%', tone: 'buff' });
  }
  if (grantBossCataclysmAtkUp) {
    floatingAdds.push({ targetId: boss.id, value: '終末狂威 攻UP!', tone: 'buff' });
  }
  if (bossHealAmount > 0) {
    floatingAdds.push({ targetId: boss.id, value: `生命虹吸 +${bossHealAmount}`, tone: 'heal' });
  }

  const extraEffects: string[] = [];
  if (bossAtbBonus > 0) extraEffects.push('虹吸能量並加速行動');
  if (blackflameIgnitedAny) extraEffects.push('點燃黑炎過熱注音');
  if (grantBossCataclysmAtkUp) extraEffects.push('自身獲得終末攻UP');
  if (bossHealAmount > 0) extraEffects.push(`汲取生命 +${bossHealAmount}`);
  const extraSuffix = extraEffects.length > 0 ? `（${extraEffects.join('、')}）` : '';

  const anim: ActionAnimation = {
    id: nextId('anim'),
    actorId: boss.id,
    actorName: boss.name,
    targetIds: targets.map((t) => t.id),
    skillId: resolveBossSkillId(boss.monsterKey, intent),
    skillName: intent.name,
    isAoe: intent.target === 'all',
    isUltimate: Boolean(intent.phase2Only || intent.phase3Only),
    triggeredBreak: false,
    hitWeakness: false,
    timestamp: now,
  };

  const nextBossMechanic =
    nextHeatedMap && battle.bossMechanic
      ? { ...battle.bossMechanic, heatedTilesByCombatantId: nextHeatedMap }
      : battle.bossMechanic;

  const nextBattle: BattleState = {
    ...battle,
    combatants,
    bossMechanic: nextBossMechanic,
    lastAnimation: anim,
    recentFloatingEvents: pushFloatingEvents(battle.recentFloatingEvents, floatingAdds, now),
    logs: appendLog(
      battle.logs,
      getElapsedSec(battle),
      totalDealt > 0
        ? `${boss.name} 發動【${intent.name}】，對旅人造成共 ${totalDealt} 點傷害${extraSuffix}！`
        : `${boss.name} 發動【${intent.name}】，但被聖光護盾完全擋下${extraSuffix}！`,
      totalDealt > 0 ? 'crimson' : 'gold',
    ),
  };

  return evaluateBattleEnd(nextBattle);
}

export function toggleBattlePause(battle: BattleState, actorName: string): BattleState {
  if (battle.status !== 'ongoing' || battle.mode === 'pvp') return battle;
  const nextPaused = !battle.paused;
  const nextReviveState =
    nextPaused && battle.reviveState
      ? {
          progressMsByTargetId: battle.reviveState.progressMsByTargetId,
          activeRescuerToTarget: {},
        }
      : battle.reviveState;
  return {
    ...battle,
    paused: nextPaused,
    pausedBy: nextPaused ? actorName : null,
    reviveState: nextReviveState,
    logs: appendLog(
      battle.logs,
      getElapsedSec(battle),
      nextPaused ? `${actorName} 暫停了戰鬥。` : `${actorName} 恢復了戰鬥！`,
      'neutral',
    ),
  };
}

/**
 * Pure real-time simulation tick (invoked every ~250ms in both Solo and Server Multiplayer).
 * Drives the 3:00 countdown, Boss ATB charging & strikes, BREAK 10s recovery, and Buff timers.
 */
export function skipBattleIntro(battle: BattleState): BattleState {
  if ((battle.introRemainingMs ?? 0) <= 0) return battle;
  return {
    ...battle,
    introRemainingMs: 0,
  };
}

export function advanceBattleTick(battle: BattleState, deltaMs: number): BattleState {
  if (battle.status !== 'ongoing' || battle.paused) return battle;
  if ((battle.introRemainingMs ?? 0) > 0) {
    return {
      ...battle,
      introRemainingMs: Math.max(0, (battle.introRemainingMs ?? 0) - deltaMs),
    };
  }
  const now = Date.now();
  const nextTimeRemainingMs = Math.max(0, battle.timeRemainingMs - deltaMs);

  let bossToAttack: Combatant | null = null;
  let logs = battle.logs;
  let floatingAdds: Omit<FloatingEvent, 'id' | 'timestamp'>[] = [];
  const elapsedSec = Math.max(0, Math.round((battle.durationMs - nextTimeRemainingMs) / 1000));

  const stageBoss = STAGES[battle.stageId].boss;

  const DOT_TICK_MS = 2_500;
  let dotDamageOccurred = false;

  const combatants = battle.combatants.map((c) => {
    if (!c.alive) return c;

    const nextRedrawCd = Math.max(0, c.redrawCooldownMs - deltaMs);
    const prevPoisonMs = c.buffs.poisonMs ?? 0;
    const prevBurnMs = c.buffs.burnMs ?? 0;

    let nextPoisonMs = Math.max(0, prevPoisonMs - deltaMs);
    let nextPoisonAccum = prevPoisonMs > 0 ? (c.buffs.poisonTickAccumMs ?? 0) + deltaMs : 0;
    let nextBurnMs = Math.max(0, prevBurnMs - deltaMs);
    let nextBurnAccum = prevBurnMs > 0 ? (c.buffs.burnTickAccumMs ?? 0) + deltaMs : 0;

    let curHp = c.hp;
    let curAlive: boolean = c.alive;
    let curShieldHp = c.buffs.shieldHp;
    let dotTaken = 0;

    // Periodic Poison DoT tick
    if (prevPoisonMs > 0 && nextPoisonAccum >= DOT_TICK_MS && curAlive) {
      nextPoisonAccum -= DOT_TICK_MS;
      const dmgVal = Math.max(8, c.buffs.poisonDmgPerTick ?? 14);
      if (c.buffs.invincibleMs > 0) {
        floatingAdds.push({ targetId: c.id, value: '聖城免疫', tone: 'buff' });
      } else {
        const absorbed = Math.min(curShieldHp, dmgVal);
        curShieldHp -= absorbed;
        const hpDmg = Math.max(0, dmgVal - absorbed);
        curHp = Math.max(0, curHp - hpDmg);
        curAlive = curHp > 0;
        dotTaken += hpDmg;
        dotDamageOccurred = true;
        floatingAdds.push({
          targetId: c.id,
          value: hpDmg > 0 ? `中毒 -${hpDmg}` : '毒傷格擋',
          tone: 'poison',
        });
      }
    }
    if (nextPoisonMs === 0) nextPoisonAccum = 0;

    // Periodic Burn DoT tick
    if (prevBurnMs > 0 && nextBurnAccum >= DOT_TICK_MS && curAlive) {
      nextBurnAccum -= DOT_TICK_MS;
      const dmgVal = Math.max(10, c.buffs.burnDmgPerTick ?? 18);
      if (c.buffs.invincibleMs > 0) {
        floatingAdds.push({ targetId: c.id, value: '聖城免疫', tone: 'buff' });
      } else {
        const absorbed = Math.min(curShieldHp, dmgVal);
        curShieldHp -= absorbed;
        const hpDmg = Math.max(0, dmgVal - absorbed);
        curHp = Math.max(0, curHp - hpDmg);
        curAlive = curHp > 0;
        dotTaken += hpDmg;
        dotDamageOccurred = true;
        floatingAdds.push({
          targetId: c.id,
          value: hpDmg > 0 ? `灼燒 -${hpDmg}` : '灼燒格擋',
          tone: 'burn',
        });
      }
    }
    if (nextBurnMs === 0) nextBurnAccum = 0;

    const nextBuffs = {
      ...c.buffs,
      atkUpMs: Math.max(0, c.buffs.atkUpMs - deltaMs),
      atkDownMs: Math.max(0, c.buffs.atkDownMs - deltaMs),
      hasteMs: Math.max(0, c.buffs.hasteMs - deltaMs),
      guardMs: Math.max(0, c.buffs.guardMs - deltaMs),
      invincibleMs: Math.max(0, c.buffs.invincibleMs - deltaMs),
      vulnMs: Math.max(0, c.buffs.vulnMs - deltaMs),
      shieldHp: curShieldHp,
      poisonMs: curAlive ? nextPoisonMs : 0,
      poisonTickAccumMs: curAlive ? nextPoisonAccum : 0,
      poisonDmgPerTick: nextPoisonMs > 0 ? (c.buffs.poisonDmgPerTick ?? 0) : 0,
      burnMs: curAlive ? nextBurnMs : 0,
      burnTickAccumMs: curAlive ? nextBurnAccum : 0,
      burnDmgPerTick: nextBurnMs > 0 ? (c.buffs.burnDmgPerTick ?? 0) : 0,
    };

    const nextStats =
      dotTaken > 0
        ? {
            ...(c.stats ?? createEmptyBattleStats()),
            damageTaken: (c.stats?.damageTaken ?? 0) + dotTaken,
          }
        : c.stats;

    if (!curAlive) {
      return {
        ...c,
        hp: 0,
        alive: false,
        redrawCooldownMs: nextRedrawCd,
        stats: nextStats,
        buffs: nextBuffs,
      };
    }

    // Handle BREAK stun countdown & recovery
    if (c.isBroken) {
      const nextBreakMs = Math.max(0, c.breakRemainingMs - deltaMs);
      if (nextBreakMs === 0) {
        floatingAdds.push({ targetId: c.id, value: '護盾重鑄', tone: 'buff' });
        logs = appendLog(logs, elapsedSec, `${c.name} 從破防中恢復並重鑄了護盾！`, 'neutral');
        return {
          ...c,
          hp: curHp,
          isBroken: false,
          breakRemainingMs: 0,
          shields: c.maxShields,
          atb: c.isMonster ? Math.max(c.atb, getBossRecoveryAtb(battle.partySize)) : c.atb,
          redrawCooldownMs: nextRedrawCd,
          stats: nextStats,
          buffs: nextBuffs,
        };
      }
      return {
        ...c,
        hp: curHp,
        breakRemainingMs: nextBreakMs,
        redrawCooldownMs: nextRedrawCd,
        stats: nextStats,
        buffs: nextBuffs,
      };
    }

    // Advance Boss ATB gauge (scaled by party size, Phase 2/3 enrage speed & Breath charge)
    if (c.isMonster) {
      const scaling = getBossPartyScaling(battle.partySize);
      const phaseMult =
        battle.bossPhase === 3
          ? scaling.phase2AtbMultiplier * 1.12
          : battle.bossPhase === 2
            ? scaling.phase2AtbMultiplier
            : 1.0;
      const slowMult = nextBuffs.atkDownMs > 0 ? 0.85 : 1.0;
      const breathSlowMult = (battle.bossMechanic?.breathChargeMs ?? 0) > 0 ? 0.45 : 1.0;
      const atbGain =
        stageBoss.atbRatePerSec *
        scaling.atbSpeedMultiplier *
        phaseMult *
        slowMult *
        breathSlowMult *
        (deltaMs / 1000);
      const nextAtb = Math.min(100, c.atb + atbGain);
      const updated: Combatant = {
        ...c,
        hp: curHp,
        atb: nextAtb,
        redrawCooldownMs: nextRedrawCd,
        stats: nextStats,
        buffs: nextBuffs,
      };
      if (nextAtb >= 100) {
        bossToAttack = updated;
      }
      return updated;
    }

    return {
      ...c,
      hp: curHp,
      redrawCooldownMs: nextRedrawCd,
      stats: nextStats,
      buffs: nextBuffs,
    };
  });

  const phaseBanner =
    battle.phaseBanner && now - battle.phaseBanner.timestamp < 3600 ? battle.phaseBanner : null;

  const elapsedMsAfterTick = battle.durationMs - nextTimeRemainingMs;
  const effectivePhase: 1 | 2 | 3 =
    battle.mode === 'pvp'
      ? nextTimeRemainingMs <= 60_000
        ? 2
        : 1
      : battle.bossPhase;
  const atmoTick = computeAtmosphereForElapsed(
    battle.stageId,
    elapsedMsAfterTick,
    effectivePhase,
    battle.atmosphere,
  );
  const nextAtmosphere = atmoTick.state;
  if ((atmoTick.timeChanged || atmoTick.weatherChanged) && atmoTick.state.lastTransitionText) {
    logs = appendLog(logs, elapsedSec, `【天象更迭】${atmoTick.state.lastTransitionText}`, 'sky');
  }

  let nextBattle: BattleState = {
    ...battle,
    timeRemainingMs: nextTimeRemainingMs,
    phaseBanner,
    atmosphere: nextAtmosphere,
    combatants,
    logs,
    recentFloatingEvents:
      floatingAdds.length > 0
        ? pushFloatingEvents(battle.recentFloatingEvents, floatingAdds, now)
        : battle.recentFloatingEvents.filter((e) => now - e.timestamp < 2000),
    recentPings:
      battle.recentPings && battle.recentPings.length > 0
        ? battle.recentPings.filter((p) => now - p.timestamp < BATTLE_PING_TTL_MS)
        : battle.recentPings,
    teamSynergyByTeam: pruneExpiredTeamSynergy(battle.teamSynergyByTeam, now),
  };

  if (dotDamageOccurred) {
    nextBattle = checkBossPhaseTransition(nextBattle, now);
    nextBattle = evaluateBattleEnd(nextBattle);
  }

  if (nextBattle.status === 'ongoing') {
    nextBattle = advanceBossMechanicsTick(nextBattle, deltaMs, now);
  }

  if (bossToAttack && nextBattle.status === 'ongoing') {
    const latestBoss = nextBattle.combatants.find((c) => c.id === bossToAttack?.id && c.alive && !c.isBroken);
    if (latestBoss && latestBoss.atb >= 100) {
      nextBattle = executeBossAtbAttack(nextBattle, latestBoss, now);
    }
  }

  if (nextBattle.status === 'ongoing') {
    nextBattle = advanceLambPetsTick(nextBattle, deltaMs, now);
  }

  if (nextBattle.status === 'ongoing') {
    nextBattle = advanceReviveTick(nextBattle, deltaMs, now);
  }

  // Handle 3:00 time expiration
  if (nextBattle.status === 'ongoing' && nextBattle.timeRemainingMs <= 0) {
    if (nextBattle.mode === 'pvp') {
      const redTeam = nextBattle.combatants.filter((c) => c.team === 'red');
      const blueTeam = nextBattle.combatants.filter((c) => c.team === 'blue');
      const redPct =
        redTeam.reduce((s, c) => s + c.hp, 0) / Math.max(1, redTeam.reduce((s, c) => s + c.maxHp, 0));
      const bluePct =
        blueTeam.reduce((s, c) => s + c.hp, 0) / Math.max(1, blueTeam.reduce((s, c) => s + c.maxHp, 0));
      const winnerTeam: TeamSide = redPct >= bluePct ? 'red' : 'blue';
      return {
        ...nextBattle,
        status: 'victory',
        endReason: 'pvp_time_decision',
        winnerTeam,
        logs: appendLog(
          nextBattle.logs,
          180,
          `3 分鐘時間到！依剩餘血量比例判定，${winnerTeam === 'red' ? '紅隊' : '藍隊'}獲勝！`,
          'gold',
        ),
      };
    }

    return {
      ...nextBattle,
      status: 'defeat',
      endReason: 'time_up',
      winnerTeam: 'enemy',
      logs: appendLog(
        nextBattle.logs,
        Math.round(nextBattle.durationMs / 1000),
        `${Math.round(nextBattle.durationMs / 60_000)} 分鐘限時已到，未能擊倒首領，討伐失敗！`,
        'crimson',
      ),
    };
  }

  return nextBattle;
}

/**
 * Advances stage-specific Boss signature mechanics on every real-time tick.
 */
function advanceBossMechanicsTick(battle: BattleState, deltaMs: number, now: number): BattleState {
  if (battle.mode === 'pvp' || battle.status !== 'ongoing') return battle;
  const bossIdx = battle.combatants.findIndex((c) => c.isMonster && c.alive);
  if (bossIdx < 0) return battle;
  const boss = battle.combatants[bossIdx];
  const elapsedSec = getElapsedSec(battle);

  const prevMech: BossMechanicState = battle.bossMechanic
    ? { ...battle.bossMechanic }
    : createInitialBossMechanic(battle.mode, battle.stageId) ?? {};

  let mech: BossMechanicState = { ...prevMech };
  let combatants = battle.combatants;
  let poolsByCombatantId = battle.poolsByCombatantId;
  let hintWordByCombatantId = battle.hintWordByCombatantId;
  let logs = battle.logs;
  let lastAnimation = battle.lastAnimation;
  const floatingAdds: Omit<FloatingEvent, 'id' | 'timestamp'>[] = [];
  let hpChanged = false;

  // ==================== STAGE 1: 苔蘚古樹王 — Phase 2 古木再生 ====================
  if (battle.stageId === 'ancient_forest' && battle.bossPhase === 2) {
    if (!boss.isBroken) {
      if ((mech.regenChannelMs ?? 0) > 0) {
        const nextChannel = Math.max(0, (mech.regenChannelMs ?? 0) - deltaMs);
        let nextAccum = (mech.regenTickAccumMs ?? 0) + deltaMs;
        let healedTotal = 0;

        while (nextAccum >= STAGE1_REGEN_TICK_MS) {
          nextAccum -= STAGE1_REGEN_TICK_MS;
          const healStep = Math.max(12, Math.round(boss.maxHp * 0.011));
          healedTotal += healStep;
        }

        if (healedTotal > 0 && boss.hp < boss.maxHp) {
          const nextHp = Math.min(boss.maxHp, boss.hp + healedTotal);
          const actualHeal = nextHp - boss.hp;
          if (actualHeal > 0) {
            combatants = combatants.map((c, idx) => (idx === bossIdx ? { ...c, hp: nextHp } : c));
            floatingAdds.push({ targetId: boss.id, value: `古木再生 +${actualHeal}`, tone: 'heal' });
          }
        }

        mech.regenChannelMs = nextChannel;
        mech.regenTickAccumMs = nextChannel > 0 ? nextAccum : 0;
        if (nextChannel === 0) {
          mech.regenCooldownMs = STAGE1_REGEN_COOLDOWN_MS;
          logs = appendLog(logs, elapsedSec, `${boss.name} 完成了【古木再生】詠唱。`, 'emerald');
        }
      } else {
        const nextCd = Math.max(0, (mech.regenCooldownMs ?? STAGE1_REGEN_COOLDOWN_MS) - deltaMs);
        if (nextCd === 0) {
          mech.regenChannelMs = STAGE1_REGEN_CHANNEL_MS;
          mech.regenChannelMaxMs = STAGE1_REGEN_CHANNEL_MS;
          mech.regenTickAccumMs = 0;
          mech.regenCooldownMs = 0;
          floatingAdds.push({ targetId: boss.id, value: '古木再生詠唱!', tone: 'heal' });
          logs = appendLog(
            logs,
            elapsedSec,
            `${boss.name} 開始詠唱【古木再生】持續回血！擊破護盾（BREAK）即可立刻中斷！`,
            'emerald',
          );
        } else {
          mech.regenCooldownMs = nextCd;
        }
      }
    }
  }

  // ==================== STAGE 2: 熾焰石像龍 — 焚城龍息蓄力 + 過熱熔岩注音 ====================
  if (battle.stageId === 'ember_ruins') {
    const livingHeroes = combatants.filter((c) => c.alive && c.team === 'party');

    // A. Dragon Breath Charge & Unleash
    if (!boss.isBroken) {
      if ((mech.breathChargeMs ?? 0) > 0) {
        const nextCharge = Math.max(0, (mech.breathChargeMs ?? 0) - deltaMs);
        if (nextCharge === 0) {
          // Unleash 焚城龍息・極!
          const powerMult = battle.bossPhase === 2 ? 1.2 : 1.02;
          const atkDebuff = boss.buffs.atkDownMs > 0 ? 0.72 : 1.0;
          let totalBreathDmg = 0;

          combatants = combatants.map((c) => {
            if (c.id === boss.id) {
              return { ...c, atb: 0 };
            }
            if (!c.alive || c.team !== 'party') return c;
            const rawDmg = boss.atk * powerMult * atkDebuff * (0.94 + Math.random() * 0.12);
            const res = applyDamageWithShield(c, rawDmg);
            totalBreathDmg += res.hpDamage;
            hpChanged = true;
            floatingAdds.push({
              targetId: c.id,
              value: res.blockedByInvincible
                ? '聖城免疫!'
                : res.hpDamage > 0
                  ? `龍息 -${res.hpDamage}`
                  : '格擋!',
              tone: res.hpDamage > 0 ? 'burn' : 'buff',
            });
            const nextBurnMs =
              !res.blockedByInvincible && res.nextAlive
                ? Math.max(c.buffs.burnMs ?? 0, 7_500)
                : c.buffs.burnMs ?? 0;
            const nextBurnDmg =
              !res.blockedByInvincible && res.nextAlive
                ? Math.max(c.buffs.burnDmgPerTick ?? 0, Math.max(10, Math.round(boss.atk * 0.26)))
                : c.buffs.burnDmgPerTick ?? 0;
            const prevStats = c.stats ?? createEmptyBattleStats();
            return {
              ...c,
              hp: res.nextHp,
              alive: res.nextAlive,
              stats: { ...prevStats, damageTaken: (prevStats.damageTaken ?? 0) + res.hpDamage },
              buffs: {
                ...c.buffs,
                shieldHp: res.nextShieldHp,
                burnMs: nextBurnMs,
                burnDmgPerTick: nextBurnDmg,
              },
            };
          });

          lastAnimation = {
            id: nextId('anim'),
            actorId: boss.id,
            actorName: boss.name,
            targetIds: livingHeroes.map((h) => h.id),
            skillId: 'boss_ember_drake_all',
            skillName: '焚城龍息・極（全體）',
            isAoe: true,
            isUltimate: true,
            triggeredBreak: false,
            hitWeakness: false,
            timestamp: now,
          };

          mech.breathChargeMs = 0;
          mech.breathCooldownMs =
            battle.bossPhase === 2 ? STAGE2_BREATH_COOLDOWN_P2_MS : STAGE2_BREATH_COOLDOWN_P1_MS;
          logs = appendLog(
            logs,
            elapsedSec,
            `${boss.name} 蓄力完成，噴吐【焚城龍息・極】對全隊造成共 ${totalBreathDmg} 點烈焰傷害與灼燒！`,
            'crimson',
          );
        } else {
          mech.breathChargeMs = nextCharge;
        }
      } else {
        const nextCd = Math.max(0, (mech.breathCooldownMs ?? 18_000) - deltaMs);
        if (nextCd === 0) {
          const chargeDur =
            battle.bossPhase === 2 ? STAGE2_BREATH_CHARGE_P2_MS : STAGE2_BREATH_CHARGE_P1_MS;
          mech.breathChargeMs = chargeDur;
          mech.breathChargeMaxMs = chargeDur;
          mech.breathCooldownMs = 0;
          floatingAdds.push({ targetId: boss.id, value: '焚城龍息蓄力!', tone: 'burn' });
          logs = appendLog(
            logs,
            elapsedSec,
            `${boss.name} 開始【焚城龍息蓄力】（${Math.round(chargeDur / 1000)} 秒）！在倒數結束前擊破護盾可斷招並觸發反噬！`,
            'crimson',
          );
        } else {
          mech.breathCooldownMs = nextCd;
        }
      }
    }

    // B. Overheated Lava Zhuyin Tiles (tick countdowns + explode expired + ignite new tiles)
    const prevHeatedMap = mech.heatedTilesByCombatantId ?? {};
    const nextHeatedMap: Record<string, HeatedTileEntry[]> = {};
    const explodeDmgByHeroId: Record<string, number> = {};
    const explodedSymbolsByHeroId: Record<string, string[]> = {};

    if (mech.lastLavaExplodedEvent && now - mech.lastLavaExplodedEvent.timestamp > 3_500) {
      mech.lastLavaExplodedEvent = null;
    }

    for (const hero of livingHeroes) {
      const heroPoolSet = new Set(
        (poolsByCombatantId[hero.id] ?? [])
          .filter((t) => t.kind !== 'wildcard')
          .map((t) => t.symbol),
      );
      const list = prevHeatedMap[hero.id] ?? [];
      const kept: HeatedTileEntry[] = [];
      for (const entry of list) {
        if (!heroPoolSet.has(entry.symbol)) continue;
        const rem = entry.remainingMs - deltaMs;
        if (rem <= 0) {
          explodeDmgByHeroId[hero.id] =
            (explodeDmgByHeroId[hero.id] ?? 0) + Math.max(8, Math.round(hero.maxHp * 0.038));
          explodedSymbolsByHeroId[hero.id] = [
            ...(explodedSymbolsByHeroId[hero.id] ?? []),
            entry.symbol,
          ];
        } else {
          kept.push({ ...entry, remainingMs: rem });
        }
      }
      nextHeatedMap[hero.id] = kept;
    }

    if (Object.keys(explodeDmgByHeroId).length > 0) {
      mech.lastLavaExplodedEvent = {
        symbolsByCombatantId: explodedSymbolsByHeroId,
        timestamp: now,
      };
      combatants = combatants.map((c) => {
        const popDmg = explodeDmgByHeroId[c.id];
        if (!popDmg || !c.alive) return c;
        const res = applyDamageWithShield(c, popDmg);
        hpChanged = true;
        floatingAdds.push({
          targetId: c.id,
          value: res.blockedByInvincible ? '聖城免疫' : `熔岩爆裂 -${res.hpDamage}`,
          tone: res.blockedByInvincible ? 'buff' : 'burn',
        });
        const prevStats = c.stats ?? createEmptyBattleStats();
        return {
          ...c,
          hp: res.nextHp,
          alive: res.nextAlive,
          stats: { ...prevStats, damageTaken: (prevStats.damageTaken ?? 0) + res.hpDamage },
          buffs: { ...c.buffs, shieldHp: res.nextShieldHp },
        };
      });
      logs = appendLog(
        logs,
        elapsedSec,
        '未及時消化的【過熱熔岩注音】爆裂了，對旅人造成微量灼傷！',
        'crimson',
      );
    }

    // Ignite new lava tile periodically while Boss is active
    if (!boss.isBroken) {
      const nextLavaCd = Math.max(0, (mech.lavaCooldownMs ?? STAGE2_LAVA_COOLDOWN_P1_MS) - deltaMs);
      if (nextLavaCd === 0) {
        const maxActive = battle.bossPhase === 2 ? 2 : 1;
        let ignitedAny = false;
        for (const hero of livingHeroes) {
          const curList = nextHeatedMap[hero.id] ?? [];
          if (curList.length >= maxActive) continue;
          const alreadySet = new Set(curList.map((e) => e.symbol));
          const candidates = (poolsByCombatantId[hero.id] ?? []).filter(
            (t) => t.kind !== 'wildcard' && !alreadySet.has(t.symbol),
          );
          if (candidates.length === 0) continue;
          const picked = candidates[Math.floor(Math.random() * candidates.length)];
          nextHeatedMap[hero.id] = [
            ...curList,
            {
              symbol: picked.symbol,
              remainingMs: STAGE2_LAVA_TILE_DURATION_MS,
              maxMs: STAGE2_LAVA_TILE_DURATION_MS,
            },
          ];
          ignitedAny = true;
        }
        mech.lavaCooldownMs =
          battle.bossPhase === 2 ? STAGE2_LAVA_COOLDOWN_P2_MS : STAGE2_LAVA_COOLDOWN_P1_MS;
        if (ignitedAny) {
          floatingAdds.push({ targetId: boss.id, value: '點燃熔岩注音!', tone: 'burn' });
        }
      } else {
        mech.lavaCooldownMs = nextLavaCd;
      }
    }

    mech.heatedTilesByCombatantId = nextHeatedMap;
  }

  // ==================== STAGE 3: 星界律法巨像 — P1 星界律法 / P2 每 20 秒吸收注音 ====================
  if (battle.stageId === 'astral_sanctum') {
    if (battle.bossPhase === 1) {
      const nextDecreeMs = Math.max(0, (mech.decreeRemainingMs ?? STAGE3_DECREE_DURATION_MS) - deltaMs);
      if (nextDecreeMs === 0 || !mech.activeDecree) {
        const { decree, silencedSymbol } = pickNextAstralDecree(
          mech.activeDecree,
          mech.silencedSymbol,
          battle.dictSettings,
          poolsByCombatantId,
          combatants,
        );
        mech.activeDecree = decree;
        mech.silencedSymbol = silencedSymbol;
        mech.decreeRemainingMs = STAGE3_DECREE_DURATION_MS;
        mech.decreeMaxMs = STAGE3_DECREE_DURATION_MS;
        const label = getAstralDecreeLabel(decree, silencedSymbol);
        floatingAdds.push({ targetId: boss.id, value: `律法：${label.split('（')[0]}`, tone: 'buff' });
        logs = appendLog(logs, elapsedSec, `${boss.name} 頒布星界律法【${label}】！`, 'sky');
      } else {
        mech.decreeRemainingMs = nextDecreeMs;
      }
    } else {
      // Phase 2: Every 20s (paused while Boss is BROKEN), absorb 1 Zhuyin symbol from each living hero!
      if (mech.lastAbsorbedEvent && now - mech.lastAbsorbedEvent.timestamp > 5_000) {
        mech.lastAbsorbedEvent = null;
      }
      if (!boss.isBroken) {
        const nextAbsorbCd = Math.max(
          0,
          (mech.absorbCooldownMs ?? STAGE3_ABSORB_INTERVAL_MS) - deltaMs,
        );
        if (nextAbsorbCd === 0) {
          mech.absorbCooldownMs = STAGE3_ABSORB_INTERVAL_MS;
          mech.absorbIntervalMs = STAGE3_ABSORB_INTERVAL_MS;

          const livingHeroes = combatants.filter((c) => c.alive && c.team === 'party');
          const absorbedMap: Record<string, string> = {};
          const nextPools = { ...poolsByCombatantId };
          const nextHints = { ...hintWordByCombatantId };
          const nextCounts = { ...(mech.absorbedCountByCombatantId ?? {}) };
          const summaries: string[] = [];

          for (const hero of livingHeroes) {
            const heroPool = nextPools[hero.id] ?? [];
            const victimTile = pickAbsorbableTileFromPool(heroPool);
            if (!victimTile) continue;

            const updatedPool = heroPool.filter((t) => t.id !== victimTile.id);
            nextPools[hero.id] = updatedPool;
            absorbedMap[hero.id] = victimTile.symbol;
            nextCounts[hero.id] = (nextCounts[hero.id] ?? 0) + 1;
            summaries.push(`${hero.name}「${victimTile.symbol}」`);

            const refreshedHints = findCuratedFormableWords(
              updatedPool,
              battle.dictSettings,
              battle.usedWords,
              0,
            );
            nextHints[hero.id] = refreshedHints[0]?.word ?? '';

            floatingAdds.push({
              targetId: hero.id,
              value: `注音「${victimTile.symbol}」被吸收!`,
              tone: 'debuff',
            });
          }

          if (Object.keys(absorbedMap).length > 0) {
            poolsByCombatantId = nextPools;
            hintWordByCombatantId = nextHints;
            mech.absorbedCountByCombatantId = nextCounts;
            const summaryText = `${boss.name} 發動【星界吞噬】，吸收了 ${summaries.join('、')} 的注音！`;
            mech.lastAbsorbedEvent = {
              symbolsByCombatantId: absorbedMap,
              summaryText,
              timestamp: now,
            };
            floatingAdds.push({ targetId: boss.id, value: '星界吞噬!', tone: 'debuff' });
            logs = appendLog(logs, elapsedSec, summaryText, 'crimson');
          }
        } else {
          mech.absorbCooldownMs = nextAbsorbCd;
        }
      }
    }
  }

  // ==================== STAGE 4 (深淵終章): 沉默巴別・吞言巨獸 (3 Phases) ====================
  if (battle.stageId === 'babel_abyss') {
    const livingHeroes = combatants.filter((c) => c.alive && c.team === 'party');

    if (battle.bossPhase === 1) {
      // Phase 1A: Rotating Astral Decrees
      const nextDecreeMs = Math.max(0, (mech.decreeRemainingMs ?? STAGE3_DECREE_DURATION_MS) - deltaMs);
      if (nextDecreeMs === 0 || !mech.activeDecree) {
        const { decree, silencedSymbol } = pickNextAstralDecree(
          mech.activeDecree,
          mech.silencedSymbol,
          battle.dictSettings,
          poolsByCombatantId,
          combatants,
        );
        mech.activeDecree = decree;
        mech.silencedSymbol = silencedSymbol;
        mech.decreeRemainingMs = STAGE3_DECREE_DURATION_MS;
        mech.decreeMaxMs = STAGE3_DECREE_DURATION_MS;
        const label = getAstralDecreeLabel(decree, silencedSymbol);
        floatingAdds.push({ targetId: boss.id, value: `深淵律法：${label.split('（')[0]}`, tone: 'buff' });
        logs = appendLog(logs, elapsedSec, `${boss.name} 頒布深淵律法【${label}】！`, 'sky');
      } else {
        mech.decreeRemainingMs = nextDecreeMs;
      }

      // Phase 1B: Overheated Lava Zhuyin Tiles (max 1 active per hero in Phase 1)
      const prevHeatedMap = mech.heatedTilesByCombatantId ?? {};
      const nextHeatedMap: Record<string, HeatedTileEntry[]> = {};
      const explodeDmgByHeroId: Record<string, number> = {};
      const explodedSymbolsByHeroId: Record<string, string[]> = {};

      if (mech.lastLavaExplodedEvent && now - mech.lastLavaExplodedEvent.timestamp > 3_500) {
        mech.lastLavaExplodedEvent = null;
      }

      for (const hero of livingHeroes) {
        const heroPoolSet = new Set(
          (poolsByCombatantId[hero.id] ?? [])
            .filter((t) => t.kind !== 'wildcard')
            .map((t) => t.symbol),
        );
        const list = prevHeatedMap[hero.id] ?? [];
        const kept: HeatedTileEntry[] = [];
        for (const entry of list) {
          if (!heroPoolSet.has(entry.symbol)) continue;
          const rem = entry.remainingMs - deltaMs;
          if (rem <= 0) {
            explodeDmgByHeroId[hero.id] =
              (explodeDmgByHeroId[hero.id] ?? 0) + Math.max(8, Math.round(hero.maxHp * 0.04));
            explodedSymbolsByHeroId[hero.id] = [
              ...(explodedSymbolsByHeroId[hero.id] ?? []),
              entry.symbol,
            ];
          } else {
            kept.push({ ...entry, remainingMs: rem });
          }
        }
        nextHeatedMap[hero.id] = kept;
      }

      if (Object.keys(explodeDmgByHeroId).length > 0) {
        mech.lastLavaExplodedEvent = {
          symbolsByCombatantId: explodedSymbolsByHeroId,
          timestamp: now,
        };
        combatants = combatants.map((c) => {
          const popDmg = explodeDmgByHeroId[c.id];
          if (!popDmg || !c.alive) return c;
          const res = applyDamageWithShield(c, popDmg);
          hpChanged = true;
          floatingAdds.push({
            targetId: c.id,
            value: res.blockedByInvincible ? '聖城免疫' : `餘燼爆裂 -${res.hpDamage}`,
            tone: res.blockedByInvincible ? 'buff' : 'burn',
          });
          const prevStats = c.stats ?? createEmptyBattleStats();
          return {
            ...c,
            hp: res.nextHp,
            alive: res.nextAlive,
            stats: { ...prevStats, damageTaken: (prevStats.damageTaken ?? 0) + res.hpDamage },
            buffs: { ...c.buffs, shieldHp: res.nextShieldHp },
          };
        });
      }

      if (!boss.isBroken) {
        const nextLavaCd = Math.max(0, (mech.lavaCooldownMs ?? STAGE2_LAVA_COOLDOWN_P1_MS) - deltaMs);
        if (nextLavaCd === 0) {
          let ignitedAny = false;
          for (const hero of livingHeroes) {
            const curList = nextHeatedMap[hero.id] ?? [];
            if (curList.length >= 1) continue;
            const alreadySet = new Set(curList.map((e) => e.symbol));
            const candidates = (poolsByCombatantId[hero.id] ?? []).filter(
              (t) =>
                t.kind !== 'wildcard' &&
                !alreadySet.has(t.symbol) &&
                t.symbol !== mech.silencedSymbol,
            );
            if (candidates.length === 0) continue;
            const picked = candidates[Math.floor(Math.random() * candidates.length)];
            nextHeatedMap[hero.id] = [
              ...curList,
              {
                symbol: picked.symbol,
                remainingMs: STAGE2_LAVA_TILE_DURATION_MS,
                maxMs: STAGE2_LAVA_TILE_DURATION_MS,
              },
            ];
            ignitedAny = true;
          }
          mech.lavaCooldownMs = STAGE2_LAVA_COOLDOWN_P1_MS;
          if (ignitedAny) {
            floatingAdds.push({ targetId: boss.id, value: '點燃深淵餘燼!', tone: 'burn' });
          }
        } else {
          mech.lavaCooldownMs = nextLavaCd;
        }
      }
      mech.heatedTilesByCombatantId = nextHeatedMap;
    } else {
      // Phase 2 & Phase 3: Tick any active Blackflame heated tiles + Void Devour + Babel Cataclysm Breath Charge
      if (mech.lastLavaExplodedEvent && now - mech.lastLavaExplodedEvent.timestamp > 3_500) {
        mech.lastLavaExplodedEvent = null;
      }
      if (mech.heatedTilesByCombatantId && Object.keys(mech.heatedTilesByCombatantId).length > 0) {
        const nextHeatedMap: Record<string, HeatedTileEntry[]> = {};
        const explodeDmgByHeroId: Record<string, number> = {};
        const explodedSymbolsByHeroId: Record<string, string[]> = {};
        for (const hero of livingHeroes) {
          const heroPoolSet = new Set(
            (poolsByCombatantId[hero.id] ?? [])
              .filter((t) => t.kind !== 'wildcard')
              .map((t) => t.symbol),
          );
          const list = mech.heatedTilesByCombatantId[hero.id] ?? [];
          const kept: HeatedTileEntry[] = [];
          for (const entry of list) {
            if (!heroPoolSet.has(entry.symbol)) continue;
            const rem = entry.remainingMs - deltaMs;
            if (rem <= 0) {
              explodeDmgByHeroId[hero.id] =
                (explodeDmgByHeroId[hero.id] ?? 0) + Math.max(8, Math.round(hero.maxHp * 0.04));
              explodedSymbolsByHeroId[hero.id] = [
                ...(explodedSymbolsByHeroId[hero.id] ?? []),
                entry.symbol,
              ];
            } else {
              kept.push({ ...entry, remainingMs: rem });
            }
          }
          if (kept.length > 0) nextHeatedMap[hero.id] = kept;
        }
        mech.heatedTilesByCombatantId = nextHeatedMap;

        if (Object.keys(explodeDmgByHeroId).length > 0) {
          mech.lastLavaExplodedEvent = {
            symbolsByCombatantId: explodedSymbolsByHeroId,
            timestamp: now,
          };
          combatants = combatants.map((c) => {
            const popDmg = explodeDmgByHeroId[c.id];
            if (!popDmg || !c.alive) return c;
            const res = applyDamageWithShield(c, popDmg);
            hpChanged = true;
            floatingAdds.push({
              targetId: c.id,
              value: res.blockedByInvincible ? '聖城免疫' : `黑炎爆裂 -${res.hpDamage}`,
              tone: res.blockedByInvincible ? 'buff' : 'burn',
            });
            const prevStats = c.stats ?? createEmptyBattleStats();
            return {
              ...c,
              hp: res.nextHp,
              alive: res.nextAlive,
              stats: { ...prevStats, damageTaken: (prevStats.damageTaken ?? 0) + res.hpDamage },
              buffs: { ...c.buffs, shieldHp: res.nextShieldHp },
            };
          });
        }
      }

      if (mech.lastAbsorbedEvent && now - mech.lastAbsorbedEvent.timestamp > 5_000) {
        mech.lastAbsorbedEvent = null;
      }

      if (!boss.isBroken) {
        // A. Babel Cataclysm Breath Charge
        if ((mech.breathChargeMs ?? 0) > 0) {
          const nextCharge = Math.max(0, (mech.breathChargeMs ?? 0) - deltaMs);
          if (nextCharge === 0) {
            const powerMult = battle.bossPhase === 3 ? 1.24 : 1.12;
            const atkDebuff = boss.buffs.atkDownMs > 0 ? 0.72 : 1.0;
            const atkBoost = boss.buffs.atkUpMs > 0 ? 1.25 : 1.0;
            let totalCataclysmDmg = 0;

            combatants = combatants.map((c) => {
              if (c.id === boss.id) return { ...c, atb: 0 };
              if (!c.alive || c.team !== 'party') return c;
              const rawDmg =
                boss.atk * powerMult * atkDebuff * atkBoost * (0.94 + Math.random() * 0.12);
              const res = applyDamageWithShield(c, rawDmg);
              totalCataclysmDmg += res.hpDamage;
              hpChanged = true;
              floatingAdds.push({
                targetId: c.id,
                value: res.blockedByInvincible
                  ? '聖城免疫!'
                  : res.hpDamage > 0
                    ? `寂滅吐息 -${res.hpDamage}`
                    : '格擋!',
                tone: res.hpDamage > 0 ? 'burn' : 'buff',
              });
              const prevStats = c.stats ?? createEmptyBattleStats();
              return {
                ...c,
                hp: res.nextHp,
                alive: res.nextAlive,
                stats: { ...prevStats, damageTaken: (prevStats.damageTaken ?? 0) + res.hpDamage },
                buffs: { ...c.buffs, shieldHp: res.nextShieldHp },
              };
            });

            lastAnimation = {
              id: nextId('anim'),
              actorId: boss.id,
              actorName: boss.name,
              targetIds: livingHeroes.map((h) => h.id),
              skillId: 'boss_babel_breath',
              skillName: '巴別寂滅吐息（全體）',
              isAoe: true,
              isUltimate: true,
              triggeredBreak: false,
              hitWeakness: false,
              timestamp: now,
            };

            mech.breathChargeMs = 0;
            mech.breathCooldownMs = ABYSS_BREATH_COOLDOWN_MS;
            logs = appendLog(
              logs,
              elapsedSec,
              `${boss.name} 蓄力完成，釋放【巴別寂滅吐息】對全隊造成共 ${totalCataclysmDmg} 點深淵傷害！`,
              'crimson',
            );
          } else {
            mech.breathChargeMs = nextCharge;
          }
        } else {
          const nextCd = Math.max(0, (mech.breathCooldownMs ?? ABYSS_BREATH_COOLDOWN_MS) - deltaMs);
          if (nextCd === 0) {
            mech.breathChargeMs = ABYSS_BREATH_CHARGE_MS;
            mech.breathChargeMaxMs = ABYSS_BREATH_CHARGE_MS;
            mech.breathCooldownMs = 0;
            floatingAdds.push({ targetId: boss.id, value: '寂滅吐息蓄力!', tone: 'burn' });
            logs = appendLog(
              logs,
              elapsedSec,
              `${boss.name} 開始【巴別寂滅吐息蓄力】（${(ABYSS_BREATH_CHARGE_MS / 1000).toFixed(1)} 秒）！倒數前破防即可觸發深淵反噬！`,
              'crimson',
            );
          } else {
            mech.breathCooldownMs = nextCd;
          }
        }

        // B. Void Devour (every 20s, paused while BROKEN)
        const nextAbsorbCd = Math.max(
          0,
          (mech.absorbCooldownMs ?? STAGE3_ABSORB_INTERVAL_MS) - deltaMs,
        );
        if (nextAbsorbCd === 0) {
          mech.absorbCooldownMs = STAGE3_ABSORB_INTERVAL_MS;
          mech.absorbIntervalMs = STAGE3_ABSORB_INTERVAL_MS;

          const absorbedMap: Record<string, string> = {};
          const nextPools = { ...poolsByCombatantId };
          const nextHints = { ...hintWordByCombatantId };
          const nextCounts = { ...(mech.absorbedCountByCombatantId ?? {}) };
          const summaries: string[] = [];

          for (const hero of livingHeroes) {
            const heroPool = nextPools[hero.id] ?? [];
            const victimTile = pickAbsorbableTileFromPool(heroPool);
            if (!victimTile) continue;

            const updatedPool = heroPool.filter((t) => t.id !== victimTile.id);
            nextPools[hero.id] = updatedPool;
            absorbedMap[hero.id] = victimTile.symbol;
            nextCounts[hero.id] = (nextCounts[hero.id] ?? 0) + 1;
            summaries.push(`${hero.name}「${victimTile.symbol}」`);

            const refreshedHints = findCuratedFormableWords(
              updatedPool,
              battle.dictSettings,
              battle.usedWords,
              0,
            );
            nextHints[hero.id] = refreshedHints[0]?.word ?? '';

            floatingAdds.push({
              targetId: hero.id,
              value: `虛空吞噬「${victimTile.symbol}」!`,
              tone: 'debuff',
            });
          }

          if (Object.keys(absorbedMap).length > 0) {
            poolsByCombatantId = nextPools;
            hintWordByCombatantId = nextHints;
            mech.absorbedCountByCombatantId = nextCounts;
            const summaryText = `${boss.name} 發動【虛空吞噬】，吞沒了 ${summaries.join('、')} 的注音！`;
            mech.lastAbsorbedEvent = {
              symbolsByCombatantId: absorbedMap,
              summaryText,
              timestamp: now,
            };
            floatingAdds.push({ targetId: boss.id, value: '虛空吞噬!', tone: 'debuff' });
            logs = appendLog(logs, elapsedSec, summaryText, 'crimson');
          }
        } else {
          mech.absorbCooldownMs = nextAbsorbCd;
        }

        // C. Phase 3 Exclusive: Periodic Abyssal Void Pulse (every 10s, paused while BROKEN)
        if (battle.bossPhase === 3) {
          const nextPulseMs = Math.max(
            0,
            (mech.abyssVoidPulseMs ?? ABYSS_VOID_PULSE_INTERVAL_MS) - deltaMs,
          );
          if (nextPulseMs === 0) {
            mech.abyssVoidPulseMs = ABYSS_VOID_PULSE_INTERVAL_MS;
            mech.abyssVoidPulseIntervalMs = ABYSS_VOID_PULSE_INTERVAL_MS;
            let pulseTotal = 0;

            combatants = combatants.map((c) => {
              if (!c.alive || c.team !== 'party') return c;
              const rawPulse = Math.max(12, Math.round(c.maxHp * 0.065));
              const res = applyDamageWithShield(c, rawPulse);
              pulseTotal += res.hpDamage;
              hpChanged = true;
              floatingAdds.push({
                targetId: c.id,
                value: res.blockedByInvincible
                  ? '聖城免疫'
                  : res.hpDamage > 0
                    ? `深淵脈衝 -${res.hpDamage}`
                    : '脈衝格擋',
                tone: res.hpDamage > 0 ? 'debuff' : 'buff',
              });
              const prevStats = c.stats ?? createEmptyBattleStats();
              return {
                ...c,
                hp: res.nextHp,
                alive: res.nextAlive,
                stats: { ...prevStats, damageTaken: (prevStats.damageTaken ?? 0) + res.hpDamage },
                buffs: { ...c.buffs, shieldHp: res.nextShieldHp },
              };
            });

            if (pulseTotal > 0) {
              logs = appendLog(
                logs,
                elapsedSec,
                `${boss.name} 震盪【深淵終末脈衝】，侵蝕全隊共 ${pulseTotal} HP！`,
                'crimson',
              );
            } else if (livingHeroes.length > 0) {
              logs = appendLog(
                logs,
                elapsedSec,
                `${boss.name} 震盪【深淵終末脈衝】，被全隊護盾與聖城完美擋下！`,
                'gold',
              );
            }
          } else {
            mech.abyssVoidPulseMs = nextPulseMs;
          }
        }
      }
    }
  }

  let updated: BattleState = {
    ...battle,
    bossMechanic: mech,
    combatants,
    poolsByCombatantId,
    hintWordByCombatantId,
    logs,
    lastAnimation,
    recentFloatingEvents:
      floatingAdds.length > 0
        ? pushFloatingEvents(battle.recentFloatingEvents, floatingAdds, now)
        : battle.recentFloatingEvents,
  };

  if (hpChanged) {
    updated = evaluateBattleEnd(updated);
  }
  return updated;
}

/**
 * Returns true if the given combatant is currently channeling a hold-to-revive on a fallen teammate.
 */
export function isRevivingTeammate(battle: BattleState, combatantId: string): boolean {
  return Boolean(battle.reviveState?.activeRescuerToTarget?.[combatantId]);
}

/**
 * Starts or stops holding a fallen teammate to revive them.
 * Idempotent: returns the exact same battle reference if state does not change.
 */
export function setReviveTarget(
  battle: BattleState,
  actorId: string,
  targetId: string | null,
): BattleState {
  if (battle.status !== 'ongoing' || battle.paused) return battle;
  const actor = battle.combatants.find((c) => c.id === actorId);
  if (!actor) return battle;

  const prevState = battle.reviveState ?? {
    progressMsByTargetId: {},
    activeRescuerToTarget: {},
  };
  const currentTarget = prevState.activeRescuerToTarget[actorId] ?? null;

  if (targetId === null) {
    if (currentTarget === null) return battle;
    const nextRescuers = { ...prevState.activeRescuerToTarget };
    delete nextRescuers[actorId];
    return {
      ...battle,
      reviveState: {
        progressMsByTargetId: prevState.progressMsByTargetId,
        activeRescuerToTarget: nextRescuers,
      },
    };
  }

  const target = battle.combatants.find((c) => c.id === targetId);
  const canRevive =
    actor.alive &&
    !actor.isMonster &&
    Boolean(target) &&
    !target!.alive &&
    !target!.isMonster &&
    target!.team === actor.team &&
    target!.id !== actor.id;

  if (!canRevive) {
    if (currentTarget === null) return battle;
    const nextRescuers = { ...prevState.activeRescuerToTarget };
    delete nextRescuers[actorId];
    return {
      ...battle,
      reviveState: {
        progressMsByTargetId: prevState.progressMsByTargetId,
        activeRescuerToTarget: nextRescuers,
      },
    };
  }

  if (currentTarget === targetId) return battle;

  return {
    ...battle,
    reviveState: {
      progressMsByTargetId: prevState.progressMsByTargetId,
      activeRescuerToTarget: {
        ...prevState.activeRescuerToTarget,
        [actorId]: targetId,
      },
    },
  };
}

export const BATTLE_PING_TTL_MS = 5200;
const BATTLE_PING_COOLDOWN_MS = 1500;
const BATTLE_PRAISE_COOLDOWN_MS = 1100;
export const TEAM_SYNERGY_WINDOW_MS = 7500;
const TEAM_SYNERGY_TRIGGER_KEEP_MS = 4500;

function isPraisePingKind(kind: BattlePingKind): boolean {
  return kind === 'praise_nice' || kind === 'praise_carry' || kind === 'praise_thanks';
}

function pruneExpiredTeamSynergy(
  map: Record<string, TeamSynergyState> | undefined,
  now: number,
): Record<string, TeamSynergyState> | undefined {
  if (!map) return map;
  let changed = false;
  const next: Record<string, TeamSynergyState> = {};
  for (const [teamKey, state] of Object.entries(map)) {
    const windowAlive = state.expiresAt > now;
    const triggerFresh =
      state.lastTrigger !== undefined && now - state.lastTrigger.timestamp < TEAM_SYNERGY_TRIGGER_KEEP_MS;
    if (windowAlive || triggerFresh) {
      next[teamKey] = state;
    } else {
      changed = true;
    }
  }
  if (!changed) return map;
  return Object.keys(next).length > 0 ? next : undefined;
}

function pickSynergyTitle(params: {
  chainCount: number;
  wordCategory: WordEntry['category'];
  prevCategory: WordEntry['category'];
  hitWeakness: boolean;
  triggeredBreak: boolean;
}): string {
  const { chainCount, wordCategory, prevCategory, hitWeakness, triggeredBreak } = params;
  const hasBible = wordCategory === 'bible' || prevCategory === 'bible';
  const hasIdiom = wordCategory === 'idiom' || prevCategory === 'idiom';

  if (chainCount >= 4) {
    return '光旅同心・全員極光連攜！';
  }
  if (chainCount === 3) {
    if (hasBible) return '聖言三疊・天光審判';
    if (hitWeakness || triggeredBreak) return '三魂破陣・碎盾合擊';
    return '三魂共振・破曉連攜';
  }
  if (hitWeakness || triggeredBreak) return '雙星破陣・弱點合鳴';
  if (hasBible) return '聖言合奏・恩典連攜';
  if (hasIdiom) return '文華雙璧・成語連擊';
  return '同心雙連・光輝追擊';
}

/**
 * Zero-friction multiplayer Team Synergy Chain!
 * Whenever a different teammate lands a valid word within 7.5s of an ally's word,
 * automatically triggers a cooperative synergy burst (bonus damage, shield shave, energy & heal).
 */
function applyTeamSynergyOnWord(
  battle: BattleState,
  params: {
    actorId: string;
    word: WordEntry;
    targetId?: string;
    wordDamageDealt: number;
    hitWeakness: boolean;
    triggeredBreak: boolean;
    blockedByInvincible: boolean;
    blockedByBibleTrial: boolean;
    now: number;
  },
): BattleState {
  if (battle.mode === 'solo' || battle.status !== 'ongoing') return battle;
  const actor = battle.combatants.find((c) => c.id === params.actorId && !c.isMonster);
  if (!actor) return battle;

  // Need at least 2 heroes on the team for cooperative synergy
  const teamHeroes = battle.combatants.filter((c) => !c.isMonster && c.team === actor.team);
  if (teamHeroes.length < 2) return battle;

  const teamKey = actor.team;
  const prev = battle.teamSynergyByTeam?.[teamKey];
  const prevActive = Boolean(prev && prev.expiresAt > params.now);

  // Case 1: Fresh chain start, or same player extending the active window for teammates
  if (!prevActive || !prev || prev.lastActorId === actor.id) {
    const nextState: TeamSynergyState = {
      team: actor.team,
      chainCount: prevActive && prev ? prev.chainCount : 1,
      lastActorId: actor.id,
      lastActorName: actor.name,
      lastWord: params.word.word,
      lastCategory: params.word.category,
      partnerNames:
        prevActive && prev
          ? prev.partnerNames.includes(actor.name)
            ? prev.partnerNames
            : [...prev.partnerNames, actor.name].slice(-4)
          : [actor.name],
      expiresAt: params.now + TEAM_SYNERGY_WINDOW_MS,
      windowMs: TEAM_SYNERGY_WINDOW_MS,
      lastTrigger: prevActive && prev ? prev.lastTrigger : undefined,
    };
    return {
      ...battle,
      teamSynergyByTeam: {
        ...(battle.teamSynergyByTeam ?? {}),
        [teamKey]: nextState,
      },
    };
  }

  // Case 2: A DIFFERENT teammate followed up within the 7.5s window -> TRIGGER TEAM SYNERGY!
  const chainCount = Math.min(9, prev.chainCount + 1);
  const title = pickSynergyTitle({
    chainCount,
    wordCategory: params.word.category,
    prevCategory: prev.lastCategory,
    hitWeakness: params.hitWeakness,
    triggeredBreak: params.triggeredBreak,
  });

  const pvpFactor = battle.mode === 'pvp' ? 0.6 : 1;
  const baseBonusDmg =
    chainCount >= 4
      ? params.wordDamageDealt * 0.6 + 140
      : chainCount === 3
        ? params.wordDamageDealt * 0.42 + 85
        : params.wordDamageDealt * 0.25 + 45;
  const bonusDamage =
    params.blockedByInvincible || params.blockedByBibleTrial
      ? 0
      : Math.max(35, Math.round(baseBonusDmg * pvpFactor));
  const rawBonusShieldBreak =
    chainCount >= 4 ? (battle.mode === 'pvp' ? 1 : 2) : chainCount === 3 ? 1 : 0;
  const partyEnergy = chainCount >= 4 ? 2 : 1;
  const partyHealPct = chainCount >= 4 ? 0.12 : chainCount === 3 ? 0.08 : 0;

  let combatants = battle.combatants;
  const floatingAdds: Omit<FloatingEvent, 'id' | 'timestamp'>[] = [];
  let appliedBonusDamage = 0;
  let actualShieldBreak = 0;
  let synergyTriggeredBreak = false;
  let synergyKilledEnemy = false;
  let totalHealed = 0;

  // Apply bonus damage & shield break to target if still alive
  const liveTarget =
    (params.targetId
      ? combatants.find((c) => c.id === params.targetId && c.alive && c.team !== actor.team)
      : undefined) ??
    combatants.find((c) => c.alive && c.team !== actor.team);

  if (liveTarget && (bonusDamage > 0 || rawBonusShieldBreak > 0)) {
    const breakDuration = battle.breakDurationMs ?? BREAK_DURATION_MS;
    let nextHp = liveTarget.hp;
    let nextShields = liveTarget.shields;
    let nextBroken = liveTarget.isBroken;
    let nextBreakMs = liveTarget.breakRemainingMs;

    if (bonusDamage > 0 && liveTarget.buffs.invincibleMs <= 0) {
      const dmg = Math.min(liveTarget.hp, bonusDamage);
      appliedBonusDamage = dmg;
      nextHp = Math.max(0, liveTarget.hp - dmg);
      if (nextHp === 0) synergyKilledEnemy = true;
    }

    if (nextHp > 0 && rawBonusShieldBreak > 0 && !liveTarget.isBroken && liveTarget.shields > 0) {
      actualShieldBreak = Math.min(liveTarget.shields, rawBonusShieldBreak);
      nextShields = Math.max(0, liveTarget.shields - actualShieldBreak);
      if (nextShields === 0) {
        nextBroken = true;
        nextBreakMs = breakDuration;
        synergyTriggeredBreak = true;
      }
    }

    combatants = combatants.map((c) =>
      c.id === liveTarget.id
        ? {
            ...c,
            hp: nextHp,
            alive: nextHp > 0,
            shields: nextShields,
            isBroken: nextBroken,
            breakRemainingMs: nextBreakMs,
            atb: synergyTriggeredBreak ? 0 : c.atb,
          }
        : c,
    );

    if (appliedBonusDamage > 0) {
      floatingAdds.push({
        targetId: liveTarget.id,
        value: `連攜×${chainCount} -${appliedBonusDamage}`,
        tone: 'crit',
      });
    }
    if (synergyTriggeredBreak) {
      floatingAdds.push({
        targetId: liveTarget.id,
        value: `連攜破防!`,
        tone: 'break',
      });
    } else if (actualShieldBreak > 0) {
      floatingAdds.push({
        targetId: liveTarget.id,
        value: `連攜破盾 -${actualShieldBreak}`,
        tone: 'weak',
      });
    }
  }

  // Grant cooperative energy, healing & 4x ATK aura to teammates
  const energyRecipients = new Set<string>(
    chainCount >= 3
      ? combatants
          .filter((c) => !c.isMonster && c.alive && c.team === actor.team)
          .map((c) => c.id)
      : [actor.id, prev.lastActorId],
  );

  combatants = combatants.map((c) => {
    if (c.isMonster || !c.alive || c.team !== actor.team) return c;
    let nextEnergy = c.energy;
    let nextHp = c.hp;
    let nextBuffs = c.buffs;
    let healedHere = 0;

    if (energyRecipients.has(c.id)) {
      const gained = Math.min(c.maxEnergy - c.energy, partyEnergy);
      nextEnergy = c.energy + gained;
      if (gained > 0 && c.id === prev.lastActorId) {
        floatingAdds.push({
          targetId: c.id,
          value: `連攜 +${gained}能`,
          tone: 'energy',
        });
      }
    }

    if (partyHealPct > 0) {
      const healAmt = Math.max(12, Math.round(c.maxHp * partyHealPct));
      healedHere = Math.min(c.maxHp - c.hp, healAmt);
      nextHp = Math.min(c.maxHp, c.hp + healAmt);
      if (healedHere > 0) {
        totalHealed += healedHere;
        floatingAdds.push({
          targetId: c.id,
          value: `+${healedHere}`,
          tone: 'heal',
        });
      }
    }

    if (chainCount >= 4) {
      nextBuffs = {
        ...c.buffs,
        atkUpMs: Math.max(c.buffs.atkUpMs, 5000),
      };
    }

    // Credit synergy metrics to the follow-up actor
    let nextStats = c.stats;
    if (c.id === actor.id && c.stats) {
      nextStats = {
        ...c.stats,
        damageDealt: c.stats.damageDealt + appliedBonusDamage,
        healingDone: c.stats.healingDone + totalHealed,
        shieldsBroken: c.stats.shieldsBroken + actualShieldBreak,
        breaksTriggered: c.stats.breaksTriggered + (synergyTriggeredBreak ? 1 : 0),
        partySupportCount: c.stats.partySupportCount + 1,
        landedKillingBlow: Boolean(c.stats.landedKillingBlow || synergyKilledEnemy),
      };
    } else if (c.id === prev.lastActorId && c.stats) {
      nextStats = {
        ...c.stats,
        partySupportCount: c.stats.partySupportCount + 1,
      };
    }

    return {
      ...c,
      hp: nextHp,
      energy: nextEnergy,
      buffs: nextBuffs,
      stats: nextStats,
    };
  });

  const triggerEvent: TeamSynergyEvent = {
    id: nextId('syn'),
    team: actor.team,
    chainCount,
    actorId: actor.id,
    actorName: actor.name,
    partnerId: prev.lastActorId,
    partnerName: prev.lastActorName,
    prevWord: prev.lastWord,
    word: params.word.word,
    title,
    bonusDamage: appliedBonusDamage,
    bonusShieldBreak: actualShieldBreak,
    partyHeal: totalHealed,
    partyEnergy,
    timestamp: params.now,
  };

  const partnerNames = prev.partnerNames.includes(actor.name)
    ? prev.partnerNames
    : [...prev.partnerNames, actor.name].slice(-4);

  const nextSynergyState: TeamSynergyState = {
    team: actor.team,
    chainCount,
    lastActorId: actor.id,
    lastActorName: actor.name,
    lastWord: params.word.word,
    lastCategory: params.word.category,
    partnerNames,
    expiresAt: params.now + TEAM_SYNERGY_WINDOW_MS,
    windowMs: TEAM_SYNERGY_WINDOW_MS,
    lastTrigger: triggerEvent,
  };

  const bonusParts: string[] = [];
  if (appliedBonusDamage > 0) bonusParts.push(`追擊 ${appliedBonusDamage} 傷害`);
  if (actualShieldBreak > 0) bonusParts.push(`額外破盾 -${actualShieldBreak}`);
  if (partyEnergy > 0) bonusParts.push(`能量 +${partyEnergy}`);
  if (totalHealed > 0) bonusParts.push(`全隊回復 +${totalHealed}`);

  const logs = appendLog(
    battle.logs,
    getElapsedSec(battle),
    `【合體連攜 ×${chainCount}】${prev.lastActorName}「${prev.lastWord}」✕ ${actor.name}「${params.word.word}」發動「${title}」${bonusParts.length > 0 ? `（${bonusParts.join('・')}）` : ''}`,
    'gold',
  );

  let nextBattle: BattleState = {
    ...battle,
    combatants,
    logs,
    recentFloatingEvents:
      floatingAdds.length > 0
        ? pushFloatingEvents(battle.recentFloatingEvents, floatingAdds, params.now)
        : battle.recentFloatingEvents,
    totalBreaks: battle.totalBreaks + (synergyTriggeredBreak ? 1 : 0),
    totalDamageDealt: battle.totalDamageDealt + appliedBonusDamage,
    teamSynergyByTeam: {
      ...(battle.teamSynergyByTeam ?? {}),
      [teamKey]: nextSynergyState,
    },
  };

  if (synergyTriggeredBreak) {
    nextBattle = applyBossBreakMechanicTrigger(nextBattle, actor.id, params.now);
  }

  return nextBattle;
}

/**
 * Emits a multiplayer-only SOS distress signal, tactical callout, or teammate praise ping.
 * Bounded to 4 active entries and rate-limited per actor for crisp party clarity.
 */
export function sendBattlePing(
  battle: BattleState,
  params: {
    actorId: string;
    kind: BattlePingKind;
    targetId?: string;
  },
): BattleState {
  if (battle.mode === 'solo' || battle.status !== 'ongoing' || battle.paused) {
    return battle;
  }
  const actor = battle.combatants.find((c) => c.id === params.actorId && !c.isMonster);
  if (!actor) return battle;

  const now = Date.now();
  const prevPings = (battle.recentPings ?? []).filter((p) => now - p.timestamp < BATTLE_PING_TTL_MS);
  const lastByActor = prevPings.find((p) => p.actorId === actor.id);
  const cooldownMs = isPraisePingKind(params.kind) ? BATTLE_PRAISE_COOLDOWN_MS : BATTLE_PING_COOLDOWN_MS;
  if (lastByActor && now - lastByActor.timestamp < cooldownMs) {
    return battle;
  }

  let resolvedTarget: Combatant | undefined;
  if (params.targetId) {
    resolvedTarget = battle.combatants.find(
      (c) =>
        c.id === params.targetId &&
        !c.isMonster &&
        c.team === actor.team &&
        c.id !== actor.id,
    );
  }

  const nextPing: BattlePing = {
    id: `ping_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    actorId: actor.id,
    actorName: actor.name,
    team: actor.team,
    kind: params.kind,
    ...(resolvedTarget ? { targetId: resolvedTarget.id, targetName: resolvedTarget.name } : {}),
    timestamp: now,
  };

  const nextPings = [...prevPings.filter((p) => p.actorId !== actor.id), nextPing].slice(-4);
  return {
    ...battle,
    recentPings: nextPings,
  };
}

/**
 * Advances active teammate revivals (8s base, linear speedup with multiple helpers)
 * and applies gentle decay (35% rate) when no teammate is holding a fallen ally.
 */
function advanceReviveTick(battle: BattleState, deltaMs: number, now: number): BattleState {
  if (battle.status !== 'ongoing' || battle.paused || deltaMs <= 0) return battle;
  const prevState = battle.reviveState;
  const activeReviveLambs = (battle.lambPets ?? []).filter(
    (p) => p.skillId === 'revive_helper' && p.actionState === 'reviving' && Boolean(p.targetCombatantId),
  );

  const prevRescuerEntries = Object.entries(prevState?.activeRescuerToTarget ?? {});
  const prevProgressEntries = Object.entries(prevState?.progressMsByTargetId ?? {});
  if (
    prevRescuerEntries.length === 0 &&
    prevProgressEntries.length === 0 &&
    activeReviveLambs.length === 0
  ) {
    return battle;
  }

  const combatantsById = new Map(battle.combatants.map((c) => [c.id, c]));
  const nextRescuers: Record<string, string> = {};
  const helpersByTarget: Record<string, string[]> = {};
  const lambHelpersByTarget: Record<string, BattleLambPetState[]> = {};
  let changed = false;

  for (const [rescuerId, targetId] of prevRescuerEntries) {
    const rescuer = combatantsById.get(rescuerId);
    const target = combatantsById.get(targetId);
    if (
      rescuer &&
      rescuer.alive &&
      !rescuer.isMonster &&
      target &&
      !target.alive &&
      !target.isMonster &&
      target.team === rescuer.team &&
      rescuer.id !== target.id
    ) {
      nextRescuers[rescuerId] = targetId;
      if (!helpersByTarget[targetId]) helpersByTarget[targetId] = [];
      helpersByTarget[targetId].push(rescuerId);
    } else {
      changed = true;
    }
  }

  for (const lamb of activeReviveLambs) {
    const targetId = lamb.targetCombatantId;
    if (!targetId) continue;
    const target = combatantsById.get(targetId);
    if (target && !target.alive && !target.isMonster && target.team === lamb.team) {
      if (!lambHelpersByTarget[targetId]) lambHelpersByTarget[targetId] = [];
      lambHelpersByTarget[targetId].push(lamb);
    }
  }

  const nextProgress: Record<string, number> = {};
  for (const [targetId, ms] of prevProgressEntries) {
    const target = combatantsById.get(targetId);
    if (target && !target.alive && !target.isMonster && ms > 0) {
      nextProgress[targetId] = ms;
    } else {
      changed = true;
    }
  }

  const candidateTargetIds = new Set<string>([
    ...Object.keys(helpersByTarget),
    ...Object.keys(lambHelpersByTarget),
    ...Object.keys(nextProgress),
  ]);

  if (candidateTargetIds.size === 0) {
    if (!changed) return battle;
    return {
      ...battle,
      reviveState: {
        progressMsByTargetId: {},
        activeRescuerToTarget: {},
      },
    };
  }

  let combatants = battle.combatants;
  let lambPets = battle.lambPets;
  let logs = battle.logs;
  let lastAnimation = battle.lastAnimation;
  const floatingAdds: Omit<FloatingEvent, 'id' | 'timestamp'>[] = [];
  const elapsedSec = getElapsedSec(battle);

  for (const targetId of candidateTargetIds) {
    const target = combatantsById.get(targetId);
    if (!target || target.alive || target.isMonster) continue;

    const helpers = helpersByTarget[targetId] ?? [];
    const lambHelpers = lambHelpersByTarget[targetId] ?? [];
    const effectiveSpeed = helpers.length + lambHelpers.length * REVIVE_LAMB_SPEED_MULTIPLIER;
    const prevMs = nextProgress[targetId] ?? 0;

    if (effectiveSpeed > 0) {
      const updatedMs = prevMs + deltaMs * effectiveSpeed;
      changed = true;

      if (updatedMs >= REVIVE_BASE_DURATION_MS) {
        const hpRatio = battle.mode === 'pvp' ? REVIVE_HP_RATIO_PVP : REVIVE_HP_RATIO_COOP;
        const reviveHp = Math.max(1, Math.round(target.maxHp * hpRatio));
        const helperSet = new Set(helpers);

        combatants = combatants.map((c) => {
          if (c.id === targetId) {
            return {
              ...c,
              alive: true,
              hp: reviveHp,
              buffs: {
                ...c.buffs,
                invincibleMs: Math.max(c.buffs.invincibleMs ?? 0, REVIVE_POST_INVINCIBLE_MS),
                atkDownMs: 0,
                vulnMs: 0,
                poisonMs: 0,
                poisonTickAccumMs: 0,
                poisonDmgPerTick: 0,
                burnMs: 0,
                burnTickAccumMs: 0,
                burnDmgPerTick: 0,
              },
            };
          }
          if (helperSet.has(c.id)) {
            return {
              ...c,
              stats: {
                ...c.stats,
                partySupportCount: c.stats.partySupportCount + 1,
              },
            };
          }
          return c;
        });

        if (lambHelpers.length > 0 && lambPets) {
          const lambIds = new Set(lambHelpers.map((l) => l.id));
          const leadLambId = lambHelpers[0]?.id;
          lambPets = lambPets.map((l) =>
            lambIds.has(l.id)
              ? {
                  ...l,
                  actionState: 'cheering',
                  targetCombatantId: targetId,
                  actionTimerMs: 2_000,
                  ...(l.id === leadLambId
                    ? {
                        speechText: '咩～太好了醒過來了！',
                        speechExpiresAt: now + 2_000,
                        lastSpeechAt: now,
                      }
                    : {}),
                }
              : l,
          );
        }

        delete nextProgress[targetId];
        for (const helperId of helpers) {
          delete nextRescuers[helperId];
        }

        const helperNameParts = [
          ...helpers.map((id) => combatantsById.get(id)?.name ?? '隊友'),
          ...lambHelpers.map((l) => `小羊${l.name}`),
        ];
        const helperNames = helperNameParts.join('、');
        const primaryHelper = helpers[0] ? combatantsById.get(helpers[0]) : undefined;

        floatingAdds.push({
          targetId: target.id,
          value: `聖光復活 +${reviveHp}!`,
          tone: 'heal',
        });
        floatingAdds.push({
          targetId: target.id,
          value: '3秒無敵護盾',
          tone: 'buff',
        });

        logs = appendLog(
          logs,
          elapsedSec,
          `${helperNames} 協力喚醒了 ${target.name}（回復 ${reviveHp} HP，獲得 3 秒無敵護盾）！`,
          'gold',
        );

        lastAnimation = {
          id: `anim_revive_${now}_${target.id}`,
          actorId: primaryHelper?.id ?? target.id,
          actorName: helperNames,
          targetIds: [target.id],
          skillName: '聖光復活',
          triggeredBreak: false,
          hitWeakness: false,
          timestamp: now,
        };
      } else {
        nextProgress[targetId] = Math.round(updatedMs);
      }
    } else if (prevMs > 0) {
      changed = true;
      const decayedMs = prevMs - deltaMs * REVIVE_DECAY_RATE;
      if (decayedMs <= 0) {
        delete nextProgress[targetId];
      } else {
        nextProgress[targetId] = Math.round(decayedMs);
      }
    }
  }

  if (!changed) return battle;

  return {
    ...battle,
    combatants,
    ...(lambPets ? { lambPets } : {}),
    logs,
    lastAnimation,
    reviveState: {
      progressMsByTargetId: nextProgress,
      activeRescuerToTarget: nextRescuers,
    },
    recentFloatingEvents:
      floatingAdds.length > 0
        ? pushFloatingEvents(battle.recentFloatingEvents, floatingAdds, now)
        : battle.recentFloatingEvents,
  };
}

/**
 * Real-time tick simulation for rescued Lamb companions on the battlefield.
 */
function advanceLambPetsTick(battle: BattleState, deltaMs: number, now: number): BattleState {
  if (battle.status !== 'ongoing' || battle.paused || deltaMs <= 0) return battle;
  if (!battle.lambPets || battle.lambPets.length === 0) return battle;

  let combatants = battle.combatants;
  const poolsByCombatantId = battle.poolsByCombatantId;
  const bossMechanic = battle.bossMechanic;
  let logs = battle.logs;
  let totalBreaks = battle.totalBreaks;
  let totalDamageDealt = battle.totalDamageDealt;
  const floatingAdds: Omit<FloatingEvent, 'id' | 'timestamp'>[] = [];
  let bossDamaged = false;
  let triggeredBreakActorId: string | null = null;
  let changed = false;

  const elapsedSec = getElapsedSec(battle);
  const usedHintWords = new Set<string>();
  const LAMB_GLOBAL_SPEECH_COOLDOWN_MS = 6_500;
  const LAMB_SELF_SPEECH_COOLDOWN_MS = 14_000;
  let anySpeechActive = battle.lambPets.some(
    (p) => Boolean(p.speechText) && (p.speechExpiresAt ?? 0) > now,
  );
  let lastGlobalSpeechAt = battle.lambPets.reduce(
    (maxTs, p) => Math.max(maxTs, p.lastSpeechAt ?? 0),
    0,
  );
  const canRoutineSpeak = (p: BattleLambPetState): boolean =>
    !anySpeechActive &&
    now - lastGlobalSpeechAt >= LAMB_GLOBAL_SPEECH_COOLDOWN_MS &&
    now - (p.lastSpeechAt ?? 0) >= LAMB_SELF_SPEECH_COOLDOWN_MS;
  const markSpoke = () => {
    anySpeechActive = true;
    lastGlobalSpeechAt = now;
  };

  const nextLambPets: BattleLambPetState[] = battle.lambPets.map((pet) => {
    let nextPet: BattleLambPetState = pet;

    // 1. Expire old hint / speech / transient action animation
    if (nextPet.activeHint && now >= nextPet.activeHint.expiresAt) {
      nextPet = { ...nextPet, activeHint: undefined };
      changed = true;
    }
    if (nextPet.speechText && nextPet.speechExpiresAt && now >= nextPet.speechExpiresAt) {
      nextPet = { ...nextPet, speechText: undefined, speechExpiresAt: undefined };
      changed = true;
    }
    if (nextPet.actionState !== 'idle' && nextPet.actionState !== 'reviving') {
      const rem = Math.max(0, nextPet.actionTimerMs - deltaMs);
      if (rem !== nextPet.actionTimerMs) changed = true;
      if (rem === 0) {
        nextPet = { ...nextPet, actionState: 'idle', targetCombatantId: null, actionTimerMs: 0 };
      } else {
        nextPet = { ...nextPet, actionTimerMs: rem };
      }
    }

    const livingAllies = combatants.filter((c) => c.alive && !c.isMonster && c.team === nextPet.team);
    const fallenAllies = combatants.filter((c) => !c.alive && !c.isMonster && c.team === nextPet.team);

    // 2. Special continuous behavior for `revive_helper`: rush to fallen teammate at 0.5x revive speed
    if (nextPet.skillId === 'revive_helper') {
      if (fallenAllies.length > 0) {
        const progMap = battle.reviveState?.progressMsByTargetId ?? {};
        const sortedFallen = [...fallenAllies].sort((a, b) => {
          if (a.isBot !== b.isBot) return a.isBot ? 1 : -1;
          return (progMap[b.id] ?? 0) - (progMap[a.id] ?? 0);
        });
        const rescueTarget = sortedFallen[0];
        if (nextPet.actionState !== 'reviving' || nextPet.targetCombatantId !== rescueTarget.id) {
          changed = true;
          const allowUrgentSpeech = now - lastGlobalSpeechAt >= 1_500;
          if (allowUrgentSpeech) markSpoke();
          nextPet = {
            ...nextPet,
            actionState: 'reviving',
            targetCombatantId: rescueTarget.id,
            actionTimerMs: 0,
            ...(allowUrgentSpeech
              ? {
                  speechText: `咩～救救${rescueTarget.name}！`,
                  speechExpiresAt: now + 2_200,
                  lastSpeechAt: now,
                }
              : {}),
          };
        }
        return nextPet;
      } else if (nextPet.actionState === 'reviving') {
        changed = true;
        nextPet = { ...nextPet, actionState: 'idle', targetCombatantId: null, actionTimerMs: 0 };
      }
    }

    // 3. Advance periodic skill cooldown
    const nextCd = Math.max(0, nextPet.cooldownMs - deltaMs);
    if (nextCd !== nextPet.cooldownMs) changed = true;
    if (nextCd > 0) {
      return { ...nextPet, cooldownMs: nextCd };
    }

    // Reset cooldown when triggering
    const resetCd = nextPet.maxCooldownMs;

    // 4. Execute equipped skill
    if (nextPet.skillId === 'heal_nuzzle') {
      if (livingAllies.length === 0) return { ...nextPet, cooldownMs: 3_000 };
      const sorted = [...livingAllies].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
      const targetAlly = sorted[0];
      const missingHp = Math.max(0, targetAlly.maxHp - targetAlly.hp);
      const needsHeal = missingHp > 0;
      if (needsHeal) {
        const healAmt = Math.max(1, Math.round(missingHp * 0.05));
        combatants = combatants.map((c) =>
          c.id === targetAlly.id ? { ...c, hp: Math.min(c.maxHp, c.hp + healAmt) } : c,
        );
        floatingAdds.push({ targetId: targetAlly.id, value: `小羊補血 +${healAmt}`, tone: 'heal' });
        logs = appendLog(
          logs,
          elapsedSec,
          `小羊【${nextPet.name}】跑到 ${targetAlly.name} 身旁蹭蹭，恢復已失去生命值 5%（+${healAmt} HP）！`,
          'emerald',
        );
      } else {
        const shieldAmt = Math.max(14, Math.round(targetAlly.maxHp * 0.05));
        combatants = combatants.map((c) =>
          c.id === targetAlly.id
            ? { ...c, buffs: { ...c.buffs, shieldHp: c.buffs.shieldHp + shieldAmt } }
            : c,
        );
        floatingAdds.push({ targetId: targetAlly.id, value: `小羊絨盾 +${shieldAmt}`, tone: 'buff' });
      }
      const canSpeak = needsHeal && canRoutineSpeak(nextPet);
      if (canSpeak) markSpoke();
      return {
        ...nextPet,
        cooldownMs: resetCd,
        actionState: 'running_to_ally',
        targetCombatantId: targetAlly.id,
        actionTimerMs: 2_100,
        ...(canSpeak
          ? {
              speechText: '咩～蹭蹭補血！',
              speechExpiresAt: now + 1_900,
              lastSpeechAt: now,
            }
          : {}),
      };
    }

    if (nextPet.skillId === 'revive_helper') {
      // No fallen allies right now: give a comforting mini wool shield to lowest-HP ally
      if (livingAllies.length === 0) return { ...nextPet, cooldownMs: 3_000 };
      const sorted = [...livingAllies].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
      const targetAlly = sorted[0];
      const shieldAmt = Math.max(18, Math.round(targetAlly.maxHp * 0.06));
      combatants = combatants.map((c) =>
        c.id === targetAlly.id
          ? { ...c, buffs: { ...c.buffs, shieldHp: c.buffs.shieldHp + shieldAmt } }
          : c,
      );
      floatingAdds.push({ targetId: targetAlly.id, value: `急救絨盾 +${shieldAmt}`, tone: 'buff' });
      const canSpeak = canRoutineSpeak(nextPet);
      if (canSpeak) markSpoke();
      return {
        ...nextPet,
        cooldownMs: resetCd,
        actionState: 'running_to_ally',
        targetCombatantId: targetAlly.id,
        actionTimerMs: 2_000,
        ...(canSpeak
          ? {
              speechText: '咩～套個防護盾！',
              speechExpiresAt: now + 1_800,
              lastSpeechAt: now,
            }
          : {}),
      };
    }

    if (nextPet.skillId === 'word_hint') {
      const humanAllies = livingAllies.filter((c) => !c.isBot);
      const candidates = humanAllies.length > 0 ? humanAllies : livingAllies;
      if (candidates.length === 0) return { ...nextPet, cooldownMs: 4_000 };
      const pickedAlly = candidates[Math.floor(Math.random() * candidates.length)];
      const rawPool = poolsByCombatantId[pickedAlly.id] ?? [];
      const effectivePool = getEffectivePoolForVerification(rawPool, bossMechanic);
      const actorSpelledWords = [
        ...battle.usedWords,
        ...(battle.spelledWordsByCombatantId?.[pickedAlly.id] ?? []),
        ...battle.castHistory
          .filter((h) => h.actorName === pickedAlly.name)
          .map((h) => h.word),
      ];
      const actorSpelledSet = new Set(actorSpelledWords.map((w) => w.trim()).filter(Boolean));
      const formable = findCuratedFormableWords(
        effectivePool,
        battle.dictSettings,
        Array.from(actorSpelledSet),
        0,
      ).filter((w) => !actorSpelledSet.has(w.word.trim()) && !usedHintWords.has(w.word));

      const enemyTarget = combatants.find((c) => c.alive && c.team !== nextPet.team);
      const decree = battle.bossPhase === 1 ? bossMechanic?.activeDecree : null;

      if (formable.length > 0) {
        const freshCandidates =
          nextPet.lastHintedWord && formable.length > 1
            ? formable.filter((w) => w.word !== nextPet.lastHintedWord)
            : formable;
        const poolToRank = freshCandidates.length > 0 ? freshCandidates : formable;
        const ranked = [...poolToRank].sort((a, b) => {
          const score = (w: WordEntry): number => {
            let s = 0;
            if (decree === 'bible_trial' && (w.isBible || w.category === 'bible')) s += 120;
            if (enemyTarget && getHitWeaknesses(w, enemyTarget.weaknesses).length > 0) s += 45;
            if (w.isBible || w.category === 'bible') s += 25;
            if (w.isIdiom || w.category === 'idiom') s += 15;
            s += Math.min(4, Array.from(w.word).length) * 4;
            return s;
          };
          return score(b) - score(a);
        });
        const topSlice = ranked.slice(0, Math.min(4, ranked.length));
        const chosen = topSlice[Math.floor(Math.random() * topSlice.length)];
        usedHintWords.add(chosen.word);
        const chars = Array.from(chosen.word);
        const firstChar = chars[0] ?? chosen.word.slice(0, 1);
        const hitsWeakness = Boolean(
          enemyTarget && getHitWeaknesses(chosen, enemyTarget.weaknesses).length > 0,
        );
        const isBible = Boolean(chosen.isBible || chosen.category === 'bible');

        logs = appendLog(
          logs,
          elapsedSec,
          `小羊【${nextPet.name}】給 ${pickedAlly.name} 靈感提示：可組未拼過的「${firstChar}…」開頭 ${chars.length} 字詞！`,
          'sky',
        );

        // Word hint is cleanly routed to the ZhuyinPoolPanel inspiration strip; only pop a brief battlefield nudge if quiet
        const canSpeakHint = canRoutineSpeak(nextPet);
        if (canSpeakHint) markSpoke();
        return {
          ...nextPet,
          cooldownMs: resetCd,
          actionState: 'running_to_ally',
          targetCombatantId: pickedAlly.id,
          actionTimerMs: 2_200,
          lastHintedWord: chosen.word,
          activeHint: {
            targetCombatantId: pickedAlly.id,
            targetName: pickedAlly.name,
            firstChar,
            wordLength: chars.length,
            isBible,
            hitsWeakness,
            expiresAt: now + 13_000,
          },
          ...(canSpeakHint
            ? {
                speechText: `靈感「${firstChar}…」送到底下囉！`,
                speechExpiresAt: now + 2_000,
                lastSpeechAt: now,
              }
            : {}),
        };
      }
      return { ...nextPet, cooldownMs: 6_000 };
    }

    if (nextPet.skillId === 'shield_bonk') {
      const boss = combatants.find((c) => c.alive && c.team !== nextPet.team);
      if (!boss) return { ...nextPet, cooldownMs: 4_000 };
      const bonkDmg = boss.buffs.invincibleMs > 0 ? 0 : Math.max(18, Math.round(boss.maxHp * 0.014));
      let didBreak = false;
      let extendedBreak = false;

      let shieldsAfter = boss.shields;
      combatants = combatants.map((c) => {
        if (c.id !== boss.id) return c;
        const nextHp = Math.max(0, c.hp - bonkDmg);
        let nextShields = c.shields;
        let nextBroken = c.isBroken;
        let nextBreakMs = c.breakRemainingMs;
        let nextAtb = c.atb;
        if (c.isBroken) {
          nextBreakMs = c.breakRemainingMs + 1_000;
          extendedBreak = true;
        } else if (c.shields > 0) {
          nextShields = Math.max(0, c.shields - 1);
          if (nextShields === 0) {
            nextBroken = true;
            nextBreakMs = battle.breakDurationMs ?? BREAK_DURATION_MS;
            nextAtb = 0;
            didBreak = true;
          }
        }
        shieldsAfter = nextShields;
        return {
          ...c,
          hp: nextHp,
          alive: nextHp > 0,
          shields: nextShields,
          isBroken: nextBroken,
          breakRemainingMs: nextBreakMs,
          atb: nextAtb,
        };
      });

      if (bonkDmg > 0) {
        bossDamaged = true;
        totalDamageDealt += bonkDmg;
        floatingAdds.push({ targetId: boss.id, value: `咩咩頭槌 -${bonkDmg}`, tone: 'weak' });
      }
      if (didBreak) {
        totalBreaks += 1;
        triggeredBreakActorId = livingAllies[0]?.id ?? boss.id;
        floatingAdds.push({
          targetId: boss.id,
          value: formatBreakLabel(battle.breakDurationMs ?? BREAK_DURATION_MS),
          tone: 'break',
        });
      } else if (extendedBreak) {
        floatingAdds.push({ targetId: boss.id, value: '破防延長 +1s!', tone: 'break' });
      } else {
        floatingAdds.push({ targetId: boss.id, value: '小羊破盾 -1', tone: 'weak' });
      }
      logs = appendLog(
        logs,
        elapsedSec,
        `小羊【${nextPet.name}】使出咩咩頭槌撞向 ${boss.name}，造成 ${bonkDmg} 傷害並${
          didBreak ? '擊破護盾觸發 BREAK！' : extendedBreak ? '延長破防 1 秒！' : '削掉 1 層護盾！'
        }`,
        didBreak ? 'gold' : 'sky',
      );
      const bonkOutcome: 'break' | 'extend' | 'shave' = didBreak
        ? 'break'
        : extendedBreak
          ? 'extend'
          : 'shave';
      // Routine shield_bonk impact is already stamped by the boss-side lambBonkBanner; only speak on BREAK shatter!
      const canSpeak = didBreak;
      if (canSpeak) markSpoke();
      return {
        ...nextPet,
        cooldownMs: resetCd,
        actionState: 'charging_boss',
        targetCombatantId: boss.id,
        actionTimerMs: 1_800,
        lastBonk: {
          id: nextId('bonk'),
          outcome: bonkOutcome,
          damage: bonkDmg,
          shieldsAfter,
          targetId: boss.id,
          timestamp: now,
        },
        ...(canSpeak
          ? {
              speechText: '咩咩破防！！',
              speechExpiresAt: now + 2_000,
              lastSpeechAt: now,
            }
          : {}),
      };
    }

    return { ...nextPet, cooldownMs: resetCd };
  });

  if (!changed) return battle;

  let updated: BattleState = {
    ...battle,
    combatants,
    lambPets: nextLambPets,
    logs,
    totalBreaks,
    totalDamageDealt,
    recentFloatingEvents:
      floatingAdds.length > 0
        ? pushFloatingEvents(battle.recentFloatingEvents, floatingAdds, now)
        : battle.recentFloatingEvents,
  };

  if (triggeredBreakActorId) {
    updated = applyBossBreakMechanicTrigger(updated, triggeredBreakActorId, now);
  }
  if (bossDamaged) {
    updated = checkBossPhaseTransition(updated, now);
    updated = evaluateBattleEnd(updated);
  }
  return updated;
}

/**
 * Coordinates AI Bot teammates so living bots actively help hold-revive fallen allies
 * (prioritizing human players and teammates with existing revive progress).
 */
export function syncBotReviveChannels(battle: BattleState): BattleState {
  if (battle.status !== 'ongoing' || battle.paused || (battle.introRemainingMs ?? 0) > 0) return battle;

  const bots = battle.combatants.filter((c) => c.isBot && !c.isMonster);
  if (bots.length === 0) return battle;

  const boss = battle.mode !== 'pvp' ? battle.combatants.find((c) => c.isMonster && c.alive) : null;
  const bossNearDeath = Boolean(boss && boss.hp / Math.max(1, boss.maxHp) < 0.1);

  let next = battle;
  for (const bot of bots) {
    if (!bot.alive) {
      if (isRevivingTeammate(next, bot.id)) {
        next = setReviveTarget(next, bot.id, null);
      }
      continue;
    }

    const fallenAllies = next.combatants.filter(
      (c) => !c.alive && !c.isMonster && c.team === bot.team && c.id !== bot.id,
    );

    if (fallenAllies.length === 0) {
      if (isRevivingTeammate(next, bot.id)) {
        next = setReviveTarget(next, bot.id, null);
      }
      continue;
    }

    const progressMap = next.reviveState?.progressMsByTargetId ?? {};
    const sortedFallen = [...fallenAllies].sort((a, b) => {
      if (a.isBot !== b.isBot) return a.isBot ? 1 : -1;
      const progDiff = (progressMap[b.id] ?? 0) - (progressMap[a.id] ?? 0);
      if (progDiff !== 0) return progDiff;
      return a.id.localeCompare(b.id);
    });

    const topTarget = sortedFallen[0];
    const topProgress = progressMap[topTarget.id] ?? 0;

    // If the Boss is below 10% HP and the fallen ally isn't already halfway revived, finish the Boss first.
    if (bossNearDeath && topProgress < REVIVE_BASE_DURATION_MS * 0.5) {
      if (isRevivingTeammate(next, bot.id)) {
        next = setReviveTarget(next, bot.id, null);
      }
      continue;
    }

    if (next.reviveState?.activeRescuerToTarget?.[bot.id] !== topTarget.id) {
      next = setReviveTarget(next, bot.id, topTarget.id);
    }
  }

  return next;
}

/**
 * Real-time Computer Bot helper: finds a valid unused word from the bot's own expanding pool.
 */
export function pickBotWordToSubmit(battle: BattleState, botId: string): SubmitWordParams | null {
  if ((battle.introRemainingMs ?? 0) > 0) return null;
  const bot = battle.combatants.find((c) => c.id === botId);
  if (!bot || !bot.alive) return null;
  if (isRevivingTeammate(battle, botId)) return null;

  const rawPool = battle.poolsByCombatantId[botId] ?? [];
  const pool = getEffectivePoolForVerification(rawPool, battle.bossMechanic);
  const formable = findCuratedFormableWords(pool, battle.dictSettings, battle.usedWords, 0);
  if (formable.length === 0) return null;

  const target = getDefaultEnemyTarget(battle, bot);
  if (!target) return null;

  const heatedSyms = new Set(
    (battle.bossMechanic?.heatedTilesByCombatantId?.[botId] ?? []).map((h) => h.symbol),
  );
  const decree = battle.bossPhase === 1 ? battle.bossMechanic?.activeDecree : null;

  const scoreWord = (w: WordEntry): number => {
    let score = 0;
    if (getHitWeaknesses(w, target.weaknesses).length > 0) score += 30;
    if (heatedSyms.size > 0 && w.tiles.some((t) => heatedSyms.has(t))) score += 25;
    if (decree === 'bible_trial' && (w.isBible || w.category === 'bible')) score += 120;
    if (decree === 'long_word' && w.word.length >= 3) score += 35;
    score += w.word.length * 4;
    return score;
  };

  const sorted = [...formable].sort((a, b) => scoreWord(b) - scoreWord(a));
  const chosen = sorted[0];

  return {
    actorId: botId,
    targetId: target.id,
    verifiedWord: chosen,
  };
}

/**
 * Real-time Computer Bot helper: decides whether to cast a Job Skill now based on 0-10 Energy and Boss state.
 */
export function pickBotSkillToCast(battle: BattleState, botId: string): CastSkillParams | null {
  if ((battle.introRemainingMs ?? 0) > 0) return null;
  const bot = battle.combatants.find((c) => c.id === botId);
  if (!bot || !bot.alive || !bot.jobId) return null;
  if (isRevivingTeammate(battle, botId)) return null;

  const job = JOBS[bot.jobId];
  const target = getDefaultEnemyTarget(battle, bot);
  if (!target) return null;

  const allies = battle.combatants.filter((c) => c.alive && c.team === bot.team);
  const lowAlly = allies.find((a) => a.hp / a.maxHp < 0.62);
  const boss = battle.combatants.find((c) => c.isMonster && c.alive);

  // 1. Cleric heals or casts 遙遠的聖城 when party needs protection, otherwise contributes Smite DPS!
  if (bot.jobId === 'cleric') {
    const holyCity = job.skills.find((s) => s.id === 'cleric_aegis')!;
    const healSkill = job.skills.find((s) => s.id === 'cleric_heal')!;
    const smiteSkill = job.skills.find((s) => s.id === 'cleric_smite')!;
    const urgentAlly = allies.find((a) => a.hp / a.maxHp < 0.55);
    if (
      bot.energy >= holyCity.energyCost &&
      bot.buffs.invincibleMs <= 0 &&
      (urgentAlly || (boss && !boss.isBroken && boss.atb >= 72 && allies.length >= 2))
    ) {
      return { actorId: botId, skillId: holyCity.id };
    }
    if (lowAlly && bot.energy >= healSkill.energyCost) {
      return { actorId: botId, skillId: healSkill.id };
    }
    if (bot.energy >= smiteSkill.energyCost && (target.isBroken || bot.energy >= 6)) {
      return { actorId: botId, skillId: smiteSkill.id, targetId: target.id };
    }
    return null;
  }

  // 2. Warrior casts guard shield when Boss ATB is high (>= 78%) and party needs protection
  if (
    bot.jobId === 'warrior' &&
    boss &&
    boss.atb >= 78 &&
    !boss.isBroken &&
    (allies.some((a) => a.hp / a.maxHp < 0.82) || (allies.length >= 2 && battle.bossPhase >= 2))
  ) {
    const guardSkill = job.skills.find((s) => s.id === 'warrior_guard')!;
    if (bot.energy >= guardSkill.energyCost && bot.buffs.guardMs <= 0 && bot.buffs.invincibleMs <= 0) {
      return { actorId: botId, skillId: guardSkill.id };
    }
  }

  // 3. Bard self-heals in solo when hurt, and casts 普天頌讚 early (pool < 20)
  if (bot.jobId === 'bard') {
    if (allies.length === 1 && bot.hp / bot.maxHp < 0.68 && bot.energy >= 3) {
      return { actorId: botId, skillId: 'bard_charge' };
    }
    const inspire = job.skills.find((s) => s.id === 'bard_inspire')!;
    const myPoolLen = (battle.poolsByCombatantId[botId] ?? []).length;
    if (myPoolLen < 20 && bot.energy >= inspire.energyCost && (allies.length > 1 || bot.hp / bot.maxHp >= 0.72)) {
      return { actorId: botId, skillId: inspire.id };
    }
  }

  // 4. Unleash ultimate skill (8-9 energy) when target is BROKEN or energy is nearly full!
  const ult = job.skills[2];
  if (ult && bot.energy >= ult.energyCost && (target.isBroken || bot.energy >= 9)) {
    return {
      actorId: botId,
      skillId: ult.id,
      targetId: target.id,
    };
  }

  // 5. Cast mid/light skill when energy is healthy
  const midSkill = job.skills[1];
  const lightSkill = job.skills[0];
  if (midSkill && bot.energy >= Math.max(7, midSkill.energyCost)) {
    return {
      actorId: botId,
      skillId: midSkill.id,
      targetId: target.id,
    };
  }
  if (lightSkill && bot.energy >= Math.max(5, lightSkill.energyCost) && !target.isBroken) {
    return {
      actorId: botId,
      skillId: lightSkill.id,
      targetId: target.id,
    };
  }

  return null;
}

/**
 * Computes the authoritative Stage Victory MVP, personalized selection reason,
 * exact performance stats, and full team contribution rankings.
 * Returns null on PvE defeat / ongoing battles.
 */
export function computeBattleMvp(battle: BattleState): BattleMvpSummary | null {
  if (battle.status === 'ongoing') return null;
  if (battle.mode !== 'pvp' && battle.status !== 'victory') return null;

  const winningTeam: TeamSide =
    battle.mode === 'pvp' ? (battle.winnerTeam ?? 'red') : 'party';

  const allHeroes = battle.combatants.filter((c) => !c.isMonster);
  const eligibleHeroes = allHeroes.filter((c) => c.team === winningTeam);
  if (eligibleHeroes.length === 0) return null;

  const scoreHero = (c: Combatant) => {
    const s = c.stats ?? createEmptyBattleStats();
    const damageScore = s.damageDealt * 1.0;
    const sustainScore = s.healingDone * 1.25 + s.shieldGranted * 1.1;
    const breakScore = s.breaksTriggered * 120 + s.shieldsBroken * 48 + s.weaknessHits * 30;
    const supportScore = s.partySupportCount * 75;
    const activityScore = c.wordsSubmittedCount * 22 + s.skillsCast * 35;
    const total = Math.round(damageScore + sustainScore + breakScore + supportScore + activityScore);
    return { total, damageScore, sustainScore, breakScore, supportScore, activityScore };
  };

  const teamTotalDamage = Math.max(
    1,
    eligibleHeroes.reduce((sum, c) => sum + (c.stats?.damageDealt ?? 0), 0),
  );

  // Rank eligible winning-side heroes first to pick the MVP
  const scoredEligible = eligibleHeroes
    .map((c) => ({ hero: c, score: scoreHero(c) }))
    .sort((a, b) => {
      if (b.score.total !== a.score.total) return b.score.total - a.score.total;
      const dmgDiff = (b.hero.stats?.damageDealt ?? 0) - (a.hero.stats?.damageDealt ?? 0);
      if (dmgDiff !== 0) return dmgDiff;
      return b.hero.wordsSubmittedCount - a.hero.wordsSubmittedCount;
    });

  const winner = scoredEligible[0];
  const mvpHero = winner.hero;
  const mvpStats = mvpHero.stats ?? createEmptyBattleStats();
  const mvpDamageSharePct = Math.round((mvpStats.damageDealt / teamTotalDamage) * 100);

  const elapsedMs = getElapsedMs(battle);
  const elapsedSec = Math.max(1, Math.round(elapsedMs / 1000));

  const getWordMix = (c: Combatant): CombatantWordMix => {
    const s = c.stats ?? createEmptyBattleStats();
    const g = s.generalWordsCount ?? 0;
    const i = s.idiomWordsCount ?? 0;
    const b = s.bibleWordsCount ?? 0;
    if (g + i + b > 0 || c.wordsSubmittedCount === 0) {
      return { general: g, idiom: i, bible: b };
    }
    // Fallback to castHistory if stats predate category tracking
    let fg = 0;
    let fi = 0;
    let fb = 0;
    for (const rec of battle.castHistory) {
      if (rec.actorName !== c.name) continue;
      if (rec.category === 'bible') fb += 1;
      else if (rec.category === 'idiom') fi += 1;
      else fg += 1;
    }
    return { general: fg, idiom: fi, bible: fb };
  };

  const getLongestIdleSec = (c: Combatant): number => {
    const s = c.stats ?? createEmptyBattleStats();
    const tailGap = Math.max(0, elapsedMs - (s.lastActionElapsedMs ?? 0));
    const maxGapMs = Math.min(elapsedMs, Math.max(s.longestIdleMs ?? 0, tailGap));
    return Math.round(maxGapMs / 1000);
  };

  // Compute match-wide maxima (with sensible benchmarks for solo / low-count rounds)
  const isMultiHero = allHeroes.length > 1;
  const maxDmg = Math.max(
    isMultiHero ? 200 : 600,
    ...allHeroes.map((h) => h.stats?.damageDealt ?? 0),
  );
  const maxBreak = Math.max(
    3,
    ...allHeroes.map((h) => (h.stats?.shieldsBroken ?? 0) + (h.stats?.breaksTriggered ?? 0) * 2),
  );
  const maxSustain = Math.max(
    180,
    ...allHeroes.map((h) => (h.stats?.healingDone ?? 0) + (h.stats?.shieldGranted ?? 0)),
  );
  const maxSupport = Math.max(
    3,
    ...allHeroes.map((h) => (h.stats?.partySupportCount ?? 0) + (h.stats?.skillsCast ?? 0) * 0.5),
  );
  const maxLexicon = Math.max(
    6,
    ...allHeroes.map((h) => h.wordsSubmittedCount),
  );

  const toRadar = (c: Combatant): CombatantRadarScores => {
    const s = c.stats ?? createEmptyBattleStats();
    const clampAxis = (raw: number, hasAny: boolean) => {
      if (!hasAny) return 8;
      return Math.max(16, Math.min(100, Math.round(raw * 100)));
    };
    const breakVal = s.shieldsBroken + s.breaksTriggered * 2 + s.weaknessHits * 0.35;
    const sustainVal = s.healingDone + s.shieldGranted;
    const supportVal = s.partySupportCount + s.skillsCast * 0.5;
    return {
      offense: clampAxis(s.damageDealt / maxDmg, s.damageDealt > 0),
      breakControl: clampAxis(breakVal / maxBreak, breakVal > 0),
      sustain: clampAxis(sustainVal / maxSustain, sustainVal > 0),
      support: clampAxis(supportVal / maxSupport, supportVal > 0),
      lexicon: clampAxis(c.wordsSubmittedCount / maxLexicon, c.wordsSubmittedCount > 0),
    };
  };

  // Pre-compute match-wide leaders for creative awards (includes both humans & AI bots!)
  const maxWordsInMatch = Math.max(0, ...allHeroes.map((h) => h.wordsSubmittedCount));
  const maxSingleHitInMatch = Math.max(0, ...allHeroes.map((h) => h.stats?.highestSingleHit ?? 0));
  const maxBreaksInMatch = Math.max(
    0,
    ...allHeroes.map((h) => (h.stats?.shieldsBroken ?? 0) + (h.stats?.breaksTriggered ?? 0) * 2),
  );
  const maxSustainInMatch = Math.max(
    0,
    ...allHeroes.map((h) => (h.stats?.healingDone ?? 0) + (h.stats?.shieldGranted ?? 0)),
  );
  const maxSupportInMatch = Math.max(0, ...allHeroes.map((h) => h.stats?.partySupportCount ?? 0));
  const maxSkillsInMatch = Math.max(0, ...allHeroes.map((h) => h.stats?.skillsCast ?? 0));
  const maxWeakHitsInMatch = Math.max(0, ...allHeroes.map((h) => h.stats?.weaknessHits ?? 0));
  const maxDamageTakenInMatch = Math.max(0, ...allHeroes.map((h) => h.stats?.damageTaken ?? 0));
  const maxBibleInMatch = Math.max(0, ...allHeroes.map((h) => getWordMix(h).bible));
  const maxIdiomInMatch = Math.max(0, ...allHeroes.map((h) => getWordMix(h).idiom));
  const minDmgInMatch = Math.min(...allHeroes.map((h) => h.stats?.damageDealt ?? 0));

  // Build rankings across all heroes (winning side sorted first in PvP, or entire party in Co-op/Solo)
  const baseRows = allHeroes
    .map((c) => {
      const s = c.stats ?? createEmptyBattleStats();
      const sc = scoreHero(c).total;
      const sideTotalDmg = Math.max(
        1,
        allHeroes
          .filter((h) => h.team === c.team)
          .reduce((sum, h) => sum + (h.stats?.damageDealt ?? 0), 0),
      );
      return {
        combatant: c,
        combatantId: c.id,
        name: c.name,
        titleId: c.titleId,
        jobId: c.jobId,
        team: c.team,
        isBot: c.isBot,
        isMvp: c.id === mvpHero.id,
        mvpScore: sc,
        damageSharePct: Math.round((s.damageDealt / sideTotalDmg) * 100),
        wordsSubmitted: c.wordsSubmittedCount,
        stats: s,
        radar: toRadar(c),
        wordMix: getWordMix(c),
        longestIdleSec: getLongestIdleSec(c),
      };
    })
    .sort((a, b) => {
      if (a.isMvp !== b.isMvp) return a.isMvp ? -1 : 1;
      if (a.team === winningTeam && b.team !== winningTeam) return -1;
      if (b.team === winningTeam && a.team !== winningTeam) return 1;
      return b.mvpScore - a.mvpScore;
    });

  // Assign a unique, witty creative/roast award to EVERY hero (including AI bots!)
  const usedAwardTitles = new Set<string>();
  const pickAward = (
    row: (typeof baseRows)[number],
  ): { title: string; quip: string; tone: CreativeAwardTone; tag: string } => {
    const s = row.stats;
    const c = row.combatant;
    const sustain = s.healingDone + s.shieldGranted;
    const breakScore = s.shieldsBroken + s.breaksTriggered * 2;
    const idleSec = row.longestIdleSec;
    const onWinningTeam = row.team === winningTeam;
    const hpRatio = c.maxHp > 0 ? c.hp / c.maxHp : 0;

    type Candidate = {
      ok: boolean;
      title: string;
      quip: string;
      tone: CreativeAwardTone;
      tag: string;
    };

    const candidates: Candidate[] = [
      // === 1. 幽默吐槽／揶揄（待機太久、輸出太少、躺分）===
      {
        ok: row.wordsSubmitted === 0 && s.damageDealt === 0 && sustain === 0,
        title: '佛系鍵盤觀賞家',
        quip: '0 詞 0 傷害全程靜心觀戰，靠心電感應幫隊友喊加油！',
        tone: 'roast',
        tag: '本場槽點',
      },
      {
        ok: !row.isMvp && idleSec >= 32 && row.wordsSubmitted <= 2,
        title: '場邊喝珍奶',
        quip: `最長待機高達 ${idleSec} 秒只唸 ${row.wordsSubmitted} 詞，半糖微冰喝完了嗎？`,
        tone: 'roast',
        tag: '摸魚警告',
      },
      {
        ok:
          isMultiHero &&
          !row.isMvp &&
          onWinningTeam &&
          row.damageSharePct <= 11 &&
          sustain < 110 &&
          s.partySupportCount < 2,
        title: '躺分首席 VIP',
        quip: `只佔全隊 ${row.damageSharePct}% 輸出照樣拿勝利，感謝大佬免費載一程！`,
        tone: 'roast',
        tag: '躺贏專家',
      },
      {
        ok: !row.isMvp && idleSec >= 22 && elapsedSec >= 35,
        title: '靈魂出竅中',
        quip: `戰鬥中整整發呆 ${idleSec} 秒沒動作，剛剛是不是跑去倒水了？`,
        tone: 'roast',
        tag: '待機冠軍',
      },
      {
        ok:
          isMultiHero &&
          !row.isMvp &&
          s.damageDealt === minDmgInMatch &&
          row.damageSharePct <= 18 &&
          sustain < 120,
        title: '溫柔刮痧師',
        quip: `全場僅打出 ${s.damageDealt.toLocaleString()} 點輸出，幫敵人舒緩肩頸功德無量！`,
        tone: 'roast',
        tag: '刮痧大師',
      },
      {
        ok: !row.isMvp && row.wordsSubmitted <= 3 && elapsedSec >= 45 && sustain < 120,
        title: '慢活養生旅人',
        quip: `${elapsedSec} 秒只吐出 ${row.wordsSubmitted} 個詞，打字就是要講究儀式感～`,
        tone: 'roast',
        tag: '佛系手速',
      },
      // === 2. 高光／爆笑實力稱號 ===
      {
        ok: row.isMvp && battle.mode !== 'pvp' && elapsedSec <= 95,
        title: '光速打卡下班',
        quip: `只花 ${elapsedSec} 秒就把 Boss 送下班，四分鐘限時根本用不到！`,
        tone: 'gold',
        tag: '速通狠人',
      },
      {
        ok: isMultiHero && row.isMvp && row.damageSharePct >= 52,
        title: '全場大腿王',
        quip: `一人扛起 ${row.damageSharePct}% 團隊傷害，隊友請繫好安全帶！`,
        tone: 'gold',
        tag: '絕對核心',
      },
      {
        ok: !onWinningTeam && battle.mode === 'pvp' && s.damageDealt > 0 && row.damageSharePct >= 50,
        title: '惜敗孤勇者',
        quip: `雖敗猶榮轟出 ${s.damageDealt.toLocaleString()} 傷害，已燃燒全部小宇宙！`,
        tone: 'hype',
        tag: '悲情英雄',
      },
      {
        ok: row.wordsSubmitted === maxWordsInMatch && row.wordsSubmitted >= 6,
        title: '注音機關槍',
        quip: `狂飆 ${row.wordsSubmitted} 個詞彙，手速快到鍵盤都快冒煙了！`,
        tone: 'hype',
        tag: '手速怪獸',
      },
      {
        ok: s.highestSingleHit === maxSingleHitInMatch && s.highestSingleHit >= 120,
        title: '一字千金土豪',
        quip: s.bestWord
          ? `一招【${s.bestWord}】直轟 ${s.highestSingleHit.toLocaleString()} 傷害，字字都是重砲！`
          : `單擊轟出 ${s.highestSingleHit.toLocaleString()} 點爆炸傷害！`,
        tone: 'gold',
        tag: '核彈單擊',
      },
      {
        ok: row.wordMix.idiom === maxIdiomInMatch && row.wordMix.idiom >= 2,
        title: '行走成語字典',
        quip: `狂甩 ${row.wordMix.idiom} 句四字成語，國文老師看了都會感動落淚！`,
        tone: 'funny',
        tag: '國文滿分',
      },
      {
        ok: row.wordMix.bible === maxBibleInMatch && row.wordMix.bible >= 2,
        title: '聖經活頁本',
        quip: `連詠 ${row.wordMix.bible} 個聖經金句，自帶教堂聖光背景音效！`,
        tone: 'funny',
        tag: '聖言滿滿',
      },
      {
        ok: breakScore === maxBreaksInMatch && (s.breaksTriggered >= 1 || s.shieldsBroken >= 3),
        title: '專業拆盾怪手',
        quip: `狂拆 ${s.shieldsBroken} 層盾＋${s.breaksTriggered} 次 BREAK，護盾在你面前只是紙糊的！`,
        tone: 'hype',
        tag: '破防專家',
      },
      {
        ok: sustain === maxSustainInMatch && sustain >= 120,
        title: '行動加護病房',
        quip: `奶量＋護盾狂灌 ${sustain.toLocaleString()} 點，隊友想倒都倒不了！`,
        tone: 'hype',
        tag: '不死後盾',
      },
      {
        ok: Boolean(s.landedKillingBlow),
        title: '精準尾刀怪',
        quip: '前面辛苦大家慢慢磨血，最後致命尾刀我就不客氣收下囉！',
        tone: 'funny',
        tag: '尾刀達人',
      },
      {
        ok: s.skillsCast === maxSkillsInMatch && s.skillsCast >= 3,
        title: '大招放免錢',
        quip: `連放 ${s.skillsCast} 次技能，能量條對你來說就是拿來瞬間花光的！`,
        tone: 'funny',
        tag: '技能狂魔',
      },
      {
        ok: s.partySupportCount === maxSupportInMatch && s.partySupportCount >= 2,
        title: '全隊啦啦隊長',
        quip: `狂灑 ${s.partySupportCount} 次增幅支援，口號喊得比誰都大聲！`,
        tone: 'funny',
        tag: '氣氛擔當',
      },
      {
        ok: s.weaknessHits === maxWeakHitsInMatch && s.weaknessHits >= 3,
        title: '弱點狙擊老六',
        quip: `精準戳中弱點 ${s.weaknessHits} 次，專挑 Boss 痛處打超沒禮貌！`,
        tone: 'funny',
        tag: '精準打擊',
      },
      {
        ok: c.alive && hpRatio > 0 && hpRatio <= 0.28,
        title: '絲血心臟大顆',
        quip: `只剩 ${Math.round(hpRatio * 100)}% 血量硬撐到最後，血條剩一滴才叫操作！`,
        tone: 'funny',
        tag: '極限操作',
      },
      {
        ok: c.alive && (s.damageTaken ?? 0) === 0 && elapsedSec >= 20,
        title: '優雅零擦傷',
        quip: '整場零傷無損走完，連衣角都沒弄髒就優雅下班！',
        tone: 'funny',
        tag: '完美閃避',
      },
      {
        ok: (s.damageTaken ?? 0) === maxDamageTakenInMatch && (s.damageTaken ?? 0) >= 120,
        title: '人肉沙包擔當',
        quip: `硬扛了 ${(s.damageTaken ?? 0).toLocaleString()} 點傷害，敵人的拳頭全由我用臉接下！`,
        tone: 'funny',
        tag: '挨打王',
      },
      // === 3. 幽默保底稱號 ===
      {
        ok: row.isMvp,
        title: '符文界卷王',
        quip: `總貢獻 ${row.mvpScore.toLocaleString()} 分登頂全場，別人打怪你在考滿分！`,
        tone: 'gold',
        tag: '全場焦點',
      },
      {
        ok: true,
        title: '穩健打工仔',
        quip: `不搶風頭穩定輸出 ${s.damageDealt.toLocaleString()} 點，隊伍最可靠的螺絲釘！`,
        tone: 'funny',
        tag: '勤奮旅人',
      },
      {
        ok: true,
        title: '低調實力派',
        quip: `默默詠唱 ${row.wordsSubmitted} 詞配合隊友節奏，深藏功與名！`,
        tone: 'funny',
        tag: '可靠隊友',
      },
      {
        ok: true,
        title: '氣氛組副組長',
        quip: '雖然數據不浮誇，但有你在場上隊伍就是特別安心！',
        tone: 'funny',
        tag: '歡樂隊友',
      },
    ];

    // Pick first matching unused award title; if all used, fallback to first matching
    const firstUnique = candidates.find((cand) => cand.ok && !usedAwardTitles.has(cand.title));
    const chosen = firstUnique ?? candidates.find((cand) => cand.ok)!;
    usedAwardTitles.add(chosen.title);
    return {
      title: chosen.title,
      quip: chosen.quip,
      tone: chosen.tone,
      tag: chosen.tag,
    };
  };

  const rankings: CombatantRankingRow[] = baseRows.map((row) => {
    const award = pickAward(row);
    return {
      combatantId: row.combatantId,
      name: row.name,
      titleId: row.titleId,
      jobId: row.jobId,
      team: row.team,
      isBot: row.isBot,
      isMvp: row.isMvp,
      mvpScore: row.mvpScore,
      damageSharePct: row.damageSharePct,
      wordsSubmitted: row.wordsSubmitted,
      stats: row.stats,
      radar: row.radar,
      wordMix: row.wordMix,
      longestIdleSec: row.longestIdleSec,
      awardTitle: award.title,
      awardQuip: award.quip,
      awardTone: award.tone,
      awardTag: award.tag,
    };
  });

  // Determine the most accurate MVP archetype badge & personalized explanation
  const { total, damageScore, sustainScore, breakScore, supportScore } = winner.score;
  const sustainRatio = total > 0 ? sustainScore / total : 0;
  const breakRatio = total > 0 ? breakScore / total : 0;
  const supportRatio = total > 0 ? supportScore / total : 0;
  const mvpRow = rankings.find((r) => r.isMvp);

  let mvpBadge = mvpRow?.awardTitle ?? '全場大腿王';
  let primaryReason = '';

  if (eligibleHeroes.length === 1) {
    const isPvpDuel = battle.mode === 'pvp';
    if (mvpStats.breaksTriggered >= 2 && breakRatio >= 0.25) {
      mvpBadge = isPvpDuel ? '破盾決鬥王' : '專業拆盾獨行俠';
      primaryReason = `獨自詠唱 ${mvpHero.wordsSubmittedCount} 個詞彙，累計打出 ${mvpStats.damageDealt.toLocaleString()} 點傷害並精準觸發 ${mvpStats.breaksTriggered} 次 BREAK 破防，把敵人護盾當紙撕！`;
    } else if (mvpStats.healingDone + mvpStats.shieldGranted >= 220) {
      mvpBadge = '不死獨行聖衛';
      primaryReason = `能打又能奶，獨力造成 ${mvpStats.damageDealt.toLocaleString()} 點傷害外加 ${(mvpStats.healingDone + mvpStats.shieldGranted).toLocaleString()} 點治療與護盾，穩如泰山！`;
    } else if (elapsedSec <= 95 && !isPvpDuel) {
      mvpBadge = '光速打卡下班';
      primaryReason = `只用 ${elapsedSec} 秒詠唱 ${mvpHero.wordsSubmittedCount} 詞就把首領光速放倒（最高單擊 ${mvpStats.highestSingleHit.toLocaleString()}），四分鐘限時根本多給的！`;
    } else {
      mvpBadge = isPvpDuel ? '單挑鍵盤戰神' : '符文討伐王牌';
      primaryReason = `單騎上陣詠唱 ${mvpHero.wordsSubmittedCount} 詞、施放 ${mvpStats.skillsCast} 次職業技能，以 ${mvpStats.damageDealt.toLocaleString()} 點總輸出漂亮${isPvpDuel ? '收服對手' : '擊倒首領'}！`;
    }
  } else if (sustainRatio >= 0.34 && mvpStats.healingDone + mvpStats.shieldGranted >= 160) {
    mvpBadge = '行動加護病房';
    const healPart = mvpStats.healingDone > 0 ? `${mvpStats.healingDone.toLocaleString()} 點治療` : '';
    const shieldPart = mvpStats.shieldGranted > 0 ? `${mvpStats.shieldGranted.toLocaleString()} 點護盾` : '';
    const sustainText = [healPart, shieldPart].filter(Boolean).join('與 ');
    const extraContrib =
      mvpStats.damageDealt > 0
        ? `順手還打了 ${mvpStats.damageDealt.toLocaleString()} 點輸出`
        : `並發動 ${Math.max(1, mvpStats.partySupportCount)} 次關鍵隊伍援護`;
    primaryReason = `瘋狂灌入 ${sustainText}把全隊血條鎖死，${extraContrib}，隊友想躺都躺不平！`;
  } else if (breakScore >= damageScore * 0.65 && (mvpStats.breaksTriggered >= 2 || mvpStats.shieldsBroken >= 5)) {
    mvpBadge = '專業拆盾怪手';
    primaryReason = `累計擊碎 ${mvpStats.shieldsBroken} 層護盾並觸發 ${mvpStats.breaksTriggered} 次 BREAK 破防，直接把 Boss 敲到懷疑人生！`;
  } else if (supportRatio >= 0.28 && mvpStats.partySupportCount >= 3) {
    mvpBadge = '王牌氣氛帶動王';
    primaryReason = `狂灑 ${mvpStats.partySupportCount} 次全隊增幅支援，同時兼顧 ${mvpStats.damageDealt.toLocaleString()} 點輸出，讓全隊火力直接起飛！`;
  } else {
    mvpBadge = mvpDamageSharePct >= 50 ? '全場超級大腿' : '符文界卷王';
    primaryReason = `轟出全隊最高 ${mvpStats.damageDealt.toLocaleString()} 點傷害（佔陣營總輸出 ${mvpDamageSharePct}%），最高單擊達 ${mvpStats.highestSingleHit.toLocaleString()} 點，強勢帶隊躺贏！`;
  }

  const reasonHighlights: string[] = [];
  if (eligibleHeroes.length > 1) {
    reasonHighlights.push(`總傷害 ${mvpStats.damageDealt.toLocaleString()}（佔全隊 ${mvpDamageSharePct}%）`);
  } else {
    reasonHighlights.push(`總傷害 ${mvpStats.damageDealt.toLocaleString()}`);
  }
  if (mvpStats.highestSingleHit > 0) {
    reasonHighlights.push(`最高單擊 ${mvpStats.highestSingleHit.toLocaleString()}`);
  }
  if (mvpStats.shieldsBroken > 0 || mvpStats.breaksTriggered > 0) {
    reasonHighlights.push(`破盾 ${mvpStats.shieldsBroken} 層・BREAK ${mvpStats.breaksTriggered} 次`);
  }
  if (mvpStats.healingDone + mvpStats.shieldGranted > 0) {
    reasonHighlights.push(
      `治療＆護盾 ${(mvpStats.healingDone + mvpStats.shieldGranted).toLocaleString()}`,
    );
  }
  if (mvpStats.bestWord) {
    reasonHighlights.push(`代表神詞【${mvpStats.bestWord}】`);
  }

  return {
    combatantId: mvpHero.id,
    name: mvpHero.name,
    titleId: mvpHero.titleId,
    jobId: mvpHero.jobId,
    team: mvpHero.team,
    isBot: mvpHero.isBot,
    mvpBadge,
    mvpScore: total,
    primaryReason,
    reasonHighlights,
    damageSharePct: mvpDamageSharePct,
    wordsSubmitted: mvpHero.wordsSubmittedCount,
    stats: mvpStats,
    rankings,
  };
}

