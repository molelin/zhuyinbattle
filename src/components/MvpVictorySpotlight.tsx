import { useState, type CSSProperties } from 'react';
import { Check, Copy, Image as ImageIcon, RotateCcw } from 'lucide-react';
import { getTitleDef } from '../shared/achievements.ts';
import { JOBS } from '../shared/jobs.ts';
import type { BattleMvpSummary, BattleState } from '../shared/types.ts';
import { buildPartyTextRecap, copyTextResilient } from '../utils/battleReportPoster.ts';
import { sound } from '../utils/sound.ts';
import { BattleReportShareModal } from './BattleReportShareModal.tsx';
import { MvpAnalyticsCharts } from './MvpAnalyticsCharts.tsx';
import { HeroPixelSprite } from './PixelSprites.tsx';

type MvpBadgeVariant = 'crown_ace' | 'sacred_aegis' | 'shatter_crest' | 'tactical_lyre';

interface PixelBadgeSpec {
  variant: MvpBadgeVariant;
  primaryHex: string;
  glowHex: string;
  raysGradient: string;
  palette: Record<string, string>;
  rows: string[];
}

const PIXEL_MVP_BADGES: Record<MvpBadgeVariant, PixelBadgeSpec> = {
  crown_ace: {
    variant: 'crown_ace',
    primaryHex: '#facc15',
    glowHex: 'rgba(250, 204, 21, 0.55)',
    raysGradient:
      'conic-gradient(from 0deg, transparent 0deg 22deg, rgba(254, 240, 138, 0.48) 28deg 38deg, transparent 44deg 75deg, rgba(245, 158, 11, 0.42) 82deg 94deg, transparent 102deg 145deg, rgba(254, 240, 138, 0.48) 152deg 164deg, transparent 172deg 215deg, rgba(251, 113, 133, 0.34) 222deg 234deg, transparent 242deg 290deg, rgba(254, 240, 138, 0.45) 298deg 312deg, transparent 320deg 360deg)',
    palette: {
      '.': '',
      K: '#1a1412',
      D: '#92400e',
      G: '#eab308',
      Y: '#fef08a',
      W: '#fffbeb',
      R: '#f43f5e',
      C: '#38bdf8',
      S: '#cbd5e1',
    },
    rows: [
      '.......KK.......',
      '......KWWK......',
      '..KK..KYYK..KK..',
      '.KYYK.KGGK.KYYK.',
      '.KGGKKGGGGKKGGK.',
      '..KGGGGYYGGGGK..',
      '..KGGRYWWYRGGK..',
      '..KGGGRRRRGGGK..',
      '..KGGGGYYGGGGK..',
      '..KDDDDGGDDDDK..',
      '...KGGGGGGGGK...',
      '...KSSKKKKSSK...',
      '..KSSK.KK.KSSK..',
      '..KKK..KK..KKK..',
      '.......KK.......',
      '................',
    ],
  },
  sacred_aegis: {
    variant: 'sacred_aegis',
    primaryHex: '#34d399',
    glowHex: 'rgba(52, 211, 153, 0.55)',
    raysGradient:
      'conic-gradient(from 0deg, transparent 0deg 25deg, rgba(254, 240, 138, 0.48) 32deg 44deg, transparent 50deg 95deg, rgba(52, 211, 153, 0.45) 104deg 118deg, transparent 126deg 180deg, rgba(254, 240, 138, 0.46) 188deg 202deg, transparent 210deg 268deg, rgba(52, 211, 153, 0.45) 276deg 292deg, transparent 300deg 360deg)',
    palette: {
      '.': '',
      K: '#12181c',
      D: '#0f766e',
      E: '#34d399',
      G: '#eab308',
      Y: '#fef08a',
      W: '#ffffff',
    },
    rows: [
      '.......KK.......',
      '.....KKYYKK.....',
      '...KKGGGGGGKK...',
      '..KGGYYYYYYGGK..',
      '.KGGYEEWWEEYGGK.',
      '.KGYEEEWWEEEYGK.',
      '.KGYWWWWWWWWYGK.',
      '.KGYWWWWWWWWYGK.',
      '.KGYEEEWWEEEYGK.',
      '..KGYEEWWEEYGK..',
      '..KGGYEEEEYGGK..',
      '...KGGDDDDGGK...',
      '....KGGDDGGK....',
      '.....KGGGGK.....',
      '......KKKK......',
      '................',
    ],
  },
  shatter_crest: {
    variant: 'shatter_crest',
    primaryHex: '#38bdf8',
    glowHex: 'rgba(56, 189, 248, 0.58)',
    raysGradient:
      'conic-gradient(from 0deg, transparent 0deg 20deg, rgba(56, 189, 248, 0.5) 28deg 40deg, transparent 48deg 92deg, rgba(250, 204, 21, 0.46) 100deg 114deg, transparent 122deg 178deg, rgba(56, 189, 248, 0.5) 186deg 200deg, transparent 208deg 272deg, rgba(250, 204, 21, 0.44) 280deg 294deg, transparent 302deg 360deg)',
    palette: {
      '.': '',
      K: '#101522',
      B: '#0284c7',
      C: '#38bdf8',
      L: '#e0f2fe',
      G: '#f59e0b',
      Y: '#fef08a',
      W: '#ffffff',
    },
    rows: [
      '.......KK.......',
      '......KYYK......',
      '.....KYYWWK.....',
      '...KKGYYWKCKK...',
      '..KCCKYYKCLCCK..',
      '.KCCCKYKKCLLCCK.',
      '.KCCCKKKCCLLCCK.',
      '.KBBKKWWKBBBCCK.',
      '..KBBKYYKBBBBK..',
      '..KBBKYYKBBBBK..',
      '...KBKGYKBBBK...',
      '....KKYYKKBK....',
      '.....KYYKK......',
      '......KK........',
      '................',
      '................',
    ],
  },
  tactical_lyre: {
    variant: 'tactical_lyre',
    primaryHex: '#f472b6',
    glowHex: 'rgba(244, 114, 182, 0.55)',
    raysGradient:
      'conic-gradient(from 0deg, transparent 0deg 24deg, rgba(244, 114, 182, 0.46) 32deg 44deg, transparent 52deg 108deg, rgba(254, 240, 138, 0.46) 116deg 128deg, transparent 136deg 205deg, rgba(125, 211, 252, 0.44) 214deg 228deg, transparent 236deg 294deg, rgba(244, 114, 182, 0.44) 302deg 316deg, transparent 324deg 360deg)',
    palette: {
      '.': '',
      K: '#1a1220',
      P: '#ec4899',
      M: '#f472b6',
      G: '#eab308',
      Y: '#fef08a',
      C: '#7dd3fc',
      W: '#ffffff',
    },
    rows: [
      '.......KK.......',
      '......KWWK......',
      '...KK.KYYK.KK...',
      '..KGGK.KK.KGGK..',
      '.KGYGKCCCCKGYGK.',
      '.KGGKCMMMMCKGGK.',
      '.KGGKCWWWWCKGGK.',
      '..KGGKMPPMKGGK..',
      '..KGGKMPPMKGGK..',
      '...KGGKPPKGGK...',
      '....KGGGGGGK....',
      '.....KGGGGK.....',
      '....KGGYYGGK....',
      '....KKKKKKKK....',
      '................',
      '................',
    ],
  },
};

function resolveBadgeVariant(mvpBadge: string): MvpBadgeVariant {
  if (mvpBadge.includes('守護') || mvpBadge.includes('聖衛') || mvpBadge.includes('加護病房')) {
    return 'sacred_aegis';
  }
  if (mvpBadge.includes('破盾') || mvpBadge.includes('拆盾')) return 'shatter_crest';
  if (mvpBadge.includes('支援') || mvpBadge.includes('氣氛') || mvpBadge.includes('啦啦')) {
    return 'tactical_lyre';
  }
  return 'crown_ace';
}

function PixelMvpEmblemSvg({
  spec,
  size,
}: {
  spec: PixelBadgeSpec;
  size: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="pixel-art block"
      aria-hidden="true"
    >
      {spec.rows.map((row, y) =>
        Array.from(row).map((ch, x) => {
          const fill = spec.palette[ch];
          if (!fill) return null;
          return <rect key={`${x}_${y}`} x={x} y={y} width={1} height={1} fill={fill} />;
        }),
      )}
    </svg>
  );
}

function PixelStarSparkle({
  color,
  size = 10,
  className = '',
  style,
}: {
  color: string;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 5 5"
      shapeRendering="crispEdges"
      className={`pixel-art pointer-events-none ${className}`}
      style={style}
      aria-hidden="true"
    >
      <rect x="2" y="0" width="1" height="5" fill={color} />
      <rect x="0" y="2" width="5" height="1" fill={color} />
      <rect x="2" y="2" width="1" height="1" fill="#ffffff" />
    </svg>
  );
}

const STAGE_MOTES: Array<{ left: string; bottom: string; delay: string; drift: string; size: number }> = [
  { left: '14%', bottom: '12%', delay: '0s', drift: '-6px', size: 3 },
  { left: '28%', bottom: '8%', delay: '0.7s', drift: '8px', size: 4 },
  { left: '46%', bottom: '10%', delay: '1.35s', drift: '-4px', size: 3 },
  { left: '68%', bottom: '14%', delay: '0.4s', drift: '7px', size: 4 },
  { left: '84%', bottom: '10%', delay: '1.8s', drift: '-7px', size: 3 },
  { left: '56%', bottom: '6%', delay: '2.25s', drift: '5px', size: 3 },
];

interface MvpVictorySpotlightProps {
  mvpSummary: BattleMvpSummary;
  battle: BattleState;
  myCombatantId: string | null;
}

export function MvpVictorySpotlight({
  mvpSummary,
  battle,
  myCombatantId,
}: MvpVictorySpotlightProps) {
  const [replayKey, setReplayKey] = useState(0);
  const [showPosterModal, setShowPosterModal] = useState(false);
  const [copiedTextRecap, setCopiedTextRecap] = useState(false);

  const mvpJob = mvpSummary.jobId ? JOBS[mvpSummary.jobId] : null;
  const mvpTitle = getTitleDef(mvpSummary.titleId);
  const mvpStats = mvpSummary.stats;
  const totalSustain = mvpStats.healingDone + mvpStats.shieldGranted;
  const isMeMvp = mvpSummary.combatantId === myCombatantId;
  const avgDamagePerWord =
    mvpSummary.wordsSubmitted > 0
      ? Math.round(mvpStats.damageDealt / mvpSummary.wordsSubmitted)
      : 0;

  const badgeSpec = PIXEL_MVP_BADGES[resolveBadgeVariant(mvpSummary.mvpBadge)];
  const heroAccent = mvpJob?.accentHex ?? '#e0b354';
  const modeLabel =
    battle.mode === 'pvp'
      ? '多人競技 MVP'
      : battle.mode === 'coop'
        ? '多人討伐 MVP'
        : '冒險討伐 MVP';

  const handleReplayCloseup = () => {
    sound.playAchievement();
    setReplayKey((k) => k + 1);
  };

  return (
    <div className="space-y-3 animate-mvp-stage-reveal">
      {/* HERO CLOSE-UP STAGE + PIXEL BADGE RADIANCE CARD */}
      <div
        key={replayKey}
        className="relative overflow-hidden rounded-lg bg-gradient-to-br from-[#231c11] via-[#151825] to-[#0f1320] border border-[#e0b354]/85 p-4 space-y-3.5 shadow-[inset_0_1px_0_rgba(254,240,138,0.28),0_12px_32px_rgba(0,0,0,0.58)]"
      >
        {/* Subtle full-card entry sheen */}
        <div
          className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-[#fef08a]/15 to-transparent animate-mvp-curtain-sweep"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-stretch gap-4">
          {/* CINEMATIC HD-2D HERO CLOSE-UP STAGE */}
          <div className="relative shrink-0 self-center sm:self-auto w-full sm:w-44 h-40 sm:h-auto min-h-[164px] rounded-lg bg-[#0b0e18] border border-[#e0b354]/65 overflow-hidden flex flex-col items-center justify-end pb-3 shadow-[inset_0_0_24px_rgba(0,0,0,0.85)]">
            {/* Volumetric golden god-rays */}
            <div
              className="pointer-events-none absolute -top-6 left-1/4 w-16 h-56 hd2d-godray"
              style={{
                background: `linear-gradient(180deg, ${heroAccent}44 0%, rgba(254,240,138,0.16) 55%, transparent 100%)`,
              }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -top-8 right-1/4 w-12 h-56 hd2d-godray"
              style={{
                animationDelay: '1.6s',
                background:
                  'linear-gradient(180deg, rgba(254,240,138,0.28) 0%, rgba(224,179,84,0.08) 55%, transparent 100%)',
              }}
              aria-hidden="true"
            />

            {/* Backlit job-colored radial spotlight & shutter bloom */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at 50% 56%, ${heroAccent}52 0%, rgba(224,179,84,0.16) 44%, transparent 74%)`,
              }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-0 animate-mvp-shutter-flash"
              style={{
                background:
                  'radial-gradient(circle at 50% 52%, rgba(254,249,195,0.88) 0%, rgba(250,204,21,0.25) 48%, transparent 72%)',
              }}
              aria-hidden="true"
            />

            {/* Rotating pixel runic crest behind hero */}
            <svg
              width="124"
              height="124"
              viewBox="0 0 64 64"
              shapeRendering="crispEdges"
              className="pointer-events-none pixel-art absolute left-1/2 top-[52%] opacity-40 animate-mvp-rune-orbit"
              aria-hidden="true"
            >
              <circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke={heroAccent}
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <rect
                x="14"
                y="14"
                width="36"
                height="36"
                fill="none"
                stroke="#fde047"
                strokeWidth="1"
                strokeDasharray="4 4"
                transform="rotate(45 32 32)"
              />
              <rect x="31" y="2" width="2" height="4" fill="#fef08a" />
              <rect x="31" y="58" width="2" height="4" fill="#fef08a" />
              <rect x="2" y="31" width="4" height="2" fill="#fef08a" />
              <rect x="58" y="31" width="4" height="2" fill="#fef08a" />
            </svg>

            {/* Diorama floor illumination */}
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-14 hd2d-diorama-floor"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 w-24 h-4 rounded-full blur-md opacity-75"
              style={{ backgroundColor: heroAccent }}
              aria-hidden="true"
            />

            {/* Rising pixel light motes */}
            {STAGE_MOTES.map((mote, idx) => (
              <span
                key={idx}
                className="pointer-events-none absolute block animate-mvp-mote"
                style={
                  {
                    left: mote.left,
                    bottom: mote.bottom,
                    width: `${mote.size}px`,
                    height: `${mote.size}px`,
                    backgroundColor: idx % 2 === 0 ? '#fef08a' : heroAccent,
                    boxShadow: `0 0 6px ${idx % 2 === 0 ? '#facc15' : heroAccent}`,
                    animationDelay: mote.delay,
                    '--mvp-drift': mote.drift,
                  } as CSSProperties
                }
                aria-hidden="true"
              />
            ))}

            {/* Animated Hero Close-Up Portrait */}
            <div
              className="relative z-10 animate-mvp-hero-closeup"
              style={{
                filter: `drop-shadow(0 8px 10px rgba(0, 0, 0, 0.9)) drop-shadow(0 0 12px ${heroAccent}66)`,
              }}
            >
              <HeroPixelSprite
                jobId={mvpSummary.jobId ?? 'warrior'}
                size={104}
                facing="right"
              />
            </div>

            {/* Crisp pixel corner brackets */}
            <span className="pointer-events-none absolute top-1.5 left-1.5 w-2.5 h-2.5 border-t-2 border-l-2 border-[#fde047]/80" aria-hidden="true" />
            <span className="pointer-events-none absolute top-1.5 right-1.5 w-2.5 h-2.5 border-t-2 border-r-2 border-[#fde047]/80" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-1.5 left-1.5 w-2.5 h-2.5 border-b-2 border-l-2 border-[#fde047]/80" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-1.5 right-1.5 w-2.5 h-2.5 border-b-2 border-r-2 border-[#fde047]/80" aria-hidden="true" />

            {/* Interactive Replay Close-Up Button */}
            <button
              type="button"
              onClick={handleReplayCloseup}
              title="重播 MVP 英雄特寫與徽章光效"
              className="absolute top-2 right-2 z-20 inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0c101b]/85 border border-[#e0b354]/45 text-[10px] font-semibold text-[#fde68a] hover:border-[#facc15] hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>重播特寫</span>
            </button>

            {/* Stage bottom caption */}
            <div className="relative z-10 mt-0.5 text-[10px] font-mono tracking-wider text-[#fde68a]/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
              {mvpJob ? `${mvpJob.englishName.toUpperCase()} · ${mvpJob.name}` : 'TRAVELER MVP'}
            </div>
          </div>

          {/* RIGHT COLUMN: PIXEL MVP BADGE GLOW + IDENTITY + REASON */}
          <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
            {/* Pixel Badge with Rotating Sunburst Rays, Metallic Glint & Twinkling Pixel Stars */}
            <div className="flex items-center gap-3">
              <div className="relative shrink-0 w-14 h-14 flex items-center justify-center">
                {/* Rotating golden starburst rays */}
                <div
                  className="pointer-events-none absolute left-1/2 top-1/2 w-[74px] h-[74px] rounded-full animate-mvp-badge-rays"
                  style={{ background: badgeSpec.raysGradient }}
                  aria-hidden="true"
                />
                {/* Expanding pixel-diamond impact ring */}
                <div
                  className="pointer-events-none absolute left-1/2 top-1/2 w-10 h-10 border border-[#fef08a]/90 animate-mvp-badge-ring"
                  aria-hidden="true"
                />
                {/* Soft radiant halo */}
                <div
                  className="pointer-events-none absolute inset-1 rounded-full blur-md opacity-70 animate-hd2d-halo"
                  style={{ backgroundColor: badgeSpec.glowHex }}
                  aria-hidden="true"
                />

                {/* Pixel Emblem Frame with Metallic Sweep */}
                <div className="relative z-10 w-12 h-12 rounded-md bg-[#12101a]/95 border border-[#facc15]/80 flex items-center justify-center overflow-hidden animate-mvp-badge-stamp shadow-[inset_0_1px_0_rgba(255,251,235,0.35)]">
                  <PixelMvpEmblemSvg spec={badgeSpec} size={36} />
                  <div
                    className="pointer-events-none absolute inset-y-0 -left-full w-3/4 bg-gradient-to-r from-transparent via-white/65 to-transparent animate-mvp-badge-glint"
                    aria-hidden="true"
                  />
                </div>

                {/* Twinkling 4-point pixel stars */}
                <PixelStarSparkle
                  color="#fef08a"
                  size={10}
                  className="absolute -top-1 -right-0.5 z-20 animate-mvp-sparkle"
                />
                <PixelStarSparkle
                  color={badgeSpec.primaryHex}
                  size={8}
                  className="absolute -bottom-0.5 -left-1 z-20 animate-mvp-sparkle"
                  style={{ animationDelay: '0.85s' }}
                />
                <PixelStarSparkle
                  color="#ffffff"
                  size={7}
                  className="absolute top-1.5 -left-1.5 z-20 animate-mvp-sparkle"
                  style={{ animationDelay: '1.45s' }}
                />
              </div>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                  <span className="font-bold tracking-wide" style={{ color: badgeSpec.primaryHex }}>
                    {modeLabel}
                  </span>
                  <div className="font-mono tabular-nums text-[11px] font-bold text-[#fde047]">
                    綜合貢獻 {mvpSummary.mvpScore.toLocaleString()} 分
                  </div>
                </div>

                {/* Large Hero MVP Creative Title */}
                <div
                  className="font-display text-xl sm:text-2xl font-black tracking-wide text-[#fef08a] leading-tight"
                  style={{ textShadow: `0 0 14px ${badgeSpec.glowHex}` }}
                >
                  《{mvpSummary.mvpBadge}》
                </div>

                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  {mvpTitle && (
                    <span
                      className="text-xs sm:text-sm font-bold"
                      style={{ color: mvpTitle.colorHex }}
                    >
                      {mvpTitle.name}
                    </span>
                  )}
                  <span className="font-display text-lg sm:text-xl font-black text-[#f3efe6] truncate">
                    {mvpSummary.name}
                  </span>
                  {isMeMvp && (
                    <span className="text-xs font-bold text-[#fde047]">(你)</span>
                  )}
                  {mvpSummary.isBot && (
                    <span className="text-[11px] font-mono text-[#94a3b8]">[AI]</span>
                  )}
                  {mvpJob && (
                    <span
                      className="text-xs font-semibold"
                      style={{ color: mvpJob.accentHex }}
                    >
                      · {mvpJob.name}
                    </span>
                  )}
                  {battle.mode === 'pvp' && (
                    <span
                      className={`text-xs font-bold ${
                        mvpSummary.team === 'red' ? 'text-[#fb7185]' : 'text-[#38bdf8]'
                      }`}
                    >
                      · {mvpSummary.team === 'red' ? '紅隊' : '藍隊'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* MVP Primary Reason */}
            <div className="rounded-md bg-[#0c1019]/88 border border-[#2b344b] px-3 py-2.5 space-y-1">
              <div className="text-[11px] font-semibold text-[#e0b354]">
                MVP 獲選原因
              </div>
              <p className="text-xs sm:text-[13px] text-[#f3efe6] leading-relaxed">
                {mvpSummary.primaryReason}
              </p>
              {mvpSummary.reasonHighlights.length > 0 && (
                <div className="text-[11px] text-[#aeb8cc] font-mono tabular-nums pt-0.5">
                  {mvpSummary.reasonHighlights.join(' · ')}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* MVP Core Stats Strip */}
        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5 font-mono tabular-nums">
          <div
            className="rounded-md bg-[#0e121d] border border-[#273046] px-2.5 py-2 animate-mvp-stat-rise"
            style={{ animationDelay: '60ms' }}
          >
            <div className="text-[10px] text-[#94a3b8]">總輸出傷害</div>
            <div className="text-base font-bold text-[#fb7185] mt-0.5">
              {mvpStats.damageDealt.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#cbd5e1] mt-0.5">
              {mvpSummary.rankings.length > 1
                ? `佔勝隊 ${mvpSummary.damageSharePct}%`
                : `詞均 ${avgDamagePerWord.toLocaleString()}`}
            </div>
          </div>

          <div
            className="rounded-md bg-[#0e121d] border border-[#273046] px-2.5 py-2 animate-mvp-stat-rise"
            style={{ animationDelay: '110ms' }}
          >
            <div className="text-[10px] text-[#94a3b8]">破盾 / BREAK</div>
            <div className="text-base font-bold text-[#facc15] mt-0.5">
              {mvpStats.shieldsBroken} 層 / {mvpStats.breaksTriggered} 次
            </div>
            <div className="text-[10px] text-[#cbd5e1] mt-0.5">
              弱點命中 {mvpStats.weaknessHits} 次
            </div>
          </div>

          <div
            className="rounded-md bg-[#0e121d] border border-[#273046] px-2.5 py-2 animate-mvp-stat-rise"
            style={{ animationDelay: '160ms' }}
          >
            <div className="text-[10px] text-[#94a3b8]">最高單擊</div>
            <div className="text-base font-bold text-[#7dd3fc] mt-0.5">
              {mvpStats.highestSingleHit.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#cbd5e1] mt-0.5 truncate">
              {mvpStats.bestWord
                ? `「${mvpStats.bestWord}」${mvpStats.bestWordDamage ?? mvpStats.highestSingleHit}`
                : `詠唱 ${mvpSummary.wordsSubmitted} 詞`}
            </div>
          </div>

          <div
            className="rounded-md bg-[#0e121d] border border-[#273046] px-2.5 py-2 animate-mvp-stat-rise"
            style={{ animationDelay: '210ms' }}
          >
            <div className="text-[10px] text-[#94a3b8]">
              {totalSustain > 0 ? '治療＆護盾' : '詠唱 / 技能'}
            </div>
            <div className="text-base font-bold text-[#34d399] mt-0.5">
              {totalSustain > 0
                ? totalSustain.toLocaleString()
                : `${mvpSummary.wordsSubmitted} 詞 / ${mvpStats.skillsCast} 技`}
            </div>
            <div className="text-[10px] text-[#cbd5e1] mt-0.5">
              {totalSustain > 0
                ? `${mvpSummary.wordsSubmitted} 詞 · ${mvpStats.skillsCast} 技`
                : `戰術支援 ${mvpStats.partySupportCount} 次`}
            </div>
          </div>
        </div>

        {/* One-Click Battle Report Poster & Party Text Recap Share Bar */}
        <div className="relative z-10 flex flex-wrap items-center gap-2 pt-1.5 border-t border-[#e0b354]/20">
          <button
            type="button"
            onClick={() => {
              sound.playConfirm();
              setShowPosterModal(true);
            }}
            className="flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-md bg-gradient-to-r from-[#d4a23c] via-[#e6bc61] to-[#d4a23c] text-[#11131a] text-xs sm:text-sm font-black hover:brightness-110 shadow-[0_0_18px_rgba(224,179,84,0.32)] active:scale-[0.98] transition-all cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 shrink-0" />
            <span>一鍵產生 MVP 戰報圖卡</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const text = buildPartyTextRecap(battle, mvpSummary);
              void copyTextResilient(text).then((ok) => {
                if (ok) {
                  sound.playConfirm();
                  setCopiedTextRecap(true);
                  window.setTimeout(() => setCopiedTextRecap(false), 2000);
                }
              });
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-md border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              copiedTextRecap
                ? 'bg-[#0e2a21] border-[#34d399] text-[#a7f3d0]'
                : 'bg-[#151b2b] border-[#e0b354]/55 text-[#fde68a] hover:bg-[#1e263b]'
            }`}
          >
            {copiedTextRecap ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#34d399]" />
                <span>已複製文字戰報！</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>複製文字戰報</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ANIMATED CHARTS (RADAR + WORD MIX DONUT + CONTRIBUTION BARS) & CREATIVE AWARDS WALL */}
      <MvpAnalyticsCharts
        mvpSummary={mvpSummary}
        battle={battle}
        myCombatantId={myCombatantId}
        replayKey={replayKey}
      />

      {showPosterModal && (
        <BattleReportShareModal
          battle={battle}
          mvpSummary={mvpSummary}
          myCombatantId={myCombatantId}
          onClose={() => setShowPosterModal(false)}
        />
      )}
    </div>
  );
}
