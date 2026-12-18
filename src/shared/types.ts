import type { TravelerTitleId } from './achievements.ts';
import type { StageAtmosphereState } from './atmosphere.ts';

export type JobId = 'warrior' | 'scholar' | 'cleric' | 'hunter' | 'thief' | 'bard';

export type WordCategory = 'general' | 'bible' | 'idiom';

export interface DictionarySettings {
  general: boolean;
  bible: boolean;
  idiom: boolean;
}

export type GameMode = 'solo' | 'coop' | 'pvp';

export type LambStageId = 'ancient_forest' | 'ember_ruins' | 'astral_sanctum';

export type StageId = LambStageId | 'babel_abyss';

export type TeamSide = 'party' | 'enemy' | 'red' | 'blue';

export type WeaknessKind = 'category' | 'initial' | 'length' | 'theme';

export interface Weakness {
  id: string;
  kind: WeaknessKind;
  /**
   * For category: 'general'|'bible'|'idiom'
   * For initial: 'ㄓ'|'ㄕ'|...
   * For length: '3' or '4'
   * For theme (official MOE radical): 'fire_light' (火部) | 'water_ice' (水部) | 'heart_love' (心部) | 'voice_word' (言部)
   */
  value: string;
  label: string;
  shortLabel: string;
  /** Optional concise gameplay hint + examples shown when player inspects the weakness chip */
  hintExample?: string;
}

export interface ZhuyinTile {
  id: string;
  symbol: string;
  kind: 'initial' | 'medial' | 'final' | 'wildcard';
  revealedHint?: boolean;
}

export interface WordEntry {
  word: string;
  category: WordCategory;
  /** Tone-free syllables, e.g. ['ㄍㄨㄤ', 'ㄇㄧㄥ'] */
  syllables: string[];
  /** Atomic Zhuyin symbols needed (initials, medials, finals) */
  tiles: string[];
  basePower: number;
  meaning: string;
  bibleRef?: string;
  bibleSnippet?: string;
  isBible?: boolean;
  isIdiom?: boolean;
}

export interface CharZhuyinCheck {
  ch: string;
  pron: string;
  ok: boolean;
  missing: string[];
  usedWildcard?: boolean;
}

export interface WordVerificationResult {
  word: string;
  valid: boolean;
  category: WordCategory;
  isBible: boolean;
  isIdiom: boolean;
  syllables: string[];
  usedSymbols: string[];
  basePower: number;
  dictStatus: 'found' | 'not_found' | 'offline';
  dictDef: string;
  bibleStatus: 'found' | 'not_found' | 'offline';
  bibleCount: number;
  bibleRef: string;
  bibleSnippet: string;
  charChecks: CharZhuyinCheck[];
  missingSymbolCount: number;
  wildcardAllowance: number;
  errors: string[];
}

export type SkillTargetType = 'single_enemy' | 'all_enemies' | 'single_ally' | 'all_allies' | 'self';

export interface JobSkill {
  id: string;
  name: string;
  description: string;
  targetType: SkillTargetType;
  energyCost: number;
  powerMultiplier: number;
  bonusBreak: number;
  hitCount?: number;
  kind: 'attack' | 'heal' | 'shield' | 'buff' | 'disrupt' | 'analyze' | 'unlock_symbol';
}

export interface JobDefinition {
  id: JobId;
  name: string;
  englishName: string;
  title: string;
  roleSummary: string;
  wordBonusSummary: string;
  accentHex: string;
  maxHp: number;
  atk: number;
  skills: JobSkill[];
}

export interface BossIntent {
  name: string;
  target: 'single' | 'all';
  powerMultiplier: number;
  phase2Only?: boolean;
  phase3Only?: boolean;
}

export interface BossPartyScaling {
  partySize: 1 | 2 | 3 | 4;
  tierLabel: string;
  hpMultiplier: number;
  atkMultiplier: number;
  atbSpeedMultiplier: number;
  phase2AtbMultiplier: number;
  shieldBonus: number;
  phase2ShieldBonus: number;
  breakDurationMs: number;
  aoeIntentWeight: number;
  summary: string;
}

export interface CombatantBuffs {
  atkUpMs: number;
  atkDownMs: number;
  hasteMs: number;
  guardMs: number;
  invincibleMs: number;
  vulnMs: number;
  shieldHp: number;
  poisonMs?: number;
  poisonTickAccumMs?: number;
  poisonDmgPerTick?: number;
  burnMs?: number;
  burnTickAccumMs?: number;
  burnDmgPerTick?: number;
}

export type CreativeAwardTone = 'gold' | 'hype' | 'funny' | 'roast';

export interface CombatantRadarScores {
  offense: number;
  breakControl: number;
  sustain: number;
  support: number;
  lexicon: number;
}

export interface CombatantWordMix {
  general: number;
  idiom: number;
  bible: number;
}

export interface CombatantBattleStats {
  damageDealt: number;
  healingDone: number;
  shieldGranted: number;
  shieldsBroken: number;
  breaksTriggered: number;
  weaknessHits: number;
  skillsCast: number;
  partySupportCount: number;
  highestSingleHit: number;
  bestWord?: string;
  bestWordDamage?: number;
  bibleWordsCount?: number;
  idiomWordsCount?: number;
  generalWordsCount?: number;
  ultimatesCast?: number;
  damageTaken?: number;
  /** Battle elapsed ms when this combatant last cast a word or skill */
  lastActionElapsedMs?: number;
  /** Longest continuous idle stretch in ms during battle */
  longestIdleMs?: number;
  /** True if this combatant delivered the final lethal blow */
  landedKillingBlow?: boolean;
}

export interface CombatantRankingRow {
  combatantId: string;
  name: string;
  titleId?: TravelerTitleId;
  jobId?: JobId;
  team: TeamSide;
  isBot: boolean;
  isMvp: boolean;
  mvpScore: number;
  damageSharePct: number;
  wordsSubmitted: number;
  stats: CombatantBattleStats;
  /** 0-100 normalized 5-axis radar values */
  radar: CombatantRadarScores;
  /** Breakdown of cast words by dictionary category */
  wordMix: CombatantWordMix;
  /** Finalized longest idle stretch in seconds (including tail idle) */
  longestIdleSec: number;
  /** Personalized humorous / creative post-battle award title */
  awardTitle: string;
  /** Short witty flavor text / roast explaining why they earned it */
  awardQuip: string;
  /** Visual accent tone for the award card */
  awardTone: CreativeAwardTone;
  /** Short category stamp (e.g. '本場槽點', '手速怪獸', '全場大腿') */
  awardTag: string;
}

export interface BattleMvpSummary {
  combatantId: string;
  name: string;
  titleId?: TravelerTitleId;
  jobId?: JobId;
  team: TeamSide;
  isBot: boolean;
  mvpBadge: string;
  mvpScore: number;
  primaryReason: string;
  reasonHighlights: string[];
  damageSharePct: number;
  wordsSubmitted: number;
  stats: CombatantBattleStats;
  rankings: CombatantRankingRow[];
}

export interface Combatant {
  id: string;
  playerId: string | null;
  name: string;
  titleId?: TravelerTitleId;
  isBot: boolean;
  isMonster: boolean;
  jobId?: JobId;
  monsterKey?: string;
  team: TeamSide;
  hp: number;
  maxHp: number;
  atk: number;
  /** Real-time integer Energy gauge (0-10) charged by submitting words; spent to cast Job Skills */
  energy: number;
  maxEnergy: number;
  /** Boss ATB action gauge (0-100); fires boss attack when reaching 100 */
  atb: number;
  /** Current telegraphed next Boss attack */
  nextIntent?: BossIntent;
  shields: number;
  maxShields: number;
  weaknesses: Weakness[];
  revealedWeaknessIds: string[];
  isBroken: boolean;
  breakRemainingMs: number;
  redrawCooldownMs: number;
  wordsSubmittedCount: number;
  stats: CombatantBattleStats;
  buffs: CombatantBuffs;
  lastCastWord?: string;
  lastCastCategory?: WordCategory;
  alive: boolean;
}

export interface FloatingEvent {
  id: string;
  targetId: string;
  value: string;
  tone: 'damage' | 'crit' | 'weak' | 'break' | 'heal' | 'buff' | 'debuff' | 'poison' | 'burn' | 'energy' | 'miss';
  timestamp: number;
}

export interface ActionAnimation {
  id: string;
  actorId: string;
  actorName: string;
  targetIds: string[];
  skillId?: string;
  skillName: string;
  isAoe?: boolean;
  word?: string;
  wordCategory?: WordCategory;
  wordMeaning?: string;
  bibleRef?: string;
  bibleSnippet?: string;
  isBibleAndIdiom?: boolean;
  isUltimate?: boolean;
  isCrit?: boolean;
  triggeredBreak: boolean;
  hitWeakness: boolean;
  passiveTriggered?: string;
  timestamp: number;
}

export interface WordSubmitFeedback {
  id: string;
  ok: boolean;
  actorId: string;
  actorName: string;
  targetId?: string;
  word: string;
  category?: WordCategory;
  message: string;
  damage?: number;
  isCrit?: boolean;
  energyGain: number;
  unlockedSymbol: string | null;
  hitWeakness: boolean;
  shieldsBroken: number;
  triggeredBreak: boolean;
  dictDef?: string;
  bibleRef?: string;
  bibleSnippet?: string;
  isBibleAndIdiom?: boolean;
  passiveNote?: string;
  timestamp: number;
}

export interface BattleLogEntry {
  id: string;
  elapsedSec: number;
  text: string;
  accent?: 'gold' | 'crimson' | 'emerald' | 'sky' | 'neutral';
}

export interface CastRecord {
  actorName: string;
  word: string;
  category: WordCategory;
  damage?: number;
  energyGain: number;
  hitWeakness: boolean;
  bibleRef?: string;
  meaning?: string;
}

export type AstralDecreeKind = 'long_word' | 'bible_trial' | 'silence_symbol';

export interface HeatedTileEntry {
  symbol: string;
  /** Remaining ms before this overheated tile explodes and deals self-burn damage */
  remainingMs: number;
  maxMs: number;
}

export interface BossMechanicState {
  // ===== Stage 1 (幽暗古林・苔蘚古樹王): Phase 2 古木再生 =====
  regenCooldownMs?: number;
  regenChannelMs?: number;
  regenChannelMaxMs?: number;
  regenTickAccumMs?: number;

  // ===== Stage 2 (灰燼遺跡・熾焰石像龍): 焚城龍息蓄力 + 過熱熔岩注音 =====
  breathCooldownMs?: number;
  breathChargeMs?: number;
  breathChargeMaxMs?: number;
  lavaCooldownMs?: number;
  heatedTilesByCombatantId?: Record<string, HeatedTileEntry[]>;
  lastLavaExplodedEvent?: {
    symbolsByCombatantId: Record<string, string[]>;
    timestamp: number;
  } | null;

  // ===== Stage 3 (星辰聖殿・星界律法巨像): Phase 1 星界律法 / Phase 2 每 20 秒吸收注音 =====
  activeDecree?: AstralDecreeKind | null;
  decreeRemainingMs?: number;
  decreeMaxMs?: number;
  silencedSymbol?: string | null;
  absorbCooldownMs?: number;
  absorbIntervalMs?: number;
  lastAbsorbedEvent?: {
    symbolsByCombatantId: Record<string, string>;
    summaryText: string;
    timestamp: number;
  } | null;
  absorbedCountByCombatantId?: Record<string, number>;

  // ===== Stage 4 (深淵終章・沉默巴別深淵): 三階段終末脈衝 + 牧者共鳴 =====
  abyssVoidPulseMs?: number;
  abyssVoidPulseIntervalMs?: number;
  lambResonanceActive?: boolean;
}

export interface ReviveChannelState {
  /** Fallen teammate combatant ID -> accumulated revive progress in ms (0..8000) */
  progressMsByTargetId: Record<string, number>;
  /** Alive rescuer combatant ID -> fallen teammate combatant ID currently being held */
  activeRescuerToTarget: Record<string, string>;
}

export interface BattleState {
  id: string;
  mode: GameMode;
  stageId: StageId;
  dictSettings: DictionarySettings;
  /** Number of party members scaling this raid (1-4) */
  partySize: number;
  /** Scaled Boss BREAK stun window duration in ms (10s solo -> 8.5s 4-player raid) */
  breakDurationMs: number;
  /** Total match duration in ms (180_000 = 3 minutes) */
  durationMs: number;
  /** Remaining match countdown in ms */
  timeRemainingMs: number;
  /** Total pre-battle cinematic entrance + 3-2-1 countdown duration in ms */
  introDurationMs?: number;
  /** Remaining pre-battle intro countdown in ms; while > 0 the battle clock, Boss ATB & bots stay paused */
  introRemainingMs?: number;
  /** Boss phase: 1 -> 2 (enraged) -> 3 (Abyss final desperation + Shepherd's Resonance) */
  bossPhase: 1 | 2 | 3;
  /** Temporary dramatic banner when Boss enters a new phase */
  phaseBanner: { text: string; timestamp: number } | null;
  /** Stage-specific Boss signature mechanic state (synced in Solo & Multiplayer) */
  bossMechanic?: BossMechanicState;
  /** Hold-to-revive teammate channeling state (Solo/Co-op/PvP) */
  reviveState?: ReviveChannelState;
  /** Dynamic stage weather & day-night lighting state (active in adventure stages) */
  atmosphere?: StageAtmosphereState;
  combatants: Combatant[];
  /** Private expanding atomic Zhuyin pool per hero combatant ID. Server strips other players' pools! */
  poolsByCombatantId: Record<string, ZhuyinTile[]>;
  /** Server-side hint seed word for reference */
  hintWordByCombatantId: Record<string, string>;
  /** Most recently unlocked Zhuyin symbol per hero for glowing NEW indicator */
  lastUnlockedByCombatantId: Record<string, { symbol: string; timestamp: number } | null>;
  /** Words already submitted in this battle (prevents repeating same word) */
  usedWords: string[];
  /** Per-combatant record of words already spelled in this battle */
  spelledWordsByCombatantId?: Record<string, string[]>;
  paused: boolean;
  pausedBy?: string | null;
  status: 'ongoing' | 'victory' | 'defeat';
  endReason?: 'boss_defeated' | 'party_wiped' | 'time_up' | 'pvp_ko' | 'pvp_time_decision';
  winnerTeam?: TeamSide;
  logs: BattleLogEntry[];
  lastAnimation: ActionAnimation | null;
  lastWordEvent: WordSubmitFeedback | null;
  recentFloatingEvents: FloatingEvent[];
  totalBreaks: number;
  totalDamageDealt: number;
  castHistory: CastRecord[];
  /** Rescued Lamb companions assisting the party in real-time Solo/Co-op battles */
  lambPets?: BattleLambPetState[];
  /** Live multiplayer SOS, tactical callout & teammate praise pings (bounded, short-lived) */
  recentPings?: BattlePing[];
  /** Live multiplayer automatic Team Synergy Chain window & latest triggered combo per team */
  teamSynergyByTeam?: Record<string, TeamSynergyState>;
}

export interface TeamSynergyEvent {
  id: string;
  team: TeamSide;
  chainCount: number;
  actorId: string;
  actorName: string;
  partnerId: string;
  partnerName: string;
  prevWord: string;
  word: string;
  title: string;
  bonusDamage: number;
  bonusShieldBreak: number;
  partyHeal: number;
  partyEnergy: number;
  timestamp: number;
}

export interface TeamSynergyState {
  team: TeamSide;
  chainCount: number;
  lastActorId: string;
  lastActorName: string;
  lastWord: string;
  lastCategory: WordCategory;
  partnerNames: string[];
  expiresAt: number;
  windowMs: number;
  lastTrigger?: TeamSynergyEvent;
}

export type BattlePingKind =
  | 'sos_revive'
  | 'need_heal'
  | 'focus_break'
  | 'ult_ready'
  | 'praise_nice'
  | 'praise_carry'
  | 'praise_thanks';

export interface BattlePing {
  id: string;
  actorId: string;
  actorName: string;
  team: TeamSide;
  kind: BattlePingKind;
  targetId?: string;
  targetName?: string;
  timestamp: number;
}

export type LambSkillId =
  | 'heal_nuzzle'
  | 'revive_helper'
  | 'word_hint'
  | 'shield_bonk';

export interface EquippedLambPet {
  lambId: LambStageId;
  skillId: LambSkillId;
}

export interface BattleLambPetHint {
  targetCombatantId: string;
  targetName: string;
  firstChar: string;
  wordLength: number;
  isBible?: boolean;
  hitsWeakness?: boolean;
  expiresAt: number;
}

export interface BattleLambBonkEvent {
  id: string;
  outcome: 'shave' | 'break' | 'extend';
  damage: number;
  shieldsAfter: number;
  targetId: string;
  timestamp: number;
}

export interface BattleLambPetState {
  id: string;
  lambId: LambStageId;
  name: string;
  skillId: LambSkillId;
  team: TeamSide;
  cooldownMs: number;
  maxCooldownMs: number;
  actionState: 'idle' | 'running_to_ally' | 'reviving' | 'charging_boss' | 'cheering';
  targetCombatantId: string | null;
  actionTimerMs: number;
  activeHint?: BattleLambPetHint;
  lastHintedWord?: string;
  lastBonk?: BattleLambBonkEvent;
  speechText?: string;
  speechExpiresAt?: number;
  lastSpeechAt?: number;
}

export interface RoomSlot {
  id: string;
  playerId: string | null;
  name: string;
  titleId?: TravelerTitleId;
  isBot: boolean;
  jobId: JobId;
  team: 'party' | 'red' | 'blue';
  ready: boolean;
  connected: boolean;
}

export interface GameRoom {
  code: string;
  name: string;
  mode: 'coop' | 'pvp';
  stageId: StageId;
  dictSettings: DictionarySettings;
  hostPlayerId: string;
  slots: RoomSlot[];
  status: 'lobby' | 'battle' | 'finished';
}

export interface PublicRoomSummary {
  code: string;
  name: string;
  mode: 'coop' | 'pvp';
  stageId: StageId;
  dictSettings: DictionarySettings;
  playerCount: number;
  botCount: number;
  maxPlayers: number;
  status: 'lobby' | 'battle' | 'finished';
}

export type ClientWsMessage =
  | { type: 'client:hello'; playerId: string; name: string; titleId?: TravelerTitleId }
  | { type: 'room:list' }
  | {
      type: 'room:create';
      mode: 'coop' | 'pvp';
      stageId: StageId;
      dictSettings: DictionarySettings;
      jobId: JobId;
      roomName?: string;
    }
  | { type: 'room:join'; code: string; jobId?: JobId }
  | { type: 'room:leave' }
  | { type: 'room:select_job'; jobId: JobId }
  | { type: 'room:toggle_team'; team: 'red' | 'blue' }
  | { type: 'room:toggle_ready' }
  | {
      type: 'room:update_settings';
      stageId?: StageId;
      dictSettings?: DictionarySettings;
      mode?: 'coop' | 'pvp';
    }
  | { type: 'room:add_bot'; jobId?: JobId; team?: 'party' | 'red' | 'blue' }
  | { type: 'room:set_bot_job'; slotId: string; jobId: JobId }
  | { type: 'room:remove_bot'; slotId: string }
  | { type: 'room:start' }
  | { type: 'room:rematch' }
  | { type: 'room:next_stage' }
  | { type: 'room:return_lobby' }
  | { type: 'battle:redraw_pool' }
  | { type: 'battle:toggle_pause' }
  | {
      type: 'battle:submit_word';
      word: string;
      targetId?: string;
    }
  | {
      type: 'battle:cast_skill';
      skillId: string;
      targetId?: string;
    }
  | {
      type: 'battle:set_revive';
      targetId: string | null;
    }
  | {
      type: 'battle:ping';
      kind: BattlePingKind;
      targetId?: string;
    };

export type ServerWsMessage =
  | { type: 'server:welcome'; playerId: string; rooms: PublicRoomSummary[] }
  | { type: 'room:list_update'; rooms: PublicRoomSummary[] }
  | { type: 'room:state'; room: GameRoom }
  | { type: 'room:left' }
  | { type: 'battle:state'; battle: BattleState; myCombatantId: string | null }
  | { type: 'battle:word_feedback'; feedback: WordSubmitFeedback }
  | { type: 'server:error'; message: string };
