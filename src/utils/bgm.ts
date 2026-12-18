// Procedural 16-bit / 32-bit HD-2D JRPG Dynamic BGM Engine (Web Audio API)
// Zero external audio assets required; supports smooth crossfades, Phase 2 escalation,
// BREAK burst harmonics, and low-pass pause ducking.

export type BgmTrackId =
  | 'title'
  | 'ancient_forest'
  | 'ember_ruins'
  | 'astral_sanctum'
  | 'babel_abyss'
  | 'pvp'
  | 'victory'
  | 'defeat';

export type BgmIntensity = 'normal' | 'phase2' | 'break' | 'climax';

interface NoteStep {
  /** MIDI note number (e.g. 60 = C4) or null for rest */
  midi: number | null;
  /** Duration in 16th-note steps (default 1) */
  len?: number;
  /** Velocity 0..1 */
  vel?: number;
}

interface ChordStep {
  midis: number[];
  len: number;
  vel?: number;
}

interface TrackComposition {
  id: BgmTrackId;
  label: string;
  bpm: number;
  /** Total steps in 16th notes (typically 64 = 4 bars, or 128 = 8 bars) */
  lengthSteps: number;
  leadInstrument: 'flute' | 'brass' | 'bell';
  arpInstrument: 'harp' | 'bell';
  /** Map of step index (0..lengthSteps-1) -> NoteStep */
  lead: Record<number, NoteStep>;
  /** Counter-melody / harmony voice (plays strongly in Phase 2 / BREAK or lush sections) */
  harmony: Record<number, NoteStep>;
  /** Arpeggio ostinato */
  arp: Record<number, NoteStep>;
  /** Bassline */
  bass: Record<number, NoteStep>;
  /** Sustained warm string pads */
  chords: Record<number, ChordStep>;
  /** Drum pattern per 16-step bar: 'K' kick, 'S' snare, 'H' hat, 'T' timpani */
  drums: {
    base: Record<number, ('K' | 'S' | 'H' | 'T')[]>;
    intense?: Record<number, ('K' | 'S' | 'H' | 'T')[]>;
  };
}

const BGM_STORAGE_KEY = 'zhuyin_travelers_bgm_enabled_v1';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Helper to turn concise [step, midi, len?, vel?] tuples into a sparse map */
function seq(entries: Array<[number, number, number?, number?]>): Record<number, NoteStep> {
  const map: Record<number, NoteStep> = {};
  for (const [step, midi, len = 2, vel = 0.85] of entries) {
    map[step] = { midi, len, vel };
  }
  return map;
}

/** Helper to generate flowing 16th-note harp/bell arpeggios across chord progressions */
function buildArpPattern(
  bars: Array<{ startStep: number; notes: number[]; stride?: number; vel?: number }>,
): Record<number, NoteStep> {
  const map: Record<number, NoteStep> = {};
  for (const bar of bars) {
    const stride = bar.stride ?? 2;
    const vel = bar.vel ?? 0.48;
    const count = Math.floor(16 / stride);
    for (let i = 0; i < count; i += 1) {
      const note = bar.notes[i % bar.notes.length];
      map[bar.startStep + i * stride] = { midi: note, len: Math.max(2, stride + 1), vel };
    }
  }
  return map;
}

// ============================================================================
// HAND-COMPOSED HD-2D JRPG SOUNDTRACKS (64–128 step loops = 4–8 full bars)
// ============================================================================

const TRACKS: Record<BgmTrackId, TrackComposition> = {
  // 1. Title & Tavern Setup — Warm Octopath-inspired D Major / B Minor Acoustic Fantasy (96 BPM)
  title: {
    id: 'title',
    label: '微光山谷・旅人序曲',
    bpm: 96,
    lengthSteps: 128,
    leadInstrument: 'flute',
    arpInstrument: 'harp',
    lead: seq([
      // Bar 1 (Dmaj)
      [0, 74, 4, 0.85], [4, 78, 2, 0.8], [6, 81, 4, 0.92], [10, 79, 2, 0.78], [12, 78, 4, 0.84],
      // Bar 2 (Bm7)
      [16, 74, 4, 0.82], [20, 71, 2, 0.76], [22, 74, 4, 0.86], [26, 73, 2, 0.75], [28, 71, 4, 0.8],
      // Bar 3 (Gmaj7)
      [32, 67, 4, 0.8], [36, 71, 2, 0.8], [38, 74, 4, 0.88], [42, 78, 2, 0.82], [44, 76, 4, 0.84],
      // Bar 4 (A7sus4 -> A)
      [48, 76, 6, 0.84], [54, 74, 2, 0.78], [56, 73, 4, 0.8], [60, 69, 4, 0.74],
      // Bar 5 (Dmaj - soaring B phrase)
      [64, 78, 4, 0.88], [68, 81, 2, 0.86], [70, 86, 6, 0.95], [76, 85, 2, 0.84], [78, 81, 2, 0.82],
      // Bar 6 (F#m7)
      [80, 81, 4, 0.88], [84, 78, 2, 0.82], [86, 76, 4, 0.84], [90, 74, 2, 0.78], [92, 73, 4, 0.8],
      // Bar 7 (Gmaj7 -> Em7)
      [96, 71, 4, 0.84], [100, 74, 2, 0.82], [102, 79, 4, 0.9], [106, 78, 2, 0.82], [108, 76, 4, 0.84],
      // Bar 8 (A -> D resolution lead-in)
      [112, 74, 4, 0.84], [116, 73, 4, 0.82], [120, 76, 4, 0.86], [124, 73, 4, 0.76],
    ]),
    harmony: seq([
      [0, 69, 4, 0.45], [6, 74, 4, 0.5], [16, 66, 4, 0.45], [22, 71, 4, 0.48],
      [32, 62, 4, 0.45], [38, 67, 4, 0.48], [48, 69, 6, 0.48], [56, 64, 4, 0.45],
      [64, 74, 4, 0.52], [70, 78, 6, 0.56], [80, 73, 4, 0.5], [86, 69, 4, 0.48],
      [96, 67, 4, 0.5], [102, 71, 4, 0.52], [112, 69, 4, 0.5], [120, 69, 4, 0.48],
    ]),
    arp: buildArpPattern([
      { startStep: 0, notes: [50, 57, 62, 66, 69, 66, 62, 57], stride: 2 },
      { startStep: 16, notes: [47, 54, 59, 62, 66, 62, 59, 54], stride: 2 },
      { startStep: 32, notes: [43, 50, 55, 59, 62, 59, 55, 50], stride: 2 },
      { startStep: 48, notes: [45, 52, 57, 61, 64, 61, 57, 52], stride: 2 },
      { startStep: 64, notes: [50, 57, 62, 66, 69, 66, 62, 57], stride: 2 },
      { startStep: 80, notes: [42, 49, 54, 57, 61, 57, 54, 49], stride: 2 },
      { startStep: 96, notes: [43, 50, 55, 59, 64, 59, 55, 50], stride: 2 },
      { startStep: 112, notes: [45, 52, 57, 61, 64, 61, 57, 52], stride: 2 },
    ]),
    bass: seq([
      [0, 38, 8, 0.72], [8, 45, 8, 0.62],
      [16, 35, 8, 0.72], [24, 42, 8, 0.62],
      [32, 43, 8, 0.72], [40, 38, 8, 0.62],
      [48, 45, 8, 0.72], [56, 40, 8, 0.65],
      [64, 38, 8, 0.74], [72, 45, 8, 0.64],
      [80, 42, 8, 0.72], [88, 37, 8, 0.62],
      [96, 43, 8, 0.74], [104, 40, 8, 0.65],
      [112, 45, 12, 0.74], [124, 45, 4, 0.6],
    ]),
    chords: {
      0: { midis: [50, 57, 62, 66], len: 15, vel: 0.34 },
      16: { midis: [47, 54, 59, 62], len: 15, vel: 0.34 },
      32: { midis: [43, 50, 55, 59], len: 15, vel: 0.34 },
      48: { midis: [45, 52, 57, 61], len: 15, vel: 0.34 },
      64: { midis: [50, 57, 62, 66], len: 15, vel: 0.38 },
      80: { midis: [42, 49, 54, 57], len: 15, vel: 0.36 },
      96: { midis: [43, 50, 55, 59], len: 15, vel: 0.38 },
      112: { midis: [45, 52, 57, 61], len: 15, vel: 0.38 },
    },
    drums: {
      base: {
        0: ['K'],
        6: ['H'],
        8: ['H'],
        12: ['H'],
      },
    },
  },

  // 2. Chapter 1: Ancient Forest — E Dorian Mystical Heroic Boss Theme (134 BPM)
  ancient_forest: {
    id: 'ancient_forest',
    label: '幽暗古林・樹王試煉',
    bpm: 134,
    lengthSteps: 128,
    leadInstrument: 'flute',
    arpInstrument: 'harp',
    lead: seq([
      // Bar 1 (Em)
      [0, 76, 3, 0.9], [3, 79, 3, 0.85], [6, 83, 4, 0.94], [10, 81, 2, 0.82], [12, 79, 2, 0.84], [14, 78, 2, 0.8],
      // Bar 2 (D)
      [16, 74, 4, 0.86], [20, 78, 2, 0.82], [22, 81, 4, 0.9], [26, 79, 2, 0.8], [28, 78, 4, 0.84],
      // Bar 3 (C)
      [32, 72, 3, 0.84], [35, 76, 3, 0.85], [38, 79, 4, 0.9], [42, 78, 2, 0.82], [44, 76, 2, 0.82], [46, 74, 2, 0.8],
      // Bar 4 (Bm -> B7)
      [48, 71, 6, 0.86], [54, 74, 2, 0.8], [56, 78, 4, 0.88], [60, 75, 4, 0.84],
      // Bar 5 (Em high heroic climb)
      [64, 76, 2, 0.9], [66, 79, 2, 0.88], [68, 83, 4, 0.96], [72, 86, 4, 0.98], [76, 85, 2, 0.86], [78, 83, 2, 0.88],
      // Bar 6 (G -> D/F#)
      [80, 79, 4, 0.9], [84, 83, 2, 0.86], [86, 81, 4, 0.92], [90, 78, 2, 0.82], [92, 74, 4, 0.84],
      // Bar 7 (Am7 -> C)
      [96, 76, 3, 0.88], [99, 79, 3, 0.88], [102, 81, 4, 0.94], [106, 79, 2, 0.84], [108, 76, 4, 0.86],
      // Bar 8 (B7 turnaround)
      [112, 78, 4, 0.9], [116, 75, 4, 0.88], [120, 78, 4, 0.92], [124, 83, 4, 0.94],
    ]),
    harmony: seq([
      [0, 71, 3, 0.55], [6, 76, 4, 0.6], [16, 69, 4, 0.55], [22, 74, 4, 0.58],
      [32, 67, 3, 0.55], [38, 72, 4, 0.58], [48, 66, 6, 0.55], [56, 71, 4, 0.58],
      [64, 71, 2, 0.6], [68, 76, 4, 0.64], [72, 79, 4, 0.66], [80, 74, 4, 0.6],
      [86, 74, 4, 0.6], [96, 72, 3, 0.6], [102, 76, 4, 0.64], [112, 71, 4, 0.62], [120, 75, 4, 0.64],
    ]),
    arp: buildArpPattern([
      { startStep: 0, notes: [52, 59, 64, 67, 71, 67, 64, 59], stride: 2, vel: 0.45 },
      { startStep: 16, notes: [50, 57, 62, 66, 69, 66, 62, 57], stride: 2, vel: 0.45 },
      { startStep: 32, notes: [48, 55, 60, 64, 67, 64, 60, 55], stride: 2, vel: 0.45 },
      { startStep: 48, notes: [47, 54, 59, 63, 66, 63, 59, 54], stride: 2, vel: 0.45 },
      { startStep: 64, notes: [52, 59, 64, 67, 71, 67, 64, 59], stride: 2, vel: 0.5 },
      { startStep: 80, notes: [55, 59, 62, 67, 66, 62, 57, 54], stride: 2, vel: 0.48 },
      { startStep: 96, notes: [45, 52, 57, 60, 64, 60, 55, 52], stride: 2, vel: 0.48 },
      { startStep: 112, notes: [47, 54, 59, 63, 66, 63, 59, 54], stride: 2, vel: 0.5 },
    ]),
    bass: seq([
      [0, 40, 3, 0.85], [4, 40, 2, 0.7], [6, 47, 2, 0.78], [8, 40, 3, 0.82], [12, 43, 2, 0.75], [14, 42, 2, 0.75],
      [16, 38, 3, 0.85], [20, 38, 2, 0.7], [22, 45, 2, 0.78], [24, 38, 3, 0.82], [28, 42, 4, 0.76],
      [32, 36, 3, 0.85], [36, 36, 2, 0.7], [38, 43, 2, 0.78], [40, 36, 3, 0.82], [44, 40, 4, 0.76],
      [48, 35, 3, 0.85], [52, 35, 2, 0.72], [54, 42, 2, 0.8], [56, 35, 4, 0.84], [60, 39, 4, 0.8],
      [64, 40, 3, 0.88], [68, 40, 2, 0.75], [70, 47, 2, 0.82], [72, 40, 3, 0.85], [76, 43, 4, 0.8],
      [80, 43, 4, 0.85], [84, 43, 4, 0.78], [88, 42, 4, 0.84], [92, 38, 4, 0.8],
      [96, 45, 3, 0.86], [100, 45, 2, 0.75], [102, 40, 2, 0.8], [104, 36, 4, 0.84], [108, 43, 4, 0.8],
      [112, 35, 4, 0.88], [116, 42, 4, 0.84], [120, 35, 4, 0.88], [124, 39, 4, 0.86],
    ]),
    chords: {
      0: { midis: [52, 55, 59, 64], len: 14, vel: 0.34 },
      16: { midis: [50, 54, 57, 62], len: 14, vel: 0.34 },
      32: { midis: [48, 52, 55, 60], len: 14, vel: 0.34 },
      48: { midis: [47, 51, 54, 59], len: 14, vel: 0.36 },
      64: { midis: [52, 55, 59, 64], len: 14, vel: 0.38 },
      80: { midis: [50, 55, 59, 62], len: 14, vel: 0.36 },
      96: { midis: [48, 52, 57, 60], len: 14, vel: 0.36 },
      112: { midis: [47, 51, 54, 59], len: 14, vel: 0.4 },
    },
    drums: {
      base: {
        0: ['K', 'H'],
        2: ['H'],
        4: ['S', 'H'],
        6: ['H'],
        8: ['K', 'H'],
        10: ['K', 'H'],
        12: ['S', 'H'],
        14: ['H'],
      },
      intense: {
        0: ['K', 'T', 'H'],
        2: ['H'],
        3: ['K'],
        4: ['S', 'H'],
        6: ['H', 'T'],
        8: ['K', 'H'],
        10: ['K', 'H'],
        12: ['S', 'T', 'H'],
        14: ['S', 'H'],
        15: ['H'],
      },
    },
  },

  // 3. Chapter 2: Ember Ruins — D Phrygian / D Minor Fiery Dragon Boss Theme (144 BPM)
  ember_ruins: {
    id: 'ember_ruins',
    label: '灰燼遺跡・熾焰龍息',
    bpm: 144,
    lengthSteps: 128,
    leadInstrument: 'brass',
    arpInstrument: 'harp',
    lead: seq([
      // Bar 1 (Dm dramatic opening)
      [0, 74, 3, 0.94], [3, 75, 3, 0.9], [6, 77, 4, 0.96], [10, 74, 2, 0.86], [12, 81, 4, 0.98],
      // Bar 2 (Bb -> C)
      [16, 79, 4, 0.92], [20, 77, 2, 0.86], [22, 75, 2, 0.84], [24, 74, 4, 0.88], [28, 72, 4, 0.86],
      // Bar 3 (Gm -> A7)
      [32, 70, 3, 0.88], [35, 74, 3, 0.9], [38, 77, 4, 0.94], [42, 76, 2, 0.86], [44, 73, 4, 0.9],
      // Bar 4 (Dm sharp stabs)
      [48, 74, 6, 0.92], [54, 69, 2, 0.82], [56, 73, 4, 0.9], [60, 76, 4, 0.92],
      // Bar 5 (Dm fierce climb)
      [64, 77, 3, 0.94], [67, 81, 3, 0.96], [70, 86, 6, 1.0], [76, 84, 2, 0.9], [78, 82, 2, 0.9],
      // Bar 6 (Bb -> C heroic clash)
      [80, 81, 4, 0.94], [84, 79, 2, 0.88], [86, 77, 4, 0.92], [90, 79, 2, 0.88], [92, 81, 4, 0.94],
      // Bar 7 (Eb Phrygian tension!)
      [96, 82, 4, 0.96], [100, 79, 2, 0.88], [102, 75, 4, 0.92], [106, 77, 2, 0.88], [108, 79, 4, 0.92],
      // Bar 8 (A7 fiery climax)
      [112, 81, 4, 0.96], [116, 76, 4, 0.9], [120, 79, 2, 0.92], [122, 77, 2, 0.9], [124, 76, 2, 0.9], [126, 73, 2, 0.92],
    ]),
    harmony: seq([
      [0, 69, 3, 0.6], [6, 74, 4, 0.62], [12, 77, 4, 0.65],
      [16, 74, 4, 0.6], [24, 70, 4, 0.6], [32, 67, 3, 0.58], [38, 70, 4, 0.6],
      [48, 69, 6, 0.6], [56, 69, 4, 0.6],
      [64, 74, 3, 0.65], [70, 81, 6, 0.7], [80, 77, 4, 0.65], [86, 74, 4, 0.64],
      [96, 75, 4, 0.66], [102, 70, 4, 0.62], [112, 76, 4, 0.68], [120, 73, 6, 0.66],
    ]),
    arp: buildArpPattern([
      { startStep: 0, notes: [50, 57, 62, 65, 69, 65, 62, 57], stride: 2, vel: 0.44 },
      { startStep: 16, notes: [46, 53, 58, 62, 65, 60, 55, 52], stride: 2, vel: 0.44 },
      { startStep: 32, notes: [43, 50, 55, 58, 61, 57, 52, 49], stride: 2, vel: 0.44 },
      { startStep: 48, notes: [50, 57, 62, 65, 61, 57, 52, 49], stride: 2, vel: 0.46 },
      { startStep: 64, notes: [50, 57, 62, 65, 69, 65, 62, 57], stride: 2, vel: 0.48 },
      { startStep: 80, notes: [46, 53, 58, 62, 60, 55, 52, 48], stride: 2, vel: 0.48 },
      { startStep: 96, notes: [51, 55, 58, 63, 67, 63, 58, 55], stride: 2, vel: 0.48 },
      { startStep: 112, notes: [45, 52, 57, 61, 64, 61, 57, 52], stride: 2, vel: 0.5 },
    ]),
    bass: seq([
      [0, 38, 2, 0.9], [2, 38, 2, 0.74], [4, 38, 2, 0.84], [6, 45, 2, 0.82], [8, 38, 2, 0.88], [10, 38, 2, 0.74], [12, 41, 2, 0.82], [14, 40, 2, 0.8],
      [16, 34, 2, 0.9], [18, 34, 2, 0.74], [20, 41, 2, 0.82], [22, 34, 2, 0.8], [24, 36, 2, 0.88], [26, 36, 2, 0.75], [28, 43, 4, 0.84],
      [32, 43, 2, 0.88], [34, 43, 2, 0.74], [36, 38, 2, 0.8], [38, 43, 2, 0.82], [40, 45, 4, 0.88], [44, 37, 4, 0.84],
      [48, 38, 3, 0.9], [52, 38, 2, 0.78], [54, 45, 2, 0.84], [56, 45, 4, 0.88], [60, 37, 4, 0.86],
      [64, 38, 2, 0.92], [66, 38, 2, 0.78], [68, 45, 2, 0.86], [70, 38, 2, 0.84], [72, 41, 4, 0.88], [76, 40, 4, 0.84],
      [80, 34, 4, 0.9], [84, 34, 4, 0.82], [88, 36, 4, 0.9], [92, 43, 4, 0.84],
      [96, 39, 4, 0.92], [100, 39, 4, 0.84], [104, 43, 4, 0.88], [108, 39, 4, 0.84],
      [112, 45, 2, 0.92], [114, 45, 2, 0.8], [116, 45, 2, 0.88], [118, 45, 2, 0.8], [120, 45, 4, 0.92], [124, 37, 4, 0.9],
    ]),
    chords: {
      0: { midis: [50, 53, 57, 62], len: 14, vel: 0.36 },
      16: { midis: [46, 50, 53, 58], len: 8, vel: 0.36 },
      24: { midis: [48, 52, 55, 60], len: 7, vel: 0.36 },
      32: { midis: [43, 46, 50, 55], len: 8, vel: 0.36 },
      40: { midis: [45, 49, 52, 57], len: 7, vel: 0.38 },
      48: { midis: [50, 53, 57, 62], len: 14, vel: 0.38 },
      64: { midis: [50, 53, 57, 62], len: 14, vel: 0.4 },
      80: { midis: [46, 50, 53, 58], len: 8, vel: 0.38 },
      88: { midis: [48, 52, 55, 60], len: 7, vel: 0.38 },
      96: { midis: [51, 55, 58, 63], len: 14, vel: 0.42 },
      112: { midis: [45, 49, 52, 57], len: 14, vel: 0.44 },
    },
    drums: {
      base: {
        0: ['K', 'T'],
        2: ['H'],
        4: ['S', 'H'],
        6: ['K', 'T'],
        8: ['K', 'H'],
        10: ['T', 'H'],
        12: ['S', 'H'],
        14: ['K', 'H'],
      },
      intense: {
        0: ['K', 'T', 'H'],
        2: ['K', 'H'],
        4: ['S', 'T', 'H'],
        6: ['K', 'H'],
        8: ['K', 'T', 'H'],
        10: ['K', 'T', 'H'],
        12: ['S', 'H'],
        13: ['S'],
        14: ['T', 'H'],
        15: ['S'],
      },
    },
  },

  // 4. Final Chapter: Astral Sanctum — C Minor Epic Cathedral Finale (150 BPM)
  astral_sanctum: {
    id: 'astral_sanctum',
    label: '星辰聖殿・終焉律法',
    bpm: 150,
    lengthSteps: 128,
    leadInstrument: 'brass',
    arpInstrument: 'bell',
    lead: seq([
      // Bar 1 (Cm cathedral motif)
      [0, 72, 2, 0.92], [2, 75, 2, 0.9], [4, 79, 4, 0.96], [8, 84, 4, 1.0], [12, 83, 2, 0.9], [14, 79, 2, 0.9],
      // Bar 2 (Abmaj7)
      [16, 80, 4, 0.94], [20, 79, 2, 0.88], [22, 75, 2, 0.86], [24, 72, 4, 0.9], [28, 75, 4, 0.9],
      // Bar 3 (Fm -> G7)
      [32, 77, 4, 0.92], [36, 80, 2, 0.9], [38, 79, 2, 0.88], [40, 77, 4, 0.9], [44, 74, 4, 0.9],
      // Bar 4 (G7 -> Cm grand cadence)
      [48, 79, 6, 0.96], [54, 77, 2, 0.88], [56, 75, 4, 0.92], [60, 74, 4, 0.9],
      // Bar 5 (Eb heroic answer!)
      [64, 75, 2, 0.92], [66, 79, 2, 0.92], [68, 82, 4, 0.96], [72, 87, 4, 1.0], [76, 86, 2, 0.92], [78, 82, 2, 0.9],
      // Bar 6 (Bb -> Cm)
      [80, 86, 4, 0.96], [84, 82, 2, 0.9], [86, 79, 2, 0.88], [88, 84, 4, 0.98], [92, 79, 4, 0.92],
      // Bar 7 (Ab -> Fm)
      [96, 80, 3, 0.94], [99, 84, 3, 0.96], [102, 86, 4, 0.98], [106, 84, 2, 0.92], [108, 80, 4, 0.92],
      // Bar 8 (G7 celestial cascade)
      [112, 79, 3, 0.96], [115, 83, 3, 0.96], [118, 86, 4, 1.0], [122, 83, 2, 0.92], [124, 79, 2, 0.92], [126, 74, 2, 0.9],
    ]),
    harmony: seq([
      [0, 67, 2, 0.62], [4, 72, 4, 0.66], [8, 79, 4, 0.7],
      [16, 75, 4, 0.64], [24, 68, 4, 0.6], [32, 72, 4, 0.64], [40, 71, 4, 0.64],
      [48, 74, 6, 0.68], [56, 71, 4, 0.64],
      [64, 70, 2, 0.64], [68, 75, 4, 0.68], [72, 82, 4, 0.72],
      [80, 77, 4, 0.66], [88, 75, 4, 0.68], [96, 75, 3, 0.66], [102, 80, 4, 0.7],
      [112, 74, 3, 0.68], [118, 79, 4, 0.72],
    ]),
    arp: buildArpPattern([
      { startStep: 0, notes: [60, 63, 67, 72, 75, 72, 67, 63], stride: 2, vel: 0.42 },
      { startStep: 16, notes: [56, 60, 63, 68, 72, 68, 63, 60], stride: 2, vel: 0.42 },
      { startStep: 32, notes: [53, 56, 60, 65, 67, 62, 59, 55], stride: 2, vel: 0.42 },
      { startStep: 48, notes: [55, 59, 62, 67, 71, 67, 62, 59], stride: 2, vel: 0.44 },
      { startStep: 64, notes: [63, 67, 70, 75, 79, 75, 70, 67], stride: 2, vel: 0.46 },
      { startStep: 80, notes: [58, 62, 65, 70, 72, 67, 63, 60], stride: 2, vel: 0.46 },
      { startStep: 96, notes: [56, 60, 63, 68, 65, 60, 56, 53], stride: 2, vel: 0.46 },
      { startStep: 112, notes: [55, 59, 62, 67, 71, 74, 71, 67], stride: 2, vel: 0.48 },
    ]),
    bass: seq([
      [0, 36, 2, 0.92], [2, 36, 2, 0.78], [4, 43, 2, 0.84], [6, 36, 2, 0.8], [8, 36, 2, 0.9], [10, 36, 2, 0.78], [12, 43, 2, 0.84], [14, 39, 2, 0.82],
      [16, 44, 2, 0.92], [18, 44, 2, 0.78], [20, 39, 2, 0.82], [22, 44, 2, 0.8], [24, 44, 4, 0.88], [28, 39, 4, 0.82],
      [32, 41, 4, 0.9], [36, 41, 4, 0.84], [40, 43, 4, 0.9], [44, 38, 4, 0.86],
      [48, 43, 4, 0.92], [52, 38, 4, 0.86], [56, 43, 4, 0.92], [60, 35, 4, 0.88],
      [64, 39, 2, 0.92], [66, 39, 2, 0.78], [68, 46, 2, 0.86], [70, 39, 2, 0.82], [72, 39, 4, 0.9], [76, 46, 4, 0.84],
      [80, 34, 4, 0.9], [84, 41, 4, 0.84], [88, 36, 4, 0.92], [92, 43, 4, 0.86],
      [96, 44, 4, 0.92], [100, 39, 4, 0.84], [104, 41, 4, 0.9], [108, 36, 4, 0.86],
      [112, 43, 2, 0.94], [114, 43, 2, 0.82], [116, 43, 2, 0.9], [118, 43, 2, 0.82], [120, 43, 4, 0.94], [124, 38, 4, 0.9],
    ]),
    chords: {
      0: { midis: [48, 55, 60, 63], len: 14, vel: 0.4 },
      16: { midis: [44, 51, 56, 60], len: 14, vel: 0.4 },
      32: { midis: [41, 48, 53, 56], len: 8, vel: 0.4 },
      40: { midis: [43, 50, 55, 59], len: 7, vel: 0.42 },
      48: { midis: [43, 50, 55, 59], len: 14, vel: 0.42 },
      64: { midis: [51, 55, 58, 63], len: 14, vel: 0.44 },
      80: { midis: [46, 53, 58, 62], len: 8, vel: 0.42 },
      88: { midis: [48, 55, 60, 63], len: 7, vel: 0.42 },
      96: { midis: [44, 51, 56, 60], len: 8, vel: 0.44 },
      104: { midis: [41, 48, 53, 56], len: 7, vel: 0.42 },
      112: { midis: [43, 50, 55, 59], len: 14, vel: 0.46 },
    },
    drums: {
      base: {
        0: ['K', 'T', 'H'],
        2: ['H'],
        4: ['S', 'H'],
        6: ['K', 'H'],
        8: ['K', 'T', 'H'],
        10: ['K', 'H'],
        12: ['S', 'H'],
        14: ['T', 'H'],
      },
      intense: {
        0: ['K', 'T', 'H'],
        1: ['H'],
        2: ['K', 'H'],
        4: ['S', 'T', 'H'],
        6: ['K', 'H'],
        7: ['S'],
        8: ['K', 'T', 'H'],
        10: ['K', 'T', 'H'],
        12: ['S', 'T', 'H'],
        14: ['S', 'H'],
        15: ['K'],
      },
    },
  },

  // 4b. Secret Abyss Final Boss: Silent Babel — F# Harmonic Minor Apocalyptic Choir/Brass Theme (156 BPM)
  babel_abyss: {
    id: 'babel_abyss',
    label: '沉默巴別・深淵終曲',
    bpm: 156,
    lengthSteps: 128,
    leadInstrument: 'brass',
    arpInstrument: 'bell',
    lead: seq([
      // Bar 1 (F#m ominous rising arpeggio)
      [0, 66, 2, 0.94], [2, 69, 2, 0.92], [4, 73, 4, 0.98], [8, 78, 4, 1.0], [12, 77, 2, 0.94], [14, 73, 2, 0.92],
      // Bar 2 (Dmaj7 -> C#7)
      [16, 74, 4, 0.95], [20, 73, 2, 0.9], [22, 69, 2, 0.88], [24, 68, 4, 0.94], [28, 73, 4, 0.96],
      // Bar 3 (Bm -> C#7)
      [32, 71, 3, 0.94], [35, 74, 3, 0.96], [38, 78, 4, 1.0], [42, 77, 2, 0.94], [44, 73, 4, 0.95],
      // Bar 4 (F#m -> E -> D descent)
      [48, 78, 4, 0.98], [52, 76, 4, 0.94], [56, 74, 4, 0.94], [60, 73, 4, 0.96],
      // Bar 5 (Soaring Shepherd's Hope motif in A -> C#7!)
      [64, 76, 2, 0.95], [66, 78, 2, 0.95], [68, 81, 4, 1.0], [72, 85, 4, 1.0], [76, 83, 2, 0.95], [78, 81, 2, 0.94],
      // Bar 6 (D -> Bm heroic clash)
      [80, 81, 4, 0.98], [84, 78, 2, 0.92], [86, 74, 2, 0.92], [88, 78, 4, 0.98], [92, 74, 4, 0.94],
      // Bar 7 (G#dim -> C#7 climax)
      [96, 77, 3, 0.98], [99, 80, 3, 0.98], [102, 83, 4, 1.0], [106, 80, 2, 0.95], [108, 77, 4, 0.96],
      // Bar 8 (Final tritone resolution back to F#m)
      [112, 85, 4, 1.0], [116, 83, 2, 0.95], [118, 81, 2, 0.94], [120, 80, 4, 0.98], [124, 77, 4, 0.98],
    ]),
    harmony: seq([
      [0, 61, 2, 0.64], [4, 66, 4, 0.68], [8, 73, 4, 0.72],
      [16, 69, 4, 0.66], [24, 65, 4, 0.66], [32, 66, 3, 0.66], [38, 73, 4, 0.7],
      [48, 73, 4, 0.7], [56, 69, 4, 0.68],
      [64, 73, 2, 0.68], [68, 76, 4, 0.72], [72, 81, 4, 0.74],
      [80, 74, 4, 0.7], [88, 71, 4, 0.7], [96, 73, 3, 0.7], [102, 77, 4, 0.74],
      [112, 80, 4, 0.76], [120, 73, 8, 0.74],
    ]),
    arp: buildArpPattern([
      { startStep: 0, notes: [54, 57, 61, 66, 69, 66, 61, 57], stride: 2, vel: 0.44 },
      { startStep: 16, notes: [50, 54, 57, 62, 61, 56, 53, 49], stride: 2, vel: 0.44 },
      { startStep: 32, notes: [47, 50, 54, 59, 61, 56, 53, 49], stride: 2, vel: 0.44 },
      { startStep: 48, notes: [54, 57, 61, 66, 64, 59, 62, 57], stride: 2, vel: 0.46 },
      { startStep: 64, notes: [57, 61, 64, 69, 73, 69, 64, 61], stride: 2, vel: 0.48 },
      { startStep: 80, notes: [50, 54, 57, 62, 59, 54, 50, 47], stride: 2, vel: 0.48 },
      { startStep: 96, notes: [56, 59, 62, 68, 65, 61, 56, 53], stride: 2, vel: 0.5 },
      { startStep: 112, notes: [61, 65, 68, 73, 77, 73, 68, 65], stride: 2, vel: 0.52 },
    ]),
    bass: seq([
      [0, 42, 2, 0.94], [2, 42, 2, 0.8], [4, 49, 2, 0.88], [6, 42, 2, 0.82], [8, 42, 2, 0.94], [10, 42, 2, 0.8], [12, 49, 2, 0.88], [14, 45, 2, 0.86],
      [16, 38, 4, 0.92], [20, 45, 4, 0.86], [24, 37, 4, 0.94], [28, 44, 4, 0.88],
      [32, 35, 4, 0.92], [36, 42, 4, 0.86], [40, 37, 4, 0.94], [44, 41, 4, 0.88],
      [48, 42, 4, 0.94], [52, 40, 4, 0.9], [56, 38, 4, 0.92], [60, 37, 4, 0.92],
      [64, 45, 2, 0.94], [66, 45, 2, 0.82], [68, 52, 2, 0.88], [70, 45, 2, 0.84], [72, 45, 4, 0.92], [76, 44, 4, 0.88],
      [80, 38, 4, 0.94], [84, 45, 4, 0.86], [88, 35, 4, 0.94], [92, 42, 4, 0.88],
      [96, 44, 4, 0.96], [100, 38, 4, 0.88], [104, 37, 4, 0.96], [108, 44, 4, 0.9],
      [112, 37, 2, 0.96], [114, 37, 2, 0.84], [116, 37, 2, 0.92], [118, 37, 2, 0.84], [120, 37, 4, 0.96], [124, 41, 4, 0.94],
    ]),
    chords: {
      0: { midis: [42, 49, 54, 57], len: 14, vel: 0.42 },
      16: { midis: [38, 45, 50, 54], len: 8, vel: 0.4 },
      24: { midis: [37, 44, 49, 53], len: 7, vel: 0.42 },
      32: { midis: [47, 50, 54, 59], len: 8, vel: 0.42 },
      40: { midis: [37, 44, 49, 53], len: 7, vel: 0.44 },
      48: { midis: [42, 49, 54, 57], len: 14, vel: 0.44 },
      64: { midis: [45, 52, 57, 61], len: 14, vel: 0.46 },
      80: { midis: [38, 45, 50, 54], len: 8, vel: 0.44 },
      88: { midis: [47, 50, 54, 59], len: 7, vel: 0.44 },
      96: { midis: [44, 50, 56, 59], len: 8, vel: 0.46 },
      104: { midis: [37, 44, 49, 53], len: 7, vel: 0.48 },
      112: { midis: [37, 44, 49, 53], len: 14, vel: 0.48 },
    },
    drums: {
      base: {
        0: ['K', 'T', 'H'],
        2: ['K', 'H'],
        4: ['S', 'H'],
        6: ['K', 'T', 'H'],
        8: ['K', 'T', 'H'],
        10: ['K', 'H'],
        12: ['S', 'T', 'H'],
        14: ['T', 'H'],
      },
      intense: {
        0: ['K', 'T', 'H'],
        1: ['H'],
        2: ['K', 'H'],
        3: ['K'],
        4: ['S', 'T', 'H'],
        6: ['K', 'H'],
        7: ['S'],
        8: ['K', 'T', 'H'],
        10: ['K', 'T', 'H'],
        12: ['S', 'T', 'H'],
        13: ['S'],
        14: ['S', 'T', 'H'],
        15: ['K'],
      },
    },
  },

  // 5. PvP Arena — A Minor Fast-Paced Competitive Duel (152 BPM)
  pvp: {
    id: 'pvp',
    label: '符文競技場・疾風決鬥',
    bpm: 152,
    lengthSteps: 64,
    leadInstrument: 'brass',
    arpInstrument: 'bell',
    lead: seq([
      // Bar 1 (Am)
      [0, 69, 2, 0.92], [2, 72, 2, 0.9], [4, 76, 3, 0.96], [7, 79, 3, 0.94], [10, 76, 2, 0.88], [12, 81, 4, 0.98],
      // Bar 2 (F -> G)
      [16, 79, 2, 0.92], [18, 77, 2, 0.88], [20, 76, 4, 0.92], [24, 74, 2, 0.88], [26, 76, 2, 0.9], [28, 79, 4, 0.94],
      // Bar 3 (Dm -> Em)
      [32, 77, 2, 0.92], [34, 76, 2, 0.88], [36, 74, 4, 0.92], [40, 72, 2, 0.88], [42, 74, 2, 0.9], [44, 76, 4, 0.94],
      // Bar 4 (E7 tension)
      [48, 76, 3, 0.94], [51, 80, 3, 0.96], [54, 83, 4, 1.0], [58, 80, 2, 0.9], [60, 76, 4, 0.92],
    ]),
    harmony: seq([
      [0, 64, 2, 0.58], [4, 72, 3, 0.62], [12, 76, 4, 0.65],
      [16, 72, 4, 0.6], [24, 71, 4, 0.6], [32, 74, 4, 0.62], [40, 67, 4, 0.6],
      [48, 71, 3, 0.64], [54, 76, 4, 0.68], [60, 71, 4, 0.64],
    ]),
    arp: buildArpPattern([
      { startStep: 0, notes: [57, 60, 64, 69, 72, 69, 64, 60], stride: 2, vel: 0.42 },
      { startStep: 16, notes: [53, 57, 60, 65, 67, 62, 59, 55], stride: 2, vel: 0.42 },
      { startStep: 32, notes: [50, 53, 57, 62, 64, 59, 55, 52], stride: 2, vel: 0.42 },
      { startStep: 48, notes: [52, 56, 59, 64, 68, 64, 59, 56], stride: 2, vel: 0.46 },
    ]),
    bass: seq([
      [0, 45, 2, 0.92], [2, 45, 2, 0.78], [4, 45, 2, 0.88], [6, 52, 2, 0.84], [8, 45, 2, 0.9], [10, 48, 2, 0.82], [12, 47, 2, 0.84], [14, 45, 2, 0.8],
      [16, 41, 2, 0.92], [18, 41, 2, 0.78], [20, 48, 2, 0.84], [22, 41, 2, 0.8], [24, 43, 2, 0.92], [26, 43, 2, 0.78], [28, 50, 2, 0.86], [30, 43, 2, 0.82],
      [32, 38, 2, 0.9], [34, 38, 2, 0.78], [36, 45, 2, 0.84], [38, 38, 2, 0.8], [40, 40, 2, 0.9], [42, 40, 2, 0.78], [44, 47, 4, 0.86],
      [48, 40, 2, 0.94], [50, 40, 2, 0.82], [52, 44, 2, 0.88], [54, 47, 2, 0.9], [56, 52, 4, 0.92], [60, 40, 4, 0.88],
    ]),
    chords: {
      0: { midis: [45, 52, 57, 60], len: 14, vel: 0.36 },
      16: { midis: [41, 48, 53, 57], len: 8, vel: 0.36 },
      24: { midis: [43, 50, 55, 59], len: 7, vel: 0.36 },
      32: { midis: [38, 45, 50, 53], len: 8, vel: 0.36 },
      40: { midis: [40, 47, 52, 55], len: 7, vel: 0.36 },
      48: { midis: [40, 47, 52, 56], len: 14, vel: 0.42 },
    },
    drums: {
      base: {
        0: ['K', 'H'],
        2: ['H'],
        4: ['S', 'H'],
        6: ['K', 'H'],
        8: ['K', 'H'],
        10: ['K', 'H'],
        12: ['S', 'H'],
        14: ['H'],
      },
      intense: {
        0: ['K', 'T', 'H'],
        2: ['K', 'H'],
        4: ['S', 'H'],
        6: ['K', 'H'],
        8: ['K', 'T', 'H'],
        10: ['K', 'H'],
        12: ['S', 'T', 'H'],
        14: ['S', 'H'],
        15: ['H'],
      },
    },
  },

  // 6. Victory Celebration — Bright C Major JRPG Triumphant March (122 BPM)
  victory: {
    id: 'victory',
    label: '凱旋頌歌・榮耀歸途',
    bpm: 122,
    lengthSteps: 64,
    leadInstrument: 'brass',
    arpInstrument: 'harp',
    lead: seq([
      [0, 72, 2, 0.92], [2, 72, 2, 0.88], [4, 76, 4, 0.94], [8, 79, 4, 0.96], [12, 84, 4, 1.0],
      [16, 83, 2, 0.9], [18, 81, 2, 0.88], [20, 79, 4, 0.92], [24, 76, 4, 0.88], [28, 79, 4, 0.9],
      [32, 81, 4, 0.94], [36, 79, 2, 0.88], [38, 77, 2, 0.86], [40, 76, 4, 0.92], [44, 72, 4, 0.88],
      [48, 74, 4, 0.92], [52, 79, 4, 0.94], [56, 83, 4, 0.96], [60, 84, 4, 1.0],
    ]),
    harmony: seq([
      [0, 67, 2, 0.56], [4, 72, 4, 0.6], [8, 76, 4, 0.62], [12, 79, 4, 0.66],
      [16, 79, 4, 0.58], [24, 72, 4, 0.56], [32, 77, 4, 0.6], [40, 72, 4, 0.58],
      [48, 71, 4, 0.6], [56, 79, 8, 0.64],
    ]),
    arp: buildArpPattern([
      { startStep: 0, notes: [60, 64, 67, 72, 76, 72, 67, 64], stride: 2, vel: 0.45 },
      { startStep: 16, notes: [55, 59, 62, 67, 71, 67, 62, 59], stride: 2, vel: 0.45 },
      { startStep: 32, notes: [53, 57, 60, 65, 64, 60, 55, 52], stride: 2, vel: 0.45 },
      { startStep: 48, notes: [55, 59, 62, 67, 71, 74, 71, 67], stride: 2, vel: 0.48 },
    ]),
    bass: seq([
      [0, 48, 4, 0.82], [4, 43, 4, 0.75], [8, 48, 4, 0.8], [12, 52, 4, 0.78],
      [16, 43, 4, 0.82], [20, 38, 4, 0.75], [24, 43, 4, 0.8], [28, 47, 4, 0.78],
      [32, 41, 4, 0.82], [36, 45, 4, 0.76], [40, 48, 4, 0.82], [44, 40, 4, 0.76],
      [48, 43, 4, 0.84], [52, 47, 4, 0.8], [56, 43, 8, 0.86],
    ]),
    chords: {
      0: { midis: [48, 55, 60, 64], len: 15, vel: 0.36 },
      16: { midis: [43, 50, 55, 59], len: 15, vel: 0.36 },
      32: { midis: [41, 48, 53, 57], len: 8, vel: 0.36 },
      40: { midis: [48, 52, 55, 60], len: 7, vel: 0.36 },
      48: { midis: [43, 50, 55, 59], len: 15, vel: 0.38 },
    },
    drums: {
      base: {
        0: ['K', 'H'],
        4: ['S', 'H'],
        8: ['K', 'H'],
        10: ['K'],
        12: ['S', 'H'],
        14: ['H'],
      },
    },
  },

  // 7. Defeat / Time Up — Gentle Reflective A Minor Harp & Flute Nocturne (76 BPM)
  defeat: {
    id: 'defeat',
    label: '星火未熄・整裝再戰',
    bpm: 76,
    lengthSteps: 64,
    leadInstrument: 'flute',
    arpInstrument: 'harp',
    lead: seq([
      [0, 76, 6, 0.76], [6, 74, 2, 0.7], [8, 72, 6, 0.78], [14, 71, 2, 0.68],
      [16, 69, 8, 0.76], [24, 72, 4, 0.72], [28, 71, 4, 0.7],
      [32, 69, 6, 0.74], [38, 72, 2, 0.72], [40, 74, 6, 0.76], [46, 72, 2, 0.7],
      [48, 71, 8, 0.74], [56, 68, 8, 0.7],
    ]),
    harmony: seq([
      [0, 69, 8, 0.4], [16, 65, 8, 0.4], [32, 62, 8, 0.4], [48, 64, 8, 0.4],
    ]),
    arp: buildArpPattern([
      { startStep: 0, notes: [45, 52, 57, 60, 64, 60, 57, 52], stride: 2, vel: 0.4 },
      { startStep: 16, notes: [41, 48, 53, 57, 60, 57, 53, 48], stride: 2, vel: 0.4 },
      { startStep: 32, notes: [38, 45, 50, 53, 57, 53, 50, 45], stride: 2, vel: 0.4 },
      { startStep: 48, notes: [40, 47, 52, 56, 59, 56, 52, 47], stride: 2, vel: 0.4 },
    ]),
    bass: seq([
      [0, 33, 14, 0.65],
      [16, 41, 14, 0.65],
      [32, 38, 14, 0.65],
      [48, 40, 14, 0.65],
    ]),
    chords: {
      0: { midis: [45, 52, 57, 60], len: 15, vel: 0.28 },
      16: { midis: [41, 48, 53, 57], len: 15, vel: 0.28 },
      32: { midis: [38, 45, 50, 53], len: 15, vel: 0.28 },
      48: { midis: [40, 47, 52, 56], len: 15, vel: 0.28 },
    },
    drums: {
      base: {},
    },
  },
};

function loadInitialBgmEnabled(): boolean {
  try {
    const raw = localStorage.getItem(BGM_STORAGE_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

class DynamicJrpgBgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private delaySend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private enabled: boolean = loadInitialBgmEnabled();
  private desiredTrack: BgmTrackId = 'title';
  private activeTrack: BgmTrackId | null = null;
  private intensity: BgmIntensity = 'normal';
  private paused = false;

  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private unlockBound = false;

  private readonly BASE_VOLUME = 0.28;
  private readonly PAUSED_VOLUME = 0.08;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getTrackLabel(trackId?: BgmTrackId): string {
    const id = trackId ?? this.desiredTrack;
    return TRACKS[id]?.label ?? '';
  }

  public setEnabled(val: boolean): boolean {
    this.enabled = val;
    try {
      localStorage.setItem(BGM_STORAGE_KEY, String(val));
    } catch {
      // ignore storage errors
    }

    if (!this.enabled) {
      this.fadeOutAndStop();
    } else {
      this.bindGestureUnlock();
      this.ensureStarted();
    }
    return this.enabled;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  /** Set current scene track, combat intensity (normal / phase2 / break), and pause ducking */
  public syncScene(params: {
    track: BgmTrackId;
    intensity?: BgmIntensity;
    paused?: boolean;
  }) {
    const nextIntensity = params.intensity ?? 'normal';
    const nextPaused = Boolean(params.paused);
    const trackChanged = this.desiredTrack !== params.track;

    this.desiredTrack = params.track;
    this.intensity = nextIntensity;
    this.paused = nextPaused;

    this.bindGestureUnlock();

    if (!this.enabled) return;

    if (trackChanged && this.activeTrack !== null && this.ctx && this.masterGain) {
      // Smooth quick crossfade into the new composition
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.001, now, 0.09);
      const targetTrack = params.track;
      setTimeout(() => {
        if (!this.enabled || this.desiredTrack !== targetTrack) return;
        this.activeTrack = targetTrack;
        this.currentStep = 0;
        if (this.ctx) {
          this.nextStepTime = this.ctx.currentTime + 0.06;
        }
        this.applyMixEnvelope();
      }, 220);
      return;
    }

    this.ensureStarted();
    this.applyMixEnvelope();
  }

  private bindGestureUnlock() {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const unlock = () => {
      if (!this.enabled) return;
      this.ensureStarted();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private initAudioGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.01;
      compressor.release.value = 0.18;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 6200;
      filter.Q.value = 0.7;

      const master = this.ctx.createGain();
      master.gain.value = 0.001;

      // Subtle Fantasy Hall Echo Send (warm filtered feedback delay)
      const delaySend = this.ctx.createGain();
      delaySend.gain.value = 0.22;
      const delayNode = this.ctx.createDelay(0.6);
      delayNode.delayTime.value = 0.23;
      const delayFeedback = this.ctx.createGain();
      delayFeedback.gain.value = 0.28;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2600;

      delaySend.connect(delayNode);
      delayNode.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(delayNode);
      delayFilter.connect(filter);

      filter.connect(compressor);
      compressor.connect(master);
      master.connect(this.ctx.destination);

      this.masterFilter = filter;
      this.masterGain = master;
      this.delaySend = delaySend;

      // Pre-generate 0.5s white noise buffer for snare & hi-hat percussion
      const bufLen = Math.floor(this.ctx.sampleRate * 0.5);
      const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  private applyMixEnvelope() {
    if (!this.ctx || !this.masterGain || !this.masterFilter) return;
    const now = this.ctx.currentTime;
    const targetGain = !this.enabled
      ? 0.0001
      : this.paused
        ? this.PAUSED_VOLUME
        : this.BASE_VOLUME;
    const targetCutoff = this.paused
      ? 680
      : this.intensity === 'climax'
        ? 9200
        : this.intensity === 'break'
          ? 8400
          : this.intensity === 'phase2'
            ? 7800
            : 6000;

    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(targetGain, now, 0.14);
    this.masterFilter.frequency.cancelScheduledValues(now);
    this.masterFilter.frequency.setTargetAtTime(targetCutoff, now, 0.16);
  }

  /** AAA bass-vacuum pressure drop on BREAK / Ultimate / Finisher: dips filter briefly then snaps wide open */
  public triggerImpactDuck(holdMs = 115) {
    if (!this.enabled || !this.ctx || !this.masterFilter || this.paused) return;
    const now = this.ctx.currentTime;
    const holdSec = Math.max(0.06, Math.min(0.32, holdMs / 1000));
    const restoreCutoff =
      this.intensity === 'climax'
        ? 9200
        : this.intensity === 'break'
          ? 8600
          : this.intensity === 'phase2'
            ? 7800
            : 6200;
    this.masterFilter.frequency.cancelScheduledValues(now);
    this.masterFilter.frequency.setValueAtTime(320, now);
    this.masterFilter.frequency.setValueAtTime(320, now + holdSec);
    this.masterFilter.frequency.exponentialRampToValueAtTime(restoreCutoff, now + holdSec + 0.14);
  }

  private ensureStarted() {
    if (!this.enabled) return;
    const ctx = this.initAudioGraph();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    if (this.activeTrack !== this.desiredTrack) {
      this.activeTrack = this.desiredTrack;
      this.currentStep = 0;
      this.nextStepTime = ctx.currentTime + 0.08;
    }

    this.applyMixEnvelope();

    if (!this.schedulerTimer) {
      this.nextStepTime = Math.max(this.nextStepTime, ctx.currentTime + 0.05);
      this.schedulerTimer = setInterval(() => this.scheduleAhead(), 35);
    }
  }

  private fadeOutAndStop() {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.08);
    }
    this.activeTrack = null;
  }

  private scheduleAhead() {
    if (!this.enabled || !this.ctx || !this.activeTrack) return;
    if (this.ctx.state !== 'running') return;

    const comp = TRACKS[this.activeTrack];
    if (!comp) return;

    // Dynamic tempo escalation in Phase 2 / BREAK / Climax (Phase 3 or Boss <= 25% HP)
    const tempoMult =
      this.intensity === 'climax'
        ? 1.14
        : this.intensity === 'phase2'
          ? 1.09
          : this.intensity === 'break'
            ? 1.04
            : 1.0;
    const effectiveBpm = comp.bpm * tempoMult;
    const sixteenthSec = 60 / effectiveBpm / 4;

    // Prevent catch-up burst if tab was backgrounded
    if (this.nextStepTime < this.ctx.currentTime - 0.35) {
      this.nextStepTime = this.ctx.currentTime + 0.05;
    }

    const lookaheadSec = 0.14;
    while (this.nextStepTime < this.ctx.currentTime + lookaheadSec) {
      this.playStep(comp, this.currentStep, this.nextStepTime, sixteenthSec);
      this.nextStepTime += sixteenthSec;
      this.currentStep = (this.currentStep + 1) % comp.lengthSteps;
    }
  }

  private playStep(
    comp: TrackComposition,
    step: number,
    time: number,
    stepSec: number,
  ) {
    // 1. Sustained Warm String Pad Chords
    const chord = comp.chords[step];
    if (chord) {
      const dur = chord.len * stepSec;
      for (const midi of chord.midis) {
        this.playStringPad(midi, time, dur, (chord.vel ?? 0.35) * 0.32);
      }
    }

    // 2. Bassline
    const bass = comp.bass[step];
    if (bass && bass.midi !== null) {
      this.playBass(bass.midi, time, (bass.len ?? 2) * stepSec, (bass.vel ?? 0.8) * 0.42);
    }

    // 3. Arpeggio Ostinato (Harp / Celesta)
    const arp = comp.arp[step];
    if (arp && arp.midi !== null) {
      const dur = (arp.len ?? 2) * stepSec;
      const gain = (arp.vel ?? 0.45) * 0.24;
      if (comp.arpInstrument === 'bell') {
        this.playBell(arp.midi, time, dur, gain);
      } else {
        this.playHarp(arp.midi, time, dur, gain);
      }
    }

    // 4. Main Melody Lead
    const lead = comp.lead[step];
    if (lead && lead.midi !== null) {
      const dur = (lead.len ?? 2) * stepSec;
      const vel = (lead.vel ?? 0.85) * 0.27;
      if (comp.leadInstrument === 'flute') {
        this.playFlute(lead.midi, time, dur, vel);
      } else if (comp.leadInstrument === 'brass') {
        this.playBrass(lead.midi, time, dur, vel);
      } else {
        this.playBell(lead.midi, time, dur, vel);
      }

      // Heroic octave sparkle during BREAK or Climax burst window!
      if (this.intensity === 'break' || this.intensity === 'climax') {
        this.playBell(
          lead.midi + 12,
          time,
          Math.min(dur, 0.35),
          vel * (this.intensity === 'climax' ? 0.42 : 0.34),
        );
      }
    }

    // 5. Harmony / Counter-Melody (amplified in Phase 2, BREAK & Climax for dramatic fullness)
    const harm = comp.harmony[step];
    if (harm && harm.midi !== null) {
      const boost = this.intensity === 'normal' ? 0.65 : this.intensity === 'climax' ? 1.2 : 1.05;
      const dur = (harm.len ?? 3) * stepSec;
      this.playFlute(harm.midi, time, dur, (harm.vel ?? 0.5) * 0.19 * boost);
    }

    // 6. Percussion (16-step bar pattern)
    const barStep = step % 16;
    const drumMap =
      this.intensity === 'phase2' && comp.drums.intense ? comp.drums.intense : comp.drums.base;
    const hits = drumMap[barStep];
    if (hits) {
      for (const hit of hits) {
        if (hit === 'K') this.playKick(time, this.intensity === 'phase2' ? 0.44 : 0.36);
        else if (hit === 'S') this.playSnare(time, this.intensity === 'phase2' ? 0.22 : 0.17);
        else if (hit === 'H') this.playHat(time, 0.08);
        else if (hit === 'T') this.playTimpani(time, 0.34);
      }
    }
  }

  // ==================== INSTRUMENT SYNTHESIZERS ====================

  private playFlute(midi: number, time: number, dur: number, peak: number) {
    if (!this.ctx || !this.masterFilter || !this.delaySend) return;
    const freq = midiToFreq(midi);
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const vib = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 2, time);

    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.4, time);
    vibGain.gain.setValueAtTime(0, time);
    vibGain.gain.linearRampToValueAtTime(freq * 0.006, time + Math.min(0.18, dur * 0.5));
    vib.connect(vibGain);
    vibGain.connect(osc1.frequency);

    const osc2Mix = this.ctx.createGain();
    osc2Mix.gain.value = 0.18;

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + Math.min(0.045, dur * 0.3));
    gain.gain.setValueAtTime(peak * 0.85, time + Math.max(0.05, dur * 0.78));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.06);

    osc1.connect(gain);
    osc2.connect(osc2Mix);
    osc2Mix.connect(gain);
    gain.connect(this.masterFilter);
    gain.connect(this.delaySend);

    osc1.start(time);
    osc2.start(time);
    vib.start(time);
    const stopAt = time + dur + 0.08;
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    vib.stop(stopAt);
  }

  private playBrass(midi: number, time: number, dur: number, peak: number) {
    if (!this.ctx || !this.masterFilter || !this.delaySend) return;
    const freq = midiToFreq(midi);
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 1.003, time);

    const osc2Mix = this.ctx.createGain();
    osc2Mix.gain.value = 0.38;

    filter.type = 'lowpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(Math.min(4800, freq * 2.2), time);
    filter.frequency.linearRampToValueAtTime(Math.min(5400, freq * 5.0), time + 0.04);
    filter.frequency.exponentialRampToValueAtTime(Math.max(700, freq * 2.4), time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak * 0.78, time + 0.022);
    gain.gain.setValueAtTime(peak * 0.64, time + Math.max(0.03, dur * 0.76));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.05);

    osc1.connect(filter);
    osc2.connect(osc2Mix);
    osc2Mix.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterFilter);
    gain.connect(this.delaySend);

    osc1.start(time);
    osc2.start(time);
    const stopAt = time + dur + 0.07;
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  private playHarp(midi: number, time: number, dur: number, peak: number) {
    if (!this.ctx || !this.masterFilter || !this.delaySend) return;
    const freq = midiToFreq(midi);
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const overMix = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    overtone.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    overtone.frequency.setValueAtTime(freq * 2, time);
    overMix.gain.value = 0.22;

    const tail = Math.max(dur, 0.36);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    osc.connect(gain);
    overtone.connect(overMix);
    overMix.connect(gain);
    gain.connect(this.masterFilter);
    gain.connect(this.delaySend);

    osc.start(time);
    overtone.start(time);
    osc.stop(time + tail + 0.02);
    overtone.stop(time + tail + 0.02);
  }

  private playBell(midi: number, time: number, dur: number, peak: number) {
    if (!this.ctx || !this.masterFilter || !this.delaySend) return;
    const freq = midiToFreq(midi);
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const mix2 = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 3.0, time);
    mix2.gain.value = 0.18;

    const tail = Math.max(dur, 0.42);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    osc1.connect(gain);
    osc2.connect(mix2);
    mix2.connect(gain);
    gain.connect(this.masterFilter);
    gain.connect(this.delaySend);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + tail + 0.02);
    osc2.stop(time + tail + 0.02);
  }

  private playStringPad(midi: number, time: number, dur: number, peak: number) {
    if (!this.ctx || !this.masterFilter) return;
    const freq = midiToFreq(midi);
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq * 0.9965, time);
    osc2.frequency.setValueAtTime(freq * 1.0035, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1450, time);

    const attack = Math.min(0.28, dur * 0.35);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + attack);
    gain.gain.setValueAtTime(peak * 0.85, time + Math.max(attack, dur * 0.78));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.14);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterFilter);

    osc1.start(time);
    osc2.start(time);
    const stopAt = time + dur + 0.16;
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  private playBass(midi: number, time: number, dur: number, peak: number) {
    if (!this.ctx || !this.masterFilter) return;
    const freq = midiToFreq(midi);
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.03);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterFilter);

    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  private playKick(time: number, peak: number) {
    if (!this.ctx || !this.masterFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
    osc.connect(gain);
    gain.connect(this.masterFilter);
    osc.start(time);
    osc.stop(time + 0.16);
  }

  private playTimpani(time: number, peak: number) {
    if (!this.ctx || !this.masterFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(98, time);
    osc.frequency.exponentialRampToValueAtTime(62, time + 0.22);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.28);
    osc.connect(gain);
    gain.connect(this.masterFilter);
    osc.start(time);
    osc.stop(time + 0.3);
  }

  private playSnare(time: number, peak: number) {
    if (!this.ctx || !this.masterFilter || !this.noiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterFilter);
    noise.start(time);
    noise.stop(time + 0.12);
  }

  private playHat(time: number, peak: number) {
    if (!this.ctx || !this.masterFilter || !this.noiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7400;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterFilter);
    noise.start(time);
    noise.stop(time + 0.055);
  }
}

export const bgm = new DynamicJrpgBgmEngine();
