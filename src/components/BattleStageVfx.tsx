import { useEffect, useState, type CSSProperties } from 'react';
import { JOBS } from '../shared/jobs.ts';
import type { ActionAnimation, Combatant, JobId, StageId, WordSubmitFeedback } from '../shared/types.ts';
import {
  preloadChromaKeyedCombatVfx,
  useChromaKeyedCombatVfx,
} from '../utils/chromaKeyVfx.ts';
import { ChromaCombatVfxImg } from './HitReactionEffects.tsx';

/**
 * Automatically discover any uploaded PNG / WebP / JPG VFX assets in /src/assets/vfx/.
 * Supports:
 * - Basic attacks (6): basic_warrior, basic_scholar, basic_cleric, basic_hunter, basic_thief, basic_bard
 * - Hero ultimates (6): ult_warrior, ult_scholar, ult_cleric, ult_hunter, ult_thief, ult_bard
 * - Boss skills (6): boss_treant_single, boss_treant_aoe, boss_drake_single, boss_drake_aoe, boss_archon_single, boss_archon_aoe
 */
const VFX_MODULES = import.meta.glob('../assets/vfx/*.{png,webp,jpg,jpeg}', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const VFX_ASSET_MAP: Record<string, string> = {};
for (const [path, url] of Object.entries(VFX_MODULES)) {
  const filename = path.split('/').pop() ?? '';
  const stem = filename.replace(/\.[^.]+$/, '');
  if (stem && url) {
    VFX_ASSET_MAP[stem] = url;
  }
}

function resolveVfxAsset(stem: string): string | undefined {
  return VFX_ASSET_MAP[stem];
}

let vfxPreloaded = false;
function preloadVfxAssets(): void {
  if (vfxPreloaded || typeof window === 'undefined') return;
  vfxPreloaded = true;
  for (const url of Object.values(VFX_ASSET_MAP)) {
    const img = new Image();
    img.src = url;
  }
}

function VfxSpriteImg({
  src,
  alt = '',
  className = '',
  style,
  onError,
}: {
  src: string;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  onError?: () => void;
}) {
  return (
    <img
      src={src}
      alt={alt}
      draggable={false}
      referrerPolicy="no-referrer"
      onError={onError}
      className={`pixel-art object-contain select-none pointer-events-none ${className}`}
      style={style}
    />
  );
}

export interface ActiveWordVfx {
  id: string;
  word: string;
  wordLength: number;
  actorJobId?: JobId;
  direction: 'right' | 'left';
  isCrit: boolean;
  hitWeakness: boolean;
  triggeredBreak: boolean;
  isBible: boolean;
  isIdiom: boolean;
  bibleRef?: string;
}

export interface ActiveSkillVfx {
  id: string;
  actorId: string;
  actorName: string;
  actorIsMonster: boolean;
  actorJobId?: JobId;
  actorMonsterKey?: string;
  bossPhase?: 1 | 2 | 3;
  direction: 'right' | 'left';
  skillId?: string;
  skillName: string;
  isAoe: boolean;
  isUltimate: boolean;
  isHeavy: boolean;
  isCrit: boolean;
  triggeredBreak: boolean;
  isSupport: boolean;
  hitCount: number;
  impactDelayMs: number;
  totalDurationMs: number;
}

interface BattleStageVfxProps {
  stageId: StageId;
  paused: boolean;
  hasTopHud?: boolean;
  wordVfxList: ActiveWordVfx[];
  skillVfx: ActiveSkillVfx | null;
  skillImpactReady?: boolean;
}

const AMBIENT_PARTICLES = [
  { left: '12%', bottom: '18%', delay: '0s', size: 4 },
  { left: '26%', bottom: '28%', delay: '1.1s', size: 3 },
  { left: '41%', bottom: '15%', delay: '2.3s', size: 5 },
  { left: '53%', bottom: '32%', delay: '0.7s', size: 3 },
  { left: '66%', bottom: '20%', delay: '1.8s', size: 4 },
  { left: '78%', bottom: '26%', delay: '3.1s', size: 5 },
  { left: '88%', bottom: '16%', delay: '0.4s', size: 3 },
  { left: '34%', bottom: '42%', delay: '2.9s', size: 4 },
];

const JET_OFFSETS = [
  { x: '-72px', y: '-58px', rot: '-40deg' },
  { x: '76px', y: '-54px', rot: '42deg' },
  { x: '-96px', y: '-8px', rot: '-85deg' },
  { x: '96px', y: '-12px', rot: '85deg' },
  { x: '-64px', y: '56px', rot: '-132deg' },
  { x: '68px', y: '58px', rot: '132deg' },
  { x: '0px', y: '-94px', rot: '0deg' },
  { x: '0px', y: '82px', rot: '180deg' },
  { x: '-42px', y: '-82px', rot: '-22deg' },
  { x: '44px', y: '-80px', rot: '24deg' },
  { x: '-84px', y: '28px', rot: '-112deg' },
  { x: '84px', y: '28px', rot: '112deg' },
] as const;

export function deriveSkillVfx(
  anim: ActionAnimation,
  combatants: Combatant[],
  bossPhase: 1 | 2 | 3 = 1,
): ActiveSkillVfx {
  const actor = combatants.find((c) => c.id === anim.actorId);
  const actorIsMonster = Boolean(actor?.isMonster);
  const actorTeam = actor?.team ?? 'party';
  const direction: 'right' | 'left' =
    actorIsMonster || actorTeam === 'blue' ? 'left' : 'right';

  const isSupport =
    !actorIsMonster &&
    anim.targetIds.length > 0 &&
    anim.targetIds.every((tid) => {
      const target = combatants.find((c) => c.id === tid);
      return target && target.team === actorTeam;
    });

  const jobSkill =
    !actorIsMonster && actor?.jobId && anim.skillId
      ? JOBS[actor.jobId].skills.find((s) => s.id === anim.skillId)
      : undefined;

  const isUltimate = Boolean(anim.isUltimate);
  const isAoe = Boolean(anim.isAoe);
  const isHeroUltimate = !actorIsMonster && isUltimate;
  const isBabelBoss = actorIsMonster && actor?.monsterKey === 'babel_leviathan';
  const isHeavy = isUltimate || (actorIsMonster && (isAoe || bossPhase >= 2));
  const hitCount =
    jobSkill?.hitCount ??
    (isBabelBoss &&
    (anim.skillId === 'boss_babel_cataclysm' ||
      anim.skillId === 'boss_babel_torrent' ||
      anim.skillId === 'boss_babel_breath')
      ? 3
      : isBabelBoss &&
          (anim.skillId === 'boss_babel_vortex' || anim.skillId === 'boss_babel_chains')
        ? 2
        : actorIsMonster && isAoe
          ? 2
          : 1);
  const impactDelayMs = isHeroUltimate ? 340 : isHeavy ? 230 : 145;
  const totalDurationMs = isHeroUltimate
    ? 2050
    : isBabelBoss && bossPhase === 3
      ? 1980
      : isHeavy
        ? 1860
        : 1460;

  return {
    id: anim.id,
    actorId: anim.actorId,
    actorName: anim.actorName,
    actorIsMonster,
    actorJobId: actor?.jobId,
    actorMonsterKey: actor?.monsterKey,
    bossPhase,
    direction,
    skillId: anim.skillId,
    skillName: anim.skillName,
    isAoe,
    isUltimate,
    isHeavy,
    isCrit: Boolean(anim.isCrit),
    triggeredBreak: anim.triggeredBreak,
    isSupport,
    hitCount,
    impactDelayMs,
    totalDurationMs,
  };
}

export function deriveWordVfx(
  ev: WordSubmitFeedback,
  combatants: Combatant[],
): ActiveWordVfx {
  const actor = combatants.find((c) => c.id === ev.actorId);
  const direction: 'right' | 'left' = actor?.team === 'blue' ? 'left' : 'right';
  return {
    id: ev.id,
    word: ev.word,
    wordLength: Array.from(ev.word ?? '').length || 2,
    actorJobId: actor?.jobId,
    direction,
    isCrit: Boolean(ev.isCrit),
    hitWeakness: ev.hitWeakness,
    triggeredBreak: ev.triggeredBreak,
    isBible: ev.category === 'bible' || Boolean(ev.isBibleAndIdiom) || Boolean(ev.bibleRef),
    isIdiom: ev.category === 'idiom' || Boolean(ev.isBibleAndIdiom),
    bibleRef: ev.bibleRef,
  };
}

const WORD_BEAM_SPARKS = [
  { y: '-26px', w: 26, h: 3, delay: '0ms' },
  { y: '24px', w: 22, h: 3, delay: '28ms' },
  { y: '-12px', w: 32, h: 4, delay: '50ms' },
  { y: '14px', w: 28, h: 3, delay: '74ms' },
  { y: '-34px', w: 18, h: 2, delay: '92ms' },
  { y: '32px', w: 20, h: 2, delay: '112ms' },
  { y: '-6px', w: 36, h: 4, delay: '130ms' },
  { y: '8px', w: 30, h: 3, delay: '150ms' },
  { y: '-20px', w: 24, h: 3, delay: '170ms' },
  { y: '22px', w: 26, h: 3, delay: '190ms' },
  { y: '-42px', w: 16, h: 2, delay: '60ms' },
  { y: '40px', w: 16, h: 2, delay: '100ms' },
  { y: '-2px', w: 40, h: 4, delay: '15ms' },
  { y: '4px', w: 34, h: 3, delay: '85ms' },
] as const;

const BIBLE_HOLY_MOTES = [
  { left: '16%', bottom: '18%', size: 6, delay: '40ms', drift: '-10px' },
  { left: '24%', bottom: '28%', size: 5, delay: '160ms', drift: '12px' },
  { left: '35%', bottom: '22%', size: 4, delay: '90ms', drift: '-8px' },
  { left: '48%', bottom: '16%', size: 7, delay: '220ms', drift: '10px' },
  { left: '58%', bottom: '30%', size: 5, delay: '110ms', drift: '-12px' },
  { left: '66%', bottom: '20%', size: 8, delay: '30ms', drift: '14px' },
  { left: '72%', bottom: '34%', size: 6, delay: '180ms', drift: '-14px' },
  { left: '78%', bottom: '18%', size: 9, delay: '60ms', drift: '10px' },
  { left: '82%', bottom: '28%', size: 6, delay: '240ms', drift: '-8px' },
  { left: '86%', bottom: '22%', size: 7, delay: '130ms', drift: '12px' },
  { left: '74%', bottom: '12%', size: 5, delay: '290ms', drift: '-6px' },
  { left: '80%', bottom: '40%', size: 6, delay: '200ms', drift: '8px' },
] as const;

const BIBLE_RIBBON_TRAILS = [
  { left: '19%', bottom: '16%', height: 42, delay: '60ms', drift: '-12px' },
  { left: '25%', bottom: '24%', height: 34, delay: '170ms', drift: '14px' },
  { left: '68%', bottom: '14%', height: 54, delay: '50ms', drift: '-14px' },
  { left: '73%', bottom: '26%', height: 48, delay: '130ms', drift: '16px' },
  { left: '77%', bottom: '18%', height: 64, delay: '20ms', drift: '-10px' },
  { left: '81%', bottom: '12%', height: 70, delay: '95ms', drift: '12px' },
  { left: '85%', bottom: '22%', height: 52, delay: '160ms', drift: '-16px' },
  { left: '89%', bottom: '18%', height: 40, delay: '220ms', drift: '10px' },
  { left: '75%', bottom: '34%', height: 38, delay: '260ms', drift: '18px' },
  { left: '83%', bottom: '32%', height: 44, delay: '190ms', drift: '-12px' },
] as const;

/**
 * Unique Golden Holy Light Spectacle (金色聖光特效) triggered on every verified Bible word.
 * Enhanced with layered god-ray echoes, counter-rotating halo afterimages, and ascending golden ribbon particle trails.
 */
function BibleHolyLightVfx({
  orb,
  hasTopHud,
  showBanner,
}: {
  orb: ActiveWordVfx;
  hasTopHud: boolean;
  showBanner: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const bibleCrossUrl = useChromaKeyedCombatVfx('bible_holy_cross');
  const arcaneSigilUrl = useChromaKeyedCombatVfx('hero_arcane_sigil');
  const targetAnchor = orb.direction === 'right' ? 'right-[19%]' : 'left-[19%]';
  const targetLeftPct = orb.direction === 'right' ? '81%' : '19%';
  const flankA = orb.direction === 'right' ? '73%' : '27%';
  const flankB = orb.direction === 'right' ? '88%' : '12%';
  const casterBlessPct = orb.direction === 'right' ? '22%' : '78%';

  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
      {/* 1. Warm Cathedral Golden Sanctuary Wash + Stage Rim Resonance */}
      <div
        className="absolute inset-0 animate-bible-wash"
        style={{
          background:
            orb.direction === 'right'
              ? 'radial-gradient(ellipse 68% 72% at 78% 32%, rgba(254, 249, 195, 0.44) 0%, rgba(250, 204, 21, 0.2) 42%, rgba(217, 119, 6, 0.06) 72%, transparent 100%)'
              : 'radial-gradient(ellipse 68% 72% at 22% 32%, rgba(254, 249, 195, 0.44) 0%, rgba(250, 204, 21, 0.2) 42%, rgba(217, 119, 6, 0.06) 72%, transparent 100%)',
        }}
      />
      <div
        className="absolute inset-0 rounded-xl animate-bible-rim-glow"
        style={{
          boxShadow: 'inset 0 0 42px rgba(250, 204, 21, 0.42), inset 0 0 14px rgba(254, 249, 195, 0.52)',
        }}
      />

      {/* 2. Descending Golden Cathedral God-Ray Pillars */}
      <div
        className="absolute inset-y-0 w-36 sm:w-44 origin-top animate-bible-godray"
        style={{
          left: targetLeftPct,
          background:
            'linear-gradient(90deg, transparent 0%, rgba(245,158,11,0.38) 18%, rgba(253,224,71,0.82) 38%, rgba(255,255,255,0.98) 50%, rgba(253,224,71,0.82) 62%, rgba(245,158,11,0.38) 82%, transparent 100%)',
          filter: 'drop-shadow(0 0 28px rgba(250,204,21,0.92))',
        }}
      />
      <div
        className="absolute inset-y-0 w-14 sm:w-20 origin-top animate-bible-godray"
        style={{
          left: flankA,
          animationDelay: '75ms',
          background:
            'linear-gradient(90deg, transparent 0%, rgba(250,204,21,0.45) 35%, rgba(254,249,195,0.86) 50%, rgba(250,204,21,0.45) 65%, transparent 100%)',
        }}
      />
      <div
        className="absolute inset-y-0 w-12 sm:w-16 origin-top animate-bible-godray"
        style={{
          left: flankB,
          animationDelay: '130ms',
          background:
            'linear-gradient(90deg, transparent 0%, rgba(250,204,21,0.4) 35%, rgba(254,249,195,0.8) 50%, rgba(250,204,21,0.4) 65%, transparent 100%)',
        }}
      />
      {/* Lingering Golden God-Ray Afterimage Echo */}
      <div
        className="absolute inset-y-0 w-44 sm:w-56 origin-top animate-bible-godray-echo"
        style={{
          left: targetLeftPct,
          animationDelay: '105ms',
          background:
            'linear-gradient(90deg, transparent 0%, rgba(250,204,21,0.22) 25%, rgba(254,249,195,0.48) 50%, rgba(250,204,21,0.22) 75%, transparent 100%)',
          filter: 'blur(3px)',
        }}
      />
      {/* Gentle blessing shaft illuminating the chanting hero */}
      <div
        className="absolute inset-y-0 w-20 sm:w-24 origin-top animate-bible-godray"
        style={{
          left: casterBlessPct,
          animationDelay: '40ms',
          background:
            'linear-gradient(90deg, transparent 0%, rgba(253,224,71,0.22) 35%, rgba(254,249,195,0.46) 50%, rgba(253,224,71,0.22) 65%, transparent 100%)',
        }}
      />

      {/* 3. HD-2D Spinning Sacred Halo Sigil & Majestic Golden Cathedral Holy Cross at Target Zone */}
      <div className={`absolute top-1/2 -translate-y-1/2 ${targetAnchor}`}>
        {bibleCrossUrl && !imgFailed ? (
          <>
            {arcaneSigilUrl && (
              <div className="absolute left-1/2 top-1/2 animate-bible-halo-afterimage opacity-70">
                <VfxSpriteImg
                  src={arcaneSigilUrl}
                  alt="聖光詠唱法陣殘影"
                  className="w-60 h-60 sm:w-72 sm:h-72"
                  style={{
                    filter:
                      'hue-rotate(16deg) saturate(1.25) brightness(1.18) drop-shadow(0 0 22px rgba(250,204,21,0.85))',
                  }}
                />
              </div>
            )}
            <div className="absolute left-1/2 top-1/2 animate-bible-cross">
              <VfxSpriteImg
                src={bibleCrossUrl}
                alt="金色聖光十字詠唱特效"
                onError={() => setImgFailed(true)}
                className="w-64 h-64 sm:w-80 sm:h-80"
                style={{
                  filter:
                    'brightness(1.08) drop-shadow(0 0 28px rgba(250,204,21,0.96)) drop-shadow(0 0 14px rgba(255,255,255,0.85))',
                }}
              />
            </div>
          </>
        ) : (
          <>
            {/* Counter-rotating golden halo afterimage fallback */}
            <svg
              width="248"
              height="248"
              viewBox="0 0 248 248"
              fill="none"
              className="absolute left-1/2 top-1/2 animate-bible-halo-afterimage"
              style={{ filter: 'blur(1px) drop-shadow(0 0 16px rgba(250,204,21,0.68))' }}
            >
              <circle cx="124" cy="124" r="106" stroke="#fef08a" strokeWidth="2" strokeDasharray="16 10" opacity="0.72" />
              <polygon
                points="124,20 144,104 228,124 144,144 124,228 104,144 20,124 104,104"
                fill="rgba(254, 240, 138, 0.08)"
                stroke="#fde047"
                strokeWidth="1.6"
                opacity="0.75"
              />
            </svg>

            <svg
              width="230"
              height="230"
              viewBox="0 0 230 230"
              fill="none"
              className="absolute left-1/2 top-1/2 animate-bible-halo"
              style={{ filter: 'drop-shadow(0 0 18px rgba(250,204,21,0.92))' }}
            >
              <circle cx="115" cy="115" r="96" stroke="#fde047" strokeWidth="2.5" strokeDasharray="10 6" opacity="0.92" />
              <circle cx="115" cy="115" r="76" stroke="#fef9c3" strokeWidth="2" opacity="0.88" />
              <polygon
                points="115,24 134,96 206,115 134,134 115,206 96,134 24,115 96,96"
                fill="rgba(254, 240, 138, 0.2)"
                stroke="#facc15"
                strokeWidth="2.2"
              />
              <polygon
                points="115,44 128,102 186,115 128,128 115,186 102,128 44,115 102,102"
                fill="rgba(255, 255, 255, 0.24)"
                stroke="#fef9c3"
                strokeWidth="1.5"
              />
            </svg>

            {/* Radiant Holy Cross Flare fallback */}
            <svg
              width="170"
              height="170"
              viewBox="0 0 170 170"
              fill="none"
              className="absolute left-1/2 top-1/2 animate-bible-cross"
              style={{ filter: 'drop-shadow(0 0 24px #fde047)' }}
            >
              <rect x="79" y="10" width="12" height="150" rx="6" fill={`url(#bibleCrossVert_${orb.id})`} />
              <rect x="24" y="58" width="122" height="12" rx="6" fill={`url(#bibleCrossHoriz_${orb.id})`} />
              <circle cx="85" cy="64" r="16" fill="#ffffff" opacity="0.92" />
              <defs>
                <linearGradient id={`bibleCrossVert_${orb.id}`} x1="85" y1="10" x2="85" y2="160" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.15" />
                  <stop offset="38%" stopColor="#ffffff" />
                  <stop offset="65%" stopColor="#fde047" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.1" />
                </linearGradient>
                <linearGradient id={`bibleCrossHoriz_${orb.id}`} x1="24" y1="64" x2="146" y2="64" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fde047" stopOpacity="0.15" />
                  <stop offset="50%" stopColor="#ffffff" />
                  <stop offset="100%" stopColor="#fde047" stopOpacity="0.15" />
                </linearGradient>
              </defs>
            </svg>
          </>
        )}

        {/* Dual Expanding Golden Shockwaves */}
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-40 h-40 rounded-full border-4 border-[#fde047] animate-heavy-shockwave"
          style={{ boxShadow: '0 0 36px rgba(250,204,21,0.9)' }}
        />
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-32 h-32 rounded-full border-2 border-[#fef9c3] animate-heavy-shockwave"
          style={{ animationDelay: '130ms' }}
        />
      </div>

      {/* 4. Ascending Golden Holy Light Motes & Luminous Afterimage Ribbon Trails */}
      {BIBLE_HOLY_MOTES.map((m, idx) => (
        <span
          key={idx}
          className="absolute animate-bible-mote"
          style={
            {
              left: orb.direction === 'right' ? m.left : `${100 - parseFloat(m.left)}%`,
              bottom: m.bottom,
              width: `${m.size}px`,
              height: `${m.size}px`,
              animationDelay: m.delay,
              background: idx % 3 === 0 ? '#ffffff' : '#fef08a',
              boxShadow: '0 0 12px #facc15, 0 0 22px rgba(254, 240, 138, 0.85)',
              '--bible-drift': m.drift,
            } as CSSProperties
          }
        />
      ))}
      {BIBLE_RIBBON_TRAILS.map((t, idx) => (
        <span
          key={`trail_${idx}`}
          className="absolute rounded-full animate-bible-ribbon-trail"
          style={
            {
              left: orb.direction === 'right' ? t.left : `${100 - parseFloat(t.left)}%`,
              bottom: t.bottom,
              width: idx % 2 === 0 ? '3px' : '2px',
              height: `${t.height}px`,
              animationDelay: t.delay,
              background:
                idx % 3 === 0
                  ? 'linear-gradient(180deg, #ffffff 0%, #fef08a 42%, rgba(245,158,11,0) 100%)'
                  : 'linear-gradient(180deg, #fef9c3 0%, #facc15 48%, rgba(217,119,6,0) 100%)',
              boxShadow: '0 0 10px rgba(250, 204, 21, 0.85)',
              '--trail-drift': t.drift,
            } as CSSProperties
          }
        />
      ))}

      {/* 5. Sacred Proclamation Banner */}
      {showBanner && (
        <div
          className={`absolute left-1/2 z-30 animate-bible-banner ${
            hasTopHud ? 'top-[5.9rem] sm:top-[6.2rem]' : 'top-3'
          }`}
        >
          <div className="px-4 sm:px-5 py-1.5 rounded-md border border-[#fde047] bg-gradient-to-r from-[#2c1f08]/95 via-[#4a330c]/95 to-[#2c1f08]/95 shadow-[0_0_32px_rgba(250,204,21,0.58)] flex items-center gap-2 whitespace-nowrap">
            <span className="text-[#fef08a] text-xs sm:text-sm font-black">✦</span>
            <span className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] text-[#fde68a]">
              聖光詠唱
            </span>
            <span className="font-display font-black text-sm sm:text-base text-white tracking-wider">
              【{orb.word}】
            </span>
            {orb.bibleRef && (
              <span className="text-[11px] font-medium text-[#fef08a]/90 border-l border-[#e0b354]/45 pl-2">
                {orb.bibleRef}
              </span>
            )}
            <span className="text-[#fef08a] text-xs sm:text-sm font-black">✦</span>
          </div>
        </div>
      )}
    </div>
  );
}

function ParticleBurst({
  color,
  count = 10,
  goldMix = true,
  afterimage = true,
}: {
  color: string;
  count?: number;
  goldMix?: boolean;
  afterimage?: boolean;
}) {
  const sliced = JET_OFFSETS.slice(0, count);
  return (
    <>
      {sliced.map((j, idx) => (
        <span
          key={idx}
          className="absolute left-1/2 top-1/2 animate-hd2d-particle-jet"
          style={
            {
              width: idx % 2 === 0 ? '4px' : '3px',
              height: idx % 2 === 0 ? '14px' : '8px',
              animationDelay: `${(idx % 4) * 35}ms`,
              background:
                goldMix && idx % 3 === 0
                  ? 'linear-gradient(180deg, #ffffff 0%, #fef08a 60%, #f59e0b 100%)'
                  : `linear-gradient(180deg, #ffffff 0%, ${color} 72%, transparent 100%)`,
              boxShadow: `0 0 10px ${goldMix && idx % 3 === 0 ? '#facc15' : color}`,
              '--jet-x': j.x,
              '--jet-y': j.y,
              '--jet-rot': j.rot,
            } as CSSProperties
          }
        />
      ))}
      {/* Delayed elongated particle afterimage streaks for smooth HD-2D motion persistence */}
      {afterimage &&
        sliced.slice(0, Math.min(8, sliced.length)).map((j, idx) => (
          <span
            key={`aft_${idx}`}
            className="absolute left-1/2 top-1/2 rounded-full animate-particle-afterglow"
            style={
              {
                width: idx % 2 === 0 ? '3px' : '2px',
                height: idx % 2 === 0 ? '24px' : '16px',
                animationDelay: `${70 + (idx % 4) * 42}ms`,
                background:
                  goldMix && idx % 2 === 0
                    ? 'linear-gradient(180deg, rgba(254,249,195,0.85) 0%, rgba(250,204,21,0.5) 55%, transparent 100%)'
                    : `linear-gradient(180deg, ${color}cc 0%, ${color}44 58%, transparent 100%)`,
                boxShadow: `0 0 12px ${goldMix && idx % 2 === 0 ? 'rgba(250,204,21,0.75)' : color}`,
                '--jet-x': j.x,
                '--jet-y': j.y,
                '--jet-rot': j.rot,
              } as CSSProperties
            }
          />
        ))}
    </>
  );
}

const SKILL_STREAK_SPECS = [
  { y: '-48px', width: 136, height: 3, delay: '0ms' },
  { y: '-18px', width: 174, height: 4, delay: '45ms' },
  { y: '10px', width: 158, height: 3, delay: '25ms' },
  { y: '40px', width: 128, height: 3, delay: '75ms' },
  { y: '-32px', width: 112, height: 2, delay: '105ms' },
  { y: '26px', width: 146, height: 2, delay: '130ms' },
] as const;

/**
 * High-speed directional particle ribbon trails + lingering impact afterimage echo
 * rendered during Beat 2 of Hero Skills & Boss Strikes to elevate HD-2D impact feel.
 */
function SkillAfterimageStream({ vfx }: { vfx: ActiveSkillVfx }) {
  const accent = vfx.actorIsMonster
    ? vfx.actorMonsterKey === 'forest_treant'
      ? '#a3e635'
      : vfx.actorMonsterKey === 'ember_drake'
        ? '#f97316'
        : vfx.actorMonsterKey === 'babel_leviathan'
          ? '#e879f9'
          : '#c084fc'
    : vfx.isUltimate
      ? '#facc15'
      : vfx.actorJobId
        ? JOBS[vfx.actorJobId].accentHex
        : '#38bdf8';

  const streakClass =
    vfx.direction === 'right' ? 'animate-skill-streak-right' : 'animate-skill-streak-left';
  const streakCount = vfx.isHeavy ? SKILL_STREAK_SPECS.length : 4;
  const anchorSide = vfx.isSupport
    ? vfx.direction === 'right'
      ? 'left-[22%]'
      : 'right-[22%]'
    : vfx.direction === 'right'
      ? 'right-[17%]'
      : 'left-[17%]';

  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
      {/* Directional luminous speed-streak ribbons sweeping across the arena */}
      {!vfx.isSupport && (
        <div className="absolute inset-0 flex items-center justify-center">
          {SKILL_STREAK_SPECS.slice(0, streakCount).map((s, idx) => (
            <span
              key={idx}
              className={`absolute rounded-full ${streakClass}`}
              style={
                {
                  width: `${s.width}px`,
                  height: `${s.height}px`,
                  animationDelay: s.delay,
                  background:
                    vfx.direction === 'right'
                      ? `linear-gradient(90deg, transparent 0%, ${accent}cc 55%, #ffffff 100%)`
                      : `linear-gradient(270deg, transparent 0%, ${accent}cc 55%, #ffffff 100%)`,
                  boxShadow: `0 0 14px ${accent}`,
                  '--streak-y': s.y,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Lingering prismatic impact afterimage echo at target / ally focus zone */}
      <div className={`absolute top-1/2 -translate-y-1/2 ${anchorSide}`}>
        <div
          className={`absolute left-1/2 top-1/2 rounded-full border-2 animate-skill-afterimage-echo ${
            vfx.isHeavy ? 'w-44 h-44' : 'w-32 h-32'
          }`}
          style={{
            borderColor: accent,
            boxShadow: `0 0 28px ${accent}, inset 0 0 22px ${accent}55`,
            animationDelay: '75ms',
          }}
        />
        <div
          className={`absolute left-1/2 top-1/2 border animate-skill-afterimage-echo ${
            vfx.isHeavy ? 'w-36 h-36' : 'w-24 h-24'
          }`}
          style={{
            borderColor: vfx.isUltimate ? '#fef9c3' : accent,
            boxShadow: `0 0 18px ${accent}`,
            animationDelay: '140ms',
          }}
        />
      </div>
    </div>
  );
}

/**
 * Job-specific Basic Word Attack (普攻) Projectile Graphic
 */
function BasicAttackProjectile({ jobId, direction }: { jobId?: JobId; direction: 'right' | 'left' }) {
  const [imgFailed, setImgFailed] = useState(false);
  const flip = direction === 'left' ? '-scale-x-100' : '';
  const customSrc = jobId ? resolveVfxAsset(`basic_${jobId}`) : undefined;

  if (customSrc && !imgFailed) {
    const jobAccent = jobId ? JOBS[jobId].accentHex : '#facc15';
    return (
      <VfxSpriteImg
        src={customSrc}
        onError={() => setImgFailed(true)}
        className={`w-24 h-16 sm:w-28 sm:h-20 ${flip}`}
        style={{
          filter: `drop-shadow(0 0 12px ${jobAccent}cc)`,
        }}
      />
    );
  }

  if (jobId === 'warrior') {
    // Blazing crimson-gold crescent sword wave
    return (
      <svg width="52" height="52" viewBox="0 0 52 52" fill="none" className={flip}>
        <path
          d="M12 6 C34 10, 44 20, 44 26 C44 32, 34 42, 12 46 C26 36, 30 31, 30 26 C30 21, 26 16, 12 6 Z"
          fill="#f97316"
          opacity="0.92"
        />
        <path
          d="M18 10 C34 14, 41 21, 41 26 C41 31, 34 38, 18 42 C29 34, 33 30, 33 26 C33 22, 29 18, 18 10 Z"
          fill="#fef08a"
        />
      </svg>
    );
  }

  if (jobId === 'scholar') {
    // Spinning azure astral star bolt
    return (
      <svg width="46" height="46" viewBox="0 0 46 46" fill="none" className={flip}>
        <circle cx="24" cy="23" r="14" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="5 3" opacity="0.9" />
        <path
          d="M24 7 L27.5 19.5 L40 23 L27.5 26.5 L24 39 L20.5 26.5 L8 23 L20.5 19.5 Z"
          fill="#e0f2fe"
        />
        <circle cx="24" cy="23" r="5" fill="#38bdf8" />
      </svg>
    );
  }

  if (jobId === 'cleric') {
    // Radiant golden holy cross lance
    return (
      <svg width="48" height="44" viewBox="0 0 48 44" fill="none" className={flip}>
        <rect x="6" y="19" width="36" height="6" rx="3" fill="#facc15" />
        <rect x="26" y="8" width="6" height="28" rx="3" fill="#fef08a" />
        <circle cx="29" cy="22" r="7" fill="#ffffff" opacity="0.9" />
      </svg>
    );
  }

  if (jobId === 'hunter') {
    // High-speed emerald feathered wind arrow
    return (
      <svg width="64" height="30" viewBox="0 0 64 30" fill="none" className={flip}>
        <line x1="4" y1="15" x2="52" y2="15" stroke="#34d399" strokeWidth="3.5" strokeLinecap="round" />
        <polygon points="62,15 46,7 50,15 46,23" fill="#fef08a" />
        <polygon points="4,15 14,9 11,15 14,21" fill="#6ee7b7" />
      </svg>
    );
  }

  if (jobId === 'thief') {
    // Twin violet shadow daggers
    return (
      <svg width="52" height="44" viewBox="0 0 52 44" fill="none" className={flip}>
        <polygon points="46,12 16,6 24,14 14,19" fill="#c084fc" />
        <polygon points="48,30 18,24 26,32 16,37" fill="#f0abfc" />
        <line x1="6" y1="12" x2="22" y2="12" stroke="#a855f7" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="8" y1="30" x2="24" y2="30" stroke="#e879f9" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (jobId === 'bard') {
    // Luminous rose-gold musical notes
    return (
      <div className="flex items-center gap-0.5 text-2xl font-black text-[#f9a8d4] drop-shadow-[0_0_12px_#ec4899]">
        <span>♪</span>
        <span className="text-[#fef08a] text-xl -mt-2">♫</span>
      </div>
    );
  }

  return null;
}

/**
 * Render distinct Boss Attack VFX for each of the 3 Boss species (Single & AoE)
 */
function BossAttackVfx({ vfx }: { vfx: ActiveSkillVfx }) {
  const [imgFailed, setImgFailed] = useState(false);
  const babelVortexUrl = useChromaKeyedCombatVfx('babel_vortex');
  const babelJawUrl = useChromaKeyedCombatVfx('babel_jaw');
  const babelBlackflameUrl = useChromaKeyedCombatVfx('babel_blackflame');
  const babelCataclysmUrl = useChromaKeyedCombatVfx('babel_cataclysm');
  const treantSporeUltUrl = useChromaKeyedCombatVfx('treant_spore_ult');
  const drakeInfernoUltUrl = useChromaKeyedCombatVfx('drake_inferno_ult');
  const archonJudgmentUltUrl = useChromaKeyedCombatVfx('archon_judgment_ult');
  const key = vfx.actorMonsterKey ?? 'forest_treant';
  const isPhase2Plus = (vfx.bossPhase ?? 1) >= 2;

  // 1. 苔蘚古樹王 (Ancient Forest Treant)
  if (key === 'forest_treant') {
    if (vfx.isAoe) {
      if (isPhase2Plus && treantSporeUltUrl && !imgFailed) {
        return (
          <>
            <div className="absolute inset-0 bg-[#14532d]/28" />
            <div className="absolute inset-y-2 left-[3%] right-[14%] flex items-center justify-center">
              <img
                src={treantSporeUltUrl}
                alt="毒霧森皇孢子風暴特效"
                draggable={false}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-[330px] sm:w-[440px] max-h-[285px] object-contain pointer-events-none select-none animate-spore-swirl"
                style={{
                  filter:
                    'drop-shadow(0 0 28px rgba(74,222,128,0.92)) drop-shadow(0 0 14px rgba(250,204,21,0.75))',
                }}
              />
            </div>
            <div className="absolute left-[22%] top-1/2 -translate-y-1/2">
              <div className="w-44 h-44 rounded-full border-4 border-[#4ade80] animate-shockwave" />
              <div
                className="absolute inset-4 rounded-full border-2 border-[#facc15] animate-shockwave"
                style={{ animationDelay: '90ms' }}
              />
              <ParticleBurst color="#84cc16" count={14} goldMix />
            </div>
          </>
        );
      }
      const customSrc = resolveVfxAsset('boss_treant_aoe');
      if (customSrc && !imgFailed) {
        return (
          <>
            <div className="absolute inset-0 bg-[#4d7c0f]/18" />
            <div className="absolute inset-y-4 left-[4%] right-[16%] flex items-center justify-center animate-spore-swirl">
              <VfxSpriteImg
                src={customSrc}
                onError={() => setImgFailed(true)}
                className="w-[340px] sm:w-[460px] max-h-[260px]"
                style={{ filter: 'drop-shadow(0 0 22px rgba(163,230,53,0.75))' }}
              />
            </div>
            <div className="absolute left-[22%] top-1/2 -translate-y-1/2">
              <ParticleBurst color="#84cc16" count={10} goldMix={false} />
            </div>
          </>
        );
      }
      // Toxic Spore Storm & Leaf Cyclone sweeping right -> left across party
      return (
        <>
          <div className="absolute inset-0 bg-[#4d7c0f]/18" />
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="absolute animate-spore-swirl"
              style={{
                left: `${24 + i * 9}%`,
                top: `${24 + (i % 3) * 20}%`,
                animationDelay: `${i * 75}ms`,
              }}
            >
              <svg width="86" height="86" viewBox="0 0 86 86" fill="none">
                <circle cx="43" cy="43" r="30" stroke="#a3e635" strokeWidth="4" strokeDasharray="12 8" opacity="0.9" />
                <circle cx="43" cy="43" r="16" fill="#c084fc" opacity="0.65" />
                <circle cx="32" cy="34" r="5" fill="#bef264" />
                <circle cx="54" cy="48" r="6" fill="#e879f9" />
              </svg>
            </div>
          ))}
          <div className="absolute left-[22%] top-1/2 -translate-y-1/2">
            <ParticleBurst color="#84cc16" count={10} goldMix={false} />
          </div>
        </>
      );
    }
    // Single target: Erupting Thorned Giant Roots slamming upward under hero
    const customSingle = resolveVfxAsset('boss_treant_single');
    if (customSingle && !imgFailed) {
      return (
        <>
          <div className="absolute inset-0 bg-[#365314]/15" />
          <div className="absolute bottom-[6%] left-[10%] animate-vine-erupt">
            <VfxSpriteImg
              src={customSingle}
              onError={() => setImgFailed(true)}
              className="w-56 h-56 sm:w-68 sm:h-68"
              style={{ filter: 'drop-shadow(0 0 20px rgba(163,230,53,0.72))' }}
            />
          </div>
          <div className="absolute left-[22%] top-[54%] -translate-y-1/2">
            <div className="w-32 h-32 rounded-full border-4 border-[#a3e635] animate-shockwave" />
            <ParticleBurst color="#a3e635" count={8} />
          </div>
        </>
      );
    }
    return (
      <>
        <div className="absolute inset-0 bg-[#365314]/15" />
        <div className="absolute bottom-[10%] left-[12%] flex items-end gap-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="animate-vine-erupt"
              style={{ animationDelay: `${i * 65}ms` }}
            >
              <svg width="72" height="170" viewBox="0 0 72 170" fill="none">
                <path
                  d="M28 168 C16 126, 48 92, 24 48 C18 32, 30 14, 42 4 C38 28, 52 54, 46 86 C40 116, 56 142, 46 168 Z"
                  fill={i === 1 ? '#65a30d' : '#4d7c0f'}
                  stroke="#bef264"
                  strokeWidth="2.5"
                />
                <polygon points="22,64 6,54 24,52" fill="#d9f99d" />
                <polygon points="48,96 66,86 46,84" fill="#d9f99d" />
              </svg>
            </div>
          ))}
        </div>
        <div className="absolute left-[22%] top-[54%] -translate-y-1/2">
          <div className="w-32 h-32 rounded-full border-4 border-[#a3e635] animate-shockwave" />
          <ParticleBurst color="#a3e635" count={8} />
        </div>
      </>
    );
  }

  // 2. 熾焰石像龍 (Ember Stone Drake)
  if (key === 'ember_drake') {
    if (vfx.isAoe) {
      if ((isPhase2Plus || vfx.skillName.includes('焚城龍息')) && drakeInfernoUltUrl && !imgFailed) {
        return (
          <>
            <div className="absolute inset-0 bg-[#b91c1c]/26" />
            <div className="absolute top-[46%] left-[3%] right-[16%] -translate-y-1/2 origin-right animate-dragon-breath flex items-center justify-center">
              <img
                src={drakeInfernoUltUrl}
                alt="紅蓮熔核焚城龍息特效"
                draggable={false}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-[350px] sm:w-[480px] max-h-[290px] object-contain pointer-events-none select-none"
                style={{
                  filter:
                    'drop-shadow(0 0 32px rgba(249,115,22,0.95)) drop-shadow(0 0 18px rgba(250,204,21,0.82))',
                }}
              />
            </div>
            <div className="absolute left-[20%] top-[48%] -translate-y-1/2">
              <div className="w-48 h-48 rounded-full border-4 border-[#f97316] animate-shockwave" />
              <div
                className="absolute inset-5 rounded-full border-2 border-[#fef08a] animate-shockwave"
                style={{ animationDelay: '80ms' }}
              />
              <ParticleBurst color="#f97316" count={16} goldMix />
            </div>
          </>
        );
      }
      const customAoe = resolveVfxAsset('boss_drake_aoe');
      if (customAoe && !imgFailed) {
        return (
          <>
            <div className="absolute inset-0 bg-[#dc2626]/20" />
            <div className="absolute top-[46%] left-[4%] right-[20%] -translate-y-1/2 origin-right animate-dragon-breath flex items-center justify-center">
              <VfxSpriteImg
                src={customAoe}
                onError={() => setImgFailed(true)}
                className="w-full max-w-[560px] max-h-[240px]"
                style={{ filter: 'drop-shadow(0 0 28px rgba(249,115,22,0.85))' }}
              />
            </div>
            <div className="absolute left-[20%] top-[48%] -translate-y-1/2">
              <div className="w-40 h-40 rounded-full border-4 border-[#fb923c] animate-shockwave" />
              <ParticleBurst color="#f97316" count={12} />
            </div>
          </>
        );
      }
      // Sweeping Inferno Dragon Breath beam blasting from right to left across party
      return (
        <>
          <div className="absolute inset-0 bg-[#dc2626]/20" />
          <div className="absolute top-[46%] left-[4%] right-[22%] -translate-y-1/2 origin-right animate-dragon-breath">
            <div className="relative h-24 rounded-l-full bg-gradient-to-l from-[#fef08a] via-[#f97316] to-[#dc2626]/90 shadow-[0_0_44px_#f97316]">
              <div className="absolute inset-y-5 inset-x-2 rounded-l-full bg-gradient-to-l from-white via-[#fef9c3] to-[#fb923c]" />
            </div>
          </div>
          <div className="absolute left-[20%] top-[48%] -translate-y-1/2">
            <div className="w-40 h-40 rounded-full border-4 border-[#fb923c] animate-shockwave" />
            <ParticleBurst color="#f97316" count={12} />
          </div>
        </>
      );
    }
    // Single target: Blazing 3-claw volcanic rending slashes + magma burst
    const customSingle = resolveVfxAsset('boss_drake_single');
    if (customSingle && !imgFailed) {
      return (
        <>
          <div className="absolute inset-0 bg-[#991b1b]/18" />
          <div className="absolute left-[12%] top-1/2 -translate-y-1/2">
            <div className="animate-slash-sweep">
              <VfxSpriteImg
                src={customSingle}
                onError={() => setImgFailed(true)}
                className="w-56 h-56 sm:w-64 sm:h-64"
                style={{ filter: 'drop-shadow(0 0 22px rgba(239,68,68,0.85))' }}
              />
            </div>
            <div className="absolute inset-6 rounded-full border-4 border-[#fb923c] animate-shockwave" />
            <ParticleBurst color="#ef4444" count={10} />
          </div>
        </>
      );
    }
    return (
      <>
        <div className="absolute inset-0 bg-[#991b1b]/18" />
        <div className="absolute left-[14%] top-1/2 -translate-y-1/2">
          <div className="animate-slash-sweep">
            <svg width="210" height="185" viewBox="0 0 210 185" fill="none">
              <path d="M182 18 C126 52, 82 96, 22 150 C68 118, 118 82, 192 38 Z" fill="#ef4444" />
              <path d="M196 46 C140 80, 96 124, 36 176 C82 144, 132 108, 204 64 Z" fill="#f97316" />
              <path d="M168 6 C112 40, 68 84, 10 136 C56 104, 106 68, 178 24 Z" fill="#fef08a" />
            </svg>
          </div>
          <div className="absolute inset-6 rounded-full border-4 border-[#fb923c] animate-shockwave" />
          <ParticleBurst color="#ef4444" count={10} />
        </div>
      </>
    );
  }

  // 3. 沉默巴別・吞言巨獸 (Abyssal Babel Leviathan — 5 bespoke HD-2D pixel-art skill spectacles)
  if (key === 'babel_leviathan') {
    const sid = vfx.skillId ?? '';

    // 3A. 吞言虛空漩渦 / 萬言歸寂洪流: Spinning HD-2D Void Singularity + Fractured Zhuyin Runes + Lifesteal Arcs
    if (sid === 'boss_babel_vortex' || sid === 'boss_babel_torrent') {
      const isTorrent = sid === 'boss_babel_torrent';
      const voidRunes = ['ㄅ', 'ㄌ', 'ㄕ', 'ㄐ', 'ㄏ', 'ㄓ'];
      return (
        <>
          <div
            className="absolute inset-0"
            style={{
              background: isTorrent
                ? 'radial-gradient(circle at 26% 52%, rgba(217,70,239,0.34), rgba(15,5,28,0.58) 58%, rgba(250,204,21,0.12) 100%)'
                : 'radial-gradient(circle at 24% 52%, rgba(168,85,247,0.36), rgba(15,5,28,0.5) 62%, transparent 100%)',
            }}
          />
          <div className="absolute left-[22%] top-[50%] -translate-x-1/2 -translate-y-1/2">
            <div className="relative w-64 h-64 sm:w-76 sm:h-76 flex items-center justify-center animate-abyss-vortex-spin">
              {babelVortexUrl && !imgFailed ? (
                <VfxSpriteImg
                  src={babelVortexUrl}
                  alt="吞言虛空漩渦特效"
                  onError={() => setImgFailed(true)}
                  className="w-64 h-64 sm:w-76 sm:h-76"
                  style={{
                    filter: isTorrent
                      ? 'brightness(1.1) saturate(1.18) drop-shadow(0 0 28px rgba(250,204,21,0.88)) drop-shadow(0 0 18px rgba(217,70,239,0.85))'
                      : 'drop-shadow(0 0 26px rgba(192,38,211,0.92))',
                  }}
                />
              ) : (
                <svg width="240" height="240" viewBox="0 0 240 240" fill="none">
                  <circle cx="120" cy="120" r="106" stroke={isTorrent ? '#facc15' : '#e879f9'} strokeWidth="3" strokeDasharray="16 10" opacity="0.85" />
                  <circle cx="120" cy="120" r="82" stroke="#c026d3" strokeWidth="5" strokeDasharray="24 12" opacity="0.9" />
                  <path
                    d="M120 26 C174 26, 206 72, 198 124 C190 174, 146 196, 102 184 C66 174, 48 136, 62 100 C74 70, 108 60, 134 74"
                    stroke={isTorrent ? '#fde047' : '#f0abfc'}
                    strokeWidth="6"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M120 214 C66 214, 34 168, 42 116 C50 66, 94 44, 138 56 C174 66, 192 104, 178 140"
                    stroke="#a855f7"
                    strokeWidth="5"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <circle cx="120" cy="120" r="36" fill="#090412" stroke="#f0abfc" strokeWidth="3.5" />
                  <circle cx="120" cy="120" r="18" fill={isTorrent ? '#facc15' : '#e879f9'} opacity="0.85" />
                </svg>
              )}
              {voidRunes.map((glyph, idx) => {
                const angle = (idx / voidRunes.length) * Math.PI * 2;
                const rx = Math.cos(angle) * 96;
                const ry = Math.sin(angle) * 96;
                return (
                  <span
                    key={glyph}
                    className="absolute text-base sm:text-lg font-black font-pixel select-none"
                    style={{
                      transform: `translate(${rx}px, ${ry}px)`,
                      color: isTorrent ? '#fef08a' : '#f5d0fe',
                      textShadow: '0 0 10px #d946ef, 0 0 2px #000',
                    }}
                  >
                    {glyph}
                  </span>
                );
              })}
            </div>
            <div
              className="absolute inset-4 rounded-full border-4 animate-shockwave"
              style={{ borderColor: isTorrent ? '#facc15' : '#e879f9' }}
            />
            <ParticleBurst color={isTorrent ? '#facc15' : '#d946ef'} count={14} />
          </div>
          {/* Energy / Life siphon stream arcing back from heroes toward the Abyss Boss */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 800 320"
            preserveAspectRatio="none"
          >
            <path
              d="M 190 160 Q 430 62 645 148"
              fill="none"
              stroke={isTorrent ? '#facc15' : '#e879f9'}
              strokeWidth="6"
              strokeDasharray="18 10"
              className="animate-abyss-chain-lash"
            />
            <path
              d="M 205 182 Q 440 245 645 162"
              fill="none"
              stroke={isTorrent ? '#f43f5e' : '#a855f7'}
              strokeWidth="4.5"
              strokeDasharray="14 8"
              className="animate-abyss-chain-lash"
              style={{ animationDelay: '70ms' }}
            />
          </svg>
        </>
      );
    }

    // 3B. 深淵裂顎重咬: HD-2D Snapping Obsidian-Crimson Abyssal Fanged Jaws + Shield-Shatter Burst
    if (sid === 'boss_babel_jaw') {
      return (
        <>
          <div className="absolute inset-0 bg-[#3b0764]/28" />
          <div className="absolute left-[22%] top-[50%] -translate-x-1/2 -translate-y-1/2 w-64 h-64 sm:w-76 sm:h-76 flex items-center justify-center">
            {babelJawUrl && !imgFailed ? (
              <div className="animate-slash-sweep flex items-center justify-center">
                <VfxSpriteImg
                  src={babelJawUrl}
                  alt="深淵裂顎重咬特效"
                  onError={() => setImgFailed(true)}
                  className="w-64 h-64 sm:w-76 sm:h-76"
                  style={{
                    filter:
                      'drop-shadow(0 0 26px rgba(244,63,94,0.9)) drop-shadow(0 0 16px rgba(217,70,239,0.85))',
                  }}
                />
              </div>
            ) : (
              <>
                <svg
                  width="230"
                  height="112"
                  viewBox="0 0 230 112"
                  fill="none"
                  className="absolute top-0 animate-abyss-jaw-upper"
                  style={{ filter: 'drop-shadow(0 0 18px rgba(217,70,239,0.9))' }}
                >
                  <path
                    d="M14 26 Q115 -6 216 26 L202 58 L178 46 L158 96 L138 48 L115 106 L92 48 L72 96 L52 46 L28 58 Z"
                    fill="#1e1035"
                    stroke="#e879f9"
                    strokeWidth="3.5"
                  />
                  <polygon points="115,104 103,52 127,52" fill="#fef08a" />
                  <polygon points="72,94 62,50 84,52" fill="#f0abfc" />
                  <polygon points="158,94 146,52 168,50" fill="#f0abfc" />
                </svg>
                <svg
                  width="230"
                  height="112"
                  viewBox="0 0 230 112"
                  fill="none"
                  className="absolute bottom-0 animate-abyss-jaw-lower"
                  style={{ filter: 'drop-shadow(0 0 18px rgba(244,63,94,0.88))' }}
                >
                  <path
                    d="M14 86 Q115 118 216 86 L202 54 L178 66 L158 16 L138 64 L115 6 L92 64 L72 16 L52 66 L28 54 Z"
                    fill="#1e1035"
                    stroke="#fb7185"
                    strokeWidth="3.5"
                  />
                  <polygon points="115,8 103,60 127,60" fill="#fef08a" />
                  <polygon points="72,18 62,62 84,60" fill="#fda4af" />
                  <polygon points="158,18 146,60 168,62" fill="#fda4af" />
                </svg>
              </>
            )}
            <div className="absolute w-44 h-44 rounded-full border-4 border-[#f43f5e] animate-shockwave" />
            <div
              className="absolute w-32 h-32 rounded-full border-4 border-[#fde047] animate-shockwave"
              style={{ animationDelay: '75ms' }}
            />
            <ParticleBurst color="#f43f5e" count={14} />
          </div>
        </>
      );
    }

    // 3C. 律法鎖鏈抽打 / 失語深淵審判: HD-2D Eclipse Judgment Crest + Crisscrossing Golden-Violet Law Chains
    if (sid === 'boss_babel_chains' || sid === 'boss_babel_judgment') {
      const isJudgment = sid === 'boss_babel_judgment';
      const emblemUrl = isJudgment ? babelCataclysmUrl : babelVortexUrl;
      return (
        <>
          <div
            className="absolute inset-0"
            style={{
              background: isJudgment
                ? 'radial-gradient(circle at 24% 48%, rgba(250,204,21,0.24), rgba(24,8,44,0.56) 60%, transparent 100%)'
                : 'rgba(59, 7, 100, 0.24)',
            }}
          />
          {emblemUrl && !imgFailed ? (
            <div
              className={`absolute left-[22%] top-[48%] -translate-x-1/2 -translate-y-1/2 ${
                isJudgment ? 'animate-abyss-obelisk-drop' : 'animate-abyss-vortex-spin'
              }`}
            >
              <VfxSpriteImg
                src={emblemUrl}
                alt={isJudgment ? '失語深淵審判特效' : '律法鎖鏈封印特效'}
                onError={() => setImgFailed(true)}
                className={isJudgment ? 'w-64 h-64 sm:w-80 sm:h-80' : 'w-52 h-52 sm:w-60 sm:h-60 opacity-90'}
                style={{
                  filter: isJudgment
                    ? 'drop-shadow(0 0 32px rgba(250,204,21,0.9)) drop-shadow(0 0 18px rgba(192,38,211,0.8))'
                    : 'hue-rotate(24deg) brightness(1.08) drop-shadow(0 0 22px rgba(250,204,21,0.78))',
                }}
              />
            </div>
          ) : (
            isJudgment && (
              <div className="absolute left-[14%] top-0 bottom-0 w-32 sm:w-40 flex flex-col items-center justify-center animate-abyss-obelisk-drop">
                <div
                  className="w-24 sm:w-28 h-full opacity-90"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(250,204,21,0.92) 0%, rgba(217,70,239,0.82) 48%, rgba(15,5,28,0.95) 100%)',
                    boxShadow: '0 0 38px rgba(250,204,21,0.75), 0 0 64px rgba(192,38,211,0.65)',
                  }}
                />
                <div className="absolute top-[16%] w-36 h-36 rounded-full border-4 border-[#facc15] bg-[#090412]/80 shadow-[0_0_28px_#facc15]" />
              </div>
            )
          )}
          {/* Crisscrossing Glowing Law Chains */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 800 320"
            preserveAspectRatio="none"
          >
            <line
              x1="690"
              y1="32"
              x2="70"
              y2="270"
              stroke="#facc15"
              strokeWidth="10"
              strokeDasharray="22 10"
              className="animate-abyss-chain-lash"
            />
            <line
              x1="690"
              y1="32"
              x2="70"
              y2="270"
              stroke="#fef9c3"
              strokeWidth="3.5"
              strokeDasharray="22 10"
              className="animate-abyss-chain-lash"
            />
            <line
              x1="710"
              y1="262"
              x2="95"
              y2="46"
              stroke="#e879f9"
              strokeWidth="10"
              strokeDasharray="20 10"
              className="animate-abyss-chain-lash"
              style={{ animationDelay: '75ms' }}
            />
            <line
              x1="710"
              y1="262"
              x2="95"
              y2="46"
              stroke="#ffffff"
              strokeWidth="3"
              strokeDasharray="20 10"
              className="animate-abyss-chain-lash"
              style={{ animationDelay: '75ms' }}
            />
          </svg>
          <div className="absolute left-[22%] top-[52%] -translate-x-1/2 -translate-y-1/2">
            <div className="w-44 h-44 rounded-full border-4 border-[#facc15] animate-shockwave" />
            <ParticleBurst color={isJudgment ? '#facc15' : '#e879f9'} count={12} />
          </div>
        </>
      );
    }

    // 3D. 崩塔黑炎吐息 / 沉默餘燼波動 / 巴別寂滅吐息: HD-2D Abyssal Black-Flame Annihilation Beam
    if (sid === 'boss_babel_blackflame' || sid === 'boss_babel_breath') {
      const isBreath = sid === 'boss_babel_breath';
      return (
        <>
          <div
            className="absolute inset-0"
            style={{
              background: isBreath
                ? 'radial-gradient(ellipse at 50% 50%, rgba(192,38,211,0.34), rgba(9,4,18,0.68) 78%)'
                : 'rgba(88, 28, 135, 0.28)',
            }}
          />
          {babelBlackflameUrl && !imgFailed ? (
            <div className="absolute top-[48%] left-[2%] right-[16%] -translate-y-1/2 origin-right animate-dragon-breath flex items-center justify-center">
              <VfxSpriteImg
                src={babelBlackflameUrl}
                alt="巴別黑炎吐息特效"
                onError={() => setImgFailed(true)}
                className={`w-full ${isBreath ? 'max-w-[620px] max-h-[280px]' : 'max-w-[540px] max-h-[230px]'}`}
                style={{
                  filter: isBreath
                    ? 'brightness(1.08) saturate(1.15) drop-shadow(0 0 32px rgba(217,70,239,0.92)) drop-shadow(0 0 18px rgba(250,204,21,0.78))'
                    : 'drop-shadow(0 0 26px rgba(192,38,211,0.88))',
                }}
              />
            </div>
          ) : (
            <div className="absolute top-[47%] left-[2%] right-[20%] -translate-y-1/2 origin-right animate-dragon-breath">
              <div
                className={`relative ${isBreath ? 'h-32' : 'h-24'} rounded-l-full`}
                style={{
                  background:
                    'linear-gradient(270deg, #fef08a 0%, #e879f9 26%, #7e22ce 60%, #090412 100%)',
                  boxShadow:
                    '0 0 48px rgba(217,70,239,0.92), 0 0 22px rgba(250,204,21,0.75)',
                }}
              >
                <div
                  className={`absolute ${isBreath ? 'inset-y-7' : 'inset-y-5'} inset-x-3 rounded-l-full`}
                  style={{
                    background:
                      'linear-gradient(270deg, #ffffff 0%, #fde047 22%, #1e0a36 68%, #05020a 100%)',
                  }}
                />
                <svg
                  className="absolute inset-0 w-full h-full"
                  viewBox="0 0 600 110"
                  preserveAspectRatio="none"
                >
                  <polyline
                    points="590,55 480,26 410,74 315,24 235,82 140,34 40,62"
                    fill="none"
                    stroke="#fef08a"
                    strokeWidth="4"
                  />
                  <polyline
                    points="580,68 460,84 360,32 250,70 155,22 65,78"
                    fill="none"
                    stroke="#f0abfc"
                    strokeWidth="3"
                  />
                </svg>
              </div>
            </div>
          )}
          <div className="absolute left-[18%] top-[48%] -translate-y-1/2">
            <div className="w-48 h-48 rounded-full border-4 border-[#e879f9] animate-shockwave" />
            {isBreath && (
              <div
                className="absolute inset-4 rounded-full border-4 border-[#facc15] animate-shockwave"
                style={{ animationDelay: '90ms' }}
              />
            )}
            <ParticleBurst color="#e879f9" count={isBreath ? 16 : 12} />
          </div>
        </>
      );
    }

    // 3E. 終末巴別崩滅 (Phase 3 Cataclysm) & 巴別碎石震擊 (Phase 1 Obelisk Slam)
    const isCataclysm = sid === 'boss_babel_cataclysm' || vfx.isAoe || vfx.bossPhase === 3;
    return (
      <>
        <div
          className="absolute inset-0"
          style={{
            background: isCataclysm
              ? 'radial-gradient(circle at 26% 44%, rgba(250,204,21,0.28), rgba(168,85,247,0.34) 44%, rgba(9,4,18,0.68) 100%)'
              : 'rgba(59, 7, 100, 0.22)',
          }}
        />
        {babelCataclysmUrl && !imgFailed ? (
          isCataclysm ? (
            <>
              <div className="absolute left-[10%] top-[6%] animate-abyss-obelisk-drop">
                <VfxSpriteImg
                  src={babelCataclysmUrl}
                  alt="終末巴別崩滅主碑"
                  onError={() => setImgFailed(true)}
                  className="w-72 h-72 sm:w-[330px] sm:h-[330px]"
                  style={{
                    filter:
                      'brightness(1.08) drop-shadow(0 0 34px rgba(250,204,21,0.9)) drop-shadow(0 0 22px rgba(192,38,211,0.85))',
                  }}
                />
              </div>
              <div
                className="absolute left-[26%] top-[12%] animate-abyss-obelisk-drop opacity-90"
                style={{ animationDelay: '95ms' }}
              >
                <VfxSpriteImg
                  src={babelCataclysmUrl}
                  alt="終末巴別崩滅副碑"
                  onError={() => setImgFailed(true)}
                  className="w-56 h-56 sm:w-64 sm:h-64 -scale-x-100"
                  style={{
                    filter: 'drop-shadow(0 0 26px rgba(192,38,211,0.85))',
                  }}
                />
              </div>
            </>
          ) : (
            <div className="absolute left-[22%] top-[48%] -translate-x-1/2 -translate-y-1/2 animate-abyss-obelisk-drop">
              <VfxSpriteImg
                src={babelCataclysmUrl}
                alt="巴別碎石震擊特效"
                onError={() => setImgFailed(true)}
                className="w-64 h-64 sm:w-76 sm:h-76"
                style={{
                  filter: 'drop-shadow(0 0 26px rgba(192,132,252,0.88))',
                }}
              />
            </div>
          )
        ) : (
          <>
            {isCataclysm && (
              <div className="absolute left-[22%] top-[34%] -translate-x-1/2 -translate-y-1/2 pointer-events-none">
                <div
                  className="w-44 h-44 rounded-full border-[5px] border-[#facc15] bg-[#090412]/90 animate-shockwave"
                  style={{ boxShadow: '0 0 42px rgba(250,204,21,0.85), inset 0 0 24px #c026d3' }}
                />
              </div>
            )}
            {(isCataclysm ? [0, 1, 2, 3] : [1]).map((i) => (
              <div
                key={i}
                className="absolute top-[10%] animate-abyss-obelisk-drop"
                style={{
                  left: isCataclysm ? `${6 + i * 11}%` : '18%',
                  animationDelay: `${i * 75}ms`,
                }}
              >
                <svg width="108" height="200" viewBox="0 0 108 200" fill="none">
                  <polygon
                    points="54,6 84,48 76,184 54,196 32,184 24,48"
                    fill="#160926"
                    stroke={isCataclysm ? '#facc15' : '#c084fc'}
                    strokeWidth="3.5"
                  />
                  <polygon points="54,22 70,52 64,164 54,174 44,164 38,52" fill="#2e1065" />
                  <path
                    d="M54 34 L54 162 M40 76 L68 76 M42 118 L66 118"
                    stroke={isCataclysm ? '#fef08a' : '#f0abfc'}
                    strokeWidth="3.5"
                  />
                  <circle cx="54" cy="96" r="10" fill={isCataclysm ? '#fde047' : '#e879f9'} />
                </svg>
              </div>
            ))}
          </>
        )}
        <div className="absolute left-[22%] top-[54%] -translate-x-1/2 -translate-y-1/2">
          <div
            className="w-48 h-48 rounded-full border-4 animate-shockwave"
            style={{ borderColor: isCataclysm ? '#facc15' : '#c084fc' }}
          />
          <div
            className="absolute inset-5 rounded-full border-4 border-[#e879f9] animate-shockwave"
            style={{ animationDelay: '85ms' }}
          />
          <ParticleBurst color={isCataclysm ? '#facc15' : '#c084fc'} count={isCataclysm ? 16 : 10} />
        </div>
      </>
    );
  }

  // 4. 星界律法巨像 (Astral Archon)
  if (vfx.isAoe) {
    if (isPhase2Plus && archonJudgmentUltUrl && !imgFailed) {
      return (
        <>
          <div className="absolute inset-0 bg-[#312e81]/28" />
          <div className="absolute inset-y-1 left-[3%] right-[14%] flex items-center justify-center animate-meteor-drop">
            <img
              src={archonJudgmentUltUrl}
              alt="虛空審判星雨終末特效"
              draggable={false}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-[360px] sm:w-[490px] max-h-[295px] object-contain pointer-events-none select-none"
              style={{
                filter:
                  'drop-shadow(0 0 30px rgba(56,189,248,0.92)) drop-shadow(0 0 18px rgba(250,204,21,0.78))',
              }}
            />
          </div>
          <div className="absolute left-[22%] top-1/2 -translate-y-1/2">
            <div className="w-48 h-48 rounded-full border-4 border-[#38bdf8] animate-shockwave" />
            <div
              className="absolute inset-4 rounded-full border-2 border-[#facc15] animate-shockwave"
              style={{ animationDelay: '85ms' }}
            />
            <ParticleBurst color="#38bdf8" count={16} goldMix />
          </div>
        </>
      );
    }
    const customAoe = resolveVfxAsset('boss_archon_aoe');
    if (customAoe && !imgFailed) {
      return (
        <>
          <div className="absolute inset-0 bg-[#4c1d95]/20" />
          <div className="absolute inset-y-2 left-[4%] right-[16%] flex items-center justify-center animate-meteor-drop">
            <VfxSpriteImg
              src={customAoe}
              onError={() => setImgFailed(true)}
              className="w-[360px] sm:w-[480px] max-h-[280px]"
              style={{ filter: 'drop-shadow(0 0 26px rgba(192,132,252,0.85))' }}
            />
          </div>
          <div className="absolute left-[22%] top-1/2 -translate-y-1/2">
            <div className="w-44 h-44 rounded-full border-4 border-[#c084fc] animate-shockwave" />
            <ParticleBurst color="#a855f7" count={12} />
          </div>
        </>
      );
    }
    // Astral Judgment Starfall & Void Shockwaves
    return (
      <>
        <div className="absolute inset-0 bg-[#4c1d95]/20" />
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="absolute top-[16%] animate-meteor-drop"
            style={{
              left: `${8 + i * 11}%`,
              animationDelay: `${i * 85}ms`,
            }}
          >
            <svg width="128" height="128" viewBox="0 0 128 128" fill="none">
              <line x1="108" y1="14" x2="26" y2="96" stroke="#c084fc" strokeWidth="12" strokeLinecap="round" opacity="0.85" />
              <line x1="98" y1="24" x2="26" y2="96" stroke="#e0f2fe" strokeWidth="5" strokeLinecap="round" />
              <circle cx="26" cy="96" r="22" fill="#38bdf8" opacity="0.6" />
              <circle cx="26" cy="96" r="10" fill="#ffffff" />
            </svg>
          </div>
        ))}
        <div className="absolute left-[22%] top-1/2 -translate-y-1/2">
          <div className="w-44 h-44 rounded-full border-4 border-[#c084fc] animate-shockwave" />
          <ParticleBurst color="#a855f7" count={12} />
        </div>
      </>
    );
  }

  // Astral Archon Single Target: Piercing Indigo-Cyan Judgment Laser
  const customArchonSingle = resolveVfxAsset('boss_archon_single');
  if (customArchonSingle && !imgFailed) {
    return (
      <>
        <div className="absolute inset-0 bg-[#1e1b4b]/22" />
        <div className="absolute top-1/2 left-[6%] right-[20%] -translate-y-1/2 origin-right animate-astral-beam flex items-center justify-center">
          <VfxSpriteImg
            src={customArchonSingle}
            onError={() => setImgFailed(true)}
            className="w-full max-w-[540px] max-h-[200px]"
            style={{ filter: 'drop-shadow(0 0 26px rgba(56,189,248,0.88))' }}
          />
        </div>
        <div className="absolute left-[18%] top-1/2 -translate-y-1/2">
          <div className="w-36 h-36 rounded-full border-4 border-[#38bdf8] animate-shockwave" />
          <ParticleBurst color="#38bdf8" count={10} />
        </div>
      </>
    );
  }
  return (
    <>
      <div className="absolute inset-0 bg-[#1e1b4b]/22" />
      <div className="absolute top-1/2 left-[6%] right-[20%] -translate-y-1/2 origin-right animate-astral-beam">
        <div className="h-14 rounded-full bg-gradient-to-l from-[#e0f2fe] via-[#38bdf8] to-[#a855f7] shadow-[0_0_38px_#38bdf8]">
          <div className="h-5 translate-y-4.5 rounded-full bg-white/95" />
        </div>
      </div>
      <div className="absolute left-[18%] top-1/2 -translate-y-1/2">
        <div className="w-36 h-36 rounded-full border-4 border-[#38bdf8] animate-shockwave" />
        <ParticleBurst color="#38bdf8" count={10} />
      </div>
    </>
  );
}

/**
 * Render all 18 bespoke Job Skill VFX (6 Jobs × 3 Skills each)
 */
function HeroSkillVfx({ vfx }: { vfx: ActiveSkillVfx }) {
  const [imgFailed, setImgFailed] = useState(false);
  const arcaneSigilUrl = useChromaKeyedCombatVfx('hero_arcane_sigil');
  const crossSlashUrl = useChromaKeyedCombatVfx('hero_cross_slash');
  const healBurstUrl = useChromaKeyedCombatVfx('heal');
  const shieldBreakUrl = useChromaKeyedCombatVfx('shield_break');
  const poisonVfxUrl = useChromaKeyedCombatVfx('status_poison');

  const targetSideClass = vfx.direction === 'right' ? 'right-[14%]' : 'left-[14%]';
  const allySideClass = vfx.direction === 'right' ? 'left-[6%]' : 'right-[6%]';
  const flipArrow = vfx.direction === 'left' ? '-scale-x-100' : '';
  const jobAccent = vfx.actorJobId ? JOBS[vfx.actorJobId].accentHex : '#facc15';
  const sid = vfx.skillId ?? '';

  // ==================== 1. WARRIOR ====================
  if (vfx.actorJobId === 'warrior') {
    if (sid === 'warrior_guard' || vfx.isSupport) {
      // 鋼鐵聖壁: HD-2D Emerald-Gold Bastion Sigil Dome over allies
      return (
        <div className={`absolute inset-y-4 ${allySideClass} w-[42%] flex items-center justify-center`}>
          <div className="relative w-60 h-60 sm:w-68 sm:h-68 animate-dome-sanctuary flex items-center justify-center">
            {arcaneSigilUrl && !imgFailed ? (
              <VfxSpriteImg
                src={arcaneSigilUrl}
                alt="鋼鐵聖壁防禦光陣"
                onError={() => setImgFailed(true)}
                className="w-60 h-60 sm:w-68 sm:h-68"
                style={{
                  filter:
                    'hue-rotate(-55deg) saturate(1.25) brightness(1.08) drop-shadow(0 0 26px rgba(52,211,153,0.9))',
                }}
              />
            ) : (
              <svg width="220" height="220" viewBox="0 0 220 220" fill="none">
                <polygon
                  points="110,16 178,44 206,110 178,176 110,204 42,176 14,110 42,44"
                  fill="rgba(52, 211, 153, 0.18)"
                  stroke="#34d399"
                  strokeWidth="4"
                />
                <polygon
                  points="110,36 162,58 184,110 162,162 110,184 58,162 36,110 58,58"
                  stroke="#fef08a"
                  strokeWidth="2.5"
                  strokeDasharray="10 6"
                />
              </svg>
            )}
            <div className="absolute inset-6 rounded-full border-4 border-[#34d399] animate-shockwave" />
            <ParticleBurst color="#34d399" count={10} />
          </div>
        </div>
      );
    }

    if (sid === 'warrior_ultimate' || vfx.isUltimate) {
      const customUlt = resolveVfxAsset('ult_warrior');
      if (customUlt && !imgFailed) {
        return (
          <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass}`}>
            <div className="animate-slash-sweep">
              <VfxSpriteImg
                src={customUlt}
                alt="誓約劍氣斬奧義特效"
                onError={() => setImgFailed(true)}
                className={`w-64 h-64 sm:w-80 sm:h-80 ${flipArrow}`}
                style={{ filter: 'drop-shadow(0 0 28px rgba(250,204,21,0.9))' }}
              />
            </div>
            <div className="absolute inset-6 rounded-full border-[5px] border-[#facc15] animate-shockwave" />
            <ParticleBurst color="#dc5b4b" count={12} />
          </div>
        );
      }
      // 誓約劍氣斬 fallback
      return (
        <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass}`}>
          <div
            className="absolute -top-28 left-1/2 w-24 h-80 animate-hd2d-cast-beam origin-bottom"
            style={{
              background: 'linear-gradient(90deg, transparent, #dc5b4bcc 30%, #fef9c3 50%, #dc5b4bcc 70%, transparent)',
              filter: 'drop-shadow(0 0 24px #facc15)',
            }}
          />
          {[-28, 22, 0].map((rot, idx) => (
            <div
              key={idx}
              className="absolute -inset-12 flex items-center justify-center animate-shadow-cut"
              style={{ '--slash-rot': `${rot}deg`, animationDelay: `${idx * 90}ms` } as CSSProperties}
            >
              <svg width="240" height="240" viewBox="0 0 240 240" fill="none">
                <path
                  d="M18 206 C76 114, 134 62, 222 18 C176 92, 126 146, 54 222 Z"
                  fill={idx === 2 ? '#fef08a' : '#f97316'}
                  opacity="0.95"
                />
              </svg>
            </div>
          ))}
          <div className="w-44 h-44 rounded-full border-[5px] border-[#facc15] animate-shockwave" />
          <ParticleBurst color="#dc5b4b" count={12} />
        </div>
      );
    }

    // 破甲斬: HD-2D Blazing Crimson-Gold Cross Cleave + Shield-Shatter Burst
    return (
      <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass}`}>
        <div className="relative flex items-center justify-center animate-slash-sweep">
          {crossSlashUrl && !imgFailed ? (
            <>
              <VfxSpriteImg
                src={crossSlashUrl}
                alt="破甲斬交叉重斬特效"
                onError={() => setImgFailed(true)}
                className={`w-56 h-56 sm:w-68 sm:h-68 ${flipArrow}`}
                style={{
                  filter:
                    'drop-shadow(0 0 26px rgba(249,115,22,0.92)) drop-shadow(0 0 14px rgba(250,204,21,0.85))',
                }}
              />
              {shieldBreakUrl && (
                <VfxSpriteImg
                  src={shieldBreakUrl}
                  alt="破甲碎裂光效"
                  className="absolute w-32 h-32 sm:w-40 sm:h-40 opacity-90"
                  style={{ filter: 'drop-shadow(0 0 18px rgba(250,204,21,0.9))' }}
                />
              )}
            </>
          ) : (
            <svg width="205" height="205" viewBox="0 0 205 205" fill="none">
              <path d="M24 176 C68 104, 118 62, 184 22 C142 82, 98 124, 48 184 Z" fill="#dc5b4b" />
              <path d="M22 36 C82 72, 128 116, 182 172 C122 138, 76 102, 16 58 Z" fill="#fef08a" opacity="0.95" />
            </svg>
          )}
        </div>
        <div className="absolute inset-4 rounded-full border-4 border-[#f97316] animate-shockwave" />
        <ParticleBurst color="#dc5b4b" count={10} />
      </div>
    );
  }

  // ==================== 2. SCHOLAR ====================
  if (vfx.actorJobId === 'scholar') {
    if (sid === 'scholar_haste' || vfx.isSupport) {
      // 星圖增幅陣: Rotating HD-2D Celestial Astrolabe Sigil over party
      return (
        <div className={`absolute inset-y-4 ${allySideClass} w-[42%] flex items-center justify-center`}>
          <div className="relative w-60 h-60 sm:w-68 sm:h-68 flex items-center justify-center">
            {arcaneSigilUrl && !imgFailed ? (
              <div className="absolute left-1/2 top-1/2 animate-hd2d-cast-sigil">
                <VfxSpriteImg
                  src={arcaneSigilUrl}
                  alt="星圖增幅陣法陣特效"
                  onError={() => setImgFailed(true)}
                  className="w-60 h-60 sm:w-68 sm:h-68"
                  style={{
                    filter:
                      'drop-shadow(0 0 28px rgba(56,189,248,0.92)) drop-shadow(0 0 14px rgba(250,204,21,0.75))',
                  }}
                />
              </div>
            ) : (
              <div
                className="absolute left-1/2 top-1/2 w-52 h-52 rounded-full border-2 border-dashed border-[#38bdf8] animate-hd2d-cast-sigil flex items-center justify-center"
                style={{ boxShadow: '0 0 28px #38bdf8, inset 0 0 24px rgba(56,189,248,0.4)' }}
              >
                <span className="block w-32 h-32 border-2 border-[#fef08a] rotate-45" />
              </div>
            )}
            <ParticleBurst color="#38bdf8" count={10} />
          </div>
        </div>
      );
    }

    if (sid === 'scholar_analyze') {
      // 洞察符彈: HD-2D Celestial Lock-On Reticle + Twin Piercing Star Bolts
      const scholarBolt = resolveVfxAsset('basic_scholar');
      return (
        <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass}`}>
          <div className="relative w-52 h-52 sm:w-60 sm:h-60 flex items-center justify-center">
            {arcaneSigilUrl && !imgFailed ? (
              <div className="absolute left-1/2 top-1/2 animate-hd2d-cast-sigil">
                <VfxSpriteImg
                  src={arcaneSigilUrl}
                  alt="洞察符彈星圖鎖定"
                  onError={() => setImgFailed(true)}
                  className="w-48 h-48 sm:w-56 sm:h-56"
                  style={{
                    filter:
                      'hue-rotate(-14deg) brightness(1.12) drop-shadow(0 0 24px rgba(56,189,248,0.92))',
                  }}
                />
              </div>
            ) : (
              <svg width="176" height="176" viewBox="0 0 176 176" fill="none" className="animate-hd2d-cast-sigil absolute left-1/2 top-1/2">
                <circle cx="88" cy="88" r="64" stroke="#38bdf8" strokeWidth="3" strokeDasharray="10 6" />
                <line x1="88" y1="8" x2="88" y2="168" stroke="#fef08a" strokeWidth="2.5" />
                <line x1="8" y1="88" x2="168" y2="88" stroke="#fef08a" strokeWidth="2.5" />
                <circle cx="88" cy="88" r="20" stroke="#e0f2fe" strokeWidth="3" />
              </svg>
            )}
            {scholarBolt && !imgFailed && (
              <>
                <VfxSpriteImg
                  src={scholarBolt}
                  alt="星辰符彈光箭"
                  className={`absolute -left-10 -top-4 w-28 h-20 animate-arrow-streak ${flipArrow}`}
                  style={{ filter: 'drop-shadow(0 0 16px rgba(56,189,248,0.95))' }}
                />
                <VfxSpriteImg
                  src={scholarBolt}
                  alt="星辰符彈副箭"
                  className={`absolute -left-6 bottom-2 w-24 h-16 animate-arrow-streak ${flipArrow}`}
                  style={{
                    animationDelay: '80ms',
                    filter: 'drop-shadow(0 0 16px rgba(250,204,21,0.9))',
                  }}
                />
              </>
            )}
            <div className="w-40 h-40 rounded-full border-4 border-[#38bdf8] animate-shockwave" />
            <ParticleBurst color="#4f9de8" count={10} />
          </div>
        </div>
      );
    }

    // 真理隕星 (Ultimate)
    const customScholarUlt = resolveVfxAsset('ult_scholar');
    if (customScholarUlt && !imgFailed) {
      return (
        <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass} ${flipArrow}`}>
          <div className="animate-meteor-drop">
            <VfxSpriteImg
              src={customScholarUlt}
              alt="真理隕星奧義特效"
              onError={() => setImgFailed(true)}
              className="w-64 h-64 sm:w-80 sm:h-80"
              style={{ filter: 'drop-shadow(0 0 28px rgba(56,189,248,0.9))' }}
            />
          </div>
          <div className="absolute inset-4 rounded-full border-[5px] border-[#38bdf8] animate-shockwave" />
          <ParticleBurst color="#38bdf8" count={12} />
        </div>
      );
    }
    return (
      <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass} ${flipArrow}`}>
        {[
          { x: -34, y: -28, delay: 0 },
          { x: 18, y: -12, delay: 110 },
          { x: -8, y: 18, delay: 220 },
        ].map((m, idx) => (
          <div
            key={idx}
            className="absolute w-44 h-44 animate-meteor-drop"
            style={{
              left: `${m.x}px`,
              top: `${m.y}px`,
              animationDelay: `${m.delay}ms`,
            }}
          >
            <svg width="176" height="176" viewBox="0 0 176 176" fill="none">
              <line x1="16" y1="16" x2="128" y2="128" stroke="#38bdf8" strokeWidth="16" strokeLinecap="round" opacity="0.85" />
              <line x1="26" y1="26" x2="128" y2="128" stroke="#fef08a" strokeWidth="7" strokeLinecap="round" />
              <circle cx="128" cy="128" r="32" fill="#38bdf8" opacity="0.58" />
              <circle cx="128" cy="128" r="15" fill="#ffffff" />
            </svg>
          </div>
        ))}
        <div className="w-48 h-48 rounded-full border-[5px] border-[#38bdf8] animate-shockwave" />
        <ParticleBurst color="#38bdf8" count={12} />
      </div>
    );
  }

  // ==================== 3. CLERIC ====================
  if (vfx.actorJobId === 'cleric') {
    if (sid === 'cleric_aegis') {
      const customClericUlt = resolveVfxAsset('ult_cleric');
      if (customClericUlt && !imgFailed) {
        return (
          <div className={`absolute inset-y-2 ${allySideClass} w-[48%] flex items-end justify-center`}>
            <div className="animate-dome-sanctuary">
              <VfxSpriteImg
                src={customClericUlt}
                alt="遙遠的聖城奧義特效"
                onError={() => setImgFailed(true)}
                className="w-72 h-64 sm:w-96 sm:h-72"
                style={{ filter: 'drop-shadow(0 0 32px rgba(250,204,21,0.88))' }}
              />
            </div>
            <div className="absolute inset-0">
              <ParticleBurst color="#facc15" count={12} />
            </div>
          </div>
        );
      }
      // 遙遠的聖城 fallback
      return (
        <div className={`absolute inset-y-2 ${allySideClass} w-[46%] flex items-end justify-center`}>
          <div className="absolute inset-x-0 bottom-0 h-60 rounded-t-full border-t-4 border-x-2 border-[#fde047] bg-gradient-to-t from-[#facc15]/28 via-[#fef08a]/16 to-transparent shadow-[0_0_50px_rgba(250,204,21,0.65)] animate-dome-sanctuary" />
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="mx-1.5 w-12 h-64 rounded-t-full bg-gradient-to-t from-[#facc15]/75 via-[#fef9c3]/55 to-transparent blur-[1px] animate-holy-pillar"
              style={{ animationDelay: `${i * 65}ms` }}
            />
          ))}
          <div className="absolute inset-0">
            <ParticleBurst color="#facc15" count={12} />
          </div>
        </div>
      );
    }

    if (sid === 'cleric_smite') {
      // 聖光裁決: Radiant HD-2D Golden Halo Sigil + Descending Holy Cross Lance Pillar
      const clericCross = resolveVfxAsset('basic_cleric');
      return (
        <div className={`absolute inset-y-0 ${targetSideClass} w-56 flex items-center justify-center`}>
          <div
            className="absolute inset-y-0 left-1/2 w-24 animate-hd2d-cast-beam origin-top"
            style={{
              background: 'linear-gradient(90deg, transparent, #e0b354cc 28%, #ffffff 50%, #e0b354cc 72%, transparent)',
              filter: 'drop-shadow(0 0 26px #facc15)',
            }}
          />
          {arcaneSigilUrl && !imgFailed && (
            <div className="absolute left-1/2 top-1/2 animate-hd2d-cast-sigil">
              <VfxSpriteImg
                src={arcaneSigilUrl}
                alt="聖光裁決神聖法環"
                onError={() => setImgFailed(true)}
                className="w-56 h-56 sm:w-64 sm:h-64"
                style={{
                  filter:
                    'hue-rotate(18deg) saturate(1.22) brightness(1.16) drop-shadow(0 0 28px rgba(250,204,21,0.95))',
                }}
              />
            </div>
          )}
          {clericCross && !imgFailed && (
            <div className="relative animate-abyss-obelisk-drop">
              <VfxSpriteImg
                src={clericCross}
                alt="聖光裁決聖槍"
                onError={() => setImgFailed(true)}
                className="w-40 h-40 sm:w-48 sm:h-48 rotate-90"
                style={{ filter: 'brightness(1.15) drop-shadow(0 0 26px rgba(254,240,138,0.95))' }}
              />
            </div>
          )}
          <div className="absolute w-44 h-44 rounded-full border-4 border-[#fde047] animate-shockwave" />
          <ParticleBurst color="#e0b354" count={12} />
        </div>
      );
    }

    // 恩典治癒: Lush HD-2D Pixel Heal Blessing Burst + Warm Sanctuary Halo over allies
    return (
      <div className={`absolute inset-y-4 ${allySideClass} w-[44%] flex items-center justify-center`}>
        {healBurstUrl && !imgFailed ? (
          <div className="relative flex items-center justify-center w-64 h-64">
            {arcaneSigilUrl && (
              <div className="absolute left-1/2 top-1/2 animate-hd2d-cast-sigil opacity-80">
                <VfxSpriteImg
                  src={arcaneSigilUrl}
                  alt="恩典治癒祝福光陣"
                  className="w-56 h-56 sm:w-64 sm:h-64"
                  style={{
                    filter:
                      'hue-rotate(-48deg) saturate(1.15) brightness(1.15) drop-shadow(0 0 22px rgba(52,211,153,0.8))',
                  }}
                />
              </div>
            )}
            <div className="animate-holy-pillar">
              <VfxSpriteImg
                src={healBurstUrl}
                alt="恩典治癒聖光粒子"
                onError={() => setImgFailed(true)}
                className="w-56 h-56 sm:w-64 sm:h-64"
                style={{
                  filter:
                    'drop-shadow(0 0 26px rgba(52,211,153,0.92)) drop-shadow(0 0 14px rgba(254,240,138,0.85))',
                }}
              />
            </div>
            <ParticleBurst color="#34d399" count={10} />
          </div>
        ) : (
          <>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="w-16 h-56 rounded-t-full bg-gradient-to-t from-[#34d399]/65 via-[#fef08a]/45 to-transparent blur-[2px] animate-holy-pillar"
                style={{ animationDelay: `${i * 80}ms` }}
              />
            ))}
            <div className="absolute inset-0">
              <ParticleBurst color="#34d399" count={10} />
            </div>
          </>
        )}
      </div>
    );
  }

  // ==================== 4. HUNTER ====================
  if (vfx.actorJobId === 'hunter') {
    const hunterArrow = resolveVfxAsset('basic_hunter');

    if (sid === 'hunter_rain' || vfx.isUltimate) {
      const customHunterUlt = resolveVfxAsset('ult_hunter');
      if (customHunterUlt && !imgFailed) {
        return (
          <div className={`absolute inset-y-0 ${targetSideClass} w-72 flex items-center justify-center ${flipArrow}`}>
            <div className="animate-meteor-drop">
              <VfxSpriteImg
                src={customHunterUlt}
                alt="星雨五連箭奧義特效"
                onError={() => setImgFailed(true)}
                className="w-64 h-64 sm:w-80 sm:h-80"
                style={{ filter: 'drop-shadow(0 0 26px rgba(52,211,153,0.88))' }}
              />
            </div>
            <div className="absolute w-44 h-44 rounded-full border-4 border-[#34d399] animate-shockwave" />
            <ParticleBurst color="#3fb984" count={12} />
          </div>
        );
      }
      // 星雨五連箭 fallback
      return (
        <div className={`absolute inset-y-0 ${targetSideClass} w-64 flex items-center justify-center ${flipArrow}`}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="absolute h-1.5 w-36 rounded-full bg-gradient-to-r from-transparent via-[#3fb984] to-[#fef08a] shadow-[0_0_16px_#34d399] animate-arrow-rain"
              style={{
                left: `${(i % 4) * 28}px`,
                top: `${18 + (i % 3) * 20}%`,
                animationDelay: `${i * 55}ms`,
              }}
            />
          ))}
          <div className="w-44 h-44 rounded-full border-4 border-[#34d399] animate-shockwave" />
          <ParticleBurst color="#3fb984" count={12} />
        </div>
      );
    }

    if (sid === 'hunter_snare') {
      // 縛影狙擊: Piercing HD-2D Emerald Pixel Arrow + Emerald Binding Sigil Lock-On
      return (
        <>
          <div className={`absolute inset-0 flex items-center justify-center ${flipArrow}`}>
            {hunterArrow && !imgFailed ? (
              <VfxSpriteImg
                src={hunterArrow}
                alt="縛影狙擊貫穿箭"
                onError={() => setImgFailed(true)}
                className="w-56 h-24 sm:w-68 sm:h-28 animate-arrow-streak"
                style={{
                  filter:
                    'brightness(1.12) drop-shadow(0 0 22px rgba(52,211,153,0.95)) drop-shadow(0 0 10px rgba(254,240,138,0.85))',
                }}
              />
            ) : (
              <div className="h-2.5 w-60 rounded-full bg-gradient-to-r from-transparent via-[#34d399] to-[#fef08a] shadow-[0_0_24px_#34d399] animate-arrow-streak" />
            )}
          </div>
          <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass}`}>
            <div className="relative w-48 h-48 flex items-center justify-center">
              {arcaneSigilUrl && !imgFailed ? (
                <div className="absolute left-1/2 top-1/2 animate-hd2d-cast-sigil">
                  <VfxSpriteImg
                    src={arcaneSigilUrl}
                    alt="縛影狙擊束縛法陣"
                    onError={() => setImgFailed(true)}
                    className="w-44 h-44 sm:w-52 sm:h-52"
                    style={{
                      filter:
                        'hue-rotate(-72deg) saturate(1.32) brightness(1.06) drop-shadow(0 0 22px rgba(52,211,153,0.9))',
                    }}
                  />
                </div>
              ) : (
                <div className="w-36 h-36 rounded-full border-4 border-dashed border-[#34d399] animate-hd2d-cast-sigil" />
              )}
              <div className="w-36 h-36 rounded-full border-4 border-[#34d399] animate-shockwave" />
              <ParticleBurst color="#3fb984" count={10} />
            </div>
          </div>
        </>
      );
    }

    // 疾風三連矢: Three Staggered Crisp HD-2D Emerald Pixel Arrows streaking across stage
    return (
      <>
        <div className={`absolute inset-0 flex flex-col justify-center items-center gap-3 ${flipArrow}`}>
          {[0, 1, 2].map((i) =>
            hunterArrow && !imgFailed ? (
              <VfxSpriteImg
                key={i}
                src={hunterArrow}
                alt={`疾風三連矢第 ${i + 1} 箭`}
                onError={() => setImgFailed(true)}
                className="w-44 h-16 sm:w-56 sm:h-20 animate-arrow-streak"
                style={{
                  animationDelay: `${i * 75}ms`,
                  filter:
                    'drop-shadow(0 0 18px rgba(52,211,153,0.92)) drop-shadow(0 0 8px rgba(254,240,138,0.8))',
                }}
              />
            ) : (
              <div
                key={i}
                className="h-2 w-48 rounded-full bg-gradient-to-r from-transparent via-[#34d399] to-[#fef08a] shadow-[0_0_18px_#34d399] animate-arrow-streak"
                style={{ animationDelay: `${i * 75}ms` }}
              />
            ),
          )}
        </div>
        <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass}`}>
          <div className="w-36 h-36 rounded-full border-4 border-[#34d399] animate-shockwave" />
          <ParticleBurst color="#3fb984" count={10} />
        </div>
      </>
    );
  }

  // ==================== 5. THIEF ====================
  if (vfx.actorJobId === 'thief') {
    const thiefDagger = resolveVfxAsset('basic_thief');

    if (sid === 'thief_phantom' || vfx.isUltimate) {
      const customThiefUlt = resolveVfxAsset('ult_thief');
      if (customThiefUlt && !imgFailed) {
        return (
          <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass}`}>
            <div className="animate-slash-sweep">
              <VfxSpriteImg
                src={customThiefUlt}
                alt="幻影四連斬奧義特效"
                onError={() => setImgFailed(true)}
                className={`w-64 h-64 sm:w-76 sm:h-76 ${flipArrow}`}
                style={{ filter: 'drop-shadow(0 0 26px rgba(192,132,252,0.9))' }}
              />
            </div>
            <div className="absolute inset-6 rounded-full border-4 border-[#c084fc] animate-shockwave" />
            <ParticleBurst color="#a371f7" count={12} />
          </div>
        );
      }
      // 幻影四連斬 fallback
      return (
        <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass}`}>
          {[-42, 34, -14, 62].map((rot, idx) => (
            <div
              key={idx}
              className="absolute -inset-12 flex items-center justify-center animate-shadow-cut"
              style={{ '--slash-rot': `${rot}deg`, animationDelay: `${idx * 75}ms` } as CSSProperties}
            >
              <svg width="220" height="220" viewBox="0 0 220 220" fill="none">
                <path
                  d="M22 184 C74 114, 126 70, 202 26 C158 92, 114 136, 46 198 Z"
                  fill={idx % 2 === 0 ? '#a855f7' : '#f0abfc'}
                />
              </svg>
            </div>
          ))}
          <div className="w-40 h-40 rounded-full border-4 border-[#c084fc] animate-shockwave" />
          <ParticleBurst color="#a371f7" count={12} />
        </div>
      );
    }

    if (sid === 'thief_pilfer') {
      // 破甲毒刃: HD-2D Venom-Violet Cross Slash + Poison Orb Burst
      return (
        <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass}`}>
          <div className="relative flex items-center justify-center animate-slash-sweep">
            {crossSlashUrl && !imgFailed ? (
              <>
                <VfxSpriteImg
                  src={crossSlashUrl}
                  alt="破甲毒刃毒液斬擊"
                  onError={() => setImgFailed(true)}
                  className={`w-56 h-56 sm:w-64 sm:h-64 ${flipArrow}`}
                  style={{
                    filter:
                      'hue-rotate(255deg) saturate(1.38) drop-shadow(0 0 24px rgba(168,85,247,0.92)) drop-shadow(0 0 14px rgba(74,222,128,0.85))',
                  }}
                />
                {poisonVfxUrl && (
                  <VfxSpriteImg
                    src={poisonVfxUrl}
                    alt="毒霧爆裂特效"
                    className="absolute -top-2 -right-2 w-24 h-24 sm:w-28 sm:h-28 animate-bounce"
                    style={{ filter: 'drop-shadow(0 0 16px rgba(74,222,128,0.9))' }}
                  />
                )}
              </>
            ) : (
              <svg width="190" height="190" viewBox="0 0 190 190" fill="none">
                <path d="M26 158 C68 94, 112 58, 168 24 C132 76, 94 114, 48 168 Z" fill="#a855f7" />
                <path d="M22 42 C76 74, 118 112, 166 156 C112 128, 72 96, 18 64 Z" fill="#4ade80" opacity="0.92" />
              </svg>
            )}
          </div>
          <div className="absolute inset-2 rounded-full border-4 border-[#a855f7] shadow-[0_0_24px_#4ade80] animate-shockwave" />
          <ParticleBurst color="#a371f7" count={10} goldMix={false} />
        </div>
      );
    }

    // 影刃奇襲: HD-2D Neon-Violet Shadow Cross Slash + Crisscrossing Shadow Daggers
    return (
      <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass}`}>
        <div className="relative flex items-center justify-center animate-slash-sweep">
          {crossSlashUrl && !imgFailed ? (
            <>
              <VfxSpriteImg
                src={crossSlashUrl}
                alt="影刃奇襲暗影斬擊"
                onError={() => setImgFailed(true)}
                className={`w-52 h-52 sm:w-60 sm:h-60 ${flipArrow}`}
                style={{
                  filter:
                    'hue-rotate(232deg) saturate(1.3) brightness(1.06) drop-shadow(0 0 24px rgba(192,132,252,0.92))',
                }}
              />
              {thiefDagger && (
                <>
                  <VfxSpriteImg
                    src={thiefDagger}
                    alt="暗影飛刃"
                    className={`absolute -left-6 -top-4 w-28 h-20 -rotate-18 ${flipArrow}`}
                    style={{ filter: 'drop-shadow(0 0 14px rgba(240,171,252,0.95))' }}
                  />
                  <VfxSpriteImg
                    src={thiefDagger}
                    alt="暗影雙刃"
                    className={`absolute -right-4 bottom-0 w-24 h-16 rotate-18 ${flipArrow}`}
                    style={{ filter: 'drop-shadow(0 0 14px rgba(168,85,247,0.95))' }}
                  />
                </>
              )}
            </>
          ) : (
            <svg width="175" height="175" viewBox="0 0 175 175" fill="none">
              <path d="M26 144 C64 88, 102 54, 154 24 C122 72, 86 106, 44 156 Z" fill="#c084fc" />
              <path d="M40 158 C78 102, 116 68, 168 38 C136 86, 100 120, 58 170 Z" fill="#f5d0fe" opacity="0.9" />
            </svg>
          )}
        </div>
        <div className="absolute inset-4 rounded-full border-4 border-[#c084fc] animate-shockwave" />
        <ParticleBurst color="#a371f7" count={10} />
      </div>
    );
  }

  // ==================== 6. BARD ====================
  if (vfx.actorJobId === 'bard') {
    const bardNotes = resolveVfxAsset('basic_bard');

    if (sid === 'bard_finale' || vfx.isUltimate) {
      const customBardUlt = resolveVfxAsset('ult_bard');
      if (customBardUlt && !imgFailed) {
        return (
          <>
            <div className={`absolute inset-0 flex items-center justify-center ${flipArrow}`}>
              <div className="animate-music-wave">
                <VfxSpriteImg
                  src={customBardUlt}
                  alt="歌唱永不停奧義特效"
                  onError={() => setImgFailed(true)}
                  className="w-[340px] sm:w-[460px] max-h-[240px]"
                  style={{ filter: 'drop-shadow(0 0 26px rgba(236,127,169,0.88))' }}
                />
              </div>
            </div>
            <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass}`}>
              <div className="w-44 h-44 rounded-full border-[5px] border-[#ec7fa9] animate-shockwave" />
              <ParticleBurst color="#ec7fa9" count={12} />
            </div>
          </>
        );
      }
      // 歌唱永不停 fallback
      return (
        <>
          <div className={`absolute inset-0 flex items-center justify-center ${flipArrow}`}>
            {['♪', '♫', '♬', '♪', '♫'].map((sym, i) => (
              <span
                key={i}
                className="absolute text-3xl sm:text-4xl font-black animate-music-wave drop-shadow-[0_0_16px_#ec7fa9]"
                style={{
                  color: i % 2 === 0 ? '#f9a8d4' : '#fef08a',
                  top: `${26 + i * 11}%`,
                  animationDelay: `${i * 75}ms`,
                }}
              >
                {sym}
              </span>
            ))}
          </div>
          <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass}`}>
            <div className="w-44 h-44 rounded-full border-[5px] border-[#ec7fa9] animate-shockwave" />
            <div
              className="absolute inset-4 rounded-full border-4 border-[#fef08a] animate-shockwave"
              style={{ animationDelay: '120ms' }}
            />
            <ParticleBurst color="#ec7fa9" count={12} />
          </div>
        </>
      );
    }

    // 讚美詩 / 普天頌讚: HD-2D Rose-Gold Resonance Halo + Dancing Pixel Musical Notes over allies
    return (
      <div className={`absolute inset-y-4 ${allySideClass} w-[46%] flex items-center justify-center`}>
        <div className="relative w-64 h-64 flex items-center justify-center">
          {arcaneSigilUrl && !imgFailed ? (
            <div className="absolute left-1/2 top-1/2 animate-hd2d-cast-sigil">
              <VfxSpriteImg
                src={arcaneSigilUrl}
                alt="頌讚共鳴聖環特效"
                onError={() => setImgFailed(true)}
                className="w-60 h-60 sm:w-68 sm:h-68"
                style={{
                  filter:
                    'hue-rotate(118deg) saturate(1.3) brightness(1.08) drop-shadow(0 0 26px rgba(236,127,169,0.92))',
                }}
              />
            </div>
          ) : null}
          {bardNotes && !imgFailed ? (
            <div className="relative flex items-center justify-around w-full">
              {[0, 1, 2].map((i) => (
                <VfxSpriteImg
                  key={i}
                  src={bardNotes}
                  alt={`頌讚光音符 ${i + 1}`}
                  onError={() => setImgFailed(true)}
                  className="w-24 h-24 sm:w-28 sm:h-28 animate-holy-pillar"
                  style={{
                    animationDelay: `${i * 80}ms`,
                    filter:
                      'drop-shadow(0 0 18px rgba(236,127,169,0.95)) drop-shadow(0 0 10px rgba(254,240,138,0.85))',
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="relative flex items-center justify-around w-full">
              {['♪', '♫', '♬', '✦'].map((sym, i) => (
                <div
                  key={i}
                  className="text-3xl font-black animate-holy-pillar drop-shadow-[0_0_16px_#ec7fa9]"
                  style={{
                    color: i % 2 === 0 ? '#f9a8d4' : '#fef08a',
                    animationDelay: `${i * 75}ms`,
                  }}
                >
                  {sym}
                </div>
              ))}
            </div>
          )}
          <div className="absolute inset-0">
            <ParticleBurst color="#ec7fa9" count={12} />
          </div>
        </div>
      </div>
    );
  }

  // Fallback slash
  return (
    <div className={`absolute top-1/2 -translate-y-1/2 ${targetSideClass}`}>
      <div className="w-36 h-36 rounded-full border-4 animate-shockwave" style={{ borderColor: jobAccent }} />
      <ParticleBurst color={jobAccent} count={8} />
    </div>
  );
}

export function BattleStageVfx({
  stageId,
  paused,
  hasTopHud = false,
  wordVfxList,
  skillVfx,
  skillImpactReady = true,
}: BattleStageVfxProps) {
  const [starburstFailed, setStarburstFailed] = useState(false);
  const wordStarburstUrl = useChromaKeyedCombatVfx('word_starburst');

  useEffect(() => {
    preloadVfxAssets();
    preloadChromaKeyedCombatVfx();
  }, []);

  const moteColor =
    stageId === 'ancient_forest'
      ? 'bg-[#bef264] shadow-[0_0_10px_#84cc16]'
      : stageId === 'ember_ruins'
        ? 'bg-[#fb923c] shadow-[0_0_10px_#f97316]'
        : 'bg-[#7dd3fc] shadow-[0_0_10px_#38bdf8]';

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
      {/* Ambient HD-2D Drifting Motes / Embers / Fireflies */}
      {!paused &&
        AMBIENT_PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className={`absolute rounded-full animate-dust ${moteColor}`}
            style={{
              left: p.left,
              bottom: p.bottom,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDelay: p.delay,
            }}
          />
        ))}

      {/* Flying Job-Specific Basic Attack Weapon/Spell + Luminous Particle Beam + Word-Rune Projectiles */}
      {wordVfxList.map((orb) => {
        const jobAccent = orb.actorJobId ? JOBS[orb.actorJobId].accentHex : '#34d399';
        const isPowered =
          orb.isBible || orb.triggeredBreak || orb.isCrit || orb.hitWeakness || orb.isIdiom || orb.wordLength >= 3;
        const isMega = orb.isBible || orb.triggeredBreak || orb.isCrit;

        const beamColor = orb.isBible
          ? '#fde047'
          : orb.triggeredBreak || orb.isCrit
            ? '#facc15'
            : orb.hitWeakness
              ? '#fb923c'
              : orb.isIdiom
                ? '#38bdf8'
                : jobAccent;
        const beamSecondary = orb.isBible
          ? '#fffbeb'
          : orb.triggeredBreak || orb.isCrit
            ? '#f97316'
            : orb.hitWeakness
              ? '#fde047'
              : orb.isIdiom
                ? '#818cf8'
                : '#a7f3d0';

        const orbStyle = orb.hitWeakness
          ? 'bg-gradient-to-r from-[#fef08a] via-[#facc15] to-[#f97316] text-[#11131a] shadow-[0_0_24px_rgba(250,204,21,0.9)] border-[#fef9c3]'
          : orb.isBible
            ? 'bg-gradient-to-r from-[#fef3c7] via-[#e0b354] to-[#b45309] text-[#11131a] shadow-[0_0_20px_rgba(224,179,84,0.85)] border-[#fde68a]'
            : orb.isIdiom
              ? 'bg-gradient-to-r from-[#bae6fd] via-[#38bdf8] to-[#2563eb] text-[#0b1120] shadow-[0_0_20px_rgba(56,189,248,0.85)] border-[#e0f2fe]'
              : 'bg-gradient-to-r from-[#a7f3d0] via-[#34d399] to-[#059669] text-[#052e16] shadow-[0_0_18px_rgba(52,211,153,0.8)] border-[#d1fae5]';

        const ghostClass =
          orb.direction === 'right' ? 'animate-word-afterimage-right' : 'animate-word-afterimage-left';
        const beamAnimClass =
          orb.direction === 'right' ? 'animate-word-beam-right' : 'animate-word-beam-left';
        const sparkAnimClass =
          orb.direction === 'right' ? 'animate-word-beam-spark-right' : 'animate-word-beam-spark-left';
        const beamHeightClass = isMega ? 'h-9 sm:h-11' : isPowered ? 'h-6 sm:h-8' : 'h-4 sm:h-5';
        const coreHeightClass = isMega ? 'h-3.5 sm:h-4' : isPowered ? 'h-2.5 sm:h-3' : 'h-1.5 sm:h-2';
        const sparkCount = isMega ? 14 : isPowered ? 10 : 7;

        const ghostEchoes = isMega
          ? [
              { delay: '40ms', opacity: 0.65, blur: '1px' },
              { delay: '88ms', opacity: 0.44, blur: '2px' },
              { delay: '136ms', opacity: 0.26, blur: '3px' },
            ]
          : [
              { delay: '46ms', opacity: 0.48, blur: '1px' },
              { delay: '96ms', opacity: 0.25, blur: '2px' },
            ];

        return (
          <div
            key={orb.id}
            className="absolute inset-0 flex items-center justify-center"
          >
            {/* 1. HD-2D Hero Muzzle Convergence Flare at Launch Origin */}
            <div
              aria-hidden="true"
              className={`absolute top-1/2 ${
                orb.direction === 'right' ? 'left-[18%]' : 'right-[18%]'
              }`}
            >
              {wordStarburstUrl && !starburstFailed ? (
                <VfxSpriteImg
                  src={wordStarburstUrl}
                  alt="拼字發射光爆特效"
                  onError={() => setStarburstFailed(true)}
                  className={`animate-word-launch-flare ${
                    isMega ? 'w-32 h-32 sm:w-36 sm:h-36' : 'w-24 h-24 sm:w-28 sm:h-28'
                  }`}
                  style={{
                    filter: `brightness(1.08) drop-shadow(0 0 18px ${beamColor})`,
                  }}
                />
              ) : (
                <svg
                  width={isMega ? 120 : 88}
                  height={isMega ? 120 : 88}
                  viewBox="0 0 100 100"
                  fill="none"
                  className="animate-word-launch-flare"
                  style={{ filter: `drop-shadow(0 0 18px ${beamColor})` }}
                >
                  <circle cx="50" cy="50" r="34" stroke={beamColor} strokeWidth="3" strokeDasharray="10 6" opacity="0.88" />
                  <polygon
                    points="50,6 58,42 94,50 58,58 50,94 42,58 6,50 42,42"
                    fill="#ffffff"
                    opacity="0.92"
                  />
                  <circle cx="50" cy="50" r="14" fill={beamSecondary} opacity="0.9" />
                </svg>
              )}
            </div>

            {/* 2. High-Velocity Luminous Particle Beam Corridor (Caster -> Target) */}
            <div
              aria-hidden="true"
              className="absolute left-[18%] right-[18%] top-1/2 -translate-y-1/2 flex items-center pointer-events-none"
            >
              <div className={`relative w-full ${beamHeightClass} flex items-center ${beamAnimClass}`}>
                {/* Outer Radiant Plasma Aura */}
                <div
                  className="absolute inset-0 rounded-full"
                  style={{
                    background:
                      orb.direction === 'right'
                        ? `linear-gradient(90deg, ${beamColor}30 0%, ${beamColor}cc 38%, ${beamSecondary}f2 78%, #ffffff 100%)`
                        : `linear-gradient(270deg, ${beamColor}30 0%, ${beamColor}cc 38%, ${beamSecondary}f2 78%, #ffffff 100%)`,
                    boxShadow: `0 0 ${isMega ? 34 : 22}px ${beamColor}, 0 0 ${isMega ? 18 : 10}px ${beamSecondary}`,
                  }}
                />
                {/* Incandescent White-Hot Inner Core */}
                <div
                  className={`relative w-full ${coreHeightClass} rounded-full`}
                  style={{
                    background:
                      orb.direction === 'right'
                        ? `linear-gradient(90deg, transparent 0%, #ffffffdd 28%, #ffffff 92%, ${beamSecondary} 100%)`
                        : `linear-gradient(270deg, transparent 0%, #ffffffdd 28%, #ffffff 92%, ${beamSecondary} 100%)`,
                  }}
                />
                {/* Twin Animated SVG Energy Helix Ribbons twisting along the beam */}
                <svg
                  className="absolute -inset-y-5 inset-x-0 w-full h-[calc(100%+2.5rem)] overflow-visible"
                  viewBox="0 0 400 80"
                  preserveAspectRatio="none"
                >
                  <path
                    d={
                      orb.direction === 'right'
                        ? 'M 0 40 Q 50 10 100 40 T 200 40 T 300 40 T 400 40'
                        : 'M 400 40 Q 350 10 300 40 T 200 40 T 100 40 T 0 40'
                    }
                    fill="none"
                    stroke={beamColor}
                    strokeWidth={isMega ? '4' : '2.8'}
                    strokeDasharray="120 260"
                    className="animate-word-beam-helix"
                    style={{ filter: `drop-shadow(0 0 8px ${beamColor})` }}
                  />
                  <path
                    d={
                      orb.direction === 'right'
                        ? 'M 0 40 Q 50 70 100 40 T 200 40 T 300 40 T 400 40'
                        : 'M 400 40 Q 350 70 300 40 T 200 40 T 100 40 T 0 40'
                    }
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth={isMega ? '2.8' : '2'}
                    strokeDasharray="90 290"
                    className="animate-word-beam-helix"
                    style={{ animationDelay: '45ms', opacity: 0.9 }}
                  />
                </svg>
              </div>
            </div>

            {/* 3. High-Speed Trailing Star-Sparks Streaking Down the Beam */}
            <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center pointer-events-none">
              {WORD_BEAM_SPARKS.slice(0, sparkCount).map((sp, sIdx) => (
                <span
                  key={`bspark_${sIdx}`}
                  className={`absolute rounded-full ${sparkAnimClass}`}
                  style={
                    {
                      width: `${isMega ? sp.w + 8 : sp.w}px`,
                      height: `${isMega ? sp.h + 1 : sp.h}px`,
                      animationDelay: sp.delay,
                      '--spark-y': sp.y,
                      background:
                        sIdx % 3 === 0
                          ? '#ffffff'
                          : sIdx % 2 === 0
                            ? beamColor
                            : beamSecondary,
                      boxShadow: `0 0 12px ${beamColor}`,
                    } as CSSProperties
                  }
                />
              ))}
            </div>

            {/* 4. Staggered Translucent Projectile Ghost Afterimages */}
            {ghostEchoes.map((g, gIdx) => (
              <div
                key={`ghost_${gIdx}`}
                aria-hidden="true"
                className={`absolute flex items-center gap-1.5 ${ghostClass} ${
                  orb.direction === 'left' ? 'flex-row-reverse' : ''
                }`}
                style={
                  {
                    animationDelay: g.delay,
                    '--ghost-opacity': g.opacity,
                    filter: `blur(${g.blur}) drop-shadow(0 0 14px ${beamColor})`,
                  } as CSSProperties
                }
              >
                <div
                  className="h-5 w-20 sm:w-28 rounded-full"
                  style={{
                    background:
                      orb.direction === 'right'
                        ? `linear-gradient(90deg, transparent 0%, ${beamColor}aa 65%, #ffffff 100%)`
                        : `linear-gradient(270deg, transparent 0%, ${beamColor}aa 65%, #ffffff 100%)`,
                  }}
                />
                <div className="opacity-70">
                  <BasicAttackProjectile jobId={orb.actorJobId} direction={orb.direction} />
                </div>
              </div>
            ))}

            {/* 5. Flying Word Emblem Riding the Particle Beam Head */}
            <div
              className={`relative z-10 flex items-center gap-1.5 ${
                orb.direction === 'right' ? 'animate-word-orb-right' : 'animate-word-orb-left flex-row-reverse'
              }`}
            >
              <div
                className={`px-3 py-1 rounded-full border-2 font-display font-black text-sm tracking-wider whitespace-nowrap ${orbStyle}`}
              >
                【{orb.word}】
              </div>
              <BasicAttackProjectile jobId={orb.actorJobId} direction={orb.direction} />
            </div>

            {/* Unique Golden Holy Light Spectacle on Verified Bible Words */}
            {orb.isBible && (
              <BibleHolyLightVfx
                orb={orb}
                hasTopHud={hasTopHud}
                showBanner={!skillVfx}
              />
            )}

            {/* Brief Luminous Impact Screen Flash on Critical / Weakness / Idiom / Break Word Hits */}
            {(orb.isCrit || orb.hitWeakness || orb.triggeredBreak || orb.isIdiom) && !orb.isBible && (
              <div
                aria-hidden="true"
                className="absolute inset-0 animate-vfx-crit-flash"
                style={{
                  background:
                    orb.isCrit || orb.triggeredBreak
                      ? 'radial-gradient(circle at 78% 50%, rgba(254,240,138,0.52), rgba(239,68,68,0.16) 48%, transparent 78%)'
                      : orb.hitWeakness
                        ? 'radial-gradient(circle at 78% 50%, rgba(251,146,60,0.42), rgba(250,204,21,0.14) 48%, transparent 78%)'
                        : 'radial-gradient(circle at 78% 50%, rgba(56,189,248,0.34), rgba(99,102,241,0.1) 48%, transparent 78%)',
                }}
              />
            )}

            {/* 6. Target Impact 8-Point Starburst + Dual Shockwaves + Pixel Hit Spark Burst */}
            <div
              className={`absolute top-1/2 -translate-y-1/2 ${
                orb.direction === 'right' ? 'right-[18%]' : 'left-[18%]'
              }`}
            >
              {/* Crisp HD-2D 8-Point Radial Impact Starlight Flare */}
              {wordStarburstUrl && !starburstFailed ? (
                <VfxSpriteImg
                  src={wordStarburstUrl}
                  alt="拼字命中星芒特效"
                  onError={() => setStarburstFailed(true)}
                  className={`absolute left-1/2 top-1/2 animate-word-impact-starburst ${
                    isMega
                      ? 'w-48 h-48 sm:w-56 sm:h-56'
                      : isPowered
                        ? 'w-36 h-36 sm:w-44 sm:h-44'
                        : 'w-28 h-28 sm:w-36 sm:h-36'
                  }`}
                  style={{
                    animationDelay: '70ms',
                    filter: orb.isIdiom && !orb.isBible && !orb.isCrit
                      ? `hue-rotate(155deg) saturate(1.2) drop-shadow(0 0 22px ${beamColor})`
                      : `brightness(1.06) drop-shadow(0 0 24px ${beamColor})`,
                  }}
                />
              ) : (
                <svg
                  width={isMega ? 196 : isPowered ? 156 : 124}
                  height={isMega ? 196 : isPowered ? 156 : 124}
                  viewBox="0 0 140 140"
                  fill="none"
                  className="absolute left-1/2 top-1/2 animate-word-impact-starburst"
                  style={{
                    animationDelay: '70ms',
                    filter: `drop-shadow(0 0 22px ${beamColor})`,
                  }}
                >
                  <polygon
                    points="70,4 78,56 136,70 78,84 70,136 62,84 4,70 62,56"
                    fill={beamColor}
                    opacity="0.88"
                  />
                  <polygon
                    points="70,22 76,60 118,70 76,80 70,118 64,80 22,70 64,60"
                    fill="#ffffff"
                    opacity="0.95"
                  />
                  <polygon
                    points="24,24 64,60 116,24 80,64 116,116 76,80 24,116 60,76"
                    fill={beamSecondary}
                    opacity="0.65"
                  />
                </svg>
              )}

              <div
                className={`absolute left-1/2 top-1/2 ${
                  orb.isCrit || orb.isBible || orb.triggeredBreak
                    ? 'w-36 h-36 sm:w-44 sm:h-44 animate-vfx-hit-crit'
                    : isPowered
                      ? 'w-28 h-28 sm:w-34 sm:h-34 animate-vfx-hit-normal'
                      : 'w-24 h-24 sm:w-30 sm:h-30 animate-vfx-hit-normal'
                }`}
              >
                <ChromaCombatVfxImg
                  assetKey={orb.isCrit || orb.isBible || orb.triggeredBreak ? 'hit_crit' : 'hit_normal'}
                  className="w-full h-full"
                  style={{
                    filter:
                      orb.isCrit || orb.isBible || orb.triggeredBreak
                        ? 'drop-shadow(0 0 26px rgba(250,204,21,0.98))'
                        : `drop-shadow(0 0 14px ${beamColor})`,
                  }}
                />
              </div>

              {/* Primary + Staggered Echo Shockwave Rings */}
              <div
                className={`rounded-full animate-shockwave ${
                  isMega
                    ? 'w-40 h-40 border-4'
                    : isPowered
                      ? 'w-32 h-32 border-[3px]'
                      : 'w-24 h-24 border-2'
                }`}
                style={{
                  borderColor: beamColor,
                  boxShadow: `0 0 26px ${beamColor}`,
                }}
              />
              <div
                className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full animate-shockwave ${
                  isMega ? 'w-32 h-32 border-2' : 'w-20 h-20 border-2'
                }`}
                style={{
                  animationDelay: '85ms',
                  borderColor: '#ffffff',
                }}
              />

              <ParticleBurst
                color={beamColor}
                count={isMega ? 16 : isPowered ? 12 : 9}
              />
            </div>
          </div>
        );
      })}

      {/* Active Job Skill & Boss Counterattack VFX (3-beat: Charge -> Hit-Stop Impact -> Aftershock) */}
      {skillVfx && (
        <div key={skillVfx.id} className="absolute inset-0">
          {/* Cinematic Spotlight Vignette & Slim Letterbox Bars on Hero Ultimates & Boss Heavy / Phase 2 Strikes */}
          {skillVfx.isHeavy && (
            <>
              <div
                aria-hidden="true"
                className="absolute inset-0 animate-ultimate-vignette"
                style={{
                  background: skillVfx.actorIsMonster
                    ? 'radial-gradient(ellipse at center, rgba(15,6,12,0.18) 28%, rgba(45,6,18,0.72) 100%)'
                    : 'radial-gradient(ellipse at center, rgba(12,16,28,0.14) 30%, rgba(7,10,20,0.68) 100%)',
                }}
              />
              <div
                aria-hidden="true"
                className={`absolute inset-x-0 top-0 h-3.5 sm:h-4.5 z-20 animate-ultimate-letterbox-top border-b ${
                  skillVfx.actorIsMonster
                    ? 'bg-[#120409] border-[#fb7185]/45'
                    : 'bg-[#070a12] border-[#facc15]/45'
                }`}
              />
              <div
                aria-hidden="true"
                className={`absolute inset-x-0 bottom-0 h-3.5 sm:h-4.5 z-20 animate-ultimate-letterbox-bottom border-t ${
                  skillVfx.actorIsMonster
                    ? 'bg-[#120409] border-[#fb7185]/45'
                    : 'bg-[#070a12] border-[#facc15]/45'
                }`}
              />
            </>
          )}

          {/* Beat 1: Caster Anticipation Charge-Up Sigil before impact snaps */}
          {!skillImpactReady && (
            <div
              aria-hidden="true"
              className={`absolute top-1/2 -translate-y-1/2 flex items-center justify-center ${
                skillVfx.direction === 'right' ? 'left-[14%] sm:left-[18%]' : 'right-[12%] sm:right-[16%]'
              }`}
            >
              <div
                className={`rounded-full border-dashed animate-skill-charge-implode ${
                  skillVfx.isHeavy ? 'w-44 h-44 border-[3px]' : 'w-32 h-32 border-2'
                }`}
                style={{
                  borderColor: skillVfx.actorIsMonster
                    ? '#fb7185'
                    : skillVfx.isUltimate
                      ? '#facc15'
                      : skillVfx.isSupport
                        ? '#34d399'
                        : '#38bdf8',
                  boxShadow: skillVfx.actorIsMonster
                    ? '0 0 28px rgba(251,113,133,0.75)'
                    : skillVfx.isUltimate
                      ? '0 0 32px rgba(250,204,21,0.85)'
                      : '0 0 20px rgba(56,189,248,0.65)',
                }}
              />
              <div
                className={`absolute rounded-full blur-md animate-skill-charge-core ${
                  skillVfx.isHeavy ? 'w-28 h-28' : 'w-20 h-20'
                }`}
                style={{
                  background: skillVfx.actorIsMonster
                    ? 'radial-gradient(circle, rgba(254,205,211,0.9) 0%, rgba(225,29,72,0.5) 55%, transparent 75%)'
                    : skillVfx.isUltimate
                      ? 'radial-gradient(circle, rgba(254,249,195,0.95) 0%, rgba(250,204,21,0.55) 55%, transparent 75%)'
                      : skillVfx.isSupport
                        ? 'radial-gradient(circle, rgba(209,250,229,0.9) 0%, rgba(52,211,153,0.45) 55%, transparent 75%)'
                        : 'radial-gradient(circle, rgba(224,242,254,0.9) 0%, rgba(56,189,248,0.45) 55%, transparent 75%)',
                }}
              />
            </div>
          )}

          {/* Skill / Boss Cut-In Banner cleanly placed below Top HUD (Hero Ultimates use Fullscreen Pixel-Silhouette Cut-In) */}
          {!(skillVfx.isUltimate && !skillVfx.actorIsMonster) && (
            <div
              className={`absolute left-1/2 -translate-x-1/2 z-30 ${
                hasTopHud ? 'top-[6.1rem] sm:top-[6.4rem]' : 'top-3'
              }`}
            >
              <div
                className={`${
                  skillVfx.isHeavy
                    ? 'animate-cutin-ultimate px-5 py-2 text-base sm:text-lg border-2'
                    : 'animate-cutin px-4 py-1.5 text-sm sm:text-base border'
                } rounded-md font-display font-black tracking-wide whitespace-nowrap flex items-center gap-2 shadow-[0_10px_28px_rgba(0,0,0,0.78)] ${
                  skillVfx.actorIsMonster
                    ? skillVfx.isHeavy
                      ? 'bg-gradient-to-r from-[#3a0a16]/95 via-[#581124]/95 to-[#3a0a16]/95 border-[#fb7185] text-[#ffe4e6] shadow-[0_0_28px_rgba(251,113,133,0.45)]'
                      : 'bg-[#3b0f1b]/95 border-[#fb7185] text-[#fecdd3]'
                    : skillVfx.isUltimate || skillVfx.triggeredBreak
                      ? 'bg-gradient-to-r from-[#2e1f07]/95 via-[#4b340c]/95 to-[#2e1f07]/95 border-[#facc15] text-[#fef9c3] shadow-[0_0_30px_rgba(250,204,21,0.45)]'
                      : skillVfx.isSupport
                        ? 'bg-[#0e2d24]/95 border-[#34d399] text-[#a7f3d0]'
                        : 'bg-[#12243b]/95 border-[#38bdf8] text-[#e0f2fe]'
                }`}
              >
                {skillVfx.isHeavy && (
                  <span
                    className={`text-[10px] sm:text-xs font-mono font-black px-1.5 py-0.5 rounded uppercase tracking-wider ${
                      skillVfx.actorIsMonster
                        ? 'bg-[#e11d48] text-white'
                        : 'bg-[#facc15] text-[#11131a]'
                    }`}
                  >
                    {skillVfx.actorIsMonster ? '強襲' : '奧義'}
                  </span>
                )}
                <span>
                  {skillVfx.actorName} · {skillVfx.skillName}
                </span>
              </div>
            </div>
          )}

          {/* Beat 2 & 3: Synchronized Impact Flash + Main Skill VFX + Heavy Shockwave Rings */}
          {skillImpactReady && (
            <>
              {/* Crisp Hit-Stop Impact Flash on attack / ultimate / boss heavy */}
              {(!skillVfx.isSupport || skillVfx.isUltimate) && (
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 animate-hitstop-flash ${
                    skillVfx.actorIsMonster
                      ? skillVfx.isHeavy
                        ? 'bg-radial from-[#fda4af]/65 via-[#e11d48]/28 to-transparent'
                        : 'bg-radial from-[#fecdd3]/42 via-[#e11d48]/14 to-transparent'
                      : skillVfx.isUltimate
                        ? 'bg-radial from-[#fef9c3]/75 via-[#facc15]/32 to-transparent'
                        : skillVfx.isCrit
                          ? 'bg-radial from-[#fef08a]/55 via-[#ef4444]/18 to-transparent'
                          : 'bg-radial from-[#e0f2fe]/38 via-[#38bdf8]/12 to-transparent'
                  }`}
                />
              )}

              {/* Directional Luminous Speed-Streaks & Lingering Impact Afterimage Echoes */}
              <SkillAfterimageStream vfx={skillVfx} />

              {skillVfx.actorIsMonster ? (
                <BossAttackVfx vfx={skillVfx} />
              ) : (
                <HeroSkillVfx vfx={skillVfx} />
              )}

              {/* Dual Expanding Heavy Shockwave Ring at Target Zone on Ultimates / Boss Strikes / Heavy Attacks */}
              {!skillVfx.isSupport && (
                <div
                  aria-hidden="true"
                  className={`absolute top-1/2 -translate-y-1/2 flex items-center justify-center ${
                    skillVfx.direction === 'right' ? 'right-[16%]' : 'left-[16%]'
                  }`}
                >
                  <div
                    className={`rounded-full animate-heavy-shockwave ${
                      skillVfx.isHeavy ? 'w-44 h-44' : 'w-32 h-32'
                    }`}
                    style={{
                      borderStyle: 'solid',
                      borderColor: skillVfx.actorIsMonster
                        ? '#fb7185'
                        : skillVfx.isUltimate
                          ? '#facc15'
                          : '#38bdf8',
                      boxShadow: skillVfx.actorIsMonster
                        ? '0 0 34px rgba(251,113,133,0.8)'
                        : skillVfx.isUltimate
                          ? '0 0 38px rgba(250,204,21,0.85)'
                          : '0 0 22px rgba(56,189,248,0.65)',
                    }}
                  />
                  {skillVfx.isHeavy && (
                    <div
                      className="absolute w-36 h-36 rounded-full animate-heavy-shockwave"
                      style={{
                        animationDelay: '105ms',
                        borderStyle: 'solid',
                        borderColor: skillVfx.actorIsMonster ? '#ffe4e6' : '#fef9c3',
                      }}
                    />
                  )}
                </div>
              )}

              {/* Extra Pixel Shield Shatter Burst on BREAK! */}
              {skillVfx.triggeredBreak && (
                <div
                  className={`absolute top-1/2 -translate-y-1/2 ${
                    skillVfx.direction === 'right' ? 'right-[16%]' : 'left-[16%]'
                  }`}
                >
                  <div className="absolute left-1/2 top-1/2 w-44 h-44 sm:w-52 sm:h-52 animate-vfx-shield-break">
                    <ChromaCombatVfxImg
                      assetKey="shield_break"
                      className="w-full h-full"
                      style={{ filter: 'drop-shadow(0 0 24px rgba(56,189,248,0.95))' }}
                    />
                  </div>
                  <div className="w-40 h-40 rounded-full border-[6px] border-[#fef08a] shadow-[0_0_40px_#facc15] animate-shockwave" />
                  <ParticleBurst color="#facc15" count={14} />
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
