import { useEffect, useState } from 'react';
import type { LambStageId } from '../shared/types.ts';
import lambLuluSrc from '../assets/images/lamb_lulu_forest_1797592315081.jpg';
import lambNuannuanSrc from '../assets/images/lamb_nuannuan_ember_1797592316764.jpg';
import lambXingrongSrc from '../assets/images/lamb_xingrong_astral_1797592317844.jpg';

type LambKeyMode = 'magenta' | 'green';

interface LambSpriteSpec {
  src: string;
  keyMode: LambKeyMode;
  maxDim: number;
}

const LAMB_SPRITE_SPECS: Record<LambStageId, LambSpriteSpec> = {
  ancient_forest: {
    src: lambLuluSrc,
    keyMode: 'magenta',
    maxDim: 320,
  },
  ember_ruins: {
    src: lambNuannuanSrc,
    keyMode: 'green',
    maxDim: 320,
  },
  astral_sanctum: {
    src: lambXingrongSrc,
    keyMode: 'green',
    maxDim: 320,
  },
};

const processedUrlCache = new Map<LambStageId, string>();
const inFlightCache = new Map<LambStageId, Promise<string>>();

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

function chromaExcess(r: number, g: number, b: number, keyMode: LambKeyMode): number {
  if (keyMode === 'green') {
    return g - (r > b ? r : b);
  }
  return (r < b ? r : b) - g;
}

function isBgCandidate(r: number, g: number, b: number, keyMode: LambKeyMode): boolean {
  const excess = chromaExcess(r, g, b, keyMode);
  if (keyMode === 'green') {
    return excess > 42 && g > 110;
  }
  return excess > 42 && Math.abs(r - b) < 95 && r > 110 && b > 110;
}

/**
 * Edge-connected flood-fill chroma-keyer + 2px anti-fringe despill.
 * Removes only the exterior flat chroma-key background while protecting every
 * interior pixel of the lamb sprite (eyes, blush, accessories, wool).
 */
function keyLambSpritePixels(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  keyMode: LambKeyMode,
): void {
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
    if (data[idx + 3] < 20) return; // Already transparent PNG
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  bgR /= 4;
  bgG /= 4;
  bgB /= 4;

  // 1. BFS flood-fill from image borders to isolate exterior chroma background
  const isBg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;

  const trySeed = (i: number) => {
    if (isBg[i]) return;
    const idx = i * 4;
    if (isBgCandidate(data[idx], data[idx + 1], data[idx + 2], keyMode)) {
      isBg[i] = 1;
      queue[tail++] = i;
    }
  };

  for (let x = 0; x < w; x += 1) {
    trySeed(x);
    trySeed((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y += 1) {
    trySeed(y * w);
    trySeed(y * w + (w - 1));
  }

  while (head < tail) {
    const cur = queue[head++];
    const x = cur % w;
    const y = (cur - x) / w;
    if (x > 0) trySeed(cur - 1);
    if (x + 1 < w) trySeed(cur + 1);
    if (y > 0) trySeed(cur - w);
    if (y + 1 < h) trySeed(cur + w);
  }

  // 2. Measure distance (up to 3px) from removed background for surgical edge despill
  const dist = new Uint8Array(n);
  dist.fill(9);
  head = 0;
  tail = 0;
  for (let i = 0; i < n; i += 1) {
    if (isBg[i]) {
      dist[i] = 0;
      queue[tail++] = i;
    }
  }
  const maxDespillDist = 3;
  while (head < tail) {
    const cur = queue[head++];
    const cd = dist[cur];
    if (cd >= maxDespillDist) continue;
    const x = cur % w;
    const y = (cur - x) / w;
    const nd = cd + 1;
    if (x > 0 && dist[cur - 1] > nd) {
      dist[cur - 1] = nd;
      queue[tail++] = cur - 1;
    }
    if (x + 1 < w && dist[cur + 1] > nd) {
      dist[cur + 1] = nd;
      queue[tail++] = cur + 1;
    }
    if (y > 0 && dist[cur - w] > nd) {
      dist[cur - w] = nd;
      queue[tail++] = cur - w;
    }
    if (y + 1 < h && dist[cur + w] > nd) {
      dist[cur + w] = nd;
      queue[tail++] = cur + w;
    }
  }

  const bgExcess = Math.max(150, chromaExcess(bgR, bgG, bgB, keyMode));

  // 3. Apply clean alpha & despill on edge fringe pixels
  for (let i = 0; i < n; i += 1) {
    const idx = i * 4;
    if (isBg[i]) {
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
      continue;
    }

    if (dist[i] > maxDespillDist) {
      data[idx + 3] = 255;
      continue;
    }

    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const excess = chromaExcess(r, g, b, keyMode);

    if (excess <= 8) {
      data[idx + 3] = 255;
      continue;
    }

    const alpha =
      dist[i] === 1
        ? clamp(1 - (excess - 8) / (bgExcess * 0.48), 0, 1)
        : clamp(1 - (excess - 16) / (bgExcess * 0.65), 0.15, 1);

    if (alpha < 0.08) {
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
      continue;
    }

    // Despill chroma fringe along the dark outline
    let rf = r;
    let gf = g;
    let bf = b;
    if (keyMode === 'green') {
      const cap = Math.max(rf, bf);
      if (gf > cap) gf = cap;
    } else {
      const cap = gf + 4;
      if (rf > cap && bf > cap) {
        const diff = Math.min(rf, bf) - cap;
        rf = Math.max(0, rf - diff * 0.92);
        bf = Math.max(0, bf - diff * 0.92);
      }
    }

    data[idx] = Math.round(rf);
    data[idx + 1] = Math.round(gf);
    data[idx + 2] = Math.round(bf);
    data[idx + 3] = Math.round(alpha * 255);
  }
}

async function processLambSprite(stageId: LambStageId): Promise<string> {
  const spec = LAMB_SPRITE_SPECS[stageId];
  if (typeof document === 'undefined') return spec.src;

  const img = await loadImage(spec.src);
  const scale = Math.min(1, spec.maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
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
  keyLambSpritePixels(imageData.data, w, h, spec.keyMode);
  ctx.putImageData(imageData, 0, 0);

  // Tightly crop transparent bounds into a centered square so all 3 lambs scale consistently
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
    const pad = Math.max(4, Math.round(Math.max(bw, bh) * 0.04));
    const side = Math.max(bw, bh) + pad * 2;
    const sq = document.createElement('canvas');
    sq.width = side;
    sq.height = side;
    const sctx = sq.getContext('2d');
    if (sctx) {
      const dx = Math.round((side - bw) / 2);
      const dy = Math.round(side - pad - bh); // Bottom-aligned so hooves sit cleanly on ground shadow!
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

export function getLambSpriteUrl(stageId: LambStageId): Promise<string> {
  const existing = processedUrlCache.get(stageId);
  if (existing) return Promise.resolve(existing);

  const pending = inFlightCache.get(stageId);
  if (pending) return pending;

  const promise = processLambSprite(stageId)
    .then((url) => {
      processedUrlCache.set(stageId, url);
      inFlightCache.delete(stageId);
      return url;
    })
    .catch(() => {
      inFlightCache.delete(stageId);
      return LAMB_SPRITE_SPECS[stageId].src;
    });

  inFlightCache.set(stageId, promise);
  return promise;
}

export function getCachedLambSpriteUrl(stageId: LambStageId): string | null {
  return processedUrlCache.get(stageId) ?? null;
}

let preloadedLambs = false;
export function preloadLambSprites(): void {
  if (preloadedLambs || typeof window === 'undefined') return;
  preloadedLambs = true;
  (['ancient_forest', 'ember_ruins', 'astral_sanctum'] as LambStageId[]).forEach((id) => {
    void getLambSpriteUrl(id);
  });
}

export function useLambSpriteUrl(stageId: LambStageId): string | null {
  const [url, setUrl] = useState<string | null>(() => getCachedLambSpriteUrl(stageId));

  useEffect(() => {
    let active = true;
    const cached = getCachedLambSpriteUrl(stageId);
    if (cached) {
      setUrl(cached);
      return;
    }
    void getLambSpriteUrl(stageId).then((resolved) => {
      if (active) setUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [stageId]);

  return url;
}
