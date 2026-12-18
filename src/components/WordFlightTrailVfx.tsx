import React, { useEffect, useRef } from 'react';

export interface WordFlightLaunchRequest {
  id: string;
  word: string;
  primaryColor: string;
  secondaryColor: string;
  targetId?: string;
  tier: 'normal' | 'powered' | 'mega';
}

interface WordFlightTrailVfxProps {
  launches: WordFlightLaunchRequest[];
  paused?: boolean;
}

interface TrailSample {
  x: number;
  y: number;
  angle: number;
}

interface FlightCharProjectile {
  char: string;
  x0: number;
  y0: number;
  c1x: number;
  c1y: number;
  c2x: number;
  c2y: number;
  x1: number;
  y1: number;
  delay: number;
  age: number;
  duration: number;
  primaryColor: string;
  secondaryColor: string;
  tier: 'normal' | 'powered' | 'mega';
  helixSign: number;
  helixAmp: number;
  history: TrailSample[];
  detonated: boolean;
  fadeAfterImpact: number;
}

interface FlightSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  maxAge: number;
  color: string;
  kind: 'mote' | 'star' | 'wisp';
  seed: number;
}

interface FlightShockRing {
  x: number;
  y: number;
  angle: number;
  r0: number;
  r1: number;
  age: number;
  maxAge: number;
  color: string;
  secondary: string;
  lineWidth: number;
  squashY: number;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
  }
  return `rgba(253,224,71,${Math.max(0, Math.min(1, alpha))})`;
}

/** Expressive anticipation -> supersonic whip-crack acceleration ease */
function whipEase(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  // Gentle launch lift then decisive acceleration into target
  return t < 0.35
    ? 2.2 * t * t
    : 1 - Math.pow(1 - t, 2.65) * (0.72 / Math.pow(0.65, 2.65));
}

function evalCubic(
  p0: number,
  c1: number,
  c2: number,
  p1: number,
  t: number,
): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t * p1;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  rot: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / 8) * Math.PI * 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const MAX_SPARKS = 260;

/**
 * Screen-spanning 60fps Canvas Word-Flight Trajectory & Dynamic Afterimage Engine.
 * Launches staggered luminous Chinese-character rune projectiles straight out of the
 * Zhuyin Pool composer bar, weaving along curved plasma ribbons with multi-frame
 * velocity-stretched ghost afterimages, twin energy helices, and directional impact shockwaves.
 * Cancels its rAF loop automatically when idle (0% idle CPU/GPU cost).
 */
export const WordFlightTrailVfx: React.FC<WordFlightTrailVfxProps> = ({
  launches,
  paused = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const processedIdsRef = useRef<Set<string>>(new Set());
  const projectilesRef = useRef<FlightCharProjectile[]>([]);
  const sparksRef = useRef<FlightSpark[]>([]);
  const ringsRef = useRef<FlightShockRing[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const reducedMotionRef = useRef(false);
  const ensureLoopRef = useRef<() => void>(() => {});

  const pushSpark = (s: FlightSpark) => {
    const arr = sparksRef.current;
    if (arr.length >= MAX_SPARKS) arr.shift();
    arr.push(s);
  };

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      if (canvas.width !== Math.floor(vw * dpr) || canvas.height !== Math.floor(vh * dpr)) {
        canvas.width = Math.floor(vw * dpr);
        canvas.height = Math.floor(vh * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const step = (now: number) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (!lastTimeRef.current) lastTimeRef.current = now;
      const rawDt = Math.min(0.05, Math.max(0.004, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;
      const dt = pausedRef.current ? 0 : rawDt;

      ctx.clearRect(0, 0, vw, vh);

      const projectiles = projectilesRef.current;
      const sparks = sparksRef.current;
      const rings = ringsRef.current;

      // 1. Update & render active word-character flight projectiles (ribbons + afterimages + head)
      for (let i = projectiles.length - 1; i >= 0; i -= 1) {
        const p = projectiles[i];
        if (p.delay > 0) {
          p.delay -= dt;
          continue;
        }
        p.age += dt;
        const rawT = Math.min(1, p.age / p.duration);
        const t = whipEase(rawT);

        // Compute cubic Bezier position + subtle transverse sine wave for silky flow
        const bx = evalCubic(p.x0, p.c1x, p.c2x, p.x1, t);
        const by = evalCubic(p.y0, p.c1y, p.c2y, p.y1, t);
        const nextT = Math.min(1, whipEase(Math.min(1, rawT + 0.025)));
        const nbx = evalCubic(p.x0, p.c1x, p.c2x, p.x1, nextT);
        const nby = evalCubic(p.y0, p.c1y, p.c2y, p.y1, nextT);
        const tangentAngle = Math.atan2(nby - by, nbx - bx);
        const perpX = -Math.sin(tangentAngle);
        const perpY = Math.cos(tangentAngle);
        const waveEnv = Math.sin(rawT * Math.PI);
        const waveOffset = Math.sin(rawT * Math.PI * 2.4) * p.helixAmp * waveEnv * p.helixSign;
        const x = bx + perpX * waveOffset;
        const y = by + perpY * waveOffset;

        if (!p.detonated && dt > 0) {
          p.history.push({ x, y, angle: tangentAngle });
          const maxHist = p.tier === 'mega' ? 18 : p.tier === 'powered' ? 15 : 12;
          if (p.history.length > maxHist) p.history.shift();

          // Shed silky curl-drifting starlight motes along flight ribbon
          const shedChance = p.tier === 'mega' ? 0.92 : p.tier === 'powered' ? 0.72 : 0.52;
          if (Math.random() < shedChance) {
            const jitter = (Math.random() - 0.5) * 18;
            pushSpark({
              x: x + perpX * jitter,
              y: y + perpY * jitter,
              vx: -Math.cos(tangentAngle) * (35 + Math.random() * 65) + (Math.random() - 0.5) * 45,
              vy: -Math.sin(tangentAngle) * (35 + Math.random() * 65) + (Math.random() - 0.5) * 45,
              size: (p.tier === 'mega' ? 2.4 : 1.7) + Math.random() * 2.1,
              age: 0,
              maxAge: 0.28 + Math.random() * 0.28,
              color: Math.random() < 0.45 ? p.secondaryColor : p.primaryColor,
              kind: Math.random() < 0.35 ? 'star' : 'mote',
              seed: Math.random() * 100,
            });
          }
        }

        const postFade = p.detonated
          ? Math.max(0, 1 - (p.age - p.duration) / p.fadeAfterImpact)
          : 1;

        // 1A. Continuous Tapered Plasma Ribbon + Twin Spiral Helix Threads
        if (p.history.length >= 2 && postFade > 0.01) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          const len = p.history.length;
          const outerBaseW = p.tier === 'mega' ? 18 : p.tier === 'powered' ? 13 : 9.5;
          const coreBaseW = p.tier === 'mega' ? 5.6 : p.tier === 'powered' ? 4.0 : 2.9;

          for (let j = 1; j < len; j += 1) {
            const s0 = p.history[j - 1];
            const s1 = p.history[j];
            const ratio = j / (len - 1);
            const alpha = Math.pow(ratio, 1.35) * postFade;

            // Wide luminous outer plasma aura
            ctx.strokeStyle = hexToRgba(p.primaryColor, alpha * 0.52);
            ctx.lineWidth = Math.max(1, outerBaseW * ratio);
            ctx.beginPath();
            ctx.moveTo(s0.x, s0.y);
            ctx.lineTo(s1.x, s1.y);
            ctx.stroke();

            // Mid accent glow ribbon
            ctx.strokeStyle = hexToRgba(p.secondaryColor, alpha * 0.72);
            ctx.lineWidth = Math.max(0.8, outerBaseW * 0.52 * ratio);
            ctx.beginPath();
            ctx.moveTo(s0.x, s0.y);
            ctx.lineTo(s1.x, s1.y);
            ctx.stroke();

            // White-hot incandescent central filament
            ctx.strokeStyle = hexToRgba('#ffffff', alpha * 0.92);
            ctx.lineWidth = Math.max(0.6, coreBaseW * ratio);
            ctx.beginPath();
            ctx.moveTo(s0.x, s0.y);
            ctx.lineTo(s1.x, s1.y);
            ctx.stroke();
          }

          // Twin sinusoidal spiral energy strand weaving around the ribbon
          if (len >= 4) {
            for (const strandSign of [-1, 1]) {
              ctx.beginPath();
              for (let j = 0; j < len; j += 1) {
                const s = p.history[j];
                const ratio = j / (len - 1);
                const px = -Math.sin(s.angle);
                const py = Math.cos(s.angle);
                const amp = (p.tier === 'mega' ? 13 : 9) * Math.sin(ratio * Math.PI);
                const phase = j * 0.75 + now * 0.018;
                const sx = s.x + px * Math.sin(phase) * amp * strandSign;
                const sy = s.y + py * Math.sin(phase) * amp * strandSign;
                if (j === 0) ctx.moveTo(sx, sy);
                else ctx.lineTo(sx, sy);
              }
              ctx.strokeStyle = hexToRgba(
                strandSign > 0 ? p.secondaryColor : p.primaryColor,
                0.62 * postFade,
              );
              ctx.lineWidth = p.tier === 'mega' ? 2.2 : 1.5;
              ctx.stroke();
            }
          }

          ctx.restore();
        }

        // 1B. Multi-Frame Velocity-Stretched Dynamic Ghost Afterimages (動態殘影)
        if (p.history.length >= 3 && postFade > 0.02) {
          const ghostSteps = p.tier === 'mega' ? 6 : p.tier === 'powered' ? 5 : 4;
          const histLen = p.history.length;
          for (let g = ghostSteps; g >= 1; g -= 1) {
            const idx = Math.max(0, histLen - 1 - g * 2);
            const sample = p.history[idx];
            if (!sample) continue;
            const gRatio = 1 - g / (ghostSteps + 1);
            const gAlpha = gRatio * gRatio * 0.56 * postFade;
            const ghostScale = 0.72 + gRatio * 0.32;

            ctx.save();
            ctx.translate(sample.x, sample.y);
            ctx.globalCompositeOperation = 'lighter';

            // Velocity-stretched glowing halo card behind each afterimage
            ctx.save();
            ctx.rotate(sample.angle);
            ctx.scale(1.38 * ghostScale, 0.78 * ghostScale);
            const hr = p.tier === 'mega' ? 18 : 14;
            const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, hr);
            halo.addColorStop(0, hexToRgba('#ffffff', gAlpha * 0.85));
            halo.addColorStop(0.45, hexToRgba(g % 2 === 0 ? p.secondaryColor : p.primaryColor, gAlpha));
            halo.addColorStop(1, hexToRgba(p.primaryColor, 0));
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(0, 0, hr, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Subtle chromatic offset echo glyph for Mega / Powered hits
            ctx.font = `900 ${Math.round((p.tier === 'mega' ? 20 : 17) * ghostScale)}px "Noto Sans TC", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            if (p.tier === 'mega' && g <= 2) {
              ctx.fillStyle = hexToRgba('#38bdf8', gAlpha * 0.75);
              ctx.fillText(p.char, -2.5, 0);
              ctx.fillStyle = hexToRgba('#fb7185', gAlpha * 0.75);
              ctx.fillText(p.char, 2.5, 0);
            }
            ctx.fillStyle = hexToRgba(g <= 2 ? '#fffbeb' : p.primaryColor, gAlpha * 0.95);
            ctx.fillText(p.char, 0, 0);
            ctx.restore();
          }
        }

        // 1C. Crisp Leading Luminous Character Rune Orb
        if (!p.detonated) {
          ctx.save();
          ctx.translate(x, y);

          // Additive radiant flare bloom around leading orb
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const flareR = p.tier === 'mega' ? 28 : p.tier === 'powered' ? 22 : 17;
          const bloom = ctx.createRadialGradient(0, 0, 2, 0, 0, flareR);
          bloom.addColorStop(0, '#ffffff');
          bloom.addColorStop(0.32, hexToRgba(p.secondaryColor, 0.9));
          bloom.addColorStop(0.68, hexToRgba(p.primaryColor, 0.45));
          bloom.addColorStop(1, hexToRgba(p.primaryColor, 0));
          ctx.fillStyle = bloom;
          ctx.beginPath();
          ctx.arc(0, 0, flareR, 0, Math.PI * 2);
          ctx.fill();

          // Leading starlight cross glint
          ctx.fillStyle = hexToRgba('#ffffff', 0.92);
          drawFourPointStar(ctx, 0, 0, flareR * 0.85, flareR * 0.16, now * 0.008);
          ctx.restore();

          // Crisp dark-rimmed glowing rune core so Chinese character pops cleanly
          const orbR = p.tier === 'mega' ? 14.5 : 12.5;
          ctx.fillStyle = 'rgba(12, 16, 28, 0.88)';
          ctx.beginPath();
          ctx.arc(0, 0, orbR, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = p.tier === 'mega' ? 2.4 : 1.8;
          ctx.strokeStyle = p.primaryColor;
          ctx.stroke();

          ctx.font = `900 ${p.tier === 'mega' ? 17 : 15}px "Noto Sans TC", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fffbeb';
          ctx.fillText(p.char, 0, 1);
          ctx.restore();
        }

        // 1D. Target Arrival Detonation!
        if (rawT >= 1 && !p.detonated) {
          p.detonated = true;
          rings.push({
            x: p.x1,
            y: p.y1,
            angle: tangentAngle,
            r0: 8,
            r1: p.tier === 'mega' ? 76 : p.tier === 'powered' ? 54 : 38,
            age: 0,
            maxAge: p.tier === 'mega' ? 0.38 : 0.28,
            color: p.primaryColor,
            secondary: p.secondaryColor,
            lineWidth: p.tier === 'mega' ? 5.5 : 3.5,
            squashY: 0.62,
          });
          if (p.tier === 'mega') {
            rings.push({
              x: p.x1,
              y: p.y1,
              angle: tangentAngle + Math.PI * 0.5,
              r0: 6,
              r1: 96,
              age: 0,
              maxAge: 0.44,
              color: '#ffffff',
              secondary: p.primaryColor,
              lineWidth: 3.2,
              squashY: 0.85,
            });
          }

          const burstCount = p.tier === 'mega' ? 18 : p.tier === 'powered' ? 12 : 8;
          for (let k = 0; k < burstCount; k += 1) {
            const ang = Math.random() * Math.PI * 2;
            const spd = (95 + Math.random() * 250) * (p.tier === 'mega' ? 1.25 : 1);
            pushSpark({
              x: p.x1 + (Math.random() - 0.5) * 14,
              y: p.y1 + (Math.random() - 0.5) * 14,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 35,
              size: (p.tier === 'mega' ? 2.6 : 1.9) + Math.random() * 2.2,
              age: 0,
              maxAge: 0.34 + Math.random() * 0.32,
              color: k % 3 === 0 ? '#ffffff' : k % 2 === 0 ? p.secondaryColor : p.primaryColor,
              kind: k % 2 === 0 ? 'star' : 'mote',
              seed: Math.random() * 100,
            });
          }
        }

        if (p.detonated && p.age >= p.duration + p.fadeAfterImpact) {
          projectiles.splice(i, 1);
        }
      }

      // 2. Render directional impact shockwave rings
      if (rings.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = rings.length - 1; i >= 0; i -= 1) {
          const rg = rings[i];
          rg.age += dt;
          if (rg.age >= rg.maxAge) {
            rings.splice(i, 1);
            continue;
          }
          const p = rg.age / rg.maxAge;
          const ease = 1 - Math.pow(1 - p, 3);
          const rad = rg.r0 + (rg.r1 - rg.r0) * ease;
          const alpha = (1 - p) * 0.9;

          ctx.save();
          ctx.translate(rg.x, rg.y);
          ctx.rotate(rg.angle);
          ctx.scale(1, rg.squashY);

          ctx.strokeStyle = hexToRgba(rg.color, alpha);
          ctx.lineWidth = Math.max(1, rg.lineWidth * (1 - p * 0.72));
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = hexToRgba('#ffffff', alpha * 0.7);
          ctx.lineWidth = Math.max(0.7, rg.lineWidth * 0.35 * (1 - p));
          ctx.beginPath();
          ctx.arc(0, 0, rad * 0.88, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          if (p < 0.45) {
            const starFade = 1 - p / 0.45;
            ctx.fillStyle = hexToRgba('#ffffff', starFade * 0.92);
            drawFourPointStar(ctx, rg.x, rg.y, rad * 0.85, rad * 0.14, rg.angle + p * 0.8);
          }
        }
        ctx.restore();
      }

      // 3. Render twinkling micro-sparks, diamond starlight motes & convergence wisps
      if (sparks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = sparks.length - 1; i >= 0; i -= 1) {
          const sp = sparks[i];
          sp.age += dt;
          if (sp.age >= sp.maxAge) {
            sparks.splice(i, 1);
            continue;
          }
          const prevX = sp.x;
          const prevY = sp.y;
          const dragPow = Math.pow(sp.kind === 'wisp' ? 0.92 : 0.95, dt * 60);
          sp.vx *= dragPow;
          sp.vy = sp.vy * dragPow + (sp.kind === 'wisp' ? 0 : 120 * dt);
          sp.x += sp.vx * dt + Math.sin(now * 0.012 + sp.seed) * 14 * dt;
          sp.y += sp.vy * dt;

          const p = sp.age / sp.maxAge;
          const alpha = (1 - p) * (1 - p * 0.35);

          // Velocity spark streak
          ctx.strokeStyle = hexToRgba(sp.color, alpha * 0.88);
          ctx.lineWidth = Math.max(0.9, sp.size * (1 - p * 0.45));
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(sp.x, sp.y);
          ctx.stroke();

          if (sp.kind === 'star') {
            ctx.fillStyle = hexToRgba('#ffffff', alpha);
            drawFourPointStar(ctx, sp.x, sp.y, sp.size * 2.2, sp.size * 0.45, sp.seed + now * 0.006);
          } else {
            ctx.fillStyle = hexToRgba('#fffbeb', alpha);
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, Math.max(0.8, sp.size * 0.6), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      if (projectiles.length > 0 || sparks.length > 0 || rings.length > 0) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        lastTimeRef.current = 0;
      }
    };

    ensureLoopRef.current = () => {
      if (rafRef.current == null) {
        lastTimeRef.current = 0;
        rafRef.current = requestAnimationFrame(step);
      }
    };

    return () => {
      window.removeEventListener('resize', resize);
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  // Ingest newly submitted word launches
  useEffect(() => {
    if (reducedMotionRef.current || launches.length === 0) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let added = false;

    for (const req of launches) {
      if (processedIdsRef.current.has(req.id)) continue;
      processedIdsRef.current.add(req.id);
      if (processedIdsRef.current.size > 120) {
        const first = processedIdsRef.current.values().next().value;
        if (first !== undefined) processedIdsRef.current.delete(first);
      }

      // Resolve exact launch origin: Zhuyin Composer Bar -> Pool Panel fallback
      const composerEl =
        document.querySelector<HTMLElement>('[data-zhuyin-composer="true"]') ??
        document.querySelector<HTMLElement>('[data-zhuyin-pool-panel="true"]');
      const compRect = composerEl?.getBoundingClientRect();
      const originX = compRect ? compRect.left + compRect.width * 0.48 : vw * 0.5;
      const originY = compRect ? compRect.top + compRect.height * 0.5 : vh * 0.68;

      // Resolve exact target anchor: Specific Combatant -> Boss Vortex Anchor -> Stage Upper-Right fallback
      const targetEl =
        (req.targetId
          ? document.querySelector<HTMLElement>(`[data-combatant-anchor="${req.targetId}"]`)
          : null) ??
        document.querySelector<HTMLElement>('[data-boss-vortex-anchor="true"]');
      const targetRect = targetEl?.getBoundingClientRect();
      const targetX = targetRect ? targetRect.left + targetRect.width * 0.5 : vw * 0.76;
      const targetY = targetRect ? targetRect.top + targetRect.height * 0.46 : vh * 0.25;

      // 1. Spawn launch-origin convergence ring + spark wisps shooting outward from composer
      ringsRef.current.push({
        x: originX,
        y: originY,
        angle: 0,
        r0: 6,
        r1: req.tier === 'mega' ? 54 : 36,
        age: 0,
        maxAge: 0.26,
        color: req.primaryColor,
        secondary: req.secondaryColor,
        lineWidth: req.tier === 'mega' ? 4 : 2.5,
        squashY: 0.45,
      });

      const wispCount = req.tier === 'mega' ? 16 : 10;
      for (let w = 0; w < wispCount; w += 1) {
        const sx = originX + (Math.random() - 0.5) * (compRect ? Math.min(240, compRect.width * 0.72) : 160);
        const sy = originY + (Math.random() - 0.5) * 32;
        const dx = targetX - sx;
        const dy = targetY - sy;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const spd = 160 + Math.random() * 240;
        pushSpark({
          x: sx,
          y: sy,
          vx: (dx / dist) * spd + (Math.random() - 0.5) * 90,
          vy: (dy / dist) * spd - 60 + (Math.random() - 0.5) * 70,
          size: 1.6 + Math.random() * 2.1,
          age: 0,
          maxAge: 0.26 + Math.random() * 0.22,
          color: w % 2 === 0 ? req.secondaryColor : req.primaryColor,
          kind: 'wisp',
          seed: Math.random() * 100,
        });
      }

      // 2. Spawn staggered Chinese-character rune projectiles flying along expressive curved lanes
      const chars = Array.from(req.word.trim()).slice(0, 6);
      const safeChars = chars.length > 0 ? chars : ['✦'];
      const totalChars = safeChars.length;

      safeChars.forEach((char, idx) => {
        const spreadNorm = totalChars <= 1 ? 0 : idx / (totalChars - 1) - 0.5; // -0.5..+0.5
        const startX = originX + spreadNorm * Math.min(130, totalChars * 26);
        const startY = originY;
        const endX = targetX + (Math.random() - 0.5) * 28;
        const endY = targetY + (Math.random() - 0.5) * 24;

        // Expressive outward-sweeping cubic Bezier control points
        const laneCurve = (idx % 2 === 0 ? -1 : 1) * (58 + Math.abs(spreadNorm) * 76);
        const midY = (startY + endY) * 0.5;
        const c1x = startX + laneCurve * 1.15 - (targetX - startX) * 0.14;
        const c1y = startY - Math.max(80, Math.abs(startY - endY) * 0.34);
        const c2x = endX - (targetX - startX) * 0.26 + laneCurve * 0.45;
        const c2y = midY - Math.max(40, Math.abs(startY - endY) * 0.18);

        projectilesRef.current.push({
          char,
          x0: startX,
          y0: startY,
          c1x,
          c1y,
          c2x,
          c2y,
          x1: endX,
          y1: endY,
          delay: idx * 0.036,
          age: 0,
          duration: req.tier === 'mega' ? 0.38 : req.tier === 'powered' ? 0.34 : 0.3,
          primaryColor: req.primaryColor,
          secondaryColor: req.secondaryColor,
          tier: req.tier,
          helixSign: idx % 2 === 0 ? 1 : -1,
          helixAmp: req.tier === 'mega' ? 14 : 9,
          history: [],
          detonated: false,
          fadeAfterImpact: 0.19,
        });
      });

      added = true;
    }

    if (added) {
      ensureLoopRef.current();
    }
  }, [launches]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[52] h-full w-full"
    />
  );
};
