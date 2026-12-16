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

  private noiseBurst(
    duration: number,
    gainPeak = 0.12,
    delay = 0,
    filterType: BiquadFilterType = 'bandpass',
    startFreq = 1200,
    endFreq = 260,
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, endFreq), now + duration);
    filter.Q.setValueAtTime(1.1, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playSkillCharge(opts: { isUltimate?: boolean; isBoss?: boolean; isSupport?: boolean }) {
    const { isUltimate = false, isBoss = false, isSupport = false } = opts;
    if (isBoss) {
      // Menacing dark low-end swell before Boss strikes
      this.tone(isUltimate ? 110 : 130, isUltimate ? 0.28 : 0.18, 'sawtooth', isUltimate ? 0.13 : 0.09, 0, isUltimate ? 58 : 78);
      this.tone(isUltimate ? 165 : 195, isUltimate ? 0.26 : 0.16, 'triangle', 0.08, 0.03, isUltimate ? 245 : 220);
      this.noiseBurst(isUltimate ? 0.24 : 0.14, isUltimate ? 0.08 : 0.05, 0, 'lowpass', 320, 920);
      return;
    }
    if (isSupport) {
      this.tone(392, isUltimate ? 0.26 : 0.16, 'sine', 0.08, 0, 587.33);
      this.tone(587.33, isUltimate ? 0.28 : 0.18, 'triangle', 0.08, 0.04, isUltimate ? 1046.5 : 880);
      return;
    }
    if (isUltimate) {
      // Dramatic golden rising aura hum + harmonic chime
      this.tone(196, 0.26, 'sawtooth', 0.1, 0, 523.25);
      this.tone(392, 0.24, 'triangle', 0.1, 0.04, 1046.5);
      this.tone(110, 0.26, 'sine', 0.14, 0, 146.83);
      this.noiseBurst(0.22, 0.07, 0.02, 'bandpass', 600, 2400);
    } else {
      // Crisp skill wind-up shimmer
      this.tone(293.66, 0.15, 'triangle', 0.08, 0, 587.33);
      this.tone(440, 0.14, 'sine', 0.07, 0.03, 783.99);
    }
  }

  public playSkillImpact(opts: {
    isUltimate?: boolean;
    isBoss?: boolean;
    isCrit?: boolean;
    isAoe?: boolean;
    isSupport?: boolean;
    hitCount?: number;
  }) {
    const {
      isUltimate = false,
      isBoss = false,
      isCrit = false,
      isAoe = false,
      isSupport = false,
      hitCount = 1,
    } = opts;

    if (isSupport) {
      const notes = isUltimate ? [392, 523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99, 1046.5];
      // Warm low foundation resonance + radiant chord bloom
      this.tone(130.81, isUltimate ? 0.45 : 0.26, 'sine', isUltimate ? 0.14 : 0.09, 0, 196);
      notes.forEach((n, i) => {
        this.tone(n, isUltimate ? 0.28 : 0.19, 'triangle', isUltimate ? 0.11 : 0.09, i * 0.055);
      });
      return;
    }

    if (isBoss) {
      const heavy = isUltimate || isAoe;
      // Heavy sub-bass slam + roaring crunch
      this.tone(heavy ? 92 : 108, heavy ? 0.42 : 0.28, 'sine', heavy ? 0.24 : 0.18, 0, 28);
      this.tone(heavy ? 155 : 180, heavy ? 0.3 : 0.2, 'sawtooth', heavy ? 0.15 : 0.12, 0, 44);
      this.noiseBurst(heavy ? 0.34 : 0.22, heavy ? 0.18 : 0.13, 0, 'lowpass', heavy ? 1100 : 900, 140);
      if (heavy) {
        // Secondary aftershock rumble
        this.tone(72, 0.36, 'sine', 0.16, 0.12, 30);
        this.noiseBurst(0.24, 0.11, 0.1, 'bandpass', 620, 180);
      }
      return;
    }

    const hits = Math.max(1, Math.min(5, hitCount));
    if (hits > 1) {
      // Staggered multi-hit rapid combo impacts + heavy finisher thud
      for (let i = 0; i < hits; i += 1) {
        const isLast = i === hits - 1;
        const d = i * 0.09;
        this.tone(isLast ? 115 : 155, isLast ? 0.28 : 0.12, 'sine', isLast ? 0.2 : 0.12, d, isLast ? 34 : 58);
        this.tone(isLast ? 240 : 320 + i * 55, isLast ? 0.18 : 0.09, 'sawtooth', isLast ? 0.13 : 0.09, d, 72);
        this.noiseBurst(isLast ? 0.22 : 0.1, isLast ? 0.15 : 0.09, d, 'bandpass', 1800, 320);
      }
      if (isUltimate || isCrit) {
        const endDelay = (hits - 1) * 0.09 + 0.03;
        this.tone(880, 0.16, 'triangle', 0.1, endDelay, 1318.51);
      }
      return;
    }

    if (isUltimate) {
      // Massive sub-bass boom + bright heroic cleave + shockwave crackle
      this.tone(100, 0.44, 'sine', 0.24, 0, 28);
      this.tone(210, 0.28, 'sawtooth', 0.16, 0, 52);
      this.noiseBurst(0.34, 0.18, 0, 'bandpass', 1650, 210);
      this.tone(659.25, 0.15, 'square', 0.09, 0.04, 987.77);
      this.tone(1046.5, 0.26, 'triangle', 0.11, 0.09, 1318.51);
      // Aftershock low boom
      this.tone(76, 0.34, 'sine', 0.15, 0.12, 32);
    } else {
      // Punchy mid-tier skill thud (clearly heavier than basic word hit)
      this.tone(118, 0.24, 'sine', 0.19, 0, 38);
      this.tone(215, 0.17, 'sawtooth', 0.13, 0, 62);
      this.noiseBurst(0.2, 0.13, 0, 'bandpass', 1450, 260);
      if (isCrit) {
        this.tone(880, 0.14, 'square', 0.08, 0.03, 1174.66);
      }
    }
  }

  public playLambRescue() {
    // Gentle pastoral harp-like arpeggio + joyful high sparkle chime
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
    const offsets = [0, 0.07, 0.14, 0.22, 0.3, 0.39];
    notes.forEach((n, i) => {
      this.tone(n, i >= 4 ? 0.36 : 0.16, 'triangle', 0.11, offsets[i]);
    });
    this.tone(1567.98, 0.38, 'sine', 0.07, 0.44);
  }

  /**
   * Warm filtered orchestral voice helper for lush string / brass / choir swells.
   */
  private symphonyVoice(opts: {
    freq: number;
    duration: number;
    delay?: number;
    type?: OscillatorType;
    detuneCents?: number;
    gainPeak?: number;
    attack?: number;
    filterStartHz?: number;
    filterPeakHz?: number;
    filterEndHz?: number;
  }) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const {
      freq,
      duration,
      delay = 0,
      type = 'sawtooth',
      detuneCents = 0,
      gainPeak = 0.06,
      attack = 0.12,
      filterStartHz = 650,
      filterPeakHz = 2200,
      filterEndHz = 900,
    } = opts;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (detuneCents !== 0) {
      osc.detune.setValueAtTime(detuneCents, now);
    }

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(0.9, now);
    filter.frequency.setValueAtTime(filterStartHz, now);
    filter.frequency.linearRampToValueAtTime(filterPeakHz, now + Math.min(attack * 1.4, duration * 0.45));
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, filterEndHz), now + duration);

    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(attack, duration * 0.45));
    gain.gain.setValueAtTime(gainPeak * 0.88, now + Math.max(attack, duration * 0.52));
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  /**
   * Sacred Symphony (神聖交響樂):
   * Played when the player lands a verified Chinese Union Version Bible word (e.g. 「聖經」「哈利路亞」).
   * Layers cathedral organ/strings D-major bloom + celestial harp arpeggio + heroic brass motif + shimmering bell halo.
   */
  public playBibleSymphony() {
    const ctx = this.getCtx();
    if (!ctx) return;

    // 1. Warm Cathedral Organ & Strings Foundation (D Major: D3, A3, D4, F#4, A4)
    const padNotes = [
      { freq: 146.83, gain: 0.085, detune: -4 }, // D3 bass cello/organ pedal
      { freq: 220.0, gain: 0.06, detune: 5 },    // A3
      { freq: 293.66, gain: 0.062, detune: -6 }, // D4
      { freq: 369.99, gain: 0.058, detune: 6 },  // F#4
      { freq: 440.0, gain: 0.055, detune: -5 },  // A4
      { freq: 587.33, gain: 0.045, detune: 7 },  // D5 angelic choir top
    ];
    for (const p of padNotes) {
      this.symphonyVoice({
        freq: p.freq,
        duration: 1.32,
        delay: 0.02,
        type: 'sawtooth',
        detuneCents: p.detune,
        gainPeak: p.gain,
        attack: 0.16,
        filterStartHz: 520,
        filterPeakHz: 2450,
        filterEndHz: 780,
      });
      this.symphonyVoice({
        freq: p.freq,
        duration: 1.36,
        delay: 0.02,
        type: 'triangle',
        detuneCents: -p.detune,
        gainPeak: p.gain * 0.72,
        attack: 0.14,
        filterStartHz: 900,
        filterPeakHz: 2800,
        filterEndHz: 1100,
      });
    }

    // 2. Radiant Celestial Harp Arpeggio sweeping heavenward (D4 -> D6)
    const harpScale = [293.66, 369.99, 440.0, 587.33, 659.25, 739.99, 880.0, 1174.66];
    harpScale.forEach((freq, idx) => {
      const delay = idx * 0.044;
      this.tone(freq, 0.42, 'triangle', 0.082, delay);
      this.tone(freq * 2, 0.24, 'sine', 0.028, delay + 0.008);
    });

    // 3. Triumphant Sacred Brass Fanfare Motif (A4 -> D5 -> F#5 -> A5)
    const brassMotif = [
      { freq: 440.0, delay: 0.08, dur: 0.22, gain: 0.062 },
      { freq: 587.33, delay: 0.22, dur: 0.24, gain: 0.068 },
      { freq: 739.99, delay: 0.36, dur: 0.28, gain: 0.072 },
      { freq: 880.0, delay: 0.5, dur: 0.78, gain: 0.078 },
    ];
    for (const b of brassMotif) {
      this.symphonyVoice({
        freq: b.freq,
        duration: b.dur,
        delay: b.delay,
        type: 'sawtooth',
        detuneCents: 3,
        gainPeak: b.gain,
        attack: 0.055,
        filterStartHz: 950,
        filterPeakHz: 3200,
        filterEndHz: 1450,
      });
    }

    // 4. Shimmering Cathedral Bell Chime Halo on resolution (D6 + A6 + F#6)
    this.tone(1174.66, 0.85, 'sine', 0.065, 0.48);
    this.tone(1179.5, 0.82, 'sine', 0.04, 0.49);
    this.tone(1479.98, 0.72, 'sine', 0.042, 0.54);
    this.tone(1760.0, 0.78, 'sine', 0.045, 0.58);
  }
}

export const sound = new RetroSoundEngine();
