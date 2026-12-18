import { useEffect, useState } from 'react';
import type { JobId } from '../shared/types.ts';
import {
  preloadBabelBossSprites,
  useBabelBossSpriteUrl,
} from '../utils/babelBossSprites.ts';
import {
  getAwakenedBossPoseNaturalFacing,
  getBossEvolutionMetaByMonsterKey,
  isAwakenedBossKey,
  preloadAwakenedBossSprites,
  useAwakenedBossSpriteUrl,
  type AwakenedBossKey,
} from '../utils/bossAwakenedSprites.ts';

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
  preloadBabelBossSprites();
  preloadAwakenedBossSprites();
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

const BABEL_LEVIATHAN_GRID: PixelGrid = {
  palette: {
    '.': '',
    K: '#090512',
    D: '#1e1036',
    P: '#4c1d95',
    V: '#7e22ce',
    M: '#c026d3',
    F: '#e879f9',
    G: '#d97706',
    Y: '#facc15',
    W: '#fef08a',
    R: '#dc2626',
    C: '#fb7185',
    S: '#334155',
    L: '#64748b',
  },
  rows: [
    '........Y....YY....Y........',
    '.......KYK..KWWK..KYK.......',
    '.......KPK.KGGGGK.KPK.......',
    '......KPVPKKDDDDKKPVPK......',
    '....Y.KVVVVDPPPPDVVVVK.Y....',
    '...KFK.KPPPDMMMMDPPPK.KFK...',
    '..KMVPKKDDPFFFFFFPDDKKPVMK..',
    '.KMVVVPKDDPMMMMMMPDDKPVVVMK.',
    'KMVVPPVKDDPPRRRRPPDDKVPPVVMK',
    'KMVPKDPKDDPRCWWRPPDDKPDKPVMK',
    'KMPK.KPKDDPRWYYWRPDDKPK.KPMK',
    'KMK..KPKDDPRCWWRPPDDKPK..KMK',
    'KK...KPKDDPPRRRRPPDDKPK...KK',
    '....KYKKDDPPGGGGPPDDKKYK....',
    '...KGPKKDDDPLLLLPDKKKPGK....',
    '..KVVPKKDDDDSSSSDDDDKPVVK...',
    '..KMVPKKDVVDPPPPDDVDKPVMK...',
    '...KPK.KDVVDMMMMDVVDK.KPK...',
    '...KK..KDVVDFYYFDVVDK..KK...',
    '.......KDVVDPMMPDVVDK.......',
    '.......KDDVDPPPPDDVDK.......',
    '......KDDDVKPPPPKVDDDK......',
    '......KDDK.KVVVVK.KDDK......',
    '.....KDDK..KVMMVK..KDDK.....',
    '.....KKK...KVK.VK...KKK.....',
    '...........KK..KK...........',
  ],
};

// Phase 2 Form: 裂界吞噬態 — 封印碎裂、雙翼展開、軀幹裂開深淵巨顎與漂浮碎塔
const BABEL_LEVIATHAN_PHASE2_GRID: PixelGrid = {
  palette: {
    '.': '',
    K: '#07030f',
    D: '#1a0b2e',
    P: '#4c1d95',
    V: '#7e22ce',
    M: '#c026d3',
    F: '#e879f9',
    G: '#d97706',
    Y: '#facc15',
    W: '#fef9c3',
    R: '#e11d48',
    C: '#fb7185',
    O: '#f97316',
    S: '#27273a',
  },
  rows: [
    '....Y.....K..YY..K.....Y....',
    '...KFK...KPKKWWKKPK...KFK...',
    '..KMVK...KVVGGGGVVK...KVMK..',
    '.KMVVPK.KPVVDDDDVVPK.KPVVMK.',
    'KMVVPPVKDPPPMMMMPPPDKVPPVVMK',
    'KMVPKVPKDDPFFFFFFPDDKPVKPVMK',
    'KMPK.KPKDDPMMMMMMPDDKPK.KPMK',
    'KMK.KYPKDDPRRRRRRPDDKPYK.KMK',
    'KK..KFPKDDPRCWWRPPDDKPFK..KK',
    '...KMVPKDDPRWYYWRPDDKPVMK...',
    '..KMVVPKDDPRCWWRPPDDKPVVMK..',
    '.KMVPPVKDDPPRRRRPPDDKVPPVMK.',
    'KMVPKDPKDDKKGWWGKKDDKPDKPVMK',
    'KMPK.KPKDKW.KRRK.WKDKPK.KPMK',
    'KMK..KPKDKRCRKKRCRKDKPK..KMK',
    'KK...KPKDKRRYWWYRRKDKPK...KK',
    '....KYPKDKRCRKKRCRKDKPYK....',
    '...KMVPKDKW.KRRK.WKDKPVMK...',
    '..KMVK.KDDKKGGGGKKDDK.KVMK..',
    '..KPK..KDVVDPPPPDVVDK..KPK..',
    '..KK...KDVVDMFFMDVVDK...KK..',
    '.......KDVVDPOOPDVVDK.......',
    '......KDDDVKPMMPKVDDDK......',
    '......KDDK.KVVVVK.KDDK......',
    '.....KDDK..KVMVVK..KDDK.....',
    '....KDFK...KPKKPK...KFDK....',
    '....KKK....KK..KK....KKK....',
  ],
};

// Phase 3 Form: 終末崩滅態 — 六翼熾天巴別、日蝕聖環、千目虛空核心與白金聖焰
const BABEL_LEVIATHAN_PHASE3_GRID: PixelGrid = {
  palette: {
    '.': '',
    K: '#05020b',
    D: '#19082b',
    P: '#581c87',
    V: '#9333ea',
    M: '#d946ef',
    F: '#f5d0fe',
    G: '#f59e0b',
    Y: '#fde047',
    W: '#ffffff',
    R: '#f43f5e',
    C: '#fda4af',
    O: '#fb923c',
  },
  rows: [
    '.........Y..YYYY..Y.........',
    '.......KYK.KGWWGK.KYK.......',
    '.....YKPPKKGYYYYGKKPPKY.....',
    '....KFKVVPKGYKKYGKVPKFK.....',
    '..YKMVVVPPKDDWWDDKPPVVVMKY..',
    '.KFKMVPPVVKDPMMPDKVVPPVMKFK.',
    'KMVVVPKPVVKDFWWFDKVVPkPVVVMK'.replace('k', 'K'),
    'KMVPPVKDPKDDPRRPDDKPDKVPPVMK',
    'KMPKPVKDPKDRWYYWRDKPDKVPKPMK',
    'KMK.KVKDPKDRWYYWRDKPDKVK.KMK',
    'KK.KYVKDPKDDPRRPDDKPDKVYK.KK',
    '..KMVVKDDPKPGGGGPKPDDKVVMK..',
    '.KMVPPKDDPKWKRKWKWKPDDKPPVMK',
    'KMVPKDKDDPKRRYWRRKPDDKDKPVMK',
    'KMPK.K.KDDPRYWWYRPDDK.K.KPMK',
    'KMK.KYKKDDPRRYYRRPDDKKYK.KMK',
    'KK.KMVPKDDPKWKRKWKPDDKPVMK.K',
    '..KMVVPKDDPPGGGGPPDDKPVVMK..',
    '.KMVPPVKDDVVFFFFVVDDKVPPVMK.',
    'KMVPKDPKDDVVMYYMVVDDKPDKPVMK',
    'KMPK.KPKDDVVPWWPVVDDKPK.KPMK',
    'KMK..KPK.KDVVMMVVDK.KPK..KMK',
    'KK...KPK.KDDVPPVDDK.KPK...KK',
    '.....KYK..KDDVVDDK..KYK.....',
    '.....KK...KDDMMDDK...KK.....',
    '.........KDDKPPKDDK.........',
    '........KDFK.KK.KFDK........',
    '........KKK......KKK........',
  ],
};

export function getBabelLeviathanFormLabel(bossPhase: 1 | 2 | 3 = 1): string {
  if (bossPhase === 3) return '終末崩滅態';
  if (bossPhase === 2) return '裂界吞噬態';
  return '封印聖塔態';
}

function renderBabelLeviathanSvg(
  size: number,
  flipHorizontal: boolean,
  pose: SpritePose,
  bossPhase: 1 | 2 | 3 = 1,
) {
  const grid =
    bossPhase === 3
      ? BABEL_LEVIATHAN_PHASE3_GRID
      : bossPhase === 2
        ? BABEL_LEVIATHAN_PHASE2_GRID
        : BABEL_LEVIATHAN_GRID;
  const height = grid.rows.length;
  const width = grid.rows[0]?.length ?? 28;
  const formLabel = getBabelLeviathanFormLabel(bossPhase);

  const phaseScale = bossPhase === 3 ? 1.1 : bossPhase === 2 ? 1.05 : 1.0;
  const atkScale = pose === 'attack' ? phaseScale * 1.06 : phaseScale;

  const poseFilter =
    pose === 'hit'
      ? 'drop-shadow(0 12px 14px rgba(0, 0, 0, 0.88)) drop-shadow(0 0 20px rgba(244, 114, 182, 0.95)) brightness(1.5)'
      : pose === 'attack'
        ? bossPhase === 3
          ? 'drop-shadow(0 18px 22px rgba(0, 0, 0, 0.95)) drop-shadow(0 0 28px rgba(250, 204, 21, 0.95)) drop-shadow(0 0 18px rgba(232, 121, 249, 0.95)) brightness(1.24)'
          : 'drop-shadow(0 16px 18px rgba(0, 0, 0, 0.9)) drop-shadow(0 0 22px rgba(232, 121, 249, 0.88)) drop-shadow(0 0 12px rgba(250, 204, 21, 0.72)) brightness(1.18)'
        : bossPhase === 3
          ? 'drop-shadow(0 18px 22px rgba(0, 0, 0, 0.92)) drop-shadow(0 0 20px rgba(232, 121, 249, 0.78)) drop-shadow(0 0 12px rgba(250, 204, 21, 0.58))'
          : bossPhase === 2
            ? 'drop-shadow(0 16px 20px rgba(0, 0, 0, 0.9)) drop-shadow(0 0 18px rgba(225, 29, 72, 0.65)) drop-shadow(0 0 10px rgba(192, 38, 211, 0.55))'
            : 'drop-shadow(0 16px 18px rgba(0, 0, 0, 0.88)) drop-shadow(0 0 14px rgba(192, 38, 211, 0.55))';

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
      className="pixel-art select-none pointer-events-none transition-transform duration-300"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        transform: flipHorizontal
          ? `scaleX(${-atkScale}) scaleY(${atkScale})`
          : atkScale !== 1
            ? `scale(${atkScale})`
            : undefined,
        filter: poseFilter,
      }}
      role="img"
      aria-label={`沉默巴別・吞言巨獸（${formLabel}）像素立繪`}
    >
      {grid.rows.map((row, y) =>
        row.split('').map((ch, x) => {
          let fill = grid.palette[ch];
          if (!fill) return null;
          if (pose === 'attack' && (ch === 'R' || ch === 'C')) {
            fill = bossPhase === 3 ? '#ffffff' : '#facc15';
          }
          if (pose === 'hit' && (ch === 'V' || ch === 'M')) fill = '#fdf4ff';
          return <rect key={`${x}_${y}`} x={x} y={y} width={1} height={1} fill={fill} />;
        }),
      )}
    </svg>
  );
}

function BabelLeviathanHd2dSprite({
  size,
  flipHorizontal,
  pose,
  bossPhase = 1,
}: {
  size: number;
  flipHorizontal: boolean;
  pose: SpritePose;
  bossPhase?: 1 | 2 | 3;
}) {
  const spriteUrl = useBabelBossSpriteUrl(bossPhase);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    preloadBabelBossSprites();
  }, []);

  useEffect(() => {
    setImgFailed(false);
  }, [bossPhase, spriteUrl]);

  if (!spriteUrl || imgFailed) {
    return renderBabelLeviathanSvg(size, flipHorizontal, pose, bossPhase);
  }

  const formLabel = getBabelLeviathanFormLabel(bossPhase);
  const phaseScale = bossPhase === 3 ? 1.09 : bossPhase === 2 ? 1.05 : 1.0;
  const poseScale = pose === 'attack' ? phaseScale * 1.06 : phaseScale;

  const poseFilter =
    pose === 'hit'
      ? 'drop-shadow(0 14px 16px rgba(0, 0, 0, 0.88)) drop-shadow(0 0 22px rgba(244, 114, 182, 0.95)) brightness(1.42)'
      : pose === 'attack'
        ? bossPhase === 3
          ? 'drop-shadow(0 18px 22px rgba(0, 0, 0, 0.95)) drop-shadow(0 0 26px rgba(250, 204, 21, 0.92)) drop-shadow(0 0 18px rgba(232, 121, 249, 0.92)) brightness(1.2)'
          : 'drop-shadow(0 16px 18px rgba(0, 0, 0, 0.9)) drop-shadow(0 0 22px rgba(232, 121, 249, 0.88)) drop-shadow(0 0 12px rgba(250, 204, 21, 0.7)) brightness(1.16)'
        : bossPhase === 3
          ? 'drop-shadow(0 18px 22px rgba(0, 0, 0, 0.92)) drop-shadow(0 0 18px rgba(232, 121, 249, 0.72)) drop-shadow(0 0 12px rgba(250, 204, 21, 0.56))'
          : bossPhase === 2
            ? 'drop-shadow(0 16px 20px rgba(0, 0, 0, 0.9)) drop-shadow(0 0 18px rgba(225, 29, 72, 0.62)) drop-shadow(0 0 10px rgba(192, 38, 211, 0.52))'
            : 'drop-shadow(0 16px 18px rgba(0, 0, 0, 0.88)) drop-shadow(0 0 14px rgba(192, 38, 211, 0.55))';

  return (
    <img
      src={spriteUrl}
      alt={`沉默巴別・吞言巨獸（${formLabel}）HD-2D 立繪`}
      width={size}
      height={size}
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className="select-none object-contain pointer-events-none transition-transform duration-300"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        transform: flipHorizontal
          ? `scaleX(${-poseScale}) scaleY(${poseScale})`
          : poseScale !== 1
            ? `scale(${poseScale})`
            : undefined,
        filter: poseFilter,
      }}
    />
  );
}

export function getBossFormLabel(
  monsterKey?: string,
  bossPhase: 1 | 2 | 3 = 1,
): string {
  const meta = getBossEvolutionMetaByMonsterKey(monsterKey);
  if (!meta) return bossPhase >= 2 ? '狂暴覺醒態' : '通常形態';
  if (bossPhase === 3 && meta.phase3FormLabel) return meta.phase3FormLabel;
  if (bossPhase >= 2) return meta.phase2FormLabel;
  return meta.phase1FormLabel;
}

function AwakenedBossHd2dSprite({
  bossKey,
  size,
  facing,
  pose,
  fallbackNode,
}: {
  bossKey: AwakenedBossKey;
  size: number;
  facing: 'left' | 'right';
  pose: SpritePose;
  fallbackNode: React.ReactNode;
}) {
  const poseUrl = useAwakenedBossSpriteUrl(bossKey, pose);
  const normalUrl = useAwakenedBossSpriteUrl(bossKey, 'normal');
  const [poseFailed, setPoseFailed] = useState(false);
  const [normalFailed, setNormalFailed] = useState(false);

  useEffect(() => {
    preloadAwakenedBossSprites();
  }, []);

  useEffect(() => {
    setPoseFailed(false);
  }, [bossKey, pose, poseUrl]);

  useEffect(() => {
    setNormalFailed(false);
  }, [bossKey, normalUrl]);

  const usingSpecificPose = pose !== 'normal' && Boolean(poseUrl) && !poseFailed;
  const activeUrl = usingSpecificPose ? poseUrl : normalUrl;

  if (!activeUrl || (!usingSpecificPose && normalFailed)) {
    return <>{fallbackNode}</>;
  }

  const activePoseForFacing = usingSpecificPose ? pose : 'normal';
  const naturalFacing = getAwakenedBossPoseNaturalFacing(bossKey, activePoseForFacing);
  const flipHorizontal = naturalFacing !== facing;

  const meta = getBossEvolutionMetaByMonsterKey(bossKey);
  const formLabel = meta?.phase2FormLabel ?? '覺醒二階段';
  const rimPrimary =
    bossKey === 'forest_treant'
      ? 'rgba(74, 222, 128, 0.82)'
      : bossKey === 'ember_drake'
        ? 'rgba(249, 115, 22, 0.88)'
        : 'rgba(56, 189, 248, 0.88)';
  const rimSecondary =
    bossKey === 'forest_treant'
      ? 'rgba(250, 204, 21, 0.6)'
      : bossKey === 'ember_drake'
        ? 'rgba(250, 204, 21, 0.68)'
        : 'rgba(250, 204, 21, 0.65)';

  const baseScale = 1.08;
  const poseScale = pose === 'attack' ? baseScale * 1.09 : baseScale;
  const poseFilter =
    pose === 'hit'
      ? `drop-shadow(0 14px 16px rgba(0, 0, 0, 0.9)) drop-shadow(0 0 24px ${rimPrimary}) brightness(1.32)`
      : pose === 'attack'
        ? `drop-shadow(0 18px 24px rgba(0, 0, 0, 0.95)) drop-shadow(0 0 28px ${rimPrimary}) drop-shadow(0 0 18px ${rimSecondary}) brightness(1.14)`
        : `drop-shadow(0 16px 20px rgba(0, 0, 0, 0.9)) drop-shadow(0 0 18px ${rimPrimary}) drop-shadow(0 0 10px ${rimSecondary})`;

  return (
    <img
      src={activeUrl}
      alt={
        pose === 'attack'
          ? `${formLabel}（狂暴攻擊姿態）HD-2D 立繪`
          : pose === 'hit'
            ? `${formLabel}（受擊姿態）HD-2D 立繪`
            : `${formLabel} HD-2D 覺醒像素立繪`
      }
      width={size}
      height={size}
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => {
        if (usingSpecificPose) {
          setPoseFailed(true);
        } else {
          setNormalFailed(true);
        }
      }}
      className="select-none object-contain pointer-events-none transition-transform duration-200"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        transform: flipHorizontal
          ? `scaleX(${-poseScale}) scaleY(${poseScale})`
          : `scale(${poseScale})`,
        filter: poseFilter,
      }}
    />
  );
}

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
  bossPhase = 1,
}: {
  monsterKey: string;
  size?: number;
  facing?: 'left' | 'right';
  pose?: SpritePose;
  bossPhase?: 1 | 2 | 3;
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

  if (monsterKey === 'babel_leviathan') {
    return (
      <BabelLeviathanHd2dSprite
        size={size}
        flipHorizontal={facing === 'right'}
        pose={pose}
        bossPhase={bossPhase}
      />
    );
  }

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

  const phase1Node =
    (!useHitPose && !useAttackPose && imgFailed) || !activeSrc ? (
      renderFallbackSvg(FALLBACK_BOSS_SPRITE, size, facing === 'right')
    ) : (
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

  if (bossPhase >= 2 && isAwakenedBossKey(monsterKey)) {
    return (
      <AwakenedBossHd2dSprite
        bossKey={monsterKey}
        size={size}
        facing={facing}
        pose={pose}
        fallbackNode={phase1Node}
      />
    );
  }

  return phase1Node;
}
