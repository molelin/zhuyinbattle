import type { CSSProperties } from 'react';
import { JOBS } from '../shared/jobs.ts';
import type { JobId } from '../shared/types.ts';
import type { ActiveSkillVfx } from './BattleStageVfx.tsx';

export interface ActiveUltimateCutInEntry {
  vfx: ActiveSkillVfx;
  impactReady: boolean;
  addedAt: number;
}

const HERO_SPRITE_MODULES = import.meta.glob('../assets/sprites/hero_*.{png,webp,jpg,jpeg}', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const ULT_VFX_MODULES = import.meta.glob('../assets/vfx/ult_*.{png,webp,jpg,jpeg}', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

function resolveAsset(map: Record<string, string>, stem: string): string | null {
  for (const [path, url] of Object.entries(map)) {
    const fileName = path.split('/').pop() ?? '';
    const baseName = fileName.replace(/\.[^.]+$/, '');
    if (baseName === stem) return url;
  }
  return null;
}

interface JobUltimateTheme {
  subtitle: string;
  tagline: string;
  primaryHex: string;
  secondaryHex: string;
  rimHex: string;
  ghostAHex: string;
  ghostBHex: string;
  bandGradient: string;
  backdropGlow: string;
  strobeBg: string;
  titleGradient: string;
  joltX: number;
  joltY: number;
}

const JOB_ULTIMATE_THEMES: Record<JobId, JobUltimateTheme> = {
  warrior: {
    subtitle: '誓約奧義',
    tagline: '烈焰斷空 · 破陣斬擊',
    primaryHex: '#ef4444',
    secondaryHex: '#facc15',
    rimHex: '#fef08a',
    ghostAHex: '#f97316',
    ghostBHex: '#dc2626',
    bandGradient:
      'linear-gradient(90deg, rgba(24,6,8,0.96) 0%, rgba(127,29,29,0.92) 38%, rgba(180,83,9,0.88) 72%, rgba(20,8,6,0.96) 100%)',
    backdropGlow:
      'radial-gradient(ellipse at 36% 52%, rgba(239,68,68,0.34) 0%, rgba(124,45,18,0.22) 40%, rgba(6,8,15,0.74) 100%)',
    strobeBg:
      'radial-gradient(ellipse at center, rgba(254,249,195,0.92) 0%, rgba(251,146,60,0.46) 44%, transparent 78%)',
    titleGradient: 'linear-gradient(180deg, #ffffff 0%, #fef08a 48%, #f97316 100%)',
    joltX: 16,
    joltY: 8,
  },
  scholar: {
    subtitle: '星律奧義',
    tagline: '真理星圖 · 墜星裁決',
    primaryHex: '#38bdf8',
    secondaryHex: '#818cf8',
    rimHex: '#e0f2fe',
    ghostAHex: '#38bdf8',
    ghostBHex: '#6366f1',
    bandGradient:
      'linear-gradient(90deg, rgba(7,12,30,0.97) 0%, rgba(23,37,84,0.94) 40%, rgba(49,46,129,0.9) 74%, rgba(8,10,24,0.97) 100%)',
    backdropGlow:
      'radial-gradient(ellipse at 38% 48%, rgba(56,189,248,0.32) 0%, rgba(99,102,241,0.22) 42%, rgba(5,7,18,0.76) 100%)',
    strobeBg:
      'radial-gradient(ellipse at center, rgba(224,242,254,0.94) 0%, rgba(56,189,248,0.45) 45%, transparent 78%)',
    titleGradient: 'linear-gradient(180deg, #ffffff 0%, #bae6fd 48%, #818cf8 100%)',
    joltX: 7,
    joltY: 16,
  },
  cleric: {
    subtitle: '聖域奧義',
    tagline: '天國光輝 · 永恆庇護',
    primaryHex: '#facc15',
    secondaryHex: '#67e8f9',
    rimHex: '#fefce8',
    ghostAHex: '#fde047',
    ghostBHex: '#f59e0b',
    bandGradient:
      'linear-gradient(90deg, rgba(24,18,6,0.95) 0%, rgba(113,63,18,0.92) 38%, rgba(161,98,7,0.86) 72%, rgba(20,16,8,0.95) 100%)',
    backdropGlow:
      'radial-gradient(ellipse at 50% 42%, rgba(250,204,21,0.36) 0%, rgba(180,83,9,0.2) 42%, rgba(8,10,18,0.72) 100%)',
    strobeBg:
      'radial-gradient(ellipse at center, rgba(255,251,235,0.96) 0%, rgba(250,204,21,0.5) 46%, transparent 80%)',
    titleGradient: 'linear-gradient(180deg, #ffffff 0%, #fef9c3 46%, #eab308 100%)',
    joltX: 5,
    joltY: -12,
  },
  hunter: {
    subtitle: '蒼林奧義',
    tagline: '疾風鎖定 · 五連星矢',
    primaryHex: '#34d399',
    secondaryHex: '#fde047',
    rimHex: '#d1fae5',
    ghostAHex: '#10b981',
    ghostBHex: '#fde047',
    bandGradient:
      'linear-gradient(90deg, rgba(5,22,16,0.96) 0%, rgba(6,78,59,0.92) 38%, rgba(17,94,89,0.88) 72%, rgba(6,18,16,0.96) 100%)',
    backdropGlow:
      'radial-gradient(ellipse at 35% 50%, rgba(52,211,153,0.32) 0%, rgba(15,118,110,0.22) 42%, rgba(5,12,14,0.74) 100%)',
    strobeBg:
      'radial-gradient(ellipse at center, rgba(236,253,245,0.92) 0%, rgba(52,211,153,0.44) 45%, transparent 78%)',
    titleGradient: 'linear-gradient(180deg, #ffffff 0%, #a7f3d0 48%, #fde047 100%)',
    joltX: 15,
    joltY: 5,
  },
  thief: {
    subtitle: '暗影奧義',
    tagline: '裂空殘影 · 虛空四閃',
    primaryHex: '#a855f7',
    secondaryHex: '#f0abfc',
    rimHex: '#fae8ff',
    ghostAHex: '#d946ef',
    ghostBHex: '#38bdf8',
    bandGradient:
      'linear-gradient(90deg, rgba(14,5,24,0.98) 0%, rgba(76,29,149,0.94) 38%, rgba(112,26,117,0.9) 74%, rgba(12,5,22,0.98) 100%)',
    backdropGlow:
      'radial-gradient(ellipse at 38% 50%, rgba(168,85,247,0.36) 0%, rgba(134,25,143,0.24) 44%, rgba(7,4,16,0.78) 100%)',
    strobeBg:
      'radial-gradient(ellipse at center, rgba(250,232,255,0.94) 0%, rgba(192,132,252,0.48) 46%, transparent 78%)',
    titleGradient: 'linear-gradient(180deg, #ffffff 0%, #f5d0fe 48%, #c084fc 100%)',
    joltX: 15,
    joltY: -9,
  },
  bard: {
    subtitle: '拂曉奧義',
    tagline: '萬象共鳴 · 永恆終章',
    primaryHex: '#f472b6',
    secondaryHex: '#fbbf24',
    rimHex: '#fce7f3',
    ghostAHex: '#f472b6',
    ghostBHex: '#38bdf8',
    bandGradient:
      'linear-gradient(90deg, rgba(26,7,18,0.96) 0%, rgba(131,24,67,0.92) 38%, rgba(146,64,14,0.86) 74%, rgba(22,8,18,0.96) 100%)',
    backdropGlow:
      'radial-gradient(ellipse at 40% 50%, rgba(244,114,182,0.34) 0%, rgba(251,191,36,0.2) 44%, rgba(12,6,16,0.74) 100%)',
    strobeBg:
      'radial-gradient(ellipse at center, rgba(253,242,248,0.94) 0%, rgba(244,114,182,0.44) 46%, transparent 80%)',
    titleGradient: 'linear-gradient(180deg, #ffffff 0%, #fbcfe8 48%, #fbbf24 100%)',
    joltX: 11,
    joltY: -8,
  },
};

const SPEEDLINE_CONFIG = [
  { top: '12%', height: 2, width: '36vw', delay: '0ms', opacity: 0.72 },
  { top: '24%', height: 3, width: '48vw', delay: '45ms', opacity: 0.9 },
  { top: '37%', height: 1.5, width: '28vw', delay: '95ms', opacity: 0.65 },
  { top: '52%', height: 4, width: '54vw', delay: '25ms', opacity: 0.95 },
  { top: '66%', height: 2, width: '40vw', delay: '75ms', opacity: 0.78 },
  { top: '79%', height: 3, width: '44vw', delay: '120ms', opacity: 0.85 },
  { top: '89%', height: 1.5, width: '32vw', delay: '60ms', opacity: 0.6 },
];

const PIXEL_SPARKS = [
  { x: '-260px', y: '-145px', size: 10, delay: '0ms' },
  { x: '290px', y: '-130px', size: 12, delay: '20ms' },
  { x: '-320px', y: '-35px', size: 8, delay: '40ms' },
  { x: '340px', y: '-24px', size: 9, delay: '15ms' },
  { x: '-230px', y: '130px', size: 11, delay: '50ms' },
  { x: '260px', y: '142px', size: 10, delay: '35ms' },
  { x: '-140px', y: '-185px', size: 7, delay: '65ms' },
  { x: '155px', y: '-175px', size: 8, delay: '55ms' },
  { x: '-170px', y: '175px', size: 8, delay: '80ms' },
  { x: '180px', y: '165px', size: 7, delay: '70ms' },
  { x: '-380px', y: '-95px', size: 6, delay: '90ms' },
  { x: '390px', y: '75px', size: 6, delay: '45ms' },
  { x: '-90px', y: '-135px', size: 9, delay: '25ms' },
  { x: '95px', y: '130px', size: 9, delay: '30ms' },
];

function JobCutInMotif({
  jobId,
  theme,
  facingLeft,
  compact = false,
}: {
  jobId: JobId;
  theme: JobUltimateTheme;
  facingLeft: boolean;
  compact?: boolean;
}) {
  const motifSizeClass = compact
    ? 'w-[min(42vh,320px)] h-[min(42vh,320px)]'
    : 'w-[min(76vh,540px)] h-[min(76vh,540px)]';

  if (jobId === 'warrior') {
    return (
      <>
        <div
          className="absolute left-1/2 top-1/2 w-[130vw] h-4 sm:h-5 animate-ult-slash-tear"
          style={
            {
              '--tear-rot': facingLeft ? '14deg' : '-14deg',
              background: `linear-gradient(90deg, transparent 0%, ${theme.primaryHex} 22%, #ffffff 50%, ${theme.secondaryHex} 78%, transparent 100%)`,
              boxShadow: `0 0 28px ${theme.secondaryHex}, 0 0 54px ${theme.primaryHex}`,
            } as CSSProperties
          }
        />
        <div
          className="absolute left-1/2 top-[44%] w-[115vw] h-1.5 sm:h-2 animate-ult-slash-tear"
          style={
            {
              '--tear-rot': facingLeft ? '-8deg' : '8deg',
              animationDelay: '75ms',
              background: `linear-gradient(90deg, transparent 0%, ${theme.secondaryHex} 30%, #ffffff 50%, ${theme.primaryHex} 72%, transparent 100%)`,
              boxShadow: `0 0 20px ${theme.rimHex}`,
            } as CSSProperties
          }
        />
      </>
    );
  }

  if (jobId === 'scholar') {
    return (
      <>
        <svg
          className={`absolute ${facingLeft ? 'left-[68%]' : 'left-[32%]'} top-1/2 ${motifSizeClass} animate-ult-motif-spin`}
          viewBox="0 0 320 320"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="160" cy="160" r="144" stroke={theme.primaryHex} strokeWidth="2.5" strokeDasharray="10 6" opacity="0.82" />
          <circle cx="160" cy="160" r="112" stroke={theme.rimHex} strokeWidth="1.5" opacity="0.7" />
          <circle cx="160" cy="160" r="76" stroke={theme.secondaryHex} strokeWidth="2" strokeDasharray="4 6" opacity="0.8" />
          <polygon points="160,18 282,230 38,230" stroke={theme.rimHex} strokeWidth="1.8" opacity="0.65" />
          <polygon points="160,302 282,90 38,90" stroke={theme.primaryHex} strokeWidth="1.8" opacity="0.65" />
          <circle cx="160" cy="18" r="5" fill="#fef08a" />
          <circle cx="282" cy="230" r="5" fill="#38bdf8" />
          <circle cx="38" cy="230" r="5" fill="#818cf8" />
        </svg>
        {[-26, -18, -10].map((deg, idx) => (
          <div
            key={idx}
            className="absolute left-1/2 top-1/2 w-[125vw] h-1.5 animate-ult-slash-tear"
            style={
              {
                '--tear-rot': `${facingLeft ? -deg : deg}deg`,
                animationDelay: `${idx * 65}ms`,
                top: `${32 + idx * 17}%`,
                background: `linear-gradient(90deg, transparent, ${theme.primaryHex}, #ffffff 55%, ${theme.secondaryHex}, transparent)`,
                boxShadow: `0 0 18px ${theme.primaryHex}`,
              } as CSSProperties
            }
          />
        ))}
      </>
    );
  }

  if (jobId === 'cleric') {
    return (
      <>
        {['20%', '38%', '64%', '82%'].map((leftPos, idx) => (
          <div
            key={leftPos}
            className="absolute inset-y-[-14vh] w-12 sm:w-20 opacity-55"
            style={{
              left: leftPos,
              background: `linear-gradient(180deg, transparent 0%, ${idx % 2 === 0 ? '#fef08a55' : '#67e8f940'} 35%, #ffffff66 50%, ${theme.primaryHex}40 70%, transparent 100%)`,
            }}
          />
        ))}
        <svg
          className={`absolute ${facingLeft ? 'left-[66%]' : 'left-[34%]'} top-1/2 ${motifSizeClass} animate-ult-motif-spin`}
          viewBox="0 0 320 320"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="160" cy="160" r="136" stroke="#fef08a" strokeWidth="2.5" strokeDasharray="12 8" opacity="0.85" />
          <circle cx="160" cy="160" r="96" stroke="#ffffff" strokeWidth="1.6" opacity="0.7" />
          <path
            d="M160 14 L172 148 L306 160 L172 172 L160 306 L148 172 L14 160 L148 148 Z"
            fill="rgba(254, 249, 195, 0.28)"
            stroke="#fef08a"
            strokeWidth="2"
          />
        </svg>
      </>
    );
  }

  if (jobId === 'hunter') {
    return (
      <>
        <svg
          className={`absolute ${facingLeft ? 'left-[32%]' : 'left-[68%]'} top-1/2 ${
            compact ? 'w-[min(36vh,260px)] h-[min(36vh,260px)]' : 'w-[min(56vh,400px)] h-[min(56vh,400px)]'
          } animate-ult-motif-spin`}
          viewBox="0 0 280 280"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="140" cy="140" r="116" stroke={theme.primaryHex} strokeWidth="2.5" strokeDasharray="18 10" opacity="0.85" />
          <polygon points="140,26 254,140 140,254 26,140" stroke={theme.secondaryHex} strokeWidth="2" opacity="0.75" />
          <line x1="140" y1="6" x2="140" y2="274" stroke={theme.rimHex} strokeWidth="1.5" opacity="0.65" />
          <line x1="6" y1="140" x2="274" y2="140" stroke={theme.rimHex} strokeWidth="1.5" opacity="0.65" />
        </svg>
        {[24, 37, 50, 63, 76].map((topPct, idx) => (
          <div
            key={topPct}
            className="absolute left-1/2 w-[125vw] h-[3px] animate-ult-slash-tear"
            style={
              {
                top: `${topPct}%`,
                '--tear-rot': facingLeft ? '7deg' : '-7deg',
                animationDelay: `${idx * 42}ms`,
                background: `linear-gradient(90deg, transparent 0%, ${theme.primaryHex} 25%, #ffffff 55%, ${theme.secondaryHex} 82%, transparent 100%)`,
                boxShadow: `0 0 14px ${theme.primaryHex}`,
              } as CSSProperties
            }
          />
        ))}
      </>
    );
  }

  if (jobId === 'thief') {
    return (
      <>
        <div
          className="absolute left-1/2 top-1/2 w-[135vw] h-3.5 sm:h-4 animate-ult-slash-tear"
          style={
            {
              '--tear-rot': '-21deg',
              background: `linear-gradient(90deg, transparent 0%, ${theme.primaryHex} 20%, #ffffff 50%, ${theme.secondaryHex} 80%, transparent 100%)`,
              boxShadow: `0 0 30px ${theme.primaryHex}, 0 0 56px #d946ef`,
            } as CSSProperties
          }
        />
        <div
          className="absolute left-1/2 top-1/2 w-[135vw] h-3.5 sm:h-4 animate-ult-slash-tear"
          style={
            {
              '--tear-rot': '21deg',
              animationDelay: '65ms',
              background: `linear-gradient(90deg, transparent 0%, ${theme.secondaryHex} 20%, #ffffff 50%, #38bdf8 80%, transparent 100%)`,
              boxShadow: `0 0 28px ${theme.secondaryHex}, 0 0 52px ${theme.primaryHex}`,
            } as CSSProperties
          }
        />
      </>
    );
  }

  return (
    <>
      <svg
        className="absolute inset-0 w-full h-full opacity-80"
        viewBox="0 0 1440 360"
        preserveAspectRatio="none"
        fill="none"
        aria-hidden="true"
      >
        {[0, 14, 28, 42, 56].map((offset, idx) => (
          <path
            key={offset}
            d={`M -40 ${180 + offset - 28} Q 360 ${95 + offset - 28}, 720 ${180 + offset - 28} T 1480 ${170 + offset - 28}`}
            stroke={idx % 2 === 0 ? theme.secondaryHex : theme.primaryHex}
            strokeWidth={idx === 2 ? '3' : '1.8'}
            opacity={idx === 2 ? '0.92' : '0.68'}
          />
        ))}
      </svg>
      <svg
        className={`absolute ${facingLeft ? 'left-[64%]' : 'left-[36%]'} top-1/2 ${motifSizeClass} animate-ult-motif-spin`}
        viewBox="0 0 300 300"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="150" cy="150" r="126" stroke={theme.primaryHex} strokeWidth="2.5" strokeDasharray="16 12" opacity="0.8" />
        <circle cx="150" cy="150" r="88" stroke={theme.secondaryHex} strokeWidth="2" opacity="0.72" />
      </svg>
    </>
  );
}

function PixelSilhouettePortrait({
  jobId,
  theme,
  facingLeft,
  sizeClass,
  staticHold = false,
}: {
  jobId: JobId;
  theme: JobUltimateTheme;
  facingLeft: boolean;
  sizeClass: string;
  staticHold?: boolean;
}) {
  const heroSpriteSrc =
    resolveAsset(HERO_SPRITE_MODULES, `hero_${jobId}_attack`) ??
    resolveAsset(HERO_SPRITE_MODULES, `hero_${jobId}`);

  if (!heroSpriteSrc) return null;

  return (
    <div
      className={`relative shrink-0 ${sizeClass} flex items-center justify-center ${
        staticHold ? '' : facingLeft ? 'animate-ult-silhouette-left' : 'animate-ult-silhouette-right'
      }`}
    >
      {/* Chromatic Afterimage Silhouette Trail 2 (Far Ghost) */}
      <img
        src={heroSpriteSrc}
        alt=""
        draggable={false}
        referrerPolicy="no-referrer"
        className={`pixel-art absolute inset-0 w-full h-full object-contain animate-ult-ghost-trail ${
          facingLeft ? '-scale-x-100' : ''
        }`}
        style={
          {
            animationDelay: '75ms',
            '--ghost-dx': facingLeft ? '34px' : '-34px',
            '--ghost-dy': '-10px',
            filter: `brightness(0) drop-shadow(0 0 6px ${theme.ghostBHex}) drop-shadow(0 0 22px ${theme.ghostBHex})`,
          } as CSSProperties
        }
      />

      {/* Chromatic Afterimage Silhouette Trail 1 (Near Ghost) */}
      <img
        src={heroSpriteSrc}
        alt=""
        draggable={false}
        referrerPolicy="no-referrer"
        className={`pixel-art absolute inset-0 w-full h-full object-contain animate-ult-ghost-trail ${
          facingLeft ? '-scale-x-100' : ''
        }`}
        style={
          {
            animationDelay: '30ms',
            '--ghost-dx': facingLeft ? '18px' : '-18px',
            '--ghost-dy': '-4px',
            filter: `brightness(0) drop-shadow(0 0 5px ${theme.ghostAHex}) drop-shadow(0 0 18px ${theme.ghostAHex})`,
          } as CSSProperties
        }
      />

      {/* Core Razor-Crisp Obsidian Pixel Silhouette with Blazing Rim Light */}
      <img
        src={heroSpriteSrc}
        alt=""
        draggable={false}
        referrerPolicy="no-referrer"
        className={`pixel-art relative z-10 w-full h-full object-contain ${
          facingLeft ? '-scale-x-100' : ''
        }`}
        style={{
          filter: `brightness(0.07) contrast(2.2) drop-shadow(0 0 2px #ffffff) drop-shadow(0 0 10px ${theme.rimHex}) drop-shadow(0 0 28px ${theme.primaryHex})`,
        }}
      />

      {/* Impact Strobe Pixel Detail Reveal */}
      <img
        src={heroSpriteSrc}
        alt=""
        draggable={false}
        referrerPolicy="no-referrer"
        className={`pixel-art absolute inset-0 z-20 w-full h-full object-contain animate-ult-flash-reveal ${
          facingLeft ? '-scale-x-100' : ''
        }`}
        style={{
          filter: `brightness(1.45) contrast(1.2) saturate(1.25) drop-shadow(0 0 18px ${theme.rimHex})`,
        }}
      />
    </div>
  );
}

interface UltimateCutInOverlayProps {
  entries: ActiveUltimateCutInEntry[];
  exiting?: boolean;
}

/**
 * Fullscreen HD-2D 6-Job Ultimate Pixel-Silhouette Cut-In Overlay.
 * Supports 3 dynamic cinematic compositions:
 * 1. Solo Hero Ultimate: Full-width diagonal slash band + giant pixel silhouette.
 * 2. Simultaneous Co-op / Same-Team Chain (2-4 heroes): Parallel split-screen montage + "奧義連攜 ×N" callout.
 * 3. Simultaneous PvP Opposing Teams: Diagonal Red vs Blue half-screen clash + blazing lightning seam ("奧義對峙 · CLASH!").
 */
export function UltimateCutInOverlay({ entries, exiting = false }: UltimateCutInOverlayProps) {
  const validEntries = entries.filter(
    (e) => !e.vfx.actorIsMonster && e.vfx.isUltimate && Boolean(e.vfx.actorJobId),
  );
  if (validEntries.length === 0) return null;

  const latest = validEntries[validEntries.length - 1];
  const latestJobId = latest.vfx.actorJobId as JobId;
  const latestTheme = JOB_ULTIMATE_THEMES[latestJobId];
  const latestJoltDir = latest.vfx.direction === 'left' ? -1 : 1;

  // ==================== MODE 1: SOLO FULLSCREEN CUT-IN ====================
  if (validEntries.length === 1) {
    const entry = validEntries[0];
    const jobId = entry.vfx.actorJobId as JobId;
    const job = JOBS[jobId];
    const theme = JOB_ULTIMATE_THEMES[jobId];
    const facingLeft = entry.vfx.direction === 'left';
    const ultVfxSrc = resolveAsset(ULT_VFX_MODULES, `ult_${jobId}`);

    return (
      <div
        key={entry.vfx.id}
        aria-hidden="true"
        className="fixed inset-0 z-[75] pointer-events-none overflow-hidden select-none"
      >
        <div
          className={`relative w-full h-full ${entry.impactReady ? 'animate-ult-impact-jolt' : ''}`}
          style={
            {
              '--jolt-x': `${theme.joltX * latestJoltDir}px`,
              '--jolt-y': `${theme.joltY}px`,
            } as CSSProperties
          }
        >
          <div
            className="absolute inset-0 animate-ult-backdrop-dim"
            style={{ background: theme.backdropGlow }}
          />
          <div
            className="absolute inset-0 animate-ult-backdrop-dim opacity-25"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 2px, transparent 2px, transparent 6px)',
            }}
          />

          <div
            className={`absolute left-[-10vw] top-[46%] sm:top-[47%] w-[120vw] h-[clamp(150px,34vh,300px)] flex items-center justify-center ${
              facingLeft ? 'animate-ult-slash-band-left' : 'animate-ult-slash-band-right'
            }`}
            style={{
              background: theme.bandGradient,
              borderTop: `3px solid ${theme.secondaryHex}`,
              borderBottom: `3px solid ${theme.primaryHex}`,
              boxShadow: `0 0 42px ${theme.primaryHex}99, inset 0 0 55px rgba(0,0,0,0.65)`,
            }}
          >
            <div
              className="absolute inset-x-0 top-1.5 h-px opacity-85"
              style={{ background: `linear-gradient(90deg, transparent, ${theme.rimHex}, transparent)` }}
            />
            <div
              className="absolute inset-x-0 bottom-1.5 h-px opacity-85"
              style={{ background: `linear-gradient(90deg, transparent, ${theme.rimHex}, transparent)` }}
            />

            <div className="absolute inset-0 overflow-hidden">
              {SPEEDLINE_CONFIG.map((line, idx) => (
                <div
                  key={idx}
                  className="absolute animate-ult-speedline"
                  style={
                    {
                      top: line.top,
                      left: '20vw',
                      width: line.width,
                      height: `${line.height}px`,
                      animationDelay: line.delay,
                      '--sl-start': facingLeft ? '58vw' : '-58vw',
                      '--sl-end': facingLeft ? '-58vw' : '58vw',
                      '--sl-opacity': line.opacity,
                      background: `linear-gradient(90deg, transparent, ${idx % 2 === 0 ? theme.rimHex : theme.secondaryHex}, transparent)`,
                    } as CSSProperties
                  }
                />
              ))}
            </div>

            <div className="absolute inset-0 overflow-visible">
              <JobCutInMotif jobId={jobId} theme={theme} facingLeft={facingLeft} />
            </div>

            {ultVfxSrc && (
              <img
                src={ultVfxSrc}
                alt=""
                draggable={false}
                referrerPolicy="no-referrer"
                className={`pixel-art absolute top-1/2 -translate-y-1/2 h-[145%] w-auto object-contain opacity-45 mix-blend-screen ${
                  facingLeft ? 'right-[12vw] -scale-x-100' : 'left-[12vw]'
                }`}
                style={{
                  filter: `drop-shadow(0 0 26px ${theme.primaryHex}) brightness(1.25)`,
                }}
              />
            )}

            <div
              className={`relative z-10 w-[92vw] max-w-[1160px] h-full flex items-center justify-between gap-4 sm:gap-8 px-4 sm:px-10 ${
                facingLeft ? 'flex-row-reverse' : 'flex-row'
              }`}
            >
              <PixelSilhouettePortrait
                jobId={jobId}
                theme={theme}
                facingLeft={facingLeft}
                sizeClass="h-[clamp(190px,45vh,420px)] w-[clamp(180px,42vh,400px)]"
              />

              <div
                className={`min-w-0 flex-1 flex flex-col justify-center ${
                  facingLeft ? 'items-start text-left animate-ult-title-left' : 'items-end text-right animate-ult-title-right'
                }`}
              >
                <div className="flex items-center gap-2 text-[11px] sm:text-sm font-display font-bold tracking-[0.22em] text-[#fef9c3]/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] whitespace-nowrap">
                  <span>{job.name}</span>
                  <span aria-hidden="true" style={{ color: theme.secondaryHex }}>
                    ·
                  </span>
                  <span style={{ color: theme.rimHex }}>{theme.subtitle}</span>
                </div>

                <h2
                  className="font-display font-black leading-[1.08] tracking-wider whitespace-nowrap mt-1"
                  style={{
                    fontSize: 'clamp(1.65rem, 5.2vw, 3.8rem)',
                    backgroundImage: theme.titleGradient,
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    filter: `drop-shadow(0 4px 0 rgba(8,10,18,0.95)) drop-shadow(0 0 24px ${theme.primaryHex}cc)`,
                  }}
                >
                  {entry.vfx.skillName}
                </h2>

                <div className="mt-1.5 flex items-center gap-2 text-xs sm:text-sm font-medium tracking-widest text-[#e2e8f0] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] whitespace-nowrap">
                  <span>{entry.vfx.actorName}</span>
                  <span aria-hidden="true" className="opacity-60">
                    /
                  </span>
                  <span style={{ color: theme.rimHex }}>{theme.tagline}</span>
                </div>
              </div>
            </div>
          </div>

          {entry.impactReady && (
            <>
              <div
                className="absolute inset-0 animate-ult-fullscreen-strobe"
                style={{ background: theme.strobeBg }}
              />
              <div
                className="absolute inset-0 animate-ult-fullscreen-strobe"
                style={{
                  boxShadow: `inset 0 0 68px ${theme.primaryHex}, inset 0 0 24px ${theme.rimHex}`,
                }}
              />
              <div className="absolute left-1/2 top-[47%] -translate-x-1/2 -translate-y-1/2">
                {PIXEL_SPARKS.map((sp, idx) => (
                  <div
                    key={idx}
                    className="absolute animate-ult-pixel-spark"
                    style={
                      {
                        width: `${sp.size}px`,
                        height: `${sp.size}px`,
                        marginLeft: `${-sp.size / 2}px`,
                        marginTop: `${-sp.size / 2}px`,
                        animationDelay: sp.delay,
                        '--sp-x': sp.x,
                        '--sp-y': sp.y,
                        background: idx % 3 === 0 ? '#ffffff' : idx % 3 === 1 ? theme.secondaryHex : theme.primaryHex,
                        boxShadow: `0 0 12px ${theme.rimHex}, 0 0 22px ${theme.primaryHex}`,
                      } as CSSProperties
                    }
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // Check if PvP opposing teams triggered ultimates simultaneously
  const rightBound = validEntries.filter((e) => e.vfx.direction === 'right');
  const leftBound = validEntries.filter((e) => e.vfx.direction === 'left');
  const isPvpClash = rightBound.length > 0 && leftBound.length > 0;

  // ==================== MODE 2: PvP OPPOSING TEAMS CLASH SPLIT ====================
  if (isPvpClash) {
    const renderClashSide = (
      sideEntries: ActiveUltimateCutInEntry[],
      side: 'left' | 'right',
    ) => {
      const isLeftPanel = side === 'left';
      return (
        <div
          className="absolute inset-0 flex flex-col justify-center gap-1.5 py-6 sm:py-10"
          style={{
            clipPath: isLeftPanel
              ? 'polygon(0 0, 56% 0, 44% 100%, 0 100%)'
              : 'polygon(56% 0, 100% 0, 100% 100%, 44% 100%)',
          }}
        >
          {sideEntries.map((entry) => {
            const jobId = entry.vfx.actorJobId as JobId;
            const job = JOBS[jobId];
            const theme = JOB_ULTIMATE_THEMES[jobId];
            const facingLeft = !isLeftPanel;
            const isDualOnSide = sideEntries.length >= 2;
            const ultVfxSrc = resolveAsset(ULT_VFX_MODULES, `ult_${jobId}`);
            return (
              <div
                key={entry.vfx.id}
                className={`relative w-full overflow-hidden flex items-center ${
                  isLeftPanel
                    ? 'justify-start pl-3 sm:pl-10 pr-[48vw] animate-ult-split-strip-right'
                    : 'justify-end pr-3 sm:pr-10 pl-[48vw] animate-ult-split-strip-left'
                } ${isDualOnSide ? 'h-[clamp(115px,28vh,220px)]' : 'h-[clamp(170px,42vh,340px)]'}`}
                style={{
                  background: theme.bandGradient,
                  borderTop: `2.5px solid ${theme.secondaryHex}`,
                  borderBottom: `2.5px solid ${theme.primaryHex}`,
                  boxShadow: `0 0 34px ${theme.primaryHex}88, inset 0 0 40px rgba(0,0,0,0.62)`,
                }}
              >
                <div className="absolute inset-0 overflow-hidden opacity-85">
                  <JobCutInMotif jobId={jobId} theme={theme} facingLeft={facingLeft} compact />
                </div>
                {ultVfxSrc && (
                  <img
                    src={ultVfxSrc}
                    alt=""
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className={`pixel-art absolute top-1/2 -translate-y-1/2 h-[135%] w-auto object-contain opacity-35 mix-blend-screen ${
                      facingLeft ? 'right-[6vw] -scale-x-100' : 'left-[6vw]'
                    }`}
                  />
                )}
                <div
                  className={`relative z-10 flex items-center gap-2 sm:gap-4 ${
                    facingLeft ? 'flex-row-reverse text-right' : 'flex-row text-left'
                  }`}
                >
                  <PixelSilhouettePortrait
                    jobId={jobId}
                    theme={theme}
                    facingLeft={facingLeft}
                    staticHold
                    sizeClass={
                      isDualOnSide
                        ? 'h-[clamp(108px,24vh,195px)] w-[clamp(100px,22vh,185px)]'
                        : 'h-[clamp(155px,36vh,310px)] w-[clamp(145px,34vh,290px)]'
                    }
                  />
                  <div className="min-w-0 flex flex-col">
                    <span className="text-[10px] sm:text-xs font-display font-bold tracking-[0.18em] text-[#fef9c3] whitespace-nowrap">
                      {job.name} · {entry.vfx.actorName}
                    </span>
                    <h2
                      className="font-display font-black leading-tight tracking-wide whitespace-nowrap"
                      style={{
                        fontSize: isDualOnSide
                          ? 'clamp(1.05rem, 2.8vw, 2.05rem)'
                          : 'clamp(1.3rem, 3.6vw, 2.65rem)',
                        backgroundImage: theme.titleGradient,
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                        filter: `drop-shadow(0 3px 0 rgba(8,10,18,0.95)) drop-shadow(0 0 18px ${theme.primaryHex}cc)`,
                      }}
                    >
                      {entry.vfx.skillName}
                    </h2>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    };

    return (
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-[75] pointer-events-none overflow-hidden select-none ${
          exiting ? 'animate-ult-chain-exit' : ''
        }`}
      >
        <div
          key={`jolt_${latest.vfx.id}_${latest.impactReady ? 'hit' : 'lock'}`}
          className={`relative w-full h-full ${latest.impactReady ? 'animate-ult-impact-jolt' : ''}`}
          style={
            {
              '--jolt-x': `${latestTheme.joltX * latestJoltDir}px`,
              '--jolt-y': `${latestTheme.joltY}px`,
            } as CSSProperties
          }
        >
          <div className="absolute inset-0 bg-[#070912]/72" />

          {renderClashSide(rightBound, 'left')}
          {renderClashSide(leftBound, 'right')}

          {/* Blazing Diagonal Lightning Seam Dividing Red vs Blue */}
          <div
            className="absolute left-1/2 top-[-12vh] w-2.5 sm:w-3.5 h-[124vh] animate-ult-clash-seam"
            style={{
              background: 'linear-gradient(180deg, transparent 0%, #ef4444 18%, #fef08a 50%, #38bdf8 82%, transparent 100%)',
              boxShadow: '0 0 28px #fef08a, 0 0 58px rgba(250,204,21,0.85)',
            }}
          />

          {/* Center Clash Emblem */}
          <div
            key={`clash_${validEntries.length}`}
            className="absolute left-1/2 top-1/2 z-30 animate-ult-chain-callout flex flex-col items-center"
          >
            <span className="text-[10px] sm:text-xs font-mono font-black tracking-[0.28em] text-[#fef08a] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] whitespace-nowrap">
              ULTIMATE CLASH
            </span>
            <span
              className="font-display font-black tracking-wider whitespace-nowrap leading-none"
              style={{
                fontSize: 'clamp(1.65rem, 4.8vw, 3.4rem)',
                backgroundImage: 'linear-gradient(180deg, #ffffff 0%, #fef08a 52%, #f97316 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                filter: 'drop-shadow(0 4px 0 rgba(8,10,18,0.98)) drop-shadow(0 0 26px rgba(250,204,21,0.92))',
              }}
            >
              奧義對峙！
            </span>
          </div>

          {latest.impactReady && (
            <div
              key={`strobe_${latest.vfx.id}`}
              className="absolute inset-0 animate-ult-fullscreen-strobe"
              style={{ background: latestTheme.strobeBg }}
            />
          )}
        </div>
      </div>
    );
  }

  // ==================== MODE 3: CO-OP / SAME-TEAM MULTI-STRIP SPLIT CHAIN (×2 / ×3 / ×4) ====================
  const count = validEntries.length;
  const stripHeightClass =
    count === 2
      ? 'h-[clamp(112px,25vh,215px)]'
      : count === 3
        ? 'h-[clamp(86px,19vh,162px)]'
        : 'h-[clamp(68px,15.5vh,128px)]';

  const portraitSizeClass =
    count === 2
      ? 'h-[clamp(142px,33vh,285px)] w-[clamp(132px,30vh,265px)]'
      : count === 3
        ? 'h-[clamp(114px,25vh,215px)] w-[clamp(108px,23vh,205px)]'
        : 'h-[clamp(92px,20vh,172px)] w-[clamp(88px,19vh,164px)]';

  const titleFontSize =
    count === 2
      ? 'clamp(1.4rem, 4.1vw, 3.05rem)'
      : count === 3
        ? 'clamp(1.2rem, 3.4vw, 2.45rem)'
        : 'clamp(1.05rem, 2.8vw, 2.05rem)';

  const chainEnLabel =
    count >= 4 ? 'GRAND FINALE' : count === 3 ? 'TRINITY CHAIN' : 'DUAL CHAIN';
  const chainZhLabel = count >= 4 ? '全隊奧義連攜 ×4' : `奧義連攜 ×${count}`;
  const bandTiltDeg = latest.vfx.direction === 'left' ? 3.5 : -3.5;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[75] pointer-events-none overflow-hidden select-none ${
        exiting ? 'animate-ult-chain-exit' : ''
      }`}
    >
      <div
        key={`jolt_${latest.vfx.id}_${latest.impactReady ? 'hit' : 'lock'}`}
        className={`relative w-full h-full flex items-center justify-center ${
          latest.impactReady ? 'animate-ult-impact-jolt' : ''
        }`}
        style={
          {
            '--jolt-x': `${latestTheme.joltX * latestJoltDir}px`,
            '--jolt-y': `${latestTheme.joltY}px`,
          } as CSSProperties
        }
      >
        {/* Theatrical Dimming Backdrop */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(16,18,32,0.52) 0%, rgba(5,7,14,0.82) 100%)',
          }}
        />
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 2px, transparent 2px, transparent 6px)',
          }}
        />

        {/* Parallel Angled Split-Screen Slash Strips */}
        <div
          className="relative w-[118vw] flex flex-col items-center justify-center gap-1.5 sm:gap-2.5"
          style={{ transform: `rotate(${bandTiltDeg}deg)` }}
        >
          {validEntries.map((entry, idx) => {
            const jobId = entry.vfx.actorJobId as JobId;
            const job = JOBS[jobId];
            const theme = JOB_ULTIMATE_THEMES[jobId];
            // Alternate left/right silhouette anchors on stacked strips for dynamic manga/HD-2D composition!
            const anchorRight = idx % 2 === 1;
            const ultVfxSrc = resolveAsset(ULT_VFX_MODULES, `ult_${jobId}`);

            return (
              <div
                key={entry.vfx.id}
                className={`relative w-full ${stripHeightClass} flex items-center justify-center ${
                  anchorRight ? 'animate-ult-split-strip-left' : 'animate-ult-split-strip-right'
                }`}
                style={{
                  background: theme.bandGradient,
                  borderTop: `2.5px solid ${theme.secondaryHex}`,
                  borderBottom: `2.5px solid ${theme.primaryHex}`,
                  boxShadow: `0 0 34px ${theme.primaryHex}88, inset 0 0 42px rgba(0,0,0,0.62)`,
                }}
              >
                {/* Crisp Inner Hairlines */}
                <div
                  className="absolute inset-x-0 top-1 h-px opacity-80"
                  style={{ background: `linear-gradient(90deg, transparent, ${theme.rimHex}, transparent)` }}
                />
                <div
                  className="absolute inset-x-0 bottom-1 h-px opacity-80"
                  style={{ background: `linear-gradient(90deg, transparent, ${theme.rimHex}, transparent)` }}
                />

                {/* Speed-Lines */}
                <div className="absolute inset-0 overflow-hidden">
                  {SPEEDLINE_CONFIG.slice(0, 5).map((line, lIdx) => (
                    <div
                      key={lIdx}
                      className="absolute animate-ult-speedline"
                      style={
                        {
                          top: line.top,
                          left: '18vw',
                          width: line.width,
                          height: `${line.height}px`,
                          animationDelay: line.delay,
                          '--sl-start': anchorRight ? '56vw' : '-56vw',
                          '--sl-end': anchorRight ? '-56vw' : '56vw',
                          '--sl-opacity': line.opacity,
                          background: `linear-gradient(90deg, transparent, ${lIdx % 2 === 0 ? theme.rimHex : theme.secondaryHex}, transparent)`,
                        } as CSSProperties
                      }
                    />
                  ))}
                </div>

                {/* Job Geometric Motif */}
                <div className="absolute inset-0 overflow-hidden">
                  <JobCutInMotif jobId={jobId} theme={theme} facingLeft={anchorRight} compact />
                </div>

                {/* Subtle Ultimate Pixel VFX Emblem */}
                {ultVfxSrc && (
                  <img
                    src={ultVfxSrc}
                    alt=""
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className={`pixel-art absolute top-1/2 -translate-y-1/2 h-[140%] w-auto object-contain opacity-40 mix-blend-screen ${
                      anchorRight ? 'right-[12vw] -scale-x-100' : 'left-[12vw]'
                    }`}
                    style={{
                      filter: `drop-shadow(0 0 22px ${theme.primaryHex}) brightness(1.25)`,
                    }}
                  />
                )}

                {/* Safe Content Track Inside Strip */}
                <div
                  className={`relative z-10 w-[92vw] max-w-[1140px] h-full flex items-center justify-between gap-3 sm:gap-8 px-4 sm:px-10 ${
                    anchorRight ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  <PixelSilhouettePortrait
                    jobId={jobId}
                    theme={theme}
                    facingLeft={anchorRight}
                    staticHold
                    sizeClass={portraitSizeClass}
                  />

                  <div
                    className={`min-w-0 flex-1 flex flex-col justify-center ${
                      anchorRight ? 'items-start text-left' : 'items-end text-right'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-display font-bold tracking-[0.2em] text-[#fef9c3]/95 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] whitespace-nowrap">
                      <span>{job.name}</span>
                      <span aria-hidden="true" style={{ color: theme.secondaryHex }}>
                        ·
                      </span>
                      <span style={{ color: theme.rimHex }}>{entry.vfx.actorName}</span>
                    </div>

                    <h2
                      className="font-display font-black leading-[1.06] tracking-wider whitespace-nowrap mt-0.5"
                      style={{
                        fontSize: titleFontSize,
                        backgroundImage: theme.titleGradient,
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                        filter: `drop-shadow(0 3px 0 rgba(8,10,18,0.96)) drop-shadow(0 0 20px ${theme.primaryHex}cc)`,
                      }}
                    >
                      {entry.vfx.skillName}
                    </h2>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Blazing Chain Callout ("奧義連攜 ×2 / ×3 / ×4") */}
        <div
          key={`chain_badge_${count}`}
          className="absolute left-1/2 top-1/2 z-30 animate-ult-chain-callout flex flex-col items-center"
        >
          <span className="text-[10px] sm:text-xs font-mono font-black tracking-[0.3em] text-[#fef08a] drop-shadow-[0_2px_8px_rgba(0,0,0,0.98)] whitespace-nowrap">
            {chainEnLabel}
          </span>
          <span
            className="font-display font-black tracking-wider whitespace-nowrap leading-none"
            style={{
              fontSize: 'clamp(1.45rem, 4.2vw, 3.1rem)',
              backgroundImage: 'linear-gradient(180deg, #ffffff 0%, #fef08a 52%, #f59e0b 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter:
                'drop-shadow(0 4px 0 rgba(8,10,18,0.98)) drop-shadow(0 0 28px rgba(250,204,21,0.95))',
            }}
          >
            {chainZhLabel}
          </span>
        </div>

        {/* Beat 2 Fullscreen Luminous Strobe & Pixel Sparks on Latest Joining Ultimate */}
        {latest.impactReady && (
          <>
            <div
              key={`strobe_${latest.vfx.id}`}
              className="absolute inset-0 animate-ult-fullscreen-strobe"
              style={{ background: latestTheme.strobeBg }}
            />
            <div
              key={`rim_${latest.vfx.id}`}
              className="absolute inset-0 animate-ult-fullscreen-strobe"
              style={{
                boxShadow: `inset 0 0 72px ${latestTheme.primaryHex}, inset 0 0 28px ${latestTheme.rimHex}`,
              }}
            />
            <div
              key={`sparks_${latest.vfx.id}`}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            >
              {PIXEL_SPARKS.map((sp, idx) => (
                <div
                  key={idx}
                  className="absolute animate-ult-pixel-spark"
                  style={
                    {
                      width: `${sp.size}px`,
                      height: `${sp.size}px`,
                      marginLeft: `${-sp.size / 2}px`,
                      marginTop: `${-sp.size / 2}px`,
                      animationDelay: sp.delay,
                      '--sp-x': sp.x,
                      '--sp-y': sp.y,
                      background:
                        idx % 3 === 0
                          ? '#ffffff'
                          : idx % 3 === 1
                            ? latestTheme.secondaryHex
                            : latestTheme.primaryHex,
                      boxShadow: `0 0 12px ${latestTheme.rimHex}, 0 0 22px ${latestTheme.primaryHex}`,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
