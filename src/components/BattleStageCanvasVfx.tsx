import React, { useEffect, useRef } from 'react';

export type StageCanvasBurstKind =
  | 'slash'
  | 'comet'
  | 'boss_wave'
  | 'break_shatter'
  | 'lamb_bonk'
  | 'finisher';

export interface StageCanvasBurst {
  id: number;
  kind: StageCanvasBurstKind;
  color: string;
  accentColor?: string;
  /** 'right' = hero -> boss, 'left' = boss -> hero */
  direction?: 'left' | 'right';
  heavy?: boolean;
  fromX?: number;
  fromY?: number;
  toX?: number;
  toY?: number;
}

interface BattleStageCanvasVfxProps {
  bursts: StageCanvasBurst[];
  paused?: boolean;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  maxAge: number;
  color: string;
  coreColor: string;
  gravity: number;
  bounces: number;
  maxBounces: number;
  drag: number;
  timeScale: number;
}

interface CrystalShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  flip: number;
  vFlip: number;
  age: number;
  maxAge: number;
  color: string;
  edgeColor: string;
  sides: number;
  bounces: number;
  timeScale: number;
}

interface SlashArc {
  cx: number;
  cy: number;
  radiusX: number;
  radiusY: number;
  startAngle: number;
  sweepAngle: number;
  rotation: number;
  thickness: number;
  age: number;
  maxAge: number;
  color: string;
  accentColor: string;
}

interface CometProjectile {
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  age: number;
  duration: number;
  color: string;
  accentColor: string;
  heavy: boolean;
  trail: Array<{ x: number; y: number }>;
  detonated: boolean;
}

interface ShockRing {
  x: number;
  y: number;
  r0: number;
  r1: number;
  age: number;
  maxAge: number;
  color: string;
  lineWidth: number;
  timeScale: number;
}

interface SunburstRay {
  x: number;
  y: number;
  angle: number;
  vAngle: number;
  length: number;
  width: number;
  age: number;
  maxAge: number;
  color: string;
}

interface FloorGlint {
  x: number;
  y: number;
  radius: number;
  age: number;
  maxAge: number;
  color: string;
}

const MAX_SPARKS = 260;
const MAX_SHARDS = 96;

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return `rgba(255,224,130,${alpha})`;
}

export const BattleStageCanvasVfx: React.FC<BattleStageCanvasVfxProps> = ({
  bursts,
  paused = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const processedIdsRef = useRef<Set<number>>(new Set());
  const sparksRef = useRef<SparkParticle[]>([]);
  const shardsRef = useRef<CrystalShard[]>([]);
  const slashesRef = useRef<SlashArc[]>([]);
  const cometsRef = useRef<CometProjectile[]>([]);
  const ringsRef = useRef<ShockRing[]>([]);
  const raysRef = useRef<SunburstRay[]>([]);
  const glintsRef = useRef<FloorGlint[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const reducedMotionRef = useRef(false);

  const pushSpark = (p: SparkParticle) => {
    const arr = sparksRef.current;
    if (arr.length >= MAX_SPARKS) arr.shift();
    arr.push(p);
  };

  const pushShard = (s: CrystalShard) => {
    const arr = shardsRef.current;
    if (arr.length >= MAX_SHARDS) arr.shift();
    arr.push(s);
  };

  const spawnImpactSparks = (
    x: number,
    y: number,
    count: number,
    color: string,
    accent: string,
    dirSign: number,
    speedMul = 1,
    timeScale = 1
  ) => {
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * Math.PI * 1.45;
      const baseAngle = dirSign >= 0 ? -0.35 + spread : Math.PI + 0.35 + spread;
      const speed = (140 + Math.random() * 340) * speedMul;
      pushSpark({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 20,
        vx: Math.cos(baseAngle) * speed,
        vy: Math.sin(baseAngle) * speed - 90 - Math.random() * 140,
        size: 1.8 + Math.random() * 3.1,
        age: 0,
        maxAge: 0.45 + Math.random() * 0.55,
        color: i % 3 === 0 ? accent : color,
        coreColor: '#fffbeb',
        gravity: 780 + Math.random() * 340,
        bounces: 0,
        maxBounces: 2 + Math.floor(Math.random() * 2),
        drag: 0.985,
        timeScale,
      });
    }
  };

  const ensureLoop = useRef<() => void>(() => {});

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      sizeRef.current = { w, h };
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    const step = (now: number) => {
      const { w, h } = sizeRef.current;
      if (!lastTimeRef.current) lastTimeRef.current = now;
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;
      const dt = pausedRef.current ? 0 : rawDt;

      ctx.clearRect(0, 0, w, h);
      const floorY = h * 0.885;

      // 1. Sunburst volumetric rays (Finisher)
      const rays = raysRef.current;
      if (rays.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = rays.length - 1; i >= 0; i--) {
          const r = rays[i];
          r.age += dt;
          if (r.age >= r.maxAge) {
            rays.splice(i, 1);
            continue;
          }
          r.angle += r.vAngle * dt;
          const p = r.age / r.maxAge;
          const fade = p < 0.18 ? p / 0.18 : 1 - (p - 0.18) / 0.82;
          const len = r.length * (0.55 + p * 0.65);

          ctx.save();
          ctx.translate(r.x, r.y);
          ctx.rotate(r.angle);
          const grad = ctx.createLinearGradient(0, 0, len, 0);
          grad.addColorStop(0, hexToRgba('#ffffff', 0.62 * fade));
          grad.addColorStop(0.32, hexToRgba(r.color, 0.36 * fade));
          grad.addColorStop(1, hexToRgba(r.color, 0));
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, -r.width * 0.16);
          ctx.lineTo(len, -r.width);
          ctx.lineTo(len, r.width);
          ctx.lineTo(0, r.width * 0.16);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 2. Floor impact glints (additive reflection pools)
      const glints = glintsRef.current;
      if (glints.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = glints.length - 1; i >= 0; i--) {
          const g = glints[i];
          g.age += dt;
          if (g.age < 0) continue;
          if (g.age >= g.maxAge) {
            glints.splice(i, 1);
            continue;
          }
          const p = g.age / g.maxAge;
          const alpha = (1 - p) * 0.52;
          const rx = g.radius * (0.7 + p * 0.85);
          const ry = rx * 0.28;
          ctx.save();
          ctx.translate(g.x, g.y);
          ctx.scale(1, ry / Math.max(1, rx));
          const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
          grad.addColorStop(0, hexToRgba('#ffffff', alpha));
          grad.addColorStop(0.42, hexToRgba(g.color, alpha * 0.72));
          grad.addColorStop(1, hexToRgba(g.color, 0));
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 3. Shockwave rings
      const rings = ringsRef.current;
      if (rings.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = rings.length - 1; i >= 0; i--) {
          const rg = rings[i];
          rg.age += dt * rg.timeScale;
          if (rg.age < 0) continue;
          if (rg.age >= rg.maxAge) {
            rings.splice(i, 1);
            continue;
          }
          const p = rg.age / rg.maxAge;
          const ease = 1 - Math.pow(1 - p, 3);
          const radius = rg.r0 + (rg.r1 - rg.r0) * ease;
          const alpha = (1 - p) * 0.85;
          ctx.strokeStyle = hexToRgba(rg.color, alpha);
          ctx.lineWidth = Math.max(1, rg.lineWidth * (1 - p * 0.72));
          ctx.beginPath();
          ctx.arc(rg.x, rg.y, radius, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = hexToRgba('#ffffff', alpha * 0.65);
          ctx.lineWidth = Math.max(0.7, rg.lineWidth * 0.35 * (1 - p));
          ctx.beginPath();
          ctx.arc(rg.x, rg.y, radius * 0.94, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Comets (curving luminous spell / word projectiles)
      const comets = cometsRef.current;
      if (comets.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = comets.length - 1; i >= 0; i--) {
          const c = comets[i];
          c.age += dt;
          const t = Math.min(1, c.age / c.duration);
          const inv = 1 - t;
          const x = inv * inv * c.x0 + 2 * inv * t * c.cx + t * t * c.x1;
          const y = inv * inv * c.y0 + 2 * inv * t * c.cy + t * t * c.y1;

          c.trail.push({ x, y });
          if (c.trail.length > 16) c.trail.shift();

          // Shed occasional glowing trail motes
          if (dt > 0 && Math.random() < (c.heavy ? 0.65 : 0.42)) {
            pushSpark({
              x,
              y,
              vx: (Math.random() - 0.5) * 60,
              vy: (Math.random() - 0.5) * 50 - 15,
              size: 1.5 + Math.random() * 2,
              age: 0,
              maxAge: 0.25 + Math.random() * 0.22,
              color: c.accentColor,
              coreColor: '#ffffff',
              gravity: 160,
              bounces: 0,
              maxBounces: 0,
              drag: 0.95,
              timeScale: 1,
            });
          }

          // Draw silky tapered plasma ribbon tail + spiral accent thread
          if (c.trail.length >= 2) {
            const tLen = c.trail.length;
            const fade = t >= 1 ? Math.max(0, 1 - (c.age - c.duration) / 0.18) : 1;
            for (let j = 1; j < tLen; j++) {
              const p0 = c.trail[j - 1];
              const p1 = c.trail[j];
              const ratio = j / tLen;
              const easedAlpha = Math.pow(ratio, 1.35) * fade;
              ctx.strokeStyle = hexToRgba(c.color, easedAlpha * 0.68);
              ctx.lineWidth = (c.heavy ? 14 : 9) * ratio;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();

              ctx.strokeStyle = hexToRgba(c.accentColor, easedAlpha * 0.76);
              ctx.lineWidth = (c.heavy ? 7.2 : 4.6) * ratio;
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();

              ctx.strokeStyle = hexToRgba('#ffffff', easedAlpha * 0.9);
              ctx.lineWidth = (c.heavy ? 3.8 : 2.3) * ratio;
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();
            }

            // Velocity-stretched dynamic ghost afterimages trailing behind the comet head
            const ghostCount = c.heavy ? 5 : 3;
            for (let g = ghostCount; g >= 1; g -= 1) {
              const gIdx = Math.max(1, tLen - 1 - g * 2);
              const gp = c.trail[gIdx];
              const gpPrev = c.trail[Math.max(0, gIdx - 1)];
              if (!gp || !gpPrev) continue;
              const gAng = Math.atan2(gp.y - gpPrev.y, gp.x - gpPrev.x);
              const gRatio = 1 - g / (ghostCount + 1);
              const gAlpha = gRatio * gRatio * 0.62 * fade;
              const gRad = (c.heavy ? 14 : 9.5) * (0.55 + gRatio * 0.5);

              ctx.save();
              ctx.translate(gp.x, gp.y);
              ctx.rotate(gAng);
              ctx.scale(1.65, 0.72);
              const gGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, gRad);
              gGrad.addColorStop(0, hexToRgba('#ffffff', gAlpha));
              gGrad.addColorStop(0.45, hexToRgba(g % 2 === 0 ? c.accentColor : c.color, gAlpha * 0.85));
              gGrad.addColorStop(1, hexToRgba(c.color, 0));
              ctx.fillStyle = gGrad;
              ctx.beginPath();
              ctx.arc(0, 0, gRad, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }

          // Comet head flare
          if (t < 1) {
            const headR = c.heavy ? 18 : 12;
            const grad = ctx.createRadialGradient(x, y, 0, x, y, headR);
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.35, hexToRgba(c.accentColor, 0.9));
            grad.addColorStop(1, hexToRgba(c.color, 0));
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(x, y, headR, 0, Math.PI * 2);
            ctx.fill();
          }

          // Impact detonation
          if (t >= 1 && !c.detonated) {
            c.detonated = true;
            const dirSign = c.x1 >= c.x0 ? 1 : -1;
            ringsRef.current.push({
              x: c.x1,
              y: c.y1,
              r0: 10,
              r1: c.heavy ? 92 : 60,
              age: 0,
              maxAge: c.heavy ? 0.38 : 0.28,
              color: c.color,
              lineWidth: c.heavy ? 5.5 : 3.5,
              timeScale: 1,
            });
            glintsRef.current.push({
              x: c.x1,
              y: floorY,
              radius: c.heavy ? 84 : 52,
              age: 0,
              maxAge: 0.42,
              color: c.color,
            });
            spawnImpactSparks(
              c.x1,
              c.y1,
              c.heavy ? 26 : 16,
              c.color,
              c.accentColor,
              dirSign,
              c.heavy ? 1.15 : 0.88
            );
          }

          if (c.age >= c.duration + 0.16) {
            comets.splice(i, 1);
          }
        }
        ctx.restore();
      }

      // 5. Tapered sword / blade slash arcs
      const slashes = slashesRef.current;
      if (slashes.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = slashes.length - 1; i >= 0; i--) {
          const sl = slashes[i];
          sl.age += dt;
          if (sl.age < 0) continue;
          if (sl.age >= sl.maxAge) {
            slashes.splice(i, 1);
            continue;
          }
          const p = sl.age / sl.maxAge;
          const headProgress = Math.min(1, p * 2.1);
          const tailProgress = Math.max(0, (p - 0.18) / 0.82);
          const alpha = p < 0.2 ? p / 0.2 : Math.pow(1 - (p - 0.2) / 0.8, 1.3);

          const segments = 18;
          ctx.save();
          ctx.translate(sl.cx, sl.cy);
          ctx.rotate(sl.rotation);

          for (let pass = 0; pass < 2; pass++) {
            const isCore = pass === 1;
            const widthMul = isCore ? 0.36 : 1.0;
            const strokeColor = isCore ? '#ffffff' : sl.color;
            const passAlpha = isCore ? alpha * 0.95 : alpha * 0.78;

            for (let s = 0; s < segments; s++) {
              const segStart = tailProgress + (headProgress - tailProgress) * (s / segments);
              const segEnd = tailProgress + (headProgress - tailProgress) * ((s + 1) / segments);
              if (segEnd <= segStart) continue;

              const a0 = sl.startAngle + sl.sweepAngle * segStart;
              const a1 = sl.startAngle + sl.sweepAngle * segEnd;
              const taper = Math.sin(((s + 0.5) / segments) * Math.PI);
              const lw = Math.max(1.2, sl.thickness * taper * widthMul);

              ctx.strokeStyle = hexToRgba(strokeColor, passAlpha * (0.3 + 0.7 * taper));
              ctx.lineWidth = lw;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(Math.cos(a0) * sl.radiusX, Math.sin(a0) * sl.radiusY);
              ctx.lineTo(Math.cos(a1) * sl.radiusX, Math.sin(a1) * sl.radiusY);
              ctx.stroke();
            }
          }
          ctx.restore();
        }
        ctx.restore();
      }

      // 6. Physics Crystal Shield Shards (BREAK & Finisher)
      const shards = shardsRef.current;
      if (shards.length > 0) {
        for (let i = shards.length - 1; i >= 0; i--) {
          const sh = shards[i];
          const sdt = dt * sh.timeScale;
          sh.age += sdt;
          if (sh.age < 0) continue;
          if (sh.age >= sh.maxAge) {
            shards.splice(i, 1);
            continue;
          }
          sh.vy += 860 * sdt;
          sh.x += sh.vx * sdt;
          sh.y += sh.vy * sdt;
          sh.rot += sh.vRot * sdt;
          sh.flip += sh.vFlip * sdt;

          if (sh.y >= floorY) {
            sh.y = floorY;
            if (sh.bounces < 3 && Math.abs(sh.vy) > 55) {
              sh.vy = -Math.abs(sh.vy) * (0.46 + Math.random() * 0.14);
              sh.vx *= 0.74;
              sh.vRot *= 0.78;
              sh.bounces += 1;
              if (sh.bounces === 1) {
                glintsRef.current.push({
                  x: sh.x,
                  y: floorY,
                  radius: 16 + sh.size * 1.4,
                  age: 0,
                  maxAge: 0.28,
                  color: sh.color,
                });
              }
            } else {
              sh.vy = 0;
              sh.vx *= 0.86;
              sh.vRot *= 0.85;
            }
          }

          const p = sh.age / sh.maxAge;
          const alpha = p > 0.72 ? 1 - (p - 0.72) / 0.28 : 1;

          // Subtle floor reflection directly below airborne shards near floor
          const distFloor = Math.max(0, floorY - sh.y);
          if (distFloor < 90) {
            const prox = (1 - distFloor / 90) * alpha * 0.34;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = hexToRgba(sh.color, prox);
            ctx.beginPath();
            ctx.ellipse(sh.x, floorY + 2, sh.size * 1.25, sh.size * 0.34, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          ctx.save();
          ctx.translate(sh.x, sh.y);
          ctx.rotate(sh.rot);
          const scaleY = Math.max(0.22, Math.abs(Math.cos(sh.flip)));
          ctx.scale(1, scaleY);
          ctx.beginPath();
          for (let k = 0; k < sh.sides; k++) {
            const ang = (k / sh.sides) * Math.PI * 2;
            const r = sh.size * (k % 2 === 0 ? 1.05 : 0.72);
            const px = Math.cos(ang) * r;
            const py = Math.sin(ang) * r;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = hexToRgba(sh.color, 0.88 * alpha);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(sh.edgeColor, 0.95 * alpha);
          ctx.lineWidth = 1.15;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 7. Floor-bouncing Sparks + Additive Floor Reflection Pools
      const sparks = sparksRef.current;
      if (sparks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          const sdt = dt * sp.timeScale;
          sp.age += sdt;
          if (sp.age >= sp.maxAge) {
            sparks.splice(i, 1);
            continue;
          }

          const prevX = sp.x;
          const prevY = sp.y;
          sp.vy += sp.gravity * sdt;
          sp.vx *= Math.pow(sp.drag, sdt * 60);
          sp.x += sp.vx * sdt;
          sp.y += sp.vy * sdt;

          if (sp.y >= floorY && sp.maxBounces > 0) {
            sp.y = floorY;
            if (sp.bounces < sp.maxBounces && Math.abs(sp.vy) > 48) {
              sp.vy = -Math.abs(sp.vy) * (0.44 + Math.random() * 0.16);
              sp.vx *= 0.76;
              sp.bounces += 1;
              if (sp.bounces === 1) {
                glintsRef.current.push({
                  x: sp.x,
                  y: floorY,
                  radius: 12 + sp.size * 3.2,
                  age: 0,
                  maxAge: 0.22,
                  color: sp.color,
                });
              }
            } else {
              sp.vy = 0;
              sp.vx *= 0.85;
            }
          }

          const p = sp.age / sp.maxAge;
          const alpha = 1 - p * p;

          // Floor reflection light pool when spark skims close to diorama floor
          const distFloor = Math.max(0, floorY - sp.y);
          if (distFloor < 72) {
            const reflAlpha = (1 - distFloor / 72) * alpha * 0.28;
            ctx.fillStyle = hexToRgba(sp.color, reflAlpha);
            ctx.beginPath();
            ctx.ellipse(sp.x, floorY + 1.5, sp.size * 3.1, sp.size * 0.75, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Velocity streak
          ctx.strokeStyle = hexToRgba(sp.color, alpha * 0.92);
          ctx.lineWidth = Math.max(1, sp.size * (1 - p * 0.45));
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(sp.x, sp.y);
          ctx.stroke();

          // White-hot spark tip
          ctx.fillStyle = hexToRgba(sp.coreColor, alpha);
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, Math.max(0.9, sp.size * 0.55), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      const hasWork =
        sparks.length > 0 ||
        shards.length > 0 ||
        slashes.length > 0 ||
        comets.length > 0 ||
        rings.length > 0 ||
        rays.length > 0 ||
        glints.length > 0;

      if (hasWork) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        lastTimeRef.current = 0;
      }
    };

    ensureLoop.current = () => {
      if (rafRef.current == null) {
        lastTimeRef.current = 0;
        rafRef.current = requestAnimationFrame(step);
      }
    };

    return () => {
      if (ro) ro.disconnect();
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  // Ingest incoming bursts
  useEffect(() => {
    if (reducedMotionRef.current || bursts.length === 0) return;
    const { w, h } = sizeRef.current;
    if (w <= 1 || h <= 1) return;

    const floorY = h * 0.885;
    let added = false;

    for (const b of bursts) {
      if (processedIdsRef.current.has(b.id)) continue;
      processedIdsRef.current.add(b.id);
      if (processedIdsRef.current.size > 160) {
        const first = processedIdsRef.current.values().next().value;
        if (first !== undefined) processedIdsRef.current.delete(first);
      }

      const color = b.color || '#f59e0b';
      const accent = b.accentColor || '#fde68a';
      const dirRight = (b.direction ?? 'right') === 'right';
      const toX = (b.toX ?? (dirRight ? 0.75 : 0.25)) * w;
      const toY = (b.toY ?? 0.56) * h;
      const fromX = (b.fromX ?? (dirRight ? 0.24 : 0.74)) * w;
      const fromY = (b.fromY ?? 0.59) * h;

      if (b.kind === 'slash') {
        const baseScale = Math.min(w, h);
        slashesRef.current.push({
          cx: toX,
          cy: toY,
          radiusX: baseScale * (b.heavy ? 0.34 : 0.25),
          radiusY: baseScale * (b.heavy ? 0.22 : 0.16),
          startAngle: dirRight ? -Math.PI * 0.72 : -Math.PI * 0.28,
          sweepAngle: dirRight ? Math.PI * 1.15 : -Math.PI * 1.15,
          rotation: (Math.random() - 0.5) * 0.45,
          thickness: b.heavy ? 22 : 14,
          age: 0,
          maxAge: b.heavy ? 0.34 : 0.25,
          color,
          accentColor: accent,
        });
        if (b.heavy) {
          slashesRef.current.push({
            cx: toX + (dirRight ? -10 : 10),
            cy: toY - 6,
            radiusX: baseScale * 0.31,
            radiusY: baseScale * 0.19,
            startAngle: dirRight ? Math.PI * 0.68 : Math.PI * 0.32,
            sweepAngle: dirRight ? -Math.PI * 1.12 : Math.PI * 1.12,
            rotation: -0.25,
            thickness: 17,
            age: -0.05,
            maxAge: 0.34,
            color: accent,
            accentColor: '#ffffff',
          });
        }
        ringsRef.current.push({
          x: toX,
          y: toY,
          r0: 12,
          r1: b.heavy ? 102 : 66,
          age: 0,
          maxAge: b.heavy ? 0.36 : 0.26,
          color,
          lineWidth: b.heavy ? 5.5 : 3.5,
          timeScale: 1,
        });
        glintsRef.current.push({
          x: toX,
          y: floorY,
          radius: b.heavy ? 96 : 62,
          age: 0,
          maxAge: 0.42,
          color,
        });
        spawnImpactSparks(
          toX,
          toY,
          b.heavy ? 30 : 18,
          color,
          accent,
          dirRight ? 1 : -1,
          b.heavy ? 1.25 : 0.95
        );
        added = true;
      } else if (b.kind === 'comet') {
        const midX = (fromX + toX) * 0.5;
        const arcLift = Math.min(h * 0.28, 70 + Math.random() * 55);
        const midY = Math.min(fromY, toY) - arcLift;
        cometsRef.current.push({
          x0: fromX,
          y0: fromY,
          cx: midX,
          cy: midY,
          x1: toX,
          y1: toY,
          age: 0,
          duration: b.heavy ? 0.31 : 0.25,
          color,
          accentColor: accent,
          heavy: Boolean(b.heavy),
          trail: [{ x: fromX, y: fromY }],
          detonated: false,
        });
        added = true;
      } else if (b.kind === 'boss_wave') {
        const count = b.heavy ? 38 : 24;
        for (let i = 0; i < count; i++) {
          const speed = (280 + Math.random() * 440) * (b.heavy ? 1.2 : 1);
          pushSpark({
            x: fromX - Math.random() * 40,
            y: fromY + (Math.random() - 0.5) * h * 0.34,
            vx: -speed,
            vy: (Math.random() - 0.5) * 180 - 30,
            size: 2.2 + Math.random() * 3.4,
            age: 0,
            maxAge: 0.52 + Math.random() * 0.48,
            color: i % 3 === 0 ? accent : color,
            coreColor: '#fff7ed',
            gravity: 420 + Math.random() * 240,
            bounces: 0,
            maxBounces: 2,
            drag: 0.988,
            timeScale: 1,
          });
        }
        slashesRef.current.push({
          cx: toX + 24,
          cy: toY,
          radiusX: Math.min(w, h) * (b.heavy ? 0.36 : 0.26),
          radiusY: Math.min(w, h) * (b.heavy ? 0.28 : 0.2),
          startAngle: -Math.PI * 0.45,
          sweepAngle: -Math.PI * 1.1,
          rotation: 0,
          thickness: b.heavy ? 24 : 15,
          age: 0,
          maxAge: 0.34,
          color,
          accentColor: accent,
        });
        glintsRef.current.push({
          x: toX,
          y: floorY,
          radius: b.heavy ? 120 : 80,
          age: 0,
          maxAge: 0.5,
          color,
        });
        added = true;
      } else if (b.kind === 'break_shatter') {
        const bx = (b.toX ?? 0.76) * w;
        const by = (b.toY ?? 0.54) * h;
        const shardCount = 36;
        for (let i = 0; i < shardCount; i++) {
          const ang = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
          const speed = 170 + Math.random() * 360;
          pushShard({
            x: bx + (Math.random() - 0.5) * 28,
            y: by + (Math.random() - 0.5) * 28,
            vx: Math.cos(ang) * speed - 40,
            vy: Math.sin(ang) * speed - 180 - Math.random() * 140,
            size: 5 + Math.random() * 8.5,
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 14,
            flip: Math.random() * Math.PI * 2,
            vFlip: (Math.random() - 0.5) * 16,
            age: 0,
            maxAge: 1.05 + Math.random() * 0.55,
            color: i % 3 === 0 ? '#38bdf8' : i % 2 === 0 ? '#fde047' : '#f59e0b',
            edgeColor: '#ffffff',
            sides: i % 2 === 0 ? 4 : 3,
            bounces: 0,
            timeScale: 1,
          });
        }
        ringsRef.current.push(
          {
            x: bx,
            y: by,
            r0: 14,
            r1: 155,
            age: 0,
            maxAge: 0.48,
            color: '#facc15',
            lineWidth: 7,
            timeScale: 1,
          },
          {
            x: bx,
            y: by,
            r0: 10,
            r1: 112,
            age: 0,
            maxAge: 0.36,
            color: '#38bdf8',
            lineWidth: 4.5,
            timeScale: 1,
          }
        );
        glintsRef.current.push({
          x: bx,
          y: floorY,
          radius: 145,
          age: 0,
          maxAge: 0.65,
          color: '#facc15',
        });
        spawnImpactSparks(bx, by, 34, '#fde047', '#38bdf8', -1, 1.35);
        added = true;
      } else if (b.kind === 'lamb_bonk') {
        const sx = (b.fromX ?? 0.48) * w;
        const sy = (b.fromY ?? 0.78) * h;
        const bx = (b.toX ?? 0.76) * w;
        const by = (b.toY ?? 0.56) * h;
        // 1. Blazing headbutt dash comet from lamb to Boss
        cometsRef.current.push({
          x0: sx,
          y0: sy,
          cx: (sx + bx) * 0.52,
          cy: Math.min(sy, by) - Math.min(48, h * 0.14),
          x1: bx,
          y1: by,
          age: 0,
          duration: 0.17,
          color: b.color || '#fb923c',
          accentColor: b.accentColor || '#fde047',
          heavy: true,
          trail: [{ x: sx, y: sy }],
          detonated: false,
        });
        // 2. Heavy vertical impact crescent shock-arc right across Boss torso
        slashesRef.current.push({
          cx: bx - 10,
          cy: by,
          radiusX: Math.min(w, h) * 0.24,
          radiusY: Math.min(w, h) * 0.34,
          startAngle: -Math.PI * 0.56,
          sweepAngle: Math.PI * 1.12,
          rotation: -0.1,
          thickness: b.heavy ? 24 : 18,
          age: -0.11,
          maxAge: 0.36,
          color: b.color || '#fb923c',
          accentColor: '#ffffff',
        });
        // 3. Dual shield-crack shockwave rings
        ringsRef.current.push(
          {
            x: bx,
            y: by,
            r0: 10,
            r1: b.heavy ? 140 : 104,
            age: -0.12,
            maxAge: 0.44,
            color: b.heavy ? '#facc15' : '#fb923c',
            lineWidth: b.heavy ? 6.5 : 4.8,
            timeScale: 1,
          },
          {
            x: bx,
            y: by,
            r0: 8,
            r1: b.heavy ? 98 : 74,
            age: -0.1,
            maxAge: 0.34,
            color: '#38bdf8',
            lineWidth: 3.6,
            timeScale: 1,
          },
        );
        // 4. Spinning cracked shield fragments flying off the Boss and bouncing on floor
        const shardCount = b.heavy ? 22 : 16;
        for (let i = 0; i < shardCount; i++) {
          const ang = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
          const spd = 150 + Math.random() * 290;
          pushShard({
            x: bx + (Math.random() - 0.5) * 24,
            y: by + (Math.random() - 0.5) * 24,
            vx: Math.cos(ang) * spd - 35,
            vy: Math.sin(ang) * spd - 140 - Math.random() * 110,
            size: 4.5 + Math.random() * 6.5,
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 14,
            flip: Math.random() * Math.PI * 2,
            vFlip: (Math.random() - 0.5) * 16,
            age: -0.12,
            maxAge: 0.9 + Math.random() * 0.45,
            color: i % 3 === 0 ? '#38bdf8' : i % 2 === 0 ? '#fde047' : '#fb923c',
            edgeColor: '#ffffff',
            sides: i % 2 === 0 ? 6 : 4,
            bounces: 0,
            timeScale: 1,
          });
        }
        glintsRef.current.push({
          x: bx,
          y: floorY,
          radius: b.heavy ? 130 : 96,
          age: -0.12,
          maxAge: 0.55,
          color: b.color || '#fb923c',
        });
        spawnImpactSparks(bx, by, b.heavy ? 32 : 24, '#fb923c', '#fde047', -1, 1.25);
        added = true;
      } else if (b.kind === 'finisher') {
        const bx = (b.toX ?? 0.76) * w;
        const by = (b.toY ?? 0.52) * h;
        // 10 rotating golden volumetric sunburst rays
        for (let i = 0; i < 10; i++) {
          raysRef.current.push({
            x: bx,
            y: by,
            angle: (i / 10) * Math.PI * 2 + Math.random() * 0.25,
            vAngle: (i % 2 === 0 ? 1 : -1) * (0.14 + Math.random() * 0.14),
            length: Math.max(w, h) * (0.48 + Math.random() * 0.35),
            width: 18 + Math.random() * 26,
            age: 0,
            maxAge: 1.35 + Math.random() * 0.35,
            color: i % 3 === 0 ? '#fde68a' : '#f59e0b',
          });
        }
        // Slow-motion staggered white-gold halo rings
        ringsRef.current.push(
          {
            x: bx,
            y: by,
            r0: 16,
            r1: Math.max(w, h) * 0.42,
            age: 0,
            maxAge: 0.95,
            color: '#fef08a',
            lineWidth: 8,
            timeScale: 0.58,
          },
          {
            x: bx,
            y: by,
            r0: 8,
            r1: Math.max(w, h) * 0.28,
            age: 0,
            maxAge: 0.72,
            color: '#38bdf8',
            lineWidth: 5,
            timeScale: 0.52,
          }
        );
        // 56 slow-motion white-gold dissolution crystals
        for (let i = 0; i < 56; i++) {
          const ang = Math.random() * Math.PI * 2;
          const speed = 90 + Math.random() * 340;
          pushShard({
            x: bx + (Math.random() - 0.5) * 44,
            y: by + (Math.random() - 0.5) * 44,
            vx: Math.cos(ang) * speed,
            vy: Math.sin(ang) * speed - 170 - Math.random() * 160,
            size: 4 + Math.random() * 7.5,
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 10,
            flip: Math.random() * Math.PI * 2,
            vFlip: (Math.random() - 0.5) * 12,
            age: 0,
            maxAge: 1.35 + Math.random() * 0.55,
            color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#fde047' : '#fb923c',
            edgeColor: '#fffbeb',
            sides: i % 2 === 0 ? 4 : 5,
            bounces: 0,
            timeScale: 0.46,
          });
        }
        // Slow-mo rising sparkles
        spawnImpactSparks(bx, by, 44, '#fde047', '#ffffff', -1, 1.3, 0.46);
        glintsRef.current.push({
          x: bx,
          y: floorY,
          radius: 210,
          age: 0,
          maxAge: 1.25,
          color: '#fde047',
        });
        added = true;
      }
    }

    if (added) {
      ensureLoop.current();
    }
  }, [bursts]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[27] h-full w-full"
    />
  );
};
