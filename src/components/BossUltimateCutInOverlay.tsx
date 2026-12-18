import type { CSSProperties } from 'react';
import { Lightbulb } from 'lucide-react';
import { useBabelBossSpriteUrl } from '../utils/babelBossSprites.ts';
import {
  getBossEvolutionMetaByMonsterKey,
  isAwakenedBossKey,
  useAwakenedBossSpriteUrl,
} from '../utils/bossAwakenedSprites.ts';
import { useChromaKeyedCombatVfx } from '../utils/chromaKeyVfx.ts';
import type { CombatVfxAssetKey } from '../utils/stageAssets.ts';
import type { ActiveSkillVfx } from './BattleStageVfx.tsx';
import { getBossFormLabel } from './PixelSprites.tsx';

export interface ActiveBossUltimateCutIn {
  vfx: ActiveSkillVfx;
  bossPhase: 1 | 2 | 3;
  impactReady: boolean;
}

const BOSS_FALLBACK_SPRITES = import.meta.glob('../assets/sprites/boss_*.{png,webp,jpg,jpeg}', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

function resolveBossFallbackSprite(monsterKey: string): string | null {
  const stem = `boss_${monsterKey}`;
  for (const [path, url] of Object.entries(BOSS_FALLBACK_SPRITES)) {
    const fileName = path.split('/').pop() ?? '';
    const baseName = fileName.replace(/\.[^.]+$/, '');
    if (baseName === stem) return url;
  }
  return null;
}

const SPEEDLINES = [
  { top: '14%', height: 2, width: '38vw', delay: '0ms', opacity: 0.72 },
  { top: '28%', height: 3.5, width: '50vw', delay: '35ms', opacity: 0.92 },
  { top: '48%', height: 4, width: '54vw', delay: '15ms', opacity: 0.95 },
  { top: '67%', height: 2.5, width: '44vw', delay: '60ms', opacity: 0.8 },
  { top: '84%', height: 2, width: '36vw', delay: '90ms', opacity: 0.65 },
];

const PIXEL_SPARKS = [
  { x: '-270px', y: '-140px', size: 10, delay: '0ms' },
  { x: '280px', y: '-125px', size: 11, delay: '20ms' },
  { x: '-310px', y: '-15px', size: 8, delay: '35ms' },
  { x: '320px', y: '-20px', size: 9, delay: '15ms' },
  { x: '-230px', y: '130px', size: 10, delay: '45ms' },
  { x: '245px', y: '135px', size: 10, delay: '30ms' },
  { x: '-130px', y: '-175px', size: 7, delay: '55ms' },
  { x: '145px', y: '165px', size: 8, delay: '50ms' },
];

function pickBossUltimateVfxKey(monsterKey: string, bossPhase: 1 | 2 | 3): CombatVfxAssetKey {
  if (monsterKey === 'forest_treant') return 'treant_spore_ult';
  if (monsterKey === 'ember_drake') return 'drake_inferno_ult';
  if (monsterKey === 'astral_archon') return 'archon_judgment_ult';
  return bossPhase === 3 ? 'babel_cataclysm' : 'babel_blackflame';
}

/**
 * Fullscreen non-blocking HD-2D Boss Signature Ultimate Cut-In Overlay.
 * Showcases the Boss's evolved Phase-2/3 silhouette, dramatic Japanese/Chinese RPG slash band,
 * elemental ultimate VFX aura, and a beginner/party-friendly tactical counter tip right below the title.
 */
export function BossUltimateCutInOverlay({
  entry,
  exiting = false,
}: {
  entry: ActiveBossUltimateCutIn | null;
  exiting?: boolean;
}) {
  const monsterKey = entry?.vfx.actorMonsterKey ?? '';
  const bossPhase = entry?.bossPhase ?? 2;

  const awakenedKey = isAwakenedBossKey(monsterKey) ? monsterKey : null;
  const awakenedAttackUrl = useAwakenedBossSpriteUrl(awakenedKey, 'attack');
  const awakenedNormalUrl = useAwakenedBossSpriteUrl(awakenedKey, 'normal');
  const babelUrl = useBabelBossSpriteUrl(bossPhase);
  const vfxKey = pickBossUltimateVfxKey(monsterKey || 'forest_treant', bossPhase);
  const ultVfxUrl = useChromaKeyedCombatVfx(vfxKey);

  if (!entry) return null;

  const meta = getBossEvolutionMetaByMonsterKey(monsterKey);
  if (!meta) return null;

  const awakenedUrl = awakenedAttackUrl ?? awakenedNormalUrl;
  const spriteSrc =
    monsterKey === 'babel_leviathan'
      ? babelUrl
      : bossPhase >= 2 && awakenedUrl
        ? awakenedUrl
        : resolveBossFallbackSprite(monsterKey);

  const formLabel = getBossFormLabel(monsterKey, bossPhase);
  const cleanSkillName = entry.vfx.skillName.replace(/（.*?）/g, '');
  const primaryHex =
    monsterKey === 'babel_leviathan' && bossPhase === 3 ? '#facc15' : meta.phase2PrimaryHex;
  const secondaryHex =
    monsterKey === 'babel_leviathan' && bossPhase === 3 ? '#e879f9' : meta.phase2SecondaryHex;
  const rimHex = meta.phase2RimHex;

  return (
    <div
      key={`boss_ult_${entry.vfx.id}`}
      aria-hidden="true"
      className={`fixed inset-0 z-[74] pointer-events-none overflow-hidden select-none ${
        exiting ? 'animate-ult-chain-exit' : ''
      }`}
    >
      <div
        className={`relative w-full h-full ${entry.impactReady ? 'animate-ult-impact-jolt' : ''}`}
        style={
          {
            '--jolt-x': '-16px',
            '--jolt-y': '10px',
          } as CSSProperties
        }
      >
        {/* Atmospheric Dimming Backdrop */}
        <div
          className="absolute inset-0 animate-ult-backdrop-dim"
          style={{ background: meta.phase2BackdropGlow }}
        />
        <div
          className="absolute inset-0 animate-ult-backdrop-dim opacity-25"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 2px, transparent 2px, transparent 6px)',
          }}
        />

        {/* Diagonal Boss Overdrive Slash Band (sweeps Right -> Left toward party) */}
        <div
          className="absolute left-[-10vw] top-[45%] sm:top-[46%] w-[120vw] h-[clamp(164px,36vh,315px)] flex items-center justify-center animate-ult-slash-band-left"
          style={{
            background: meta.phase2BandGradient,
            borderTop: `3px solid ${secondaryHex}`,
            borderBottom: `3px solid ${primaryHex}`,
            boxShadow: `0 0 46px ${primaryHex}aa, inset 0 0 58px rgba(0,0,0,0.72)`,
          }}
        >
          {/* Inner Rim Hairlines */}
          <div
            className="absolute inset-x-0 top-1.5 h-px opacity-85"
            style={{ background: `linear-gradient(90deg, transparent, ${rimHex}, transparent)` }}
          />
          <div
            className="absolute inset-x-0 bottom-1.5 h-px opacity-85"
            style={{ background: `linear-gradient(90deg, transparent, ${rimHex}, transparent)` }}
          />

          {/* Speedlines rushing Right -> Left */}
          <div className="absolute inset-0 overflow-hidden">
            {SPEEDLINES.map((line, idx) => (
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
                    '--sl-start': '58vw',
                    '--sl-end': '-58vw',
                    '--sl-opacity': line.opacity,
                    background: `linear-gradient(90deg, transparent, ${idx % 2 === 0 ? rimHex : secondaryHex}, transparent)`,
                  } as CSSProperties
                }
              />
            ))}
          </div>

          {/* Rotating Elemental Arcane Sigil Motif behind Boss */}
          <svg
            className="absolute left-[68%] top-1/2 w-[min(74vh,520px)] h-[min(74vh,520px)] animate-ult-motif-spin opacity-80"
            viewBox="0 0 320 320"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="160"
              cy="160"
              r="142"
              stroke={primaryHex}
              strokeWidth="2.8"
              strokeDasharray="14 8"
              opacity="0.85"
            />
            <circle
              cx="160"
              cy="160"
              r="108"
              stroke={secondaryHex}
              strokeWidth="2"
              strokeDasharray="6 10"
              opacity="0.78"
            />
            <polygon
              points="160,20 280,228 40,228"
              stroke={rimHex}
              strokeWidth="1.8"
              opacity="0.6"
            />
            <polygon
              points="160,300 280,92 40,92"
              stroke={primaryHex}
              strokeWidth="1.8"
              opacity="0.6"
            />
          </svg>

          {/* Boss Signature Ultimate VFX Emblem */}
          {ultVfxUrl && (
            <img
              src={ultVfxUrl}
              alt=""
              draggable={false}
              referrerPolicy="no-referrer"
              className="pixel-art absolute top-1/2 right-[10vw] -translate-y-1/2 h-[145%] w-auto object-contain opacity-45 mix-blend-screen"
              style={{
                filter: `drop-shadow(0 0 28px ${primaryHex}) brightness(1.25)`,
              }}
            />
          )}

          {/* Safe Content Track: Text & Friendly Tip (Left) vs Giant Boss Portrait (Right) */}
          <div className="relative z-10 w-[92vw] max-w-[1160px] h-full flex flex-row-reverse items-center justify-between gap-4 sm:gap-8 px-4 sm:px-10">
            {/* Giant Evolved Boss Pixel Silhouette + Flash Detail Reveal */}
            {spriteSrc && (
              <div className="relative shrink-0 h-[clamp(195px,46vh,430px)] w-[clamp(195px,46vh,430px)] flex items-center justify-center animate-ult-silhouette-left">
                <img
                  src={spriteSrc}
                  alt=""
                  draggable={false}
                  referrerPolicy="no-referrer"
                  className="pixel-art absolute inset-0 w-full h-full object-contain animate-ult-ghost-trail"
                  style={
                    {
                      animationDelay: '65ms',
                      '--ghost-dx': '30px',
                      '--ghost-dy': '-8px',
                      filter: `brightness(0) drop-shadow(0 0 8px ${secondaryHex}) drop-shadow(0 0 24px ${secondaryHex})`,
                    } as CSSProperties
                  }
                />
                <img
                  src={spriteSrc}
                  alt=""
                  draggable={false}
                  referrerPolicy="no-referrer"
                  className="pixel-art absolute inset-0 w-full h-full object-contain animate-ult-ghost-trail"
                  style={
                    {
                      animationDelay: '25ms',
                      '--ghost-dx': '16px',
                      '--ghost-dy': '-3px',
                      filter: `brightness(0) drop-shadow(0 0 6px ${primaryHex}) drop-shadow(0 0 20px ${primaryHex})`,
                    } as CSSProperties
                  }
                />
                <img
                  src={spriteSrc}
                  alt={`${entry.vfx.actorName}必殺特寫`}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  className="pixel-art relative z-10 w-full h-full object-contain"
                  style={{
                    filter: `brightness(0.1) contrast(2.0) drop-shadow(0 0 2px #ffffff) drop-shadow(0 0 12px ${rimHex}) drop-shadow(0 0 30px ${primaryHex})`,
                  }}
                />
                <img
                  src={spriteSrc}
                  alt=""
                  draggable={false}
                  referrerPolicy="no-referrer"
                  className="pixel-art absolute inset-0 z-20 w-full h-full object-contain animate-ult-flash-reveal"
                  style={{
                    filter: `brightness(1.38) contrast(1.18) saturate(1.25) drop-shadow(0 0 22px ${rimHex})`,
                  }}
                />
              </div>
            )}

            {/* Dramatic Calligraphy Title + Beginner/Party Counter Tip */}
            <div className="min-w-0 flex-1 flex flex-col justify-center items-start text-left animate-ult-title-left">
              <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-sm font-display font-bold tracking-[0.2em] text-[#fef9c3]/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                <span>{entry.vfx.actorName}</span>
                <span aria-hidden="true" style={{ color: secondaryHex }}>
                  ·
                </span>
                <span style={{ color: rimHex }}>【{formLabel}】</span>
                <span aria-hidden="true" style={{ color: secondaryHex }}>
                  ·
                </span>
                <span className="font-mono tracking-[0.22em] text-[#fde047]">魔王必殺</span>
              </div>

              <h2
                className="font-display font-black leading-[1.08] tracking-wider whitespace-nowrap mt-1"
                style={{
                  fontSize: 'clamp(1.65rem, 5vw, 3.65rem)',
                  backgroundImage: meta.phase2TitleGradient,
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  filter: `drop-shadow(0 4px 0 rgba(8,10,18,0.96)) drop-shadow(0 0 24px ${primaryHex}dd)`,
                }}
              >
                {cleanSkillName}
              </h2>

              <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-black/55 border border-[#facc15]/45 text-[11px] sm:text-xs font-medium text-[#fef9c3] shadow-[0_4px_16px_rgba(0,0,0,0.6)] max-w-[540px]">
                <Lightbulb className="w-3.5 h-3.5 text-[#facc15] shrink-0" />
                <span className="leading-snug">{meta.phase2CounterTip}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Impact Strobe & Sparks */}
        {entry.impactReady && (
          <>
            <div
              className="absolute inset-0 animate-ult-fullscreen-strobe"
              style={{ background: meta.phase2StrobeBg }}
            />
            <div
              className="absolute inset-0 animate-ult-fullscreen-strobe"
              style={{
                boxShadow: `inset 0 0 72px ${primaryHex}, inset 0 0 26px ${rimHex}`,
              }}
            />
            <div className="absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2">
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
                        idx % 3 === 0 ? '#ffffff' : idx % 3 === 1 ? secondaryHex : primaryHex,
                      boxShadow: `0 0 12px ${rimHex}, 0 0 22px ${primaryHex}`,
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
