/**
 * 60fps spring-damped HD-2D Battle Stage Camera Controller.
 * Directly drives GPU-composited `transform: translate3d(...) scale(...) rotate(...)`
 * on a stage inner wrapper WITHOUT ever remounting React subtrees or interrupting VFX.
 */

export type CameraImpulseKind =
  | 'word_hit'
  | 'word_heavy'
  | 'word_weak'
  | 'bible'
  | 'break'
  | 'skill'
  | 'ultimate'
  | 'ultimate_warrior'
  | 'ultimate_scholar'
  | 'ultimate_cleric'
  | 'ultimate_hunter'
  | 'ultimate_thief'
  | 'ultimate_bard'
  | 'cutin_lock'
  | 'boss_heavy'
  | 'multihit_tick'
  | 'finisher';

export interface CameraImpulseOptions {
  kind: CameraImpulseKind;
  /** Direction of the strike ('right' = hero hitting right-side boss; 'left' = boss hitting left-side party) */
  direction?: 'right' | 'left';
  /** Optional intensity multiplier (e.g. 0.45 for whole-viewport frame tremor vs 1.0 for battle diorama) */
  intensity?: number;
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
  word_hit: {
    kickX: 4.8,
    kickY: -1.4,
    shakeAmpX: 3.4,
    shakeAmpY: 2.0,
    zoomPunch: 0.011,
    rotDeg: 0.22,
    freqX: 62,
    freqY: 52,
    damping: 14.2,
    hitStopMs: 16,
    durationMs: 260,
  },
  word_heavy: {
    kickX: 7.4,
    kickY: 2.2,
    shakeAmpX: 5.8,
    shakeAmpY: 3.4,
    zoomPunch: 0.018,
    rotDeg: 0.36,
    freqX: 58,
    freqY: 48,
    damping: 11.4,
    hitStopMs: 24,
    durationMs: 360,
  },
  word_weak: {
    kickX: 8.6,
    kickY: -2.4,
    shakeAmpX: 6.8,
    shakeAmpY: 4.2,
    zoomPunch: 0.022,
    rotDeg: 0.44,
    freqX: 56,
    freqY: 48,
    damping: 10.2,
    hitStopMs: 28,
    durationMs: 420,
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
  cutin_lock: {
    kickX: -5.5,
    kickY: -3.0,
    shakeAmpX: 4.2,
    shakeAmpY: 3.0,
    zoomPunch: 0.026,
    rotDeg: -0.45,
    freqX: 58,
    freqY: 49,
    damping: 11.0,
    hitStopMs: 24,
    durationMs: 290,
  },
  ultimate: {
    kickX: 13.5,
    kickY: 7.5,
    shakeAmpX: 12.5,
    shakeAmpY: 9.0,
    zoomPunch: 0.048,
    rotDeg: 0.82,
    freqX: 46,
    freqY: 38,
    damping: 5.8,
    hitStopMs: 56,
    durationMs: 820,
  },
  // Warrior — 誓約劍氣斬: Massive horizontal cleave kick + heavy seismic slam
  ultimate_warrior: {
    kickX: 16.5,
    kickY: 8.0,
    shakeAmpX: 14.5,
    shakeAmpY: 9.5,
    zoomPunch: 0.056,
    rotDeg: 1.05,
    freqX: 42,
    freqY: 34,
    damping: 5.2,
    hitStopMs: 64,
    durationMs: 880,
  },
  // Scholar — 真理隕星: Colossal downward meteor sky-slam + deep ground quake
  ultimate_scholar: {
    kickX: 7.0,
    kickY: 16.5,
    shakeAmpX: 10.5,
    shakeAmpY: 14.5,
    zoomPunch: 0.054,
    rotDeg: -0.78,
    freqX: 32,
    freqY: 26,
    damping: 4.9,
    hitStopMs: 62,
    durationMs: 940,
  },
  // Cleric — 遙遠的聖城: Majestic cathedral bell swell + radiant resonant shudder
  ultimate_cleric: {
    kickX: 4.5,
    kickY: -10.5,
    shakeAmpX: 7.5,
    shakeAmpY: 9.5,
    zoomPunch: 0.046,
    rotDeg: 0.42,
    freqX: 30,
    freqY: 24,
    damping: 4.6,
    hitStopMs: 48,
    durationMs: 920,
  },
  // Hunter — 星雨五連箭: Crisp high-velocity piercing sniper snap + rapid tremor
  ultimate_hunter: {
    kickX: 14.5,
    kickY: 4.5,
    shakeAmpX: 11.5,
    shakeAmpY: 7.2,
    zoomPunch: 0.044,
    rotDeg: 0.72,
    freqX: 64,
    freqY: 54,
    damping: 6.4,
    hitStopMs: 42,
    durationMs: 740,
  },
  // Thief — 幻影四連斬: Razor-sharp dimensional whip-snap with fierce rotational slash twist
  ultimate_thief: {
    kickX: 15.0,
    kickY: -6.5,
    shakeAmpX: 13.5,
    shakeAmpY: 10.0,
    zoomPunch: 0.052,
    rotDeg: -1.15,
    freqX: 68,
    freqY: 58,
    damping: 6.2,
    hitStopMs: 46,
    durationMs: 780,
  },
  // Bard — 歌唱永不停: Sweeping harmonic bass-wave ripple + joyful crescendo punch
  ultimate_bard: {
    kickX: 11.0,
    kickY: -7.5,
    shakeAmpX: 10.0,
    shakeAmpY: 10.5,
    zoomPunch: 0.048,
    rotDeg: 0.68,
    freqX: 36,
    freqY: 31,
    damping: 5.0,
    hitStopMs: 44,
    durationMs: 880,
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
    kickX: 6.2,
    kickY: 2.6,
    shakeAmpX: 5.4,
    shakeAmpY: 3.8,
    zoomPunch: 0.018,
    rotDeg: 0.34,
    freqX: 64,
    freqY: 55,
    damping: 12.8,
    hitStopMs: 0,
    durationMs: 280,
  },
  finisher: {
    kickX: 16.0,
    kickY: 9.0,
    shakeAmpX: 14.0,
    shakeAmpY: 11.0,
    zoomPunch: 0.075,
    rotDeg: 1.1,
    freqX: 34,
    freqY: 28,
    damping: 3.6,
    hitStopMs: 115,
    durationMs: 1150,
  },
};

interface ActiveImpulse {
  spec: ImpulseSpec;
  dirSign: number;
  intensity: number;
  phaseOffset: number;
  startMs: number;
}

export function getUltimateCameraKind(
  jobId?: 'warrior' | 'scholar' | 'cleric' | 'hunter' | 'thief' | 'bard',
): CameraImpulseKind {
  switch (jobId) {
    case 'warrior':
      return 'ultimate_warrior';
    case 'scholar':
      return 'ultimate_scholar';
    case 'cleric':
      return 'ultimate_cleric';
    case 'hunter':
      return 'ultimate_hunter';
    case 'thief':
      return 'ultimate_thief';
    case 'bard':
      return 'ultimate_bard';
    default:
      return 'ultimate';
  }
}

/**
 * Triggers short tactile vibration on supported mobile/touch hardware while
 * gracefully no-oping on desktop browsers or when prefers-reduced-motion is set.
 */
export function triggerHaptic(pattern: number | number[]): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  if (typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore blocked vibration calls outside user-gesture contexts
  }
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

  trigger({ kind, direction = 'right', intensity = 1 }: CameraImpulseOptions): void {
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
      intensity: Math.max(0.1, Math.min(1.5, intensity)),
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

      const { spec, dirSign, intensity, phaseOffset } = imp;

      if (elapsedMs < spec.hitStopMs) {
        // Crisp hit-stop compression frame: holds peak directional impact & micro-zoom
        const holdRatio = 0.75 + 0.25 * (elapsedMs / Math.max(1, spec.hitStopMs));
        totalX += spec.kickX * dirSign * holdRatio * intensity;
        totalY += spec.kickY * holdRatio * intensity;
        totalZoom += spec.zoomPunch * holdRatio * intensity;
        totalRot += spec.rotDeg * dirSign * holdRatio * intensity;
        continue;
      }

      const t = (elapsedMs - spec.hitStopMs) / 1000;
      const decay = Math.exp(-spec.damping * t);
      const fastKickDecay = Math.exp(-(spec.damping * 1.65) * t);
      const zoomDecay = Math.exp(-(spec.damping * 0.85) * t);

      const oscX = Math.cos(spec.freqX * t + phaseOffset);
      const oscY = Math.sin(spec.freqY * t + phaseOffset * 1.3);

      totalX += (spec.kickX * fastKickDecay + spec.shakeAmpX * oscX * decay) * dirSign * intensity;
      totalY += (spec.kickY * fastKickDecay + spec.shakeAmpY * oscY * decay) * intensity;
      totalZoom += spec.zoomPunch * zoomDecay * intensity;
      totalRot += spec.rotDeg * dirSign * Math.cos(spec.freqX * 0.55 * t) * decay * intensity;
    }

    this.impulses = remaining;

    if (remaining.length === 0) {
      el.style.transform = '';
      this.rafId = null;
      return;
    }

    // Smooth soft-clamp so overlapping multiplayer ultimates never clip outside viewport bounds
    const clampedX = Math.max(-20, Math.min(20, totalX));
    const clampedY = Math.max(-17, Math.min(17, totalY));
    const clampedZoom = Math.min(0.082, Math.max(0, totalZoom));
    const clampedRot = Math.max(-1.25, Math.min(1.25, totalRot));

    el.style.transform = `translate3d(${clampedX.toFixed(2)}px, ${clampedY.toFixed(2)}px, 0) scale(${(1 + clampedZoom).toFixed(4)}) rotate(${clampedRot.toFixed(3)}deg)`;
    this.rafId = window.requestAnimationFrame(this.step);
  };
}
