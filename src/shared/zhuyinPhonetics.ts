import {
  FINAL_SET,
  INITIAL_SET,
  MEDIAL_SET,
  ZHUYIN_FINALS,
  ZHUYIN_INITIALS,
  ZHUYIN_MEDIALS,
} from './dictionary.ts';
import { ZHUYIN_CHAR_MAP } from './zhuyinCharData.ts';

export type ZhuyinTone = '' | 'ˊ' | 'ˇ' | 'ˋ' | '˙';

export interface ToneButtonDef {
  tone: ZhuyinTone;
  label: string;
  shortLabel: string;
  displayMark: string;
}

export const ZHUYIN_TONES: ToneButtonDef[] = [
  { tone: '', label: '一聲', shortLabel: '一', displayMark: 'ˉ' },
  { tone: 'ˊ', label: '二聲', shortLabel: 'ˊ', displayMark: 'ˊ' },
  { tone: 'ˇ', label: '三聲', shortLabel: 'ˇ', displayMark: 'ˇ' },
  { tone: 'ˋ', label: '四聲', shortLabel: 'ˋ', displayMark: 'ˋ' },
  { tone: '˙', label: '輕聲', shortLabel: '˙', displayMark: '˙' },
];

export interface SyllableDraft {
  initial: string | null;
  medial: string | null;
  final: string | null;
}

export const EMPTY_SYLLABLE_DRAFT: SyllableDraft = {
  initial: null,
  medial: null,
  final: null,
};

interface ParsedBase {
  base: string;
  initial: string | null;
  medial: string | null;
  final: string | null;
  atoms: string[];
}

const TONE_CHAR_SET = new Set<string>(['ˊ', 'ˇ', 'ˋ', '˙']);

export function parseBaseSyllable(base: string): ParsedBase {
  let i = 0;
  let initial: string | null = null;
  let medial: string | null = null;
  let final: string | null = null;
  if (i < base.length && INITIAL_SET.has(base[i])) {
    initial = base[i];
    i += 1;
  }
  if (i < base.length && MEDIAL_SET.has(base[i])) {
    medial = base[i];
    i += 1;
  }
  if (i < base.length && FINAL_SET.has(base[i])) {
    final = base[i];
    i += 1;
  }
  const atoms: string[] = [];
  if (initial) atoms.push(initial);
  if (medial) atoms.push(medial);
  if (final) atoms.push(final);
  return { base, initial, medial, final, atoms };
}

export function splitTonedSyllable(toned: string): { base: string; tone: ZhuyinTone } {
  const trimmed = toned.trim();
  if (!trimmed) return { base: '', tone: '' };
  if (trimmed.startsWith('˙')) {
    return { base: trimmed.slice(1), tone: '˙' };
  }
  const last = trimmed[trimmed.length - 1];
  if (TONE_CHAR_SET.has(last)) {
    return { base: trimmed.slice(0, -1), tone: last as ZhuyinTone };
  }
  return { base: trimmed, tone: '' };
}

export function formatTonedSyllableDisplay(toned: string): string {
  const { base, tone } = splitTonedSyllable(toned);
  if (!base) return '';
  if (tone === '˙') return `˙${base}`;
  if (tone === '') return `${base}ˉ`;
  return `${base}${tone}`;
}

export function draftToBase(draft: SyllableDraft): string {
  return `${draft.initial ?? ''}${draft.medial ?? ''}${draft.final ?? ''}`;
}

// Precompute valid Taiwan Zhuyin bases & tone maps once on load
const TONES_BY_BASE = new Map<string, Set<ZhuyinTone>>();
const PARSED_BASES: ParsedBase[] = [];

for (const tonedKey of Object.keys(ZHUYIN_CHAR_MAP)) {
  const { base, tone } = splitTonedSyllable(tonedKey);
  if (!base) continue;
  let toneSet = TONES_BY_BASE.get(base);
  if (!toneSet) {
    toneSet = new Set<ZhuyinTone>();
    TONES_BY_BASE.set(base, toneSet);
    PARSED_BASES.push(parseBaseSyllable(base));
  }
  toneSet.add(tone);
}

/** Get valid frequency-sorted Traditional Chinese single characters for a toned syllable */
export function getSingleCharCandidates(tonedSyllable: string, limit = 24): string[] {
  const chars = ZHUYIN_CHAR_MAP[tonedSyllable];
  if (!chars) return [];
  return Array.from(chars).slice(0, limit);
}

/** Check whether a syllable base can be spelled using the unlocked pool symbols (plus optional wildcards) */
function isBaseReachableInPool(
  parsed: ParsedBase,
  unlockedPool: Set<string>,
  wildcardCount: number,
): boolean {
  let missing = 0;
  for (const atom of parsed.atoms) {
    if (!unlockedPool.has(atom)) {
      missing += 1;
      if (missing > wildcardCount) return false;
    }
  }
  return true;
}

export interface ZhuyinKeyboardLighting {
  litSymbols: Set<string>;
  litTones: Set<ZhuyinTone>;
  selectedSymbols: Set<string>;
  draftBase: string;
  canCommitTone: boolean;
}

/**
 * Computes which Zhuyin tiles and tone buttons should light up vs dim
 * given the current partial syllable draft and the player's unlocked Zhuyin pool.
 */
export function computeZhuyinKeyboardLighting(
  draft: SyllableDraft,
  unlockedPool: Set<string>,
  wildcardCount = 0,
): ZhuyinKeyboardLighting {
  const litSymbols = new Set<string>();
  const litTones = new Set<ZhuyinTone>();
  const selectedSymbols = new Set<string>();

  if (draft.initial) selectedSymbols.add(draft.initial);
  if (draft.medial) selectedSymbols.add(draft.medial);
  if (draft.final) selectedSymbols.add(draft.final);

  const draftBase = draftToBase(draft);

  // Filter all valid Mandarin syllables that are reachable with the player's unlocked pool
  const reachableBases = PARSED_BASES.filter((b) =>
    isBaseReachableInPool(b, unlockedPool, wildcardCount),
  );

  // 1. Valid tones for the exact current draft base (if complete)
  if (draftBase) {
    const validTones = TONES_BY_BASE.get(draftBase);
    if (validTones) {
      for (const t of validTones) {
        litTones.add(t);
      }
    }
  }

  // 2. Which Zhuyin tiles can validly be tapped next?
  if (!draft.initial && !draft.medial && !draft.final) {
    // Empty draft: light every unlocked symbol that can start at least one reachable syllable
    for (const b of reachableBases) {
      if (b.initial && unlockedPool.has(b.initial)) {
        litSymbols.add(b.initial);
      } else if (!b.initial && b.medial && unlockedPool.has(b.medial)) {
        litSymbols.add(b.medial);
      } else if (!b.initial && !b.medial && b.final && unlockedPool.has(b.final)) {
        litSymbols.add(b.final);
      }
    }
  } else if (draft.initial && !draft.medial && !draft.final) {
    // Initial chosen (e.g. ㄅ or ㄕ):
    // - Keep selected initial active (tapping again deselects it)
    // - Dim all other initials
    // - Light valid medials (where init + med + anyFinal is reachable)
    // - Light valid finals (where init + null + fin is reachable)
    litSymbols.add(draft.initial);
    for (const b of reachableBases) {
      if (b.initial !== draft.initial) continue;
      if (b.medial && unlockedPool.has(b.medial)) {
        litSymbols.add(b.medial);
      }
      if (!b.medial && b.final && unlockedPool.has(b.final)) {
        litSymbols.add(b.final);
      }
    }
  } else if (draft.medial && !draft.final) {
    // Medial chosen (with or without initial, e.g. ㄅㄧ or ㄧ):
    // - Keep selected initial & medial active
    // - Dim other initials & other medials
    // - Light ONLY finals where (draft.initial, draft.medial, fin) is a valid reachable syllable
    if (draft.initial) litSymbols.add(draft.initial);
    litSymbols.add(draft.medial);
    for (const b of reachableBases) {
      if (b.initial !== draft.initial || b.medial !== draft.medial) continue;
      if (b.final && unlockedPool.has(b.final)) {
        litSymbols.add(b.final);
      }
    }
  } else if (draft.final) {
    // Final chosen: syllable atoms are complete — only selected atoms stay lit so user taps a tone
    if (draft.initial) litSymbols.add(draft.initial);
    if (draft.medial) litSymbols.add(draft.medial);
    litSymbols.add(draft.final);
  }

  return {
    litSymbols,
    litTones,
    selectedSymbols,
    draftBase,
    canCommitTone: litTones.size > 0,
  };
}

/**
 * Apply a click on an unlocked Zhuyin tile to the current SyllableDraft.
 * Clicking an already-selected tile toggles it off (and clears dependent later slots).
 */
export function applyZhuyinTileToDraft(
  draft: SyllableDraft,
  symbol: string,
): SyllableDraft {
  if (INITIAL_SET.has(symbol)) {
    if (draft.initial === symbol) {
      return EMPTY_SYLLABLE_DRAFT;
    }
    return { initial: symbol, medial: null, final: null };
  }
  if (MEDIAL_SET.has(symbol)) {
    if (draft.medial === symbol) {
      return { initial: draft.initial, medial: null, final: null };
    }
    return { initial: draft.initial, medial: symbol, final: null };
  }
  if (FINAL_SET.has(symbol)) {
    if (draft.final === symbol) {
      return { initial: draft.initial, medial: draft.medial, final: null };
    }
    return { initial: draft.initial, medial: draft.medial, final: symbol };
  }
  return draft;
}

/** Remove the rightmost atom from a SyllableDraft */
export function backspaceDraft(draft: SyllableDraft): SyllableDraft {
  if (draft.final) return { ...draft, final: null };
  if (draft.medial) return { ...draft, medial: null };
  if (draft.initial) return { ...draft, initial: null };
  return EMPTY_SYLLABLE_DRAFT;
}

/** Helper to check if a given symbol belongs to any of the standard Zhuyin groups */
export function isKnownZhuyinAtom(sym: string): boolean {
  return (
    (ZHUYIN_INITIALS as readonly string[]).includes(sym) ||
    (ZHUYIN_MEDIALS as readonly string[]).includes(sym) ||
    (ZHUYIN_FINALS as readonly string[]).includes(sym)
  );
}
