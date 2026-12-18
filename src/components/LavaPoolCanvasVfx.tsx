import { useEffect, useRef } from 'react';
import type { HeatedTileEntry } from '../shared/types.ts';

export interface LavaBurstRequest {
  id: string;
  symbol: string;
  kind: 'ignite' | 'explode' | 'consume';
  /** Optional fallback normalized coordinates if tile DOM element is temporarily absent */
  fallbackX?: number;
  fallbackY?: number;
}

interface LavaPoolCanvasVfxProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  heatedTiles: HeatedTileEntry[];
  burstQueue: LavaBurstRequest[];
  paused?: boolean;
}

interface FireParticle {
  kind: 'flame' | 'ember' | 'shrapnel' | 'smoke' | 'forge';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  seed: number;
  gravity: number;
  drag: number;
  hot: number; // 0..1 blackbody heat intensity
}

interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  lineWidth: number;
  life: number;
  maxLife: number;
  color: string;
  fillFlash?: boolean;
}

interface TileRect {
  symbol: string;
  cx: number;
  cy: number;
  w: number;
  h: number;
  urgency: number; // 0 (fresh) -> 1 (about to explode)
}

function blackbodyColor(heat: number, alpha: number): string {
  // Smooth physical blackbody fire ramp: white-gold -> bright yellow -> molten orange -> crimson -> deep ember
  const a = Math.max(0, Math.min(1, alpha));
  if (heat > 0.82) return `rgba(255, 252, 224, ${a})`;
  if (heat > 0.62) return `rgba(253, 224, 71, ${a})`;
  if (heat > 0.4) return `rgba(251, 146, 60, ${a})`;
  if (heat > 0.2) return `rgba(239, 68, 68, ${a})`;
  return `rgba(153, 27, 27, ${a})`;
}

/**
 * High-FPS HTML5 Canvas Fire, Ember & Volcanic Explosion Overlay for Overheated Lava Zhuyin Tiles.
 * Combines additive ('lighter') blackbody flame puffs, curl-drifting embers, ballistic lava shrapnel,
 * dual shockwave blast rings, and dark volcanic smoke plumes.
 * Automatically idles (cancels rAF) when no heated tiles and no particles remain.
 */
export function LavaPoolCanvasVfx({
  containerRef,
  heatedTiles,
  burstQueue,
  paused = false,
}: LavaPoolCanvasVfxProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<FireParticle[]>([]);
  const shockwavesRef = useRef<ShockwaveRing[]>([]);
  const heatedRef = useRef<HeatedTileEntry[]>(heatedTiles);
  const pausedRef = useRef<boolean>(paused);
  const processedBurstIdsRef = useRef<Set<string>>(new Set());
  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);

  heatedRef.current = heatedTiles;
  pausedRef.current = paused;

  const findTileRect = (symbol: string): TileRect | null => {
    const container = containerRef.current;
    if (!container) return null;
    const containerRect = container.getBoundingClientRect();
    const el = container.querySelector<HTMLElement>(`[data-zhuyin-symbol="${symbol}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return {
      symbol,
      cx: r.left - containerRect.left + r.width / 2,
      cy: r.top - containerRect.top + r.height / 2,
      w: r.width,
      h: r.height,
      urgency: 0.5,
    };
  };

  const spawnBurst = (req: LavaBurstRequest) => {
    const container = containerRef.current;
    const cw = container?.clientWidth ?? 420;
    const ch = container?.clientHeight ?? 200;
    const rect = findTileRect(req.symbol);
    const cx = rect ? rect.cx : (req.fallbackX ?? cw * 0.5);
    const cy = rect ? rect.cy : (req.fallbackY ?? ch * 0.65);
    const particles = particlesRef.current;
    const shockwaves = shockwavesRef.current;

    if (req.kind === 'ignite') {
      // Blazing magma ring + 22 erupting ignition sparks
      shockwaves.push({
        x: cx,
        y: cy,
        radius: 6,
        maxRadius: 56,
        lineWidth: 4.5,
        life: 0,
        maxLife: 0.42,
        color: '#fb923c',
        fillFlash: true,
      });
      for (let i = 0; i < 22; i += 1) {
        const angle = (Math.PI * 2 * i) / 22 + (Math.random() - 0.5) * 0.3;
        const speed = 55 + Math.random() * 135;
        particles.push({
          kind: i % 3 === 0 ? 'flame' : 'ember',
          x: cx + (Math.random() - 0.5) * 14,
          y: cy + (Math.random() - 0.5) * 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 30,
          radius: i % 3 === 0 ? 7 + Math.random() * 5 : 2 + Math.random() * 2.2,
          maxRadius: 12,
          life: 0,
          maxLife: 0.38 + Math.random() * 0.34,
          seed: Math.random() * 100,
          gravity: i % 3 === 0 ? -45 : 95,
          drag: 0.94,
          hot: 0.8 + Math.random() * 0.2,
        });
      }
      return;
    }

    if (req.kind === 'consume') {
      // Triumphant molten-gold forge nova spiraling upward toward the battle stage
      shockwaves.push({
        x: cx,
        y: cy,
        radius: 8,
        maxRadius: 72,
        lineWidth: 5,
        life: 0,
        maxLife: 0.45,
        color: '#fde047',
        fillFlash: true,
      });
      shockwaves.push({
        x: cx,
        y: cy,
        radius: 4,
        maxRadius: 48,
        lineWidth: 3,
        life: 0,
        maxLife: 0.34,
        color: '#fb923c',
      });
      for (let i = 0; i < 28; i += 1) {
        const angle = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
        const speed = 90 + Math.random() * 185;
        particles.push({
          kind: 'forge',
          x: cx + (Math.random() - 0.5) * 16,
          y: cy + (Math.random() - 0.5) * 10,
          vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 60,
          vy: Math.sin(angle) * speed - 40,
          radius: 2.2 + Math.random() * 2.8,
          maxRadius: 6,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.35,
          seed: Math.random() * 100,
          gravity: -65,
          drag: 0.95,
          hot: 0.9 + Math.random() * 0.1,
        });
      }
      return;
    }

    // === 'explode': FULL MULTI-STAGE VOLCANIC DETONATION! ===
    // 1. Primary incandescent shockwave + thermal core flash
    shockwaves.push({
      x: cx,
      y: cy,
      radius: 10,
      maxRadius: 128,
      lineWidth: 8,
      life: 0,
      maxLife: 0.52,
      color: '#fef08a',
      fillFlash: true,
    });
    // 2. Heavy crimson-orange blast pressure wave
    shockwaves.push({
      x: cx,
      y: cy,
      radius: 6,
      maxRadius: 162,
      lineWidth: 5.5,
      life: 0,
      maxLife: 0.68,
      color: '#ef4444',
    });
    // 3. Dark volcanic smoke plumes billowing behind the blast
    for (let i = 0; i < 14; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 28 + Math.random() * 88;
      particles.push({
        kind: 'smoke',
        x: cx + (Math.random() - 0.5) * 18,
        y: cy + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 22,
        radius: 10 + Math.random() * 10,
        maxRadius: 28 + Math.random() * 14,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.45,
        seed: Math.random() * 100,
        gravity: -28,
        drag: 0.92,
        hot: 0.15,
      });
    }
    // 4. Expanding fiery blast fireballs
    for (let i = 0; i < 20; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 145;
      particles.push({
        kind: 'flame',
        x: cx + (Math.random() - 0.5) * 14,
        y: cy + (Math.random() - 0.5) * 12,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 24,
        radius: 9 + Math.random() * 9,
        maxRadius: 22,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.36,
        seed: Math.random() * 100,
        gravity: -35,
        drag: 0.91,
        hot: 0.85 + Math.random() * 0.15,
      });
    }
    // 5. 42 high-velocity ballistic lava shrapnel streaks with gravity arcs
    for (let i = 0; i < 42; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 110 + Math.random() * 260;
      particles.push({
        kind: 'shrapnel',
        x: cx + (Math.random() - 0.5) * 12,
        y: cy + (Math.random() - 0.5) * 10,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 55,
        radius: 1.8 + Math.random() * 2.6,
        maxRadius: 4.5,
        life: 0,
        maxLife: 0.46 + Math.random() * 0.52,
        seed: Math.random() * 100,
        gravity: 280,
        drag: 0.96,
        hot: 0.78 + Math.random() * 0.22,
      });
    }
  };

  // Start or continue rAF loop whenever heated tiles or bursts exist
  const ensureLoopRunning = () => {
    if (rafIdRef.current !== null) return;
    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reducedMotion) return;

    lastFrameTimeRef.current = performance.now();

    const tick = (now: number) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) {
        rafIdRef.current = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.008, (now - lastFrameTimeRef.current) / 1000));
      lastFrameTimeRef.current = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      if (cw <= 0 || ch <= 0) {
        rafIdRef.current = null;
        return;
      }
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafIdRef.current = null;
        return;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cw, ch);

      const particles = particlesRef.current;
      const shockwaves = shockwavesRef.current;
      const activeHeated = pausedRef.current ? [] : heatedRef.current;

      // 1. Emit continuous rising flame puffs + flying embers from every active heated tile
      if (activeHeated.length > 0 && particles.length < 260) {
        const containerRect = container.getBoundingClientRect();
        for (const entry of activeHeated) {
          const el = container.querySelector<HTMLElement>(
            `[data-zhuyin-symbol="${entry.symbol}"]`,
          );
          if (!el) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const cx = r.left - containerRect.left + r.width / 2;
          const topY = r.top - containerRect.top;
          const cy = topY + r.height / 2;
          const maxMs = Math.max(1000, entry.maxMs || 10000);
          const urgency = Math.max(0, Math.min(1, 1 - entry.remainingMs / maxMs));
          const isCritical = entry.remainingMs <= 4200;

          // Rising flame tongues strictly along the TOP EDGE & outer corners so the Zhuyin glyph stays crystal clear
          const flameCount = isCritical ? 2 : 1;
          for (let i = 0; i < flameCount; i += 1) {
            if (Math.random() > (isCritical ? 0.64 : 0.42)) continue;
            const onSideRim = Math.random() < 0.28;
            const sideSign = Math.random() < 0.5 ? -1 : 1;
            const px = onSideRim
              ? cx + sideSign * (r.width * 0.5 + 1)
              : cx + (Math.random() - 0.5) * (r.width * 0.84);
            const py = onSideRim
              ? topY + r.height * (0.12 + Math.random() * 0.55)
              : topY - 1 + Math.random() * 2.5;
            particles.push({
              kind: 'flame',
              x: px,
              y: py,
              vx: onSideRim
                ? sideSign * (10 + Math.random() * 14)
                : (Math.random() - 0.5) * (isCritical ? 22 : 12),
              vy: -(32 + Math.random() * (isCritical ? 48 : 32)),
              radius: (isCritical ? 3.4 : 2.6) + Math.random() * 2.3,
              maxRadius: 7,
              life: 0,
              maxLife: 0.28 + Math.random() * 0.26,
              seed: Math.random() * 100,
              gravity: -38,
              drag: 0.96,
              hot: 0.52 + urgency * 0.3 + Math.random() * 0.08,
            });
          }

          // Crisp embers & sparks leaping outward from the tile rim (never blocking center glyph)
          const emberChance = isCritical ? 0.65 : 0.36;
          if (Math.random() < emberChance) {
            const edgePick = Math.random();
            let ex = cx;
            let ey = topY - 1;
            if (edgePick < 0.55) {
              ex = cx + (Math.random() - 0.5) * r.width * 0.95;
              ey = topY - 1;
            } else if (edgePick < 0.78) {
              ex = cx - r.width * 0.52;
              ey = topY + Math.random() * r.height * 0.8;
            } else {
              ex = cx + r.width * 0.52;
              ey = topY + Math.random() * r.height * 0.8;
            }
            const burstOut = isCritical && Math.random() < 0.4;
            const angle = burstOut
              ? Math.atan2(ey - cy, ex - cx) + (Math.random() - 0.5) * 0.6
              : -Math.PI * 0.5 + (Math.random() - 0.5) * 0.95;
            const speed = burstOut ? 55 + Math.random() * 90 : 38 + Math.random() * 64;
            particles.push({
              kind: 'ember',
              x: ex,
              y: ey,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              radius: 1.1 + Math.random() * 1.5,
              maxRadius: 2.8,
              life: 0,
              maxLife: 0.42 + Math.random() * 0.46,
              seed: Math.random() * 100,
              gravity: burstOut ? 110 : -22,
              drag: 0.97,
              hot: 0.72 + Math.random() * 0.24,
            });
          }

          // Pulsing critical thermal warning ring right before detonation (<= 3.5s)
          if (isCritical && Math.random() < 0.08) {
            shockwaves.push({
              x: cx,
              y: cy,
              radius: r.width * 0.35,
              maxRadius: r.width * 1.65,
              lineWidth: 2.5,
              life: 0,
              maxLife: 0.36,
              color: entry.remainingMs <= 2000 ? '#fef08a' : '#f97316',
            });
          }
        }
      }

      // 2. Render dark volcanic smoke first (normal blend)
      ctx.globalCompositeOperation = 'source-over';
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.gravity * dt;
        // Organic curl-like horizontal heat flicker for rising flames/embers
        if (p.kind === 'flame' || p.kind === 'ember') {
          p.x += Math.sin(now * 0.011 + p.seed) * 18 * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        if (p.kind === 'smoke') {
          const t = p.life / p.maxLife;
          const rad = p.radius + (p.maxRadius - p.radius) * t;
          const alpha = (1 - t) * 0.46;
          const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, rad);
          grad.addColorStop(0, `rgba(28, 16, 14, ${alpha})`);
          grad.addColorStop(0.55, `rgba(54, 24, 18, ${alpha * 0.65})`);
          grad.addColorStop(1, 'rgba(15, 8, 8, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Render incandescent fire, embers, shrapnel & shockwaves with additive 'lighter' blending!
      ctx.globalCompositeOperation = 'lighter';

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        if (p.kind === 'smoke') continue;
        const t = p.life / p.maxLife;
        const inv = 1 - t;
        const heat = Math.max(0.05, p.hot * (1 - t * 0.78));

        if (p.kind === 'flame') {
          const rad = Math.max(1.4, p.radius * (1 - t * 0.6));
          const grad = ctx.createRadialGradient(p.x, p.y, 0.4, p.x, p.y, rad);
          grad.addColorStop(0, blackbodyColor(Math.min(1, heat + 0.12), inv * 0.58));
          grad.addColorStop(0.48, blackbodyColor(heat * 0.74, inv * 0.44));
          grad.addColorStop(1, 'rgba(180, 30, 10, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'shrapnel' || p.kind === 'forge') {
          // Motion-blurred glowing ballistic spark streak
          const tailScale = p.kind === 'shrapnel' ? 0.045 : 0.036;
          ctx.strokeStyle = blackbodyColor(heat, inv * 0.98);
          ctx.lineWidth = Math.max(1, p.radius * inv);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * tailScale, p.y - p.vy * tailScale);
          ctx.stroke();

          ctx.fillStyle = blackbodyColor(Math.min(1, heat + 0.2), inv);
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.9, p.radius * 0.65 * inv), 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Glowing rising ember
          const rad = Math.max(0.9, p.radius * (0.4 + inv * 0.8));
          ctx.fillStyle = blackbodyColor(heat, inv * 0.95);
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Render expanding blast shockwaves & core flash
      for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
        const sw = shockwaves[i];
        sw.life += dt;
        if (sw.life >= sw.maxLife) {
          shockwaves.splice(i, 1);
          continue;
        }
        const t = sw.life / sw.maxLife;
        const ease = 1 - Math.pow(1 - t, 3);
        const curRad = sw.radius + (sw.maxRadius - sw.radius) * ease;
        const alpha = (1 - t) * 0.92;

        if (sw.fillFlash && t < 0.45) {
          const flashAlpha = (1 - t / 0.45) * 0.72;
          const flashRad = Math.max(12, curRad * 0.85);
          const fGrad = ctx.createRadialGradient(sw.x, sw.y, 1, sw.x, sw.y, flashRad);
          fGrad.addColorStop(0, `rgba(255, 254, 232, ${flashAlpha})`);
          fGrad.addColorStop(0.38, `rgba(251, 146, 60, ${flashAlpha * 0.78})`);
          fGrad.addColorStop(0.72, `rgba(220, 38, 38, ${flashAlpha * 0.35})`);
          fGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, flashRad, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(1, sw.lineWidth * (1 - t * 0.75));
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, curRad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      const hasWork =
        (!pausedRef.current && heatedRef.current.length > 0) ||
        particles.length > 0 ||
        shockwaves.length > 0;
      if (hasWork) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, cw, ch);
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  };

  // Trigger burst requests
  useEffect(() => {
    if (burstQueue.length === 0) return;
    let spawnedAny = false;
    for (const req of burstQueue) {
      if (processedBurstIdsRef.current.has(req.id)) continue;
      processedBurstIdsRef.current.add(req.id);
      if (processedBurstIdsRef.current.size > 60) {
        const oldest = processedBurstIdsRef.current.values().next().value;
        if (oldest) processedBurstIdsRef.current.delete(oldest);
      }
      spawnBurst(req);
      spawnedAny = true;
    }
    if (spawnedAny) {
      ensureLoopRunning();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burstQueue]);

  // Kick off loop whenever heated tiles appear
  useEffect(() => {
    if (!paused && heatedTiles.length > 0) {
      ensureLoopRunning();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heatedTiles.length, paused]);

  // Cleanup rAF on unmount
  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full rounded-lg"
    />
  );
}
