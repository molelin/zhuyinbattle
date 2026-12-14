import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Clock,
  Flame,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  TRAVELER_TITLES,
  ZHUYIN_POOL_SKINS,
  getTitleDef,
  type AchievementDefinition,
  type PoolSkinId,
} from '../shared/achievements.ts';
import { computeBattleMvp } from '../shared/battleEngine.ts';
import { getCategoryLabel } from '../shared/dictionary.ts';
import { JOBS, STAGES, getBossPartyScaling } from '../shared/jobs.ts';
import type {
  BattleState,
  Combatant,
  WordSubmitFeedback,
} from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { STAGE_BACKDROPS, STAGE_FALLBACK_GRADIENTS } from '../utils/stageAssets.ts';
import {
  BattleStageVfx,
  deriveSkillVfx,
  deriveWordVfx,
  type ActiveSkillVfx,
  type ActiveWordVfx,
} from './BattleStageVfx.tsx';
import { MvpVictorySpotlight } from './MvpVictorySpotlight.tsx';
import { HeroPixelSprite, MonsterPixelSprite } from './PixelSprites.tsx';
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
  onRedrawPool: () => void;
  onRestartOrLobby: () => void;
  onExit: () => void;
  onOpenCompendium: () => void;
  poolSkinId?: PoolSkinId;
  battleNewUnlocks?: AchievementDefinition[];
  onOpenAchievements?: (tab?: 'achievements' | 'titles' | 'skins') => void;
}

function formatTimer(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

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
  onRedrawPool,
  onRestartOrLobby,
  onExit,
  onOpenCompendium,
  poolSkinId = 'classic_filigree',
  battleNewUnlocks = [],
  onOpenAchievements,
}: BattleArenaProps) {
  const stage = STAGES[battle.stageId];
  const [selectedEnemyId, setSelectedEnemyId] = useState<string>('');
  const [backdropError, setBackdropError] = useState(false);

  // Dynamic visual effects & animation states
  const [wordVfxList, setWordVfxList] = useState<ActiveWordVfx[]>([]);
  const [activeSkillVfx, setActiveSkillVfx] = useState<ActiveSkillVfx | null>(null);
  const [stageShakeKey, setStageShakeKey] = useState(0);
  const [lungingIds, setLungingIds] = useState<Record<string, number>>({});
  const [hittingIds, setHittingIds] = useState<Record<string, number>>({});
  const [heroClickPulses, setHeroClickPulses] = useState<Record<string, number>>({});

  const lastAnimIdRef = useRef<string | null>(null);
  const lastWordIdRef = useRef<string | null>(null);
  const lastPhaseRef = useRef<1 | 2>(1);

  const me = useMemo(
    () => battle.combatants.find((c) => c.id === myCombatantId) ?? null,
    [battle.combatants, myCombatantId],
  );
  const myJob = me?.jobId ? JOBS[me.jobId] : null;
  const myPool = myCombatantId ? (battle.poolsByCombatantId[myCombatantId] ?? []) : [];
  const myLastUnlocked = myCombatantId
    ? (battle.lastUnlockedByCombatantId[myCombatantId] ?? null)
    : null;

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
      setStageShakeKey((k) => k + 1);
      sound.playBreak();
    } else if (battle.bossPhase === 1) {
      lastPhaseRef.current = 1;
    }
  }, [battle.bossPhase]);

  // Trigger skill lunge, hit flash, VFX overlay, screen shake & sound
  useEffect(() => {
    const anim = battle.lastAnimation;
    if (!anim || anim.id === lastAnimIdRef.current) return;
    lastAnimIdRef.current = anim.id;

    const vfx = deriveSkillVfx(anim, battle.combatants);
    setActiveSkillVfx(vfx);

    const now = Date.now();
    setLungingIds((prev) => ({ ...prev, [anim.actorId]: now }));

    if (!vfx.isSupport) {
      const nextHits: Record<string, number> = {};
      for (const tid of anim.targetIds) {
        if (tid !== anim.actorId) nextHits[tid] = now;
      }
      setHittingIds((prev) => ({ ...prev, ...nextHits }));
    }

    if (anim.triggeredBreak || anim.isUltimate || vfx.actorIsMonster) {
      setStageShakeKey((k) => k + 1);
    }

    if (anim.triggeredBreak) {
      sound.playBreak();
    } else if (anim.isUltimate) {
      sound.playBoost(2);
    } else if (vfx.isSupport) {
      sound.playHeal();
    } else {
      sound.playHit(false);
    }

    const cleanupTimer = setTimeout(() => {
      setActiveSkillVfx((curr) => (curr?.id === vfx.id ? null : curr));
    }, 1350);

    return () => clearTimeout(cleanupTimer);
  }, [battle.lastAnimation, battle.combatants]);

  // Trigger flying Word-Rune projectile & impact VFX on every valid word submitted!
  useEffect(() => {
    const ev = battle.lastWordEvent;
    if (!ev || !ev.ok || ev.id === lastWordIdRef.current) return;
    lastWordIdRef.current = ev.id;

    const orb = deriveWordVfx(ev, battle.combatants);
    setWordVfxList((prev) => [...prev.slice(-4), orb]);

    const now = Date.now();
    setLungingIds((prev) => ({ ...prev, [ev.actorId]: now }));

    const actorUnit = battle.combatants.find((c) => c.id === ev.actorId);
    const hitTarget =
      (ev.targetId ? battle.combatants.find((c) => c.id === ev.targetId) : undefined) ??
      battle.combatants.find((c) => c.isMonster && c.alive) ??
      battle.combatants.find((c) => c.alive && actorUnit && c.team !== actorUnit.team);
    if (hitTarget) {
      setHittingIds((prev) => ({ ...prev, [hitTarget.id]: now }));
    }

    if (ev.triggeredBreak) {
      setStageShakeKey((k) => k + 1);
      sound.playBreak();
    } else if (ev.hitWeakness) {
      sound.playHit(true);
    } else if (ev.actorId === myCombatantId) {
      sound.playHit(false);
    }

    const timer = setTimeout(() => {
      setWordVfxList((prev) => prev.filter((item) => item.id !== orb.id));
    }, 820);

    return () => clearTimeout(timer);
  }, [battle.lastWordEvent, battle.combatants, myCombatantId]);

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
    const lungeTs = lungingIds[unit.id] ?? 0;
    const hitTs = hittingIds[unit.id] ?? 0;
    const isLunging = Date.now() - lungeTs < 520;
    const isHitting = Date.now() - hitTs < 460;

    // Slight classic JRPG diagonal formation offset ONLY for 2-member lines (avoid collisions in 3-4P 2x2 grid)
    const staggerPx = total === 2 ? (idx % 2 === 0 ? 0 : facing === 'right' ? 18 : -18) : 0;
    const spriteSize = total === 1 ? 112 : total === 2 ? 96 : 74;

    const jobAccent = job?.accentHex ?? '#e0b354';
    const pulseTs = heroClickPulses[unit.id] ?? 0;
    const isPulsing = pulseTs > 0;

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
        style={staggerPx !== 0 ? { transform: `translateX(${staggerPx}px)` } : undefined}
        className={`group relative flex flex-col items-center select-none transition-opacity ${
          unit.alive ? 'cursor-pointer' : ''
        } ${!unit.alive ? 'opacity-35 grayscale' : ''}`}
      >
        {/* Floating Events directly above sprite (compact anchor in 3-4P grid so row 2 never overlaps row 1 HUD) */}
        {floaters.length > 0 && (
          <div className={`absolute left-1/2 z-30 pointer-events-none ${total >= 3 ? '-top-1' : '-top-6'}`}>
            {floaters.slice(-2).map((ev, eIdx) => (
              <span
                key={ev.id}
                style={{ marginTop: `${eIdx * -18}px` }}
                className={`block animate-float-damage font-display font-black text-sm whitespace-nowrap drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] ${
                  ev.tone === 'break'
                    ? 'text-[#facc15]'
                    : ev.tone === 'damage'
                      ? 'text-[#fb7185]'
                      : ev.tone === 'heal'
                        ? 'text-[#34d399]'
                        : ev.tone === 'energy'
                          ? 'text-[#38bdf8]'
                          : 'text-[#fde68a]'
                }`}
              >
                {ev.value}
              </span>
            ))}
          </div>
        )}

        {/* Active Word Speech Chip */}
        {unit.lastCastWord && unit.alive && (
          <div className="mb-1 px-2 py-0.5 max-w-[132px] truncate rounded bg-[#0d1220]/85 border border-[#e0b354]/45 text-[10px] font-bold text-[#fef08a] whitespace-nowrap shadow-md">
            「{unit.lastCastWord}」
          </div>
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
          {/* Guard / Shield Aura */}
          {unit.buffs.invincibleMs <= 0 && (unit.buffs.shieldHp > 0 || unit.buffs.guardMs > 0) && unit.alive && (
            <div className="absolute -inset-2 rounded-full border-2 border-[#34d399]/60 bg-[#34d399]/10 pointer-events-none" />
          )}
          {/* PvP Target Reticle */}
          {isSelectedTarget && (
            <div className="absolute -inset-2 rounded-full border-2 border-dashed border-[#fb7185] pointer-events-none" />
          )}

          <div
            key={`${unit.id}_${lungeTs}_${hitTs}`}
            style={{
              filter: unit.alive
                ? isMe
                  ? `drop-shadow(0 0 10px ${jobAccent}cc)`
                  : `drop-shadow(0 0 6px ${jobAccent}77)`
                : undefined,
            }}
            className={`relative z-10 transition-transform duration-150 group-hover:scale-105 ${
              isHitting
                ? 'animate-hit'
                : isLunging
                  ? getHeroActionMotionClass(unit.jobId, facing)
                  : unit.alive && !battle.paused
                    ? 'animate-breathe'
                    : ''
            }`}
          >
            <HeroPixelSprite jobId={unit.jobId ?? 'warrior'} size={spriteSize} facing={facing} />
          </div>

          {/* Ground Contact Shadow */}
          <div
            className={`-mt-2 h-3 rounded-full blur-[2px] ${
              isMe ? 'w-16 bg-[#e0b354]/45' : 'w-14 bg-black/70'
            }`}
          />
        </div>

        {/* Sleek Floating JRPG Mini HUD under Hero's Feet */}
        <div
          className={`mt-1 rounded-md px-2.5 py-1.5 backdrop-blur-md border ${
            battle.mode === 'pvp'
              ? 'w-38 sm:w-44'
              : total >= 3
                ? 'w-32 sm:w-36'
                : 'w-36 sm:w-40'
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
                className="text-[9px] font-display font-bold truncate leading-tight mb-0.5"
                style={{
                  color: titleDef.colorHex,
                  textShadow: `0 0 8px ${titleDef.glowHex}`,
                }}
              >
                《{titleDef.name}》
              </div>
            );
          })()}
          <div className="flex items-center justify-between gap-1 text-[11px]">
            <span className="font-bold text-[#f3efe6] truncate">
              {unit.name}
              {isMe ? ' (你)' : ''}
            </span>
            <span className="text-[10px] text-[#e0b354] shrink-0">{job?.name}</span>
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

          <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono tabular-nums text-[#9ea8bf]">
            <span>
              {unit.hp}/{unit.maxHp}
              {unit.buffs.shieldHp > 0 ? `+${unit.buffs.shieldHp}` : ''}
            </span>
            <span className={unit.energy >= 8 ? 'text-[#fde047] font-bold' : 'text-[#38bdf8]'}>
              能量 {unit.energy}/{unit.maxEnergy}
            </span>
          </div>

          {(unit.buffs.invincibleMs > 0 ||
            unit.buffs.atkUpMs > 0 ||
            unit.buffs.hasteMs > 0 ||
            unit.buffs.guardMs > 0) && (
            <div className="mt-0.5 flex flex-wrap gap-1 text-[9px] font-semibold">
              {unit.buffs.invincibleMs > 0 && (
                <span className="text-[#fef08a] font-bold">
                  聖城無敵 {Math.ceil(unit.buffs.invincibleMs / 1000)}s
                </span>
              )}
              {unit.buffs.atkUpMs > 0 && <span className="text-[#fbbf24]">攻UP</span>}
              {unit.buffs.hasteMs > 0 && <span className="text-[#38bdf8]">弱點+1能</span>}
              {unit.buffs.guardMs > 0 && <span className="text-[#34d399]">減傷</span>}
            </div>
          )}

          {battle.mode === 'pvp' && (
            <div className="mt-1.5 pt-1 border-t border-[#263047] space-y-1">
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
              {renderWeaknesses(unit)}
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
      <div className="relative z-20 rounded-lg bg-[#0d111d]/84 backdrop-blur-md border border-[#3c4866]/80 px-4 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-display font-black text-sm text-[#fda4af]">紅隊</span>
            <span className="font-mono tabular-nums text-[#f3efe6] font-bold">{redPct}%</span>
            <span className="text-[11px] font-mono text-[#94a3b8]">
              ({redHp}/{redMax})
            </span>
          </div>

          <div className="text-[11px] text-[#cbd5e1] flex items-center gap-2">
            <span className="text-[#e0b354] font-semibold">
              {activeTarget ? `鎖定目標：${activeTarget.name}` : '對決中'}
            </span>
            {livingEnemies.length > 1 && (
              <span className="hidden sm:inline text-[#94a3b8]">· 點擊敵方角色切換目標</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-[#94a3b8]">
              ({blueHp}/{blueMax})
            </span>
            <span className="font-mono tabular-nums text-[#f3efe6] font-bold">{bluePct}%</span>
            <span className="font-display font-black text-sm text-[#7dd3fc]">藍隊</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 items-center">
          <div className="h-2.5 rounded-full bg-[#080b12] border border-[#4c1d2a] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#e11d48] to-[#fb7185] transition-all duration-200"
              style={{ width: `${redPct}%` }}
            />
          </div>
          <div className="h-2.5 rounded-full bg-[#080b12] border border-[#1d3a5c] overflow-hidden flex justify-end">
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
      <div className="relative z-20 rounded-lg bg-[#0d111d]/82 backdrop-blur-md border border-[#3c4866]/80 px-4 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-lg sm:text-xl font-black text-[#f3efe6]">
              {boss.name}
            </h2>
            <span
              className={`text-xs font-bold ${
                battle.bossPhase === 2 ? 'text-[#fb7185]' : 'text-[#e0b354]'
              }`}
            >
              {battle.bossPhase === 2 ? '狂暴二階段' : '第一階段'}
            </span>
            <span className="text-[11px] font-mono text-[#9ea8bf]">
              · {scaling.tierLabel}（{scaling.partySize}人 / HP ×{scaling.hpMultiplier.toFixed(2)}）
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono tabular-nums">
            <span className="text-xs text-[#e2e8f0]">
              HP {boss.hp.toLocaleString()} / {boss.maxHp.toLocaleString()} ({Math.ceil(hpPct)}%)
            </span>
            <div
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-bold ${
                boss.isBroken
                  ? 'bg-[#423210] border-[#facc15] text-[#fef08a]'
                  : 'bg-[#122436] border-[#38bdf8]/60 text-[#7dd3fc]'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>{boss.isBroken ? 'BREAK' : `${boss.shields}/${boss.maxShields}`}</span>
            </div>
          </div>
        </div>

        {/* HP Bar + ATB / BREAK Bar Side by Side */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-7">
            <div className="relative h-3 rounded-full bg-[#080b12] border border-[#323d56] overflow-hidden">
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

          <div className="md:col-span-5">
            {boss.isBroken ? (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-[#fef08a] whitespace-nowrap inline-flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-[#facc15]" />
                  BREAK 1.8× · {breakSec}s
                </span>
                <div className="flex-1 h-2 rounded-full bg-[#1a1407] border border-[#facc15]/50 overflow-hidden">
                  <div
                    className="h-full bg-[#facc15] transition-all duration-200"
                    style={{ width: `${Math.min(100, (boss.breakRemainingMs / breakMaxMs) * 100)}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-[#fca5a5] whitespace-nowrap inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-[#fb7185]" />
                  {boss.nextIntent?.name ?? '首領蓄力'}
                </span>
                <div className="flex-1 h-2 rounded-full bg-[#090c14] border border-[#3a2630] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      atbPct >= 80
                        ? 'bg-gradient-to-r from-[#f59e0b] to-[#ef4444]'
                        : 'bg-gradient-to-r from-[#b91c1c] to-[#f97316]'
                    }`}
                    style={{ width: `${atbPct}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#cbd5e1] w-8 text-right">
                  {Math.round(atbPct)}%
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderBossOnStage = (boss: Combatant) => {
    const floaters = floatersByTarget.get(boss.id) ?? [];
    const lungeTs = lungingIds[boss.id] ?? 0;
    const hitTs = hittingIds[boss.id] ?? 0;
    const isLunging = Date.now() - lungeTs < 520;
    const isHitting = Date.now() - hitTs < 460;

    return (
      <div className="relative flex flex-col items-center justify-end select-none max-w-full">
        {/* Prominent Overhead Boss Weaknesses & Shield Plaque directly above Boss head */}
        <div
          className={`relative z-20 mb-2 rounded-lg px-3 py-2 backdrop-blur-md border shadow-[0_6px_22px_rgba(0,0,0,0.8)] flex flex-col items-center gap-1.5 max-w-full ${
            boss.isBroken
              ? 'bg-[#2b200a]/92 border-[#facc15]'
              : battle.bossPhase === 2
                ? 'bg-[#1f0d16]/92 border-[#fb7185]/80'
                : 'bg-[#0b101c]/92 border-[#e0b354]/70'
          }`}
        >
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono tabular-nums ${
                boss.isBroken
                  ? 'bg-[#facc15] text-[#11131a]'
                  : 'bg-[#12273c] text-[#7dd3fc] border border-[#38bdf8]/50'
              }`}
            >
              <Shield className="w-3 h-3" />
              {boss.isBroken ? 'BREAK 破防中' : `護盾 ${boss.shields}/${boss.maxShields}`}
            </span>
            <span className="text-[#e0b354] tracking-wider">首領弱點</span>
            {boss.buffs.vulnMs > 0 && (
              <span className="text-[#fde047] font-mono">
                看破+20% {Math.ceil(boss.buffs.vulnMs / 1000)}s
              </span>
            )}
            {boss.buffs.atkDownMs > 0 && (
              <span className="text-[#c084fc] font-mono">
                降攻 {Math.ceil(boss.buffs.atkDownMs / 1000)}s
              </span>
            )}
          </div>
          {renderWeaknesses(boss, 'lg')}
        </div>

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
                      : ev.tone === 'weak'
                        ? 'text-[#38bdf8] text-lg'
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
          {boss.atb >= 82 && !boss.isBroken && (
            <div className="absolute -inset-3 rounded-full border-2 border-[#fb7185]/70 animate-ping pointer-events-none opacity-40" />
          )}

          <div
            key={`${boss.id}_${lungeTs}_${hitTs}`}
            className={`relative z-10 ${
              isHitting
                ? 'animate-hit'
                : isLunging
                  ? getBossActionMotionClass(boss.monsterKey)
                  : boss.isBroken
                    ? 'opacity-80 translate-y-2'
                    : !battle.paused
                      ? 'animate-boss-hover'
                      : ''
            }`}
          >
            <MonsterPixelSprite monsterKey={boss.monsterKey ?? 'forest_treant'} size={212} />
          </div>

          {/* Dramatic Diorama Magic Circle Shadow under Boss */}
          <div
            className={`-mt-4 w-52 h-7 rounded-full blur-[3px] border ${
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
    <div className="min-h-screen flex flex-col bg-[#0d1018] text-[#f3efe6]">
      {/* TOP BAR: Stage / 3:00 Countdown Timer / Pause + Compendium + Exit */}
      <header className="sticky top-0 z-30 border-b border-[#e0b354]/20 bg-[#0d1018]/95 backdrop-blur-md">
        <div className="max-w-[1380px] mx-auto px-4 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-sm sm:text-base font-bold text-[#e0b354] whitespace-nowrap">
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

          {/* Center: Prominent 3:00 Live Countdown */}
          <div className="flex items-center gap-4 shrink-0">
            <div
              className={`flex items-center gap-2 px-3.5 py-1 rounded-md border ${
                battle.paused
                  ? 'bg-[#2a2212] border-[#e0b354]'
                  : 'bg-[#141927] border-[#3a4562]'
              }`}
            >
              <Clock className={`w-4 h-4 ${battle.paused ? 'text-[#facc15]' : timerColor}`} />
              <span
                className={`font-mono tabular-nums text-lg font-black tracking-wider ${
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

          <div className="flex items-center gap-2 shrink-0">
            {/* Pause / Resume Button (hidden in PvP to prevent match grief-pausing) */}
            {battle.status === 'ongoing' && battle.mode !== 'pvp' && (
              <button
                type="button"
                onClick={() => {
                  sound.playCursor();
                  onTogglePause();
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  battle.paused
                    ? 'bg-[#e0b354] border-[#fef08a] text-[#11131a] hover:bg-[#f2ca70]'
                    : 'border-[#e0b354]/60 bg-[#1a2030] text-[#fef08a] hover:border-[#e0b354] hover:bg-[#232b40]'
                }`}
                title="暫停／繼續遊戲（快速鍵 Esc）"
              >
                {battle.paused ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    繼續
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    暫停
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCompendium}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#38435b] text-xs font-medium text-[#dbeafe] hover:border-[#e0b354] hover:text-white cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">辭典查詢</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#38435b] text-xs font-medium text-[#cbd5e1] hover:border-[#fb7185] hover:text-[#fecdd3] cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              離開
            </button>
          </div>
        </div>
      </header>

      {/* Server Error Strip */}
      {serverError && (
        <div className="bg-[#31161d] border-b border-[#fb7185]/40 px-4 py-2 text-xs text-[#fecdd3] flex items-center justify-between max-w-[1380px] mx-auto w-full">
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

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 py-3 flex flex-col gap-3">
        {/* DYNAMIC HD-2D DIORAMA BATTLE STAGE (Target Element: section:nth-of-type(1)) */}
        <section
          key={stageShakeKey > 0 ? `stage_shake_${stageShakeKey}` : 'stage_idle'}
          className={`relative rounded-xl overflow-hidden border border-[#e0b354]/45 shadow-[0_18px_48px_rgba(0,0,0,0.65)] min-h-[370px] lg:min-h-[420px] flex flex-col justify-between p-4 sm:p-5 ${
            stageShakeKey > 0 ? 'animate-break-shake' : ''
          }`}
          style={{ background: STAGE_FALLBACK_GRADIENTS[battle.stageId] }}
        >
          {/* Painted HD-2D Backdrop + Subtle Octopath Tilt-Shift Upper Atmospheric Depth */}
          {!backdropError && (
            <img
              src={STAGE_BACKDROPS[battle.stageId]}
              alt={stage.name}
              referrerPolicy="no-referrer"
              onError={() => setBackdropError(true)}
              className="absolute inset-0 w-full h-full object-cover object-center opacity-80 pointer-events-none scale-[1.02]"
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
          />

          {/* Top Boss Raid HUD Bar (Solo & Co-op) OR PvP Versus Scoreboard */}
          {singleBoss ? (
            <div className="space-y-1.5">
              {renderBossTopHud(singleBoss)}
              <StageAtmosphereHud atmosphere={battle.atmosphere} />
            </div>
          ) : battle.mode === 'pvp' ? (
            renderPvpTopHud()
          ) : null}

          {/* Dramatic Phase 2 Banner */}
          {battle.phaseBanner && (
            <div className="relative z-30 mt-2 px-4 py-2 rounded-md bg-[#3c121d]/95 border border-[#fb7185] text-center font-display text-sm sm:text-base font-bold text-[#fecdd3] shadow-[0_0_24px_rgba(251,113,133,0.45)] flex items-center justify-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#facc15] shrink-0" />
              <span>{battle.phaseBanner.text}</span>
            </div>
          )}

          {/* Open Diorama Clash Battlefield: Standing Pixel Heroes (Left) vs Giant Boss / Blue Team (Right) */}
          <div className="relative z-10 flex-1 flex flex-col sm:flex-row items-center sm:items-end justify-between gap-6 sm:gap-3 pt-7 pb-2 px-1 sm:px-5">
            {/* Left Formation: Party / Red Team */}
            <div
              className={`items-end justify-center ${
                leftSide.length >= 3
                  ? 'grid grid-cols-2 gap-x-2.5 sm:gap-x-4 gap-y-5'
                  : 'flex flex-row gap-3 sm:gap-5'
              }`}
            >
              {leftSide.map((unit, idx) => renderHeroOnStage(unit, idx, leftSide.length, 'right'))}
            </div>

            {/* Center Open Clash Airspace (where projectiles & beams fly across!) */}
            <div className="hidden lg:flex flex-col items-center justify-center self-center opacity-50 pointer-events-none">
              <div className="w-20 h-px bg-gradient-to-r from-transparent via-[#e0b354]/45 to-transparent" />
            </div>

            {/* Right Formation: Giant Single Boss OR PvP Blue Team */}
            <div className="flex items-end justify-center pr-0 sm:pr-2 max-w-full">
              {battle.mode === 'pvp' ? (
                <div
                  className={`items-end justify-center ${
                    rightSide.length >= 3
                      ? 'grid grid-cols-2 gap-x-2.5 sm:gap-x-4 gap-y-5'
                      : 'flex flex-row gap-3 sm:gap-5'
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

          {/* PAUSE OVERLAY INSIDE STAGE */}
          {battle.paused && battle.status === 'ongoing' && (
            <div className="absolute inset-0 z-40 bg-[#090c14]/78 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="hd2d-panel hd2d-frame-gold rounded-xl px-7 py-6 text-center space-y-4 max-w-sm w-full">
                <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#241d11] border border-[#e0b354] text-[#facc15]">
                  <Pause className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-2xl font-black text-[#f3efe6]">遊戲暫停中</h3>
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
                  <button
                    type="button"
                    onClick={onExit}
                    className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-md border border-[#3a2830] text-[#fda4af] text-xs font-semibold hover:border-[#fb7185] hover:bg-[#2a151b] cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    離開戰場
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* BOTTOM COMMAND DECK: Left = Continuous Typing Pool, Right = Clickable Job Skills + BP */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* Left 7 cols: Private Expanding Zhuyin Pool & Continuous Input */}
          <div className="lg:col-span-7">
            <ZhuyinPoolPanel
              pool={myPool}
              dictSettings={battle.dictSettings}
              usedWords={battle.usedWords}
              targetWeaknesses={activeTarget?.weaknesses ?? []}
              disabled={battle.status !== 'ongoing' || battle.paused || !me || !me.alive}
              redrawCooldownMs={me?.redrawCooldownMs ?? 0}
              lastUnlocked={myLastUnlocked}
              wordFeedback={wordFeedback}
              submittingWord={submittingWord}
              onSubmitWord={(word) => onSubmitWord(word, activeTarget?.id)}
              onRedrawPool={onRedrawPool}
              poolSkinId={poolSkinId}
            />
          </div>

          {/* Right 5 cols: 0-10 Integer Energy Crystal Meter, Clickable Job Skills & Compact Log */}
          <div className="lg:col-span-5 hd2d-panel rounded-lg p-3.5 sm:p-4 flex flex-col justify-between gap-3">
            {/* My 0-10 Energy Meter & Skills */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#e0b354]/20">
                <div>
                  <div className="font-display text-sm font-bold text-[#e0b354] flex items-center gap-1.5">
                    <Swords className="w-4 h-4" />
                    <span>{myJob ? `${myJob.name}技能施放` : '職業技能'}</span>
                  </div>
                  {myJob && (
                    <div className="text-[11px] text-[#34d399] mt-0.5">
                      被動：{myJob.wordBonusSummary}
                    </div>
                  )}
                </div>

                {/* Integer Energy Readout */}
                <div className="text-right font-mono tabular-nums">
                  <div
                    className={`text-sm font-black ${
                      (me?.energy ?? 0) >= 8 ? 'text-[#facc15]' : 'text-[#38bdf8]'
                    }`}
                  >
                    能量 {me?.energy ?? 0} / {me?.maxEnergy ?? 10}
                  </div>
                  <div className="text-[10px] text-[#94a3b8]">
                    2字+1 · 3字+2 · 成語/聖經+3 · 弱點+1
                  </div>
                </div>
              </div>

              {/* 10-Crystal Integer Energy Bar */}
              <div className="grid grid-cols-10 gap-1.5 py-0.5">
                {Array.from({ length: me?.maxEnergy ?? 10 }).map((_, idx) => {
                  const filled = idx < (me?.energy ?? 0);
                  const isHigh = (me?.energy ?? 0) >= 8;
                  return (
                    <div
                      key={idx}
                      className={`h-3.5 rounded-sm border transition-all duration-150 ${
                        filled
                          ? isHigh
                            ? 'bg-gradient-to-t from-[#d97706] to-[#fef08a] border-[#fef08a] shadow-[0_0_8px_rgba(250,204,21,0.55)]'
                            : 'bg-gradient-to-t from-[#0284c7] to-[#7dd3fc] border-[#bae6fd] shadow-[0_0_6px_rgba(56,189,248,0.45)]'
                          : 'bg-[#0c101a] border-[#28334b]'
                      }`}
                    />
                  );
                })}
              </div>

              {/* 3 Clickable Job Skill Buttons */}
              <div className="space-y-2">
                {(myJob?.skills ?? []).map((skill) => {
                  const canCast =
                    battle.status === 'ongoing' &&
                    !battle.paused &&
                    Boolean(me?.alive) &&
                    (me?.energy ?? 0) >= skill.energyCost;
                  const pct = Math.min(100, ((me?.energy ?? 0) / skill.energyCost) * 100);
                  const isUlt = skill.energyCost >= 8;
                  return (
                    <button
                      key={skill.id}
                      type="button"
                      disabled={!canCast}
                      onClick={() => {
                        if (!canCast) return;
                        onCastSkill({
                          skillId: skill.id,
                          targetId: activeTarget?.id,
                        });
                      }}
                      className={`relative w-full text-left rounded-md px-3.5 py-2.5 border overflow-hidden transition-all ${
                        canCast
                          ? isUlt
                            ? 'bg-[#2a2112] border-[#facc15] hover:bg-[#382c16] shadow-[0_0_18px_rgba(250,204,21,0.28)] cursor-pointer'
                            : 'bg-[#1e2639] border-[#e0b354] hover:bg-[#27314a] shadow-[0_0_14px_rgba(224,179,84,0.16)] cursor-pointer'
                          : 'bg-[#121622] border-[#262f43] opacity-70 cursor-not-allowed'
                      }`}
                    >
                      {!canCast && (
                        <div
                          className="absolute bottom-0 left-0 h-0.5 bg-[#38bdf8]/55 transition-all duration-200"
                          style={{ width: `${pct}%` }}
                        />
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-display text-sm font-bold ${
                            canCast ? 'text-[#fef08a]' : 'text-[#94a3b8]'
                          }`}
                        >
                          {skill.name}
                        </span>
                        <span
                          className={`text-xs font-mono tabular-nums font-bold ${
                            canCast
                              ? isUlt
                                ? 'text-[#facc15]'
                                : 'text-[#38bdf8]'
                              : 'text-[#64748b]'
                          }`}
                        >
                          {skill.energyCost} 能量
                        </span>
                      </div>
                      <p className="text-[11px] text-[#aeb8cc] mt-0.5 leading-snug">
                        {battle.mode === 'pvp' && skill.id === 'cleric_aegis'
                          ? '為全隊回復 HP，並展開 5 秒無敵聖光護盾（競技平衡）。'
                          : skill.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Compact Live Combat Log */}
            <div className="pt-2 border-t border-[#283146] max-h-24 overflow-y-auto space-y-1 text-[11px]">
              {battle.logs
                .slice(-4)
                .reverse()
                .map((log) => (
                  <div
                    key={log.id}
                    className={`truncate ${
                      log.accent === 'crimson'
                        ? 'text-[#fda4af]'
                        : log.accent === 'gold'
                          ? 'text-[#fde68a]'
                          : log.accent === 'emerald'
                            ? 'text-[#6ee7b7]'
                            : log.accent === 'sky'
                              ? 'text-[#7dd3fc]'
                              : 'text-[#94a3b8]'
                    }`}
                  >
                    <span className="font-mono opacity-65 mr-1.5">
                      {formatTimer(battle.durationMs - log.elapsedSec * 1000)}
                    </span>
                    {log.text}
                  </div>
                ))}
            </div>
          </div>
        </section>
      </main>

      {/* VICTORY / DEFEAT SUMMARY MODAL */}
      {battle.status !== 'ongoing' && (
        <div className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div
            className={`hd2d-panel hd2d-frame-gold rounded-xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4 ${
              mvpSummary ? 'max-w-3xl' : 'max-w-xl'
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
                      ? '3 分鐘限時已到'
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
                      ? `未能在 3 分鐘內擊倒「${stage.boss.name}」，調整策略再戰一次！`
                      : '隊伍全體倒下，記得適時使用補血、護盾或破防打斷首領大招！'}
              </p>
            </div>

            {/* VICTORY MVP PIXEL BADGE & HERO CLOSE-UP SPOTLIGHT */}
            {mvpSummary && (
              <MvpVictorySpotlight
                mvpSummary={mvpSummary}
                battle={battle}
                myCombatantId={myCombatantId}
              />
            )}

            <div className="grid grid-cols-4 gap-2 text-center bg-[#121622] border border-[#2b344b] rounded-lg p-3 font-mono tabular-nums">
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

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {isHost && (
                <button
                  type="button"
                  onClick={onRestartOrLobby}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#e0b354] text-[#11131a] font-bold text-sm hover:bg-[#f2ca70] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  {battle.mode === 'solo' ? '再戰一場' : '返回房間大廳'}
                </button>
              )}
              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-[#3e4862] text-[#e2e8f0] font-semibold text-sm hover:border-[#e0b354] hover:text-white cursor-pointer"
              >
                返回整備選單
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
