import { useEffect, useState } from 'react';
import babelPhase1Src from '../assets/images/boss_babel_phase1_1797593150176.jpg';
import babelPhase2Src from '../assets/images/boss_babel_phase2_1797593156227.jpg';
import babelPhase3Src from '../assets/images/boss_babel_phase3_1797593155273.jpg';

export type BabelBossPhase = 1 | 2 | 3;

const BABEL_PHASE_SOURCES: Record<BabelBossPhase, string> = {
  1: babelPhase1Src,
  2: babelPhase2Src,
  3: babelPhase3Src,
};

const processedUrlCache = new Map<BabelBossPhase, string>();
const inFlightCache = new Map<BabelBossPhase, Promise<string>>();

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

/**
 * Global neon-green (#00FF00) chroma-keyer with background-unmixing alpha and
 * green-spill suppression. Removes both exterior background and enclosed green
 * pockets inside golden runic halos, chains, and wing cutouts with zero halo fringe.
 */
function keyGreenBossPixels(data: Uint8ClampedArray, w: number, h: number): void {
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
    if (data[idx + 3] < 20) return; // Already transparent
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
    if (gf > fgMaxRB) {
      gf = fgMaxRB;
    }

    data[idx] = Math.round(rf);
    data[idx + 1] = Math.round(gf);
    data[idx + 2] = Math.round(bf);
    data[idx + 3] = Math.round(alpha * 255);
  }
}

async function processBabelPhaseSprite(phase: BabelBossPhase): Promise<string> {
  const src = BABEL_PHASE_SOURCES[phase];
  if (typeof document === 'undefined') return src;

  const img = await loadImage(src);
  const maxDim = 512;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return src;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  keyGreenBossPixels(imageData.data, w, h);
  ctx.putImageData(imageData, 0, 0);

  // Tightly crop transparent margins into a centered square so all 3 phases scale evenly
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

export function getBabelBossSpriteUrl(phase: BabelBossPhase): Promise<string> {
  const existing = processedUrlCache.get(phase);
  if (existing) return Promise.resolve(existing);

  const pending = inFlightCache.get(phase);
  if (pending) return pending;

  const promise = processBabelPhaseSprite(phase)
    .then((url) => {
      processedUrlCache.set(phase, url);
      inFlightCache.delete(phase);
      return url;
    })
    .catch(() => {
      inFlightCache.delete(phase);
      return BABEL_PHASE_SOURCES[phase];
    });

  inFlightCache.set(phase, promise);
  return promise;
}

export function getCachedBabelBossSpriteUrl(phase: BabelBossPhase): string | null {
  return processedUrlCache.get(phase) ?? null;
}

let preloadedBabel = false;
export function preloadBabelBossSprites(): void {
  if (preloadedBabel || typeof window === 'undefined') return;
  preloadedBabel = true;
  ([1, 2, 3] as BabelBossPhase[]).forEach((phase) => {
    void getBabelBossSpriteUrl(phase);
  });
}

export function useBabelBossSpriteUrl(phase: BabelBossPhase): string | null {
  const [url, setUrl] = useState<string | null>(() => getCachedBabelBossSpriteUrl(phase));

  useEffect(() => {
    let active = true;
    const cached = getCachedBabelBossSpriteUrl(phase);
    if (cached) {
      setUrl(cached);
      return;
    }
    void getBabelBossSpriteUrl(phase).then((resolved) => {
      if (active) setUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [phase]);

  return url;
}
