import { useState, type CSSProperties } from 'react';
import type { JobId } from '../shared/types.ts';
import { useChromaKeyedCombatVfx } from '../utils/chromaKeyVfx.ts';
import type { CombatVfxAssetKey } from '../utils/stageAssets.ts';

export type HitReactionKind = 'normal' | 'crit' | 'heavy' | 'guard' | 'break';

export interface HitReactionState {
  kind: HitReactionKind;
  timestamp: number;
  isInvincible?: boolean;
}

export type UnitStatusBurstKind = 'heal' | 'poison' | 'burn' | 'buff_atk' | 'debuff_def';

export interface UnitStatusBurst {
  id: string;
  kind: UnitStatusBurstKind;
  timestamp: number;
}

export function ChromaCombatVfxImg({
  assetKey,
  className = '',
  style,
  alt = '',
}: {
  assetKey: CombatVfxAssetKey;
  className?: string;
  style?: CSSProperties;
  alt?: string;
}) {
  const url = useChromaKeyedCombatVfx(assetKey);
  if (!url) return null;
  return (
    <img
      src={url}
      alt={alt}
      draggable={false}
      referrerPolicy="no-referrer"
      className={`pixel-art object-contain select-none pointer-events-none ${className}`}
      style={{ imageRendering: 'pixelated', ...style }}
    />
  );
}

/**
 * Crisp 32-bit pixel status badge displayed next to Hero or Boss HP bars.
 */
export function StatusIconBadge({
  assetKey,
  label,
  seconds,
  toneClass,
  size = 'sm',
}: {
  assetKey: 'status_poison' | 'status_burn' | 'status_buff_atk' | 'status_debuff_def';
  label: string;
  seconds?: number;
  toneClass: string;
  size?: 'sm' | 'md';
}) {
  const iconCls = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  return (
    <span
      title={seconds ? `${label}（剩餘 ${seconds} 秒）` : label}
      className={`inline-flex items-center gap-0.5 rounded border px-1 py-0.5 leading-none font-mono font-bold shadow-sm ${toneClass}`}
    >
      <ChromaCombatVfxImg
        assetKey={assetKey}
        className={`${iconCls} shrink-0 animate-status-icon-bob`}
      />
      <span className={size === 'md' ? 'text-[10px]' : 'text-[9px]'}>
        {label}
        {typeof seconds === 'number' && seconds > 0 ? ` ${seconds}s` : ''}
      </span>
    </span>
  );
}

interface DebrisSpec {
  x: string;
  y: string;
  rot: string;
  size: number;
  delay: number;
  color: string;
  shape: 'leaf' | 'chip' | 'ember' | 'diamond' | 'spark' | 'note' | 'feather' | 'shard';
  symbol?: string;
}

function getBossHitDebris(monsterKey: string, isHeavy: boolean): DebrisSpec[] {
  const count = isHeavy ? 9 : 6;
  if (monsterKey === 'forest_treant' || monsterKey === 'forest_wolf') {
    const specs: DebrisSpec[] = [
      { x: '-58px', y: '-54px', rot: '-42deg', size: 11, delay: 0, color: '#4ade80', shape: 'leaf' },
      { x: '66px', y: '-48px', rot: '58deg', size: 10, delay: 25, color: '#84cc16', shape: 'leaf' },
      { x: '48px', y: '-72px', rot: '22deg', size: 9, delay: 40, color: '#a3e635', shape: 'leaf' },
      { x: '-44px', y: '24px', rot: '-65deg', size: 8, delay: 20, color: '#92400e', shape: 'chip' },
      { x: '74px', y: '12px', rot: '35deg', size: 9, delay: 45, color: '#78350f', shape: 'chip' },
      { x: '18px', y: '-82px', rot: '-18deg', size: 10, delay: 55, color: '#4ade80', shape: 'leaf' },
      { x: '-68px', y: '-12px', rot: '-80deg', size: 8, delay: 30, color: '#bef264', shape: 'leaf' },
      { x: '84px', y: '-22px', rot: '72deg', size: 9, delay: 65, color: '#65a30d', shape: 'chip' },
      { x: '-22px', y: '-78px', rot: '45deg', size: 10, delay: 75, color: '#86efac', shape: 'leaf' },
    ];
    return specs.slice(0, count);
  }

  if (monsterKey === 'ember_drake' || monsterKey === 'ember_sentinel') {
    const specs: DebrisSpec[] = [
      { x: '-62px', y: '-62px', rot: '-35deg', size: 8, delay: 0, color: '#fef08a', shape: 'ember' },
      { x: '72px', y: '-56px', rot: '40deg', size: 9, delay: 20, color: '#f97316', shape: 'ember' },
      { x: '34px', y: '-84px', rot: '18deg', size: 7, delay: 35, color: '#ef4444', shape: 'ember' },
      { x: '-48px', y: '20px', rot: '-55deg', size: 8, delay: 15, color: '#fb923c', shape: 'ember' },
      { x: '82px', y: '6px', rot: '64deg', size: 10, delay: 45, color: '#fde047', shape: 'ember' },
      { x: '-20px', y: '-76px', rot: '-12deg', size: 8, delay: 50, color: '#f97316', shape: 'ember' },
      { x: '58px', y: '34px', rot: '78deg', size: 7, delay: 30, color: '#ef4444', shape: 'ember' },
      { x: '-74px', y: '-18px', rot: '-72deg', size: 9, delay: 60, color: '#fef08a', shape: 'ember' },
      { x: '12px', y: '-92px', rot: '10deg', size: 8, delay: 70, color: '#fb923c', shape: 'ember' },
    ];
    return specs.slice(0, count);
  }

  // astral_archon / astral_wraith
  const specs: DebrisSpec[] = [
    { x: '-64px', y: '-56px', rot: '-45deg', size: 10, delay: 0, color: '#e0f2fe', shape: 'diamond' },
    { x: '70px', y: '-52px', rot: '45deg', size: 11, delay: 20, color: '#38bdf8', shape: 'diamond' },
    { x: '26px', y: '-84px', rot: '20deg', size: 9, delay: 35, color: '#fde047', shape: 'diamond' },
    { x: '-52px', y: '22px', rot: '-60deg', size: 10, delay: 15, color: '#c084fc', shape: 'diamond' },
    { x: '78px', y: '14px', rot: '50deg', size: 9, delay: 40, color: '#818cf8', shape: 'diamond' },
    { x: '-18px', y: '-78px', rot: '-25deg', size: 8, delay: 50, color: '#38bdf8', shape: 'diamond' },
    { x: '62px', y: '-24px', rot: '68deg', size: 10, delay: 30, color: '#fef08a', shape: 'diamond' },
    { x: '-76px', y: '-14px', rot: '-70deg', size: 9, delay: 55, color: '#a855f7', shape: 'diamond' },
    { x: '42px', y: '38px', rot: '30deg', size: 8, delay: 65, color: '#e0f2fe', shape: 'diamond' },
  ];
  return specs.slice(0, count);
}

function getHeroHitDebris(jobId: JobId, facing: 'left' | 'right', isHeavy: boolean): DebrisSpec[] {
  const dir = facing === 'right' ? -1 : 1; // Particles fly backward away from incoming hit
  const count = isHeavy ? 6 : 4;
  let specs: DebrisSpec[];

  if (jobId === 'warrior') {
    specs = [
      { x: `${dir * 34}px`, y: '-34px', rot: `${dir * 38}deg`, size: 8, delay: 0, color: '#fef08a', shape: 'spark' },
      { x: `${dir * 46}px`, y: '-12px', rot: `${dir * 65}deg`, size: 7, delay: 20, color: '#cbd5e1', shape: 'spark' },
      { x: `${dir * 28}px`, y: '18px', rot: `${dir * 120}deg`, size: 7, delay: 35, color: '#f97316', shape: 'spark' },
      { x: `${-dir * 18}px`, y: '-38px', rot: `${-dir * 25}deg`, size: 8, delay: 15, color: '#fde047', shape: 'spark' },
      { x: `${dir * 52}px`, y: '-26px', rot: `${dir * 50}deg`, size: 9, delay: 45, color: '#ffffff', shape: 'spark' },
      { x: `${dir * 38}px`, y: '26px', rot: `${dir * 140}deg`, size: 7, delay: 55, color: '#fb923c', shape: 'spark' },
    ];
  } else if (jobId === 'scholar') {
    specs = [
      { x: `${dir * 38}px`, y: '-38px', rot: '45deg', size: 8, delay: 0, color: '#38bdf8', shape: 'diamond' },
      { x: `${dir * 48}px`, y: '-10px', rot: '25deg', size: 7, delay: 25, color: '#bae6fd', shape: 'diamond' },
      { x: `${dir * 30}px`, y: '18px', rot: '60deg', size: 8, delay: 40, color: '#fde047', shape: 'diamond' },
      { x: `${-dir * 14}px`, y: '-42px', rot: '15deg', size: 7, delay: 15, color: '#7dd3fc', shape: 'diamond' },
      { x: `${dir * 56}px`, y: '-28px', rot: '45deg', size: 9, delay: 50, color: '#e0f2fe', shape: 'diamond' },
      { x: `${dir * 42}px`, y: '24px', rot: '35deg', size: 7, delay: 60, color: '#38bdf8', shape: 'diamond' },
    ];
  } else if (jobId === 'cleric') {
    specs = [
      { x: `${dir * 36}px`, y: '-40px', rot: `${dir * 24}deg`, size: 9, delay: 0, color: '#fef08a', shape: 'feather' },
      { x: `${dir * 48}px`, y: '-14px', rot: `${dir * 45}deg`, size: 8, delay: 25, color: '#fde047', shape: 'feather' },
      { x: `${dir * 28}px`, y: '16px', rot: `${dir * -20}deg`, size: 8, delay: 40, color: '#ffffff', shape: 'diamond' },
      { x: `${-dir * 16}px`, y: '-36px', rot: `${-dir * 30}deg`, size: 7, delay: 15, color: '#fef9c3', shape: 'feather' },
      { x: `${dir * 54}px`, y: '-30px', rot: `${dir * 52}deg`, size: 9, delay: 45, color: '#facc15', shape: 'diamond' },
      { x: `${dir * 36}px`, y: '24px', rot: `${dir * 18}deg`, size: 8, delay: 55, color: '#fef08a', shape: 'feather' },
    ];
  } else if (jobId === 'hunter') {
    specs = [
      { x: `${dir * 42}px`, y: '-34px', rot: `${dir * 42}deg`, size: 9, delay: 0, color: '#34d399', shape: 'leaf' },
      { x: `${dir * 52}px`, y: '-8px', rot: `${dir * 68}deg`, size: 8, delay: 20, color: '#a7f3d0', shape: 'spark' },
      { x: `${dir * 32}px`, y: '18px', rot: `${dir * 18}deg`, size: 8, delay: 35, color: '#4ade80', shape: 'leaf' },
      { x: `${-dir * 14}px`, y: '-36px', rot: `${-dir * 28}deg`, size: 7, delay: 15, color: '#6ee7b7', shape: 'spark' },
      { x: `${dir * 58}px`, y: '-22px', rot: `${dir * 54}deg`, size: 9, delay: 45, color: '#d1fae5', shape: 'leaf' },
      { x: `${dir * 40}px`, y: '24px', rot: `${dir * 30}deg`, size: 7, delay: 55, color: '#34d399', shape: 'spark' },
    ];
  } else if (jobId === 'thief') {
    specs = [
      { x: `${dir * 44}px`, y: '-32px', rot: `${dir * 48}deg`, size: 9, delay: 0, color: '#c084fc', shape: 'diamond' },
      { x: `${dir * 56}px`, y: '-6px', rot: `${dir * 75}deg`, size: 8, delay: 20, color: '#f0abfc', shape: 'spark' },
      { x: `${dir * 34}px`, y: '18px', rot: `${dir * 115}deg`, size: 8, delay: 35, color: '#a855f7', shape: 'diamond' },
      { x: `${-dir * 16}px`, y: '-34px', rot: `${-dir * 32}deg`, size: 7, delay: 15, color: '#e879f9', shape: 'spark' },
      { x: `${dir * 60}px`, y: '-22px', rot: `${dir * 60}deg`, size: 9, delay: 45, color: '#d8b4fe', shape: 'diamond' },
      { x: `${dir * 42}px`, y: '22px', rot: `${dir * 135}deg`, size: 8, delay: 55, color: '#9333ea', shape: 'spark' },
    ];
  } else {
    specs = [
      { x: `${dir * 38}px`, y: '-40px', rot: `${dir * 22}deg`, size: 15, delay: 0, color: '#f9a8d4', shape: 'note', symbol: '♪' },
      { x: `${dir * 50}px`, y: '-12px', rot: `${dir * -16}deg`, size: 14, delay: 25, color: '#fef08a', shape: 'note', symbol: '♫' },
      { x: `${dir * 30}px`, y: '16px', rot: `${dir * 30}deg`, size: 13, delay: 40, color: '#f472b6', shape: 'note', symbol: '♪' },
      { x: `${-dir * 16}px`, y: '-36px', rot: `${-dir * 18}deg`, size: 8, delay: 15, color: '#fde68a', shape: 'diamond' },
      { x: `${dir * 56}px`, y: '-28px', rot: `${dir * 24}deg`, size: 15, delay: 45, color: '#fbcfe8', shape: 'note', symbol: '♬' },
      { x: `${dir * 40}px`, y: '24px', rot: `${dir * -20}deg`, size: 8, delay: 55, color: '#ec4899', shape: 'diamond' },
    ];
  }

  return specs.slice(0, count);
}

const BREAK_SHARDS: DebrisSpec[] = [
  { x: '-84px', y: '-68px', rot: '-140deg', size: 15, delay: 0, color: '#fef08a', shape: 'shard' },
  { x: '86px', y: '-64px', rot: '135deg', size: 14, delay: 15, color: '#facc15', shape: 'shard' },
  { x: '-96px', y: '8px', rot: '-190deg', size: 13, delay: 25, color: '#38bdf8', shape: 'shard' },
  { x: '98px', y: '14px', rot: '175deg', size: 14, delay: 20, color: '#fde047', shape: 'shard' },
  { x: '-58px', y: '72px', rot: '-110deg', size: 12, delay: 35, color: '#f59e0b', shape: 'shard' },
  { x: '64px', y: '68px', rot: '125deg', size: 13, delay: 30, color: '#fef9c3', shape: 'shard' },
  { x: '0px', y: '-96px', rot: '95deg', size: 15, delay: 10, color: '#facc15', shape: 'shard' },
  { x: '24px', y: '-84px', rot: '-85deg', size: 11, delay: 40, color: '#7dd3fc', shape: 'shard' },
];

function renderDebrisPiece(piece: DebrisSpec, idx: number) {
  const style = {
    '--debris-x': piece.x,
    '--debris-y': piece.y,
    '--debris-rot': piece.rot,
    animationDelay: `${piece.delay}ms`,
  } as CSSProperties;

  if (piece.shape === 'note') {
    return (
      <span
        key={idx}
        className="absolute left-1/2 top-1/2 font-black select-none animate-hit-debris"
        style={{
          ...style,
          fontSize: `${piece.size}px`,
          color: piece.color,
          textShadow: `0 0 10px ${piece.color}`,
        }}
      >
        {piece.symbol ?? '♪'}
      </span>
    );
  }

  if (piece.shape === 'shard') {
    return (
      <span
        key={idx}
        className="absolute left-1/2 top-1/2 animate-shield-shard"
        style={{
          ...style,
          width: `${piece.size}px`,
          height: `${piece.size * 1.35}px`,
          background: `linear-gradient(135deg, #ffffff 0%, ${piece.color} 55%, #b45309 100%)`,
          clipPath: 'polygon(50% 0%, 100% 38%, 74% 100%, 18% 82%, 0% 34%)',
          boxShadow: `0 0 12px ${piece.color}`,
        }}
      />
    );
  }

  if (piece.shape === 'leaf') {
    return (
      <span
        key={idx}
        className="absolute left-1/2 top-1/2 animate-hit-debris"
        style={{
          ...style,
          width: `${piece.size}px`,
          height: `${Math.round(piece.size * 0.62)}px`,
          backgroundColor: piece.color,
          borderRadius: '75% 0 75% 0',
          boxShadow: `0 0 8px ${piece.color}`,
        }}
      />
    );
  }

  if (piece.shape === 'feather') {
    return (
      <span
        key={idx}
        className="absolute left-1/2 top-1/2 animate-hit-debris"
        style={{
          ...style,
          width: `${Math.round(piece.size * 0.45)}px`,
          height: `${piece.size * 1.4}px`,
          background: `linear-gradient(180deg, #ffffff 0%, ${piece.color} 70%, transparent 100%)`,
          borderRadius: '9999px',
          boxShadow: `0 0 10px ${piece.color}`,
        }}
      />
    );
  }

  if (piece.shape === 'diamond') {
    return (
      <span
        key={idx}
        className="absolute left-1/2 top-1/2 animate-hit-debris"
        style={{
          ...style,
          width: `${piece.size}px`,
          height: `${piece.size}px`,
          backgroundColor: piece.color,
          clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
          boxShadow: `0 0 10px ${piece.color}`,
        }}
      />
    );
  }

  if (piece.shape === 'spark') {
    return (
      <span
        key={idx}
        className="absolute left-1/2 top-1/2 animate-hit-debris"
        style={{
          ...style,
          width: '3px',
          height: `${piece.size * 1.65}px`,
          background: `linear-gradient(180deg, #ffffff 0%, ${piece.color} 72%, transparent 100%)`,
          borderRadius: '2px',
          boxShadow: `0 0 10px ${piece.color}`,
        }}
      />
    );
  }

  // chip / ember
  return (
    <span
      key={idx}
      className="absolute left-1/2 top-1/2 animate-hit-debris"
      style={{
        ...style,
        width: `${piece.size}px`,
        height: `${piece.shape === 'chip' ? Math.round(piece.size * 0.72) : piece.size}px`,
        backgroundColor: piece.color,
        borderRadius: piece.shape === 'ember' ? '9999px' : '2px',
        boxShadow: piece.shape === 'ember' ? `0 0 12px ${piece.color}` : '0 2px 4px rgba(0,0,0,0.65)',
      }}
    />
  );
}

/**
 * Anchored local impact VFX overlay rendered directly on a Hero or Boss sprite when hit / guarded / broken.
 */
export function UnitHitReactionOverlay({
  reaction,
  isBoss,
  jobId,
  monsterKey,
  facing,
}: {
  reaction: HitReactionState;
  isBoss: boolean;
  jobId?: JobId;
  monsterKey?: string;
  facing: 'left' | 'right';
}) {
  const [barrierFailed, setBarrierFailed] = useState(false);
  const aegisBarrierUrl = useChromaKeyedCombatVfx('aegis_barrier');

  // 1. Guard / Invincible Deflect Ripple
  if (reaction.kind === 'guard') {
    const isInv = Boolean(reaction.isInvincible);
    const primary = isInv ? '#fde047' : '#34d399';
    const secondary = isInv ? '#fef9c3' : '#a7f3d0';
    const shieldSide = facing === 'right' ? 'right-[-16px]' : 'left-[-16px]';
    const deflectSparks: DebrisSpec[] = [
      { x: `${facing === 'right' ? 30 : -30}px`, y: '-32px', rot: '30deg', size: 8, delay: 0, color: primary, shape: 'spark' },
      { x: `${facing === 'right' ? 42 : -42}px`, y: '0px', rot: '88deg', size: 8, delay: 25, color: secondary, shape: 'spark' },
      { x: `${facing === 'right' ? 28 : -28}px`, y: '30px', rot: '140deg', size: 7, delay: 40, color: primary, shape: 'spark' },
      { x: `${facing === 'right' ? 18 : -18}px`, y: '-44px', rot: '12deg', size: 7, delay: 15, color: '#ffffff', shape: 'diamond' },
    ];

    return (
      <div key={reaction.timestamp} className="absolute inset-0 pointer-events-none z-30">
        {/* Directional HD-2D Crystalline Hexagonal Deflect Barrier */}
        <div className={`absolute top-1/2 -translate-y-1/2 ${shieldSide} animate-guard-ripple`}>
          {aegisBarrierUrl && !barrierFailed ? (
            <img
              src={aegisBarrierUrl}
              alt={isInv ? '聖城無敵格擋結界' : '護盾彈開結界'}
              draggable={false}
              referrerPolicy="no-referrer"
              onError={() => setBarrierFailed(true)}
              className={`pixel-art object-contain select-none pointer-events-none ${
                isBoss ? 'w-28 h-28 sm:w-32 sm:h-32' : 'w-20 h-20 sm:w-24 sm:h-24'
              }`}
              style={{
                imageRendering: 'pixelated',
                filter: isInv
                  ? 'hue-rotate(-95deg) saturate(1.25) brightness(1.18) drop-shadow(0 0 22px rgba(250,204,21,0.95))'
                  : 'drop-shadow(0 0 18px rgba(52,211,153,0.9))',
              }}
            />
          ) : (
            <svg width={isBoss ? 110 : 72} height={isBoss ? 110 : 72} viewBox="0 0 72 72" fill="none">
              <polygon
                points="36,4 62,19 62,53 36,68 10,53 10,19"
                fill={isInv ? 'rgba(250,204,21,0.22)' : 'rgba(52,211,153,0.2)'}
                stroke={primary}
                strokeWidth="3.2"
              />
              <polygon
                points="36,13 54,23 54,49 36,59 18,49 18,23"
                stroke={secondary}
                strokeWidth="1.8"
                strokeDasharray="6 4"
              />
            </svg>
          )}
        </div>
        {deflectSparks.map(renderDebrisPiece)}
        {/* Explicit Non-Color Guard Cue */}
        <div
          className={`absolute -top-4 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded text-[10px] font-display font-black whitespace-nowrap animate-guard-tag border ${
            isInv
              ? 'bg-[#36260b]/95 border-[#fde047] text-[#fef08a]'
              : 'bg-[#0c2d22]/95 border-[#34d399] text-[#a7f3d0]'
          }`}
        >
          {isInv ? '聖城格擋' : '護盾彈開'}
        </div>
      </div>
    );
  }

  // 2. Boss / PvP Shield Break Shatter Explosion (uses vfx_shield_break.png!)
  if (reaction.kind === 'break') {
    const bossDebris = getBossHitDebris(monsterKey ?? 'forest_treant', true);
    return (
      <div key={reaction.timestamp} className="absolute inset-0 pointer-events-none z-30">
        <div
          className={`absolute left-1/2 top-1/2 animate-vfx-shield-break ${
            isBoss ? 'w-44 h-44 sm:w-52 sm:h-52' : 'w-28 h-28 sm:w-32 sm:h-32'
          }`}
        >
          <ChromaCombatVfxImg
            assetKey="shield_break"
            className="w-full h-full"
            style={{ filter: 'drop-shadow(0 0 20px rgba(56,189,248,0.92))' }}
          />
        </div>
        <div className="absolute left-1/2 top-1/2 w-40 h-40 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-[#38bdf8] shadow-[0_0_28px_#38bdf8] animate-hit-impact-ring" />
        {BREAK_SHARDS.map(renderDebrisPiece)}
        {bossDebris.slice(0, 5).map((d, i) => renderDebrisPiece(d, i + 20))}
      </div>
    );
  }

  // 3. Normal & Crit / Heavy Impact Burst (uses vfx_hit_normal.png & vfx_hit_crit.png!)
  const isCritOrHeavy = reaction.kind === 'crit' || reaction.kind === 'heavy';
  const debris = isBoss
    ? getBossHitDebris(monsterKey ?? 'forest_treant', isCritOrHeavy)
    : getHeroHitDebris(jobId ?? 'warrior', facing, isCritOrHeavy);

  const impactEdge = facing === 'right' ? 'left-[56%]' : 'left-[44%]';

  return (
    <div key={reaction.timestamp} className="absolute inset-0 pointer-events-none z-30">
      {/* Crisp 32-bit Pixel Hit Spark or Critical Hit Starburst */}
      <div
        className={`absolute top-[46%] ${impactEdge} ${
          isCritOrHeavy
            ? `animate-vfx-hit-crit ${isBoss ? 'w-40 h-40 sm:w-48 sm:h-48' : 'w-28 h-28 sm:w-32 sm:h-32'}`
            : `animate-vfx-hit-normal ${isBoss ? 'w-28 h-28 sm:w-34 sm:h-34' : 'w-20 h-20 sm:w-24 sm:h-24'}`
        }`}
      >
        <ChromaCombatVfxImg
          assetKey={isCritOrHeavy ? 'hit_crit' : 'hit_normal'}
          className="w-full h-full"
          style={{
            filter: isCritOrHeavy
              ? 'drop-shadow(0 0 22px rgba(250,204,21,0.9))'
              : 'drop-shadow(0 0 12px rgba(254,240,138,0.8))',
          }}
        />
      </div>

      {/* Extra Shockwave Ring on Critical / Heavy Weakness Hits */}
      {isCritOrHeavy && (
        <div
          className={`absolute top-[46%] ${impactEdge} -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#facc15] shadow-[0_0_20px_rgba(250,204,21,0.75)] animate-hit-impact-ring ${
            isBoss ? 'w-36 h-36' : 'w-22 h-22'
          }`}
        />
      )}

      {/* Per-Job / Per-Boss Bespoke Flying Particles */}
      {debris.map(renderDebrisPiece)}
    </div>
  );
}

/**
 * Anchored transient VFX bursts on a unit:
 * - Heal spiral rising bottom-to-top (`vfx_heal.png`)
 * - Poison DoT bubble pop (`status_poison.png`)
 * - Burn DoT flame flare (`status_burn.png`)
 * - ATK Up buff rise (`status_buff_atk.png`)
 * - DEF Down debuff drop (`status_debuff_def.png`)
 */
export function UnitStatusBurstOverlay({
  bursts,
  isBoss,
}: {
  bursts: UnitStatusBurst[];
  isBoss: boolean;
}) {
  if (bursts.length === 0) return null;

  return (
    <div className="absolute inset-0 pointer-events-none z-30">
      {bursts.map((burst) => {
        if (burst.kind === 'heal') {
          return (
            <div
              key={burst.id}
              className={`absolute left-1/2 bottom-1 animate-vfx-heal-rise ${
                isBoss ? 'w-36 h-40' : 'w-24 h-28 sm:w-28 sm:h-32'
              }`}
            >
              <ChromaCombatVfxImg
                assetKey="heal"
                className="w-full h-full"
                style={{ filter: 'drop-shadow(0 0 14px rgba(52,211,153,0.85))' }}
              />
            </div>
          );
        }

        if (burst.kind === 'poison') {
          return (
            <div
              key={burst.id}
              className={`absolute left-1/2 top-[42%] animate-vfx-dot-poison ${
                isBoss ? 'w-24 h-24' : 'w-14 h-14 sm:w-16 sm:h-16'
              }`}
            >
              <ChromaCombatVfxImg
                assetKey="status_poison"
                className="w-full h-full"
                style={{ filter: 'drop-shadow(0 0 12px rgba(132,204,22,0.85))' }}
              />
            </div>
          );
        }

        if (burst.kind === 'burn') {
          return (
            <div
              key={burst.id}
              className={`absolute left-1/2 top-[44%] animate-vfx-dot-burn ${
                isBoss ? 'w-24 h-24' : 'w-14 h-14 sm:w-16 sm:h-16'
              }`}
            >
              <ChromaCombatVfxImg
                assetKey="status_burn"
                className="w-full h-full"
                style={{ filter: 'drop-shadow(0 0 14px rgba(249,115,22,0.92))' }}
              />
            </div>
          );
        }

        if (burst.kind === 'buff_atk') {
          return (
            <div
              key={burst.id}
              className={`absolute left-1/2 top-[34%] animate-vfx-status-buff-rise ${
                isBoss ? 'w-20 h-20' : 'w-14 h-14'
              }`}
            >
              <ChromaCombatVfxImg
                assetKey="status_buff_atk"
                className="w-full h-full"
                style={{ filter: 'drop-shadow(0 0 12px rgba(250,204,21,0.9))' }}
              />
            </div>
          );
        }

        // debuff_def
        return (
          <div
            key={burst.id}
            className={`absolute left-1/2 top-[34%] animate-vfx-status-debuff-drop ${
              isBoss ? 'w-24 h-24' : 'w-14 h-14'
            }`}
          >
            <ChromaCombatVfxImg
              assetKey="status_debuff_def"
              className="w-full h-full"
              style={{ filter: 'drop-shadow(0 0 12px rgba(168,85,247,0.9))' }}
            />
          </div>
        );
      })}
    </div>
  );
}

/**
 * HD-2D BREAK / Stunned ambient visual:
 * - Soft golden ground glow + rising broken-guard motes behind the Boss sprite
 * - Tilted dizzy halo ring with 3 orbiting golden stars near the Boss's crown
 */
export function BossBreakAmbientOverlay({ paused }: { paused: boolean }) {
  const breakMotes = [
    { left: '22%', bottom: '14%', size: 4, delay: '0s', dx: '-8px' },
    { left: '40%', bottom: '10%', size: 5, delay: '0.55s', dx: '6px' },
    { left: '62%', bottom: '12%', size: 4, delay: '1.15s', dx: '-5px' },
    { left: '78%', bottom: '16%', size: 3.5, delay: '1.75s', dx: '9px' },
  ];

  const orbitStars = [
    { delay: '0s', color: '#fef08a', glow: 'rgba(250,204,21,0.95)', size: 14 },
    { delay: '-0.7s', color: '#facc15', glow: 'rgba(245,158,11,0.9)', size: 11 },
    { delay: '-1.4s', color: '#fffbeb', glow: 'rgba(254,240,138,0.95)', size: 12 },
  ];

  return (
    <>
      {/* Back layer (behind Boss sprite): soft warm-gold ground radiance & rising shattered-guard motes */}
      <div className="absolute inset-0 pointer-events-none z-[5]" aria-hidden="true">
        <div
          className={`absolute -left-[6%] -right-[6%] bottom-0 h-10 sm:h-12 rounded-full blur-md ${
            paused ? 'opacity-65' : 'animate-break-ground-pulse'
          }`}
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(254,240,138,0.34) 0%, rgba(245,158,11,0.16) 48%, transparent 74%)',
          }}
        />

        {breakMotes.map((mote, idx) => (
          <span
            key={idx}
            className={`absolute rounded-full bg-[#fef08a] ${
              paused ? 'opacity-40' : 'animate-break-mote-rise'
            }`}
            style={
              {
                left: mote.left,
                bottom: mote.bottom,
                width: `${mote.size}px`,
                height: `${mote.size}px`,
                animationDelay: mote.delay,
                boxShadow: '0 0 8px rgba(250, 204, 21, 0.9)',
                '--mote-dx': mote.dx,
              } as CSSProperties
            }
          />
        ))}
      </div>

      {/* Front head-level layer: delicate tilted dizzy halo + 3 orbiting 4-point HD-2D stars */}
      <div className="absolute inset-x-0 top-1 pointer-events-none z-20 flex justify-center" aria-hidden="true">
        <div className="relative w-24 h-8 flex items-center justify-center">
          {/* Subtle translucent golden elliptical orbit trail */}
          <svg
            viewBox="0 0 110 34"
            className="w-full h-full overflow-visible opacity-65"
            fill="none"
          >
            <defs>
              <linearGradient id="bossBreakOrbitGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#facc15" stopOpacity="0.12" />
                <stop offset="50%" stopColor="#fef08a" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#facc15" stopOpacity="0.12" />
              </linearGradient>
            </defs>
            <ellipse
              cx="55"
              cy="17"
              rx="42"
              ry="10"
              stroke="url(#bossBreakOrbitGrad)"
              strokeWidth="1.25"
            />
          </svg>

          {/* 3 orbiting golden 4-point dizzy stars */}
          {orbitStars.map((star, idx) => (
            <svg
              key={idx}
              width={star.size}
              height={star.size}
              viewBox="0 0 16 16"
              fill="none"
              className={`absolute left-1/2 top-1/2 ${
                paused ? '' : 'animate-break-star-orbit'
              }`}
              style={{
                marginLeft: `${-star.size / 2}px`,
                marginTop: `${-star.size / 2}px`,
                animationDelay: star.delay,
                filter: `drop-shadow(0 0 6px ${star.glow})`,
              }}
            >
              <path
                d="M8 0.5 L9.8 6.2 L15.5 8 L9.8 9.8 L8 15.5 L6.2 9.8 L0.5 8 L6.2 6.2 Z"
                fill={star.color}
              />
            </svg>
          ))}
        </div>
      </div>
    </>
  );
}
