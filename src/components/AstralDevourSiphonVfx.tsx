import { useEffect, useRef } from 'react';
import type { BossMechanicState, StageId, ZhuyinTile } from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { triggerHaptic } from '../utils/stageCamera.ts';

interface AstralDevourSiphonVfxProps {
  stageId: StageId;
  bossPhase: 1 | 2 | 3;
  bossBroken: boolean;
  bossMechanic?: BossMechanicState;
  myCombatantId: string | null;
  myPool: ZhuyinTile[];
  paused?: boolean;
  onDevourTriggered?: (symbol: string) => void;
}

interface SiphonParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  targetX?: number;
  targetY?: number;
  pullStrength: number;
  orbitDir: number;
  isShard?: boolean;
}

interface SiphonEventAnim {
  id: string;
  symbol: string;
  startX: number;
  startY: number;
  bossX: number;
  bossY: number;
  elapsed: number;
  duration: number;
  isAbyss: boolean;
  gulped: boolean;
  curveSign: number;
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  lineWidth: number;
  life: number;
  maxLife: number;
  color: string;
  implode?: boolean;
  flash?: boolean;
}

interface Palette {
  primary: string;
  secondary: string;
  core: string;
  rim: string;
  rgbaPrimary: (a: number) => string;
  rgbaSecondary: (a: number) => string;
  rgbaCore: (a: number) => string;
}

const ASTRAL_PALETTE: Palette = {
  primary: '#a855f7',
  secondary: '#38bdf8',
  core: '#f5d0fe',
  rim: '#c084fc',
  rgbaPrimary: (a) => `rgba(168, 85, 247, ${a})`,
  rgbaSecondary: (a) => `rgba(56, 189, 248, ${a})`,
  rgbaCore: (a) => `rgba(245, 208, 254, ${a})`,
};

const ABYSS_PALETTE: Palette = {
  primary: '#e879f9',
  secondary: '#fb7185',
  core: '#fef08a',
  rim: '#d946ef',
  rgbaPrimary: (a) => `rgba(232, 121, 249, ${a})`,
  rgbaSecondary: (a) => `rgba(251, 113, 133, ${a})`,
  rgbaCore: (a) => `rgba(254, 240, 138, ${a})`,
};

function cubicBezierPoint(
  t: number,
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  p3x: number,
  p3y: number,
): { x: number; y: number } {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const mt3 = mt2 * mt;
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: mt3 * p0x + 3 * mt2 * t * p1x + 3 * mt * t2 * p2x + t3 * p3x,
    y: mt3 * p0y + 3 * mt2 * t * p1y + 3 * mt * t2 * p2y + t3 * p3y,
  };
}

/**
 * Full-viewport high-FPS Canvas + Rune Siphon VFX for Boss 【星界吞噬】 / 【虛空吞噬】.
 *
 * 1. Pre-Devour Warning (last 3.8s): Opens a swirling singularity vortex at the Boss and pulls
 *    ambient rune motes upward from the Zhuyin pool.
 * 2. Exact Tile Tear-Out (0–240ms): Cracks open a void rift at the exact screen position where
 *    the absorbed Zhuyin tile just sat, lashes gravitational tendrils down from the Boss, and rips
 *    the glowing Zhuyin tile upward out of the pool.
 * 3. Helical Vortex Flight (240–1020ms): Accelerates the rotating, spaghettified Zhuyin rune tile
 *    along a luminous cosmic spiral tether straight into the Boss's core with 85+ streaming shards.
 * 4. Singularity Gulp (1020–1550ms): Snaps shut with an implosion flash, dual shockwave rings,
 *    and a brief ghostly "吞噬「X」!" callout over the Boss.
 */
export function AstralDevourSiphonVfx({
  stageId,
  bossPhase,
  bossBroken,
  bossMechanic,
  myCombatantId,
  myPool,
  paused = false,
  onDevourTriggered,
}: AstralDevourSiphonVfxProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tilePosCacheRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const activeSiphonsRef = useRef<SiphonEventAnim[]>([]);
  const particlesRef = useRef<SiphonParticle[]>([]);
  const ringsRef = useRef<ShockRing[]>([]);
  const lastAbsorbedTsRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const onDevourRef = useRef(onDevourTriggered);
  onDevourRef.current = onDevourTriggered;

  const isDevourStage =
    (stageId === 'astral_sanctum' || stageId === 'babel_abyss') && bossPhase === 2;
  const absorbCdMs = bossMechanic?.absorbCooldownMs ?? 20_000;
  const isApproachingDevour = isDevourStage && !bossBroken && !paused && absorbCdMs <= 3_800;

  const stateRef = useRef({
    stageId,
    isApproachingDevour,
    absorbCdMs,
    paused,
  });
  stateRef.current = { stageId, isApproachingDevour, absorbCdMs, paused };

  // Continuously cache screen positions of every Zhuyin tile in the pool before any tile gets removed
  const snapshotTilePositions = () => {
    if (typeof document === 'undefined') return;
    const nodes = document.querySelectorAll<HTMLElement>('[data-zhuyin-symbol]');
    if (nodes.length === 0) return;
    const cache = tilePosCacheRef.current;
    nodes.forEach((el) => {
      const sym = el.dataset.zhuyinSymbol;
      if (!sym) return;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        cache.set(sym, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }
    });
  };

  const getBossAnchor = (): { x: number; y: number } => {
    if (typeof document !== 'undefined') {
      const el = document.querySelector<HTMLElement>('[data-boss-vortex-anchor="true"]');
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          return { x: r.left + r.width * 0.48, y: r.top + r.height * 0.44 };
        }
      }
    }
    return {
      x: typeof window !== 'undefined' ? window.innerWidth * 0.72 : 900,
      y: typeof window !== 'undefined' ? window.innerHeight * 0.34 : 260,
    };
  };

  const getPoolCenterFallback = (): { x: number; y: number } => {
    if (typeof document !== 'undefined') {
      const el = document.querySelector<HTMLElement>('[data-zhuyin-pool-panel="true"]');
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          return { x: r.left + r.width * 0.48, y: r.top + r.height * 0.68 };
        }
      }
    }
    return {
      x: typeof window !== 'undefined' ? window.innerWidth * 0.36 : 460,
      y: typeof window !== 'undefined' ? window.innerHeight * 0.78 : 620,
    };
  };

  const poolKey = myPool.map((t) => t.symbol).join(',');
  useEffect(() => {
    snapshotTilePositions();
    const onResize = () => snapshotTilePositions();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [poolKey, isApproachingDevour]);

  const ensureLoopRunning = () => {
    if (rafIdRef.current !== null) return;
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;

    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafIdRef.current = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.008, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (canvas.width !== Math.round(vw * dpr) || canvas.height !== Math.round(vh * dpr)) {
        canvas.width = Math.round(vw * dpr);
        canvas.height = Math.round(vh * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafIdRef.current = null;
        return;
      }

      const {
        stageId: curStage,
        isApproachingDevour: approaching,
        absorbCdMs: cdMs,
        paused: isPaused,
      } = stateRef.current;
      const isAbyss = curStage === 'babel_abyss';
      const pal = isAbyss ? ABYSS_PALETTE : ASTRAL_PALETTE;
      const bossPos = getBossAnchor();

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, vw, vh);

      const particles = particlesRef.current;
      const rings = ringsRef.current;
      const siphons = activeSiphonsRef.current;

      // ==================== 1. PRE-DEVOUR GRAVITY WELL WARNING (<= 3.8s) ====================
      if (approaching && !isPaused) {
        const urgency = Math.max(0, Math.min(1, 1 - cdMs / 3_800));
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.014);
        const vortexRad = 34 + urgency * 32 + pulse * 6;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // Swirling singularity core halo at Boss
        const vGrad = ctx.createRadialGradient(
          bossPos.x,
          bossPos.y,
          4,
          bossPos.x,
          bossPos.y,
          vortexRad * 1.45,
        );
        vGrad.addColorStop(0, pal.rgbaCore(0.35 + urgency * 0.45));
        vGrad.addColorStop(0.45, pal.rgbaPrimary(0.28 + urgency * 0.35));
        vGrad.addColorStop(1, pal.rgbaPrimary(0));
        ctx.fillStyle = vGrad;
        ctx.beginPath();
        ctx.arc(bossPos.x, bossPos.y, vortexRad * 1.45, 0, Math.PI * 2);
        ctx.fill();

        // Rotating dashed gravitational rings contracting around Boss
        for (let rIdx = 0; rIdx < 2; rIdx += 1) {
          const rot = (now * (rIdx === 0 ? 0.004 : -0.006)) % (Math.PI * 2);
          ctx.save();
          ctx.translate(bossPos.x, bossPos.y);
          ctx.rotate(rot);
          ctx.strokeStyle =
            rIdx === 0
              ? pal.rgbaPrimary(0.45 + urgency * 0.4)
              : pal.rgbaSecondary(0.38 + urgency * 0.35);
          ctx.lineWidth = rIdx === 0 ? 2.2 : 1.5;
          ctx.setLineDash(rIdx === 0 ? [12, 8] : [6, 10]);
          ctx.beginPath();
          ctx.arc(0, 0, vortexRad * (rIdx === 0 ? 0.92 : 0.62), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();

        // Spawn ambient starlight motes pulled upward from Zhuyin pool toward Boss!
        if (particles.length < 180 && Math.random() < 0.42 + urgency * 0.48) {
          const poolPos = getPoolCenterFallback();
          const sx = poolPos.x + (Math.random() - 0.5) * Math.min(vw * 0.45, 420);
          const sy = poolPos.y + (Math.random() - 0.5) * 80;
          const dx = bossPos.x - sx;
          const dy = bossPos.y - sy;
          const dist = Math.max(40, Math.hypot(dx, dy));
          const speed = 150 + urgency * 240 + Math.random() * 90;
          particles.push({
            x: sx,
            y: sy,
            vx: (dx / dist) * speed + (Math.random() - 0.5) * 65,
            vy: (dy / dist) * speed - 40,
            size: 1.6 + Math.random() * 2.2,
            life: 0,
            maxLife: 0.75 + Math.random() * 0.45,
            color: Math.random() < 0.5 ? pal.primary : pal.secondary,
            targetX: bossPos.x,
            targetY: bossPos.y,
            pullStrength: 580 + urgency * 420,
            orbitDir: Math.random() < 0.5 ? 1 : -1,
          });
        }
      }

      // ==================== 2. ACTIVE ZHUYIN SIPHON SPECTACLE ====================
      for (let sIdx = siphons.length - 1; sIdx >= 0; sIdx -= 1) {
        const s = siphons[sIdx];
        if (!isPaused) {
          s.elapsed += dt;
        }
        if (s.elapsed >= s.duration) {
          siphons.splice(sIdx, 1);
          continue;
        }

        // Keep Boss position live in case viewport resizes or boss hovers
        s.bossX = bossPos.x;
        s.bossY = bossPos.y;
        const sPal = s.isAbyss ? ABYSS_PALETTE : ASTRAL_PALETTE;

        // Curved control points sweeping gracefully from tile in pool -> Boss singularity
        const dx = s.bossX - s.startX;
        const dy = s.bossY - s.startY;
        const dist = Math.max(120, Math.hypot(dx, dy));
        const perpX = (-dy / dist) * s.curveSign * Math.min(130, dist * 0.24);
        const perpY = (dx / dist) * s.curveSign * Math.min(90, dist * 0.16);
        const cp1x = s.startX + dx * 0.24 + perpX;
        const cp1y = s.startY + dy * 0.12 - 55 + perpY;
        const cp2x = s.startX + dx * 0.72 - perpX * 0.65;
        const cp2y = s.startY + dy * 0.68 - perpY * 0.5;

        const tearEnd = 0.24;
        const flightEnd = 1.02;

        // 2a. Pool Void Rift Scar at (startX, startY) during tear-out & flight (0..0.95s)
        if (s.elapsed < 0.95) {
          const riftT = s.elapsed / 0.95;
          const riftAlpha = Math.sin(Math.min(1, riftT * 3.5) * Math.PI * 0.5) * (1 - riftT);
          const riftRad = 18 + (1 - riftT) * 16;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const rGrad = ctx.createRadialGradient(
            s.startX,
            s.startY,
            2,
            s.startX,
            s.startY,
            riftRad * 1.6,
          );
          rGrad.addColorStop(0, sPal.rgbaCore(riftAlpha * 0.95));
          rGrad.addColorStop(0.45, sPal.rgbaPrimary(riftAlpha * 0.75));
          rGrad.addColorStop(1, sPal.rgbaPrimary(0));
          ctx.fillStyle = rGrad;
          ctx.beginPath();
          ctx.arc(s.startX, s.startY, riftRad * 1.6, 0, Math.PI * 2);
          ctx.fill();

          // Dark void core hole where tile vanished
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = `rgba(9, 4, 20, ${riftAlpha * 0.85})`;
          ctx.beginPath();
          ctx.arc(s.startX, s.startY, Math.max(4, riftRad * 0.45), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 2b. Glowing Cosmic Gravitational Tether Beams connecting Pool Rift -> Boss (0..1.12s)
        if (s.elapsed < 1.12) {
          const beamAlpha =
            s.elapsed < 0.14
              ? s.elapsed / 0.14
              : s.elapsed > 0.85
                ? Math.max(0, (1.12 - s.elapsed) / 0.27)
                : 1;

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const beamGrad = ctx.createLinearGradient(s.startX, s.startY, s.bossX, s.bossY);
          beamGrad.addColorStop(0, sPal.rgbaSecondary(beamAlpha * 0.25));
          beamGrad.addColorStop(0.35, sPal.rgbaPrimary(beamAlpha * 0.85));
          beamGrad.addColorStop(0.75, sPal.rgbaSecondary(beamAlpha * 0.9));
          beamGrad.addColorStop(1, sPal.rgbaCore(beamAlpha));

          // Outer glow ribbon
          ctx.strokeStyle = beamGrad;
          ctx.lineWidth = 10 * beamAlpha;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(s.startX, s.startY);
          ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, s.bossX, s.bossY);
          ctx.stroke();

          // Crisp inner plasma tendril
          ctx.strokeStyle = sPal.rgbaCore(beamAlpha * 0.92);
          ctx.lineWidth = 2.6 * beamAlpha;
          ctx.beginPath();
          ctx.moveTo(s.startX, s.startY);
          ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, s.bossX, s.bossY);
          ctx.stroke();

          // Secondary twisted gravity tendril oscillating around the main tether
          const wave = Math.sin(now * 0.018) * 32;
          ctx.strokeStyle = sPal.rgbaSecondary(beamAlpha * 0.65);
          ctx.lineWidth = 2.2 * beamAlpha;
          ctx.setLineDash([14, 10]);
          ctx.lineDashOffset = -now * 0.28;
          ctx.beginPath();
          ctx.moveTo(s.startX, s.startY);
          ctx.bezierCurveTo(
            cp1x - wave,
            cp1y + wave * 0.5,
            cp2x + wave,
            cp2y - wave * 0.5,
            s.bossX,
            s.bossY,
          );
          ctx.stroke();
          ctx.setLineDash([]);

          // Inward-streaming suction rings traveling from pool -> Boss along curve
          for (let k = 0; k < 4; k += 1) {
            const ringU = ((s.elapsed * 1.45 + k * 0.25) % 1);
            const pt = cubicBezierPoint(
              ringU,
              s.startX,
              s.startY,
              cp1x,
              cp1y,
              cp2x,
              cp2y,
              s.bossX,
              s.bossY,
            );
            const rSize = (1 - ringU * 0.65) * 18;
            ctx.strokeStyle = sPal.rgbaCore(beamAlpha * (1 - Math.abs(ringU - 0.5) * 1.6) * 0.85);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, Math.max(3, rSize), 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 2c. Boss Singularity Receiving Vortex swirling brightly during the siphon
        {
          const gulpPhase = s.elapsed > flightEnd ? (s.elapsed - flightEnd) / (s.duration - flightEnd) : 0;
          const vAlpha = s.elapsed < flightEnd ? Math.min(1, s.elapsed * 4.5) : Math.max(0, 1 - gulpPhase * 1.3);
          const vRad = 44 + Math.sin(now * 0.022) * 6 + (1 - gulpPhase) * 14;

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const bGrad = ctx.createRadialGradient(
            s.bossX,
            s.bossY,
            4,
            s.bossX,
            s.bossY,
            vRad * 1.5,
          );
          bGrad.addColorStop(0, sPal.rgbaCore(vAlpha * 0.85));
          bGrad.addColorStop(0.38, sPal.rgbaPrimary(vAlpha * 0.68));
          bGrad.addColorStop(0.72, sPal.rgbaSecondary(vAlpha * 0.28));
          bGrad.addColorStop(1, sPal.rgbaPrimary(0));
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(s.bossX, s.bossY, vRad * 1.5, 0, Math.PI * 2);
          ctx.fill();

          // Spiral vortex arcs collapsing into Boss center
          ctx.translate(s.bossX, s.bossY);
          ctx.rotate(now * 0.008);
          for (let arm = 0; arm < 3; arm += 1) {
            ctx.rotate((Math.PI * 2) / 3);
            ctx.strokeStyle = arm % 2 === 0 ? sPal.rgbaCore(vAlpha * 0.8) : sPal.rgbaPrimary(vAlpha * 0.75);
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(0, 0, vRad * 0.85, 0, Math.PI * 0.78);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 2d. THE ACTUAL TORN-OUT ZHUYIN RUNE TILE flying into the Boss (0..flightEnd)
        if (s.elapsed <= flightEnd) {
          let tileX = s.startX;
          let tileY = s.startY;
          let scaleX = 1;
          let scaleY = 1;
          let rot = 0;
          let tileAlpha = 1;

          if (s.elapsed < tearEnd) {
            // Phase 1: Violently vibrates & levitates up out of the Zhuyin pool!
            const u = s.elapsed / tearEnd;
            const shake = (1 - u * 0.3) * 4.5;
            tileX = s.startX + Math.sin(now * 0.07) * shake;
            tileY = s.startY - u * 26 + Math.cos(now * 0.085) * shake;
            const popScale = 1 + u * 0.42;
            scaleX = popScale;
            scaleY = popScale;
            rot = Math.sin(now * 0.05) * 0.22;
          } else {
            // Phase 2: Accelerating helical vortex flight into the Boss!
            const rawU = (s.elapsed - tearEnd) / (flightEnd - tearEnd);
            // Smooth cubic-in acceleration so it feels irresistibly sucked in
            const easeU = rawU * rawU * (1.25 - 0.25 * rawU);
            const clampedU = Math.min(1, easeU);
            const pt = cubicBezierPoint(
              clampedU,
              s.startX,
              s.startY - 26,
              cp1x,
              cp1y,
              cp2x,
              cp2y,
              s.bossX,
              s.bossY,
            );
            const nextPt = cubicBezierPoint(
              Math.min(1, clampedU + 0.03),
              s.startX,
              s.startY - 26,
              cp1x,
              cp1y,
              cp2x,
              cp2y,
              s.bossX,
              s.bossY,
            );
            // Tightening orbital swirl around the flight path
            const swirlRad = Math.sin(rawU * Math.PI) * 26 * (1 - rawU * 0.65);
            const swirlAngle = rawU * Math.PI * 5.2 * s.curveSign;
            tileX = pt.x + Math.cos(swirlAngle) * swirlRad;
            tileY = pt.y + Math.sin(swirlAngle) * swirlRad * 0.7;

            // Spaghettification stretch along velocity vector as it nears the Boss singularity!
            const flightAngle = Math.atan2(nextPt.y - pt.y, nextPt.x - pt.x);
            const shrink = Math.max(0.24, 1.42 - rawU * 1.18);
            const stretch = 1 + rawU * 0.65;
            scaleX = shrink * stretch;
            scaleY = shrink / Math.sqrt(stretch);
            rot = flightAngle + rawU * Math.PI * 3.5 * s.curveSign;
            tileAlpha = rawU > 0.86 ? Math.max(0.15, (1 - rawU) / 0.14) : 1;

            // Emit continuous glowing star-shard wake trailing off the flying Zhuyin tile!
            if (particles.length < 240) {
              for (let p = 0; p < 3; p += 1) {
                particles.push({
                  x: tileX + (Math.random() - 0.5) * 18,
                  y: tileY + (Math.random() - 0.5) * 18,
                  vx: (Math.random() - 0.5) * 110,
                  vy: (Math.random() - 0.5) * 110,
                  size: 1.8 + Math.random() * 2.8,
                  life: 0,
                  maxLife: 0.34 + Math.random() * 0.3,
                  color: p === 0 ? sPal.core : p === 1 ? sPal.primary : sPal.secondary,
                  targetX: s.bossX,
                  targetY: s.bossY,
                  pullStrength: 820,
                  orbitDir: s.curveSign,
                  isShard: p === 0,
                });
              }
            }
          }

          // Render the glowing torn-out Zhuyin Tile Crystal!
          ctx.save();
          ctx.translate(tileX, tileY);
          ctx.rotate(rot);
          ctx.scale(scaleX, scaleY);
          ctx.globalAlpha = tileAlpha;

          // Radiant aura halo behind the stolen tile
          ctx.globalCompositeOperation = 'lighter';
          const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
          aura.addColorStop(0, sPal.rgbaCore(0.9));
          aura.addColorStop(0.5, sPal.rgbaPrimary(0.65));
          aura.addColorStop(1, sPal.rgbaPrimary(0));
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(0, 0, 34, 0, Math.PI * 2);
          ctx.fill();

          // Dark crystalline rune tile backing
          ctx.globalCompositeOperation = 'source-over';
          const boxW = 34;
          const boxH = 34;
          const rad = 7;
          ctx.fillStyle = s.isAbyss ? 'rgba(42, 8, 52, 0.96)' : 'rgba(24, 12, 54, 0.96)';
          ctx.strokeStyle = sPal.core;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, rad);
          ctx.fill();
          ctx.stroke();

          // Glowing Zhuyin symbol right in the center!
          ctx.fillStyle = '#ffffff';
          ctx.shadowColor = sPal.primary;
          ctx.shadowBlur = 12;
          ctx.font = '900 19px "Noto Sans TC", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(s.symbol, 0, 1);
          ctx.restore();
        } else {
          // 2e. PHASE 3: BOSS SINGULARITY GULP & IMPLOSION (flightEnd..duration)
          if (!s.gulped) {
            s.gulped = true;
            // Trigger blinding implosion flash + dual cosmic shockwaves right on the Boss!
            rings.push({
              x: s.bossX,
              y: s.bossY,
              radius: 10,
              maxRadius: 118,
              lineWidth: 7,
              life: 0,
              maxLife: 0.46,
              color: sPal.core,
              flash: true,
            });
            rings.push({
              x: s.bossX,
              y: s.bossY,
              radius: 8,
              maxRadius: 155,
              lineWidth: 4.5,
              life: 0,
              maxLife: 0.58,
              color: sPal.primary,
            });
            // Burst of 42 absorbed cosmic sparks scattering & snapping into the Boss!
            for (let i = 0; i < 42; i += 1) {
              const ang = (Math.PI * 2 * i) / 42 + (Math.random() - 0.5) * 0.25;
              const spd = 85 + Math.random() * 220;
              particles.push({
                x: s.bossX,
                y: s.bossY,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                size: 2 + Math.random() * 3,
                life: 0,
                maxLife: 0.36 + Math.random() * 0.34,
                color: i % 3 === 0 ? sPal.core : i % 3 === 1 ? sPal.primary : sPal.secondary,
                targetX: s.bossX,
                targetY: s.bossY,
                pullStrength: 540,
                orbitDir: s.curveSign,
                isShard: i % 2 === 0,
              });
            }
          }

          // Ghostly absorbed rune emblem flaring over the Boss before dissolving
          const gulpU = Math.min(1, (s.elapsed - flightEnd) / (s.duration - flightEnd));
          const ghostAlpha = gulpU < 0.2 ? gulpU / 0.2 : Math.max(0, 1 - (gulpU - 0.2) / 0.8);
          const ghostScale = 0.85 + gulpU * 0.72;
          const ghostY = s.bossY - 12 - gulpU * 34;

          ctx.save();
          ctx.translate(s.bossX, ghostY);
          ctx.scale(ghostScale, ghostScale);
          ctx.globalAlpha = ghostAlpha;
          ctx.font = '900 18px "Noto Sans TC", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.shadowColor = sPal.primary;
          ctx.shadowBlur = 16;
          ctx.strokeStyle = 'rgba(10, 4, 24, 0.92)';
          ctx.lineWidth = 4;
          const label = `吞噬「${s.symbol}」!`;
          ctx.strokeText(label, 0, 0);
          ctx.fillStyle = sPal.core;
          ctx.fillText(label, 0, 0);
          ctx.restore();
        }
      }

      // ==================== 3. UPDATE & DRAW COSMIC PARTICLES ====================
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        if (p.targetX !== undefined && p.targetY !== undefined) {
          const dx = p.targetX - p.x;
          const dy = p.targetY - p.y;
          const d = Math.max(24, Math.hypot(dx, dy));
          // Inward gravitational attraction + slight tangential swirl
          p.vx += ((dx / d) * p.pullStrength - (dy / d) * p.pullStrength * 0.28 * p.orbitDir) * dt;
          p.vy += ((dy / d) * p.pullStrength + (dx / d) * p.pullStrength * 0.28 * p.orbitDir) * dt;
        }
        p.vx *= Math.pow(0.95, dt * 60);
        p.vy *= Math.pow(0.95, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const t = p.life / p.maxLife;
        const alpha = (1 - t) * 0.95;

        if (p.isShard) {
          // Motion-streaked cosmic rune shard
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = Math.max(1.2, p.size * (1 - t * 0.5));
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.8, p.size * (1 - t * 0.55)), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // ==================== 4. UPDATE & DRAW SHOCKWAVE / IMPLOSION RINGS ====================
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const rg = rings[i];
        rg.life += dt;
        if (rg.life >= rg.maxLife) {
          rings.splice(i, 1);
          continue;
        }
        const t = rg.life / rg.maxLife;
        const ease = 1 - Math.pow(1 - t, 3);
        const curRad = rg.implode
          ? rg.maxRadius * (1 - ease)
          : rg.radius + (rg.maxRadius - rg.radius) * ease;
        const alpha = (1 - t) * 0.92;

        if (rg.flash && t < 0.45) {
          const fAlpha = (1 - t / 0.45) * 0.78;
          const fRad = Math.max(18, curRad * 0.85);
          const fGrad = ctx.createRadialGradient(rg.x, rg.y, 2, rg.x, rg.y, fRad);
          fGrad.addColorStop(0, `rgba(255, 255, 255, ${fAlpha})`);
          fGrad.addColorStop(0.4, pal.rgbaCore(fAlpha * 0.78));
          fGrad.addColorStop(0.75, pal.rgbaPrimary(fAlpha * 0.35));
          fGrad.addColorStop(1, pal.rgbaPrimary(0));
          ctx.globalAlpha = 1;
          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.arc(rg.x, rg.y, fRad, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = Math.max(1, rg.lineWidth * (1 - t * 0.75));
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, Math.max(2, curRad), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      ctx.restore();

      const hasWork =
        (stateRef.current.isApproachingDevour && !stateRef.current.paused) ||
        siphons.length > 0 ||
        particles.length > 0 ||
        rings.length > 0;
      if (hasWork) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, vw, vh);
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  };

  // Detect fresh Boss Astral/Void Devour Event and launch the screen-spanning siphon!
  useEffect(() => {
    const ev = bossMechanic?.lastAbsorbedEvent;
    if (!ev || !myCombatantId) return;
    if (ev.timestamp <= lastAbsorbedTsRef.current) return;
    if (Date.now() - ev.timestamp > 4_000) return;

    const victimSymbol = ev.symbolsByCombatantId[myCombatantId];
    if (!victimSymbol) return;

    lastAbsorbedTsRef.current = ev.timestamp;

    const cachedStart = tilePosCacheRef.current.get(victimSymbol) ?? getPoolCenterFallback();
    const bossAnchor = getBossAnchor();
    const isAbyss = stageId === 'babel_abyss';
    const pal = isAbyss ? ABYSS_PALETTE : ASTRAL_PALETTE;

    // 1. Spawn the main siphon animation carrying the actual absorbed Zhuyin symbol
    activeSiphonsRef.current.push({
      id: `siphon_${ev.timestamp}_${victimSymbol}`,
      symbol: victimSymbol,
      startX: cachedStart.x,
      startY: cachedStart.y,
      bossX: bossAnchor.x,
      bossY: bossAnchor.y,
      elapsed: 0,
      duration: 1.56,
      isAbyss,
      gulped: false,
      curveSign: cachedStart.x < bossAnchor.x ? -1 : 1,
    });

    // 2. Tear-out rift burst right on the Zhuyin tile's exact spot in the pool!
    ringsRef.current.push({
      x: cachedStart.x,
      y: cachedStart.y,
      radius: 6,
      maxRadius: 68,
      lineWidth: 4.5,
      life: 0,
      maxLife: 0.48,
      color: pal.primary,
      flash: true,
    });
    for (let i = 0; i < 24; i += 1) {
      const ang = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.2;
      const spd = 65 + Math.random() * 145;
      particlesRef.current.push({
        x: cachedStart.x,
        y: cachedStart.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: 1.8 + Math.random() * 2.5,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
        color: i % 2 === 0 ? pal.core : pal.secondary,
        targetX: bossAnchor.x,
        targetY: bossAnchor.y,
        pullStrength: 720,
        orbitDir: 1,
        isShard: i % 3 === 0,
      });
    }

    sound.playAstralDevour();
    triggerHaptic([16, 20, 32, 18, 45]);
    onDevourRef.current?.(victimSymbol);
    ensureLoopRunning();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bossMechanic?.lastAbsorbedEvent, myCombatantId, stageId]);

  // Keep rAF running during pre-devour gravity-well countdown warning
  useEffect(() => {
    if (isApproachingDevour) {
      ensureLoopRunning();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isApproachingDevour]);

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
      className="pointer-events-none fixed inset-0 z-[75] h-full w-full"
    />
  );
}
