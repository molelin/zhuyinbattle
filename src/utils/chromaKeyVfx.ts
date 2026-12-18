import { useEffect, useState } from 'react';
import {
  COMBAT_VFX_ASSETS,
  type ChromaKeyMode,
  type CombatVfxAssetKey,
} from './stageAssets.ts';

const processedUrlCache = new Map<string, string>();
const inFlightCache = new Map<string, Promise<string>>();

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
 * Offscreen Canvas chroma-key processor that cleanly removes #00FF00 (green)
 * and #FF00FF (magenta) backgrounds with background-unmixing despill so zero
 * green/pink fringe remains on pixel-art VFX overlays.
 */
function keyCanvasPixels(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  keyMode: ChromaKeyMode,
): void {
  const n = w * h;
  // Sample average chroma background from the 4 corners
  const corners = [
    [2, 2],
    [Math.max(0, w - 3), 2],
    [2, Math.max(0, h - 3)],
    [Math.max(0, w - 3), Math.max(0, h - 3)],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let hasAlphaBg = false;
  for (const [cx, cy] of corners) {
    const idx = (cy * w + cx) * 4;
    if (data[idx + 3] < 20) {
      hasAlphaBg = true;
    }
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  // If already transparent PNG, leave untouched
  if (hasAlphaBg) return;

  bgR /= 4;
  bgG /= 4;
  bgB /= 4;

  if (keyMode === 'green') {
    const bgExcess = Math.max(175, bgG - Math.max(bgR, bgB));
    for (let i = 0; i < n; i += 1) {
      const idx = i * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const maxRB = r > b ? r : b;
      const excess = g - maxRB;

      if (excess <= 14) {
        data[idx + 3] = 255;
        continue;
      }

      const norm = (excess - 14) / (bgExcess - 28);
      if (norm >= 0.95) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
        continue;
      }

      const alpha = clamp(1 - norm, 0, 1);
      if (alpha < 0.04) {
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
        gf = fgMaxRB + (gf - fgMaxRB) * 0.1;
      }
      data[idx] = Math.round(rf);
      data[idx + 1] = Math.round(gf);
      data[idx + 2] = Math.round(bf);
      data[idx + 3] = Math.round(alpha * 255);
    }
    return;
  }

  const bgExcess = Math.max(175, Math.min(bgR, bgB) - bgG);

  if (keyMode === 'magenta') {
    for (let i = 0; i < n; i += 1) {
      const idx = i * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const minRB = r < b ? r : b;
      const excess = minRB - g;

      if (excess <= 10) {
        data[idx + 3] = 255;
        continue;
      }

      const norm = (excess - 10) / (bgExcess - 26);
      if (norm >= 0.94) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
        continue;
      }

      const alpha = clamp(1 - norm, 0, 1);
      if (alpha < 0.04) {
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
        const cap = gf + (Math.min(rf, bf) - gf) * 0.08;
        if (rf > cap && bf > cap) {
          rf = Math.min(rf, cap + Math.max(0, rf - bf) * 0.6);
          bf = Math.min(bf, cap + Math.max(0, bf - rf) * 0.6);
        }
      }
      data[idx] = Math.round(rf);
      data[idx + 1] = Math.round(gf);
      data[idx + 2] = Math.round(bf);
      data[idx + 3] = Math.round(alpha * 255);
    }
    return;
  }

  // magenta_preserve_purple: protect deep purple orbs & celestial violet sigil cores
  const definiteBg = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const minRB = r < b ? r : b;
    const excess = minRB - g;
    if (excess > bgExcess * 0.58 && r > 185 && b > 185 && Math.abs(r - b) < 55) {
      definiteBg[i] = 1;
    }
  }

  const dist = new Int16Array(n);
  dist.fill(99);
  const queue = new Int32Array(n);
  let qHead = 0;
  let qTail = 0;
  for (let i = 0; i < n; i += 1) {
    if (definiteBg[i]) {
      dist[i] = 0;
      queue[qTail++] = i;
    }
  }
  const maxHaloDist = 6;
  while (qHead < qTail) {
    const cur = queue[qHead++];
    const cd = dist[cur];
    if (cd >= maxHaloDist) continue;
    const x = cur % w;
    const y = (cur - x) / w;
    const nd = cd + 1;
    if (x > 0 && dist[cur - 1] > nd) {
      dist[cur - 1] = nd;
      queue[qTail++] = cur - 1;
    }
    if (x + 1 < w && dist[cur + 1] > nd) {
      dist[cur + 1] = nd;
      queue[qTail++] = cur + 1;
    }
    if (y > 0 && dist[cur - w] > nd) {
      dist[cur - w] = nd;
      queue[qTail++] = cur - w;
    }
    if (y + 1 < h && dist[cur + w] > nd) {
      dist[cur + w] = nd;
      queue[qTail++] = cur + w;
    }
  }

  for (let i = 0; i < n; i += 1) {
    const idx = i * 4;
    if (definiteBg[i]) {
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
      continue;
    }
    if (dist[i] > maxHaloDist) {
      data[idx + 3] = 255;
      continue;
    }
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const minRB = r < b ? r : b;
    const excess = minRB - g;
    if (excess <= 16) {
      data[idx + 3] = 255;
      continue;
    }
    // Keep deep purple poison orbs intact
    if (b - r > 28 && r < 185) {
      data[idx + 3] = 255;
      continue;
    }
    const norm = (excess - 16) / (bgExcess * 0.6 - 16);
    const alpha = clamp(1 - norm, 0, 1);
    if (alpha < 0.04) {
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
      continue;
    }
    const invA = 1 / alpha;
    const bgW = 1 - alpha;
    data[idx] = Math.round(clamp((r - bgW * bgR) * invA, 0, 255));
    data[idx + 1] = Math.round(clamp((g - bgW * bgG) * invA, 0, 255));
    data[idx + 2] = Math.round(clamp((b - bgW * bgB) * invA, 0, 255));
    data[idx + 3] = Math.round(alpha * 255);
  }
}

async function processChromaKeyAsset(
  src: string,
  keyMode: ChromaKeyMode,
  maxDim: number,
): Promise<string> {
  if (typeof document === 'undefined') return src;

  const img = await loadImage(src);
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return src;

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  keyCanvasPixels(imageData.data, w, h, keyMode);
  ctx.putImageData(imageData, 0, 0);

  // Tightly crop transparent padding so overlays & tiny status bar icons sit large & centered
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  const d = imageData.data;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (d[(y * w + x) * 4 + 3] >= 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  let outputCanvas = canvas;
  if (maxX >= minX && maxY >= minY) {
    const pad = 2;
    const cx = Math.max(0, minX - pad);
    const cy = Math.max(0, minY - pad);
    const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2);
    const ch = Math.min(h - cy, maxY - minY + 1 + pad * 2);
    const cropped = document.createElement('canvas');
    cropped.width = cw;
    cropped.height = ch;
    const cctx = cropped.getContext('2d');
    if (cctx) {
      cctx.imageSmoothingEnabled = false;
      cctx.drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);
      outputCanvas = cropped;
    }
  }

  // Prefer lightweight ObjectURL, fall back to DataURL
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

export function getChromaKeyedAssetUrl(assetKey: CombatVfxAssetKey): Promise<string> {
  const existing = processedUrlCache.get(assetKey);
  if (existing) return Promise.resolve(existing);

  const pending = inFlightCache.get(assetKey);
  if (pending) return pending;

  const spec = COMBAT_VFX_ASSETS[assetKey];
  const promise = processChromaKeyAsset(spec.src, spec.keyMode, spec.maxDim)
    .then((url) => {
      processedUrlCache.set(assetKey, url);
      inFlightCache.delete(assetKey);
      return url;
    })
    .catch(() => {
      inFlightCache.delete(assetKey);
      return spec.src;
    });

  inFlightCache.set(assetKey, promise);
  return promise;
}

export function getCachedChromaKeyedAssetUrl(assetKey: CombatVfxAssetKey): string | null {
  return processedUrlCache.get(assetKey) ?? null;
}

let preloaded = false;
export function preloadChromaKeyedCombatVfx(): void {
  if (preloaded || typeof window === 'undefined') return;
  preloaded = true;
  (Object.keys(COMBAT_VFX_ASSETS) as CombatVfxAssetKey[]).forEach((key) => {
    void getChromaKeyedAssetUrl(key);
  });
}

export function useChromaKeyedCombatVfx(assetKey: CombatVfxAssetKey): string | null {
  const [url, setUrl] = useState<string | null>(() => getCachedChromaKeyedAssetUrl(assetKey));

  useEffect(() => {
    let active = true;
    const cached = getCachedChromaKeyedAssetUrl(assetKey);
    if (cached) {
      setUrl(cached);
      return;
    }
    void getChromaKeyedAssetUrl(assetKey).then((resolved) => {
      if (active) setUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [assetKey]);

  return url;
}
