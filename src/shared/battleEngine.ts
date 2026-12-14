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
import type {
  ActionAnimation,
  BattleLogEntry,
  BattleState,
  BossIntent,
  Combatant,
  DictionarySettings,
  FloatingEvent,
  GameMode,
  JobId,
  RoomSlot,
  StageId,
  TeamSide,
  Weakness,
  WordEntry,
  WordSubmitFeedback,
  ZhuyinTile,
} from './types.ts';

export const MATCH_DURATION_MS = 180_000; // 3 minutes
export const BREAK_DURATION_MS = 10_000; // 10s Boss BREAK stun window
export const PVP_BREAK_DURATION_MS = 6_000; // 6s PvP BREAK window (fairer & tactical)
export const REDRAW_COOLDOWN_MS = 12_000; // 12s manual pool shuffle cooldown

let uidSeq = 1;
function nextId(prefix: string): string {
  uidSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidSeq}`;
}

function getElapsedSec(battle: BattleState): number {
  return Math.max(0, Math.round((battle.durationMs - battle.timeRemainingMs) / 1000));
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
  const weaknesses = generateVocabularyWeaknesses(3, dictSettings);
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
    buffs: {
      atkUpMs: 0,
      atkDownMs: 0,
      hasteMs: 0,
      guardMs: 0,
      invincibleMs: 0,
      vulnMs: 0,
      shieldHp: 0,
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
  const maxShields = bp.baseShields + scaling.shieldBonus;
  const weaknesses = generateVocabularyWeaknesses(
    bp.weaknessCount,
    dictSettings,
    bp.preferredInitials,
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
    buffs: {
      atkUpMs: 0,
      atkDownMs: 0,
      hasteMs: 0,
      guardMs: 0,
      invincibleMs: 0,
      vulnMs: 0,
      shieldHp: 0,
    },
    alive: true,
  };
}

export function createInitialBattleState(params: {
  mode: GameMode;
  stageId: StageId;
  dictSettings: DictionarySettings;
  slots: RoomSlot[];
}): BattleState {
  const { mode, stageId, dictSettings, slots } = params;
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

  const stage = STAGES[stageId];
  const partySize = Math.max(1, heroes.length);
  const scaling = getBossPartyScaling(partySize);
  const bossUnit = boss[0];
  const introText =
    mode === 'pvp'
      ? `3 分鐘即時競技開始！連續打字集滿 0–10 能量、每詞解鎖 +1 注音，隨時施放技能對決！`
      : `【${scaling.tierLabel}・${partySize}人】3 分鐘討伐「${stage.boss.name}」（HP ${bossUnit.maxHp.toLocaleString()}・護盾 ${bossUnit.maxShields}・攻勢 ×${scaling.atbSpeedMultiplier.toFixed(2)}）開始！`;

  return {
    id: nextId('battle'),
    mode,
    stageId,
    dictSettings,
    partySize,
    breakDurationMs: mode === 'pvp' ? PVP_BREAK_DURATION_MS : scaling.breakDurationMs,
    durationMs: MATCH_DURATION_MS,
    timeRemainingMs: MATCH_DURATION_MS,
    bossPhase: 1,
    phaseBanner: null,
    combatants,
    poolsByCombatantId,
    hintWordByCombatantId,
    lastUnlockedByCombatantId,
    usedWords: [],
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

  return {
    ...battle,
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
 * Checks whether the Boss dropped to <= 50% HP and triggers Phase 2 enraged transition:
 * - Reforges shields (+1 max shield)
 * - Switches to a brand-new set of Zhuyin/Vocabulary weaknesses
 * - Switches intent pool to Phase 2 signature moves
 */
function checkBossPhaseTransition(battle: BattleState, now: number): BattleState {
  if (battle.mode === 'pvp' || battle.bossPhase === 2 || battle.status !== 'ongoing') {
    return battle;
  }

  const bossIdx = battle.combatants.findIndex((c) => c.isMonster && c.alive);
  if (bossIdx < 0) return battle;
  const boss = battle.combatants[bossIdx];
  if (boss.hp > boss.maxHp * 0.5) return battle;

  const stageBoss = STAGES[battle.stageId].boss;
  const scaling = getBossPartyScaling(battle.partySize);
  const oldWeakIds = boss.weaknesses.map((w) => w.id);
  const newWeaknesses = generateVocabularyWeaknesses(
    stageBoss.weaknessCount,
    battle.dictSettings,
    stageBoss.phase2Initials,
    oldWeakIds,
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

  const combatants = battle.combatants.map((c, idx) => (idx === bossIdx ? updatedBoss : c));
  const bannerText = `${boss.name} 進入【狂暴二階段】！護盾上限 +${scaling.phase2ShieldBonus}，弱點全面切換，攻勢加速！`;

  return {
    ...battle,
    bossPhase: 2,
    phaseBanner: { text: bannerText, timestamp: now },
    combatants,
    logs: appendLog(battle.logs, getElapsedSec(battle), bannerText, 'crimson'),
    recentFloatingEvents: pushFloatingEvents(
      battle.recentFloatingEvents,
      [{ targetId: boss.id, value: '狂暴二階段！弱點切換', tone: 'break' }],
      now,
    ),
  };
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
  if (battle.usedWords.includes(params.verifiedWord.word)) {
    return makeError(`「${params.verifiedWord.word}」本場已經使用過了，請換一個詞！`);
  }

  const word = params.verifiedWord;
  const isBibleAndIdiom = Boolean(word.isBible && word.isIdiom);
  const isIdiom = Boolean(word.isIdiom || word.category === 'idiom');
  const isBible = Boolean(word.isBible || word.category === 'bible');

  // 1. Compute base integer Energy gain (0–10 scale)
  let energyGain = word.word.length >= 4 ? 3 : word.word.length === 3 ? 2 : 1;
  if (isBibleAndIdiom) energyGain = 4;
  else if (isIdiom || isBible) energyGain = Math.max(energyGain, 3);

  // 2. Check weakness hit against target (Boss in Solo/Co-op, selected enemy in PvP)
  const target = getDefaultEnemyTarget(battle, actor, params.targetId);
  const hitWeaknesses = target ? getHitWeaknesses(word, target.weaknesses) : [];
  const hitWeakness = hitWeaknesses.length > 0;

  let passiveNote: string | undefined;
  let shieldsToBreak = 0;

  if (hitWeakness) {
    energyGain += 1;
    shieldsToBreak = isBibleAndIdiom || hitWeaknesses.length >= 2 ? 2 : 1;
  }

  // 3. Apply Job word-charging passives (all integer)
  const nextWordCount = actor.wordsSubmittedCount + 1;
  let clericMiniHeal = false;
  let bardPartyCharge = false;

  if (actor.jobId === 'warrior' && hitWeakness) {
    shieldsToBreak += 1;
    passiveNote = '誓約鐵衛：弱點追加破盾 +1';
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
  } else if (actor.jobId === 'thief' && hitWeakness) {
    energyGain += 1;
    passiveNote = '暗影疾速：命中弱點額外能量 +1';
  } else if (actor.jobId === 'bard' && nextWordCount % 2 === 0) {
    bardPartyCharge = true;
    energyGain += 1;
    passiveNote = '拂曉餘韻：每 2 詞替全隊回復 +1 能量';
  }

  // Scholar's 星圖增幅陣 buff: +1 extra energy on weakness words
  if (actor.buffs.hasteMs > 0 && hitWeakness) {
    energyGain += 1;
    passiveNote = passiveNote ? `${passiveNote}・星圖增幅 +1` : '星圖增幅陣：弱點詞額外能量 +1';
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
  const atkBuffMult = actor.buffs.atkUpMs > 0 ? 1.3 : 1.0;
  const weakDmgMult = hitWeakness ? 1.2 : 1.0;
  const pvpWordMult = battle.mode === 'pvp' ? 0.8 : 1.0;
  const miniHealAmt = battle.mode === 'pvp' ? 16 : 24;

  const combatants = battle.combatants.map((c) => {
    // Update actor resources
    if (c.id === actor.id) {
      const nextEnergy = Math.min(c.maxEnergy, c.energy + energyGain);
      const healExtra = clericMiniHeal ? miniHealAmt : 0;
      return {
        ...c,
        hp: Math.min(c.maxHp, c.hp + healExtra),
        energy: nextEnergy,
        wordsSubmittedCount: nextWordCount,
        lastCastWord: word.word,
        lastCastCategory: word.category,
      };
    }

    // Cleric Bible mini-heal or Bard 2-word party energy surge for teammates
    if (c.alive && c.team === actor.team) {
      let nextHp = c.hp;
      let nextEnergy = c.energy;
      if (clericMiniHeal) {
        nextHp = Math.min(c.maxHp, c.hp + miniHealAmt);
        floatingAdds.push({ targetId: c.id, value: `+${miniHealAmt} 恩典`, tone: 'heal' });
      }
      if (bardPartyCharge) {
        nextEnergy = Math.min(c.maxEnergy, c.energy + 1);
        floatingAdds.push({ targetId: c.id, value: '+1 能量', tone: 'energy' });
      }
      return { ...c, hp: nextHp, energy: nextEnergy };
    }

    // Target basic word damage + weakness reveal & shield break
    if (target && c.id === target.id) {
      const breakDmgMult = c.isBroken ? (battle.mode === 'pvp' ? 1.35 : 1.6) : 1.0;
      const rawWordDmg =
        actor.atk *
        wordLenMult *
        atkBuffMult *
        weakDmgMult *
        breakDmgMult *
        pvpWordMult *
        (0.95 + Math.random() * 0.1);
      const dmgRes = applyDamageWithShield(c, rawWordDmg);
      wordDamageDealt = dmgRes.hpDamage;
      blockedByInvincible = dmgRes.blockedByInvincible;

      const revealedSet = new Set(c.revealedWeaknessIds);
      if (hitWeakness) {
        for (const hw of hitWeaknesses) revealedSet.add(hw.id);
      }

      let nextShields = c.shields;
      let nextBroken = c.isBroken;
      let nextBreakMs = c.breakRemainingMs;
      let nextAtb = c.atb;

      if (hitWeakness && !c.isBroken && shieldsToBreak > 0 && dmgRes.nextAlive && !dmgRes.blockedByInvincible) {
        actualShieldsBroken = Math.min(c.shields, shieldsToBreak);
        nextShields = Math.max(0, c.shields - shieldsToBreak);
        if (nextShields === 0) {
          nextBroken = true;
          nextBreakMs = battle.breakDurationMs ?? BREAK_DURATION_MS;
          nextAtb = 0;
          triggeredBreak = true;
        }
      }

      return {
        ...c,
        hp: dmgRes.nextHp,
        alive: dmgRes.nextAlive,
        revealedWeaknessIds: Array.from(revealedSet),
        shields: nextShields,
        isBroken: nextBroken,
        breakRemainingMs: nextBreakMs,
        atb: nextAtb,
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
    value: `+${energyGain} 能量${unlockedSymbol ? ` · +${unlockedSymbol}` : ''}`,
    tone: 'energy',
  });
  if (clericMiniHeal) {
    floatingAdds.push({ targetId: actor.id, value: `+${miniHealAmt} 恩典`, tone: 'heal' });
  }

  let finalCombatants = combatants;
  if (triggeredBreak && battle.mode === 'solo' && battle.partySize === 1) {
    finalCombatants = combatants.map((c) => {
      if (c.id === actor.id && c.alive) {
        const recover = Math.round(c.maxHp * 0.15);
        floatingAdds.push({ targetId: c.id, value: `破防回氣 +${recover}`, tone: 'heal' });
        return { ...c, hp: Math.min(c.maxHp, c.hp + recover) };
      }
      return c;
    });
  }

  if (target) {
    floatingAdds.push({
      targetId: target.id,
      value: blockedByInvincible
        ? '聖城免疫!'
        : `-${wordDamageDealt}${hitWeakness ? ' 弱點!' : ''}`,
      tone: blockedByInvincible ? 'buff' : hitWeakness ? 'weak' : 'damage',
    });

    if (hitWeakness) {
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
  const logSummary = `${actor.name} 詠唱【${word.word}】(${catTag})：造成 ${wordDamageDealt} 傷害、能量 +${energyGain}${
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
    combatants: finalCombatants,
    poolsByCombatantId: nextPoolsByCombatantId,
    hintWordByCombatantId: nextHintWordByCombatantId,
    lastUnlockedByCombatantId: nextLastUnlockedByCombatantId,
    usedWords: [...battle.usedWords, word.word],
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

  const job = JOBS[actor.jobId];
  const skill = job.skills.find((s) => s.id === params.skillId);
  if (!skill) return battle;
  if (actor.energy < skill.energyCost) return battle;

  const isUltimate = skill.energyCost >= 8;
  const atkBuffMult = actor.buffs.atkUpMs > 0 ? 1.3 : 1.0;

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
  let totalSkillDamage = 0;
  let extraBreaks = 0;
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
          ? 1.45
          : skill.id === 'warrior_ultimate'
            ? 2.2
            : skill.id === 'thief_phantom'
              ? 2.05
              : 1.8
        : 1.0;
      const pvpSkillMult = battle.mode === 'pvp' ? 0.78 : 1.0;
      const rawDamage =
        actor.atk *
        skill.powerMultiplier *
        atkBuffMult *
        breakMult *
        pvpSkillMult *
        (0.95 + Math.random() * 0.1);
      const dmgRes = applyDamageWithShield(enemy, rawDamage);
      totalSkillDamage += dmgRes.hpDamage;

      let nextShields = enemy.shields;
      let nextBroken = enemy.isBroken;
      let nextBreakMs = enemy.breakRemainingMs;
      let nextAtb = enemy.atb;
      let nextRevealed = enemy.revealedWeaknessIds;
      let nextAtkDownMs = enemy.buffs.atkDownMs;
      let nextVulnMs = enemy.buffs.vulnMs;

      if (skill.kind === 'analyze') {
        nextRevealed = enemy.weaknesses.map((w) => w.id);
        nextVulnMs = Math.max(nextVulnMs, 12_000);
        floatingAdds.push({ targetId: enemy.id, value: '弱點看破 +20%!', tone: 'buff' });
      }

      if (skill.id === 'hunter_snare') {
        nextAtb = Math.max(0, nextAtb - 35);
        floatingAdds.push({ targetId: enemy.id, value: '行動擊退!', tone: 'buff' });
      } else if (skill.id === 'thief_pilfer') {
        nextAtb = Math.max(0, nextAtb - 20);
        nextAtkDownMs = Math.max(nextAtkDownMs, 15_000);
        floatingAdds.push({ targetId: enemy.id, value: '降攻＆緩速', tone: 'buff' });
      }

      if (!enemy.isBroken && totalBreakPower > 0 && dmgRes.nextAlive && !dmgRes.blockedByInvincible) {
        nextShields = Math.max(0, enemy.shields - totalBreakPower);
        if (nextShields === 0) {
          nextBroken = true;
          nextBreakMs = battle.breakDurationMs ?? BREAK_DURATION_MS;
          nextAtb = 0;
          triggeredBreak = true;
          extraBreaks += 1;
        }
      }

      combatants = combatants.map((c) =>
        c.id === enemy.id
          ? {
              ...c,
              hp: dmgRes.nextHp,
              alive: dmgRes.nextAlive,
              shields: nextShields,
              isBroken: nextBroken,
              breakRemainingMs: nextBreakMs,
              atb: nextAtb,
              revealedWeaknessIds: nextRevealed,
              buffs: {
                ...c.buffs,
                shieldHp: dmgRes.nextShieldHp,
                atkDownMs: nextAtkDownMs,
                vulnMs: nextVulnMs,
              },
            }
          : c,
      );

      floatingAdds.push({
        targetId: enemy.id,
        value: dmgRes.blockedByInvincible
          ? '聖城免疫!'
          : `-${dmgRes.hpDamage}${enemy.isBroken ? ' BREAK!' : ''}`,
        tone: dmgRes.blockedByInvincible ? 'buff' : enemy.isBroken ? 'break' : 'damage',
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
          const recover = Math.round(c.maxHp * 0.15);
          floatingAdds.push({ targetId: c.id, value: `破防回氣 +${recover}`, tone: 'heal' });
          return { ...c, hp: Math.min(c.maxHp, c.hp + recover) };
        }
        return c;
      });
    }

    // Secondary bonus effects on hybrid attack skills
    if (skill.id === 'cleric_smite' && totalSkillDamage > 0) {
      const healVal =
        battle.mode === 'pvp'
          ? Math.max(18, Math.round(totalSkillDamage * 0.2))
          : Math.max(32, Math.round(totalSkillDamage * 0.3));
      combatants = combatants.map((c) => {
        if (c.alive && c.team === actor.team) {
          floatingAdds.push({ targetId: c.id, value: `+${healVal} HP`, tone: 'heal' });
          return { ...c, hp: Math.min(c.maxHp, c.hp + healVal) };
        }
        return c;
      });
    } else if (skill.id === 'bard_finale') {
      const healVal = 52;
      combatants = combatants.map((c) => {
        if (c.alive && c.team === actor.team) {
          floatingAdds.push({ targetId: c.id, value: `增傷 & +${healVal}`, tone: 'buff' });
          return {
            ...c,
            hp: Math.min(c.maxHp, c.hp + healVal),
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
    const pvpHealMult = battle.mode === 'pvp' ? 0.75 : 1.0;
    const healAmount = Math.round(actor.atk * 2.55 * skill.powerMultiplier * pvpHealMult);
    for (const ally of allies) {
      targetIds.push(ally.id);
      floatingAdds.push({ targetId: ally.id, value: `+${healAmount} HP`, tone: 'heal' });
    }
    combatants = combatants.map((c) =>
      c.alive && c.team === actor.team
        ? { ...c, hp: Math.min(c.maxHp, c.hp + healAmount) }
        : c,
    );
    logs = appendLog(
      logs,
      elapsedSec,
      `${actor.name} 施放【${skill.name}】為全隊回復 ${healAmount} HP！`,
      'emerald',
    );
  } else if (skill.kind === 'shield') {
    const isHolyCity = skill.id === 'cleric_aegis';
    if (isHolyCity) {
      // 遙遠的聖城：PvE 維持全隊大回血 + 20 秒無敵；PvP 競技場平衡為 5 秒無敵與適度回血
      const isPvp = battle.mode === 'pvp';
      const invincMs = isPvp ? 5_000 : 20_000;
      const invincSec = Math.round(invincMs / 1000);
      const healVal = Math.round(actor.atk * (isPvp ? 1.55 : 2.8));
      for (const ally of allies) {
        targetIds.push(ally.id);
        floatingAdds.push({
          targetId: ally.id,
          value: `+${healVal} & 無敵${invincSec}s!`,
          tone: 'buff',
        });
      }
      combatants = combatants.map((c) =>
        c.alive && c.team === actor.team
          ? {
              ...c,
              hp: Math.min(c.maxHp, c.hp + healVal),
              buffs: {
                ...c.buffs,
                invincibleMs: Math.max(c.buffs.invincibleMs, invincMs),
              },
            }
          : c,
      );
      logs = appendLog(
        logs,
        elapsedSec,
        isPvp
          ? `${actor.name} 施放【遙遠的聖城】為全隊回復 ${healVal} HP，並展開 ${invincSec} 秒無敵聖光護盾（競技平衡）！`
          : `${actor.name} 施放【遙遠的聖城】為全隊回復 ${healVal} HP，並展開 20 秒無敵聖光護盾！`,
        'gold',
      );
    } else {
      // 鋼鐵聖壁
      const shieldVal = 95;
      const guardDuration = 10_000;
      for (const ally of allies) {
        targetIds.push(ally.id);
        floatingAdds.push({
          targetId: ally.id,
          value: `聖壁 +${shieldVal}`,
          tone: 'buff',
        });
      }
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
        floatingAdds.push({ targetId: ally.id, value: '攻UP＆弱點+1能', tone: 'buff' });
      }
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
        `${actor.name} 展開【${skill.name}】，全隊獲得 15 秒攻擊提升與弱點詞額外 +1 能量！`,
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
        // 單人模式：避免自我無限循環，改為音波打擊 + 自身回血 + 12 秒增傷
        const soloHeal = 80;
        const soloTarget = getDefaultEnemyTarget({ ...battle, combatants }, actor, params.targetId);
        let sonicDmg = 0;
        targetIds.push(actor.id);
        floatingAdds.push({ targetId: actor.id, value: `+${soloHeal} & 攻UP`, tone: 'heal' });
        combatants = combatants.map((c) => {
          if (c.id === actor.id) {
            return {
              ...c,
              hp: Math.min(c.maxHp, c.hp + soloHeal),
              buffs: { ...c.buffs, atkUpMs: Math.max(c.buffs.atkUpMs, 12_000) },
            };
          }
          if (soloTarget && c.id === soloTarget.id) {
            const breakMult = c.isBroken ? 1.6 : 1.0;
            const pvpSoloMult = battle.mode === 'pvp' ? 0.78 : 1.0;
            const res = applyDamageWithShield(
              c,
              actor.atk * 1.35 * atkBuffMult * breakMult * pvpSoloMult * (0.95 + Math.random() * 0.1),
            );
            sonicDmg = res.hpDamage;
            totalSkillDamage += res.hpDamage;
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
        logs = appendLog(
          logs,
          elapsedSec,
          `${actor.name} 獨唱【${skill.name}】，以音波造成 ${sonicDmg} 傷害，回復 ${soloHeal} HP 並獲得 12 秒增傷！`,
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

  const anim: ActionAnimation = {
    id: nextId('anim'),
    actorId: actor.id,
    actorName: actor.name,
    targetIds,
    skillId: skill.id,
    skillName: skill.name,
    isAoe: skill.targetType === 'all_enemies' || skill.targetType === 'all_allies',
    isUltimate,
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

  return {
    ...battle,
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

function executeBossAtbAttack(battle: BattleState, boss: Combatant, now: number): BattleState {
  const stageBoss = STAGES[battle.stageId].boss;
  const scaling = getBossPartyScaling(battle.partySize);
  const intentPool = battle.bossPhase === 2 ? stageBoss.phase2Intents : stageBoss.phase1Intents;
  const intent: BossIntent = boss.nextIntent ?? intentPool[0];
  const nextIntent = pickWeightedBossIntent(intentPool, scaling.aoeIntentWeight);

  const livingHeroes = battle.combatants.filter((c) => c.alive && c.team === 'party');
  if (livingHeroes.length === 0) return evaluateBattleEnd(battle);

  const targets =
    intent.target === 'all'
      ? livingHeroes
      : [livingHeroes[Math.floor(Math.random() * livingHeroes.length)]];

  const atkDebuff = boss.buffs.atkDownMs > 0 ? 0.72 : 1.0;
  const floatingAdds: Omit<FloatingEvent, 'id' | 'timestamp'>[] = [];
  let totalDealt = 0;

  const combatants = battle.combatants.map((c) => {
    if (c.id === boss.id) {
      return {
        ...c,
        atb: 0,
        nextIntent,
      };
    }
    const isHit = targets.some((t) => t.id === c.id);
    if (!isHit) return c;

    const rawDmg = boss.atk * intent.powerMultiplier * atkDebuff * (0.92 + Math.random() * 0.16);
    const res = applyDamageWithShield(c, rawDmg);
    totalDealt += res.hpDamage;
    floatingAdds.push({
      targetId: c.id,
      value: res.blockedByInvincible ? '聖城免疫!' : res.hpDamage > 0 ? `-${res.hpDamage}` : '格擋!',
      tone: res.hpDamage > 0 ? 'damage' : 'buff',
    });

    return {
      ...c,
      hp: res.nextHp,
      alive: res.nextAlive,
      buffs: {
        ...c.buffs,
        shieldHp: res.nextShieldHp,
      },
    };
  });

  const anim: ActionAnimation = {
    id: nextId('anim'),
    actorId: boss.id,
    actorName: boss.name,
    targetIds: targets.map((t) => t.id),
    skillId: `boss_${boss.monsterKey ?? 'generic'}_${intent.target}`,
    skillName: intent.name,
    isAoe: intent.target === 'all',
    isUltimate: Boolean(intent.phase2Only),
    triggeredBreak: false,
    hitWeakness: false,
    timestamp: now,
  };

  const nextBattle: BattleState = {
    ...battle,
    combatants,
    lastAnimation: anim,
    recentFloatingEvents: pushFloatingEvents(battle.recentFloatingEvents, floatingAdds, now),
    logs: appendLog(
      battle.logs,
      getElapsedSec(battle),
      totalDealt > 0
        ? `${boss.name} 發動【${intent.name}】，對旅人造成共 ${totalDealt} 點傷害！`
        : `${boss.name} 發動【${intent.name}】，但被聖光護盾完全擋下！`,
      totalDealt > 0 ? 'crimson' : 'gold',
    ),
  };

  return evaluateBattleEnd(nextBattle);
}

export function toggleBattlePause(battle: BattleState, actorName: string): BattleState {
  if (battle.status !== 'ongoing' || battle.mode === 'pvp') return battle;
  const nextPaused = !battle.paused;
  return {
    ...battle,
    paused: nextPaused,
    pausedBy: nextPaused ? actorName : null,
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
export function advanceBattleTick(battle: BattleState, deltaMs: number): BattleState {
  if (battle.status !== 'ongoing' || battle.paused) return battle;
  const now = Date.now();
  const nextTimeRemainingMs = Math.max(0, battle.timeRemainingMs - deltaMs);

  let bossToAttack: Combatant | null = null;
  let logs = battle.logs;
  let floatingAdds: Omit<FloatingEvent, 'id' | 'timestamp'>[] = [];
  const elapsedSec = Math.max(0, Math.round((battle.durationMs - nextTimeRemainingMs) / 1000));

  const stageBoss = STAGES[battle.stageId].boss;

  const combatants = battle.combatants.map((c) => {
    if (!c.alive) return c;

    const nextRedrawCd = Math.max(0, c.redrawCooldownMs - deltaMs);
    const nextBuffs = {
      ...c.buffs,
      atkUpMs: Math.max(0, c.buffs.atkUpMs - deltaMs),
      atkDownMs: Math.max(0, c.buffs.atkDownMs - deltaMs),
      hasteMs: Math.max(0, c.buffs.hasteMs - deltaMs),
      guardMs: Math.max(0, c.buffs.guardMs - deltaMs),
      invincibleMs: Math.max(0, c.buffs.invincibleMs - deltaMs),
      vulnMs: Math.max(0, c.buffs.vulnMs - deltaMs),
    };

    // Handle BREAK stun countdown & recovery
    if (c.isBroken) {
      const nextBreakMs = Math.max(0, c.breakRemainingMs - deltaMs);
      if (nextBreakMs === 0) {
        floatingAdds.push({ targetId: c.id, value: '護盾重鑄', tone: 'buff' });
        logs = appendLog(logs, elapsedSec, `${c.name} 從破防中恢復並重鑄了護盾！`, 'neutral');
        return {
          ...c,
          isBroken: false,
          breakRemainingMs: 0,
          shields: c.maxShields,
          atb: c.isMonster ? Math.max(c.atb, getBossRecoveryAtb(battle.partySize)) : c.atb,
          redrawCooldownMs: nextRedrawCd,
          buffs: nextBuffs,
        };
      }
      return {
        ...c,
        breakRemainingMs: nextBreakMs,
        redrawCooldownMs: nextRedrawCd,
        buffs: nextBuffs,
      };
    }

    // Advance Boss ATB gauge (scaled by party size & Phase 2 enrage speed)
    if (c.isMonster) {
      const scaling = getBossPartyScaling(battle.partySize);
      const phaseMult = battle.bossPhase === 2 ? scaling.phase2AtbMultiplier : 1.0;
      const slowMult = nextBuffs.atkDownMs > 0 ? 0.85 : 1.0;
      const atbGain =
        stageBoss.atbRatePerSec * scaling.atbSpeedMultiplier * phaseMult * slowMult * (deltaMs / 1000);
      const nextAtb = Math.min(100, c.atb + atbGain);
      const updated: Combatant = {
        ...c,
        atb: nextAtb,
        redrawCooldownMs: nextRedrawCd,
        buffs: nextBuffs,
      };
      if (nextAtb >= 100) {
        bossToAttack = updated;
      }
      return updated;
    }

    return {
      ...c,
      redrawCooldownMs: nextRedrawCd,
      buffs: nextBuffs,
    };
  });

  const phaseBanner =
    battle.phaseBanner && now - battle.phaseBanner.timestamp < 3600 ? battle.phaseBanner : null;

  let nextBattle: BattleState = {
    ...battle,
    timeRemainingMs: nextTimeRemainingMs,
    phaseBanner,
    combatants,
    logs,
    recentFloatingEvents:
      floatingAdds.length > 0
        ? pushFloatingEvents(battle.recentFloatingEvents, floatingAdds, now)
        : battle.recentFloatingEvents.filter((e) => now - e.timestamp < 2000),
  };

  if (bossToAttack) {
    nextBattle = executeBossAtbAttack(nextBattle, bossToAttack, now);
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
        180,
        '3 分鐘限時已到，未能擊倒首領，討伐失敗！',
        'crimson',
      ),
    };
  }

  return nextBattle;
}

/**
 * Real-time Computer Bot helper: finds a valid unused word from the bot's own expanding pool.
 */
export function pickBotWordToSubmit(battle: BattleState, botId: string): SubmitWordParams | null {
  const bot = battle.combatants.find((c) => c.id === botId);
  if (!bot || !bot.alive) return null;

  const pool = battle.poolsByCombatantId[botId] ?? [];
  const formable = findCuratedFormableWords(pool, battle.dictSettings, battle.usedWords, 0);
  if (formable.length === 0) return null;

  const target = getDefaultEnemyTarget(battle, bot);
  if (!target) return null;

  const weakWords = formable.filter((w) => getHitWeaknesses(w, target.weaknesses).length > 0);
  const chosen = weakWords[0] ?? formable[0];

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
  const bot = battle.combatants.find((c) => c.id === botId);
  if (!bot || !bot.alive || !bot.jobId) return null;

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
    (allies.some((a) => a.hp / a.maxHp < 0.82) || (allies.length >= 2 && battle.bossPhase === 2))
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
