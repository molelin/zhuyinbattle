import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Flame,
  Heart,
  Lightbulb,
  LogOut,
  Music,
  Pause,
  Play,
  RotateCcw,
  Scale,
  Shield,
  Sparkles,
  Sprout,
  Swords,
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
import { LAMB_SKILLS, LOST_LAMB_DEFS } from '../shared/lambPets.ts';
import type {
  BattleState,
  Combatant,
  WordSubmitFeedback,
} from '../shared/types.ts';
import { preloadChromaKeyedCombatVfx } from '../utils/chromaKeyVfx.ts';
import { sound } from '../utils/sound.ts';
import { STAGE_BACKDROPS, STAGE_FALLBACK_GRADIENTS } from '../utils/stageAssets.ts';
import {
  StageCameraController,
  getUltimateCameraKind,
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
  BossBreakAmbientOverlay,
  StatusIconBadge,
  UnitHitReactionOverlay,
  UnitStatusBurstOverlay,
  type HitReactionKind,
  type HitReactionState,
  type UnitStatusBurst,
  type UnitStatusBurstKind,
} from './HitReactionEffects.tsx';
import { loadRescuedLambs, type RescuedLambProgress } from '../utils/storage.ts';
import {
  LOST_LAMBS,
  LostLambPixelSprite,
  LostLambRescueModal,
} from './LostLambRescueModal.tsx';
import { MvpVictorySpotlight } from './MvpVictorySpotlight.tsx';
import { HeroPixelSprite, MonsterPixelSprite, preloadHitSprites } from './PixelSprites.tsx';
import { StageAtmosphereHud, StageAtmosphereOverlay } from './StageAtmosphereLayer.tsx';
import { ZhuyinPoolPanel } from './ZhuyinPoolPanel.tsx';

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
  onRedrawPool?: () => void;
  onSetReviveTarget?: (targetId: string | null) => void;
  onPatLamb?: (petId: string) => void;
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
  '已解救的小羊會隨隊幫忙！看到牠頭上出現愛心時點擊摸摸牠，立刻 +1 能量！',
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

function getBossActionMotionClass(monsterKey?: string): string {
  if (monsterKey === 'ember_drake') return 'animate-boss-swoop';
  if (monsterKey === 'astral_archon') return 'animate-boss-astral';
  return 'animate-boss-slam';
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

function getBossHitMotionClass(monsterKey: string | undefined, kind: HitReactionKind): string {
  if (kind === 'break') return 'animate-boss-hit-break';
  if (kind === 'crit' || kind === 'heavy') return 'animate-boss-hit-heavy';
  if (kind === 'guard') return 'animate-hit-guard-right';
  if (monsterKey === 'ember_drake' || monsterKey === 'ember_sentinel') return 'animate-boss-hit-drake';
  if (monsterKey === 'astral_archon' || monsterKey === 'astral_wraith') return 'animate-boss-hit-astral';
  return 'animate-boss-hit-treant';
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
  onSetReviveTarget,
  onPatLamb,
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
  const [backdropError, setBackdropError] = useState(false);

  // Dynamic visual effects & animation states
  const [wordVfxList, setWordVfxList] = useState<ActiveWordVfx[]>([]);
  const [activeSkillVfx, setActiveSkillVfx] = useState<ActiveSkillVfx | null>(null);
  const [skillImpactReady, setSkillImpactReady] = useState<boolean>(true);
  const [ultCutInEntries, setUltCutInEntries] = useState<ActiveUltimateCutInEntry[]>([]);
  const [ultCutInExiting, setUltCutInExiting] = useState<boolean>(false);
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

  useEffect(() => {
    setLambPhase('rescue');
    setRescuedThisBattle(false);
    setLambProgress(loadRescuedLambs());
    ultChainStartedAtRef.current = 0;
    setUltCutInEntries([]);
    setUltCutInExiting(false);
    holdingReviveTargetRef.current = null;
    setLocalHoldingReviveTargetId(null);
    prevAliveByIdRef.current.clear();
  }, [battle.id]);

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
  const lastPhaseRef = useRef<1 | 2>(1);
  const hitTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const lungeTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const statusBurstTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const recentBurstKeyTsRef = useRef<Map<string, number>>(new Map());
  const seenFloatingEventIdsRef = useRef<Set<string>>(new Set());
  const prevStatusSnapshotRef = useRef<Map<string, { atkUp: boolean; defDown: boolean }>>(new Map());
  const skillVfxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skillPhaseTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const ultImpactTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const ultExitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultChainStartedAtRef = useRef<number>(0);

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
    const hitTimersMap = hitTimersRef.current;
    const lungeTimersMap = lungeTimersRef.current;
    const statusTimersSet = statusBurstTimersRef.current;
    const skillPhaseTimersSet = skillPhaseTimersRef.current;
    const ultImpactTimersSet = ultImpactTimersRef.current;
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
      if (skillVfxTimerRef.current) clearTimeout(skillVfxTimerRef.current);
      if (ultExitTimerRef.current) clearTimeout(ultExitTimerRef.current);
      if (ultClearTimerRef.current) clearTimeout(ultClearTimerRef.current);
    };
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

  // Trigger dramatic Boss Phase 2 screen shake
  useEffect(() => {
    if (battle.bossPhase === 2 && lastPhaseRef.current === 1) {
      lastPhaseRef.current = 2;
      triggerStageCamera('boss_heavy', 'left');
      sound.playBreak();
    } else if (battle.bossPhase === 1) {
      lastPhaseRef.current = 1;
    }
  }, [battle.bossPhase]);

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
            isHeavyBossHit: vfx.actorIsMonster && (vfx.isAoe || bossPhaseSnapshot === 2),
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
      } else if (anim.triggeredBreak) {
        triggerStageCamera('ultimate', vfx.direction);
        triggerViewportShake('break', vfx.direction, 0.32);
      } else if (vfx.actorIsMonster) {
        triggerStageCamera(vfx.isHeavy ? 'boss_heavy' : 'skill', 'left');
        if (vfx.isHeavy) {
          triggerViewportShake('boss_heavy', 'left', 0.3);
        }
      } else if (!vfx.isSupport) {
        triggerStageCamera('skill', vfx.direction);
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

    if (isBibleWord) {
      sound.playBibleSymphony();
      if (ev.triggeredBreak) {
        triggerStageCamera('ultimate', orb.direction);
        sound.playBreak();
      } else {
        triggerStageCamera('bible', orb.direction);
      }
    } else if (ev.triggeredBreak) {
      triggerStageCamera('break', orb.direction);
      sound.playBreak();
    } else if (ev.isCrit) {
      triggerStageCamera('skill', orb.direction);
      sound.playHit(true);
    } else if (ev.hitWeakness) {
      triggerStageCamera('word_weak', orb.direction);
      sound.playHit(true);
    } else if (ev.actorId === myCombatantId) {
      sound.playHit(false);
    }

    setTimeout(() => {
      setWordVfxList((prev) => prev.filter((item) => item.id !== orb.id));
    }, isBibleWord ? 1620 : 840);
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

  useEffect(() => {
    if (battle.status === 'victory') {
      if (battle.mode === 'pvp' && battle.winnerTeam && battle.winnerTeam !== myTeam) {
        sound.playDefeat();
      } else {
        sound.playVictory();
      }
    } else if (battle.status === 'defeat') {
      sound.playDefeat();
    }
  }, [battle.status, battle.mode, battle.winnerTeam, myTeam]);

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

  const renderWeaknesses = (unit: Combatant, size: 'sm' | 'lg' = 'sm') => (
    <div className={`flex flex-wrap items-center justify-center ${size === 'lg' ? 'gap-1.5' : 'gap-1'}`}>
      {unit.weaknesses.map((w) => {
        const revealed = unit.revealedWeaknessIds.includes(w.id);
        return (
          <span
            key={w.id}
            title={revealed ? w.label : '尚未揭露的詞庫／注音弱點'}
            className={`rounded font-black border tracking-wide whitespace-nowrap ${
              size === 'lg' ? 'px-2.5 py-0.5 text-xs sm:text-sm shadow-sm' : 'px-2 py-0.5 text-xs'
            } ${
              revealed
                ? w.kind === 'category'
                  ? 'bg-[#36260d] border-[#facc15] text-[#fef08a]'
                  : w.kind === 'length'
                    ? 'bg-[#122c42] border-[#38bdf8] text-[#e0f2fe]'
                    : 'bg-[#103328] border-[#34d399] text-[#d1fae5]'
                : 'bg-[#171c29] border-[#364056] text-[#7c88a3]'
            }`}
          >
            {revealed ? w.shortLabel : '?'}
          </span>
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
        {/* Floating Events directly above sprite (compact anchor in 3-4P grid so row 2 never overlaps row 1 HUD) */}
        {floaters.length > 0 && (
          <div className={`absolute left-1/2 z-30 pointer-events-none ${total >= 3 ? '-top-1' : '-top-6'}`}>
            {floaters.slice(-2).map((ev, eIdx) => (
              <span
                key={ev.id}
                style={{ marginTop: `${eIdx * -18}px` }}
                className={`block animate-float-damage font-display font-black whitespace-nowrap drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] ${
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
            ))}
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

  const renderBossTopHud = (boss: Combatant) => {
    const hpPct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
    const atbPct = Math.max(0, Math.min(100, boss.atb));
    const breakMaxMs = battle.breakDurationMs || 10_000;
    const breakSec = (boss.breakRemainingMs / 1000).toFixed(1);
    const scaling = getBossPartyScaling(battle.partySize || 1);

    return (
      <div className="relative z-20 rounded-lg bg-[#0d111d]/84 backdrop-blur-md border border-[#3c4866]/80 px-2.5 py-1 sm:px-3.5 sm:py-2 space-y-1 sm:space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            <h2 className="font-display text-sm sm:text-lg font-black text-[#f3efe6] leading-none truncate">
              {boss.name}
            </h2>
            <span
              className={`text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${
                battle.bossPhase === 2 ? 'text-[#fb7185]' : 'text-[#e0b354]'
              }`}
            >
              {battle.bossPhase === 2 ? '狂暴二階段' : '第一階段'}
            </span>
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
              className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded border text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${
                boss.isBroken
                  ? 'bg-[#423210] border-[#facc15] text-[#fef08a]'
                  : 'bg-[#122436] border-[#38bdf8]/60 text-[#7dd3fc]'
              }`}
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
                  battle.bossPhase === 2
                    ? 'bg-gradient-to-r from-[#e11d48] to-[#fb7185]'
                    : 'bg-gradient-to-r from-[#dc2626] to-[#f97316]'
                }`}
                style={{ width: `${hpPct}%` }}
              />
              <div
                className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-[#fef08a]/90"
                title="50% 血量觸發狂暴二階段並切換弱點"
              />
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

          // Stage 2: 焚城龍息蓄力
          if (battle.stageId === 'ember_ruins' && (mech.breathChargeMs ?? 0) > 0) {
            const chargeMs = mech.breathChargeMs ?? 0;
            const chargeMax = mech.breathChargeMaxMs || 14_000;
            const pct = Math.max(0, Math.min(100, (chargeMs / chargeMax) * 100));
            return (
              <div className="flex items-center gap-2 px-2 py-1 rounded border border-[#f97316]/85 bg-[#33100b]/95 text-[10px] sm:text-[11px] shadow-[0_0_14px_rgba(249,115,22,0.35)]">
                <Flame className="w-3.5 h-3.5 text-[#fb923c] shrink-0 animate-pulse" />
                <span className="font-black text-[#fed7aa] whitespace-nowrap">
                  焚城龍息蓄力中!
                </span>
                <span className="text-[#fdba74] hidden sm:inline truncate">
                  倒數結束前破盾可打斷並觸發反噬重傷
                </span>
                <div className="flex-1 h-1.5 rounded-full bg-[#1a0705] border border-[#f97316]/50 overflow-hidden min-w-[44px]">
                  <div
                    className="h-full bg-gradient-to-r from-[#dc2626] via-[#f97316] to-[#fde047] transition-all duration-200"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="font-mono tabular-nums font-black text-[#fef08a] shrink-0">
                  {(chargeMs / 1000).toFixed(1)}s
                </span>
              </div>
            );
          }

          // Stage 3 Phase 1: 星界律法
          if (battle.stageId === 'astral_sanctum' && battle.bossPhase === 1 && mech.activeDecree) {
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
                  星界律法 · {title}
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

          // Stage 3 Phase 2: 每 20 秒吸收玩家一個注音
          if (battle.stageId === 'astral_sanctum' && battle.bossPhase === 2) {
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
                  星界吞噬（每 20s 吸收 1 注音）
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
          {/* Floating Damage / Break Numbers anchored on Boss sprite so they never collide with Top HUD or weakness plaque */}
          {floaters.length > 0 && (
            <div className="absolute top-2 left-1/2 z-30 pointer-events-none">
              {floaters.slice(-3).map((ev, eIdx) => (
                <span
                  key={ev.id}
                  style={{ marginTop: `${eIdx * -22}px` }}
                  className={`block animate-float-damage font-display font-black whitespace-nowrap drop-shadow-[0_3px_10px_rgba(0,0,0,0.95)] ${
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
              ))}
            </div>
          )}

          {battle.bossPhase === 2 && !boss.isBroken && (
            <div className="absolute -inset-5 rounded-full bg-radial from-[#e11d48]/35 via-[#f97316]/15 to-transparent blur-md pointer-events-none" />
          )}
          {battle.stageId === 'ancient_forest' &&
            (battle.bossMechanic?.regenChannelMs ?? 0) > 0 &&
            !boss.isBroken && (
              <div className="absolute -inset-6 rounded-full bg-radial from-[#34d399]/35 via-[#10b981]/15 to-transparent blur-md animate-pulse pointer-events-none" />
            )}
          {battle.stageId === 'ember_ruins' &&
            (battle.bossMechanic?.breathChargeMs ?? 0) > 0 &&
            !boss.isBroken && (
              <div className="absolute -inset-6 rounded-full bg-radial from-[#f97316]/45 via-[#dc2626]/22 to-transparent blur-md animate-pulse pointer-events-none" />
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
                />
              </div>
            </>
          )}

          <div
            key={`${boss.id}_${chargeTs}_${lungeTs}_${hitTs}_${boss.isBroken ? 'brk' : 'ok'}`}
            className={`relative z-10 ${
              isHitting && hitReaction
                ? getBossHitMotionClass(boss.monsterKey, hitReaction.kind)
                : isCharging
                  ? 'animate-actor-charge-left'
                  : isLunging
                    ? getBossActionMotionClass(boss.monsterKey)
                    : boss.isBroken
                      ? battle.paused
                        ? 'translate-y-3 -rotate-5 opacity-85'
                        : 'animate-boss-broken-stagger'
                      : !battle.paused
                        ? 'animate-boss-hover'
                        : ''
            }`}
          >
            <MonsterPixelSprite
              monsterKey={boss.monsterKey ?? 'forest_treant'}
              size={bossSpriteSize}
              facing="left"
              pose={
                boss.isBroken || (isHitting && hitReaction?.kind !== 'guard')
                  ? 'hit'
                  : isCharging || isLunging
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
          className="battle-stage-box relative flex-1 rounded-xl overflow-hidden border border-[#e0b354]/45 shadow-[0_14px_38px_rgba(0,0,0,0.65)] flex flex-col"
          style={{ background: STAGE_FALLBACK_GRADIENTS[battle.stageId] }}
        >
          <div
            ref={cameraRigRef}
            className="relative flex-1 min-h-0 flex flex-col justify-between p-2 sm:p-3 will-change-transform origin-center"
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

          {/* Live Combat VFX Layer (flying word-rune projectiles, slashes, meteors, arrows, holy pillars, boss shockwaves) */}
          <BattleStageVfx
            stageId={battle.stageId}
            paused={battle.paused}
            hasTopHud={Boolean(singleBoss) || battle.mode === 'pvp'}
            wordVfxList={wordVfxList}
            skillVfx={activeSkillVfx}
            skillImpactReady={skillImpactReady}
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

          {/* Dramatic Phase 2 Banner */}
          {battle.phaseBanner && (
            <div className="relative z-30 mt-2 px-4 py-2 rounded-md bg-[#3c121d]/95 border border-[#fb7185] text-center font-display text-sm sm:text-base font-bold text-[#fecdd3] shadow-[0_0_24px_rgba(251,113,133,0.45)] flex items-center justify-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#facc15] shrink-0" />
              <span>{battle.phaseBanner.text}</span>
            </div>
          )}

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
              {battle.mode !== 'pvp' && (battle.lambPets?.length ?? 0) > 0 ? (
                <div className="flex flex-wrap items-end justify-center gap-1.5 sm:gap-3 pb-1 z-20">
                  {(battle.lambPets ?? []).map((pet) => {
                    const lambDef = LOST_LAMB_DEFS[pet.lambId];
                    const skillDef = LAMB_SKILLS[pet.skillId];
                    const nowTs = Date.now();
                    const showSpeech = Boolean(
                      pet.speechText && (pet.speechExpiresAt ?? 0) > nowTs,
                    );
                    const canPat =
                      Boolean(onPatLamb) &&
                      battle.status === 'ongoing' &&
                      !battle.paused &&
                      Boolean(me?.alive) &&
                      (pet.patReadyAt ?? 0) <= nowTs;
                    const cdPct =
                      pet.maxCooldownMs > 0
                        ? Math.max(
                            0,
                            Math.min(100, ((pet.maxCooldownMs - pet.cooldownMs) / pet.maxCooldownMs) * 100),
                          )
                        : 100;
                    const petSize = stageHeight >= 300 ? 44 : 34;

                    const motionClass =
                      pet.actionState === 'charging_boss'
                        ? 'translate-x-12 sm:translate-x-24 -translate-y-2 scale-110'
                        : pet.actionState === 'running_to_ally'
                          ? '-translate-x-5 sm:-translate-x-10 -translate-y-1.5 scale-105'
                          : pet.actionState === 'reviving'
                            ? '-translate-x-6 sm:-translate-x-12 -translate-y-1 scale-105'
                            : pet.actionState === 'cheering'
                              ? '-translate-y-3 scale-110'
                              : '';

                    return (
                      <button
                        key={pet.id}
                        type="button"
                        disabled={!canPat}
                        onClick={() => {
                          if (!canPat || !onPatLamb) return;
                          sound.playLambRescue();
                          onPatLamb(pet.id);
                        }}
                        title={
                          canPat
                            ? `點擊摸摸「${pet.name}」獲得 +1 能量！（裝備：${skillDef.name}）`
                            : `${pet.name} · ${skillDef.name}（${skillDef.shortTag}）`
                        }
                        className={`group relative flex flex-col items-center select-none transition-transform duration-500 ease-out min-w-[44px] min-h-[44px] ${motionClass} ${
                          canPat ? 'cursor-pointer hover:scale-110 active:scale-95' : 'cursor-default'
                        }`}
                      >
                        {/* Lamb Speech Bubble or Pat-Me Heart Prompt */}
                        {showSpeech ? (
                          <div
                            className="mb-0.5 px-1.5 py-0.5 rounded bg-[#141928]/95 border text-[9px] sm:text-[10px] font-bold text-[#fef08a] whitespace-nowrap shadow-md max-w-[140px] truncate"
                            style={{ borderColor: `${skillDef.accentHex}b3` }}
                          >
                            {pet.speechText}
                          </div>
                        ) : canPat ? (
                          <div className="mb-0.5 px-1.5 py-0.5 rounded bg-[#3b1222]/95 border border-[#fb7185] text-[9px] font-black text-[#fecdd3] whitespace-nowrap shadow-[0_0_12px_rgba(251,113,133,0.5)] animate-bounce">
                            ♥ 摸摸 +1能
                          </div>
                        ) : null}

                        {/* Active Skill Aura + Pixel Sprite */}
                        <div className="relative flex flex-col items-center">
                          {(pet.actionState !== 'idle' || canPat) && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute -inset-1.5 rounded-full blur-sm opacity-75 animate-pulse"
                              style={{
                                background: `radial-gradient(circle, ${canPat ? '#fb7185' : skillDef.accentHex}70 0%, transparent 72%)`,
                              }}
                            />
                          )}
                          <div
                            className="relative"
                            style={{
                              transform:
                                pet.actionState === 'charging_boss' ? 'scaleX(-1)' : undefined,
                            }}
                          >
                            <LostLambPixelSprite stageId={pet.lambId} rescued={true} size={petSize} />
                          </div>
                          <div className="-mt-1.5 w-8 h-2 rounded-full bg-black/60 blur-[1.5px]" />
                        </div>

                        {/* Compact Name + Skill Cooldown Bar */}
                        <div className="mt-0.5 px-1.5 py-0.5 rounded bg-[#0c101b]/82 border border-[#2c354c]/85 backdrop-blur-sm min-w-[54px] text-center">
                          <div className="flex items-center justify-center gap-1 text-[9px] leading-none">
                            <span
                              className="font-bold"
                              style={{ color: lambDef.accentHex }}
                            >
                              {pet.name}
                            </span>
                            <span className="text-[8px] text-[#cbd5e1] hidden sm:inline truncate max-w-[52px]">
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
              ) : (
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

          {/* Dismissible Single-Line Rotating Battle Tip (Only when stage has ample space so it never overlaps mobile heroes) */}
          {showBattleTip &&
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

        {/* BOTTOM COMMAND DECK: Left = Smart-Dimming Zhuyin Rune Pool, Right = Compact Energy + 3 Horizontal Job Skills */}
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
            />
          </div>

          {/* Right 4 cols: Plan A — Compact Energy Meter + 3 Full-Width Stacked Skill Rows */}
          <div
            className={`sm:col-span-4 min-w-0 hd2d-panel rounded-lg px-2.5 py-2 sm:px-3 sm:py-2 flex flex-col justify-between gap-1.5 transition-all duration-300 ${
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
                  Boolean(me?.alive) &&
                  !myRevivingTargetName &&
                  (me?.energy ?? 0) >= skill.energyCost;
                const pct = Math.min(100, ((me?.energy ?? 0) / skill.energyCost) * 100);
                const isUlt = skill.energyCost >= 8;
                const highlightUltMax = isUlt && canCast && isMyEnergyFull && !battle.paused;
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
                      onCastSkill({
                        skillId: skill.id,
                        targetId: activeTarget?.id,
                      });
                    }}
                    className={`relative w-full text-left rounded-md px-2.5 py-1.5 border overflow-hidden flex flex-col justify-center gap-0.5 flex-1 transition-all ${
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

      {/* POST-STAGE LOST LAMB RESCUE SCENE (Solo & Co-op Victory before Next Stage / Summary) */}
      {battle.status === 'victory' && battle.mode !== 'pvp' && lambPhase === 'rescue' && (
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
        !(battle.status === 'victory' && battle.mode !== 'pvp' && lambPhase === 'rescue') && (
        <div className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div
            className={`hd2d-panel hd2d-frame-gold rounded-xl w-full max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-4 ${
              mvpSummary ? 'max-w-4xl' : 'max-w-xl'
            }`}
          >
            <div className="text-center space-y-1.5">
              <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#241d11] border border-[#e0b354] text-[#facc15]">
                <Trophy className="w-5 h-5" />
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-black text-[#f3efe6]">
                {battle.mode === 'pvp'
                  ? battle.winnerTeam === 'red'
                    ? '紅隊獲勝！'
                    : '藍隊獲勝！'
                  : battle.status === 'victory'
                    ? '討伐成功！'
                    : battle.endReason === 'time_up'
                      ? '4 分鐘限時已到'
                      : '討伐失敗'}
              </h2>
              <p className="text-xs sm:text-sm text-[#b5ae9f]">
                {battle.mode === 'pvp'
                  ? battle.endReason === 'pvp_time_decision'
                    ? '3 分鐘時間結束，依剩餘血量比例判定勝負。'
                    : '成功擊倒所有對手！'
                  : battle.status === 'victory'
                    ? `耗時 ${formatTimer(battle.durationMs - battle.timeRemainingMs)} 擊倒「${stage.boss.name}」！`
                    : battle.endReason === 'time_up'
                      ? `未能在 4 分鐘內擊倒「${stage.boss.name}」，調整策略再戰一次！`
                      : '隊伍全體倒下，記得適時使用補血、護盾或破防打斷首領大招！'}
              </p>
            </div>

            {/* Rescued Lost Lamb Strip inside Victory Summary */}
            {battle.status === 'victory' && battle.mode !== 'pvp' && rescuedThisBattle && (
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#191812] border border-[#e0b354]/45">
                <div className="flex items-center gap-3 min-w-0">
                  <LostLambPixelSprite stageId={battle.stageId} rescued size={44} />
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
              <div className="max-h-36 overflow-y-auto bg-[#10141f] border border-[#273046] rounded-md p-3 space-y-1.5 text-xs">
                <div className="text-[11px] font-semibold text-[#e0b354] mb-1">
                  本場詠唱詞彙紀錄
                </div>
                {battle.castHistory
                  .slice()
                  .reverse()
                  .map((rec, idx) => (
                    <div
                      key={`${rec.word}_${idx}`}
                      className="flex items-center justify-between gap-2 text-[#cbd5e1]"
                    >
                      <span className="truncate">
                        <strong className="text-[#f3efe6]">【{rec.word}】</strong>
                        <span className="text-[#94a3b8] ml-1.5">
                          {rec.actorName} · {getCategoryLabel(rec.category)}
                          {rec.bibleRef ? ` · ${rec.bibleRef}` : ''}
                        </span>
                      </span>
                      <span className="font-mono text-[#38bdf8] shrink-0">
                        +{rec.energyGain} 能量
                      </span>
                    </div>
                  ))}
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
              const canAdvance = Boolean(nextStage && onNextStage);

              return (
                <div className="space-y-2.5 pt-1">
                  {battle.mode !== 'solo' && !isHost && (
                    <div className="text-center text-xs text-[#fde68a]">
                      {canAdvance && nextStage
                        ? `等待房主前往下一關「${nextStage.name}（${nextStage.boss.name}）」或返回房間大廳…`
                        : '等待房主返回房間大廳重新整備，或點擊下方離開房間…'}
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
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-gradient-to-r from-[#eab308] to-[#facc15] text-[#11131a] font-black text-sm hover:from-[#facc15] hover:to-[#fef08a] shadow-[0_0_20px_rgba(250,204,21,0.35)] cursor-pointer transition-all"
                      >
                        <span>
                          前往下一關：{nextStage.name}（{nextStage.boss.name}）
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                    {isHost && (
                      <button
                        type="button"
                        onClick={onRestartOrLobby}
                        className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-md font-bold text-sm cursor-pointer transition-colors ${
                          canAdvance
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
    </div>
  );
}
