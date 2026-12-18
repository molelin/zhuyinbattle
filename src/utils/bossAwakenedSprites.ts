import { useEffect, useState } from 'react';
import treantPhase2Src from '../assets/images/boss_treant_phase2_1797595598994.jpg';
import treantPhase2AttackSrc from '../assets/images/boss_treant_p2_attack_1797607994702.jpg';
import treantPhase2HitSrc from '../assets/images/boss_treant_p2_hit_1797607996713.jpg';
import drakePhase2Src from '../assets/images/boss_drake_phase2_1797595598832.jpg';
import drakePhase2AttackSrc from '../assets/images/boss_drake_p2_attack_1797607995130.jpg';
import drakePhase2HitSrc from '../assets/images/boss_drake_p2_hit_1797607998902.jpg';
import archonPhase2Src from '../assets/images/boss_archon_phase2_1797595599728.jpg';
import archonPhase2AttackSrc from '../assets/images/boss_archon_p2_attack_1797607999599.jpg';
import archonPhase2HitSrc from '../assets/images/boss_archon_p2_hit_1797608000917.jpg';
import type { StageId } from '../shared/types.ts';

export type AwakenedBossKey = 'forest_treant' | 'ember_drake' | 'astral_archon';
export type AwakenedBossPose = 'normal' | 'attack' | 'hit';

interface AwakenedSpriteSpec {
  src: string;
  keyMode: 'green' | 'magenta';
  naturalFacing: 'left' | 'right';
}

const AWAKENED_SPRITE_SPECS: Record<AwakenedBossKey, Record<AwakenedBossPose, AwakenedSpriteSpec>> = {
  forest_treant: {
    normal: {
      src: treantPhase2Src,
      keyMode: 'magenta',
      naturalFacing: 'left',
    },
    attack: {
      src: treantPhase2AttackSrc,
      keyMode: 'magenta',
      naturalFacing: 'left',
    },
    hit: {
      src: treantPhase2HitSrc,
      keyMode: 'magenta',
      naturalFacing: 'left',
    },
  },
  ember_drake: {
    normal: {
      src: drakePhase2Src,
      keyMode: 'green',
      naturalFacing: 'left',
    },
    attack: {
      src: drakePhase2AttackSrc,
      keyMode: 'green',
      naturalFacing: 'left',
    },
    hit: {
      src: drakePhase2HitSrc,
      keyMode: 'green',
      naturalFacing: 'left',
    },
  },
  astral_archon: {
    normal: {
      src: archonPhase2Src,
      keyMode: 'green',
      naturalFacing: 'left',
    },
    attack: {
      src: archonPhase2AttackSrc,
      keyMode: 'green',
      naturalFacing: 'left',
    },
    hit: {
      src: archonPhase2HitSrc,
      keyMode: 'green',
      naturalFacing: 'right',
    },
  },
};

export function getAwakenedBossPoseNaturalFacing(
  key: AwakenedBossKey,
  pose: AwakenedBossPose = 'normal',
): 'left' | 'right' {
  return AWAKENED_SPRITE_SPECS[key][pose]?.naturalFacing ?? 'left';
}

export interface BossPhaseEvolutionMeta {
  stageId: StageId;
  monsterKey: string;
  phase1FormLabel: string;
  phase2FormLabel: string;
  phase3FormLabel?: string;
  phase2EnKicker: string;
  phase2Headline: string;
  phase2Subtitle: string;
  phase2FriendlyTip: string;
  phase2CounterTip: string;
  phase2PrimaryHex: string;
  phase2SecondaryHex: string;
  phase2RimHex: string;
  phase2HaloOuterHex: string;
  phase2HaloInnerHex: string;
  phase2BandGradient: string;
  phase2BackdropGlow: string;
  phase2StrobeBg: string;
  phase2TitleGradient: string;
  phase2SignatureUltimates: string[];
  phase3EnKicker?: string;
  phase3Headline?: string;
  phase3Subtitle?: string;
  phase3FriendlyTip?: string;
}

export const BOSS_PHASE_EVOLUTION_BY_STAGE: Record<StageId, BossPhaseEvolutionMeta> = {
  ancient_forest: {
    stageId: 'ancient_forest',
    monsterKey: 'forest_treant',
    phase1FormLabel: '森守古木態',
    phase2FormLabel: '毒霧森皇態',
    phase2EnKicker: 'FOREST OVERDRIVE · PHASE II',
    phase2Headline: '狂暴進化【毒霧森皇態】',
    phase2Subtitle: '血量低於 50%！晶葉狂放、雙爪風暴裂擊，古木再生與劇毒孢子風暴全面解放！',
    phase2FriendlyTip: '貼心攻略：多拼「火部」字快速破盾，詠唱回血時擊破護盾就能立刻打斷！',
    phase2CounterTip: '聖職者補血解毒、劍士開盾扛傷，優先瞄準火部弱點詞破防！',
    phase2PrimaryHex: '#22c55e',
    phase2SecondaryHex: '#facc15',
    phase2RimHex: '#bef264',
    phase2HaloOuterHex: '#4ade80',
    phase2HaloInnerHex: '#facc15',
    phase2BandGradient:
      'linear-gradient(90deg, rgba(6,22,14,0.97) 0%, rgba(16,74,40,0.94) 38%, rgba(77,124,15,0.88) 74%, rgba(8,20,12,0.97) 100%)',
    phase2BackdropGlow:
      'radial-gradient(ellipse at 64% 50%, rgba(34,197,94,0.36) 0%, rgba(101,163,13,0.22) 44%, rgba(5,12,8,0.78) 100%)',
    phase2StrobeBg:
      'radial-gradient(ellipse at center, rgba(236,252,203,0.92) 0%, rgba(74,222,128,0.45) 45%, transparent 80%)',
    phase2TitleGradient: 'linear-gradient(180deg, #ffffff 0%, #d9f99d 48%, #22c55e 100%)',
    phase2SignatureUltimates: ['劇毒孢子風暴', '森林怒嚎'],
  },
  ember_ruins: {
    stageId: 'ember_ruins',
    monsterKey: 'ember_drake',
    phase1FormLabel: '岩鎧盤龍態',
    phase2FormLabel: '紅蓮熔核態',
    phase2EnKicker: 'MOLTEN AWAKENING · PHASE II',
    phase2Headline: '狂暴進化【紅蓮熔核態】',
    phase2Subtitle: '血量低於 50%！岩甲碎裂、熾翼騰空俯衝，焚城龍息與紅蓮烈焰席捲全場！',
    phase2FriendlyTip: '貼心攻略：搶先用發燙「熔岩注音」與「水部」字破盾，可觸發龍息反噬反炸魔王！',
    phase2CounterTip: '趁熱使用過熱注音＋水部詞加速破盾，打斷龍息能反炸 8% 巨額傷害！',
    phase2PrimaryHex: '#f97316',
    phase2SecondaryHex: '#fde047',
    phase2RimHex: '#fed7aa',
    phase2HaloOuterHex: '#fb923c',
    phase2HaloInnerHex: '#ef4444',
    phase2BandGradient:
      'linear-gradient(90deg, rgba(26,7,6,0.97) 0%, rgba(127,29,29,0.94) 38%, rgba(194,65,12,0.9) 74%, rgba(22,8,6,0.97) 100%)',
    phase2BackdropGlow:
      'radial-gradient(ellipse at 64% 50%, rgba(249,115,22,0.38) 0%, rgba(220,38,38,0.24) 44%, rgba(14,6,5,0.78) 100%)',
    phase2StrobeBg:
      'radial-gradient(ellipse at center, rgba(254,249,195,0.94) 0%, rgba(249,115,22,0.48) 45%, transparent 80%)',
    phase2TitleGradient: 'linear-gradient(180deg, #ffffff 0%, #fef08a 46%, #f97316 100%)',
    phase2SignatureUltimates: ['焚城龍息', '紅蓮烈焰'],
  },
  astral_sanctum: {
    stageId: 'astral_sanctum',
    monsterKey: 'astral_archon',
    phase1FormLabel: '星律戒守態',
    phase2FormLabel: '虛空審判態',
    phase2EnKicker: 'CELESTIAL JUDGMENT · PHASE II',
    phase2Headline: '狂暴進化【虛空審判態】',
    phase2Subtitle: '血量低於 50%！星環全開、瞬移降臨，星界吞噬、審判星雨與星穹終末波爆發！',
    phase2FriendlyTip: '貼心攻略：多拼「心部」字與長詞破盾，破防暈眩期間會暫停吞噬注音倒數！',
    phase2CounterTip: '快用「心部」字與長詞擊破護盾，就能奪回注音並阻止星界吞噬！',
    phase2PrimaryHex: '#38bdf8',
    phase2SecondaryHex: '#facc15',
    phase2RimHex: '#e0f2fe',
    phase2HaloOuterHex: '#facc15',
    phase2HaloInnerHex: '#38bdf8',
    phase2BandGradient:
      'linear-gradient(90deg, rgba(8,10,28,0.97) 0%, rgba(30,41,105,0.94) 38%, rgba(76,29,149,0.9) 74%, rgba(8,10,26,0.97) 100%)',
    phase2BackdropGlow:
      'radial-gradient(ellipse at 64% 50%, rgba(56,189,248,0.36) 0%, rgba(129,140,248,0.26) 44%, rgba(6,8,20,0.8) 100%)',
    phase2StrobeBg:
      'radial-gradient(ellipse at center, rgba(224,242,254,0.95) 0%, rgba(56,189,248,0.46) 45%, transparent 80%)',
    phase2TitleGradient: 'linear-gradient(180deg, #ffffff 0%, #bae6fd 46%, #facc15 100%)',
    phase2SignatureUltimates: ['審判星雨', '星穹終末波'],
  },
  babel_abyss: {
    stageId: 'babel_abyss',
    monsterKey: 'babel_leviathan',
    phase1FormLabel: '封印聖塔態',
    phase2FormLabel: '裂界吞噬態',
    phase3FormLabel: '終末崩滅態',
    phase2EnKicker: 'SEAL SHATTERED · PHASE II',
    phase2Headline: '形態解放【裂界吞噬態】',
    phase2Subtitle: '塔身裂解！深淵裂顎粉碎護盾、虛空漩渦虹吸能量與黑炎吐息降臨！',
    phase2FriendlyTip: '貼心攻略：鎖定「言部」字破盾打斷寂滅吐息，撐到 30% 會喚醒小羊共鳴！',
    phase2CounterTip: '留意能量虹吸與護盾粉碎，集中「言部」詞與奧義反制！',
    phase2PrimaryHex: '#e879f9',
    phase2SecondaryHex: '#facc15',
    phase2RimHex: '#fae8ff',
    phase2HaloOuterHex: '#e879f9',
    phase2HaloInnerHex: '#f43f5e',
    phase2BandGradient:
      'linear-gradient(90deg, rgba(18,5,28,0.98) 0%, rgba(88,28,135,0.94) 38%, rgba(157,23,77,0.9) 74%, rgba(15,5,24,0.98) 100%)',
    phase2BackdropGlow:
      'radial-gradient(ellipse at 64% 50%, rgba(232,121,249,0.4) 0%, rgba(190,24,93,0.28) 46%, rgba(9,4,18,0.82) 100%)',
    phase2StrobeBg:
      'radial-gradient(ellipse at center, rgba(250,232,255,0.95) 0%, rgba(232,121,249,0.5) 45%, transparent 80%)',
    phase2TitleGradient: 'linear-gradient(180deg, #ffffff 0%, #f5d0fe 48%, #facc15 100%)',
    phase2SignatureUltimates: ['吞言虛空漩渦', '崩塔黑炎吐息', '終末巴別崩滅', '萬言歸寂洪流'],
    phase3EnKicker: 'ABYSS AWAKENING · PHASE III',
    phase3Headline: '終末覺醒【終末崩滅態】',
    phase3Subtitle: '六翼蔽天！終末崩滅、失語審判與生命虹吸解放——牧者共鳴發動！',
    phase3FriendlyTip: '貼心攻略：三隻小羊已進入【牧者共鳴】冷卻減半！全力拼詞與奧義收尾！',
  },
};

export function getBossEvolutionMetaByMonsterKey(
  monsterKey?: string,
): BossPhaseEvolutionMeta | null {
  if (!monsterKey) return null;
  if (monsterKey === 'forest_treant') return BOSS_PHASE_EVOLUTION_BY_STAGE.ancient_forest;
  if (monsterKey === 'ember_drake') return BOSS_PHASE_EVOLUTION_BY_STAGE.ember_ruins;
  if (monsterKey === 'astral_archon') return BOSS_PHASE_EVOLUTION_BY_STAGE.astral_sanctum;
  if (monsterKey === 'babel_leviathan') return BOSS_PHASE_EVOLUTION_BY_STAGE.babel_abyss;
  return null;
}

export function isAwakenedBossKey(key?: string): key is AwakenedBossKey {
  return key === 'forest_treant' || key === 'ember_drake' || key === 'astral_archon';
}

export function isBossSignatureUltimateSkill(
  monsterKey: string | undefined,
  skillName: string,
  isAoe: boolean,
  bossPhase: 1 | 2 | 3,
): boolean {
  if (!monsterKey) return false;
  if (skillName.includes('焚城龍息')) return true;
  if (bossPhase < 2) return false;
  const meta = getBossEvolutionMetaByMonsterKey(monsterKey);
  if (meta && meta.phase2SignatureUltimates.some((name) => skillName.includes(name))) {
    return true;
  }
  return isAoe && bossPhase >= 2;
}

type CacheKey = `${AwakenedBossKey}_${AwakenedBossPose}`;

const processedUrlCache = new Map<CacheKey, string>();
const inFlightCache = new Map<CacheKey, Promise<string>>();

const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function keyGreenPixels(data: Uint8ClampedArray, w: number, h: number): void {
  const n = w * h;
  const corners = [
    [2, 2],
    [Math.max(0, w - 3), 2],
    [2, Math.max(0, h - 3)],
    [Math.max(0, w - 3), Math.max(0, h - 3)],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [cx, cy] of corners) {
    const idx = (cy * w + cx) * 4;
    if (data[idx + 3] < 20) return;
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  bgR /= 4;
  bgG /= 4;
  bgB /= 4;

  const bgExcess = Math.max(175, bgG - Math.max(bgR, bgB));

  for (let i = 0; i < n; i += 1) {
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const maxRB = r > b ? r : b;
    const excess = g - maxRB;

    if (excess <= 10) {
      data[idx + 3] = 255;
      continue;
    }

    const norm = (excess - 10) / (bgExcess - 32);
    if (norm >= 0.88) {
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
      continue;
    }

    const alpha = clamp(1 - norm, 0, 1);
    if (alpha < 0.05) {
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
      continue;
    }

    const invA = 1 / alpha;
    const bgW = 1 - alpha;
    const rf = clamp((r - bgW * bgR) * invA, 0, 255);
    const bf = clamp((b - bgW * bgB) * invA, 0, 255);
    let gf = clamp((g - bgW * bgG) * invA, 0, 255);
    const fgMaxRB = rf > bf ? rf : bf;
    if (gf > fgMaxRB) gf = fgMaxRB;

    data[idx] = Math.round(rf);
    data[idx + 1] = Math.round(gf);
    data[idx + 2] = Math.round(bf);
    data[idx + 3] = Math.round(alpha * 255);
  }
}

function keyMagentaPixels(data: Uint8ClampedArray, w: number, h: number): void {
  const n = w * h;
  const corners = [
    [2, 2],
    [Math.max(0, w - 3), 2],
    [2, Math.max(0, h - 3)],
    [Math.max(0, w - 3), Math.max(0, h - 3)],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [cx, cy] of corners) {
    const idx = (cy * w + cx) * 4;
    if (data[idx + 3] < 20) return;
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  bgR /= 4;
  bgG /= 4;
  bgB /= 4;

  const bgExcess = Math.max(170, Math.min(bgR, bgB) - bgG);

  for (let i = 0; i < n; i += 1) {
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const minRB = r < b ? r : b;
    const excess = minRB - g;

    if (excess <= 12) {
      data[idx + 3] = 255;
      continue;
    }

    const norm = (excess - 12) / (bgExcess - 32);
    if (norm >= 0.86) {
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
      continue;
    }

    const alpha = clamp(1 - norm, 0, 1);
    if (alpha < 0.06) {
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
      continue;
    }

    const invA = 1 / alpha;
    const bgW = 1 - alpha;
    let rf = clamp((r - bgW * bgR) * invA, 0, 255);
    const gf = clamp((g - bgW * bgG) * invA, 0, 255);
    let bf = clamp((b - bgW * bgB) * invA, 0, 255);
    if (rf > gf && bf > gf) {
      const cap = gf + 8;
      if (rf > cap && bf > cap) {
        rf = Math.min(rf, cap);
        bf = Math.min(bf, cap);
      }
    }

    data[idx] = Math.round(rf);
    data[idx + 1] = Math.round(gf);
    data[idx + 2] = Math.round(bf);
    data[idx + 3] = Math.round(alpha * 255);
  }
}

async function processAwakenedBossSprite(
  key: AwakenedBossKey,
  pose: AwakenedBossPose,
): Promise<string> {
  const spec = AWAKENED_SPRITE_SPECS[key][pose];
  if (typeof document === 'undefined') return spec.src;

  const img = await loadImage(spec.src);
  const maxDim = 512;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return spec.src;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  if (spec.keyMode === 'magenta') {
    keyMagentaPixels(imageData.data, w, h);
  } else {
    keyGreenPixels(imageData.data, w, h);
  }
  ctx.putImageData(imageData, 0, 0);

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  const d = imageData.data;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (d[(y * w + x) * 4 + 3] >= 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  let outputCanvas = canvas;
  if (maxX >= minX && maxY >= minY) {
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const pad = Math.max(6, Math.round(Math.max(bw, bh) * 0.03));
    const side = Math.max(bw, bh) + pad * 2;
    const sq = document.createElement('canvas');
    sq.width = side;
    sq.height = side;
    const sctx = sq.getContext('2d');
    if (sctx) {
      const dx = Math.round((side - bw) / 2);
      const dy = Math.round((side - bh) / 2);
      sctx.drawImage(canvas, minX, minY, bw, bh, dx, dy, bw, bh);
      outputCanvas = sq;
    }
  }

  return await new Promise<string>((resolve) => {
    if (typeof outputCanvas.toBlob === 'function' && typeof URL !== 'undefined') {
      outputCanvas.toBlob((blob) => {
        if (blob) {
          resolve(URL.createObjectURL(blob));
        } else {
          resolve(outputCanvas.toDataURL('image/png'));
        }
      }, 'image/png');
    } else {
      resolve(outputCanvas.toDataURL('image/png'));
    }
  });
}

export function getAwakenedBossSpriteUrl(
  key: AwakenedBossKey,
  pose: AwakenedBossPose = 'normal',
): Promise<string> {
  const cacheKey: CacheKey = `${key}_${pose}`;
  const existing = processedUrlCache.get(cacheKey);
  if (existing) return Promise.resolve(existing);

  const pending = inFlightCache.get(cacheKey);
  if (pending) return pending;

  const promise = processAwakenedBossSprite(key, pose)
    .then((url) => {
      processedUrlCache.set(cacheKey, url);
      inFlightCache.delete(cacheKey);
      return url;
    })
    .catch(() => {
      inFlightCache.delete(cacheKey);
      return AWAKENED_SPRITE_SPECS[key][pose].src;
    });

  inFlightCache.set(cacheKey, promise);
  return promise;
}

export function getCachedAwakenedBossSpriteUrl(
  key: AwakenedBossKey,
  pose: AwakenedBossPose = 'normal',
): string | null {
  return processedUrlCache.get(`${key}_${pose}`) ?? null;
}

let preloadedAwakened = false;
export function preloadAwakenedBossSprites(): void {
  if (preloadedAwakened || typeof window === 'undefined') return;
  preloadedAwakened = true;
  const keys: AwakenedBossKey[] = ['forest_treant', 'ember_drake', 'astral_archon'];
  const poses: AwakenedBossPose[] = ['normal', 'attack', 'hit'];
  for (const key of keys) {
    for (const pose of poses) {
      void getAwakenedBossSpriteUrl(key, pose);
    }
  }
}

export function useAwakenedBossSpriteUrl(
  key: AwakenedBossKey | null,
  pose: AwakenedBossPose = 'normal',
): string | null {
  const [url, setUrl] = useState<string | null>(() =>
    key ? getCachedAwakenedBossSpriteUrl(key, pose) : null,
  );

  useEffect(() => {
    if (!key) {
      setUrl(null);
      return;
    }
    let active = true;
    const cached = getCachedAwakenedBossSpriteUrl(key, pose);
    if (cached) {
      setUrl(cached);
      return;
    }
    void getAwakenedBossSpriteUrl(key, pose).then((resolved) => {
      if (active) setUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [key, pose]);

  return url;
}
