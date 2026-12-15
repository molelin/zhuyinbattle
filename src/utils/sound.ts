// Web Audio API 16-bit JRPG synthesized sound effects (zero external audio dependencies)

class RetroSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean) {
    this.muted = val;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.12,
    delay = 0,
    endFreq?: number,
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playCursor() {
    this.tone(660, 0.055, 'triangle', 0.07);
  }

  public playTileSelect(stepIndex = 0) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const freq = scale[stepIndex % scale.length];
    this.tone(freq, 0.09, 'triangle', 0.1);
  }

  public playTileUndo() {
    this.tone(392, 0.07, 'sine', 0.07, 0, 290);
  }

  public playWordMatched() {
    this.tone(587.33, 0.09, 'triangle', 0.1, 0);
    this.tone(880, 0.14, 'triangle', 0.11, 0.06);
  }

  public playConfirm() {
    this.playWordMatched();
  }

  public playError() {
    this.tone(240, 0.09, 'sawtooth', 0.07, 0, 160);
    this.tone(175, 0.12, 'sawtooth', 0.07, 0.07, 130);
  }

  public playBoost(level: number) {
    const base = 440 + level * 110;
    this.tone(base, 0.12, 'sawtooth', 0.07, 0, base * 1.25);
    this.tone(base * 1.5, 0.16, 'triangle', 0.09, 0.05);
  }

  public playAttackHit(isWeak = false) {
    this.tone(180, 0.13, 'sawtooth', 0.14, 0, 62);
    if (isWeak) {
      this.tone(740, 0.11, 'square', 0.08, 0.04);
      this.tone(1108.73, 0.16, 'triangle', 0.1, 0.09);
    }
  }

  public playHit(isWeak = false) {
    this.playAttackHit(isWeak);
  }

  public playBreakShatter() {
    this.tone(220, 0.24, 'sawtooth', 0.16, 0, 55);
    this.tone(880, 0.1, 'square', 0.1, 0.03, 1320);
    this.tone(1174.66, 0.14, 'triangle', 0.12, 0.09);
    this.tone(1760, 0.26, 'triangle', 0.11, 0.15);
  }

  public playBreak() {
    this.playBreakShatter();
  }

  public playHeal() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone(n, 0.18, 'sine', 0.09, i * 0.065);
    });
  }

  public playVictory() {
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    const times = [0, 0.11, 0.22, 0.34, 0.5, 0.62];
    fanfare.forEach((n, i) => {
      this.tone(n, i === fanfare.length - 1 ? 0.45 : 0.14, 'triangle', 0.12, times[i]);
    });
  }

  public playDefeat() {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((n, i) => {
      this.tone(n, 0.28, 'sawtooth', 0.07, i * 0.18);
    });
  }

  public playAchievement() {
    const chime = [587.33, 739.99, 880, 1174.66];
    const offsets = [0, 0.08, 0.16, 0.25];
    chime.forEach((n, i) => {
      this.tone(n, i === chime.length - 1 ? 0.36 : 0.14, 'triangle', 0.11, offsets[i]);
    });
    this.tone(1760, 0.28, 'sine', 0.06, 0.27);
  }

  public playMaxEnergy() {
    const notes = [659.25, 880, 1046.5, 1318.51];
    notes.forEach((n, i) => {
      this.tone(n, i === notes.length - 1 ? 0.32 : 0.12, 'triangle', 0.1, i * 0.055);
    });
    this.tone(1975.53, 0.28, 'sine', 0.06, 0.18);
  }
}

export const sound = new RetroSoundEngine();
