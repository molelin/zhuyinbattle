import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Heart,
  Lightbulb,
  LogOut,
  Megaphone,
  Music,
  Pause,
  Play,
  RotateCcw,
  Scale,
  Shield,
  Sparkles,
  Sprout,
  Swords,
  ThumbsUp,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  TRAVELER_TITLES,
  ZHUYIN_POOL_SKINS,
  getTitleDef,
  type AchievementDefinition,
  type PoolSkinId,
} from '../shared/achievements.ts';
import {
  computeBattleMvp,
  REVIVE_BASE_DURATION_MS,
  REVIVE_LAMB_SPEED_MULTIPLIER,
} from '../shared/battleEngine.ts';
import { getCategoryLabel } from '../shared/dictionary.ts';
import { JOBS, STAGES, getBossPartyScaling, getNextStage } from '../shared/jobs.ts';
import { isLambStageId, LAMB_SKILLS, LOST_LAMB_DEFS } from '../shared/lambPets.ts';
import type {
  BattlePingKind,
  BattleState,
  Combatant,
  TeamSynergyEvent,
  WordSubmitFeedback,
} from '../shared/types.ts';
import { curateHighlightWords } from '../utils/battleReportPoster.ts';
import { preloadChromaKeyedCombatVfx } from '../utils/chromaKeyVfx.ts';
import { preloadLambSprites } from '../utils/lambSprites.ts';
import { bgm } from '../utils/bgm.ts';
import { sound } from '../utils/sound.ts';
import { STAGE_BACKDROPS, STAGE_FALLBACK_GRADIENTS } from '../utils/stageAssets.ts';
import {
  StageCameraController,
  getUltimateCameraKind,
  triggerHaptic,
  type CameraImpulseKind,
} from '../utils/stageCamera.ts';
import {
  BattleStageVfx,
  deriveSkillVfx,
  deriveWordVfx,
  type ActiveSkillVfx,
  type ActiveWordVfx,
} from './BattleStageVfx.tsx';
import {
  UltimateCutInOverlay,
  type ActiveUltimateCutInEntry,
} from './UltimateCutInOverlay.tsx';
import {
  BossUltimateCutInOverlay,
  type ActiveBossUltimateCutIn,
} from './BossUltimateCutInOverlay.tsx';
import {
  BOSS_PHASE_EVOLUTION_BY_STAGE,
  isBossSignatureUltimateSkill,
} from '../utils/bossAwakenedSprites.ts';
import {
  BossBreakAmbientOverlay,
  StatusIconBadge,
  UnitHitReactionOverlay,
  UnitStatusBurstOverlay,
  type HitReactionKind,
  type HitReactionState,
  type UnitStatusBurst,
  type UnitStatusBurstKind,
} from './HitReactionEffects.tsx';
import {
  isAbyssUnlocked,
  loadRescuedLambs,
  recordBossPhaseEncounter,
  recordBossVictory,
  type RescuedLambProgress,
} from '../utils/storage.ts';
import {
  LOST_LAMBS,
  LostLambPixelSprite,
  LostLambRescueModal,
} from './LostLambRescueModal.tsx';
import {
  LAMB_PET_QUOTES,
  LambCastInteractionVfx,
  LambPixelEmoteBubble,
  resolveLambExpression,
} from './LambEmotionOverlay.tsx';
import { MvpVictorySpotlight } from './MvpVictorySpotlight.tsx';
import {
  HeroPixelSprite,
  MonsterPixelSprite,
  getBossFormLabel,
  preloadHitSprites,
} from './PixelSprites.tsx';
import { StageAtmosphereHud, StageAtmosphereOverlay } from './StageAtmosphereLayer.tsx';
import { ZhuyinPoolPanel } from './ZhuyinPoolPanel.tsx';
import { AstralDevourSiphonVfx } from './AstralDevourSiphonVfx.tsx';
import { BattleStageCanvasVfx, type StageCanvasBurst } from './BattleStageCanvasVfx.tsx';
import { WordComboMeter } from './WordComboMeter.tsx';
import {
  WordFlightTrailVfx,
  type WordFlightLaunchRequest,
} from './WordFlightTrailVfx.tsx';
import { BattleIntroOverlay } from './BattleIntroOverlay.tsx';

interface BattleArenaProps {
  battle: BattleState;
  myCombatantId: string | null;
  wordFeedback: WordSubmitFeedback | null;
  serverError?: string | null;
  onClearServerError?: () => void;
  isHost: boolean;
  submittingWord?: boolean;
  onSubmitWord: (word: string, targetId?: string) => void;
  onCastSkill: (params: { skillId: string; targetId?: string }) => void;
  onTogglePause: () => void;
  onSkipIntro?: () => void;
  onRedrawPool?: () => void;
  onSetReviveTarget?: (targetId: string | null) => void;
  onSendPing?: (kind: BattlePingKind, targetId?: string) => void;
  onRematch?: () => void;
  onRestartOrLobby: () => void;
  onNextStage?: () => void;
  onExit: () => void;
  onOpenCompendium?: () => void;
  poolSkinId?: PoolSkinId;
  battleNewUnlocks?: AchievementDefinition[];
  onOpenAchievements?: (tab?: 'achievements' | 'titles' | 'skins') => void;
  bgmEnabled?: boolean;
  bgmTrackLabel?: string;
  onToggleBgm?: () => void;
  sfxMuted?: boolean;
  onToggleSfx?: () => void;
}

const isPraisePing = (kind: BattlePingKind): boolean =>
  kind === 'praise_nice' || kind === 'praise_carry' || kind === 'praise_thanks';

const getPraiseChimeVariant = (kind: BattlePingKind): 'nice' | 'carry' | 'thanks' => {
  if (kind === 'praise_carry') return 'carry';
  if (kind === 'praise_thanks') return 'thanks';
  return 'nice';
};

const BATTLE_PING_META: Record<
  BattlePingKind,
  {
    shortLabel: string;
    bubbleText: string;
    toneClass: string;
    btnClass: string;
  }
> = {
  sos_revive: {
    shortLabel: '求救復活',
    bubbleText: '快救我復活！',
    toneClass: 'bg-[#3b0d18]/95 border-[#fb7185] text-[#ffe4e6] shadow-[0_0_16px_rgba(244,63,94,0.55)]',
    btnClass: 'bg-[#33101a] border-[#fb7185]/80 text-[#fecdd3] hover:bg-[#471624]',
  },
  need_heal: {
    shortLabel: '求補血支援',
    bubbleText: '需要補血護盾！',
    toneClass: 'bg-[#0b2a20]/95 border-[#34d399] text-[#d1fae5] shadow-[0_0_16px_rgba(52,211,153,0.45)]',
    btnClass: 'bg-[#0f2920] border-[#34d399]/75 text-[#a7f3d0] hover:bg-[#163a2e]',
  },
  focus_break: {
    shortLabel: '集火破盾',
    bubbleText: '集火破盾！',
    toneClass: 'bg-[#2b1f09]/95 border-[#facc15] text-[#fef9c3] shadow-[0_0_16px_rgba(250,204,21,0.45)]',
    btnClass: 'bg-[#281e0c] border-[#facc15]/75 text-[#fef08a] hover:bg-[#3a2c12]',
  },
  ult_ready: {
    shortLabel: '準備開大',
    bubbleText: '奧義就緒！準備合體！',
    toneClass: 'bg-[#122238]/95 border-[#38bdf8] text-[#e0f2fe] shadow-[0_0_16px_rgba(56,189,248,0.45)]',
    btnClass: 'bg-[#132238] border-[#38bdf8]/75 text-[#bae6fd] hover:bg-[#1a314f]',
  },
  praise_nice: {
    shortLabel: '神拼字！',
    bubbleText: '神拼字太強啦！',
    toneClass: 'bg-[#2c2109]/95 border-[#facc15] text-[#fef08a] shadow-[0_0_18px_rgba(250,204,21,0.55)]',
    btnClass: 'bg-[#261d0b] border-[#facc15]/75 text-[#fef08a] hover:bg-[#382a10]',
  },
  praise_carry: {
    shortLabel: '大腿太猛！',
    bubbleText: '大腿太神啦！',
    toneClass: 'bg-[#1b1538]/95 border-[#c084fc] text-[#f3e8ff] shadow-[0_0_18px_rgba(192,132,252,0.55)]',
    btnClass: 'bg-[#1c1636] border-[#c084fc]/75 text-[#e9d5ff] hover:bg-[#2a2050]',
  },
  praise_thanks: {
    shortLabel: '感謝救援！',
    bubbleText: '感謝神救援！',
    toneClass: 'bg-[#0a2b22]/95 border-[#34d399] text-[#d1fae5] shadow-[0_0_18px_rgba(52,211,153,0.5)]',
    btnClass: 'bg-[#0e2920] border-[#34d399]/75 text-[#a7f3d0] hover:bg-[#163c30]',
  },
};

function formatTimer(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const BATTLE_TIPS_PVE = [
  '2 字詞 +1、3 字詞 +2、成語或聖經詞 +3 能量，每詞再解鎖 +1 新注音。',
  '命中首領弱點立即削盾並額外 +1 能量，加速觸發 BREAK 破防。',
  '護盾歸零會定身首領並承受 1.8× 技能重創，留奧義趁機爆發！',
  '隊友倒地時可停止輸入並長按該角色 8 秒復活，越多人長按速度越快！',
  '已解救的小羊會隨隊幫忙補血、協助復活或提示尚未拼出的詞語，戰前可自由更換技能！',
  '首領半血後進入狂暴二階段，會重鑄護盾並切換弱點屬性。',
  '拼詞免管聲調，按 Esc 可隨時暫停調整節奏。',
] as const;

const BATTLE_TIPS_PVP = [
  '2 字詞 +1、3 字詞 +2、成語或聖經詞 +3 能量，每詞再解鎖 +1 新注音。',
  '擊破對手護盾可短暫定身，抓準時機施放高費技能壓低血線！',
  '隊友倒地時可停止輸入並長按該角色 8 秒復活，多人協力復活更快！',
  '最後 60 秒節奏升溫，優先輸入長詞觸發職業被動拉開優勢。',
] as const;

function getHeroActionMotionClass(jobId: Combatant['jobId'], facing: 'left' | 'right'): string {
  switch (jobId) {
    case 'warrior':
      return facing === 'right' ? 'animate-motion-warrior-right' : 'animate-motion-warrior-left';
    case 'scholar':
      return 'animate-motion-scholar';
    case 'cleric':
      return 'animate-motion-cleric';
    case 'hunter':
      return facing === 'right' ? 'animate-motion-hunter-right' : 'animate-motion-hunter-left';
    case 'thief':
      return facing === 'right' ? 'animate-motion-thief-right' : 'animate-motion-thief-left';
    case 'bard':
      return 'animate-motion-bard';
    default:
      return facing === 'right' ? 'animate-lunge-right' : 'animate-lunge-left';
  }
}

function getBossActionMotionClass(monsterKey?: string, bossPhase: 1 | 2 | 3 = 1): string {
  if (monsterKey === 'babel_leviathan') {
    if (bossPhase === 3) return 'animate-boss-abyss-cataclysm';
    if (bossPhase === 2) return 'animate-boss-abyss-rend';
    return 'animate-boss-astral';
  }
  if (monsterKey === 'ember_drake') {
    return bossPhase >= 2 ? 'animate-boss-p2-drake-cataclysm' : 'animate-boss-swoop';
  }
  if (monsterKey === 'astral_archon') {
    return bossPhase >= 2 ? 'animate-boss-p2-archon-decree' : 'animate-boss-astral';
  }
  return bossPhase >= 2 ? 'animate-boss-p2-treant-rampage' : 'animate-boss-slam';
}

function getBossIdleMotionClass(monsterKey?: string, bossPhase: 1 | 2 | 3 = 1): string {
  if (bossPhase >= 2) {
    if (monsterKey === 'forest_treant') return 'animate-boss-p2-idle-treant';
    if (monsterKey === 'ember_drake') return 'animate-boss-p2-idle-drake';
    if (monsterKey === 'astral_archon') return 'animate-boss-p2-idle-archon';
  }
  return 'animate-boss-hover';
}

function getHeroHitMotionClass(
  jobId: Combatant['jobId'],
  facing: 'left' | 'right',
  kind: HitReactionKind,
): string {
  // Left-side heroes face RIGHT and recoil LEFT; PvP Blue-side heroes face LEFT and recoil RIGHT
  const recoilDir = facing === 'right' ? 'left' : 'right';
  if (kind === 'guard') return `animate-hit-guard-${recoilDir}`;
  if (kind === 'crit' || kind === 'heavy' || kind === 'break') return `animate-hit-heavy-${recoilDir}`;
  if (jobId === 'warrior') return `animate-hit-warrior-${recoilDir}`;
  if (jobId === 'hunter' || jobId === 'thief') return `animate-hit-agile-${recoilDir}`;
  return `animate-hit-caster-${recoilDir}`;
}

function getBossHitMotionClass(
  monsterKey: string | undefined,
  kind: HitReactionKind,
  bossPhase: 1 | 2 | 3 = 1,
): string {
  if (kind === 'break') return 'animate-boss-hit-break';
  if (kind === 'crit' || kind === 'heavy') return 'animate-boss-hit-heavy';
  if (kind === 'guard') return 'animate-hit-guard-right';
  if (monsterKey === 'babel_leviathan') return 'animate-boss-hit-abyss';
  if (monsterKey === 'ember_drake' || monsterKey === 'ember_sentinel') {
    return bossPhase >= 2 ? 'animate-boss-p2-hit-drake' : 'animate-boss-hit-drake';
  }
  if (monsterKey === 'astral_archon' || monsterKey === 'astral_wraith') {
    return bossPhase >= 2 ? 'animate-boss-p2-hit-astral' : 'animate-boss-hit-astral';
  }
  return bossPhase >= 2 ? 'animate-boss-p2-hit-treant' : 'animate-boss-hit-treant';
}

function getHitReactionDurationMs(kind: HitReactionKind, isBoss: boolean): number {
  if (kind === 'break') return 740;
  if (kind === 'crit' || kind === 'heavy') return isBoss ? 640 : 600;
  if (kind === 'guard') return 420;
  return isBoss ? 560 : 500;
}

function classifyTargetHitReaction(
  target: Combatant | undefined,
  opts: {
    hitWeakness?: boolean;
    triggeredBreak?: boolean;
    isUltimate?: boolean;
    isCrit?: boolean;
    isHeavyBossHit?: boolean;
    recentEvents: BattleState['recentFloatingEvents'];
  },
  now: number,
): HitReactionState {
  if (opts.triggeredBreak) {
    return { kind: 'break', timestamp: now };
  }

  if (target) {
    const targetEvents = opts.recentEvents.filter((e) => e.targetId === target.id).slice(-3);
    const invBlocked =
      target.buffs.invincibleMs > 0 ||
      targetEvents.some(
        (e) => e.value.includes('無敵') || e.value.includes('聖城') || e.value.includes('免疫'),
      );
    if (invBlocked) {
      return { kind: 'guard', timestamp: now, isInvincible: true };
    }

    const shieldBlocked =
      target.buffs.guardMs > 0 ||
      target.buffs.shieldHp > 0 ||
      targetEvents.some(
        (e) => e.value.includes('護盾') || e.value.includes('格擋') || e.value.includes('吸收'),
      );
    if (shieldBlocked && !target.isMonster) {
      return { kind: 'guard', timestamp: now, isInvincible: false };
    }
  }

  if (opts.isCrit) {
    return { kind: 'crit', timestamp: now };
  }

  if (opts.hitWeakness || opts.isUltimate || opts.isHeavyBossHit) {
    return { kind: 'heavy', timestamp: now };
  }

  return { kind: 'normal', timestamp: now };
}

const WORD_COMBO_WINDOW_MS = 14000;

function getFloatingArcX(id: string | number, idx: number): string {
  const str = String(id);
  let hash = idx * 31;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 33 + str.charCodeAt(i)) | 0;
  }
  const bucket = ((Math.abs(hash) % 9) - 4) * 7; // -28px .. +28px
  return `${bucket}px`;
}

export function BattleArena({
  battle,
  myCombatantId,
  wordFeedback,
  serverError,
  onClearServerError,
  isHost,
  submittingWord = false,
  onSubmitWord,
  onCastSkill,
  onTogglePause,
  onSkipIntro,
  onSetReviveTarget,
  onSendPing,
  onRematch,
  onRestartOrLobby,
  onNextStage,
  onExit,
  poolSkinId = 'classic_filigree',
  battleNewUnlocks = [],
  onOpenAchievements,
  bgmEnabled = true,
  bgmTrackLabel,
  onToggleBgm,
  sfxMuted = false,
  onToggleSfx,
}: BattleArenaProps) {
  const stage = STAGES[battle.stageId];
  const [selectedEnemyId, setSelectedEnemyId] = useState<string>('');
  const [inspectedWeaknessId, setInspectedWeaknessId] = useState<string | null>(null);
  const [backdropError, setBackdropError] = useState(false);

  // Dynamic visual effects & animation states
  const [wordVfxList, setWordVfxList] = useState<ActiveWordVfx[]>([]);
  const [activeSkillVfx, setActiveSkillVfx] = useState<ActiveSkillVfx | null>(null);
  const [skillImpactReady, setSkillImpactReady] = useState<boolean>(true);
  const [ultCutInEntries, setUltCutInEntries] = useState<ActiveUltimateCutInEntry[]>([]);
  const [ultCutInExiting, setUltCutInExiting] = useState<boolean>(false);
  const [bossUltCutIn, setBossUltCutIn] = useState<ActiveBossUltimateCutIn | null>(null);
  const [bossUltCutInExiting, setBossUltCutInExiting] = useState<boolean>(false);
  const [chargingIds, setChargingIds] = useState<Record<string, number>>({});
  const [lungingIds, setLungingIds] = useState<Record<string, number>>({});
  const [lungeTints, setLungeTints] = useState<Record<string, string>>({});
  const [hitReactions, setHitReactions] = useState<Record<string, HitReactionState>>({});
  const [unitStatusBursts, setUnitStatusBursts] = useState<Record<string, UnitStatusBurst[]>>({});
  const [heroClickPulses, setHeroClickPulses] = useState<Record<string, number>>({});
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 960,
    height: 360,
  });
  const stageWidth = stageSize.width;
  const stageHeight = stageSize.height;
  const [showBattleTip, setShowBattleTip] = useState(true);
  const [battleTipIdx, setBattleTipIdx] = useState(0);
  const [lambProgress, setLambProgress] = useState<RescuedLambProgress>(() => loadRescuedLambs());
  const [lambPhase, setLambPhase] = useState<'rescue' | 'summary'>('rescue');
  const [rescuedThisBattle, setRescuedThisBattle] = useState(false);
  const [localHoldingReviveTargetId, setLocalHoldingReviveTargetId] = useState<string | null>(null);
  const holdingReviveTargetRef = useRef<string | null>(null);
  const onSetReviveTargetRef = useRef(onSetReviveTarget);
  onSetReviveTargetRef.current = onSetReviveTarget;
  const prevAliveByIdRef = useRef<Map<string, boolean>>(new Map());

  const [stageCanvasBursts, setStageCanvasBursts] = useState<StageCanvasBurst[]>([]);
  const canvasBurstSeqRef = useRef<number>(1);
  const [wordFlightLaunches, setWordFlightLaunches] = useState<WordFlightLaunchRequest[]>([]);
  const [chromaticFlash, setChromaticFlash] = useState<{ key: number; heavy?: boolean } | null>(null);
  const chromaticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [finisherBannerKey, setFinisherBannerKey] = useState<number | null>(null);
  const finisherTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [lambBonkBanner, setLambBonkBanner] = useState<{
    key: string;
    petName: string;
    outcome: 'shave' | 'break' | 'extend';
    shieldsAfter: number;
    damage: number;
  } | null>(null);
  const lambBonkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenLambBonkIdsRef = useRef<Set<string>>(new Set());
  const [wordCombo, setWordCombo] = useState<{ count: number; expiresAt: number }>({
    count: 0,
    expiresAt: 0,
  });
  const wordComboTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const comboPauseAtRef = useRef<number | null>(null);
  const [bossShieldCrackTs, setBossShieldCrackTs] = useState<number>(0);
  const prevBossShieldsRef = useRef<number | null>(null);
  const bossShieldCrackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [coopTicker, setCoopTicker] = useState<{
    id: string;
    actorId: string;
    actorName: string;
    kind: 'word' | 'skill' | 'synergy';
    label: string;
    detail: string;
    accent: 'gold' | 'sky' | 'emerald';
    praiseKind: 'praise_nice' | 'praise_carry' | 'praise_thanks';
  } | null>(null);
  const [praisedTickerId, setPraisedTickerId] = useState<string | null>(null);
  const coopTickerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [lastCastSkillFlash, setLastCastSkillFlash] = useState<{ id: string; ts: number } | null>(null);
  const skillCastFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pingMenuOpen, setPingMenuOpen] = useState(false);
  const [pingTargetId, setPingTargetId] = useState<string | null>(null);
  const [pingCooldownUntil, setPingCooldownUntil] = useState(0);
  const seenPingIdsRef = useRef<Set<string>>(new Set());
  const [activeSynergyBanner, setActiveSynergyBanner] = useState<TeamSynergyEvent | null>(null);
  const lastSynergyTriggerIdRef = useRef<string | null>(null);
  const synergyBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [synergyClockNow, setSynergyClockNow] = useState(() => Date.now());
  const [showAllCastWords, setShowAllCastWords] = useState(false);
  const [lambMoodBurst, setLambMoodBurst] = useState<{
    mood: 'joy' | 'anger' | 'sorrow';
    expiresAt: number;
  } | null>(null);
  const lambMoodTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastLambMoodBurstAtRef = useRef<number>(0);
  const [pettedLambById, setPettedLambById] = useState<
    Record<string, { quote: string; expiresAt: number }>
  >({});
  const pettedLambTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const prevLambBreaksRef = useRef<number>(battle.totalBreaks);
  const prevLambAnimIdRef = useRef<string | null>(battle.lastAnimation?.id ?? null);
  const prevLambWordTsRef = useRef<number>(battle.lastWordEvent?.timestamp ?? 0);

  const triggerLambMoodBurst = useCallback(
    (mood: 'joy' | 'anger' | 'sorrow', durationMs = 1800, force = false) => {
      const now = Date.now();
      if (!force && now - lastLambMoodBurstAtRef.current < 9_500) {
        return;
      }
      lastLambMoodBurstAtRef.current = now;
      if (lambMoodTimerRef.current) clearTimeout(lambMoodTimerRef.current);
      const expiresAt = now + durationMs;
      setLambMoodBurst({ mood, expiresAt });
      lambMoodTimerRef.current = setTimeout(() => {
        lambMoodTimerRef.current = null;
        setLambMoodBurst((curr) => (curr && curr.expiresAt === expiresAt ? null : curr));
      }, durationMs);
    },
    [],
  );

  const handlePetLamb = useCallback(
    (petId: string, lambId: 'ancient_forest' | 'ember_ruins' | 'astral_sanctum') => {
      sound.playConfirm();
      const quotes = LAMB_PET_QUOTES[lambId];
      const quote = quotes[Math.floor(Math.random() * quotes.length)] ?? '咩～♡';
      const expiresAt = Date.now() + 2100;
      const existingTimer = pettedLambTimersRef.current.get(petId);
      if (existingTimer) clearTimeout(existingTimer);
      setPettedLambById((prev) => ({
        ...prev,
        [petId]: { quote, expiresAt },
      }));
      const timer = setTimeout(() => {
        pettedLambTimersRef.current.delete(petId);
        setPettedLambById((prev) => {
          const cur = prev[petId];
          if (!cur || cur.expiresAt !== expiresAt) return prev;
          const next = { ...prev };
          delete next[petId];
          return next;
        });
      }, 2100);
      pettedLambTimersRef.current.set(petId, timer);
    },
    [],
  );

  const pushCoopTicker = useCallback(
    (entry: {
      id: string;
      actorId: string;
      actorName: string;
      kind: 'word' | 'skill' | 'synergy';
      label: string;
      detail: string;
      accent: 'gold' | 'sky' | 'emerald';
      praiseKind: 'praise_nice' | 'praise_carry' | 'praise_thanks';
    }) => {
      if (coopTickerTimerRef.current) clearTimeout(coopTickerTimerRef.current);
      setCoopTicker(entry);
      setPraisedTickerId(null);
      coopTickerTimerRef.current = setTimeout(() => {
        coopTickerTimerRef.current = null;
        setCoopTicker(null);
      }, 4200);
    },
    [],
  );

  const pushStageCanvasBurst = useCallback((burst: Omit<StageCanvasBurst, 'id'>) => {
    const id = canvasBurstSeqRef.current++;
    setStageCanvasBursts((prev) => [...prev.slice(-14), { ...burst, id }]);
  }, []);

  const triggerChromaticFlash = useCallback((heavy = false) => {
    if (chromaticTimerRef.current) clearTimeout(chromaticTimerRef.current);
    setChromaticFlash({ key: Date.now(), heavy });
    chromaticTimerRef.current = setTimeout(() => {
      chromaticTimerRef.current = null;
      setChromaticFlash(null);
    }, heavy ? 360 : 270);
  }, []);

  useEffect(() => {
    setLambPhase('rescue');
    setRescuedThisBattle(false);
    setShowAllCastWords(false);
    setLambMoodBurst(null);
    if (lambMoodTimerRef.current) {
      clearTimeout(lambMoodTimerRef.current);
      lambMoodTimerRef.current = null;
    }
    pettedLambTimersRef.current.forEach((t) => clearTimeout(t));
    pettedLambTimersRef.current.clear();
    setPettedLambById({});
    prevLambBreaksRef.current = 0;
    prevLambAnimIdRef.current = null;
    prevLambWordTsRef.current = 0;
    setLambProgress(loadRescuedLambs());
    ultChainStartedAtRef.current = 0;
    setUltCutInEntries([]);
    setUltCutInExiting(false);
    holdingReviveTargetRef.current = null;
    setLocalHoldingReviveTargetId(null);
    prevAliveByIdRef.current.clear();
    setStageCanvasBursts([]);
    setWordFlightLaunches([]);
    setChromaticFlash(null);
    setFinisherBannerKey(null);
    setLambBonkBanner(null);
    seenLambBonkIdsRef.current.clear();
    setWordCombo({ count: 0, expiresAt: 0 });
    comboPauseAtRef.current = null;
    prevBossShieldsRef.current = null;
    setBossShieldCrackTs(0);
    setCoopTicker(null);
    setPraisedTickerId(null);
    setLastCastSkillFlash(null);
    setPingMenuOpen(false);
    setPingTargetId(null);
    setPingCooldownUntil(0);
    seenPingIdsRef.current.clear();
    setActiveSynergyBanner(null);
    lastSynergyTriggerIdRef.current = null;
    if (synergyBannerTimerRef.current) {
      clearTimeout(synergyBannerTimerRef.current);
      synergyBannerTimerRef.current = null;
    }
  }, [battle.id]);

  // Preserve Word Combo remaining window while paused and expire cleanly when time elapses
  useEffect(() => {
    if (battle.paused) {
      if (comboPauseAtRef.current === null && wordCombo.count > 0) {
        comboPauseAtRef.current = Date.now();
      }
      if (wordComboTimerRef.current) {
        clearTimeout(wordComboTimerRef.current);
        wordComboTimerRef.current = null;
      }
      return;
    }

    if (comboPauseAtRef.current !== null) {
      const pausedDelta = Math.max(0, Date.now() - comboPauseAtRef.current);
      comboPauseAtRef.current = null;
      if (pausedDelta > 0) {
        setWordCombo((prev) =>
          prev.count > 0 ? { ...prev, expiresAt: prev.expiresAt + pausedDelta } : prev,
        );
        return;
      }
    }

    if (wordComboTimerRef.current) {
      clearTimeout(wordComboTimerRef.current);
      wordComboTimerRef.current = null;
    }
    if (wordCombo.count > 0 && wordCombo.expiresAt > 0) {
      const remaining = wordCombo.expiresAt - Date.now();
      if (remaining <= 0) {
        setWordCombo({ count: 0, expiresAt: 0 });
      } else {
        wordComboTimerRef.current = setTimeout(() => {
          wordComboTimerRef.current = null;
          setWordCombo({ count: 0, expiresAt: 0 });
        }, remaining + 30);
      }
    }
  }, [battle.paused, wordCombo.count, wordCombo.expiresAt]);

  useEffect(() => {
    return () => {
      if (chromaticTimerRef.current) clearTimeout(chromaticTimerRef.current);
      if (finisherTimerRef.current) clearTimeout(finisherTimerRef.current);
      if (lambBonkTimerRef.current) clearTimeout(lambBonkTimerRef.current);
      if (wordComboTimerRef.current) clearTimeout(wordComboTimerRef.current);
    };
  }, []);

  const battleTips = battle.mode === 'pvp' ? BATTLE_TIPS_PVP : BATTLE_TIPS_PVE;

  useEffect(() => {
    if (!showBattleTip || battle.status !== 'ongoing' || battle.paused) return;
    const timer = setInterval(() => {
      setBattleTipIdx((prev) => (prev + 1) % battleTips.length);
    }, 9000);
    return () => clearInterval(timer);
  }, [showBattleTip, battle.status, battle.paused, battleTips.length]);

  const stageSectionRef = useRef<HTMLElement | null>(null);
  const cockpitMainRef = useRef<HTMLElement | null>(null);
  const cameraRigRef = useRef<HTMLDivElement | null>(null);
  const cameraCtrlRef = useRef<StageCameraController | null>(null);
  const viewportShakeCtrlRef = useRef<StageCameraController | null>(null);
  const lastAnimIdRef = useRef<string | null>(null);
  const lastWordIdRef = useRef<string | null>(null);
  const lastPhaseRef = useRef<1 | 2 | 3>(1);
  const hitTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const lungeTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const statusBurstTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const recentBurstKeyTsRef = useRef<Map<string, number>>(new Map());
  const seenFloatingEventIdsRef = useRef<Set<string>>(new Set());
  const prevStatusSnapshotRef = useRef<Map<string, { atkUp: boolean; defDown: boolean }>>(new Map());
  const skillVfxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skillPhaseTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const ultImpactTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const [abyssTransformCutIn, setAbyssTransformCutIn] = useState<{
    phase: 2 | 3;
    key: number;
  } | null>(null);
  const abyssTransformTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultExitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultChainStartedAtRef = useRef<number>(0);
  const bossUltImpactTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bossUltExitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bossUltClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Measure actual stage width & height so Hero & Boss sprites always fit cleanly inside any portrait/landscape viewport
  useEffect(() => {
    const el = stageSectionRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize((prev) =>
          Math.abs(prev.width - rect.width) < 2 && Math.abs(prev.height - rect.height) < 2
            ? prev
            : { width: rect.width, height: rect.height },
        );
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const triggerStageCamera = (kind: CameraImpulseKind, direction: 'right' | 'left' = 'right') => {
    cameraCtrlRef.current?.trigger({ kind, direction });
  };

  const triggerViewportShake = (
    kind: CameraImpulseKind,
    direction: 'right' | 'left' = 'right',
    intensity = 0.42,
  ) => {
    viewportShakeCtrlRef.current?.trigger({ kind, direction, intensity });
  };

  // Attach 60fps spring-damped camera controllers to inner diorama rig & outer cockpit main (zero React remounts!)
  useEffect(() => {
    const stageCtrl = new StageCameraController();
    const viewportCtrl = new StageCameraController();
    cameraCtrlRef.current = stageCtrl;
    viewportShakeCtrlRef.current = viewportCtrl;
    stageCtrl.attach(cameraRigRef.current);
    viewportCtrl.attach(cockpitMainRef.current);
    return () => {
      stageCtrl.stop();
      stageCtrl.attach(null);
      viewportCtrl.stop();
      viewportCtrl.attach(null);
      if (cameraCtrlRef.current === stageCtrl) {
        cameraCtrlRef.current = null;
      }
      if (viewportShakeCtrlRef.current === viewportCtrl) {
        viewportShakeCtrlRef.current = null;
      }
    };
  }, []);

  const scheduleLungeClear = (unitId: string, timestamp: number, durationMs = 540) => {
    const prevTimer = lungeTimersRef.current.get(unitId);
    if (prevTimer) clearTimeout(prevTimer);
    const timer = setTimeout(() => {
      lungeTimersRef.current.delete(unitId);
      setLungingIds((prev) => {
        if (prev[unitId] !== timestamp) return prev;
        const copy = { ...prev };
        delete copy[unitId];
        return copy;
      });
      setLungeTints((prev) => {
        if (!(unitId in prev)) return prev;
        const copy = { ...prev };
        delete copy[unitId];
        return copy;
      });
    }, durationMs);
    lungeTimersRef.current.set(unitId, timer);
  };

  const scheduleHitReactionClear = (unitId: string, timestamp: number, durationMs: number) => {
    const prevTimer = hitTimersRef.current.get(unitId);
    if (prevTimer) clearTimeout(prevTimer);
    const timer = setTimeout(() => {
      hitTimersRef.current.delete(unitId);
      setHitReactions((prev) => {
        if (prev[unitId]?.timestamp !== timestamp) return prev;
        const copy = { ...prev };
        delete copy[unitId];
        return copy;
      });
    }, durationMs);
    hitTimersRef.current.set(unitId, timer);
  };

  const pushUnitStatusBurst = (unitId: string, kind: UnitStatusBurstKind) => {
    const now = Date.now();
    const dedupeKey = `${unitId}:${kind}`;
    const lastTs = recentBurstKeyTsRef.current.get(dedupeKey) ?? 0;
    if (now - lastTs < 240) return;
    recentBurstKeyTsRef.current.set(dedupeKey, now);

    const burstId = `${kind}_${now}_${Math.random().toString(36).slice(2, 6)}`;
    const burst: UnitStatusBurst = { id: burstId, kind, timestamp: now };
    setUnitStatusBursts((prev) => ({
      ...prev,
      [unitId]: [...(prev[unitId] ?? []).slice(-3), burst],
    }));

    const durationMs =
      kind === 'heal' ? 980 : kind === 'buff_atk' || kind === 'debuff_def' ? 900 : 840;
    const timer = setTimeout(() => {
      statusBurstTimersRef.current.delete(timer);
      setUnitStatusBursts((prev) => {
        const list = prev[unitId];
        if (!list) return prev;
        const filtered = list.filter((item) => item.id !== burstId);
        if (filtered.length === 0) {
          const copy = { ...prev };
          delete copy[unitId];
          return copy;
        }
        return { ...prev, [unitId]: filtered };
      });
    }, durationMs);
    statusBurstTimersRef.current.add(timer);
  };

  // Preload all hit-pose & attack-pose sprites and chroma-keyed combat VFX on mount; clean up timers on unmount
  useEffect(() => {
    preloadHitSprites();
    preloadChromaKeyedCombatVfx();
    preloadLambSprites();
    const hitTimersMap = hitTimersRef.current;
    const lungeTimersMap = lungeTimersRef.current;
    const statusTimersSet = statusBurstTimersRef.current;
    const skillPhaseTimersSet = skillPhaseTimersRef.current;
    const ultImpactTimersSet = ultImpactTimersRef.current;
    const pettedLambTimersMap = pettedLambTimersRef.current;
    return () => {
      for (const timer of hitTimersMap.values()) clearTimeout(timer);
      hitTimersMap.clear();
      for (const timer of lungeTimersMap.values()) clearTimeout(timer);
      lungeTimersMap.clear();
      for (const timer of statusTimersSet.values()) clearTimeout(timer);
      statusTimersSet.clear();
      for (const timer of skillPhaseTimersSet.values()) clearTimeout(timer);
      skillPhaseTimersSet.clear();
      for (const timer of ultImpactTimersSet.values()) clearTimeout(timer);
      ultImpactTimersSet.clear();
      for (const timer of pettedLambTimersMap.values()) clearTimeout(timer);
      pettedLambTimersMap.clear();
      if (lambMoodTimerRef.current) clearTimeout(lambMoodTimerRef.current);
      if (skillVfxTimerRef.current) clearTimeout(skillVfxTimerRef.current);
      if (ultExitTimerRef.current) clearTimeout(ultExitTimerRef.current);
      if (ultClearTimerRef.current) clearTimeout(ultClearTimerRef.current);
      if (bossShieldCrackTimerRef.current) clearTimeout(bossShieldCrackTimerRef.current);
      if (coopTickerTimerRef.current) clearTimeout(coopTickerTimerRef.current);
      if (skillCastFlashTimerRef.current) clearTimeout(skillCastFlashTimerRef.current);
    };
  }, []);

  const [bossDevourGulpTs, setBossDevourGulpTs] = useState<number>(0);
  const bossDevourGulpTimersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = bossDevourGulpTimersRef.current;
    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, []);

  const handleAstralDevourTriggered = useCallback(() => {
    const timers = bossDevourGulpTimersRef.current;
    // Sync Boss visual gulp swell right when the sucked-in Zhuyin tile slams into Boss (~980ms)
    const t1 = window.setTimeout(() => {
      setBossDevourGulpTs(Date.now());
    }, 980);
    const t2 = window.setTimeout(() => {
      setBossDevourGulpTs(0);
    }, 1620);
    timers.push(t1, t2);
  }, []);

  const me = useMemo(
    () => battle.combatants.find((c) => c.id === myCombatantId) ?? null,
    [battle.combatants, myCombatantId],
  );
  const myJob = me?.jobId ? JOBS[me.jobId] : null;
  const myPool = myCombatantId ? (battle.poolsByCombatantId[myCombatantId] ?? []) : [];
  const myLastUnlocked = myCombatantId
    ? (battle.lastUnlockedByCombatantId[myCombatantId] ?? null)
    : null;

  const isMyEnergyFull = Boolean(
    me && me.alive && battle.status === 'ongoing' && me.energy >= me.maxEnergy,
  );

  // Single-trigger MAX energy chime when transitioning from < maxEnergy to full 10/10
  const prevEnergyRef = useRef<number>(me?.energy ?? 0);
  useEffect(() => {
    const curr = me?.energy ?? 0;
    const maxE = me?.maxEnergy ?? 10;
    if (
      battle.status === 'ongoing' &&
      !battle.paused &&
      me?.alive &&
      prevEnergyRef.current < maxE &&
      curr >= maxE
    ) {
      sound.playMaxEnergy();
    }
    prevEnergyRef.current = curr;
  }, [me?.energy, me?.maxEnergy, me?.alive, battle.status, battle.paused]);

  const leftSide = useMemo(
    () =>
      battle.mode === 'pvp'
        ? battle.combatants.filter((c) => c.team === 'red')
        : battle.combatants.filter((c) => c.team === 'party'),
    [battle.combatants, battle.mode],
  );

  const rightSide = useMemo(
    () =>
      battle.mode === 'pvp'
        ? battle.combatants.filter((c) => c.team === 'blue')
        : battle.combatants.filter((c) => c.team === 'enemy'),
    [battle.combatants, battle.mode],
  );

  const myTeam = me?.team ?? 'party';
  const livingEnemies = useMemo(
    () => battle.combatants.filter((c) => c.alive && c.team !== myTeam),
    [battle.combatants, myTeam],
  );
  const hasOtherLivingTeammates = useMemo(
    () =>
      battle.combatants.some(
        (c) => !c.isMonster && c.alive && c.team === myTeam && c.id !== myCombatantId,
      ),
    [battle.combatants, myTeam, myCombatantId],
  );

  // Other teammates on my team for one-tap @callout targeting (multiplayer only)
  const callableTeammates = useMemo(
    () =>
      battle.mode === 'solo'
        ? []
        : battle.combatants.filter(
            (c) => !c.isMonster && c.alive && c.team === myTeam && c.id !== myCombatantId,
          ),
    [battle.mode, battle.combatants, myTeam, myCombatantId],
  );

  // Active multiplayer team pings (filtered to own team so PvP opponents stay private)
  const activeTeamPings = useMemo(() => {
    if (battle.mode === 'solo') return [];
    const list = battle.recentPings ?? [];
    return list.filter((p) => p.team === myTeam);
  }, [battle.mode, battle.recentPings, myTeam]);

  // Active multiplayer team synergy chain state (own team only)
  const myTeamSynergy = battle.mode !== 'solo' ? battle.teamSynergyByTeam?.[myTeam] : undefined;

  // Trigger dramatic non-blocking Synergy Chain Cut-In + harmonic audio + starburst when teammates chain words!
  useEffect(() => {
    if (battle.mode === 'solo' || !myTeamSynergy?.lastTrigger) return;
    const trig = myTeamSynergy.lastTrigger;
    if (lastSynergyTriggerIdRef.current === trig.id) return;
    lastSynergyTriggerIdRef.current = trig.id;

    setActiveSynergyBanner(trig);
    sound.playSynergyChain(trig.chainCount);
    triggerHaptic(trig.chainCount >= 3 ? [18, 22, 26] : 16);
    pushStageCanvasBurst({
      kind: trig.chainCount >= 4 ? 'finisher' : 'comet',
      color: trig.chainCount >= 4 ? '#f472b6' : '#facc15',
      accentColor: '#38bdf8',
      direction: battle.mode === 'pvp' && myTeam === 'blue' ? 'left' : 'right',
      heavy: trig.chainCount >= 3,
    });

    if (trig.actorId !== myCombatantId) {
      pushCoopTicker({
        id: trig.id,
        actorId: trig.actorId,
        actorName: trig.actorName,
        kind: 'synergy',
        label: trig.title,
        detail:
          trig.bonusDamage > 0
            ? `連攜×${trig.chainCount} -${trig.bonusDamage}`
            : `合體連攜 ×${trig.chainCount}!`,
        accent: 'gold',
        praiseKind: 'praise_carry',
      });
    }

    if (synergyBannerTimerRef.current) clearTimeout(synergyBannerTimerRef.current);
    synergyBannerTimerRef.current = setTimeout(() => {
      synergyBannerTimerRef.current = null;
      setActiveSynergyBanner(null);
    }, 2450);
  }, [battle.mode, myTeam, myTeamSynergy?.lastTrigger, myCombatantId, pushStageCanvasBurst, pushCoopTicker]);

  // Smooth lightweight 150ms countdown clock ONLY while a multiplayer synergy window is active
  useEffect(() => {
    if (
      battle.mode === 'solo' ||
      battle.status !== 'ongoing' ||
      battle.paused ||
      !myTeamSynergy ||
      myTeamSynergy.expiresAt <= Date.now()
    ) {
      return;
    }
    setSynergyClockNow(Date.now());
    const id = setInterval(() => {
      const now = Date.now();
      setSynergyClockNow(now);
      if (now >= myTeamSynergy.expiresAt) {
        clearInterval(id);
      }
    }, 150);
    return () => clearInterval(id);
  }, [battle.mode, battle.status, battle.paused, myTeamSynergy?.expiresAt]);

  useEffect(() => {
    return () => {
      if (synergyBannerTimerRef.current) clearTimeout(synergyBannerTimerRef.current);
    };
  }, []);

  const synergyRemainingMs =
    myTeamSynergy && battle.mode !== 'solo'
      ? Math.max(0, myTeamSynergy.expiresAt - synergyClockNow)
      : 0;
  const synergyWindowPct =
    myTeamSynergy && synergyRemainingMs > 0
      ? Math.min(100, (synergyRemainingMs / Math.max(1000, myTeamSynergy.windowMs)) * 100)
      : 0;
  const canFollowUpSynergy = Boolean(
    myTeamSynergy &&
      synergyRemainingMs > 0 &&
      myTeamSynergy.lastActorId !== myCombatantId &&
      me?.alive,
  );

  // Highlighted incoming ping when a teammate specifically calls YOU out OR hits SOS while fallen (excludes joyful praise)
  const urgentIncomingPing = useMemo(() => {
    if (battle.mode === 'solo' || activeTeamPings.length === 0) return null;
    for (let i = activeTeamPings.length - 1; i >= 0; i--) {
      const p = activeTeamPings[i];
      if (p.actorId === myCombatantId || isPraisePing(p.kind)) continue;
      if (p.targetId === myCombatantId || p.kind === 'sos_revive') {
        return p;
      }
    }
    return null;
  }, [battle.mode, activeTeamPings, myCombatantId]);

  // Close floating ping popover when battle pauses or ends
  useEffect(() => {
    if (battle.paused || battle.status !== 'ongoing') {
      setPingMenuOpen(false);
    }
  }, [battle.paused, battle.status]);

  // Play crisp audio + haptic when a new multiplayer ping or praise arrives on our team
  useEffect(() => {
    if (battle.mode === 'solo' || activeTeamPings.length === 0) return;
    let played = false;
    for (const p of activeTeamPings) {
      if (seenPingIdsRef.current.has(p.id)) continue;
      seenPingIdsRef.current.add(p.id);
      if (seenPingIdsRef.current.size > 40) {
        seenPingIdsRef.current = new Set(activeTeamPings.map((x) => x.id));
      }
      if (!played) {
        if (isPraisePing(p.kind)) {
          sound.playPraiseChime(getPraiseChimeVariant(p.kind));
          if (p.targetId === myCombatantId) {
            triggerHaptic(14);
          }
        } else {
          const isUrgent = p.kind === 'sos_revive' || p.targetId === myCombatantId;
          sound.playSosPing(isUrgent);
          if (isUrgent && p.actorId !== myCombatantId) {
            triggerHaptic([18, 24, 22]);
          }
        }
        played = true;
      }
    }
  }, [battle.mode, activeTeamPings, myCombatantId]);

  const handleFirePing = (kind: BattlePingKind, explicitTargetId?: string | null) => {
    if (!onSendPing || battle.mode === 'solo' || battle.status !== 'ongoing' || battle.paused) {
      return;
    }
    const now = Date.now();
    if (now < pingCooldownUntil) return;
    const praising = isPraisePing(kind);
    setPingCooldownUntil(now + (praising ? 1100 : 1500));
    const chosenTarget = explicitTargetId !== undefined ? explicitTargetId : pingTargetId;
    const validTarget =
      chosenTarget &&
      battle.combatants.some(
        (c) => !c.isMonster && c.team === myTeam && c.id === chosenTarget && c.id !== myCombatantId,
      )
        ? chosenTarget
        : undefined;
    if (praising) {
      sound.playPraiseChime(getPraiseChimeVariant(kind));
      triggerHaptic(10);
    } else {
      sound.playSosPing(kind === 'sos_revive' || Boolean(validTarget));
      triggerHaptic(kind === 'sos_revive' ? [20, 16, 20] : 12);
    }
    onSendPing(kind, validTarget);
    setPingMenuOpen(false);
  };

  // Hold-to-revive helpers (optimistic local state + network sync)
  const startReviveHold = (targetId: string) => {
    if (battle.status !== 'ongoing' || battle.paused || !me?.alive || !onSetReviveTargetRef.current) {
      return;
    }
    if (holdingReviveTargetRef.current === targetId) return;
    holdingReviveTargetRef.current = targetId;
    setLocalHoldingReviveTargetId(targetId);
    sound.playCursor();
    onSetReviveTargetRef.current(targetId);
  };

  const stopReviveHold = () => {
    if (holdingReviveTargetRef.current === null) return;
    holdingReviveTargetRef.current = null;
    setLocalHoldingReviveTargetId(null);
    onSetReviveTargetRef.current?.(null);
  };

  // Release hold safely if window loses focus, tab hides, or component unmounts
  useEffect(() => {
    const release = () => {
      if (holdingReviveTargetRef.current !== null) {
        holdingReviveTargetRef.current = null;
        setLocalHoldingReviveTargetId(null);
        onSetReviveTargetRef.current?.(null);
      }
    };
    const onVisibility = () => {
      if (document.hidden) release();
    };
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', onVisibility);
      release();
    };
  }, []);

  // Auto-release hold if battle ends/pauses, rescuer dies, or held teammate wakes up
  useEffect(() => {
    const heldId = holdingReviveTargetRef.current;
    if (!heldId) return;
    const heldUnit = battle.combatants.find((c) => c.id === heldId);
    if (
      battle.status !== 'ongoing' ||
      battle.paused ||
      !me?.alive ||
      !heldUnit ||
      heldUnit.alive
    ) {
      holdingReviveTargetRef.current = null;
      setLocalHoldingReviveTargetId(null);
      onSetReviveTargetRef.current?.(null);
    }
  }, [battle.status, battle.paused, battle.combatants, me?.alive]);

  // Play warm heal chime whenever a fallen hero wakes up via hold-to-revive
  useEffect(() => {
    const prevAliveMap = prevAliveByIdRef.current;
    let anyRevived = false;
    for (const c of battle.combatants) {
      if (c.isMonster) continue;
      const wasAlive = prevAliveMap.get(c.id);
      if (wasAlive === false && c.alive) {
        anyRevived = true;
      }
      prevAliveMap.set(c.id, c.alive);
    }
    if (anyRevived) {
      sound.playHeal();
    }
  }, [battle.combatants]);

  const reviveHelpersByTarget = useMemo(() => {
    const map = new Map<string, string[]>();
    const activeMap = battle.reviveState?.activeRescuerToTarget ?? {};
    for (const [rescuerId, targetId] of Object.entries(activeMap)) {
      const list = map.get(targetId) ?? [];
      list.push(rescuerId);
      map.set(targetId, list);
    }
    if (localHoldingReviveTargetId && myCombatantId && me?.alive) {
      const list = map.get(localHoldingReviveTargetId) ?? [];
      if (!list.includes(myCombatantId)) {
        map.set(localHoldingReviveTargetId, [...list, myCombatantId]);
      }
    }
    return map;
  }, [battle.reviveState?.activeRescuerToTarget, localHoldingReviveTargetId, myCombatantId, me?.alive]);

  const myRevivingTargetId =
    localHoldingReviveTargetId ??
    (myCombatantId ? (battle.reviveState?.activeRescuerToTarget?.[myCombatantId] ?? null) : null);

  const myRevivingTargetName = useMemo(() => {
    if (!myRevivingTargetId || !me?.alive || battle.status !== 'ongoing' || battle.paused) {
      return null;
    }
    const target = battle.combatants.find((c) => c.id === myRevivingTargetId);
    if (!target || target.alive) return null;
    return target.name;
  }, [myRevivingTargetId, me?.alive, battle.status, battle.paused, battle.combatants]);

  // Active first-character word hint delivered by a rescued lamb companion to the local player
  const myLambHint = useMemo(() => {
    if (!myCombatantId || battle.status !== 'ongoing' || battle.paused) return null;
    const now = Date.now();
    for (const pet of battle.lambPets ?? []) {
      if (
        pet.activeHint &&
        pet.activeHint.targetCombatantId === myCombatantId &&
        pet.activeHint.expiresAt > now
      ) {
        return {
          ...pet.activeHint,
          lambName: pet.name,
          lambId: pet.lambId,
        };
      }
    }
    return null;
  }, [battle.lambPets, battle.status, battle.paused, myCombatantId]);

  const mvpSummary = useMemo(
    () => (battle.status === 'ongoing' ? null : computeBattleMvp(battle)),
    [battle],
  );

  const highlightWords = useMemo(
    () => (battle.status === 'ongoing' ? [] : curateHighlightWords(battle, 6)),
    [battle],
  );

  // Keep selected enemy valid
  useEffect(() => {
    if (livingEnemies.length === 0) return;
    if (!livingEnemies.some((e) => e.id === selectedEnemyId)) {
      setSelectedEnemyId(livingEnemies[0].id);
    }
  }, [livingEnemies, selectedEnemyId]);

  // Keyboard Escape shortcut to Pause / Resume (disabled in PvP)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && battle.status === 'ongoing' && battle.mode !== 'pvp') {
        e.preventDefault();
        sound.playCursor();
        onTogglePause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [battle.status, battle.mode, onTogglePause]);

  // Record Boss Awakening Codex entry locally whenever encountering a stage or reaching Phase 2 / 3
  useEffect(() => {
    if (battle.mode === 'pvp') return;
    recordBossPhaseEncounter(battle.stageId, battle.bossPhase);
  }, [battle.mode, battle.stageId, battle.bossPhase]);

  // Trigger dramatic Boss Phase 2 & Phase 3 screen shake + Universal HD-2D Boss Transformation Cut-In
  useEffect(() => {
    if (battle.bossPhase > lastPhaseRef.current) {
      lastPhaseRef.current = battle.bossPhase;
      const evolutionMeta = BOSS_PHASE_EVOLUTION_BY_STAGE[battle.stageId];
      triggerStageCamera('boss_heavy', 'left');
      triggerChromaticFlash(true);
      bgm.triggerImpactDuck(130);
      pushStageCanvasBurst({
        kind: 'boss_wave',
        color: evolutionMeta?.phase2PrimaryHex ?? '#f97316',
        accentColor: evolutionMeta?.phase2SecondaryHex ?? '#fde047',
        direction: 'left',
        heavy: true,
      });
      sound.playBreak();

      if (battle.bossPhase === 2 || battle.bossPhase === 3) {
        triggerViewportShake('boss_heavy', 'left', battle.bossPhase === 3 ? 0.72 : 0.56);
        sound.playMaxEnergy();
        if (abyssTransformTimerRef.current) clearTimeout(abyssTransformTimerRef.current);
        setAbyssTransformCutIn({ phase: battle.bossPhase, key: Date.now() });
        abyssTransformTimerRef.current = setTimeout(() => {
          abyssTransformTimerRef.current = null;
          setAbyssTransformCutIn(null);
        }, 2350);
      }
    } else if (battle.bossPhase < lastPhaseRef.current) {
      lastPhaseRef.current = battle.bossPhase;
      if (abyssTransformTimerRef.current) {
        clearTimeout(abyssTransformTimerRef.current);
        abyssTransformTimerRef.current = null;
      }
      setAbyssTransformCutIn(null);
    }
  }, [battle.bossPhase, battle.stageId]);

  useEffect(() => {
    return () => {
      if (abyssTransformTimerRef.current) {
        clearTimeout(abyssTransformTimerRef.current);
      }
      if (bossUltImpactTimerRef.current) clearTimeout(bossUltImpactTimerRef.current);
      if (bossUltExitTimerRef.current) clearTimeout(bossUltExitTimerRef.current);
      if (bossUltClearTimerRef.current) clearTimeout(bossUltClearTimerRef.current);
    };
  }, []);

  // Trigger 3-beat heavyweight Skill & Boss Impact choreography:
  // Beat 1 (t=0): Anticipation coil-up + charge sigil + rising charge SFX + Cut-in banner
  // Beat 2 (t=impactDelayMs): Synchronized VFX eruption + hit-stop flash + zoom/shake + target recoil + sub-bass impact SFX
  // Beat 3 (multi-hit skills / Boss AoE): Staggered rapid recoil re-pulses + aftershock
  useEffect(() => {
    const anim = battle.lastAnimation;
    if (!anim || anim.id === lastAnimIdRef.current) return;
    lastAnimIdRef.current = anim.id;

    // Clear any in-flight phase timers from a previous skill
    for (const t of skillPhaseTimersRef.current) clearTimeout(t);
    skillPhaseTimersRef.current.clear();
    if (skillVfxTimerRef.current) clearTimeout(skillVfxTimerRef.current);

    const vfx = deriveSkillVfx(anim, battle.combatants, battle.bossPhase);
    const chargeTs = Date.now();
    const combatantsSnapshot = battle.combatants;
    const recentEventsSnapshot = battle.recentFloatingEvents;
    const bossPhaseSnapshot = battle.bossPhase;

    // Beat 1: Start anticipation phase (replace any interrupted charge state cleanly)
    setActiveSkillVfx(vfx);
    setSkillImpactReady(false);
    setChargingIds({ [anim.actorId]: chargeTs });
    if (battle.mode !== 'solo') {
      const animActor = combatantsSnapshot.find((c) => c.id === anim.actorId);
      if (animActor && !animActor.isMonster && animActor.team === myTeam && animActor.id !== myCombatantId) {
        pushCoopTicker({
          id: anim.id,
          actorId: anim.actorId,
          actorName: anim.actorName,
          kind: 'skill',
          label: anim.skillName,
          detail: anim.triggeredBreak
            ? '破防 BREAK!'
            : anim.isUltimate
              ? '奧義發動!'
              : vfx.isSupport
                ? '全隊支援'
                : '技能連攜',
          accent: anim.isUltimate || anim.triggeredBreak ? 'gold' : vfx.isSupport ? 'emerald' : 'sky',
          praiseKind: vfx.isSupport ? 'praise_thanks' : anim.isUltimate || anim.triggeredBreak ? 'praise_carry' : 'praise_nice',
        });
      }
    }
    if (!vfx.actorIsMonster && vfx.isUltimate && vfx.actorJobId) {
      triggerStageCamera('cutin_lock', vfx.direction);
      triggerViewportShake('cutin_lock', vfx.direction, 0.34);

      if (ultExitTimerRef.current) clearTimeout(ultExitTimerRef.current);
      if (ultClearTimerRef.current) clearTimeout(ultClearTimerRef.current);
      setUltCutInExiting(false);

      const nowMs = Date.now();
      const isContinuingChain =
        ultChainStartedAtRef.current > 0 && nowMs - ultChainStartedAtRef.current < 2200;
      if (!isContinuingChain) {
        ultChainStartedAtRef.current = nowMs;
      }
      const chainStartMs = ultChainStartedAtRef.current;

      setUltCutInEntries((prev) => {
        const freshPrev = isContinuingChain
          ? prev.filter((e) => e.vfx.actorId !== vfx.actorId && nowMs - e.addedAt < 2200)
          : [];
        return [...freshPrev.slice(-3), { vfx, impactReady: false, addedAt: nowMs }];
      });

      const myUltImpactTimer = setTimeout(() => {
        ultImpactTimersRef.current.delete(myUltImpactTimer);
        setUltCutInEntries((prev) =>
          prev.map((e) => (e.vfx.id === vfx.id ? { ...e, impactReady: true } : e)),
        );
      }, vfx.impactDelayMs);
      ultImpactTimersRef.current.add(myUltImpactTimer);

      const elapsedSinceChainStart = Math.max(0, nowMs - chainStartMs);
      const holdMs = Math.max(960, Math.min(1480, 2950 - elapsedSinceChainStart));
      ultExitTimerRef.current = setTimeout(() => {
        setUltCutInExiting(true);
      }, holdMs);
      ultClearTimerRef.current = setTimeout(() => {
        ultChainStartedAtRef.current = 0;
        setUltCutInEntries([]);
        setUltCutInExiting(false);
      }, holdMs + 290);
    } else if (
      vfx.actorIsMonster &&
      isBossSignatureUltimateSkill(
        vfx.actorMonsterKey,
        vfx.skillName,
        vfx.isAoe,
        bossPhaseSnapshot,
      )
    ) {
      triggerStageCamera('cutin_lock', 'left');
      triggerViewportShake('cutin_lock', 'left', 0.36);

      if (bossUltImpactTimerRef.current) clearTimeout(bossUltImpactTimerRef.current);
      if (bossUltExitTimerRef.current) clearTimeout(bossUltExitTimerRef.current);
      if (bossUltClearTimerRef.current) clearTimeout(bossUltClearTimerRef.current);

      setBossUltCutInExiting(false);
      setBossUltCutIn({
        vfx,
        bossPhase: bossPhaseSnapshot,
        impactReady: false,
      });

      bossUltImpactTimerRef.current = setTimeout(() => {
        bossUltImpactTimerRef.current = null;
        setBossUltCutIn((prev) =>
          prev && prev.vfx.id === vfx.id ? { ...prev, impactReady: true } : prev,
        );
      }, vfx.impactDelayMs);

      bossUltExitTimerRef.current = setTimeout(() => {
        bossUltExitTimerRef.current = null;
        setBossUltCutInExiting(true);
      }, 1080);

      bossUltClearTimerRef.current = setTimeout(() => {
        bossUltClearTimerRef.current = null;
        setBossUltCutIn(null);
        setBossUltCutInExiting(false);
      }, 1360);
    }
    sound.playSkillCharge({
      isUltimate: vfx.isUltimate || (vfx.actorIsMonster && vfx.isHeavy),
      isBoss: vfx.actorIsMonster,
      isSupport: vfx.isSupport,
    });

    const applyTargetHits = (hitNow: number, boostDurationMs = 0) => {
      if (vfx.isSupport) return;
      const nextHits: Record<string, HitReactionState> = {};
      for (const tid of anim.targetIds) {
        if (tid === anim.actorId) continue;
        const targetUnit = combatantsSnapshot.find((c) => c.id === tid);
        const reaction = classifyTargetHitReaction(
          targetUnit,
          {
            hitWeakness: anim.hitWeakness,
            triggeredBreak: anim.triggeredBreak,
            isUltimate: anim.isUltimate,
            isCrit: anim.isCrit,
            isHeavyBossHit: vfx.actorIsMonster && (vfx.isAoe || bossPhaseSnapshot >= 2),
            recentEvents: recentEventsSnapshot,
          },
          hitNow,
        );
        nextHits[tid] = reaction;
        const baseDur = getHitReactionDurationMs(reaction.kind, Boolean(targetUnit?.isMonster));
        scheduleHitReactionClear(tid, hitNow, baseDur + boostDurationMs);
      }
      if (Object.keys(nextHits).length > 0) {
        setHitReactions((prev) => ({ ...prev, ...nextHits }));
      }
    };

    // Beat 2: Synchronized impact eruption after brief anticipation
    const impactTimer = setTimeout(() => {
      skillPhaseTimersRef.current.delete(impactTimer);
      const impactNow = Date.now();

      // Release caster from charge coil into forward strike lunge
      setChargingIds((prev) => {
        if (prev[anim.actorId] !== chargeTs) return prev;
        const copy = { ...prev };
        delete copy[anim.actorId];
        return copy;
      });
      setLungingIds((prev) => ({ ...prev, [anim.actorId]: impactNow }));
      const skillTint = vfx.actorIsMonster
        ? vfx.actorMonsterKey === 'forest_treant'
          ? '#a3e635'
          : vfx.actorMonsterKey === 'ember_drake'
            ? '#f97316'
            : vfx.actorMonsterKey === 'babel_leviathan'
              ? bossPhaseSnapshot === 3
                ? '#facc15'
                : bossPhaseSnapshot === 2
                  ? '#e879f9'
                  : '#c084fc'
              : '#c084fc'
        : vfx.isUltimate
          ? '#fde047'
          : vfx.actorJobId
            ? JOBS[vfx.actorJobId].accentHex
            : '#38bdf8';
      setLungeTints((prev) => ({ ...prev, [anim.actorId]: skillTint }));
      scheduleLungeClear(anim.actorId, impactNow, vfx.isHeavy ? 720 : 580);

      // Unleash main VFX, hit-stop flash & dual shockwaves on the exact same frame
      setSkillImpactReady(true);

      // Target hit reactions (longer impact stagger for Heavy / Ultimate / Boss strikes)
      applyTargetHits(impactNow, vfx.isHeavy ? 110 : 50);

      // Tiered smooth 60fps spring-damped stage camera punch & whole-cockpit ultimate tremor
      const heroUltCameraKind = getUltimateCameraKind(vfx.actorJobId);
      if (!vfx.actorIsMonster && anim.isUltimate) {
        triggerStageCamera(heroUltCameraKind, vfx.direction);
        triggerViewportShake(heroUltCameraKind, vfx.direction, vfx.isSupport ? 0.34 : 0.46);
        triggerChromaticFlash(true);
        bgm.triggerImpactDuck(125);
      } else if (anim.triggeredBreak) {
        triggerStageCamera('ultimate', vfx.direction);
        triggerViewportShake('break', vfx.direction, 0.32);
        triggerChromaticFlash(true);
        bgm.triggerImpactDuck(140);
      } else if (vfx.actorIsMonster) {
        triggerStageCamera(vfx.isHeavy ? 'boss_heavy' : 'skill', 'left');
        if (vfx.isHeavy) {
          triggerViewportShake('boss_heavy', 'left', 0.3);
          triggerChromaticFlash(false);
        }
      } else if (!vfx.isSupport) {
        triggerStageCamera('skill', vfx.direction);
      }

      // 60fps Canvas battlefield dynamic VFX (tapered slash arcs, comet trails, boss waves, physics BREAK shards)
      if (vfx.actorIsMonster) {
        pushStageCanvasBurst({
          kind: 'boss_wave',
          color: skillTint,
          accentColor: '#fde047',
          direction: 'left',
          heavy: vfx.isHeavy || vfx.isAoe,
        });
      } else if (!vfx.isSupport) {
        const isMeleeJob = vfx.actorJobId === 'warrior' || vfx.actorJobId === 'thief';
        pushStageCanvasBurst({
          kind: isMeleeJob ? 'slash' : 'comet',
          color: skillTint,
          accentColor: vfx.isUltimate ? '#ffffff' : '#fde68a',
          direction: vfx.direction,
          heavy: vfx.isHeavy || vfx.isUltimate || anim.isCrit,
        });
      }
      if (anim.triggeredBreak) {
        pushStageCanvasBurst({
          kind: 'break_shatter',
          color: '#facc15',
          accentColor: '#38bdf8',
          toX: vfx.direction === 'right' ? 0.76 : 0.24,
          toY: 0.54,
          heavy: true,
        });
      }

      // Heavyweight sub-bass impact SFX (+ BREAK shatter if triggered)
      sound.playSkillImpact({
        isUltimate: vfx.isUltimate,
        isBoss: vfx.actorIsMonster,
        isCrit: anim.isCrit,
        isAoe: vfx.isAoe,
        isSupport: vfx.isSupport,
        hitCount: vfx.hitCount,
      });
      if (anim.triggeredBreak) {
        sound.playBreak();
      }

      // Multi-hit staggered recoil pulses (e.g. Hunter 3/5-hit, Thief 4-hit, Boss AoE 2-beat)
      if (!vfx.isSupport && vfx.hitCount > 1) {
        for (let hitIdx = 1; hitIdx < vfx.hitCount; hitIdx += 1) {
          const isFinalHit = hitIdx === vfx.hitCount - 1;
          const followTimer = setTimeout(() => {
            skillPhaseTimersRef.current.delete(followTimer);
            applyTargetHits(Date.now(), isFinalHit ? 90 : 0);
            if (isFinalHit) {
              const finalKind = vfx.actorIsMonster
                ? 'boss_heavy'
                : vfx.isUltimate
                  ? heroUltCameraKind
                  : 'skill';
              triggerStageCamera(finalKind, vfx.direction);
              if (vfx.isUltimate && !vfx.actorIsMonster) {
                triggerViewportShake(heroUltCameraKind, vfx.direction, 0.42);
              }
            } else {
              triggerStageCamera('multihit_tick', vfx.direction);
              if (vfx.isUltimate && !vfx.actorIsMonster) {
                triggerViewportShake('multihit_tick', vfx.direction, 0.32);
              }
            }
          }, hitIdx * 95);
          skillPhaseTimersRef.current.add(followTimer);
        }
      }
    }, vfx.impactDelayMs);
    skillPhaseTimersRef.current.add(impactTimer);

    // Beat 3: Clean up overlay after full heavyweight presentation finishes
    skillVfxTimerRef.current = setTimeout(() => {
      setActiveSkillVfx((curr) => (curr?.id === vfx.id ? null : curr));
      setSkillImpactReady(true);
    }, vfx.totalDurationMs);
  }, [battle.lastAnimation, battle.combatants, battle.bossPhase, battle.recentFloatingEvents]);

  // Trigger flying Word-Rune projectile & impact VFX on every valid word submitted!
  useEffect(() => {
    const ev = battle.lastWordEvent;
    if (!ev || !ev.ok || ev.id === lastWordIdRef.current) return;
    lastWordIdRef.current = ev.id;

    const orb = deriveWordVfx(ev, battle.combatants);
    setWordVfxList((prev) => [...prev.slice(-4), orb]);

    const now = Date.now();
    const isBibleWord = Boolean(orb.isBible);
    const actorUnit = battle.combatants.find((c) => c.id === ev.actorId);
    const wordTint = isBibleWord
      ? '#fde047'
      : actorUnit?.jobId
        ? JOBS[actorUnit.jobId].accentHex
        : '#38bdf8';
    setLungingIds((prev) => ({ ...prev, [ev.actorId]: now }));
    setLungeTints((prev) => ({ ...prev, [ev.actorId]: wordTint }));
    scheduleLungeClear(ev.actorId, now, isBibleWord ? 620 : 540);

    const hitTarget =
      (ev.targetId ? battle.combatants.find((c) => c.id === ev.targetId) : undefined) ??
      battle.combatants.find((c) => c.isMonster && c.alive) ??
      battle.combatants.find((c) => c.alive && actorUnit && c.team !== actorUnit.team);

    if (hitTarget) {
      const reaction = classifyTargetHitReaction(
        hitTarget,
        {
          hitWeakness: ev.hitWeakness,
          triggeredBreak: ev.triggeredBreak,
          isCrit: ev.isCrit,
          recentEvents: battle.recentFloatingEvents,
        },
        now,
      );
      setHitReactions((prev) => ({ ...prev, [hitTarget.id]: reaction }));
      const dur = getHitReactionDurationMs(reaction.kind, hitTarget.isMonster);
      scheduleHitReactionClear(hitTarget.id, now, dur);
    }

    const isLocalSubmit = ev.actorId === myCombatantId;
    const isHeavyWord = Boolean(orb.isIdiom || orb.wordLength >= 3);

    // Escalate team WORD COMBO chain within the 14s rhythmic window
    if (actorUnit && actorUnit.team === myTeam) {
      setWordCombo((prev) => {
        const nextCount = prev.expiresAt > now ? prev.count + 1 : 1;
        if (nextCount >= 2 && isLocalSubmit) {
          sound.playComboTick(nextCount);
        }
        return { count: nextCount, expiresAt: now + WORD_COMBO_WINDOW_MS };
      });
      if (battle.mode !== 'solo' && !isLocalSubmit && !actorUnit.isMonster && ev.word) {
        const parts: string[] = [];
        if (ev.damage && ev.damage > 0) parts.push(`-${ev.damage}`);
        if (ev.triggeredBreak) parts.push('破防 BREAK!');
        else if (ev.shieldsBroken > 0) parts.push(`破盾-${ev.shieldsBroken}`);
        else if (ev.hitWeakness) parts.push('弱點!');
        pushCoopTicker({
          id: ev.id,
          actorId: ev.actorId,
          actorName: ev.actorName,
          kind: 'word',
          label: ev.word,
          detail: parts.join(' · ') || '詠唱命中',
          accent: ev.triggeredBreak || ev.hitWeakness ? 'gold' : 'sky',
          praiseKind: ev.triggeredBreak || ev.isCrit ? 'praise_carry' : 'praise_nice',
        });
      }
    }

    // Launch fluid screen-spanning Zhuyin-Pool -> Target particle trajectory & dynamic afterimages on local word cast
    if (isLocalSubmit && ev.word) {
      const flightTier: WordFlightLaunchRequest['tier'] =
        isBibleWord || ev.triggeredBreak || ev.isCrit
          ? 'mega'
          : ev.hitWeakness || isHeavyWord
            ? 'powered'
            : 'normal';
      const flightPrimary =
        isBibleWord || ev.triggeredBreak || ev.isCrit
          ? '#fde047'
          : ev.hitWeakness
            ? '#fb923c'
            : orb.isIdiom
              ? '#38bdf8'
              : wordTint;
      const flightSecondary = isBibleWord
        ? '#fffbeb'
        : ev.triggeredBreak || ev.isCrit || ev.hitWeakness
          ? '#fde047'
          : orb.isIdiom
            ? '#818cf8'
            : '#a7f3d0';
      setWordFlightLaunches((prev) => [
        ...prev.slice(-6),
        {
          id: ev.id,
          word: ev.word,
          primaryColor: flightPrimary,
          secondaryColor: flightSecondary,
          targetId: hitTarget?.id,
          tier: flightTier,
        },
      ]);
    }

    // Push live 60fps Canvas slash/comet + floor-bouncing sparks
    const isMeleeWordJob = actorUnit?.jobId === 'warrior' || actorUnit?.jobId === 'thief';
    pushStageCanvasBurst({
      kind: isMeleeWordJob ? 'slash' : 'comet',
      color: wordTint,
      accentColor: isBibleWord ? '#ffffff' : '#fde68a',
      direction: orb.direction,
      heavy: isBibleWord || Boolean(ev.triggeredBreak) || Boolean(ev.isCrit) || isHeavyWord,
    });
    if (ev.triggeredBreak) {
      pushStageCanvasBurst({
        kind: 'break_shatter',
        color: '#facc15',
        accentColor: '#38bdf8',
        toX: orb.direction === 'right' ? 0.76 : 0.24,
        toY: 0.54,
        heavy: true,
      });
    }

    if (isBibleWord) {
      sound.playBibleSymphony();
      triggerChromaticFlash(true);
      bgm.triggerImpactDuck(ev.triggeredBreak ? 145 : 115);
      if (ev.triggeredBreak) {
        triggerStageCamera('ultimate', orb.direction);
        triggerViewportShake('ultimate', orb.direction, 0.56);
        if (isLocalSubmit) triggerHaptic([28, 22, 52, 20, 36]);
        sound.playBreak();
      } else {
        triggerStageCamera('bible', orb.direction);
        triggerViewportShake('bible', orb.direction, 0.46);
        if (isLocalSubmit) triggerHaptic([24, 20, 42]);
      }
    } else if (ev.triggeredBreak) {
      triggerStageCamera('break', orb.direction);
      triggerViewportShake('break', orb.direction, 0.52);
      triggerChromaticFlash(true);
      bgm.triggerImpactDuck(140);
      if (isLocalSubmit) triggerHaptic([26, 20, 48]);
      sound.playBreak();
    } else if (ev.isCrit) {
      triggerStageCamera('skill', orb.direction);
      triggerViewportShake('skill', orb.direction, 0.44);
      triggerChromaticFlash(false);
      if (isLocalSubmit) triggerHaptic([22, 18, 38]);
      sound.playHit(true);
    } else if (ev.hitWeakness) {
      triggerStageCamera('word_weak', orb.direction);
      triggerViewportShake('word_weak', orb.direction, 0.38);
      if (isLocalSubmit) triggerHaptic([20, 16, 32]);
      sound.playHit(true);
    } else if (isHeavyWord) {
      triggerStageCamera('word_heavy', orb.direction);
      triggerViewportShake('word_heavy', orb.direction, 0.32);
      if (isLocalSubmit) triggerHaptic([16, 14, 26]);
      if (isLocalSubmit) sound.playHit(true);
    } else {
      triggerStageCamera('word_hit', orb.direction);
      triggerViewportShake('word_hit', orb.direction, 0.24);
      if (isLocalSubmit) {
        triggerHaptic(18);
        sound.playHit(false);
      }
    }

    // Crisp secondary impact pulse right as the particle beam pierces the enemy
    if (isBibleWord || ev.triggeredBreak || ev.isCrit || ev.hitWeakness || isHeavyWord) {
      setTimeout(() => {
        triggerStageCamera('multihit_tick', orb.direction);
        triggerViewportShake('multihit_tick', orb.direction, isBibleWord || ev.triggeredBreak ? 0.34 : 0.22);
      }, 115);
    }

    setTimeout(() => {
      setWordVfxList((prev) => prev.filter((item) => item.id !== orb.id));
    }, isBibleWord ? 1660 : 960);
  }, [battle.lastWordEvent, battle.combatants, battle.recentFloatingEvents, myCombatantId]);

  // Trigger anchored pixel VFX bursts for Heal, Poison DoT, Burn DoT, and DEF Down floating events
  useEffect(() => {
    const now = Date.now();
    const seen = seenFloatingEventIdsRef.current;
    for (const ev of battle.recentFloatingEvents) {
      if (seen.has(ev.id)) continue;
      seen.add(ev.id);
      if (now - ev.timestamp > 1800) continue;
      if (ev.tone === 'heal') {
        pushUnitStatusBurst(ev.targetId, 'heal');
      } else if (ev.tone === 'poison') {
        pushUnitStatusBurst(ev.targetId, 'poison');
      } else if (ev.tone === 'burn') {
        pushUnitStatusBurst(ev.targetId, 'burn');
      } else if (ev.tone === 'debuff') {
        pushUnitStatusBurst(ev.targetId, 'debuff_def');
      }
    }
    if (seen.size > 160) {
      const keep = new Set(battle.recentFloatingEvents.map((e) => e.id));
      seenFloatingEventIdsRef.current = keep;
    }
  }, [battle.recentFloatingEvents]);

  // Trigger upward ATK Up buff cue & downward DEF Down debuff cue when status transitions on a unit
  useEffect(() => {
    const prevMap = prevStatusSnapshotRef.current;
    for (const unit of battle.combatants) {
      const atkUp = unit.buffs.atkUpMs > 0;
      const defDown = unit.buffs.vulnMs > 0 || unit.isBroken;
      const prev = prevMap.get(unit.id);
      if (prev) {
        if (!prev.atkUp && atkUp) {
          pushUnitStatusBurst(unit.id, 'buff_atk');
        }
        if (!prev.defDown && defDown) {
          pushUnitStatusBurst(unit.id, 'debuff_def');
        }
      }
      prevMap.set(unit.id, { atkUp, defDown });
    }
  }, [battle.combatants]);

  // Trigger dramatic VFX, Boss hit recoil, camera punch, SFX & clear BREAK/shield callout on Lamb Headbutt (咩咩頭槌破盾)
  useEffect(() => {
    if (!battle.lambPets || battle.lambPets.length === 0) return;
    const now = Date.now();
    for (const pet of battle.lambPets) {
      const bonk = pet.lastBonk;
      if (!bonk || seenLambBonkIdsRef.current.has(bonk.id)) continue;
      seenLambBonkIdsRef.current.add(bonk.id);
      if (seenLambBonkIdsRef.current.size > 40) {
        const first = seenLambBonkIdsRef.current.values().next().value;
        if (first !== undefined) seenLambBonkIdsRef.current.delete(first);
      }
      if (now - bonk.timestamp > 2_400) continue;

      const didBreak = bonk.outcome === 'break';
      sound.playLambBonk(didBreak);
      pushStageCanvasBurst({
        kind: 'lamb_bonk',
        color: didBreak ? '#facc15' : '#fb923c',
        accentColor: '#fde047',
        fromX: 0.48,
        fromY: 0.78,
        toX: 0.76,
        toY: 0.56,
        heavy: didBreak,
      });

      // Synchronize Boss impact recoil, camera slam & crystal shatter right as the headbutt connects (~105ms)
      setTimeout(() => {
        const impactNow = Date.now();
        const kind: HitReactionKind = didBreak ? 'break' : 'heavy';
        setHitReactions((prev) => ({
          ...prev,
          [bonk.targetId]: { kind, timestamp: impactNow },
        }));
        scheduleHitReactionClear(bonk.targetId, impactNow, getHitReactionDurationMs(kind, true));

        if (didBreak) {
          pushStageCanvasBurst({
            kind: 'break_shatter',
            color: '#facc15',
            accentColor: '#38bdf8',
            toX: 0.76,
            toY: 0.54,
            heavy: true,
          });
          sound.playBreak();
          triggerStageCamera('break', 'right');
          triggerViewportShake('break', 'right', 0.48);
          triggerChromaticFlash(true);
          bgm.triggerImpactDuck(140);
        } else {
          triggerStageCamera('word_heavy', 'right');
          triggerViewportShake('word_heavy', 'right', 0.34);
          triggerChromaticFlash(false);
        }

        if (lambBonkTimerRef.current) clearTimeout(lambBonkTimerRef.current);
        setLambBonkBanner({
          key: bonk.id,
          petName: pet.name,
          outcome: bonk.outcome,
          shieldsAfter: bonk.shieldsAfter,
          damage: bonk.damage,
        });
        lambBonkTimerRef.current = setTimeout(() => {
          lambBonkTimerRef.current = null;
          setLambBonkBanner(null);
        }, 1500);
      }, 105);
    }
  }, [battle.lambPets, pushStageCanvasBurst, triggerChromaticFlash]);

  // Reactive 喜怒哀樂 emotion bursts for companion lambs driven by major combat highlights (throttled)
  useEffect(() => {
    if (!battle.lambPets || battle.lambPets.length === 0 || battle.status !== 'ongoing') return;

    // 喜 (Joy): Boss enters BREAK! (Always celebrate major break)
    if (battle.totalBreaks > prevLambBreaksRef.current) {
      prevLambBreaksRef.current = battle.totalBreaks;
      triggerLambMoodBurst('joy', 2100, true);
      return;
    }
    prevLambBreaksRef.current = battle.totalBreaks;

    // 怒 (Anger): Boss / enemy unleashes an attack on our party (throttled by 9.5s cooldown)
    const anim = battle.lastAnimation;
    if (anim && anim.id !== prevLambAnimIdRef.current) {
      prevLambAnimIdRef.current = anim.id;
      const actor = battle.combatants.find((c) => c.id === anim.actorId);
      const hitsMyTeam = anim.targetIds.some((tid) =>
        battle.combatants.some((c) => c.id === tid && c.team === myTeam),
      );
      if (actor && actor.team === 'enemy' && hitsMyTeam) {
        triggerLambMoodBurst('anger', 1650, false);
        return;
      }
    }

    // 喜 (Joy): Party lands a massive burst word (throttled by 9.5s cooldown)
    const wordEv = battle.lastWordEvent;
    if (wordEv && wordEv.timestamp !== prevLambWordTsRef.current) {
      prevLambWordTsRef.current = wordEv.timestamp;
      if ((wordEv.damage ?? 0) >= 320) {
        triggerLambMoodBurst('joy', 1650, false);
      }
    }
  }, [
    battle.lambPets,
    battle.status,
    battle.totalBreaks,
    battle.lastAnimation,
    battle.lastWordEvent,
    battle.combatants,
    myTeam,
    triggerLambMoodBurst,
  ]);

  useEffect(() => {
    if (battle.status === 'victory') {
      if (battle.mode === 'pvp' && battle.winnerTeam && battle.winnerTeam !== myTeam) {
        sound.playDefeat();
      } else {
        if (battle.mode !== 'pvp') {
          recordBossVictory(battle.stageId);
        }
        // Boss Finisher Slow-Mo Dissolution + Chromatic Flash + Audio Bass Drop
        const nowKey = Date.now();
        setFinisherBannerKey(nowKey);
        if (finisherTimerRef.current) clearTimeout(finisherTimerRef.current);
        finisherTimerRef.current = setTimeout(() => {
          finisherTimerRef.current = null;
          setFinisherBannerKey(null);
        }, 1450);

        pushStageCanvasBurst({
          kind: 'finisher',
          color: '#fde047',
          accentColor: '#ffffff',
          toX: 0.76,
          toY: 0.52,
          heavy: true,
        });
        triggerChromaticFlash(true);
        triggerStageCamera('finisher', 'right');
        triggerViewportShake('finisher', 'right', 0.52);
        bgm.triggerImpactDuck(180);
        sound.playFinisherSlowMo();
        const fanfareTimer = setTimeout(() => {
          sound.playVictory();
        }, 320);
        return () => clearTimeout(fanfareTimer);
      }
    } else if (battle.status === 'defeat') {
      sound.playDefeat();
    }
  }, [battle.status, battle.mode, battle.winnerTeam, myTeam, pushStageCanvasBurst, triggerChromaticFlash]);

  const activeTarget = useMemo(
    () => livingEnemies.find((e) => e.id === selectedEnemyId) ?? livingEnemies[0] ?? null,
    [livingEnemies, selectedEnemyId],
  );

  const timeSec = Math.ceil(battle.timeRemainingMs / 1000);
  const timerColor =
    timeSec <= 20
      ? 'text-[#fb7185]'
      : timeSec <= 60
        ? 'text-[#fbbf24]'
        : 'text-[#f3efe6]';

  const floatersByTarget = useMemo(() => {
    const map = new Map<string, typeof battle.recentFloatingEvents>();
    for (const ev of battle.recentFloatingEvents) {
      const list = map.get(ev.targetId) ?? [];
      list.push(ev);
      map.set(ev.targetId, list);
    }
    return map;
  }, [battle.recentFloatingEvents]);

  const getWeaknessChipStyle = (w: Combatant['weaknesses'][number]): string => {
    if (w.kind === 'theme') {
      if (w.value === 'fire_light') {
        return 'bg-[#3c140c] border-[#fb923c] text-[#ffedd5] shadow-[0_0_8px_rgba(251,146,60,0.38)]';
      }
      if (w.value === 'water_ice') {
        return 'bg-[#0d283b] border-[#38bdf8] text-[#e0f2fe] shadow-[0_0_8px_rgba(56,189,248,0.38)]';
      }
      if (w.value === 'heart_love') {
        return 'bg-[#3a1628] border-[#f472b6] text-[#fce7f3] shadow-[0_0_8px_rgba(244,114,182,0.38)]';
      }
      return 'bg-[#2a1442] border-[#c084fc] text-[#f3e8ff] shadow-[0_0_8px_rgba(192,132,252,0.38)]';
    }
    if (w.kind === 'category') return 'bg-[#36260d] border-[#facc15] text-[#fef08a]';
    if (w.kind === 'length') return 'bg-[#122c42] border-[#38bdf8] text-[#e0f2fe]';
    return 'bg-[#103328] border-[#34d399] text-[#d1fae5]';
  };

  const renderWeaknesses = (unit: Combatant, size: 'sm' | 'lg' = 'sm') => (
    <div className={`flex flex-wrap items-center justify-center ${size === 'lg' ? 'gap-1.5' : 'gap-1'}`}>
      {unit.weaknesses.map((w) => {
        const revealed = unit.revealedWeaknessIds.includes(w.id);
        const isInspected = revealed && inspectedWeaknessId === w.id;
        return (
          <button
            key={w.id}
            type="button"
            disabled={!revealed}
            onClick={() => {
              if (!revealed) return;
              setInspectedWeaknessId((prev) => (prev === w.id ? null : w.id));
            }}
            title={
              revealed
                ? `${w.label}${w.hintExample ? ` — ${w.hintExample}` : ''}`
                : '尚未揭露的詞庫／注音弱點'
            }
            className={`rounded font-black border tracking-wide whitespace-nowrap transition-transform ${
              size === 'lg' ? 'px-2.5 py-0.5 text-xs sm:text-sm shadow-sm' : 'px-2 py-0.5 text-xs'
            } ${
              revealed
                ? `${getWeaknessChipStyle(w)} cursor-pointer hover:brightness-115 active:scale-95 ${
                    isInspected ? 'ring-2 ring-white/80 scale-[1.04]' : ''
                  }`
                : 'bg-[#171c29] border-[#364056] text-[#7c88a3] cursor-default'
            }`}
          >
            {revealed ? w.shortLabel : '?'}
          </button>
        );
      })}
    </div>
  );

  // Staggered Octopath-style hero standing on the diorama ground (NO boring boxy cards!)
  const renderHeroOnStage = (unit: Combatant, idx: number, total: number, facing: 'left' | 'right') => {
    const isMe = unit.id === myCombatantId;
    const isSelectedTarget = unit.id === selectedEnemyId && unit.team !== myTeam;
    const isTargetableEnemy = battle.mode === 'pvp' && unit.alive && unit.team !== myTeam;
    const hpPct = Math.max(0, Math.min(100, (unit.hp / unit.maxHp) * 100));
    const floaters = floatersByTarget.get(unit.id) ?? [];
    const job = unit.jobId ? JOBS[unit.jobId] : null;
    const chargeTs = chargingIds[unit.id] ?? 0;
    const lungeTs = lungingIds[unit.id] ?? 0;
    const hitReaction = hitReactions[unit.id] ?? null;
    const hitTs = hitReaction?.timestamp ?? 0;
    const isCharging = chargeTs > 0;
    const isLunging = lungeTs > 0;
    const isHitting = Boolean(hitReaction);
    const isLowHp = unit.alive && unit.maxHp > 0 && unit.hp / unit.maxHp <= 0.3;

    // Slight classic JRPG diagonal formation offset ONLY on wider stages for 2-member lines
    const staggerPx =
      total === 2 && stageWidth >= 520
        ? idx % 2 === 0
          ? 0
          : facing === 'right'
            ? 14
            : -14
        : 0;
    const heightScale =
      stageHeight >= 350 ? 1 : stageHeight >= 270 ? 0.82 : stageHeight >= 205 ? 0.66 : 0.54;
    const widthScale = stageWidth >= 640 ? 1 : stageWidth >= 440 ? 0.84 : 0.68;
    const stageScale = Math.min(heightScale, widthScale);
    const baseHeroSize = total === 1 ? 108 : total === 2 ? 90 : 68;
    const spriteSize = Math.max(42, Math.round(baseHeroSize * stageScale));

    const jobAccent = job?.accentHex ?? '#e0b354';
    const pulseTs = heroClickPulses[unit.id] ?? 0;
    const isPulsing = pulseTs > 0;

    // Hold-to-revive interactive & telemetry state for fallen teammates and channeling rescuers
    const isFallenAlly =
      !unit.alive && !unit.isMonster && unit.team === myTeam && unit.id !== myCombatantId;
    const canHoldToRevive =
      isFallenAlly &&
      battle.status === 'ongoing' &&
      !battle.paused &&
      Boolean(me?.alive) &&
      Boolean(onSetReviveTarget);
    const reviveProgressMs = !unit.alive
      ? (battle.reviveState?.progressMsByTargetId?.[unit.id] ?? 0)
      : 0;
    const revivePct = Math.max(0, Math.min(100, (reviveProgressMs / REVIVE_BASE_DURATION_MS) * 100));
    const reviveHelperIds = !unit.alive ? (reviveHelpersByTarget.get(unit.id) ?? []) : [];
    const reviveHelperCount = reviveHelperIds.length;
    const lambReviveCount = !unit.alive
      ? (battle.lambPets ?? []).filter(
          (p) =>
            p.skillId === 'revive_helper' &&
            p.actionState === 'reviving' &&
            p.targetCombatantId === unit.id,
        ).length
      : 0;
    const effectiveReviveSpeed =
      reviveHelperCount + lambReviveCount * REVIVE_LAMB_SPEED_MULTIPLIER;
    const isBeingRevivedByMe = canHoldToRevive && myRevivingTargetId === unit.id;
    const isRescuingAlly =
      unit.alive &&
      Boolean(
        battle.reviveState?.activeRescuerToTarget?.[unit.id] ||
          (isMe && localHoldingReviveTargetId),
      );
    const remainingReviveSec =
      effectiveReviveSpeed > 0
        ? Math.max(
            0.1,
            (REVIVE_BASE_DURATION_MS - reviveProgressMs) / (effectiveReviveSpeed * 1000),
          )
        : Math.max(0.1, (REVIVE_BASE_DURATION_MS - reviveProgressMs) / 1000);
    const showReviveRing =
      !unit.alive &&
      !unit.isMonster &&
      battle.status === 'ongoing' &&
      (unit.team === myTeam || effectiveReviveSpeed > 0 || reviveProgressMs > 0);

    return (
      <div
        key={unit.id}
        data-combatant-anchor={unit.id}
        onClick={() => {
          if (!unit.alive) return;
          const now = Date.now();
          setHeroClickPulses((prev) => ({ ...prev, [unit.id]: now }));
          setTimeout(() => {
            setHeroClickPulses((prev) => (prev[unit.id] === now ? { ...prev, [unit.id]: 0 } : prev));
          }, 760);
          sound.playCursor();
          if (isTargetableEnemy) {
            setSelectedEnemyId(unit.id);
          }
        }}
        onContextMenu={(e) => {
          if (canHoldToRevive) e.preventDefault();
        }}
        onPointerDown={(e) => {
          if (!canHoldToRevive) return;
          e.preventDefault();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Pointer capture not supported or synthetic event
          }
          startReviveHold(unit.id);
        }}
        onPointerUp={() => {
          if (holdingReviveTargetRef.current === unit.id) {
            stopReviveHold();
          }
        }}
        onPointerCancel={() => {
          if (holdingReviveTargetRef.current === unit.id) {
            stopReviveHold();
          }
        }}
        onLostPointerCapture={() => {
          if (holdingReviveTargetRef.current === unit.id) {
            stopReviveHold();
          }
        }}
        style={staggerPx !== 0 ? { transform: `translateX(${staggerPx}px)` } : undefined}
        className={`group relative flex flex-col items-center select-none transition-opacity ${
          canHoldToRevive ? 'cursor-pointer touch-none' : unit.alive ? 'cursor-pointer' : ''
        }`}
      >
        {/* Multiplayer SOS / Tactical Callout / Praise Speech Bubble + Received Praise Badge */}
        {battle.mode !== 'solo' && (() => {
          const heroPing = activeTeamPings.find((p) => p.actorId === unit.id);
          if (heroPing) {
            const meta = BATTLE_PING_META[heroPing.kind];
            const praising = isPraisePing(heroPing.kind);
            const isSosOrCallout = !praising && (heroPing.kind === 'sos_revive' || Boolean(heroPing.targetId));
            const text =
              heroPing.kind === 'sos_revive' && unit.alive
                ? heroPing.targetName
                  ? `@${heroPing.targetName} 快救隊友！`
                  : '快救倒地隊友！'
                : heroPing.targetName
                  ? `@${heroPing.targetName} ${meta.bubbleText}`
                  : meta.bubbleText;
            return (
              <div
                key={heroPing.id}
                className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-40 flex flex-col items-center ${
                  isSosOrCallout ? '-top-14' : '-top-9'
                }`}
              >
                {isSosOrCallout && (
                  <div className="relative mb-1">
                    <span
                      aria-hidden="true"
                      className="animate-sos-ring-ripple absolute inset-0 rounded-full border border-[#fb7185]"
                    />
                    <span className="animate-sos-marker-float relative inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-[#dc2626] via-[#f43f5e] to-[#dc2626] border border-[#fecdd3] text-[9px] font-mono font-black tracking-wider text-white shadow-[0_0_12px_rgba(244,63,94,0.95)]">
                      SOS
                    </span>
                  </div>
                )}
                <div
                  className={`${praising ? 'animate-praise-pop' : 'animate-ping-bubble-pop'} inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-md border text-[10px] sm:text-[11px] font-black tracking-tight ${meta.toneClass} ${
                    heroPing.kind === 'sos_revive' ? 'animate-sos-radiant-pulse' : ''
                  }`}
                >
                  {praising &&
                    (heroPing.kind === 'praise_thanks' ? (
                      <Heart className="w-3 h-3 shrink-0 fill-current" />
                    ) : heroPing.kind === 'praise_carry' ? (
                      <Sparkles className="w-3 h-3 shrink-0" />
                    ) : (
                      <ThumbsUp className="w-3 h-3 shrink-0" />
                    ))}
                  <span>{text}</span>
                </div>
              </div>
            );
          }

          // If another teammate just directly praised THIS hero, float a celebratory received-praise badge!
          const receivedPraise = activeTeamPings.find(
            (p) => isPraisePing(p.kind) && p.targetId === unit.id && p.actorId !== unit.id,
          );
          if (!receivedPraise) return null;
          const pMeta = BATTLE_PING_META[receivedPraise.kind];
          return (
            <div
              key={`recv_${receivedPraise.id}`}
              className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center"
            >
              <div
                className={`animate-praise-pop inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-md border text-[10px] font-black tracking-tight ${pMeta.toneClass}`}
              >
                <ThumbsUp className="w-3 h-3 shrink-0" />
                <span>
                  {receivedPraise.actorName} 讚：{pMeta.shortLabel}
                </span>
              </div>
            </div>
          );
        })()}

        {/* Floating Events directly above sprite (parabolic bounce physics + crit pop) */}
        {floaters.length > 0 && (
          <div className={`absolute left-1/2 z-30 pointer-events-none ${total >= 3 ? '-top-1' : '-top-6'}`}>
            {floaters.slice(-2).map((ev, eIdx) => {
              const isBigBounce = ev.tone === 'crit' || ev.tone === 'break' || ev.tone === 'weak';
              return (
                <span
                  key={ev.id}
                  style={
                    {
                      marginTop: `${eIdx * -18}px`,
                      '--arc-x': getFloatingArcX(ev.id, eIdx),
                    } as CSSProperties
                  }
                  className={`block ${
                    isBigBounce ? 'animate-float-crit-bounce' : 'animate-float-parabola'
                  } font-display font-black whitespace-nowrap drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] ${
                    ev.tone === 'crit'
                      ? 'text-[#fef08a] text-base drop-shadow-[0_0_8px_rgba(239,68,68,0.95)]'
                      : ev.tone === 'break'
                        ? 'text-[#facc15] text-sm'
                        : ev.tone === 'poison'
                          ? 'text-[#a3e635] text-sm'
                          : ev.tone === 'burn'
                            ? 'text-[#fb923c] text-sm'
                            : ev.tone === 'debuff'
                              ? 'text-[#c084fc] text-sm'
                              : ev.tone === 'damage'
                                ? 'text-[#fb7185] text-sm'
                                : ev.tone === 'heal'
                                  ? 'text-[#34d399] text-sm'
                                  : ev.tone === 'energy'
                                    ? 'text-[#38bdf8] text-sm'
                                    : 'text-[#fde68a] text-sm'
                  }`}
                >
                  {ev.value}
                </span>
              );
            })}
          </div>
        )}

        {/* Active Rescuer Channeling Tag OR Word Speech Chip */}
        {isRescuingAlly ? (
          <div className="mb-1 px-2 py-0.5 rounded bg-[#2d2008]/95 border border-[#facc15] text-[10px] font-bold text-[#fef08a] whitespace-nowrap shadow-[0_0_12px_rgba(250,204,21,0.55)] animate-pulse">
            ✦ 救援詠唱中…
          </div>
        ) : (
          unit.lastCastWord &&
          unit.alive && (
            <div className="mb-1 px-2 py-0.5 max-w-[132px] truncate rounded bg-[#0d1220]/85 border border-[#e0b354]/45 text-[10px] font-bold text-[#fef08a] whitespace-nowrap shadow-md">
              「{unit.lastCastWord}」
            </div>
          )
        )}

        {/* Pixel Sprite + HD-2D Backlit Pixel Glow + Click Wave Ripple + Guard / Holy City Aura */}
        <div className="relative flex flex-col items-center">
          {/* Job-accented HD-2D Backlit Pixel Bloom Halo */}
          {unit.alive && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -inset-3 rounded-full blur-md transition-opacity duration-300 ${
                isMe
                  ? 'opacity-85 animate-hd2d-halo'
                  : 'opacity-40 group-hover:opacity-85'
              }`}
              style={{
                background: `radial-gradient(circle, ${jobAccent}66 0%, transparent 70%)`,
              }}
            />
          )}

          {/* Click Wave Ripple + Secondary Echo on Hero Avatar Tap */}
          {isPulsing && (
            <span
              key={`pulse_${pulseTs}`}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20"
            >
              <span
                className="absolute left-1/2 top-1/2 w-16 h-16 rounded-full border-2 animate-hd2d-ripple"
                style={{
                  borderColor: jobAccent,
                  background: `radial-gradient(circle, ${jobAccent}40 0%, transparent 68%)`,
                  boxShadow: `0 0 18px ${jobAccent}`,
                }}
              />
              <span
                className="absolute left-1/2 top-1/2 w-14 h-14 rounded-full border animate-hd2d-ripple-echo"
                style={{ borderColor: '#fef08a' }}
              />
            </span>
          )}

          {/* 遙遠的聖城 20s Golden Invincibility Aura */}
          {unit.buffs.invincibleMs > 0 && unit.alive && (
            <div className="absolute -inset-3 rounded-full border-2 border-[#fde047] bg-[#facc15]/18 shadow-[0_0_24px_rgba(250,204,21,0.55)] pointer-events-none" />
          )}
          {/* MAX 10/10 Energy Golden Charge Ring Aura on Player's Hero */}
          {isMe && unit.alive && unit.energy >= unit.maxEnergy && unit.buffs.invincibleMs <= 0 && (
            <div
              aria-hidden="true"
              className="absolute -inset-2.5 rounded-full border-2 border-[#facc15] bg-radial from-[#fef08a]/25 via-[#facc15]/10 to-transparent animate-max-energy-aura pointer-events-none"
            />
          )}
          {/* Guard / Shield Aura */}
          {unit.buffs.invincibleMs <= 0 && (unit.buffs.shieldHp > 0 || unit.buffs.guardMs > 0) && unit.alive && (
            <div className="absolute -inset-2 rounded-full border-2 border-[#34d399]/60 bg-[#34d399]/10 pointer-events-none" />
          )}
          {/* PvP Target Reticle */}
          {isSelectedTarget && (
            <div className="absolute -inset-2 rounded-full border-2 border-dashed border-[#fb7185] pointer-events-none" />
          )}

          {/* Active Revive Channeling Golden Aura on Rescuer */}
          {isRescuingAlly && (
            <div
              aria-hidden="true"
              className="absolute -inset-2.5 rounded-full border-2 border-[#facc15] bg-[#facc15]/16 shadow-[0_0_22px_rgba(250,204,21,0.55)] animate-pulse pointer-events-none"
            />
          )}
          {/* Low HP Danger Ring & Explicit Text Cue (<= 30% HP) */}
          {isLowHp && (
            <>
              <div
                className={`absolute -inset-2 rounded-full border border-[#fb7185]/70 bg-[#e11d48]/12 pointer-events-none ${
                  battle.paused ? '' : 'animate-pulse'
                }`}
              />
              <span className="absolute -top-3.5 right-0 z-20 px-1.5 py-0.5 rounded bg-[#3b0f1b]/95 border border-[#fb7185]/80 text-[9px] font-bold text-[#fecdd3] whitespace-nowrap pointer-events-none">
                瀕死
              </span>
            </>
          )}
          {/* KO Fallen Label OR Interactive Hold-to-Revive Circular Golden Progress Ring */}
          {!unit.alive &&
            (showReviveRing ? (
              (() => {
                const ringSize = total >= 3 ? 58 : 68;
                const radius = total >= 3 ? 23 : 27;
                const circumference = 2 * Math.PI * radius;
                const dashOffset = circumference * (1 - revivePct / 100);
                return (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center pointer-events-none">
                    <div
                      className={`relative flex items-center justify-center rounded-full transition-transform duration-150 ${
                        isBeingRevivedByMe
                          ? 'scale-110'
                          : effectiveReviveSpeed > 0
                            ? 'scale-105'
                            : ''
                      }`}
                      style={{ width: ringSize, height: ringSize }}
                    >
                      <svg
                        width={ringSize}
                        height={ringSize}
                        viewBox={`0 0 ${ringSize} ${ringSize}`}
                        className="-rotate-90 drop-shadow-[0_0_12px_rgba(250,204,21,0.65)]"
                      >
                        <circle
                          cx={ringSize / 2}
                          cy={ringSize / 2}
                          r={radius}
                          fill="rgba(10, 14, 24, 0.82)"
                          stroke={
                            effectiveReviveSpeed > 0
                              ? 'rgba(250, 204, 21, 0.28)'
                              : 'rgba(148, 163, 184, 0.35)'
                          }
                          strokeWidth={4}
                        />
                        {revivePct > 0 && (
                          <circle
                            cx={ringSize / 2}
                            cy={ringSize / 2}
                            r={radius}
                            fill="none"
                            stroke={effectiveReviveSpeed > 0 ? '#facc15' : '#f59e0b'}
                            strokeWidth={4.5}
                            strokeLinecap="round"
                            strokeDasharray={circumference}
                            strokeDashoffset={dashOffset}
                            className="transition-[stroke-dashoffset] duration-200"
                          />
                        )}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
                        {effectiveReviveSpeed > 0 ? (
                          <>
                            <span className="font-mono tabular-nums text-xs sm:text-[13px] font-black text-[#fef08a]">
                              {remainingReviveSec.toFixed(1)}s
                            </span>
                            <span className="mt-0.5 text-[9px] font-black text-[#34d399]">
                              {lambReviveCount > 0 && reviveHelperCount === 0
                                ? `小羊 ×${effectiveReviveSpeed.toFixed(1)}`
                                : lambReviveCount > 0
                                  ? `${reviveHelperCount}人+羊 ×${effectiveReviveSpeed.toFixed(1)}`
                                  : reviveHelperCount >= 2
                                    ? `${reviveHelperCount}人 ×${reviveHelperCount}`
                                    : '復活中'}
                            </span>
                          </>
                        ) : reviveProgressMs > 0 ? (
                          <>
                            <span className="font-mono tabular-nums text-[11px] font-black text-[#fbbf24]">
                              {Math.round(revivePct)}%
                            </span>
                            <span className="mt-0.5 text-[8px] font-bold text-[#cbd5e1]">
                              {canHoldToRevive ? '長按續救' : '衰減中'}
                            </span>
                          </>
                        ) : (
                          <>
                            <Heart className="w-3.5 h-3.5 text-[#facc15] mb-0.5 animate-pulse" />
                            <span className="text-[9px] font-black text-[#fef08a]">
                              {canHoldToRevive ? '長按復活' : '倒地'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Action / Status Prompt Ribbon directly beneath ring */}
                    <span
                      className={`mt-1 px-1.5 py-0.5 rounded border text-[9px] font-bold whitespace-nowrap shadow-md ${
                        isBeingRevivedByMe
                          ? 'bg-[#36260a]/95 border-[#facc15] text-[#fef08a]'
                          : canHoldToRevive && effectiveReviveSpeed > 0
                            ? 'bg-[#0c2d25]/95 border-[#34d399] text-[#a7f3d0] animate-pulse'
                            : canHoldToRevive
                              ? 'bg-[#2a1f0b]/95 border-[#e0b354] text-[#fde68a] animate-pulse'
                              : isMe && hasOtherLivingTeammates
                                ? 'bg-[#121828]/95 border-[#64748b] text-[#cbd5e1]'
                                : 'bg-[#11131a]/90 border-[#64748b]/70 text-[#cbd5e1]'
                      }`}
                    >
                      {isBeingRevivedByMe
                        ? effectiveReviveSpeed > 1
                          ? `協力按住中 ×${Number.isInteger(effectiveReviveSpeed) ? effectiveReviveSpeed : effectiveReviveSpeed.toFixed(1)}`
                          : '按住救援中…'
                        : canHoldToRevive && effectiveReviveSpeed > 0
                          ? `長按加速 ×${Number.isInteger(effectiveReviveSpeed + 1) ? effectiveReviveSpeed + 1 : (effectiveReviveSpeed + 1).toFixed(1)}`
                          : canHoldToRevive
                            ? '長按 8 秒復活'
                            : isMe && (hasOtherLivingTeammates || lambReviveCount > 0)
                              ? effectiveReviveSpeed > 0
                                ? lambReviveCount > 0 && reviveHelperCount === 0
                                  ? '小羊救援中 (0.5×)'
                                  : `救援中 (${reviveHelperCount}人${lambReviveCount > 0 ? '+小羊' : ''})`
                                : '等待隊友長按復活'
                              : reviveHelperCount > 0
                                ? `敵方復活中 (${reviveHelperCount}人)`
                                : '倒地'}
                    </span>
                  </div>
                );
              })()
            ) : (
              <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 px-2 py-0.5 rounded bg-[#11131a]/90 border border-[#64748b]/70 text-[10px] font-bold text-[#cbd5e1] whitespace-nowrap pointer-events-none">
                倒地
              </span>
            ))}

          {/* Local Hit / Guard / Debris Reaction VFX */}
          {hitReaction && (
            <UnitHitReactionOverlay
              reaction={hitReaction}
              isBoss={false}
              jobId={unit.jobId ?? 'warrior'}
              facing={facing}
            />
          )}
          {/* Anchored Heal / Poison / Burn / ATK Buff / DEF Debuff Pixel Overlays */}
          <UnitStatusBurstOverlay bursts={unitStatusBursts[unit.id] ?? []} isBoss={false} />

          {/* Hero Attack / Skill Motion Afterimage Ghosts */}
          {isLunging && unit.alive && !isHitting && (
            <>
              <div
                key={`aft1_${unit.id}_${lungeTs}`}
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 z-[8] flex items-center justify-center ${
                  facing === 'right' ? 'animate-sprite-afterimage-right-1' : 'animate-sprite-afterimage-left-1'
                }`}
                style={{
                  filter: `brightness(1.7) drop-shadow(0 0 12px ${lungeTints[unit.id] ?? jobAccent})`,
                }}
              >
                <HeroPixelSprite jobId={unit.jobId ?? 'warrior'} size={spriteSize} facing={facing} pose="attack" />
              </div>
              <div
                key={`aft2_${unit.id}_${lungeTs}`}
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 z-[7] flex items-center justify-center ${
                  facing === 'right' ? 'animate-sprite-afterimage-right-2' : 'animate-sprite-afterimage-left-2'
                }`}
                style={{
                  filter: `brightness(1.9) blur(1px) drop-shadow(0 0 16px ${lungeTints[unit.id] ?? jobAccent})`,
                }}
              >
                <HeroPixelSprite jobId={unit.jobId ?? 'warrior'} size={spriteSize} facing={facing} pose="attack" />
              </div>
            </>
          )}

          <div
            key={`${unit.id}_${chargeTs}_${lungeTs}_${hitTs}_${unit.alive ? 'up' : 'ko'}`}
            style={{
              filter: unit.alive
                ? isMe
                  ? `drop-shadow(0 0 10px ${jobAccent}cc)`
                  : `drop-shadow(0 0 6px ${jobAccent}77)`
                : undefined,
            }}
            className={`relative z-10 transition-transform duration-150 ${
              unit.alive ? 'group-hover:scale-105' : ''
            } ${
              !unit.alive
                ? facing === 'right'
                  ? 'animate-hero-ko-right'
                  : 'animate-hero-ko-left'
                : isHitting && hitReaction
                  ? getHeroHitMotionClass(unit.jobId, facing, hitReaction.kind)
                  : isCharging
                    ? facing === 'right'
                      ? 'animate-actor-charge-right'
                      : 'animate-actor-charge-left'
                    : isLunging
                      ? getHeroActionMotionClass(unit.jobId, facing)
                      : !battle.paused
                        ? isLowHp
                          ? facing === 'right'
                            ? 'animate-hero-low-hp-right'
                            : 'animate-hero-low-hp-left'
                          : 'animate-breathe'
                        : isLowHp
                          ? 'translate-y-1'
                          : ''
            }`}
          >
            <HeroPixelSprite
              jobId={unit.jobId ?? 'warrior'}
              size={spriteSize}
              facing={facing}
              pose={
                !unit.alive || (isHitting && hitReaction?.kind !== 'guard')
                  ? 'hit'
                  : isCharging || isLunging
                    ? 'attack'
                    : 'normal'
              }
            />
          </div>

          {/* Ground Contact Shadow */}
          <div
            className={`-mt-2 h-3 rounded-full blur-[2px] ${
              !unit.alive
                ? 'w-16 bg-black/45'
                : isLowHp
                  ? 'w-14 bg-[#e11d48]/45'
                  : isMe
                    ? 'w-16 bg-[#e0b354]/45'
                    : 'w-14 bg-black/70'
            }`}
          />
        </div>

        {/* Sleek Floating JRPG Mini HUD under Hero's Feet */}
        <div
          className={`mt-0.5 rounded-md px-1.5 sm:px-2 py-0.5 sm:py-1 backdrop-blur-md border ${
            battle.mode === 'pvp'
              ? total >= 2
                ? 'w-[84px] sm:w-36'
                : 'w-[116px] sm:w-42'
              : total >= 3
                ? 'w-[82px] sm:w-32'
                : total === 2
                  ? 'w-[96px] sm:w-36'
                  : 'w-[122px] sm:w-38'
          } ${
            unit.isBroken
              ? 'bg-[#2a210c]/92 border-[#facc15] shadow-[0_0_12px_rgba(250,204,21,0.35)]'
              : isMe
                ? 'bg-[#121829]/88 border-[#e0b354]/70'
                : isSelectedTarget
                  ? 'bg-[#2a151c]/88 border-[#fb7185]'
                  : 'bg-[#0e1320]/82 border-[#2b354d]/80'
          }`}
        >
          {!unit.isBot && unit.titleId && (() => {
            const titleDef = getTitleDef(unit.titleId);
            return (
              <div
                className="text-[8px] sm:text-[9px] font-display font-bold truncate leading-tight mb-0.5"
                style={{
                  color: titleDef.colorHex,
                  textShadow: `0 0 8px ${titleDef.glowHex}`,
                }}
              >
                《{titleDef.name}》
              </div>
            );
          })()}
          <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px]">
            <span className="font-bold text-[#f3efe6] truncate">
              {unit.name}
              {isMe ? '(你)' : ''}
            </span>
            <span className="text-[9px] sm:text-[10px] text-[#e0b354] shrink-0">{job?.name}</span>
          </div>

          {/* HP bar */}
          <div className="mt-1 h-1.5 rounded-full bg-[#090c14] overflow-hidden">
            <div
              className="h-full transition-all duration-200"
              style={{
                width: `${hpPct}%`,
                backgroundColor: hpPct > 45 ? '#34d399' : hpPct > 22 ? '#f59e0b' : '#f43f5e',
              }}
            />
          </div>

          {/* 10-segment integer Energy crystal strip */}
          <div className="mt-1.5 grid grid-cols-10 gap-0.5">
            {Array.from({ length: unit.maxEnergy }).map((_, eIdx) => (
              <span
                key={eIdx}
                className={`h-1.5 rounded-[1px] transition-all duration-150 ${
                  eIdx < unit.energy
                    ? unit.energy >= 8
                      ? 'bg-[#facc15] shadow-[0_0_4px_rgba(250,204,21,0.75)]'
                      : 'bg-[#38bdf8]'
                    : 'bg-[#1a2234]'
                }`}
              />
            ))}
          </div>

          <div className="mt-0.5 flex items-center justify-between gap-1 text-[9px] sm:text-[10px] font-mono tabular-nums text-[#9ea8bf]">
            <span className="truncate">
              {unit.hp}/{unit.maxHp}
              {unit.buffs.shieldHp > 0 ? `+${unit.buffs.shieldHp}` : ''}
            </span>
            <span
              className={`shrink-0 ${
                unit.energy >= unit.maxEnergy
                  ? 'text-[#fef08a] font-black drop-shadow-[0_0_6px_rgba(250,204,21,0.85)]'
                  : unit.energy >= 8
                    ? 'text-[#fde047] font-bold'
                    : 'text-[#38bdf8]'
              }`}
            >
              {unit.energy >= unit.maxEnergy ? '⚡MAX' : `⚡${unit.energy}/${unit.maxEnergy}`}
            </span>
          </div>

          {(unit.buffs.invincibleMs > 0 ||
            unit.buffs.atkUpMs > 0 ||
            unit.buffs.atkDownMs > 0 ||
            unit.buffs.vulnMs > 0 ||
            unit.isBroken ||
            (unit.buffs.poisonMs ?? 0) > 0 ||
            (unit.buffs.burnMs ?? 0) > 0 ||
            unit.buffs.hasteMs > 0 ||
            unit.buffs.guardMs > 0) && (
            <div className="mt-1 flex flex-wrap items-center gap-1 text-[9px] font-semibold">
              {unit.buffs.invincibleMs > 0 && (
                <span className="text-[#fef08a] font-bold">
                  聖城無敵 {Math.ceil(unit.buffs.invincibleMs / 1000)}s
                </span>
              )}
              {unit.buffs.atkUpMs > 0 && (
                <StatusIconBadge
                  assetKey="status_buff_atk"
                  label="攻UP"
                  seconds={Math.ceil(unit.buffs.atkUpMs / 1000)}
                  toneClass="bg-[#38230c]/90 border-[#f59e0b]/70 text-[#fde68a]"
                />
              )}
              {unit.buffs.atkDownMs > 0 && (
                <span className="px-1 py-0.5 rounded bg-[#3b1520]/90 border border-[#fb7185]/65 text-[#fda4af]">
                  降攻 {Math.ceil(unit.buffs.atkDownMs / 1000)}s
                </span>
              )}
              {(unit.buffs.vulnMs > 0 || unit.isBroken) && (
                <StatusIconBadge
                  assetKey="status_debuff_def"
                  label="破防"
                  seconds={Math.ceil(
                    (unit.isBroken ? unit.breakRemainingMs : unit.buffs.vulnMs) / 1000,
                  )}
                  toneClass="bg-[#27153a]/90 border-[#a855f7]/70 text-[#e9d5ff]"
                />
              )}
              {(unit.buffs.poisonMs ?? 0) > 0 && (
                <StatusIconBadge
                  assetKey="status_poison"
                  label="中毒"
                  seconds={Math.ceil((unit.buffs.poisonMs ?? 0) / 1000)}
                  toneClass="bg-[#1b2e0e]/90 border-[#84cc16]/75 text-[#d9f99d]"
                />
              )}
              {(unit.buffs.burnMs ?? 0) > 0 && (
                <StatusIconBadge
                  assetKey="status_burn"
                  label="灼燒"
                  seconds={Math.ceil((unit.buffs.burnMs ?? 0) / 1000)}
                  toneClass="bg-[#3a160c]/90 border-[#f97316]/75 text-[#fed7aa]"
                />
              )}
              {unit.buffs.hasteMs > 0 && (
                <span className="text-[#38bdf8]">
                  {battle.mode === 'pvp' ? '長詞+1能' : '弱點+1能'}
                </span>
              )}
              {unit.buffs.guardMs > 0 && <span className="text-[#34d399]">減傷</span>}
            </div>
          )}

          {battle.mode === 'pvp' && (
            <div className="mt-1 pt-1 border-t border-[#263047]">
              <div className="flex items-center justify-between text-[10px] font-mono">
                {unit.isBroken ? (
                  <span className="font-bold text-[#fef08a]">
                    BREAK 破防 {(unit.breakRemainingMs / 1000).toFixed(1)}s
                  </span>
                ) : (
                  <span className="text-[#7dd3fc]">護盾 {unit.shields}/{unit.maxShields}</span>
                )}
                {isSelectedTarget && (
                  <span className="text-[#fb7185] font-bold">鎖定中</span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Top PvP Versus Scoreboard (shows Red vs Blue total HP% for 3:00 tie-breaker clarity)
  const renderPvpTopHud = () => {
    const redHp = leftSide.reduce((s, c) => s + c.hp, 0);
    const redMax = Math.max(1, leftSide.reduce((s, c) => s + c.maxHp, 0));
    const blueHp = rightSide.reduce((s, c) => s + c.hp, 0);
    const blueMax = Math.max(1, rightSide.reduce((s, c) => s + c.maxHp, 0));
    const redPct = Math.round((redHp / redMax) * 100);
    const bluePct = Math.round((blueHp / blueMax) * 100);

    return (
      <div className="relative z-20 rounded-lg bg-[#0d111d]/84 backdrop-blur-md border border-[#3c4866]/80 px-2.5 py-1.5 sm:px-4 sm:py-2.5 space-y-1.5 sm:space-y-2">
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 text-[11px] sm:text-xs">
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="font-display font-black text-xs sm:text-sm text-[#fda4af]">紅隊</span>
            <span className="font-mono tabular-nums text-[#f3efe6] font-bold">{redPct}%</span>
            <span className="hidden sm:inline text-[11px] font-mono text-[#94a3b8]">
              ({redHp}/{redMax})
            </span>
          </div>

          <div className="text-[10px] sm:text-[11px] text-[#cbd5e1] flex items-center gap-1.5 min-w-0">
            <span className="text-[#e0b354] font-semibold truncate">
              {activeTarget ? `鎖定：${activeTarget.name}` : '對決中'}
            </span>
            {livingEnemies.length > 1 && (
              <span className="hidden md:inline text-[#94a3b8] shrink-0">· 點擊敵方角色切換目標</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="hidden sm:inline text-[11px] font-mono text-[#94a3b8]">
              ({blueHp}/{blueMax})
            </span>
            <span className="font-mono tabular-nums text-[#f3efe6] font-bold">{bluePct}%</span>
            <span className="font-display font-black text-xs sm:text-sm text-[#7dd3fc]">藍隊</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:gap-3 items-center">
          <div className="h-2 sm:h-2.5 rounded-full bg-[#080b12] border border-[#4c1d2a] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#e11d48] to-[#fb7185] transition-all duration-200"
              style={{ width: `${redPct}%` }}
            />
          </div>
          <div className="h-2 sm:h-2.5 rounded-full bg-[#080b12] border border-[#1d3a5c] overflow-hidden flex justify-end">
            <div
              className="h-full bg-gradient-to-l from-[#0284c7] to-[#38bdf8] transition-all duration-200"
              style={{ width: `${bluePct}%` }}
            />
          </div>
        </div>
      </div>
    );
  };

  // Top Wide Boss HUD Bar + Giant Towering Boss Sprite on the Diorama Right Side
  const singleBoss = battle.mode !== 'pvp' ? rightSide[0] ?? null : null;
  const isBossDangerAtb = Boolean(
    singleBoss &&
      !singleBoss.isBroken &&
      singleBoss.atb >= 80 &&
      !battle.paused &&
      battle.status === 'ongoing',
  );

  // Trigger a crisp tactile crack-pop whenever the Boss loses a shield layer
  useEffect(() => {
    if (!singleBoss) {
      prevBossShieldsRef.current = null;
      return;
    }
    const prev = prevBossShieldsRef.current;
    prevBossShieldsRef.current = singleBoss.shields;
    if (prev !== null && singleBoss.shields < prev) {
      if (bossShieldCrackTimerRef.current) clearTimeout(bossShieldCrackTimerRef.current);
      setBossShieldCrackTs(Date.now());
      bossShieldCrackTimerRef.current = setTimeout(() => {
        bossShieldCrackTimerRef.current = null;
        setBossShieldCrackTs(0);
      }, 420);
    }
  }, [singleBoss?.shields, singleBoss?.id]);

  // Fallen teammates on my team (for thumb-friendly mobile quick-revive hold bar)
  const fallenTeammates = useMemo(
    () =>
      battle.combatants.filter(
        (c) => !c.alive && !c.isMonster && c.team === myTeam && c.id !== myCombatantId,
      ),
    [battle.combatants, myTeam, myCombatantId],
  );

  const handleTriggerSkill = (skillId: string, isUlt: boolean) => {
    sound.playSkillCast(isUlt);
    triggerHaptic(isUlt ? [22, 16, 36] : 16);
    if (skillCastFlashTimerRef.current) clearTimeout(skillCastFlashTimerRef.current);
    setLastCastSkillFlash({ id: skillId, ts: Date.now() });
    skillCastFlashTimerRef.current = setTimeout(() => {
      skillCastFlashTimerRef.current = null;
      setLastCastSkillFlash(null);
    }, 440);
    onCastSkill({
      skillId,
      targetId: activeTarget?.id,
    });
  };

  const renderBossTopHud = (boss: Combatant) => {
    const hpPct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
    const atbPct = Math.max(0, Math.min(100, boss.atb));
    const breakMaxMs = battle.breakDurationMs || 10_000;
    const breakSec = (boss.breakRemainingMs / 1000).toFixed(1);
    const scaling = getBossPartyScaling(battle.partySize || 1);

    return (
      <div className="relative z-20 rounded-lg bg-[#0d111d]/84 backdrop-blur-md border border-[#3c4866]/80 px-2 py-1 sm:px-3.5 sm:py-2 space-y-0.5 sm:space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            <h2 className="font-display text-sm sm:text-lg font-black text-[#f3efe6] leading-none truncate">
              {boss.name}
            </h2>
            <span
              className={`text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${
                battle.bossPhase === 3
                  ? 'text-[#e879f9]'
                  : battle.bossPhase === 2
                    ? 'text-[#fb7185]'
                    : 'text-[#e0b354]'
              }`}
            >
              {battle.bossPhase === 3
                ? '終末三階段'
                : battle.bossPhase === 2
                  ? '狂暴二階段'
                  : '第一階段'}
            </span>
            {(battle.stageId === 'babel_abyss' || battle.bossPhase >= 2) && (
              <span
                className={`text-[10px] sm:text-[11px] font-bold px-1.5 py-0.5 rounded border whitespace-nowrap ${
                  battle.bossPhase === 3
                    ? 'bg-[#2a0b3c]/90 border-[#facc15]/80 text-[#fef08a]'
                    : battle.stageId === 'ancient_forest'
                      ? 'bg-[#0c2918]/90 border-[#4ade80]/75 text-[#bbf7d0]'
                      : battle.stageId === 'ember_ruins'
                        ? 'bg-[#331109]/90 border-[#fb923c]/80 text-[#fed7aa]'
                        : battle.stageId === 'astral_sanctum'
                          ? 'bg-[#111b3d]/90 border-[#38bdf8]/80 text-[#bae6fd]'
                          : battle.bossPhase === 2
                            ? 'bg-[#320c2c]/90 border-[#e879f9]/75 text-[#f5d0fe]'
                            : 'bg-[#1a1333]/90 border-[#a855f7]/60 text-[#d8b4fe]'
                }`}
              >
                {getBossFormLabel(boss.monsterKey, battle.bossPhase)}
              </span>
            )}
            <span className="text-[10px] font-mono text-[#9ea8bf] hidden md:inline">
              · {scaling.tierLabel}（{scaling.partySize}人 / HP ×{scaling.hpMultiplier.toFixed(2)}）
            </span>
            {boss.buffs.atkUpMs > 0 && (
              <StatusIconBadge
                assetKey="status_buff_atk"
                label="攻UP"
                seconds={Math.ceil(boss.buffs.atkUpMs / 1000)}
                toneClass="bg-[#38230c]/90 border-[#f59e0b]/70 text-[#fde68a]"
                size="md"
              />
            )}
            {(boss.buffs.vulnMs > 0 || boss.isBroken) && (
              <StatusIconBadge
                assetKey="status_debuff_def"
                label={boss.isBroken ? '破防' : '看破+20%'}
                seconds={Math.ceil(
                  (boss.isBroken ? boss.breakRemainingMs : boss.buffs.vulnMs) / 1000,
                )}
                toneClass="bg-[#27153a]/90 border-[#a855f7]/75 text-[#e9d5ff]"
                size="md"
              />
            )}
            {(boss.buffs.poisonMs ?? 0) > 0 && (
              <StatusIconBadge
                assetKey="status_poison"
                label="中毒"
                seconds={Math.ceil((boss.buffs.poisonMs ?? 0) / 1000)}
                toneClass="bg-[#1b2e0e]/90 border-[#84cc16]/75 text-[#d9f99d]"
                size="md"
              />
            )}
            {(boss.buffs.burnMs ?? 0) > 0 && (
              <StatusIconBadge
                assetKey="status_burn"
                label="灼燒"
                seconds={Math.ceil((boss.buffs.burnMs ?? 0) / 1000)}
                toneClass="bg-[#3a160c]/90 border-[#f97316]/75 text-[#fed7aa]"
                size="md"
              />
            )}
            {boss.buffs.atkDownMs > 0 && (
              <span className="text-[10px] text-[#c084fc] font-mono font-bold">
                降攻 {Math.ceil(boss.buffs.atkDownMs / 1000)}s
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 font-mono tabular-nums shrink-0">
            <span className="text-[10px] sm:text-[11px] text-[#e2e8f0] whitespace-nowrap">
              <span className="sm:hidden">
                HP {boss.hp.toLocaleString()} ({Math.ceil(hpPct)}%)
              </span>
              <span className="hidden sm:inline">
                HP {boss.hp.toLocaleString()} / {boss.maxHp.toLocaleString()} ({Math.ceil(hpPct)}%)
              </span>
            </span>
            <div
              key={bossShieldCrackTs > 0 ? `shield-crack-${bossShieldCrackTs}` : 'shield-steady'}
              className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded border text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${
                boss.isBroken
                  ? 'bg-[#423210] border-[#facc15] text-[#fef08a]'
                  : 'bg-[#122436] border-[#38bdf8]/60 text-[#7dd3fc]'
              } ${bossShieldCrackTs > 0 ? 'animate-shield-crack-pop' : ''}`}
            >
              <Shield className="w-3 h-3 shrink-0" />
              <span>{boss.isBroken ? 'BREAK 破防' : `護盾 ${boss.shields}/${boss.maxShields}`}</span>
            </div>
          </div>
        </div>

        {/* Merged Row: Compact 2-col HP + ATB on mobile, 3-zone bar on md+ */}
        <div className="grid grid-cols-2 md:grid-cols-12 gap-x-2 gap-y-1 sm:gap-2 items-center">
          <div className="col-span-1 md:col-span-4 md:order-1">
            <div className="relative h-2 sm:h-2.5 rounded-full bg-[#080b12] border border-[#323d56] overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  battle.bossPhase === 3
                    ? 'bg-gradient-to-r from-[#9333ea] via-[#e879f9] to-[#facc15]'
                    : battle.bossPhase === 2
                      ? 'bg-gradient-to-r from-[#e11d48] to-[#fb7185]'
                      : 'bg-gradient-to-r from-[#dc2626] to-[#f97316]'
                }`}
                style={{ width: `${hpPct}%` }}
              />
              {battle.stageId === 'babel_abyss' ? (
                <>
                  <div
                    className="absolute top-0 bottom-0 left-[65%] w-0.5 bg-[#fef08a]/85"
                    title="65% 血量進入二階段：虛空吞噬與滅世蓄力"
                  />
                  <div
                    className="absolute top-0 bottom-0 left-[30%] w-0.5 bg-[#e879f9]/95"
                    title="30% 血量進入終末三階段：終末脈衝與牧者共鳴"
                  />
                </>
              ) : (
                <div
                  className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-[#fef08a]/90"
                  title="50% 血量觸發狂暴二階段並切換弱點"
                />
              )}
            </div>
          </div>

          <div className="col-span-1 md:col-span-4 md:order-3">
            {boss.isBroken ? (
              <div className="flex items-center gap-1">
                <span className="text-[10px] sm:text-[11px] font-bold text-[#fef08a] whitespace-nowrap inline-flex items-center gap-0.5 sm:gap-1">
                  <Zap className="w-3 h-3 text-[#facc15] shrink-0" />
                  <span className="hidden sm:inline">BREAK 1.8× ·</span> {breakSec}s
                </span>
                <div className="flex-1 h-2 rounded-full bg-[#1a1407] border border-[#facc15]/50 overflow-hidden">
                  <div
                    className="h-full bg-[#facc15] transition-all duration-200"
                    style={{ width: `${Math.min(100, (boss.breakRemainingMs / breakMaxMs) * 100)}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-1 sm:gap-1.5">
                <span className="text-[10px] sm:text-[11px] font-semibold text-[#fca5a5] whitespace-nowrap inline-flex items-center gap-0.5 sm:gap-1 truncate max-w-[78px] sm:max-w-none">
                  <Flame className="w-3 h-3 text-[#fb7185] shrink-0" />
                  <span className="truncate">{boss.nextIntent?.name ?? '蓄力'}</span>
                </span>
                <div className="flex-1 h-2 rounded-full bg-[#090c14] border border-[#3a2630] overflow-hidden min-w-[32px]">
                  <div
                    className={`h-full transition-all duration-200 ${
                      atbPct >= 80
                        ? 'bg-gradient-to-r from-[#f59e0b] to-[#ef4444]'
                        : 'bg-gradient-to-r from-[#b91c1c] to-[#f97316]'
                    }`}
                    style={{ width: `${atbPct}%` }}
                  />
                </div>
                <span className="text-[9px] sm:text-[10px] font-mono tabular-nums text-[#cbd5e1] w-6 sm:w-7 text-right shrink-0">
                  {Math.round(atbPct)}%
                </span>
              </div>
            )}
          </div>

          {/* Merged Boss Weaknesses Strip */}
          <div className="col-span-2 md:col-span-4 md:order-2 flex flex-wrap items-center md:justify-center gap-1 sm:gap-1.5">
            <span className="text-[10px] font-bold text-[#e0b354] tracking-wider shrink-0">
              首領弱點
            </span>
            {renderWeaknesses(boss, 'sm')}
          </div>
        </div>

        {/* Optional Tap-to-Inspect Creative Weakness Hint Strip */}
        {(() => {
          if (!inspectedWeaknessId) return null;
          const inspected = boss.weaknesses.find(
            (w) => w.id === inspectedWeaknessId && boss.revealedWeaknessIds.includes(w.id),
          );
          if (!inspected) return null;
          return (
            <button
              type="button"
              onClick={() => setInspectedWeaknessId(null)}
              className="w-full text-left flex items-center justify-between gap-2 px-2.5 py-1 rounded border border-[#e0b354]/55 bg-[#121626]/95 text-[11px] text-[#f3efe6] hover:border-[#facc15] transition-colors cursor-pointer"
            >
              <span className="truncate">
                <strong className="text-[#fde047] mr-1.5">【{inspected.shortLabel}】</strong>
                <span className="text-[#e2d8c5]">{inspected.hintExample ?? inspected.label}</span>
              </span>
              <span className="text-[10px] text-[#94a3b8] shrink-0">收起</span>
            </button>
          );
        })()}

        {/* Boss Signature Mechanic Telemetry Strip (Stage 1 古木再生 / Stage 2 龍息蓄力 / Stage 3 星界律法 & 20s 吞噬) */}
        {(() => {
          const mech = battle.bossMechanic;
          if (!mech) return null;

          // Stage 1 Phase 2: 古木再生
          if (battle.stageId === 'ancient_forest' && battle.bossPhase === 2) {
            const chanMs = mech.regenChannelMs ?? 0;
            const chanMax = mech.regenChannelMaxMs || 8_000;
            if (chanMs > 0) {
              const pct = Math.max(0, Math.min(100, (chanMs / chanMax) * 100));
              return (
                <div className="flex items-center gap-2 px-2 py-1 rounded border border-[#34d399]/75 bg-[#09241b]/90 text-[10px] sm:text-[11px]">
                  <Sprout className="w-3.5 h-3.5 text-[#34d399] shrink-0 animate-pulse" />
                  <span className="font-bold text-[#a7f3d0] whitespace-nowrap">
                    古木再生詠唱中
                  </span>
                  <span className="text-[#6ee7b7] hidden sm:inline truncate">
                    持續回血 · 擊破護盾可中斷
                  </span>
                  <div className="flex-1 h-1.5 rounded-full bg-[#04150f] border border-[#34d399]/40 overflow-hidden min-w-[44px]">
                    <div
                      className="h-full bg-gradient-to-r from-[#10b981] to-[#6ee7b7] transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="font-mono tabular-nums font-bold text-[#a7f3d0] shrink-0">
                    {(chanMs / 1000).toFixed(1)}s
                  </span>
                </div>
              );
            }
            const cdMs = mech.regenCooldownMs ?? 0;
            if (cdMs > 0) {
              return (
                <div className="flex items-center justify-between gap-2 px-2 py-0.5 rounded border border-[#1f4d3d]/60 bg-[#0b1b17]/70 text-[10px] text-[#6ee7b7]">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Sprout className="w-3 h-3 shrink-0" />
                    二階特性：古木再生（破防可中斷回血）
                  </span>
                  <span className="font-mono tabular-nums shrink-0 text-[#a7f3d0]">
                    {boss.isBroken ? '暈眩暫停' : `下次詠唱 ${Math.ceil(cdMs / 1000)}s`}
                  </span>
                </div>
              );
            }
          }

          // Stage 2 & Stage 4 (Abyss Phase 2+): 焚城龍息 / 巴別寂滅吐息蓄力
          if (
            (battle.stageId === 'ember_ruins' || battle.stageId === 'babel_abyss') &&
            (mech.breathChargeMs ?? 0) > 0
          ) {
            const isAbyss = battle.stageId === 'babel_abyss';
            const chargeMs = mech.breathChargeMs ?? 0;
            const chargeMax = mech.breathChargeMaxMs || (isAbyss ? 13_000 : 14_000);
            const pct = Math.max(0, Math.min(100, (chargeMs / chargeMax) * 100));
            return (
              <div
                className={`flex items-center gap-2 px-2 py-1 rounded border text-[10px] sm:text-[11px] ${
                  isAbyss
                    ? 'border-[#e879f9]/90 bg-[#2a0c2e]/95 shadow-[0_0_16px_rgba(232,121,249,0.42)]'
                    : 'border-[#f97316]/85 bg-[#33100b]/95 shadow-[0_0_14px_rgba(249,115,22,0.35)]'
                }`}
              >
                <Flame
                  className={`w-3.5 h-3.5 shrink-0 animate-pulse ${
                    isAbyss ? 'text-[#e879f9]' : 'text-[#fb923c]'
                  }`}
                />
                <span
                  className={`font-black whitespace-nowrap ${
                    isAbyss ? 'text-[#f5d0fe]' : 'text-[#fed7aa]'
                  }`}
                >
                  {isAbyss ? '巴別寂滅吐息蓄力中!' : '焚城龍息蓄力中!'}
                </span>
                <span
                  className={`hidden sm:inline truncate ${
                    isAbyss ? 'text-[#e9d5ff]' : 'text-[#fdba74]'
                  }`}
                >
                  倒數結束前破盾可打斷並觸發反噬重傷
                </span>
                <div
                  className={`flex-1 h-1.5 rounded-full overflow-hidden min-w-[44px] border ${
                    isAbyss
                      ? 'bg-[#120618] border-[#e879f9]/50'
                      : 'bg-[#1a0705] border-[#f97316]/50'
                  }`}
                >
                  <div
                    className={`h-full transition-all duration-200 ${
                      isAbyss
                        ? 'bg-gradient-to-r from-[#9333ea] via-[#e879f9] to-[#fde047]'
                        : 'bg-gradient-to-r from-[#dc2626] via-[#f97316] to-[#fde047]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="font-mono tabular-nums font-black text-[#fef08a] shrink-0">
                  {(chargeMs / 1000).toFixed(1)}s
                </span>
              </div>
            );
          }

          // Stage 3 & Stage 4 (Abyss) Phase 1: 星界律法（深淵另疊加熔岩焦灼）
          if (
            (battle.stageId === 'astral_sanctum' || battle.stageId === 'babel_abyss') &&
            battle.bossPhase === 1 &&
            mech.activeDecree
          ) {
            const isAbyss = battle.stageId === 'babel_abyss';
            const remMs = mech.decreeRemainingMs ?? 0;
            const maxMs = mech.decreeMaxMs || 18_000;
            const pct = Math.max(0, Math.min(100, (remMs / maxMs) * 100));
            const isSilence = mech.activeDecree === 'silence_symbol';
            const isBible = mech.activeDecree === 'bible_trial';
            const title = isBible
              ? '聖言試煉'
              : isSilence
                ? mech.silencedSymbol
                  ? `失語靜默「${mech.silencedSymbol}」`
                  : '失語靜默（已破除）'
                : '長言之律';
            const ruleText = isBible
              ? '僅聖經詞有效（+55%・破盾 +1・全隊回血），非聖經詞 0 傷害'
              : isSilence
                ? mech.silencedSymbol
                  ? `封鎖「${mech.silencedSymbol}」· 避開出詞 +1 能或破盾解除`
                  : '星界結界已粉碎！'
                : '3字以上 +45% 傷害・破盾 +1（2字詞 -20%）';

            return (
              <div
                className={`flex items-center gap-2 px-2 py-1 rounded border text-[10px] sm:text-[11px] ${
                  isBible
                    ? 'border-[#facc15]/70 bg-[#271f0b]/90'
                    : isSilence
                      ? 'border-[#a855f7]/75 bg-[#201033]/90'
                      : 'border-[#38bdf8]/70 bg-[#0d1f33]/90'
                }`}
              >
                {isBible ? (
                  <Sparkles className="w-3.5 h-3.5 text-[#facc15] shrink-0" />
                ) : (
                  <Scale className="w-3.5 h-3.5 text-[#c084fc] shrink-0" />
                )}
                <span className="font-bold text-[#f3efe6] whitespace-nowrap">
                  {isAbyss ? `深淵律法 · ${title}` : `星界律法 · ${title}`}
                </span>
                <span className="text-[#cbd5e1] hidden sm:inline truncate">{ruleText}</span>
                <div className="flex-1 h-1.5 rounded-full bg-[#090d16] border border-[#3a4663]/60 overflow-hidden min-w-[40px]">
                  <div
                    className={`h-full transition-all duration-200 ${
                      isBible
                        ? 'bg-[#facc15]'
                        : isSilence
                          ? 'bg-[#a855f7]'
                          : 'bg-[#38bdf8]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="font-mono tabular-nums font-bold text-[#e2e8f0] shrink-0">
                  {(remMs / 1000).toFixed(1)}s
                </span>
              </div>
            );
          }

          // Stage 3 Phase 2 & Stage 4 (Abyss) Phase 2: 每 20 秒吸收玩家一個注音
          if (
            (battle.stageId === 'astral_sanctum' || battle.stageId === 'babel_abyss') &&
            battle.bossPhase === 2
          ) {
            const cdMs = mech.absorbCooldownMs ?? 20_000;
            const intervalMs = mech.absorbIntervalMs || 20_000;
            const pct = Math.max(0, Math.min(100, ((intervalMs - cdMs) / intervalMs) * 100));
            const urgent = !boss.isBroken && cdMs <= 5_000;
            return (
              <div
                className={`flex items-center gap-2 px-2 py-1 rounded border text-[10px] sm:text-[11px] ${
                  urgent
                    ? 'border-[#fb7185]/85 bg-[#311024]/95'
                    : 'border-[#a855f7]/70 bg-[#1d1030]/90'
                }`}
              >
                <AlertTriangle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    urgent ? 'text-[#fb7185] animate-pulse' : 'text-[#c084fc]'
                  }`}
                />
                <span className="font-bold text-[#f5d0fe] whitespace-nowrap">
                  {battle.stageId === 'babel_abyss'
                    ? '虛空吞噬（每 20s 吸收 1 注音）'
                    : '星界吞噬（每 20s 吸收 1 注音）'}
                </span>
                <div className="flex-1 h-1.5 rounded-full bg-[#0b0714] border border-[#a855f7]/45 overflow-hidden min-w-[44px]">
                  <div
                    className={`h-full transition-all duration-200 ${
                      urgent
                        ? 'bg-gradient-to-r from-[#a855f7] to-[#fb7185]'
                        : 'bg-gradient-to-r from-[#7c3aed] to-[#c084fc]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="font-mono tabular-nums font-bold text-[#fae8ff] shrink-0">
                  {boss.isBroken ? '暈眩暫停' : `${(cdMs / 1000).toFixed(1)}s`}
                </span>
              </div>
            );
          }

          // Stage 4 (Abyss) Phase 3: 終末脈衝（每 10s）＋ 牧者共鳴（全隊小羊冷卻減半）
          if (battle.stageId === 'babel_abyss' && battle.bossPhase === 3) {
            const pulseMs = mech.abyssVoidPulseMs ?? 10_000;
            const pulseInterval = mech.abyssVoidPulseIntervalMs || 10_000;
            const pct = Math.max(0, Math.min(100, ((pulseInterval - pulseMs) / pulseInterval) * 100));
            const urgent = !boss.isBroken && pulseMs <= 3_000;
            return (
              <div className="flex flex-wrap items-center gap-2 px-2 py-1 rounded border border-[#e879f9]/80 bg-gradient-to-r from-[#240d33]/95 via-[#2c1238]/95 to-[#281e0c]/95 text-[10px] sm:text-[11px]">
                <AlertTriangle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    urgent ? 'text-[#fb7185] animate-pulse' : 'text-[#e879f9]'
                  }`}
                />
                <span className="font-bold text-[#f5d0fe] whitespace-nowrap">
                  終末脈衝（每 10s）
                </span>
                <div className="flex-1 h-1.5 rounded-full bg-[#0e0717] border border-[#e879f9]/45 overflow-hidden min-w-[44px]">
                  <div
                    className={`h-full transition-all duration-200 ${
                      urgent
                        ? 'bg-gradient-to-r from-[#e879f9] to-[#fb7185]'
                        : 'bg-gradient-to-r from-[#9333ea] to-[#e879f9]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="font-mono tabular-nums font-bold text-[#fae8ff] shrink-0">
                  {boss.isBroken ? '暈眩暫停' : `${(pulseMs / 1000).toFixed(1)}s`}
                </span>
                {mech.lambResonanceActive && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#36280d]/95 border border-[#facc15]/80 text-[10px] font-black text-[#fef08a] whitespace-nowrap shrink-0">
                    <Sparkles className="w-3 h-3 text-[#facc15]" />
                    牧者共鳴・小羊冷卻減半
                  </span>
                )}
              </div>
            );
          }

          return null;
        })()}
      </div>
    );
  };

  const renderBossOnStage = (boss: Combatant) => {
    const floaters = floatersByTarget.get(boss.id) ?? [];
    const chargeTs = chargingIds[boss.id] ?? 0;
    const lungeTs = lungingIds[boss.id] ?? 0;
    const hitReaction = hitReactions[boss.id] ?? null;
    const hitTs = hitReaction?.timestamp ?? 0;
    const isCharging = chargeTs > 0;
    const isLunging = lungeTs > 0;
    const isHitting = Boolean(hitReaction);
    const bossSpriteSize = Math.max(
      76,
      Math.min(
        188,
        Math.round(stageHeight * 0.45),
        Math.round(stageWidth * (leftSide.length >= 2 ? 0.28 : 0.36)),
      ),
    );

    return (
      <div className="relative flex flex-col items-center justify-end select-none max-w-full">
        {/* Orbiting Golden Stun Stars when BROKEN */}
        {boss.isBroken && (
          <div className="mb-1 flex items-center gap-3">
            <span className="text-lg text-[#facc15] animate-stun-orbit">✦</span>
            <span className="text-xs font-black text-[#fef08a] tracking-wider">
              BREAK 暈眩
            </span>
            <span
              className="text-lg text-[#fef08a] animate-stun-orbit"
              style={{ animationDelay: '0.7s' }}
            >
              ✦
            </span>
          </div>
        )}

        {/* Enraged Phase 2 & Threat Aura Behind Boss + Floating Damage Numbers anchored on Boss body */}
        <div className="relative flex flex-col items-center">
          {/* Floating Damage / Break Numbers anchored on Boss sprite with physics parabolic bounce */}
          {floaters.length > 0 && (
            <div className="absolute top-2 left-1/2 z-30 pointer-events-none">
              {floaters.slice(-3).map((ev, eIdx) => {
                const isBigBounce = ev.tone === 'crit' || ev.tone === 'break' || ev.tone === 'weak';
                return (
                  <span
                    key={ev.id}
                    style={
                      {
                        marginTop: `${eIdx * -22}px`,
                        '--arc-x': getFloatingArcX(ev.id, eIdx),
                      } as CSSProperties
                    }
                    className={`block ${
                      isBigBounce ? 'animate-float-crit-bounce' : 'animate-float-parabola'
                    } font-display font-black whitespace-nowrap drop-shadow-[0_3px_10px_rgba(0,0,0,0.95)] ${
                      ev.tone === 'break'
                        ? 'text-[#facc15] text-2xl'
                        : ev.tone === 'crit'
                          ? 'text-[#fef08a] text-2xl drop-shadow-[0_0_12px_rgba(239,68,68,0.95)]'
                          : ev.tone === 'weak'
                            ? 'text-[#38bdf8] text-lg'
                            : ev.tone === 'poison'
                              ? 'text-[#a3e635] text-lg'
                              : ev.tone === 'burn'
                                ? 'text-[#fb923c] text-lg'
                                : ev.tone === 'debuff'
                                  ? 'text-[#c084fc] text-base'
                                  : ev.tone === 'damage'
                                    ? 'text-[#fb7185] text-xl'
                                    : 'text-[#fde68a] text-base'
                    }`}
                  >
                    {ev.value}
                  </span>
                );
              })}
            </div>
          )}

          {battle.bossPhase === 2 && !boss.isBroken && (
            <div
              className={`absolute -inset-5 rounded-full bg-radial blur-md pointer-events-none ${
                boss.monsterKey === 'babel_leviathan'
                  ? 'from-[#d946ef]/42 via-[#e11d48]/20 to-transparent'
                  : boss.monsterKey === 'forest_treant'
                    ? 'from-[#22c55e]/38 via-[#facc15]/16 to-transparent'
                    : boss.monsterKey === 'astral_archon'
                      ? 'from-[#38bdf8]/40 via-[#818cf8]/20 to-transparent'
                      : 'from-[#f97316]/42 via-[#dc2626]/20 to-transparent'
              }`}
            />
          )}
          {battle.bossPhase === 3 && !boss.isBroken && (
            <div className="absolute -inset-7 rounded-full bg-radial from-[#facc15]/32 via-[#c026d3]/38 to-transparent blur-md animate-pulse pointer-events-none" />
          )}
          {/* Rotating Phase-2/3 Elemental Awakened Sigil Halo behind ALL Chapter Bosses */}
          {battle.bossPhase >= 2 && !boss.isBroken && (() => {
            const evoMeta = BOSS_PHASE_EVOLUTION_BY_STAGE[battle.stageId];
            const outerStroke =
              battle.bossPhase === 3 ? '#facc15' : evoMeta?.phase2HaloOuterHex ?? '#f97316';
            const innerStroke =
              battle.bossPhase === 3 ? '#e879f9' : evoMeta?.phase2HaloInnerHex ?? '#fde047';
            return (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-4 z-[2] flex items-center justify-center opacity-85"
              >
                <svg
                  viewBox="0 0 200 200"
                  className={`w-full h-full ${battle.paused ? '' : 'animate-abyss-eclipse-halo'}`}
                  fill="none"
                >
                  <circle
                    cx="100"
                    cy="100"
                    r="88"
                    stroke={outerStroke}
                    strokeWidth="2.5"
                    strokeDasharray="14 8"
                    opacity="0.88"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r="72"
                    stroke={innerStroke}
                    strokeWidth="2"
                    strokeDasharray="6 10"
                    opacity="0.78"
                  />
                  {(battle.bossPhase === 3 || boss.monsterKey === 'astral_archon') && (
                    <>
                      <polygon
                        points="100,14 174,142 26,142"
                        stroke={outerStroke}
                        strokeWidth="1.8"
                        opacity="0.62"
                      />
                      <polygon
                        points="100,186 26,58 174,58"
                        stroke={innerStroke}
                        strokeWidth="1.8"
                        opacity="0.62"
                      />
                    </>
                  )}
                </svg>
              </div>
            );
          })()}
          {battle.stageId === 'ancient_forest' &&
            (battle.bossMechanic?.regenChannelMs ?? 0) > 0 &&
            !boss.isBroken && (
              <div className="absolute -inset-6 rounded-full bg-radial from-[#34d399]/35 via-[#10b981]/15 to-transparent blur-md animate-pulse pointer-events-none" />
            )}
          {(battle.stageId === 'ember_ruins' || battle.stageId === 'babel_abyss') &&
            (battle.bossMechanic?.breathChargeMs ?? 0) > 0 &&
            !boss.isBroken && (
              <div
                className={`absolute -inset-6 rounded-full bg-radial blur-md animate-pulse pointer-events-none ${
                  battle.stageId === 'babel_abyss'
                    ? 'from-[#e879f9]/50 via-[#9333ea]/25 to-transparent'
                    : 'from-[#f97316]/45 via-[#dc2626]/22 to-transparent'
                }`}
              />
            )}
          {boss.atb >= 82 && !boss.isBroken && (
            <div className="absolute -inset-3 rounded-full border-2 border-[#fb7185]/70 animate-ping pointer-events-none opacity-40" />
          )}

          {/* Boss Local Hit / Heavy Weakness / BREAK Shield-Shatter Debris Overlay */}
          {hitReaction && (
            <UnitHitReactionOverlay
              reaction={hitReaction}
              isBoss={true}
              monsterKey={boss.monsterKey ?? 'forest_treant'}
              facing="left"
            />
          )}
          {/* Anchored Boss Status / DoT / Debuff Pixel Overlays */}
          <UnitStatusBurstOverlay bursts={unitStatusBursts[boss.id] ?? []} isBoss={true} />
          {/* Persistent Cracked-Shield Ambient Cue when Boss is BROKEN */}
          {boss.isBroken && <BossBreakAmbientOverlay paused={battle.paused} />}

          {/* Boss Attack Motion Afterimage Ghosts */}
          {isLunging && !isHitting && (
            <>
              <div
                key={`boss_aft1_${boss.id}_${lungeTs}`}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[8] flex items-center justify-center animate-sprite-afterimage-left-1"
                style={{
                  filter: `brightness(1.65) drop-shadow(0 0 18px ${lungeTints[boss.id] ?? '#fb7185'})`,
                }}
              >
                <MonsterPixelSprite
                  monsterKey={boss.monsterKey ?? 'forest_treant'}
                  size={bossSpriteSize}
                  facing="left"
                  pose="attack"
                  bossPhase={battle.bossPhase}
                />
              </div>
              <div
                key={`boss_aft2_${boss.id}_${lungeTs}`}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[7] flex items-center justify-center animate-sprite-afterimage-left-2"
                style={{
                  filter: `brightness(1.85) blur(1.5px) drop-shadow(0 0 24px ${lungeTints[boss.id] ?? '#fb7185'})`,
                }}
              >
                <MonsterPixelSprite
                  monsterKey={boss.monsterKey ?? 'forest_treant'}
                  size={bossSpriteSize}
                  facing="left"
                  pose="attack"
                  bossPhase={battle.bossPhase}
                />
              </div>
            </>
          )}

          <div
            data-boss-vortex-anchor="true"
            key={`${boss.id}_${chargeTs}_${lungeTs}_${hitTs}_${boss.isBroken ? 'brk' : 'ok'}_${abyssTransformCutIn?.key ?? 0}_${bossDevourGulpTs}`}
            className={`relative z-10 ${
              abyssTransformCutIn
                ? 'animate-abyss-transform-burst'
                : bossDevourGulpTs > 0
                  ? 'animate-boss-devour-gulp'
                  : isHitting && hitReaction
                    ? getBossHitMotionClass(boss.monsterKey, hitReaction.kind, battle.bossPhase)
                    : isCharging
                      ? 'animate-actor-charge-left'
                      : isLunging
                        ? getBossActionMotionClass(boss.monsterKey, battle.bossPhase)
                        : boss.isBroken
                          ? battle.paused
                            ? 'translate-y-3 -rotate-5 opacity-85'
                            : 'animate-boss-broken-stagger'
                          : !battle.paused
                            ? getBossIdleMotionClass(boss.monsterKey, battle.bossPhase)
                            : ''
            }`}
          >
            <MonsterPixelSprite
              monsterKey={boss.monsterKey ?? 'forest_treant'}
              size={bossSpriteSize}
              facing="left"
              bossPhase={battle.bossPhase}
              pose={
                boss.isBroken || (isHitting && hitReaction?.kind !== 'guard')
                  ? 'hit'
                  : isCharging || isLunging || Boolean(abyssTransformCutIn)
                    ? 'attack'
                    : 'normal'
              }
            />
          </div>

          {/* Dramatic Diorama Magic Circle Shadow under Boss */}
          <div
            className={`-mt-3 sm:-mt-4 w-[108%] min-w-[90px] max-w-[208px] h-5 sm:h-7 rounded-full blur-[3px] border ${
              boss.isBroken
                ? 'bg-[#facc15]/25 border-[#facc15]/50'
                : battle.bossPhase === 3
                  ? 'bg-[#a855f7]/35 border-[#e879f9]/60'
                  : battle.bossPhase === 2
                    ? 'bg-[#e11d48]/35 border-[#fb7185]/50'
                    : 'bg-black/75 border-[#e0b354]/25'
            }`}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="battle-cockpit-shell overflow-x-hidden flex flex-col bg-[#0d1018] text-[#f3efe6]">
      {/* SLIM TOP BAR: Stage / Live Countdown Timer / Audio + Pause + Exit */}
      <header className="shrink-0 z-30 border-b border-[#e0b354]/20 bg-[#0d1018]/95 backdrop-blur-md">
        <div className="max-w-[1380px] mx-auto px-2 sm:px-4 py-1 sm:py-1.5 flex items-center justify-between gap-1.5 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <span className="font-display text-xs sm:text-sm font-bold text-[#e0b354] truncate">
              {battle.mode === 'pvp' ? '即時競技場' : `${stage.chapter} · ${stage.name}`}
            </span>
            <span aria-hidden="true" className="text-[#475569] hidden sm:inline">·</span>
            <span className="text-xs text-[#9ea8bf] hidden sm:inline whitespace-nowrap">
              {battle.paused
                ? '戰鬥暫停中'
                : battle.mode === 'pvp'
                  ? '3 分鐘即時對決'
                  : battle.bossPhase === 3
                    ? '終末三階段（牧者共鳴啟動）'
                    : battle.bossPhase === 2
                      ? '狂暴二階段（弱點已切換）'
                      : '單一 Boss 限時討伐'}
            </span>
          </div>

          {/* Center: Prominent Live Countdown */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-0.5 rounded-md border ${
                battle.paused
                  ? 'bg-[#2a2212] border-[#e0b354]'
                  : 'bg-[#141927] border-[#3a4562]'
              }`}
            >
              <Clock className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${battle.paused ? 'text-[#facc15]' : timerColor}`} />
              <span
                className={`font-mono tabular-nums text-sm sm:text-base font-black tracking-wider ${
                  battle.paused ? 'text-[#fef08a]' : timerColor
                }`}
              >
                {formatTimer(battle.timeRemainingMs)}
              </span>
            </div>
            <div className="hidden md:flex items-center gap-2 text-xs font-mono tabular-nums text-[#94a3b8]">
              <span>出詞 {battle.castHistory.length}</span>
              <span aria-hidden="true">·</span>
              <span>破防 {battle.totalBreaks}</span>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {onToggleBgm && (
              <button
                type="button"
                onClick={onToggleBgm}
                className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  bgmEnabled
                    ? 'border-[#e0b354]/45 bg-[#1a2030] text-[#f3e5c0] hover:border-[#e0b354] hover:text-white'
                    : 'border-[#38435b] bg-[#141927] text-[#7c8599] hover:border-[#64748b] hover:text-[#cbd5e1]'
                }`}
                title={
                  bgmEnabled
                    ? `關閉背景音樂（現正播放：${bgmTrackLabel ?? '旅途配樂'}）`
                    : `開啟背景音樂（${bgmTrackLabel ?? '旅途配樂'}）`
                }
                aria-label={bgmEnabled ? '關閉背景音樂' : '開啟背景音樂'}
              >
                <Music className={`w-3.5 h-3.5 ${bgmEnabled ? 'text-[#e0b354]' : 'opacity-60'}`} />
                <span className="hidden sm:inline">{bgmEnabled ? '音樂' : '靜音'}</span>
              </button>
            )}

            {onToggleSfx && (
              <button
                type="button"
                onClick={onToggleSfx}
                className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  !sfxMuted
                    ? 'border-[#38435b] bg-[#1a2030] text-[#cbd5e1] hover:border-[#e0b354]/70 hover:text-white'
                    : 'border-[#38435b] bg-[#141927] text-[#7c8599] hover:border-[#64748b] hover:text-[#cbd5e1]'
                }`}
                title={sfxMuted ? '開啟戰鬥音效' : '關閉戰鬥音效'}
                aria-label={sfxMuted ? '開啟戰鬥音效' : '關閉戰鬥音效'}
              >
                {sfxMuted ? <VolumeX className="w-3.5 h-3.5 opacity-70" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span className="hidden lg:inline">{sfxMuted ? '關音' : '音效'}</span>
              </button>
            )}

            {/* Pause / Resume Button (hidden in PvP to prevent match grief-pausing) */}
            {battle.status === 'ongoing' && battle.mode !== 'pvp' && (
              <button
                type="button"
                onClick={() => {
                  sound.playCursor();
                  onTogglePause();
                }}
                className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  battle.paused
                    ? 'bg-[#e0b354] border-[#fef08a] text-[#11131a] hover:bg-[#f2ca70]'
                    : 'border-[#e0b354]/60 bg-[#1a2030] text-[#fef08a] hover:border-[#e0b354] hover:bg-[#232b40]'
                }`}
                title="暫停／繼續遊戲（快速鍵 Esc）"
                aria-label={battle.paused ? '繼續遊戲' : '暫停遊戲'}
              >
                {battle.paused ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span className="hidden min-[380px]:inline">繼續</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span className="hidden min-[380px]:inline">暫停</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onExit}
              aria-label="離開戰鬥"
              title="離開戰鬥"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded border border-[#38435b] text-xs font-medium text-[#cbd5e1] hover:border-[#fb7185] hover:text-[#fecdd3] cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden min-[380px]:inline">離開</span>
            </button>
          </div>
        </div>
      </header>

      {/* Server Error Strip */}
      {serverError && (
        <div className="shrink-0 bg-[#31161d] border-b border-[#fb7185]/40 px-4 py-1.5 text-xs text-[#fecdd3] flex items-center justify-between max-w-[1380px] mx-auto w-full">
          <span>{serverError}</span>
          {onClearServerError && (
            <button
              type="button"
              onClick={onClearServerError}
              className="underline hover:text-white cursor-pointer ml-4"
            >
              關閉
            </button>
          )}
        </div>
      )}

      {/* RESPONSIVE SINGLE-VIEWPORT / MOBILE-FRIENDLY MAIN COCKPIT */}
      <main
        ref={cockpitMainRef}
        className="flex-1 min-h-0 max-w-[1380px] w-full mx-auto px-2 sm:px-3 py-1 sm:py-1.5 flex flex-col gap-1.5 sm:gap-2 will-change-transform origin-center"
      >
        {/* DYNAMIC HD-2D DIORAMA BATTLE STAGE (never remounts; inner cameraRigRef smoothly shakes & micro-zooms at 60fps!) */}
        <section
          ref={stageSectionRef}
          className={`battle-stage-box relative flex-1 rounded-xl overflow-hidden border shadow-[0_14px_38px_rgba(0,0,0,0.65)] flex flex-col transition-colors duration-200 ${
            isBossDangerAtb
              ? 'border-[#ef4444]/85 animate-boss-danger-rim'
              : 'border-[#e0b354]/45'
          }`}
          style={{ background: STAGE_FALLBACK_GRADIENTS[battle.stageId] }}
        >
          <div
            ref={cameraRigRef}
            className="relative flex-1 min-h-0 flex flex-col justify-between p-1.5 sm:p-3 will-change-transform origin-center"
          >
            {/* Painted HD-2D Backdrop overscaled slightly so peak camera shake/tilt never exposes stage edges */}
            {!backdropError && (
              <img
                src={STAGE_BACKDROPS[battle.stageId]}
                alt={stage.name}
                referrerPolicy="no-referrer"
                onError={() => setBackdropError(true)}
                className="absolute inset-0 w-full h-full object-cover object-center opacity-80 pointer-events-none scale-[1.07]"
              />
            )}
          {/* Volumetric Diagonal HD-2D God-Rays tinted by Biome */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div
              className="hd2d-godray absolute -top-12 left-[14%] w-40 h-[135%]"
              style={{
                background:
                  battle.stageId === 'ancient_forest'
                    ? 'linear-gradient(180deg, rgba(254, 240, 138, 0.24) 0%, rgba(74, 222, 128, 0.1) 55%, transparent 100%)'
                    : battle.stageId === 'ember_ruins'
                      ? 'linear-gradient(180deg, rgba(251, 146, 60, 0.24) 0%, rgba(239, 68, 68, 0.1) 55%, transparent 100%)'
                      : battle.stageId === 'babel_abyss'
                        ? 'linear-gradient(180deg, rgba(232, 121, 249, 0.26) 0%, rgba(147, 51, 234, 0.12) 55%, transparent 100%)'
                        : 'linear-gradient(180deg, rgba(186, 230, 253, 0.26) 0%, rgba(129, 140, 248, 0.12) 55%, transparent 100%)',
              }}
            />
            <div
              className="hd2d-godray absolute -top-12 left-[48%] w-52 h-[135%]"
              style={{
                animationDelay: '2.4s',
                background:
                  battle.stageId === 'ancient_forest'
                    ? 'linear-gradient(180deg, rgba(254, 249, 195, 0.18) 0%, rgba(52, 211, 153, 0.08) 60%, transparent 100%)'
                    : battle.stageId === 'ember_ruins'
                      ? 'linear-gradient(180deg, rgba(253, 224, 71, 0.18) 0%, rgba(249, 115, 22, 0.08) 60%, transparent 100%)'
                      : battle.stageId === 'babel_abyss'
                        ? 'linear-gradient(180deg, rgba(250, 204, 21, 0.22) 0%, rgba(192, 132, 252, 0.1) 60%, transparent 100%)'
                        : 'linear-gradient(180deg, rgba(224, 242, 254, 0.2) 0%, rgba(56, 189, 248, 0.08) 60%, transparent 100%)',
              }}
            />
          </div>
          <div className="absolute inset-0 hd2d-vignette pointer-events-none" />
          {/* Dynamic Weather & Day-Night HD-2D Lighting Overlay */}
          <StageAtmosphereOverlay atmosphere={battle.atmosphere} paused={battle.paused} />
          {/* Illuminated HD-2D Perspective Battleground Floor Plane */}
          <div className="absolute inset-x-0 bottom-0 h-[46%] hd2d-diorama-floor pointer-events-none" />
          <div className="absolute inset-x-8 bottom-[36%] h-px bg-gradient-to-r from-transparent via-[#e0b354]/22 to-transparent pointer-events-none" />

          {/* Stage-specific HD-2D Breathing Volumetric Ambient Shimmer (Thermal / Forest / Aurora / Abyss Corona) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[4] opacity-75 transition-opacity duration-700"
            style={{
              background:
                battle.stageId === 'ember_ruins'
                  ? 'radial-gradient(ellipse 75% 42% at 62% 96%, rgba(251, 146, 60, 0.24) 0%, rgba(220, 38, 38, 0.1) 48%, transparent 78%)'
                  : battle.stageId === 'babel_abyss'
                    ? 'radial-gradient(ellipse 68% 46% at 74% 48%, rgba(192, 132, 252, 0.24) 0%, rgba(250, 204, 21, 0.1) 44%, transparent 78%)'
                    : battle.stageId === 'astral_sanctum'
                      ? 'radial-gradient(ellipse 76% 42% at 54% 18%, rgba(56, 189, 248, 0.22) 0%, rgba(129, 140, 248, 0.11) 48%, transparent 78%)'
                      : 'radial-gradient(ellipse 74% 42% at 52% 90%, rgba(74, 222, 128, 0.18) 0%, rgba(254, 240, 138, 0.08) 46%, transparent 76%)',
            }}
          />

          {/* Live Combat VFX Layer (flying word-rune projectiles, slashes, meteors, arrows, holy pillars, boss shockwaves) */}
          <BattleStageVfx
            stageId={battle.stageId}
            paused={battle.paused}
            hasTopHud={Boolean(singleBoss) || battle.mode === 'pvp'}
            wordVfxList={wordVfxList}
            skillVfx={activeSkillVfx}
            skillImpactReady={skillImpactReady}
          />

          {/* Live 60fps Battlefield Canvas VFX (tapered slash arcs, comets, floor-bouncing sparks, BREAK shards, Finisher) */}
          <BattleStageCanvasVfx bursts={stageCanvasBursts} paused={battle.paused} />

          {/* HD-2D Cinematic Depth-of-Field Spotlight & Subtle Letterbox Framing during Ultimates, Abyss Transforms, or Boss Breath Charge */}
          {(Boolean(activeSkillVfx?.isUltimate) ||
            Boolean(abyssTransformCutIn) ||
            Boolean(
              singleBoss &&
                !singleBoss.isBroken &&
                (battle.bossMechanic?.breathChargeMs ?? 0) > 0,
            )) && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[24]">
              <div
                className="absolute inset-0 transition-opacity duration-300"
                style={{
                  background:
                    'radial-gradient(ellipse 68% 64% at 52% 54%, transparent 38%, rgba(4, 6, 14, 0.52) 100%)',
                }}
              />
              <div className="absolute inset-x-0 top-0 h-2.5 sm:h-3.5 bg-gradient-to-b from-black/85 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 h-2.5 sm:h-3.5 bg-gradient-to-t from-black/85 to-transparent" />
            </div>
          )}

          {/* High-Combo Adrenaline Speedlines (WORD COMBO >= 5) */}
          {wordCombo.count >= 5 && battle.status === 'ongoing' && !battle.paused && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[26] animate-aaa-speedlines"
              style={{
                background:
                  wordCombo.count >= 10
                    ? 'repeating-conic-gradient(from 0deg at 50% 50%, rgba(253,224,71,0.16) 0deg 2deg, transparent 2deg 14deg)'
                    : 'repeating-conic-gradient(from 0deg at 50% 50%, rgba(251,146,60,0.13) 0deg 2deg, transparent 2deg 16deg)',
                WebkitMaskImage:
                  'radial-gradient(ellipse 64% 62% at 50% 50%, transparent 56%, black 98%)',
                maskImage:
                  'radial-gradient(ellipse 64% 62% at 50% 50%, transparent 56%, black 98%)',
              }}
            />
          )}

          {/* RGB Chromatic Aberration Impact Split Flash */}
          {chromaticFlash && (
            <div
              key={`chromatic_${chromaticFlash.key}`}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[36] animate-aaa-chromatic"
              style={{
                boxShadow: chromaticFlash.heavy
                  ? 'inset 7px 0 26px rgba(34, 211, 238, 0.55), inset -7px 0 26px rgba(244, 63, 94, 0.55), inset 0 0 42px rgba(254, 240, 138, 0.28)'
                  : 'inset 4px 0 18px rgba(34, 211, 238, 0.42), inset -4px 0 18px rgba(244, 63, 94, 0.42)',
                background: chromaticFlash.heavy
                  ? 'radial-gradient(circle at 62% 52%, rgba(255, 255, 255, 0.24) 0%, transparent 58%)'
                  : 'transparent',
              }}
            />
          )}

          {/* Boss Finisher Slow-Mo White-Gold Dissolution Flash & Callout */}
          {finisherBannerKey !== null && (
            <div
              key={`finisher_${finisherBannerKey}`}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[42] flex items-center justify-center overflow-hidden"
            >
              <div
                className="absolute inset-0 animate-aaa-finisher-flash"
                style={{
                  background:
                    'radial-gradient(circle at 72% 52%, rgba(255, 255, 255, 0.92) 0%, rgba(253, 224, 71, 0.58) 34%, rgba(245, 158, 11, 0.22) 66%, transparent 100%)',
                }}
              />
              <div className="animate-aaa-finisher-banner relative px-7 py-2.5 text-center">
                <div className="text-[11px] font-mono font-black tracking-[0.38em] text-amber-200 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                  DIVINE FINISHER
                </div>
                <div className="font-display text-3xl sm:text-5xl font-black italic tracking-widest bg-gradient-to-b from-white via-amber-200 to-amber-500 bg-clip-text text-transparent drop-shadow-[0_4px_20px_rgba(251,191,36,0.95)]">
                  討伐成功
                </div>
              </div>
            </div>
          )}

          {/* Lamb Headbutt Clear Impact Callout Stamp (咩咩頭槌破盾：立即明確顯示削盾 / BREAK 破防 / 延長) */}
          {lambBonkBanner && (
            <div
              key={`lamb_bonk_${lambBonkBanner.key}`}
              aria-hidden="true"
              className="pointer-events-none absolute right-[10%] sm:right-[15%] top-[24%] sm:top-[22%] z-[38] animate-aaa-combo-pop"
            >
              <div
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md border-2 backdrop-blur-md shadow-[0_0_24px_rgba(0,0,0,0.75)] ${
                  lambBonkBanner.outcome === 'break'
                    ? 'bg-[#2b1a04]/95 border-[#fde047] text-[#fef08a] shadow-[0_0_28px_rgba(250,204,21,0.85)]'
                    : lambBonkBanner.outcome === 'extend'
                      ? 'bg-[#082032]/95 border-[#38bdf8] text-[#e0f2fe] shadow-[0_0_24px_rgba(56,189,248,0.75)]'
                      : 'bg-[#2a1206]/95 border-[#fb923c] text-[#ffedd5] shadow-[0_0_24px_rgba(251,146,60,0.8)]'
                }`}
              >
                <Shield className="w-4 h-4 shrink-0 text-[#fde047]" />
                <div className="leading-tight">
                  <div className="text-[10px] font-black tracking-wider opacity-90">
                    {lambBonkBanner.petName} · 咩咩頭槌
                  </div>
                  <div className="text-xs sm:text-sm font-black whitespace-nowrap">
                    {lambBonkBanner.outcome === 'break'
                      ? '護盾擊碎！觸發 BREAK 破防！'
                      : lambBonkBanner.outcome === 'extend'
                        ? '破防延長 +1.0 秒！'
                        : `護盾 -1（剩餘 ${lambBonkBanner.shieldsAfter} 層）`}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Escalating WORD COMBO Chain Meter */}
          <WordComboMeter
            combo={wordCombo.count}
            expiresAt={wordCombo.expiresAt}
            windowMs={WORD_COMBO_WINDOW_MS}
            paused={battle.paused}
            hasTopHud={Boolean(singleBoss) || battle.mode === 'pvp'}
          />

          {/* Top Boss Raid HUD Bar (Solo & Co-op) OR PvP Versus Scoreboard */}
          {singleBoss ? (
            <div className="relative z-20 shrink-0">
              {renderBossTopHud(singleBoss)}
              <div className="hidden lg:block absolute top-full left-0 mt-1 pointer-events-none">
                <StageAtmosphereHud atmosphere={battle.atmosphere} />
              </div>
            </div>
          ) : battle.mode === 'pvp' ? (
            <div className="relative z-20 shrink-0">
              {renderPvpTopHud()}
              <div className="hidden lg:block absolute top-full left-0 mt-1 pointer-events-none">
                <StageAtmosphereHud atmosphere={battle.atmosphere} />
              </div>
            </div>
          ) : null}

          {/* Dramatic Phase 2 / Phase 3 Banner */}
          {battle.phaseBanner && (
            <div className="relative z-30 mt-2 px-4 py-2 rounded-md bg-[#3c121d]/95 border border-[#fb7185] text-center font-display text-sm sm:text-base font-bold text-[#fecdd3] shadow-[0_0_24px_rgba(251,113,133,0.45)] flex items-center justify-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#facc15] shrink-0" />
              <span>{battle.phaseBanner.text}</span>
            </div>
          )}

          {/* Non-blocking Universal HD-2D Boss Form Evolution Cut-In Overlay (All 4 Bosses Phase 2 & Babel Phase 3) */}
          {abyssTransformCutIn && (() => {
            const evoMeta = BOSS_PHASE_EVOLUTION_BY_STAGE[battle.stageId];
            if (!evoMeta) return null;
            const isPhase3 = abyssTransformCutIn.phase === 3;
            const borderHex = isPhase3 ? '#facc15' : evoMeta.phase2PrimaryHex;
            const kickerText = isPhase3
              ? evoMeta.phase3EnKicker ?? 'AWAKENING · PHASE III'
              : evoMeta.phase2EnKicker;
            const headlineText = isPhase3
              ? evoMeta.phase3Headline ?? evoMeta.phase2Headline
              : evoMeta.phase2Headline;
            const subtitleText = isPhase3
              ? evoMeta.phase3Subtitle ?? evoMeta.phase2Subtitle
              : evoMeta.phase2Subtitle;
            const friendlyTip = isPhase3
              ? evoMeta.phase3FriendlyTip ?? evoMeta.phase2FriendlyTip
              : evoMeta.phase2FriendlyTip;

            return (
              <div
                key={`boss_transform_cutin_${abyssTransformCutIn.key}`}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center overflow-hidden"
              >
                <div
                  className="absolute inset-0 animate-abyss-rift-flash"
                  style={{
                    background: isPhase3
                      ? 'radial-gradient(circle at 68% 52%, rgba(250,204,21,0.42), rgba(168,85,247,0.34) 42%, rgba(9,4,18,0.62) 100%)'
                      : evoMeta.phase2BackdropGlow,
                  }}
                />
                <div
                  className="animate-abyss-transform-cutin relative w-full max-w-[600px] mx-3 px-4 sm:px-5 py-3.5 rounded-lg border-2 backdrop-blur-md flex items-center gap-3.5 sm:gap-4"
                  style={{
                    backgroundColor: 'rgba(13, 15, 26, 0.93)',
                    borderColor: borderHex,
                    boxShadow: `0 0 42px ${borderHex}99`,
                  }}
                >
                  <div className="shrink-0 hidden sm:flex items-center justify-center w-22 h-22 rounded-md bg-black/45 border border-white/10">
                    <MonsterPixelSprite
                      monsterKey={evoMeta.monsterKey}
                      size={80}
                      facing="left"
                      pose="attack"
                      bossPhase={abyssTransformCutIn.phase}
                    />
                  </div>
                  <div className="min-w-0 flex-1 text-left">
                    <div
                      className="text-[10px] sm:text-[11px] font-mono font-black tracking-[0.22em]"
                      style={{ color: isPhase3 ? '#facc15' : evoMeta.phase2RimHex }}
                    >
                      {kickerText}
                    </div>
                    <div className="mt-0.5 font-display text-lg sm:text-2xl font-black text-[#fffbeb] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
                      {headlineText}
                    </div>
                    <div className="mt-0.5 text-xs sm:text-[13px] font-medium text-[#e2e8f0] leading-snug">
                      {subtitleText}
                    </div>
                    <div className="mt-2 inline-flex items-start gap-1.5 px-2.5 py-1 rounded bg-[#1e1b10]/90 border border-[#facc15]/45 text-[11px] text-[#fef08a] leading-snug">
                      <Lightbulb className="w-3.5 h-3.5 text-[#facc15] shrink-0 mt-0.5" />
                      <span>{friendlyTip}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Open Diorama Clash Battlefield: Standing Pixel Heroes (Left) vs Giant Boss / Blue Team (Right) */}
          <div className="relative z-10 flex-1 min-h-0 flex flex-row items-end justify-between gap-1.5 sm:gap-3 pt-1.5 sm:pt-2 pb-0.5 sm:pb-1 px-0.5 sm:px-4">
            {/* Left Formation: Party / Red Team */}
            <div
              className={`items-end justify-center min-w-0 ${
                leftSide.length >= 3 && (stageHeight >= 360 || stageWidth < 680)
                  ? 'grid grid-cols-2 gap-x-1.5 sm:gap-x-3.5 gap-y-1.5 sm:gap-y-2'
                  : 'flex flex-row gap-1 sm:gap-3'
              }`}
            >
              {leftSide.map((unit, idx) => renderHeroOnStage(unit, idx, leftSide.length, 'right'))}
            </div>

            {/* Center Open Clash Airspace + Rescued Lamb Pet Companions on Diorama Floor */}
            <div className="relative flex flex-col items-center justify-end self-end flex-1 min-w-0">
              {battle.mode !== 'pvp' && (battle.lambPets?.length ?? 0) > 0 ? (() => {
                const lambList = battle.lambPets ?? [];
                const nowTs = Date.now();
                const bossUnit = battle.combatants.find((c) => c.team === 'enemy' && c.alive);
                const bossBroken = Boolean(bossUnit?.isBroken);
                const heroAllies = battle.combatants.filter((c) => c.team === myTeam);
                const anyAllyDown = heroAllies.some((a) => !a.alive);
                const anyAllyCritical = heroAllies.some(
                  (a) => a.alive && a.maxHp > 0 && a.hp / a.maxHp <= 0.32,
                );
                const activeBurstMood =
                  lambMoodBurst && lambMoodBurst.expiresAt > nowTs ? lambMoodBurst.mood : null;

                // Suppress battlefield lamb callouts during fullscreen/major boss cut-ins so visual focus stays crisp
                const majorCutInBlocking = Boolean(
                  abyssTransformCutIn || bossUltCutIn || finisherBannerKey,
                );

                // Arbitrate AT MOST ONE active lamb callout bubble in a shared non-overlapping lane above the trio
                let featuredCallout: {
                  petId: string;
                  petIdx: number;
                  lambName: string;
                  accentHex: string;
                  text: string;
                  isPetted: boolean;
                  isCharging: boolean;
                  priority: number;
                  expiresAt: number;
                } | null = null;

                if (!majorCutInBlocking) {
                  for (let idx = 0; idx < lambList.length; idx += 1) {
                    const p = lambList[idx];
                    const pLambDef = LOST_LAMB_DEFS[p.lambId];
                    const pSkillDef = LAMB_SKILLS[p.skillId];
                    const pPetted = pettedLambById[p.id];
                    const pIsPetted = Boolean(pPetted && pPetted.expiresAt > nowTs);
                    if (pIsPetted) {
                      const cand = {
                        petId: p.id,
                        petIdx: idx,
                        lambName: p.name,
                        accentHex: '#f472b6',
                        text: pPetted.quote,
                        isPetted: true,
                        isCharging: false,
                        priority: 3,
                        expiresAt: pPetted.expiresAt,
                      };
                      if (
                        !featuredCallout ||
                        cand.priority > featuredCallout.priority ||
                        (cand.priority === featuredCallout.priority &&
                          cand.expiresAt > featuredCallout.expiresAt)
                      ) {
                        featuredCallout = cand;
                      }
                      continue;
                    }
                    if (p.speechText && (p.speechExpiresAt ?? 0) > nowTs) {
                      const isUrgent =
                        p.actionState === 'charging_boss' || p.actionState === 'reviving';
                      const cand = {
                        petId: p.id,
                        petIdx: idx,
                        lambName: p.name,
                        accentHex: pSkillDef.accentHex || pLambDef.accentHex,
                        text: p.speechText,
                        isPetted: false,
                        isCharging: p.actionState === 'charging_boss',
                        priority: isUrgent ? 2 : 1,
                        expiresAt: p.speechExpiresAt ?? 0,
                      };
                      if (
                        !featuredCallout ||
                        cand.priority > featuredCallout.priority ||
                        (cand.priority === featuredCallout.priority &&
                          cand.expiresAt > featuredCallout.expiresAt)
                      ) {
                        featuredCallout = cand;
                      }
                    }
                  }
                }

                // Compute speaker-aligned pointer tail % so the single centered bubble points cleanly to the exact lamb
                const calloutTailLeftPct = featuredCallout
                  ? lambList.length <= 1
                    ? 50
                    : lambList.length === 2
                      ? featuredCallout.petIdx === 0
                        ? 30
                        : 70
                      : featuredCallout.petIdx === 0
                        ? 22
                        : featuredCallout.petIdx === 1
                          ? 50
                          : 78
                  : 50;

                // Pick AT MOST ONE lamb allowed to show a pixel emote badge (and hide emotes while a callout bubble is up)
                const preferredAmbientLambId =
                  anyAllyDown || activeBurstMood === 'sorrow' || battle.status === 'defeat'
                    ? 'ancient_forest'
                    : activeBurstMood === 'anger'
                      ? 'ember_ruins'
                      : 'astral_sanctum';
                const ambientEmoteOwnerId =
                  lambList.find((p) => p.lambId === preferredAmbientLambId)?.id ?? lambList[0]?.id;

                const activeActionEmoteOwnerId =
                  lambList.find((p) => p.actionState === 'charging_boss')?.id ??
                  lambList.find((p) => p.actionState === 'reviving')?.id ??
                  lambList.find((p) => p.actionState === 'running_to_ally')?.id ??
                  null;
                const singleEmoteOwnerId =
                  featuredCallout || majorCutInBlocking
                    ? null
                    : activeActionEmoteOwnerId ?? ambientEmoteOwnerId;

                return (
                  <div className="relative flex flex-col items-center pb-1 z-20">
                    {/* Single Unified Non-Overlapping Lamb Callout Rail (routed cleanly above trio with speaker pointer) */}
                    {featuredCallout && (
                      <div
                        aria-live="polite"
                        className={`pointer-events-none absolute bottom-[calc(100%+4px)] left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] sm:text-[11px] font-black whitespace-nowrap shadow-md max-w-[200px] sm:max-w-[250px] ${
                          featuredCallout.isCharging
                            ? 'bg-[#3b1506]/95 text-[#fef08a] shadow-[0_0_12px_rgba(251,146,60,0.85)]'
                            : featuredCallout.isPetted
                              ? 'bg-[#2c1020]/95 text-[#ffe4e6] shadow-[0_0_10px_rgba(244,114,182,0.5)]'
                              : 'bg-[#121726]/95 text-[#fef08a]'
                        }`}
                        style={{
                          borderColor: `${featuredCallout.accentHex}dd`,
                        }}
                      >
                        <span
                          className="shrink-0 font-extrabold"
                          style={{ color: featuredCallout.accentHex }}
                        >
                          {featuredCallout.lambName}
                        </span>
                        <span className="truncate">{featuredCallout.text}</span>
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-1 w-2 h-2 rotate-45 border-r border-b -translate-x-1/2"
                          style={{
                            left: `${calloutTailLeftPct}%`,
                            backgroundColor: featuredCallout.isCharging
                              ? '#3b1506'
                              : featuredCallout.isPetted
                                ? '#2c1020'
                                : '#121726',
                            borderColor: `${featuredCallout.accentHex}dd`,
                          }}
                        />
                      </div>
                    )}

                    <div className="flex flex-nowrap items-end justify-center gap-2 sm:gap-4">
                      {lambList.map((pet, petIdx) => {
                        const lambDef = LOST_LAMB_DEFS[pet.lambId];
                        const skillDef = LAMB_SKILLS[pet.skillId];
                        const pettedEntry = pettedLambById[pet.id];
                        const isPetted = Boolean(pettedEntry && pettedEntry.expiresAt > nowTs);
                        const cdPct =
                          pet.maxCooldownMs > 0
                            ? Math.max(
                                0,
                                Math.min(100, ((pet.maxCooldownMs - pet.cooldownMs) / pet.maxCooldownMs) * 100),
                              )
                            : 100;
                        const petSize = stageHeight >= 300 ? 52 : 40;

                        const expr = resolveLambExpression({
                          pet,
                          battleStatus: battle.status,
                          bossBroken,
                          anyAllyDown,
                          anyAllyCritical,
                          isPetted,
                          joyBurstActive: activeBurstMood === 'joy',
                          angerBurstActive: activeBurstMood === 'anger',
                          sorrowBurstActive: activeBurstMood === 'sorrow',
                          allowAmbientEmote: pet.id === singleEmoteOwnerId,
                        });

                        const motionClass =
                          pet.actionState === 'charging_boss'
                            ? 'translate-x-16 sm:translate-x-32 -translate-y-4 scale-120 -rotate-6 z-30'
                            : pet.actionState === 'running_to_ally'
                              ? '-translate-x-1.5 sm:-translate-x-3 -translate-y-1.5 scale-105'
                              : pet.actionState === 'reviving'
                                ? '-translate-x-2 sm:-translate-x-4 -translate-y-1 scale-105'
                                : pet.actionState === 'cheering'
                                  ? '-translate-y-2 scale-108'
                                  : '';

                        const auraColor =
                          pet.actionState === 'charging_boss'
                            ? 'radial-gradient(circle, rgba(254,240,138,0.92) 0%, rgba(251,146,60,0.62) 52%, transparent 76%)'
                            : isPetted
                              ? 'radial-gradient(circle, rgba(251,113,133,0.72) 0%, rgba(254,240,138,0.35) 55%, transparent 78%)'
                              : battle.bossMechanic?.lambResonanceActive
                                ? 'radial-gradient(circle, rgba(250,204,21,0.78) 0%, rgba(232,121,249,0.4) 55%, transparent 75%)'
                                : expr.mood === 'anger'
                                  ? 'radial-gradient(circle, rgba(251,113,133,0.52) 0%, rgba(249,115,22,0.22) 55%, transparent 76%)'
                                  : expr.mood === 'joy'
                                    ? 'radial-gradient(circle, rgba(250,204,21,0.55) 0%, rgba(56,189,248,0.22) 55%, transparent 76%)'
                                    : `radial-gradient(circle, ${skillDef.accentHex}72 0%, transparent 72%)`;

                        return (
                          <button
                            key={pet.id}
                            type="button"
                            onClick={() => handlePetLamb(pet.id, pet.lambId)}
                            title={`點擊撫摸 ${pet.name}！${skillDef.name}（${skillDef.shortTag}）`}
                            aria-label={`撫摸小羊夥伴 ${pet.name}（${skillDef.name}）`}
                            className={`group relative flex flex-col items-center select-none transition-transform duration-300 ease-out w-[54px] sm:w-[76px] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#facc15] rounded-md ${motionClass}`}
                          >
                            {/* Active Skill Aura + 喜怒哀樂 Pixel Emote + Interactive Casting VFX + Sprite */}
                            <div className="relative flex flex-col items-center">
                              {/* HD-2D Floating Pixel Emote Bubble (strictly at most ONE across all 3 lambs & never collides with callout) */}
                              {expr.emote && pet.id === singleEmoteOwnerId && (
                                <LambPixelEmoteBubble
                                  key={`${pet.id}_${expr.emote}`}
                                  emote={expr.emote}
                                />
                              )}

                          {/* Per-Skill & Petting Interactive Particle VFX */}
                          <LambCastInteractionVfx castVfx={expr.castVfx} />

                          {/* Blazing Headbutt Dash Speedlines & Forehead Ram Flare */}
                          {pet.actionState === 'charging_boss' && (
                            <>
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute -left-10 top-1/2 -translate-y-1/2 w-12 h-6 opacity-90"
                                style={{
                                  background:
                                    'linear-gradient(90deg, transparent 0%, rgba(251,146,60,0.65) 55%, rgba(254,240,138,0.95) 100%)',
                                  clipPath: 'polygon(0 35%, 100% 0, 88% 50%, 100% 100%, 0 65%)',
                                  filter: 'blur(0.5px)',
                                }}
                              />
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute -right-2.5 top-1/3 w-5 h-5 rounded-full animate-ping"
                                style={{
                                  background:
                                    'radial-gradient(circle, #ffffff 0%, #fde047 45%, rgba(251,146,60,0) 75%)',
                                }}
                              />
                            </>
                          )}
                          {(pet.actionState !== 'idle' ||
                            battle.bossMechanic?.lambResonanceActive ||
                            expr.mood !== 'calm') && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute -inset-2 rounded-full blur-sm opacity-90 animate-pulse"
                              style={{ background: auraColor }}
                            />
                          )}
                          <div
                            className={`relative origin-bottom group-hover:scale-105 transition-transform ${expr.bodyAnimClass}`}
                            style={{
                              animationDelay:
                                expr.mood === 'calm' ? `${petIdx * 340}ms` : undefined,
                            }}
                          >
                            <LostLambPixelSprite
                              stageId={pet.lambId}
                              rescued={true}
                              showHeart={false}
                              size={petSize}
                              disableDefaultMotion={true}
                              facing={
                                pet.actionState === 'running_to_ally' ||
                                pet.actionState === 'reviving'
                                  ? 'left'
                                  : 'right'
                              }
                            />
                          </div>
                          <div className="-mt-1.5 w-8 h-2 rounded-full bg-black/60 blur-[1.5px]" />
                        </div>

                        {/* Compact Name + Skill Cooldown Bar */}
                        <div
                          className={`mt-0.5 w-full px-1 py-0.5 rounded bg-[#0c101b]/82 backdrop-blur-sm text-center border ${
                            battle.bossMechanic?.lambResonanceActive
                              ? 'border-[#facc15]/80 shadow-[0_0_10px_rgba(250,204,21,0.35)]'
                              : isPetted
                                ? 'border-[#f472b6]/80'
                                : 'border-[#2c354c]/85'
                          }`}
                        >
                          <div className="flex items-center justify-center gap-0.5 text-[9px] leading-none">
                            <span
                              className="font-bold shrink-0"
                              style={{ color: lambDef.accentHex }}
                            >
                              {pet.name}
                            </span>
                            {battle.bossMechanic?.lambResonanceActive && (
                              <span className="font-mono font-black text-[#fef08a] shrink-0">×2</span>
                            )}
                            <span className="text-[8px] text-[#cbd5e1] hidden sm:inline truncate">
                              {pet.actionState === 'reviving' ? '急救中' : skillDef.shortTag}
                            </span>
                          </div>
                          <div className="mt-0.5 h-1 rounded-full bg-[#182032] overflow-hidden">
                            <div
                              className="h-full transition-all duration-200"
                              style={{
                                width: `${pet.actionState === 'reviving' ? 100 : cdPct}%`,
                                backgroundColor:
                                  pet.actionState === 'reviving' ? '#facc15' : skillDef.accentHex,
                              }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                    </div>
                  </div>
                );
              })() : (
                <div className="hidden lg:flex flex-col items-center justify-center self-center opacity-50 pointer-events-none mb-12">
                  <div className="w-16 h-px bg-gradient-to-r from-transparent via-[#e0b354]/45 to-transparent" />
                </div>
              )}
            </div>

            {/* Right Formation: Giant Single Boss OR PvP Blue Team */}
            <div className="flex items-end justify-center pr-0 sm:pr-2 min-w-0 max-w-full">
              {battle.mode === 'pvp' ? (
                <div
                  className={`items-end justify-center ${
                    rightSide.length >= 3 && (stageHeight >= 360 || stageWidth < 680)
                      ? 'grid grid-cols-2 gap-x-1.5 sm:gap-x-3.5 gap-y-1.5 sm:gap-y-2'
                      : 'flex flex-row gap-1 sm:gap-3'
                  }`}
                >
                  {rightSide.map((unit, idx) =>
                    renderHeroOnStage(unit, idx, rightSide.length, 'left'),
                  )}
                </div>
              ) : (
                singleBoss && renderBossOnStage(singleBoss)
              )}
            </div>
          </div>
          </div>

          {/* MULTIPLAYER TEAM SYNERGY CHAIN: Live Follow-Up Window Ribbon (zero vertical footprint, top-center inside stage) */}
          {battle.mode !== 'solo' &&
            !activeSynergyBanner &&
            myTeamSynergy &&
            synergyRemainingMs > 0 &&
            battle.status === 'ongoing' &&
            !battle.paused &&
            (battle.introRemainingMs ?? 0) <= 0 && (
              <div
                className={`pointer-events-none absolute top-1.5 sm:top-2 left-1/2 -translate-x-1/2 z-30 max-w-[92%] sm:max-w-[380px] rounded-md px-2.5 py-1 backdrop-blur-md border overflow-hidden transition-colors ${
                  canFollowUpSynergy
                    ? 'animate-synergy-ready-pulse bg-[#241a08]/92 border-[#facc15]/85 text-[#fef08a]'
                    : 'bg-[#0e192c]/82 border-[#38bdf8]/45 text-[#bae6fd]'
                }`}
              >
                <div className="flex items-center justify-center gap-1.5 text-[10px] sm:text-[11px] font-bold whitespace-nowrap">
                  <Zap
                    className={`w-3 h-3 shrink-0 ${
                      canFollowUpSynergy ? 'text-[#facc15]' : 'text-[#38bdf8]'
                    }`}
                  />
                  {canFollowUpSynergy ? (
                    <span className="truncate">
                      同心連攜就緒！拼詞接棒【{myTeamSynergy.lastActorName}】觸發 ×
                      {Math.min(9, myTeamSynergy.chainCount + 1)} 合體技
                    </span>
                  ) : (
                    <span className="truncate">
                      連攜窗口開放（×{myTeamSynergy.chainCount}）· 等待隊友接棒合擊
                    </span>
                  )}
                  <span className="font-mono text-[10px] opacity-85 shrink-0">
                    {(synergyRemainingMs / 1000).toFixed(1)}s
                  </span>
                </div>
                <div className="mt-1 h-[2.5px] w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full transition-[width] duration-150 linear ${
                      canFollowUpSynergy
                        ? 'bg-gradient-to-r from-[#facc15] via-[#fde047] to-[#38bdf8]'
                        : 'bg-[#38bdf8]/80'
                    }`}
                    style={{ width: `${synergyWindowPct}%` }}
                  />
                </div>
              </div>
            )}

          {/* MULTIPLAYER TEAM SYNERGY CHAIN: Dramatic Non-Blocking HD-2D Cut-In Banner */}
          {battle.mode !== 'solo' &&
            activeSynergyBanner &&
            battle.status === 'ongoing' && (
              <div
                key={activeSynergyBanner.id}
                className="animate-synergy-banner-slam pointer-events-none absolute top-2 sm:top-3 left-1/2 z-40 w-[92%] max-w-[440px]"
              >
                <div className="relative overflow-hidden rounded-lg bg-gradient-to-r from-[#141024]/95 via-[#251a0a]/95 to-[#101c2e]/95 border border-[#facc15]/85 px-3.5 py-2 shadow-[0_12px_36px_rgba(0,0,0,0.75),0_0_26px_rgba(250,204,21,0.38)] backdrop-blur-md">
                  <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px]">
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#facc15] text-[#11131a] font-mono font-black tracking-wider shrink-0">
                      <Zap className="w-3 h-3" />
                      合體連攜 ×{activeSynergyBanner.chainCount}
                    </span>
                    <span className="truncate font-semibold text-[#e2e8f0]">
                      【{activeSynergyBanner.partnerName}】「{activeSynergyBanner.prevWord}」
                      <span className="mx-1 text-[#facc15] font-black">✕</span>
                      【{activeSynergyBanner.actorName}】「{activeSynergyBanner.word}」
                    </span>
                  </div>
                  <div className="mt-1 font-display text-base sm:text-lg font-black tracking-wide text-center bg-gradient-to-r from-[#fef08a] via-[#fde047] to-[#7dd3fc] bg-clip-text text-transparent drop-shadow-[0_2px_8px_rgba(250,204,21,0.45)]">
                    {activeSynergyBanner.title}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[10px] sm:text-[11px] font-bold text-[#fde68a]">
                    {activeSynergyBanner.bonusDamage > 0 && (
                      <span>追擊 -{activeSynergyBanner.bonusDamage}</span>
                    )}
                    {activeSynergyBanner.bonusShieldBreak > 0 && (
                      <span className="text-[#fb923c]">
                        額外破盾 -{activeSynergyBanner.bonusShieldBreak}
                      </span>
                    )}
                    {activeSynergyBanner.partyEnergy > 0 && (
                      <span className="text-[#7dd3fc]">
                        連攜能量 +{activeSynergyBanner.partyEnergy}
                      </span>
                    )}
                    {activeSynergyBanner.partyHeal > 0 && (
                      <span className="text-[#6ee7b7]">
                        全隊回復 +{activeSynergyBanner.partyHeal}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

          {/* Urgent Incoming SOS / Direct @Callout Banner (floating bottom-center inside stage, zero layout height) */}
          {battle.mode !== 'solo' &&
            urgentIncomingPing &&
            battle.status === 'ongoing' &&
            !battle.paused && (
              <div
                key={urgentIncomingPing.id}
                className={`animate-coop-ticker-in pointer-events-none absolute bottom-10 sm:bottom-11 left-1/2 -translate-x-1/2 z-30 max-w-[92%] inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-black whitespace-nowrap backdrop-blur-md ${
                  urgentIncomingPing.kind === 'sos_revive'
                    ? 'bg-[#3b0d18]/92 border-[#fb7185] text-[#ffe4e6] shadow-[0_0_20px_rgba(244,63,94,0.6)]'
                    : 'bg-[#2a1f09]/92 border-[#facc15] text-[#fef08a] shadow-[0_0_20px_rgba(250,204,21,0.45)]'
                }`}
              >
                <Megaphone className="w-3.5 h-3.5 shrink-0 animate-bounce" />
                <span className="truncate">
                  {urgentIncomingPing.targetId === myCombatantId
                    ? `【${urgentIncomingPing.actorName}】點名你：${BATTLE_PING_META[urgentIncomingPing.kind].bubbleText}`
                    : `【${urgentIncomingPing.actorName}】緊急求救：${BATTLE_PING_META[urgentIncomingPing.kind].bubbleText}`}
                </span>
              </div>
            )}

          {/* Live Co-op Teammate Action Ticker + Zero-Friction 1-Tap Praise Micro-Button */}
          {battle.mode !== 'solo' &&
            coopTicker &&
            battle.status === 'ongoing' &&
            !battle.paused && (
              <div
                key={coopTicker.id}
                className={`animate-coop-ticker-in pointer-events-none absolute bottom-1.5 left-2 z-20 max-w-[calc(100%-6.6rem)] sm:max-w-[430px] inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-md backdrop-blur-md border text-[10px] sm:text-[11px] shadow-lg ${
                  coopTicker.accent === 'gold'
                    ? 'bg-[#211909]/90 border-[#facc15]/75 text-[#fef08a]'
                    : coopTicker.accent === 'emerald'
                      ? 'bg-[#0b2019]/90 border-[#34d399]/75 text-[#a7f3d0]'
                      : 'bg-[#0d1829]/90 border-[#38bdf8]/70 text-[#bae6fd]'
                }`}
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span className="truncate font-semibold">
                  【{coopTicker.actorName}】
                  {coopTicker.kind === 'synergy'
                    ? `觸發「${coopTicker.label}」`
                    : coopTicker.kind === 'skill'
                      ? `施放「${coopTicker.label}」`
                      : `拼出「${coopTicker.label}」`}
                </span>
                <span className="font-mono font-black text-white/95 shrink-0">
                  {coopTicker.detail}
                </span>
                {Boolean(onSendPing) && (
                  <button
                    type="button"
                    disabled={praisedTickerId === coopTicker.id}
                    onClick={() => {
                      setPraisedTickerId(coopTicker.id);
                      handleFirePing(coopTicker.praiseKind, coopTicker.actorId);
                    }}
                    title={`一鍵讚美 ${coopTicker.actorName}`}
                    className={`pointer-events-auto shrink-0 ml-0.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-black transition-all active:scale-90 cursor-pointer touch-manipulation ${
                      praisedTickerId === coopTicker.id
                        ? 'bg-[#0e2a21] border-[#34d399] text-[#a7f3d0] cursor-default'
                        : 'bg-[#2b200a] border-[#facc15]/85 text-[#fef08a] hover:bg-[#3d2e0f]'
                    }`}
                  >
                    {praisedTickerId === coopTicker.id ? (
                      <>
                        <Check className="w-2.5 h-2.5 text-[#34d399]" />
                        <span>已讚</span>
                      </>
                    ) : (
                      <>
                        <ThumbsUp className="w-2.5 h-2.5" />
                        <span>讚</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

          {/* ZERO-FOOTPRINT FLOATING MULTIPLAYER SOS, CALLOUT & PRAISE PING HUD (bottom-right inside stage, multiplayer only!) */}
          {battle.mode !== 'solo' &&
            Boolean(onSendPing) &&
            Boolean(me) &&
            battle.status === 'ongoing' &&
            !battle.paused &&
            (battle.introRemainingMs ?? 0) <= 0 && (
              <div className="absolute bottom-1.5 right-2 z-30 flex flex-col items-end gap-1.5">
                {pingMenuOpen && (
                  <div className="animate-coop-ticker-in w-[238px] sm:w-[260px] rounded-xl bg-[#0c111e]/95 backdrop-blur-md border border-[#e0b354]/65 p-2 shadow-[0_12px_32px_rgba(0,0,0,0.75)] space-y-2">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <span className="text-[11px] font-display font-bold text-[#fde68a]">
                        {!me?.alive ? '倒地緊急求救・點名隊友' : '戰術點名 / 即時讚美'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPingMenuOpen(false)}
                        aria-label="關閉求援選單"
                        className="p-0.5 rounded text-[#94a3b8] hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Optional One-Tap Teammate @Callout Selector */}
                    {callableTeammates.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            sound.playCursor();
                            setPingTargetId(null);
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                            pingTargetId === null
                              ? 'bg-[#2a2212] border-[#e0b354] text-[#fef08a]'
                              : 'bg-[#141926] border-[#2d364d] text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          @全隊
                        </button>
                        {callableTeammates.map((ally) => {
                          const selected = pingTargetId === ally.id;
                          return (
                            <button
                              key={ally.id}
                              type="button"
                              onClick={() => {
                                sound.playCursor();
                                setPingTargetId(selected ? null : ally.id);
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer max-w-[96px] truncate ${
                                selected
                                  ? 'bg-[#2a2212] border-[#facc15] text-[#fef08a]'
                                  : 'bg-[#141926] border-[#2d364d] text-[#cbd5e1] hover:border-[#e0b354]/60'
                              }`}
                            >
                              @{ally.name}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Instant SOS / Tactical Callout Buttons */}
                    {!me?.alive ? (
                      <button
                        type="button"
                        onClick={() => handleFirePing('sos_revive')}
                        className="animate-sos-radiant-pulse w-full py-2 px-3 rounded-lg border bg-gradient-to-r from-[#5c0d1f] via-[#9f1239] to-[#5c0d1f] border-[#fda4af] text-[#fff1f2] text-xs font-black hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                      >
                        {pingTargetId
                          ? `點名 @${callableTeammates.find((a) => a.id === pingTargetId)?.name ?? '隊友'} 快救我復活！`
                          : '向全隊發出倒地求救信號！'}
                      </button>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            {
                              kind: 'sos_revive' as BattlePingKind,
                              label: fallenTeammates.length > 0 ? '快救倒地隊友' : '緊急求援',
                            },
                            { kind: 'need_heal' as BattlePingKind, label: '求補血護盾' },
                            { kind: 'focus_break' as BattlePingKind, label: '集火破盾！' },
                            { kind: 'ult_ready' as BattlePingKind, label: '奧義就緒！' },
                          ] as const
                        ).map((item) => (
                          <button
                            key={item.kind}
                            type="button"
                            onClick={() => handleFirePing(item.kind)}
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-black transition-all active:scale-95 cursor-pointer truncate ${BATTLE_PING_META[item.kind].btnClass} ${
                              item.kind === 'sos_revive' ? 'animate-sos-radiant-pulse border-[#fda4af]' : ''
                            }`}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Instant Teammate Praise Signals */}
                    <div className="pt-1.5 border-t border-white/10 space-y-1">
                      <div className="text-[10px] font-bold text-[#fde68a]/85 px-0.5">
                        即時讚美隊友
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { kind: 'praise_nice' as BattlePingKind, label: '神拼字', icon: 'thumb' },
                            { kind: 'praise_carry' as BattlePingKind, label: '太神啦', icon: 'sparkle' },
                            { kind: 'praise_thanks' as BattlePingKind, label: '謝救援', icon: 'heart' },
                          ] as const
                        ).map((item) => (
                          <button
                            key={item.kind}
                            type="button"
                            onClick={() => handleFirePing(item.kind)}
                            className={`inline-flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-lg border text-[10px] font-black transition-all active:scale-95 cursor-pointer truncate ${BATTLE_PING_META[item.kind].btnClass}`}
                          >
                            {item.icon === 'heart' ? (
                              <Heart className="w-3 h-3 shrink-0 fill-current" />
                            ) : item.icon === 'sparkle' ? (
                              <Sparkles className="w-3 h-3 shrink-0" />
                            ) : (
                              <ThumbsUp className="w-3 h-3 shrink-0" />
                            )}
                            <span>{item.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Compact Zero-Footprint Floating Trigger with Radiant Crimson Pulse Halo & Floating SOS Marker */}
                {(() => {
                  const isSosUrgent =
                    !me?.alive ||
                    fallenTeammates.length > 0 ||
                    Boolean(urgentIncomingPing) ||
                    (me !== undefined && me.maxHp > 0 && me.hp / me.maxHp <= 0.35);

                  if (!me?.alive) {
                    return (
                      <div className="relative flex flex-col items-end">
                        {!pingMenuOpen && (
                          <div className="animate-sos-marker-float pointer-events-none mb-1 mr-1 inline-flex flex-col items-center">
                            <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-[#dc2626] via-[#f43f5e] to-[#dc2626] border border-[#ffe4e6] text-[9px] font-mono font-black tracking-widest text-white shadow-[0_0_14px_rgba(244,63,94,0.95)] leading-none">
                              SOS 求救
                            </span>
                            <span
                              aria-hidden="true"
                              className="w-0 h-0 border-l-[4px] border-r-[4px] border-t-[4px] border-l-transparent border-r-transparent border-t-[#fb7185]"
                            />
                          </div>
                        )}
                        <div className="inline-flex items-center gap-1.5">
                          <div className="relative inline-flex">
                            <span
                              aria-hidden="true"
                              className="animate-sos-ring-ripple pointer-events-none absolute -inset-0.5 rounded-full border-2 border-[#fb7185]/85"
                            />
                            <span
                              aria-hidden="true"
                              style={{ animationDelay: '0.72s' }}
                              className="animate-sos-ring-ripple pointer-events-none absolute -inset-0.5 rounded-full border border-[#f43f5e]/70"
                            />
                            <button
                              type="button"
                              onClick={() => handleFirePing('sos_revive', null)}
                              className="animate-sos-radiant-pulse relative inline-flex items-center gap-1 px-3 py-1 rounded-full bg-gradient-to-r from-[#7f1d1d] via-[#be123c] to-[#7f1d1d] border border-[#fda4af] text-[#fff1f2] text-[11px] font-black hover:brightness-110 active:scale-95 transition-transform cursor-pointer touch-manipulation"
                            >
                              <Megaphone className="w-3.5 h-3.5 shrink-0" />
                              <span>求救復活</span>
                            </button>
                          </div>
                          {callableTeammates.length > 0 && (
                            <div className="relative inline-flex">
                              <span
                                aria-hidden="true"
                                className="animate-sos-ring-ripple pointer-events-none absolute -inset-0.5 rounded-full border border-[#fb7185]/80"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  sound.playCursor();
                                  setPingMenuOpen((prev) => !prev);
                                }}
                                title="點名特定隊友救援"
                                className="animate-sos-radiant-pulse relative px-2.5 py-1 rounded-full bg-[#3b0d18]/95 border border-[#fda4af] text-[#ffe4e6] text-[10px] font-black hover:bg-[#521222] active:scale-95 transition-transform cursor-pointer touch-manipulation"
                              >
                                @點名
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div className="relative flex flex-col items-end">
                      {!pingMenuOpen && (
                        <div className="animate-sos-marker-float pointer-events-none mb-1 mr-1 inline-flex flex-col items-center">
                          <span
                            className={`px-1.5 py-0.5 rounded-full border text-[9px] font-mono font-black tracking-wider leading-none ${
                              isSosUrgent
                                ? 'bg-gradient-to-r from-[#dc2626] via-[#f43f5e] to-[#dc2626] border-[#ffe4e6] text-white shadow-[0_0_14px_rgba(244,63,94,0.95)]'
                                : 'bg-[#3b0d18]/92 border-[#fb7185]/90 text-[#ffe4e6] shadow-[0_0_10px_rgba(244,63,94,0.75)]'
                            }`}
                          >
                            {isSosUrgent ? 'SOS 求救!' : 'SOS'}
                          </span>
                          <span
                            aria-hidden="true"
                            className="w-0 h-0 border-l-[4px] border-r-[4px] border-t-[4px] border-l-transparent border-r-transparent border-t-[#fb7185]"
                          />
                        </div>
                      )}
                      <div className="relative inline-flex">
                        <span
                          aria-hidden="true"
                          className="animate-sos-ring-ripple pointer-events-none absolute -inset-0.5 rounded-full border-2 border-[#f43f5e]/85"
                        />
                        {isSosUrgent && (
                          <span
                            aria-hidden="true"
                            style={{ animationDelay: '0.72s' }}
                            className="animate-sos-ring-ripple pointer-events-none absolute -inset-0.5 rounded-full border border-[#fda4af]/80"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            sound.playCursor();
                            setPingMenuOpen((prev) => !prev);
                          }}
                          className={`animate-sos-radiant-pulse relative inline-flex items-center gap-1 px-2.5 py-1 rounded-full backdrop-blur-md border text-[11px] font-black active:scale-95 transition-all cursor-pointer touch-manipulation ${
                            pingMenuOpen
                              ? 'bg-gradient-to-r from-[#7f1d1d] via-[#be123c] to-[#7f1d1d] border-[#ffe4e6] text-white'
                              : isSosUrgent
                                ? 'bg-gradient-to-r from-[#7f1d1d]/95 via-[#e11d48]/95 to-[#7f1d1d]/95 border-[#fda4af] text-[#fff1f2]'
                                : 'bg-gradient-to-r from-[#3a0d18]/92 via-[#6e1227]/92 to-[#3a0d18]/92 border-[#fb7185]/90 text-[#ffe4e6] hover:border-[#fda4af]'
                          }`}
                        >
                          <Megaphone className="w-3 h-3 shrink-0 text-[#fecdd3]" />
                          <span>點名支援</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

          {/* Dismissible Single-Line Rotating Battle Tip (Only when stage has ample space and no co-op ticker active) */}
          {showBattleTip &&
            !coopTicker &&
            battle.status === 'ongoing' &&
            !battle.paused &&
            stageHeight >= 285 &&
            stageWidth >= 600 && (
            <div className="hidden sm:flex absolute bottom-2 left-2.5 z-20 max-w-[calc(100%-1.25rem)] sm:max-w-[540px] items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0d111a]/82 backdrop-blur-sm border border-[#e0b354]/35 text-[11px] text-[#e2d8c5] shadow-md">
              <Lightbulb className="w-3.5 h-3.5 text-[#e0b354] shrink-0" />
              <button
                type="button"
                onClick={() => {
                  sound.playCursor();
                  setBattleTipIdx((prev) => (prev + 1) % battleTips.length);
                }}
                title="點擊切換下一則冒險小貼士"
                className="text-left truncate hover:text-white transition-colors cursor-pointer"
              >
                <span className="font-semibold text-[#fde68a] mr-1">小貼士</span>
                <span>{battleTips[battleTipIdx % battleTips.length]}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playCursor();
                  setShowBattleTip(false);
                }}
                aria-label="關閉冒險小貼士"
                title="關閉小貼士"
                className="p-0.5 rounded text-[#94a3b8] hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </section>

        {/* FULL-VIEWPORT PAUSE OVERLAY (never clips inside short landscape stage!) */}
        {battle.paused && battle.status === 'ongoing' && (
          <div className="fixed inset-0 z-50 bg-[#090c14]/92 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="hd2d-panel hd2d-frame-gold rounded-xl px-5 py-5 sm:px-7 sm:py-6 text-center space-y-3.5 sm:space-y-4 max-w-sm w-full max-h-[92dvh] overflow-y-auto">
              <div className="inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#241d11] border border-[#e0b354] text-[#facc15]">
                <Pause className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-xl sm:text-2xl font-black text-[#f3efe6]">遊戲暫停中</h3>
                <p className="text-xs text-[#b5ae9f] mt-1">
                  {battle.pausedBy ? `由 ${battle.pausedBy} 暫停 · ` : ''}
                  倒數計時與首領行動條已凍結
                </p>
              </div>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    sound.playConfirm();
                    onTogglePause();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-[#e0b354] text-[#11131a] font-bold text-sm hover:bg-[#f2ca70] cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  繼續戰鬥 (Esc)
                </button>
                {battle.mode === 'solo' && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playCursor();
                      onRestartOrLobby();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-md border border-[#3e4862] text-[#e2e8f0] text-xs font-semibold hover:border-[#e0b354] hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    重新開始本關
                  </button>
                )}
                {battle.mode !== 'solo' && isHost && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playCursor();
                      onRestartOrLobby();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-md border border-[#3e4862] text-[#e2e8f0] text-xs font-semibold hover:border-[#e0b354] hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    返回房間大廳
                  </button>
                )}
                <button
                  type="button"
                  onClick={onExit}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-md border border-[#3a2830] text-[#fda4af] text-xs font-semibold hover:border-[#fb7185] hover:bg-[#2a151b] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {battle.mode === 'solo' ? '返回整備選單' : '離開房間回首頁'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MOBILE QUICK-REVIVE HOLD BAR (< sm only, appears right below Stage whenever a teammate is down) */}
        {battle.mode !== 'solo' &&
          battle.status === 'ongoing' &&
          !battle.paused &&
          Boolean(me?.alive) &&
          Boolean(onSetReviveTarget) &&
          fallenTeammates.length > 0 && (
            <div className="sm:hidden shrink-0 flex flex-wrap gap-1.5">
              {fallenTeammates.map((target) => {
                const progressMs = battle.reviveState?.progressMsByTargetId?.[target.id] ?? 0;
                const revivePct = Math.max(
                  0,
                  Math.min(100, (progressMs / REVIVE_BASE_DURATION_MS) * 100),
                );
                const isHoldingThis = myRevivingTargetId === target.id;
                const helperCount = (reviveHelpersByTarget.get(target.id) ?? []).length;
                const isCallingSos = activeTeamPings.some(
                  (p) => p.actorId === target.id && p.kind === 'sos_revive',
                );
                return (
                  <button
                    key={target.id}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      startReviveHold(target.id);
                    }}
                    onPointerUp={stopReviveHold}
                    onPointerLeave={stopReviveHold}
                    onPointerCancel={stopReviveHold}
                    onContextMenu={(e) => e.preventDefault()}
                    className={`relative flex-1 min-w-[140px] h-9 px-2.5 rounded-lg border overflow-hidden flex items-center justify-between gap-2 touch-none select-none transition-transform active:scale-[0.98] ${
                      isHoldingThis
                        ? 'bg-[#0e2d22] border-[#34d399] shadow-[0_0_14px_rgba(52,211,153,0.45)]'
                        : isCallingSos
                          ? 'bg-[#360f1d] border-[#fb7185] animate-sos-beacon'
                          : 'bg-[#1c1322]/95 border-[#fb7185]/75'
                    }`}
                  >
                    <div
                      className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#059669]/55 to-[#34d399]/45 transition-all duration-150 pointer-events-none"
                      style={{ width: `${revivePct}%` }}
                    />
                    <span className="relative z-10 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#f8fafc] truncate">
                      <Heart
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isHoldingThis ? 'text-[#34d399] animate-pulse' : 'text-[#fb7185]'
                        }`}
                      />
                      <span className="truncate">
                        {isHoldingThis
                          ? `復活中…【${target.name}】`
                          : isCallingSos
                            ? `正在求救！長按救【${target.name}】`
                            : `長按復活【${target.name}】`}
                      </span>
                    </span>
                    <span className="relative z-10 font-mono tabular-nums text-[10px] font-black text-[#a7f3d0] shrink-0">
                      {helperCount > 1 ? `${helperCount}人合力 · ` : ''}
                      {Math.round(revivePct)}%
                    </span>
                  </button>
                );
              })}
            </div>
          )}

        {/* MOBILE PORTRAIT COMPACT HORIZONTAL ENERGY + 3-SKILL TACTICAL DOCK (< sm only — keeps full cockpit in 1 screen!) */}
        <section
          className={`sm:hidden shrink-0 hd2d-panel rounded-lg px-2 py-1.5 space-y-1.5 transition-all duration-300 ${
            isMyEnergyFull && !battle.paused
              ? 'border-[#facc15] animate-max-energy-panel'
              : ''
          }`}
        >
          {/* Slim Energy Crystal Row */}
          <div className="flex items-center gap-2">
            <span
              className={`font-mono tabular-nums text-[11px] font-black shrink-0 inline-flex items-center gap-0.5 ${
                isMyEnergyFull
                  ? 'text-[#fef08a] drop-shadow-[0_0_6px_rgba(250,204,21,0.85)]'
                  : (me?.energy ?? 0) >= 8
                    ? 'text-[#facc15]'
                    : 'text-[#38bdf8]'
              }`}
            >
              <Zap className={`w-3 h-3 ${isMyEnergyFull ? 'text-[#facc15] animate-pulse' : ''}`} />
              <span>
                {isMyEnergyFull ? `MAX ${me?.energy}/${me?.maxEnergy}` : `${me?.energy ?? 0}/${me?.maxEnergy ?? 10}`}
              </span>
            </span>
            <div className="relative flex-1 overflow-hidden rounded-sm">
              <div className="grid grid-cols-10 gap-0.5">
                {Array.from({ length: me?.maxEnergy ?? 10 }).map((_, idx) => {
                  const filled = idx < (me?.energy ?? 0);
                  const isHigh = (me?.energy ?? 0) >= 8;
                  return (
                    <div
                      key={idx}
                      className={`h-1.5 rounded-[2px] border transition-all duration-150 ${
                        filled
                          ? isMyEnergyFull
                            ? 'bg-gradient-to-t from-[#f59e0b] via-[#fde047] to-[#fffbeb] border-[#fef9c3]'
                            : isHigh
                              ? 'bg-gradient-to-t from-[#d97706] to-[#fef08a] border-[#fef08a]'
                              : 'bg-gradient-to-t from-[#0284c7] to-[#7dd3fc] border-[#bae6fd]'
                          : 'bg-[#0c101a] border-[#28334b]'
                      }`}
                    />
                  );
                })}
              </div>
              {isMyEnergyFull && !battle.paused && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/75 to-transparent animate-max-energy-shimmer"
                />
              )}
            </div>
            <span className="text-[10px] font-display font-bold text-[#e0b354] shrink-0">
              {myJob?.name ?? '技能'}
            </span>
          </div>

          {/* 3 Side-by-Side Thumb-Friendly Skill Buttons */}
          <div className="grid grid-cols-3 gap-1.5">
            {(myJob?.skills ?? []).map((skill) => {
              const canCast =
                battle.status === 'ongoing' &&
                !battle.paused &&
                (battle.introRemainingMs ?? 0) <= 0 &&
                Boolean(me?.alive) &&
                !myRevivingTargetName &&
                (me?.energy ?? 0) >= skill.energyCost;
              const pct = Math.min(100, ((me?.energy ?? 0) / skill.energyCost) * 100);
              const isUlt = skill.energyCost >= 8;
              const highlightUltMax = isUlt && canCast && isMyEnergyFull && !battle.paused;
              const isFlashing = lastCastSkillFlash?.id === skill.id;
              return (
                <button
                  key={skill.id}
                  type="button"
                  disabled={!canCast}
                  onClick={() => {
                    if (!canCast) return;
                    handleTriggerSkill(skill.id, isUlt);
                  }}
                  className={`relative min-h-[44px] rounded-md px-1.5 py-1 border overflow-hidden flex flex-col items-center justify-center gap-0.5 text-center transition-all touch-manipulation active:scale-95 ${
                    isFlashing ? 'animate-skill-cast-flash' : ''
                  } ${
                    canCast
                      ? highlightUltMax
                        ? 'bg-[#36280d] border-[#fef08a] ring-1 ring-[#facc15]/80 animate-max-ult-pulse cursor-pointer'
                        : isUlt
                          ? 'bg-[#2a2112] border-[#facc15] shadow-[0_0_10px_rgba(250,204,21,0.3)] cursor-pointer'
                          : 'bg-[#1e2639] border-[#e0b354] shadow-[0_0_8px_rgba(224,179,84,0.22)] cursor-pointer'
                      : 'bg-[#121622] border-[#262f43] opacity-75 cursor-not-allowed'
                  }`}
                >
                  {!canCast && (
                    <div
                      className="absolute bottom-0 left-0 h-0.5 bg-[#38bdf8]/70 transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  )}
                  <span
                    className={`font-display text-[11px] font-black leading-tight truncate max-w-full ${
                      canCast ? 'text-[#fef08a]' : 'text-[#cbd5e1]'
                    }`}
                  >
                    {skill.name}
                  </span>
                  <span
                    className={`text-[10px] font-mono tabular-nums font-black leading-none ${
                      canCast
                        ? isUlt
                          ? 'text-[#fde047]'
                          : 'text-[#38bdf8]'
                        : 'text-[#64748b]'
                    }`}
                  >
                    {highlightUltMax ? '⚡ 立即施放' : canCast ? `⚡ ${skill.energyCost}能` : `${skill.energyCost}能`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* BOTTOM COMMAND DECK: Left = Smart-Dimming Zhuyin Rune Pool, Right = Desktop Energy + 3 Stacked Job Skills */}
        <section className="shrink-0 grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-2 items-stretch">
          {/* Left 8 cols: Interactive Smart-Dimming Zhuyin Rune Pool */}
          <div className="sm:col-span-8 min-w-0">
            <ZhuyinPoolPanel
              pool={myPool}
              dictSettings={battle.dictSettings}
              usedWords={battle.usedWords}
              targetWeaknesses={battle.mode === 'pvp' ? [] : (activeTarget?.weaknesses ?? [])}
              bossMechanic={battle.mode === 'pvp' ? undefined : battle.bossMechanic}
              myCombatantId={myCombatantId}
              disabled={
                battle.status !== 'ongoing' ||
                battle.paused ||
                (battle.introRemainingMs ?? 0) > 0 ||
                !me ||
                !me.alive ||
                Boolean(myRevivingTargetName)
              }
              paused={battle.paused && battle.status === 'ongoing'}
              revivingTargetName={myRevivingTargetName}
              lambHint={myLambHint}
              lastUnlocked={myLastUnlocked}
              wordFeedback={wordFeedback}
              submittingWord={submittingWord}
              onSubmitWord={(word) => onSubmitWord(word, activeTarget?.id)}
              poolSkinId={poolSkinId}
              stageId={battle.stageId}
              astralPullWarningActive={
                battle.mode !== 'pvp' &&
                (battle.stageId === 'astral_sanctum' || battle.stageId === 'babel_abyss') &&
                battle.bossPhase === 2 &&
                !rightSide[0]?.isBroken &&
                (battle.bossMechanic?.absorbCooldownMs ?? 20_000) <= 3_800
              }
            />
          </div>

          {/* Right 4 cols (sm+ tablet/desktop): Compact Energy Meter + 3 Full-Width Stacked Skill Rows */}
          <div
            className={`hidden sm:flex sm:col-span-4 min-w-0 hd2d-panel rounded-lg px-2.5 py-2 sm:px-3 sm:py-2 flex-col justify-between gap-1.5 transition-all duration-300 ${
              isMyEnergyFull && !battle.paused
                ? 'border-[#facc15] animate-max-energy-panel'
                : ''
            }`}
          >
            {/* Compact Header + Passive + 10-Crystal Energy Bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="font-display text-xs sm:text-sm font-bold text-[#e0b354] flex items-center gap-1.5 min-w-0">
                  <Swords className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{myJob ? `${myJob.name}技能` : '職業技能'}</span>
                </div>

                <div
                  className={`font-mono tabular-nums text-xs sm:text-sm font-black shrink-0 flex items-center gap-1 ${
                    isMyEnergyFull
                      ? 'text-[#fef08a] drop-shadow-[0_0_8px_rgba(250,204,21,0.9)]'
                      : (me?.energy ?? 0) >= 8
                        ? 'text-[#facc15]'
                        : 'text-[#38bdf8]'
                  }`}
                  title={
                    battle.mode === 'pvp'
                      ? '2字+1 · 3字+2 · 成語/聖經+3'
                      : '2字+1 · 3字+2 · 成語/聖經+3 · 弱點+1'
                  }
                >
                  {isMyEnergyFull ? (
                    <>
                      <Zap className="w-3.5 h-3.5 text-[#facc15] animate-pulse" />
                      <span>MAX {me?.energy}/{me?.maxEnergy}</span>
                    </>
                  ) : (
                    <span>能量 {me?.energy ?? 0}/{me?.maxEnergy ?? 10}</span>
                  )}
                </div>
              </div>

              {myJob && (() => {
                const passiveText =
                  battle.mode === 'pvp' && myJob.id === 'warrior'
                    ? '輸入 3 字以上長詞／成語／聖經時，額外追加 1 層破盾！'
                    : battle.mode === 'pvp' && myJob.id === 'thief'
                      ? '輸入 3 字以上長詞／成語／聖經時，額外獲得 +1 能量！'
                      : myJob.wordBonusSummary;
                return (
                  <div
                    className="text-[10px] text-[#34d399] truncate leading-tight"
                    title={passiveText}
                  >
                    {isMyEnergyFull ? (
                      <span className="text-[#fde047] font-bold">
                        能量已滿！快施放技能避免溢出
                      </span>
                    ) : (
                      <>被動：{passiveText}</>
                    )}
                  </div>
                );
              })()}

              {/* 10-Crystal Integer Energy Bar with Flowing Golden Shimmer at MAX 10/10 */}
              <div className="relative overflow-hidden rounded-sm pt-0.5">
                <div className="grid grid-cols-10 gap-1">
                  {Array.from({ length: me?.maxEnergy ?? 10 }).map((_, idx) => {
                    const filled = idx < (me?.energy ?? 0);
                    const isHigh = (me?.energy ?? 0) >= 8;
                    return (
                      <div
                        key={idx}
                        className={`h-2 rounded-sm border transition-all duration-150 ${
                          filled
                            ? isMyEnergyFull
                              ? 'bg-gradient-to-t from-[#f59e0b] via-[#fde047] to-[#fffbeb] border-[#fef9c3] shadow-[0_0_10px_rgba(250,204,21,0.85)]'
                              : isHigh
                                ? 'bg-gradient-to-t from-[#d97706] to-[#fef08a] border-[#fef08a] shadow-[0_0_8px_rgba(250,204,21,0.55)]'
                                : 'bg-gradient-to-t from-[#0284c7] to-[#7dd3fc] border-[#bae6fd] shadow-[0_0_6px_rgba(56,189,248,0.45)]'
                            : 'bg-[#0c101a] border-[#28334b]'
                        }`}
                      />
                    );
                  })}
                </div>
                {isMyEnergyFull && !battle.paused && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/75 to-transparent animate-max-energy-shimmer"
                  />
                )}
              </div>
            </div>

            {/* 3 Full-Width Stacked Skill Rows (zero name truncation, matches left Zhuyin pool height) */}
            <div className="flex flex-col gap-1.5 flex-1 justify-between">
              {(myJob?.skills ?? []).map((skill) => {
                const canCast =
                  battle.status === 'ongoing' &&
                  !battle.paused &&
                  (battle.introRemainingMs ?? 0) <= 0 &&
                  Boolean(me?.alive) &&
                  !myRevivingTargetName &&
                  (me?.energy ?? 0) >= skill.energyCost;
                const pct = Math.min(100, ((me?.energy ?? 0) / skill.energyCost) * 100);
                const isUlt = skill.energyCost >= 8;
                const highlightUltMax = isUlt && canCast && isMyEnergyFull && !battle.paused;
                const isFlashing = lastCastSkillFlash?.id === skill.id;
                const fullDesc =
                  battle.mode === 'pvp'
                    ? skill.id === 'cleric_aegis'
                      ? '全隊回血＋3.5 秒無敵護盾（競技）。'
                      : skill.id === 'hunter_snare'
                        ? '狙擊破盾 2 層，奪取目標 2 點能量！'
                        : skill.id === 'thief_pilfer'
                          ? '破盾 2 層＋降攻劇毒，奪取 1 點能量！'
                          : skill.id === 'scholar_haste'
                            ? '全隊 15 秒增傷，長詞／成語／聖經 +1 能。'
                            : skill.id === 'scholar_analyze'
                              ? '魔彈破盾 2 層，賦予 12 秒破防（承傷 +20%）。'
                              : skill.description
                    : skill.description;
                return (
                  <button
                    key={skill.id}
                    type="button"
                    disabled={!canCast}
                    title={`${skill.name}（${skill.energyCost}能）：${fullDesc}`}
                    onClick={() => {
                      if (!canCast) return;
                      handleTriggerSkill(skill.id, isUlt);
                    }}
                    className={`relative w-full text-left rounded-md px-2.5 py-1.5 border overflow-hidden flex flex-col justify-center gap-0.5 flex-1 transition-all active:scale-[0.98] ${
                      isFlashing ? 'animate-skill-cast-flash' : ''
                    } ${
                      canCast
                        ? highlightUltMax
                          ? 'bg-[#36280d] border-[#fef08a] ring-1 ring-[#facc15]/80 hover:bg-[#473512] animate-max-ult-pulse cursor-pointer'
                          : isUlt
                            ? 'bg-[#2a2112] border-[#facc15] hover:bg-[#382c16] shadow-[0_0_14px_rgba(250,204,21,0.32)] cursor-pointer'
                            : 'bg-[#1e2639] border-[#e0b354] hover:bg-[#27314a] shadow-[0_0_10px_rgba(224,179,84,0.2)] cursor-pointer'
                        : 'bg-[#121622] border-[#262f43] opacity-75 cursor-not-allowed'
                    }`}
                  >
                    {!canCast && (
                      <div
                        className="absolute bottom-0 left-0 h-0.5 bg-[#38bdf8]/65 transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-display text-xs sm:text-[13px] font-bold leading-tight whitespace-nowrap ${
                          canCast ? 'text-[#fef08a]' : 'text-[#cbd5e1]'
                        }`}
                      >
                        {skill.name}
                      </span>
                      <span
                        className={`text-[11px] font-mono tabular-nums font-black whitespace-nowrap shrink-0 flex items-center gap-1 ${
                          canCast
                            ? isUlt
                              ? 'text-[#fef08a]'
                              : 'text-[#38bdf8]'
                            : 'text-[#64748b]'
                        }`}
                      >
                        {highlightUltMax && (
                          <span className="px-1 py-0.2 rounded bg-[#facc15] text-[#11131a] text-[9px] font-black leading-tight">
                            立即施放
                          </span>
                        )}
                        <span>{canCast ? `⚡ ${skill.energyCost}能` : `${skill.energyCost}能`}</span>
                      </span>
                    </div>
                    <p className="text-[10px] text-[#9fb0cc] leading-tight truncate">
                      {fullDesc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* POST-STAGE LOST LAMB RESCUE SCENE (Chapters 1-3 Solo & Co-op Victory; Abyss has no 4th trapped lamb) */}
      {battle.status === 'victory' &&
        battle.mode !== 'pvp' &&
        isLambStageId(battle.stageId) &&
        lambPhase === 'rescue' && (
        <LostLambRescueModal
          stageId={battle.stageId}
          isHost={isHost}
          mode={battle.mode}
          initialProgress={lambProgress}
          onRescued={(next) => {
            setLambProgress(next);
            setRescuedThisBattle(true);
          }}
          onNextStage={onNextStage}
          onViewSummary={() => setLambPhase('summary')}
        />
      )}

      {/* VICTORY / DEFEAT SUMMARY MODAL */}
      {battle.status !== 'ongoing' &&
        !(
          battle.status === 'victory' &&
          battle.mode !== 'pvp' &&
          isLambStageId(battle.stageId) &&
          lambPhase === 'rescue'
        ) && (
        <div className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div
            className={`hd2d-panel hd2d-frame-gold rounded-xl w-full max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-4 ${
              mvpSummary ? 'max-w-4xl' : 'max-w-xl'
            }`}
          >
            <div className="text-center space-y-1.5">
              <div
                className={`inline-flex items-center justify-center w-11 h-11 rounded-full border ${
                  battle.stageId === 'babel_abyss' && battle.status === 'victory'
                    ? 'bg-[#2a1238] border-[#e879f9] text-[#facc15] shadow-[0_0_24px_rgba(232,121,249,0.5)]'
                    : 'bg-[#241d11] border-[#e0b354] text-[#facc15]'
                }`}
              >
                <Trophy className="w-5 h-5" />
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-black text-[#f3efe6]">
                {battle.mode === 'pvp'
                  ? battle.winnerTeam === 'red'
                    ? '紅隊獲勝！'
                    : '藍隊獲勝！'
                  : battle.status === 'victory'
                    ? battle.stageId === 'babel_abyss'
                      ? '深淵破曉・真結局達成！'
                      : '討伐成功！'
                    : battle.endReason === 'time_up'
                      ? `${Math.max(1, Math.round(battle.durationMs / 60_000))} 分鐘限時已到`
                      : '討伐失敗'}
              </h2>
              <p className="text-xs sm:text-sm text-[#b5ae9f]">
                {battle.mode === 'pvp'
                  ? battle.endReason === 'pvp_time_decision'
                    ? '3 分鐘時間結束，依剩餘血量比例判定勝負。'
                    : '成功擊倒所有對手！'
                  : battle.status === 'victory'
                    ? battle.stageId === 'babel_abyss'
                      ? `耗時 ${formatTimer(battle.durationMs - battle.timeRemainingMs)} 擊碎「${stage.boss.name}」，失落聖言在群羊共鳴下重迎破曉！`
                      : `耗時 ${formatTimer(battle.durationMs - battle.timeRemainingMs)} 擊倒「${stage.boss.name}」！`
                    : battle.endReason === 'time_up'
                      ? `未能在 ${Math.max(1, Math.round(battle.durationMs / 60_000))} 分鐘內擊倒「${stage.boss.name}」，調整策略再戰一次！`
                      : '隊伍全體倒下，記得適時使用補血、護盾或破防打斷首領大招！'}
              </p>
            </div>

            {/* Abyss True Ending Banner */}
            {battle.status === 'victory' &&
              battle.mode !== 'pvp' &&
              battle.stageId === 'babel_abyss' && (
              <div className="rounded-lg bg-gradient-to-r from-[#241038]/95 via-[#2e1545]/95 to-[#291b10]/95 border border-[#e879f9]/70 px-4 py-3 text-center space-y-1 shadow-[0_0_24px_rgba(232,121,249,0.28)]">
                <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-display font-black text-[#f5d0fe]">
                  <Sparkles className="w-4 h-4 text-[#facc15]" />
                  <span>深淵終章全破・沉默巴別已化為晨光</span>
                </div>
                <p className="text-[11px] sm:text-xs text-[#e2d8f0]">
                  露露、暖暖與星絨與你並肩走過最終試煉，傳說稱號《深淵破曉者》與外觀「深淵虛空金紋」已收入圖鑑！
                </p>
              </div>
            )}

            {/* Rescued Lost Lamb Strip inside Victory Summary (Chapters 1-3) */}
            {battle.status === 'victory' &&
              battle.mode !== 'pvp' &&
              isLambStageId(battle.stageId) &&
              rescuedThisBattle && (
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#191812] border border-[#e0b354]/45">
                <div className="flex items-center gap-3 min-w-0">
                  <LostLambPixelSprite stageId={battle.stageId} rescued size={52} />
                  <div className="min-w-0 text-left">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#fde68a]">
                      <Heart className="w-3.5 h-3.5 text-[#fb7185] fill-[#fb7185] shrink-0" />
                      <span className="truncate">
                        已平安解救「{LOST_LAMBS[battle.stageId].name}」・{LOST_LAMBS[battle.stageId].blessing}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#9ea6b8] truncate">
                      {LOST_LAMBS[battle.stageId].rescuedLine}
                    </div>
                  </div>
                </div>
                <span className="font-mono tabular-nums text-xs font-bold text-[#34d399] shrink-0">
                  {lambProgress.rescuedStageIds.length}/3 隻
                </span>
              </div>
            )}

            {/* VICTORY MVP PIXEL BADGE & HERO CLOSE-UP SPOTLIGHT */}
            {mvpSummary && (
              <MvpVictorySpotlight
                mvpSummary={mvpSummary}
                battle={battle}
                myCombatantId={myCombatantId}
              />
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center bg-[#121622] border border-[#2b344b] rounded-lg p-3 font-mono tabular-nums">
              <div>
                <div className="text-[11px] text-[#94a3b8]">全場出詞</div>
                <div className="text-lg font-bold text-[#f3efe6] mt-0.5">
                  {battle.castHistory.length}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#94a3b8]">全場總傷</div>
                <div className="text-lg font-bold text-[#fb7185] mt-0.5">
                  {battle.totalDamageDealt.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#94a3b8]">BREAK 次數</div>
                <div className="text-lg font-bold text-[#facc15] mt-0.5">
                  {battle.totalBreaks}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#94a3b8]">解鎖注音</div>
                <div className="text-lg font-bold text-[#34d399] mt-0.5">
                  {myPool.length}/37
                </div>
              </div>
            </div>

            {battle.castHistory.length > 0 && (
              <div className="bg-[#10141f] border border-[#2b344b] rounded-lg p-3 sm:p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#e0b354] shrink-0" />
                    <div>
                      <div className="text-xs sm:text-[13px] font-bold text-[#fde68a] tracking-wide">
                        本場高光神詞回顧
                      </div>
                      <div className="text-[10px] text-[#94a3b8]">
                        精選 {highlightWords.length} 句亮點詠唱 · 全場共 {battle.castHistory.length} 詞
                      </div>
                    </div>
                  </div>
                  {battle.castHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playCursor();
                        setShowAllCastWords((prev) => !prev);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#161c2c] border border-[#33405c] text-[11px] font-semibold text-[#cbd5e1] hover:text-[#fde68a] hover:border-[#e0b354]/60 transition-colors cursor-pointer"
                    >
                      <span>
                        {showAllCastWords
                          ? '收合完整紀錄'
                          : `展開全部 ${battle.castHistory.length} 詞`}
                      </span>
                      {showAllCastWords ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>

                {highlightWords.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {highlightWords.map((item, idx) => {
                      const rec = item.record;
                      return (
                        <div
                          key={`${rec.word}_${idx}`}
                          className="rounded-md border px-3 py-2.5 space-y-1.5 transition-colors"
                          style={{
                            borderColor: item.borderHex,
                            backgroundColor: item.bgHex,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide shrink-0"
                                style={{
                                  color: item.accentHex,
                                  backgroundColor: 'rgba(9, 12, 20, 0.72)',
                                  border: `1px solid ${item.borderHex}`,
                                }}
                              >
                                {item.tag}
                              </span>
                              <span className="text-[10px] text-[#94a3b8] truncate">
                                {getCategoryLabel(rec.category)}
                              </span>
                            </div>
                            <span
                              className="font-mono text-[11px] font-bold tabular-nums shrink-0"
                              style={{ color: (rec.damage ?? 0) > 0 ? '#fb7185' : '#38bdf8' }}
                            >
                              {(rec.damage ?? 0) > 0
                                ? `-${(rec.damage ?? 0).toLocaleString()} 傷`
                                : `+${rec.energyGain} 能量`}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <div className="font-display text-base sm:text-[17px] font-black text-[#f8f5ec] tracking-wide truncate">
                              「{rec.word}」
                            </div>
                            <div className="text-[11px] text-[#cbd5e1] shrink-0">
                              by {rec.actorName}
                            </div>
                          </div>

                          {(rec.bibleRef || rec.meaning) && (
                            <div className="text-[11px] text-[#aeb8cc] leading-snug line-clamp-2 pt-0.5 border-t border-white/10">
                              {rec.bibleRef && (
                                <span className="text-[#fde047] font-semibold mr-1.5">
                                  {rec.bibleRef}
                                </span>
                              )}
                              {rec.meaning && <span>{rec.meaning}</span>}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {showAllCastWords && (
                  <div className="max-h-44 overflow-y-auto bg-[#0b0e17] border border-[#242c40] rounded-md p-2.5 space-y-1.5 text-xs">
                    <div className="text-[10px] font-semibold text-[#94a3b8] uppercase tracking-wider mb-1">
                      完整詠唱時間軸（最新優先）
                    </div>
                    {battle.castHistory
                      .slice()
                      .reverse()
                      .map((rec, idx) => (
                        <div
                          key={`${rec.word}_full_${idx}`}
                          className="flex items-center justify-between gap-2 text-[#cbd5e1]"
                        >
                          <span className="truncate">
                            <strong className="text-[#f3efe6]">【{rec.word}】</strong>
                            <span className="text-[#94a3b8] ml-1.5">
                              {rec.actorName} · {getCategoryLabel(rec.category)}
                              {rec.bibleRef ? ` · ${rec.bibleRef}` : ''}
                            </span>
                          </span>
                          <span className="font-mono text-[#38bdf8] shrink-0 tabular-nums">
                            {(rec.damage ?? 0) > 0
                              ? `-${rec.damage} 傷`
                              : `+${rec.energyGain} 能量`}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}

            {battleNewUnlocks.length > 0 && (
              <div className="rounded-lg bg-[#1e1a10] border border-[#e0b354]/70 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#fde047]">
                    <Trophy className="w-3.5 h-3.5" />
                    <span>本場新解鎖成就與獎勵（{battleNewUnlocks.length}）</span>
                  </div>
                  {onOpenAchievements && (
                    <button
                      type="button"
                      onClick={() => onOpenAchievements('achievements')}
                      className="text-[11px] font-semibold text-[#fef08a] hover:text-white underline underline-offset-4 cursor-pointer"
                    >
                      前往裝備
                    </button>
                  )}
                </div>
                <div className="space-y-1 text-xs">
                  {battleNewUnlocks.map((ach) => {
                    const t = ach.rewardTitleId ? TRAVELER_TITLES[ach.rewardTitleId] : null;
                    const s = ach.rewardSkinId ? ZHUYIN_POOL_SKINS[ach.rewardSkinId] : null;
                    return (
                      <div key={ach.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[#e2e8f0]">
                        <strong className="font-display text-[#f3efe6]">{ach.title}</strong>
                        {t && (
                          <span style={{ color: t.colorHex }}>
                            頭銜《{t.name}》
                          </span>
                        )}
                        {s && (
                          <span style={{ color: s.accentHex }}>
                            卡池外觀「{s.name}」
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(() => {
              const nextStage =
                battle.mode !== 'pvp' && battle.status === 'victory'
                  ? getNextStage(battle.stageId)
                  : null;
              const nextIsAbyss = nextStage?.id === 'babel_abyss';
              const canAdvance = Boolean(
                nextStage && onNextStage && (!nextIsAbyss || isAbyssUnlocked(lambProgress)),
              );

              return (
                <div className="space-y-2.5 pt-1">
                  {battle.mode !== 'solo' && !isHost && (
                    <div className="text-center text-xs text-[#fde68a]">
                      {canAdvance && nextStage
                        ? `等待房主立刻再戰、前往下一關「${nextStage.name}」或返回大廳…`
                        : '等待房主一鍵再戰或返回房間大廳，也可點擊下方離開房間…'}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {isHost && canAdvance && nextStage && (
                      <button
                        type="button"
                        onClick={() => {
                          sound.playCursor();
                          onNextStage?.();
                        }}
                        className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-md font-black text-sm cursor-pointer transition-all ${
                          nextIsAbyss
                            ? 'bg-gradient-to-r from-[#a855f7] via-[#e879f9] to-[#facc15] text-[#11101a] hover:brightness-110 shadow-[0_0_24px_rgba(232,121,249,0.42)]'
                            : 'bg-gradient-to-r from-[#eab308] to-[#facc15] text-[#11131a] hover:from-[#facc15] hover:to-[#fef08a] shadow-[0_0_20px_rgba(250,204,21,0.35)]'
                        }`}
                      >
                        <span>
                          {nextIsAbyss
                            ? `踏入隱藏深淵：${nextStage.name}（${nextStage.boss.name}）`
                            : `前往下一關：${nextStage.name}（${nextStage.boss.name}）`}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                    {battle.mode !== 'solo' && isHost && onRematch && (
                      <button
                        type="button"
                        onClick={() => {
                          sound.playBoost(2);
                          onRematch();
                        }}
                        className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-md font-black text-sm cursor-pointer transition-all ${
                          canAdvance
                            ? 'border border-[#34d399]/75 bg-[#0e2920] text-[#a7f3d0] hover:bg-[#153b2e]'
                            : 'bg-gradient-to-r from-[#eab308] to-[#facc15] text-[#11131a] hover:from-[#facc15] hover:to-[#fef08a] shadow-[0_0_20px_rgba(250,204,21,0.35)]'
                        }`}
                      >
                        <Swords className="w-4 h-4" />
                        原班人馬立刻再戰
                      </button>
                    )}
                    {isHost && (
                      <button
                        type="button"
                        onClick={onRestartOrLobby}
                        className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-md font-bold text-sm cursor-pointer transition-colors ${
                          canAdvance || (battle.mode !== 'solo' && Boolean(onRematch))
                            ? 'border border-[#e0b354]/60 bg-[#1a1712] text-[#fde68a] hover:bg-[#262016]'
                            : 'bg-[#e0b354] text-[#11131a] hover:bg-[#f2ca70]'
                        }`}
                      >
                        <RotateCcw className="w-4 h-4" />
                        {battle.mode === 'solo' ? '再戰本關' : '返回房間大廳'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onExit}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-[#3e4862] text-[#e2e8f0] font-semibold text-sm hover:border-[#e0b354] hover:text-white cursor-pointer"
                    >
                      {battle.mode === 'solo' ? '返回整備選單' : '離開房間回首頁'}
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
      {/* FULLSCREEN HD-2D 6-JOB ULTIMATE PIXEL-SILHOUETTE CUT-IN OVERLAY (Solo / Multi-Chain Split / PvP Clash) */}
      <UltimateCutInOverlay entries={ultCutInEntries} exiting={ultCutInExiting} />

      {/* FULLSCREEN HD-2D BOSS SIGNATURE ULTIMATE CUT-IN OVERLAY (with Beginner/Party Counter Tip) */}
      <BossUltimateCutInOverlay entry={bossUltCutIn} exiting={bossUltCutInExiting} />

      {/* SCREEN-SPANNING ASTRAL / VOID DEVOUR ZHUYIN SIPHON VFX (Stage 3 P2 & Abyss P2) */}
      {battle.mode !== 'pvp' && (
        <AstralDevourSiphonVfx
          stageId={battle.stageId}
          bossPhase={battle.bossPhase}
          bossBroken={Boolean(rightSide[0]?.isBroken)}
          bossMechanic={battle.bossMechanic}
          myCombatantId={myCombatantId}
          myPool={myPool}
          paused={battle.paused && battle.status === 'ongoing'}
          onDevourTriggered={handleAstralDevourTriggered}
        />
      )}

      {/* SCREEN-SPANNING FLUID WORD-LAUNCH PARTICLE TRAJECTORY & DYNAMIC AFTERIMAGES */}
      <WordFlightTrailVfx
        launches={wordFlightLaunches}
        paused={battle.paused && battle.status === 'ongoing'}
      />

      {/* LOW-HP HEARTBEAT CRISIS VIGNETTE (when local hero HP <= 28% during active combat) */}
      {me &&
        me.alive &&
        battle.status === 'ongoing' &&
        !battle.paused &&
        me.hp / Math.max(1, me.maxHp) <= 0.28 && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[55] animate-aaa-crisis-heartbeat"
            style={{
              background:
                'radial-gradient(ellipse at center, transparent 58%, rgba(185, 28, 28, 0.32) 86%, rgba(127, 29, 29, 0.58) 100%)',
            }}
          />
        )}
      {/* CINEMATIC PRE-BATTLE BOSS TERRITORY ENTRANCE + BOSS ROARING TAUNT + FULLSCREEN 3-2-1 COUNTDOWN */}
      <BattleIntroOverlay
        battleId={battle.id}
        mode={battle.mode}
        stageId={battle.stageId}
        bossName={singleBoss?.name}
        bossMonsterKey={singleBoss?.monsterKey}
        introRemainingMs={battle.status === 'ongoing' ? (battle.introRemainingMs ?? 0) : 0}
        paused={battle.paused}
        canSkip={battle.mode === 'solo' && Boolean(onSkipIntro)}
        onSkip={onSkipIntro}
      />
    </div>
  );
}
