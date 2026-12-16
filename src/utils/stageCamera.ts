/**
 * 60fps spring-damped HD-2D Battle Stage Camera Controller.
 * Directly drives GPU-composited `transform: translate3d(...) scale(...) rotate(...)`
 * on a stage inner wrapper WITHOUT ever remounting React subtrees or interrupting VFX.
 */

export type CameraImpulseKind =
  | 'word_weak'
  | 'bible'
  | 'break'
  | 'skill'
  | 'ultimate'
  | 'boss_heavy'
  | 'multihit_tick';

export interface CameraImpulseOptions {
  kind: CameraImpulseKind;
  /** Direction of the strike ('right' = hero hitting right-side boss; 'left' = boss hitting left-side party) */
  direction?: 'right' | 'left';
}

interface ImpulseSpec {
  /** Initial directional punch along strike axis (px) */
  kickX: number;
  /** Initial vertical punch (px, positive = slam downward) */
  kickY: number;
  /** Oscillatory trauma amplitude (px) */
  shakeAmpX: number;
  shakeAmpY: number;
  /** Micro camera zoom punch (e.g., 0.032 -> scale 1.032) */
  zoomPunch: number;
  /** Rotational tilt impulse in degrees */
  rotDeg: number;
  /** Oscillation frequency in rad/s */
  freqX: number;
  freqY: number;
  /** Exponential damping rate (higher = settles faster) */
  damping: number;
  /** Brief impact freeze-hold in ms before smooth spring release */
  hitStopMs: number;
  /** Max active duration cap in ms */
  durationMs: number;
}

const IMPULSE_SPECS: Record<CameraImpulseKind, ImpulseSpec> = {
  word_weak: {
    kickX: 4.5,
    kickY: -1.5,
    shakeAmpX: 3.5,
    shakeAmpY: 2.2,
    zoomPunch: 0.011,
    rotDeg: 0.22,
    freqX: 54,
    freqY: 46,
    damping: 12.5,
    hitStopMs: 0,
    durationMs: 320,
  },
  bible: {
    kickX: 5.5,
    kickY: 7.0,
    shakeAmpX: 5.2,
    shakeAmpY: 6.4,
    zoomPunch: 0.028,
    rotDeg: 0.36,
    freqX: 36,
    freqY: 28,
    damping: 6.4,
    hitStopMs: 32,
    durationMs: 680,
  },
  break: {
    kickX: 9.0,
    kickY: 4.5,
    shakeAmpX: 9.5,
    shakeAmpY: 6.0,
    zoomPunch: 0.034,
    rotDeg: 0.55,
    freqX: 52,
    freqY: 43,
    damping: 7.8,
    hitStopMs: 42,
    durationMs: 600,
  },
  skill: {
    kickX: 8.0,
    kickY: 3.0,
    shakeAmpX: 6.8,
    shakeAmpY: 4.6,
    zoomPunch: 0.024,
    rotDeg: 0.42,
    freqX: 48,
    freqY: 41,
    damping: 9.2,
    hitStopMs: 28,
    durationMs: 490,
  },
  ultimate: {
    kickX: 12.5,
    kickY: 6.5,
    shakeAmpX: 11.5,
    shakeAmpY: 8.2,
    zoomPunch: 0.044,
    rotDeg: 0.72,
    freqX: 44,
    freqY: 37,
    damping: 6.2,
    hitStopMs: 52,
    durationMs: 740,
  },
  boss_heavy: {
    kickX: -9.5,
    kickY: 11.0,
    shakeAmpX: 8.8,
    shakeAmpY: 10.5,
    zoomPunch: 0.036,
    rotDeg: -0.62,
    freqX: 34,
    freqY: 29,
    damping: 6.5,
    hitStopMs: 46,
    durationMs: 700,
  },
  multihit_tick: {
    kickX: 5.5,
    kickY: 2.2,
    shakeAmpX: 4.8,
    shakeAmpY: 3.4,
    zoomPunch: 0.015,
    rotDeg: 0.28,
    freqX: 62,
    freqY: 53,
    damping: 13.5,
    hitStopMs: 0,
    durationMs: 260,
  },
};

interface ActiveImpulse {
  spec: ImpulseSpec;
  dirSign: number;
  phaseOffset: number;
  startMs: number;
}

export class StageCameraController {
  private el: HTMLElement | null = null;
  private impulses: ActiveImpulse[] = [];
  private rafId: number | null = null;

  attach(el: HTMLElement | null): void {
    this.el = el;
    if (!el) {
      this.stop();
    }
  }

  trigger({ kind, direction = 'right' }: CameraImpulseOptions): void {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const spec = IMPULSE_SPECS[kind];
    const dirSign = direction === 'right' ? 1 : -1;
    const now = performance.now();

    // Cap stacked impulses so frantic multiplayer bursts stay crisp and bounded
    if (this.impulses.length >= 4) {
      this.impulses.shift();
    }

    this.impulses.push({
      spec,
      dirSign,
      phaseOffset: Math.random() * 0.9,
      startMs: now,
    });

    if (this.rafId === null) {
      this.rafId = window.requestAnimationFrame(this.step);
    }
  }

  stop(): void {
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.impulses = [];
    if (this.el) {
      this.el.style.transform = '';
    }
  }

  private step = (now: number): void => {
    const el = this.el;
    if (!el) {
      this.rafId = null;
      this.impulses = [];
      return;
    }

    let totalX = 0;
    let totalY = 0;
    let totalZoom = 0;
    let totalRot = 0;

    const remaining: ActiveImpulse[] = [];

    for (const imp of this.impulses) {
      const elapsedMs = now - imp.startMs;
      if (elapsedMs >= imp.spec.durationMs) continue;
      remaining.push(imp);

      const { spec, dirSign, phaseOffset } = imp;

      if (elapsedMs < spec.hitStopMs) {
        // Crisp hit-stop compression frame: holds peak directional impact & micro-zoom
        const holdRatio = 0.75 + 0.25 * (elapsedMs / Math.max(1, spec.hitStopMs));
        totalX += spec.kickX * dirSign * holdRatio;
        totalY += spec.kickY * holdRatio;
        totalZoom += spec.zoomPunch * holdRatio;
        totalRot += spec.rotDeg * dirSign * holdRatio;
        continue;
      }

      const t = (elapsedMs - spec.hitStopMs) / 1000;
      const decay = Math.exp(-spec.damping * t);
      const fastKickDecay = Math.exp(-(spec.damping * 1.65) * t);
      const zoomDecay = Math.exp(-(spec.damping * 0.85) * t);

      const oscX = Math.cos(spec.freqX * t + phaseOffset);
      const oscY = Math.sin(spec.freqY * t + phaseOffset * 1.3);

      totalX += (spec.kickX * fastKickDecay + spec.shakeAmpX * oscX * decay) * dirSign;
      totalY += spec.kickY * fastKickDecay + spec.shakeAmpY * oscY * decay;
      totalZoom += spec.zoomPunch * zoomDecay;
      totalRot += spec.rotDeg * dirSign * Math.cos(spec.freqX * 0.55 * t) * decay;
    }

    this.impulses = remaining;

    if (remaining.length === 0) {
      el.style.transform = '';
      this.rafId = null;
      return;
    }

    // Smooth soft-clamp so overlapping multiplayer ultimates never clip outside viewport bounds
    const clampedX = Math.max(-16, Math.min(16, totalX));
    const clampedY = Math.max(-13, Math.min(13, totalY));
    const clampedZoom = Math.min(0.052, Math.max(0, totalZoom));
    const clampedRot = Math.max(-1.0, Math.min(1.0, totalRot));

    el.style.transform = `translate3d(${clampedX.toFixed(2)}px, ${clampedY.toFixed(2)}px, 0) scale(${(1 + clampedZoom).toFixed(4)}) rotate(${clampedRot.toFixed(3)}deg)`;
    this.rafId = window.requestAnimationFrame(this.step);
  };
}
