import { useEffect, useState } from 'react';
import type { JobId } from '../shared/types.ts';

export type SpritePose = 'normal' | 'hit' | 'attack';

interface PixelGrid {
  rows: string[];
  palette: Record<string, string>;
}

const SPRITE_MODULES = import.meta.glob('../assets/sprites/*.{png,webp,jpg,jpeg}', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

function resolveSpriteAsset(stem: string): string | null {
  for (const [path, url] of Object.entries(SPRITE_MODULES)) {
    const fileName = path.split('/').pop() ?? '';
    const baseName = fileName.replace(/\.[^.]+$/, '');
    if (baseName === stem) return url;
  }
  return null;
}

interface Hd2dSpriteConfig {
  src: string | null;
  hitSrc: string | null;
  attackSrc: string | null;
  alt: string;
  rimHex: string;
  naturalFacing: 'left' | 'right';
  hitNaturalFacing: 'left' | 'right';
  attackNaturalFacing: 'left' | 'right';
}

const HERO_HD2D_SPRITES: Record<JobId, Hd2dSpriteConfig> = {
  warrior: {
    src: resolveSpriteAsset('hero_warrior'),
    hitSrc: resolveSpriteAsset('hero_warrior_hit'),
    attackSrc: resolveSpriteAsset('hero_warrior_attack'),
    alt: '劍士像素立繪',
    rimHex: 'rgba(239, 108, 77, 0.36)',
    naturalFacing: 'right',
    hitNaturalFacing: 'right',
    attackNaturalFacing: 'right',
  },
  scholar: {
    src: resolveSpriteAsset('hero_scholar'),
    hitSrc: resolveSpriteAsset('hero_scholar_hit'),
    attackSrc: resolveSpriteAsset('hero_scholar_attack'),
    alt: '學者像素立繪',
    rimHex: 'rgba(56, 189, 248, 0.42)',
    naturalFacing: 'right',
    hitNaturalFacing: 'right',
    attackNaturalFacing: 'right',
  },
  cleric: {
    src: resolveSpriteAsset('hero_cleric'),
    hitSrc: resolveSpriteAsset('hero_cleric_hit'),
    attackSrc: resolveSpriteAsset('hero_cleric_attack'),
    alt: '聖職者像素立繪',
    rimHex: 'rgba(250, 204, 21, 0.42)',
    naturalFacing: 'right',
    hitNaturalFacing: 'right',
    attackNaturalFacing: 'right',
  },
  hunter: {
    src: resolveSpriteAsset('hero_hunter'),
    hitSrc: resolveSpriteAsset('hero_hunter_hit'),
    attackSrc: resolveSpriteAsset('hero_hunter_attack'),
    alt: '獵人像素立繪',
    rimHex: 'rgba(52, 211, 153, 0.38)',
    naturalFacing: 'right',
    hitNaturalFacing: 'right',
    attackNaturalFacing: 'right',
  },
  thief: {
    src: resolveSpriteAsset('hero_thief'),
    hitSrc: resolveSpriteAsset('hero_thief_hit'),
    attackSrc: resolveSpriteAsset('hero_thief_attack'),
    alt: '盜賊像素立繪',
    rimHex: 'rgba(168, 85, 247, 0.42)',
    naturalFacing: 'right',
    hitNaturalFacing: 'right',
    attackNaturalFacing: 'right',
  },
  bard: {
    src: resolveSpriteAsset('hero_bard'),
    hitSrc: resolveSpriteAsset('hero_bard_hit'),
    attackSrc: resolveSpriteAsset('hero_bard_attack'),
    alt: '吟遊詩人像素立繪',
    rimHex: 'rgba(244, 114, 182, 0.38)',
    naturalFacing: 'right',
    hitNaturalFacing: 'right',
    attackNaturalFacing: 'right',
  },
};

const MONSTER_HD2D_SPRITES: Record<string, Hd2dSpriteConfig> = {
  forest_treant: {
    src: resolveSpriteAsset('boss_forest_treant'),
    hitSrc: resolveSpriteAsset('boss_forest_treant_hit'),
    attackSrc: resolveSpriteAsset('boss_forest_treant_attack'),
    alt: '苔蘚古樹王像素立繪',
    rimHex: 'rgba(74, 222, 128, 0.42)',
    naturalFacing: 'right',
    hitNaturalFacing: 'right',
    attackNaturalFacing: 'left',
  },
  forest_wolf: {
    src: resolveSpriteAsset('boss_forest_treant'),
    hitSrc: resolveSpriteAsset('boss_forest_treant_hit'),
    attackSrc: resolveSpriteAsset('boss_forest_treant_attack'),
    alt: '森林魔物像素立繪',
    rimHex: 'rgba(74, 222, 128, 0.38)',
    naturalFacing: 'right',
    hitNaturalFacing: 'right',
    attackNaturalFacing: 'left',
  },
  ember_drake: {
    src: resolveSpriteAsset('boss_ember_drake'),
    hitSrc: resolveSpriteAsset('boss_ember_drake_hit'),
    attackSrc: resolveSpriteAsset('boss_ember_drake_attack'),
    alt: '熾焰石像龍像素立繪',
    rimHex: 'rgba(249, 115, 22, 0.46)',
    naturalFacing: 'left',
    hitNaturalFacing: 'left',
    attackNaturalFacing: 'left',
  },
  ember_sentinel: {
    src: resolveSpriteAsset('boss_ember_drake'),
    hitSrc: resolveSpriteAsset('boss_ember_drake_hit'),
    attackSrc: resolveSpriteAsset('boss_ember_drake_attack'),
    alt: '火山魔物像素立繪',
    rimHex: 'rgba(249, 115, 22, 0.4)',
    naturalFacing: 'left',
    hitNaturalFacing: 'left',
    attackNaturalFacing: 'left',
  },
  astral_archon: {
    src: resolveSpriteAsset('boss_astral_archon'),
    hitSrc: resolveSpriteAsset('boss_astral_archon_hit'),
    attackSrc: resolveSpriteAsset('boss_astral_archon_attack'),
    alt: '星界律法巨像像素立繪',
    rimHex: 'rgba(56, 189, 248, 0.48)',
    naturalFacing: 'left',
    hitNaturalFacing: 'left',
    attackNaturalFacing: 'left',
  },
  astral_wraith: {
    src: resolveSpriteAsset('boss_astral_archon'),
    hitSrc: resolveSpriteAsset('boss_astral_archon_hit'),
    attackSrc: resolveSpriteAsset('boss_astral_archon_attack'),
    alt: '星界魔物像素立繪',
    rimHex: 'rgba(129, 140, 248, 0.42)',
    naturalFacing: 'left',
    hitNaturalFacing: 'left',
    attackNaturalFacing: 'left',
  },
};

let preloadedCombatSprites = false;

/** Preload all available hit & attack pose PNGs once so first strike/hit swaps instantaneously */
export function preloadHitSprites(): void {
  if (preloadedCombatSprites || typeof window === 'undefined') return;
  preloadedCombatSprites = true;
  const urls = new Set<string>();
  for (const cfg of Object.values(HERO_HD2D_SPRITES)) {
    if (cfg.hitSrc) urls.add(cfg.hitSrc);
    if (cfg.attackSrc) urls.add(cfg.attackSrc);
  }
  for (const cfg of Object.values(MONSTER_HD2D_SPRITES)) {
    if (cfg.hitSrc) urls.add(cfg.hitSrc);
    if (cfg.attackSrc) urls.add(cfg.attackSrc);
  }
  for (const url of urls) {
    const img = new window.Image();
    img.decoding = 'async';
    img.src = url;
  }
}

const FALLBACK_JOB_SPRITES: Record<JobId, PixelGrid> = {
  warrior: {
    palette: { '.': '', K: '#14131c', S: '#cbd5e1', L: '#f8fafc', G: '#e0b354', R: '#c83b32', F: '#f4cba4', B: '#3b4252' },
    rows: [
      '......RRR.......',
      '....KSSSSK......',
      '...KSFFFFSK..L..',
      '..DRKGGGGKR..S..',
      '.DDRKBBGBKR.KGGK',
      '.....KBBK.......',
      '....KBB.BBK.....',
      '....KKK.KKK.....',
    ],
  },
  scholar: {
    palette: { '.': '', K: '#14131c', H: '#3a2a24', F: '#f4cba4', B: '#2563eb', G: '#e0b354', C: '#67e8f9', T: '#7c4a24' },
    rows: [
      '....KHHHHK...C..',
      '...KHFFFFHK.CGC.',
      '..KNNBBBBNNK.T..',
      '..KNBBGBBBNK.T..',
      '...KBBBBBBK..T..',
      '...KKK..KKK..T..',
    ],
  },
  cleric: {
    palette: { '.': '', K: '#14131c', H: '#d9a45b', F: '#f7d5b5', W: '#f1f5f9', G: '#eab308', B: '#38bdf8', T: '#92400e' },
    rows: [
      '....KWWWWK..GBG.',
      '...KHFFFFHK..G..',
      '..KWWWGWWWWK.T..',
      '..KWWBGBBWWK.T..',
      '...KWWGWWK...T..',
      '...KKK.KKK......',
    ],
  },
  hunter: {
    palette: { '.': '', K: '#14131c', E: '#15803d', L: '#4ade80', H: '#5c3a21', F: '#f4cba4', B: '#78350f', W: '#e2e8f0' },
    rows: [
      '....KEEEEK....B.',
      '...KHFFFFK..B..W',
      '..KKEBGBBKE.B..W',
      '...KEBBBBK...B.W',
      '...KBK..KBK.....',
      '...KKK..KKK.....',
    ],
  },
  thief: {
    palette: { '.': '', K: '#14131c', P: '#6d28d9', V: '#a78bfa', D: '#2e1065', F: '#f4cba4', S: '#e2e8f0', G: '#e0b354' },
    rows: [
      '....KPPPPK......',
      '...KPFFFFPK.....',
      '..KDDPVVPDDK.S..',
      '.SKDDPGGPDDKS...',
      '...KDDDDDDK.....',
      '...KKK..KKK.....',
    ],
  },
  bard: {
    palette: { '.': '', K: '#14131c', R: '#be185d', P: '#f472b6', H: '#eab308', F: '#f7d5b5', G: '#f59e0b', B: '#7c2d12' },
    rows: [
      '....KRRRRK......',
      '...KHFFFFHK..GG.',
      '..KRRRGGGRK.GBG.',
      '..KRRPGGPRK.GGG.',
      '....KB..BK......',
      '...KKK..KKK.....',
    ],
  },
};

const FALLBACK_BOSS_SPRITE: PixelGrid = {
  palette: { '.': '', K: '#0d1410', G: '#166534', L: '#4ade80', B: '#5c3a21', E: '#34d399', Y: '#fde047' },
  rows: [
    '..KGGLLGGLLGGK..',
    '.KDBBBBYBBYBBBK.',
    '..KBBDEEEEDBBK..',
    '..KDBBBDBBBBDK..',
    'KDDDDK....KDDDDK',
    'KKKKKK....KKKKKK',
  ],
};

function renderFallbackSvg(grid: PixelGrid, size: number, flipHorizontal: boolean) {
  const height = grid.rows.length;
  const width = grid.rows[0]?.length ?? 16;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
      className="pixel-art select-none"
      style={{
        transform: flipHorizontal ? 'scaleX(-1)' : undefined,
        filter: 'drop-shadow(0 8px 10px rgba(0, 0, 0, 0.72))',
      }}
      aria-hidden="true"
    >
      {grid.rows.map((row, y) =>
        row.split('').map((ch, x) => {
          const fill = grid.palette[ch];
          if (!fill) return null;
          return <rect key={`${x}_${y}`} x={x} y={y} width={1} height={1} fill={fill} />;
        }),
      )}
    </svg>
  );
}

export function HeroPixelSprite({
  jobId,
  size = 84,
  facing = 'left',
  pose = 'normal',
}: {
  jobId: JobId;
  size?: number;
  facing?: 'left' | 'right';
  pose?: SpritePose;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [hitImgFailed, setHitImgFailed] = useState(false);
  const [attackImgFailed, setAttackImgFailed] = useState(false);
  const sprite = HERO_HD2D_SPRITES[jobId] ?? HERO_HD2D_SPRITES.warrior;

  useEffect(() => {
    setImgFailed(false);
    setHitImgFailed(false);
    setAttackImgFailed(false);
  }, [jobId]);

  const useHitPose = pose === 'hit' && Boolean(sprite.hitSrc) && !hitImgFailed;
  const useAttackPose = pose === 'attack' && Boolean(sprite.attackSrc) && !attackImgFailed;
  const activeSrc = useHitPose
    ? sprite.hitSrc
    : useAttackPose
      ? sprite.attackSrc
      : sprite.src;
  const activeNaturalFacing = useHitPose
    ? sprite.hitNaturalFacing
    : useAttackPose
      ? sprite.attackNaturalFacing
      : sprite.naturalFacing;
  const flipHorizontal = activeNaturalFacing !== facing;

  if ((!useHitPose && !useAttackPose && imgFailed) || !activeSrc) {
    return renderFallbackSvg(FALLBACK_JOB_SPRITES[jobId] ?? FALLBACK_JOB_SPRITES.warrior, size, facing === 'left');
  }

  return (
    <img
      src={activeSrc}
      alt={
        useHitPose
          ? `${sprite.alt}（受擊姿態）`
          : useAttackPose
            ? `${sprite.alt}（出招姿態）`
            : sprite.alt
      }
      width={size}
      height={size}
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => {
        if (useHitPose) {
          setHitImgFailed(true);
        } else if (useAttackPose) {
          setAttackImgFailed(true);
        } else {
          setImgFailed(true);
        }
      }}
      className="pixel-art select-none object-contain pointer-events-none"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        transform: flipHorizontal ? 'scaleX(-1)' : undefined,
        filter: `drop-shadow(0 10px 10px rgba(0, 0, 0, 0.78)) drop-shadow(0 0 6px ${sprite.rimHex})`,
      }}
    />
  );
}

export function MonsterPixelSprite({
  monsterKey,
  size = 196,
  facing = 'left',
  pose = 'normal',
}: {
  monsterKey: string;
  size?: number;
  facing?: 'left' | 'right';
  pose?: SpritePose;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [hitImgFailed, setHitImgFailed] = useState(false);
  const [attackImgFailed, setAttackImgFailed] = useState(false);
  const sprite = MONSTER_HD2D_SPRITES[monsterKey] ?? MONSTER_HD2D_SPRITES.forest_treant;

  useEffect(() => {
    setImgFailed(false);
    setHitImgFailed(false);
    setAttackImgFailed(false);
  }, [monsterKey]);

  const useHitPose = pose === 'hit' && Boolean(sprite.hitSrc) && !hitImgFailed;
  const useAttackPose = pose === 'attack' && Boolean(sprite.attackSrc) && !attackImgFailed;
  const activeSrc = useHitPose
    ? sprite.hitSrc
    : useAttackPose
      ? sprite.attackSrc
      : sprite.src;
  const activeNaturalFacing = useHitPose
    ? sprite.hitNaturalFacing
    : useAttackPose
      ? sprite.attackNaturalFacing
      : sprite.naturalFacing;
  const flipHorizontal = activeNaturalFacing !== facing;

  if ((!useHitPose && !useAttackPose && imgFailed) || !activeSrc) {
    return renderFallbackSvg(FALLBACK_BOSS_SPRITE, size, facing === 'right');
  }

  return (
    <img
      src={activeSrc}
      alt={
        useHitPose
          ? `${sprite.alt}（受擊姿態）`
          : useAttackPose
            ? `${sprite.alt}（出招姿態）`
            : sprite.alt
      }
      width={size}
      height={size}
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => {
        if (useHitPose) {
          setHitImgFailed(true);
        } else if (useAttackPose) {
          setAttackImgFailed(true);
        } else {
          setImgFailed(true);
        }
      }}
      className="pixel-art select-none object-contain pointer-events-none"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        transform: flipHorizontal ? 'scaleX(-1)' : undefined,
        filter: `drop-shadow(0 14px 16px rgba(0, 0, 0, 0.85)) drop-shadow(0 0 10px ${sprite.rimHex})`,
      }}
    />
  );
}
