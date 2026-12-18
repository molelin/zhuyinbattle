import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isCuratedBibleWord } from '../shared/bibleClassifier.ts';
import { DICTIONARY, decomposeSyllableToAtoms } from '../shared/dictionary.ts';
import { getSingleCharCandidates, splitTonedSyllable } from '../shared/zhuyinPhonetics.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface ZhuyinWordCandidate {
  word: string;
  used: boolean;
  isBible?: boolean;
  isIdiom?: boolean;
  hitsWeakness?: boolean;
}

export interface ZhuyinCandidateResponse {
  words: ZhuyinWordCandidate[];
  chars: string[];
  activeCharSyllable: string | null;
}

// Load Taiwan Chewing phrase index once into memory (78,000+ toned Taiwan Traditional Chinese phrases)
let phraseIndex: Record<string, string> = {};
try {
  const raw = fs.readFileSync(path.join(__dirname, 'zhuyinPhraseIndex.json'), 'utf8');
  phraseIndex = JSON.parse(raw) as Record<string, string>;
} catch {
  phraseIndex = {};
}

// Also build a tone-free fallback index from DICTIONARY & phraseIndex for Taiwan/Mainland tone variations
const offlineByBaseKey = new Map<string, string[]>();
const wordMetaMap = new Map<string, { isBible: boolean; isIdiom: boolean }>();

for (const entry of DICTIONARY) {
  wordMetaMap.set(entry.word, {
    isBible: Boolean(entry.isBible || entry.category === 'bible'),
    isIdiom: Boolean(entry.isIdiom || entry.category === 'idiom'),
  });
  const baseKey = entry.syllables.join(' ');
  const list = offlineByBaseKey.get(baseKey) ?? [];
  if (!list.includes(entry.word)) list.push(entry.word);
  offlineByBaseKey.set(baseKey, list);
}

// Zhuyin base -> Hanyu Pinyin conversion for optional live Google Input Tools fallback
const INITIAL_TO_PINYIN: Record<string, string> = {
  ㄅ: 'b', ㄆ: 'p', ㄇ: 'm', ㄈ: 'f',
  ㄉ: 'd', ㄊ: 't', ㄋ: 'n', ㄌ: 'l',
  ㄍ: 'g', ㄎ: 'k', ㄏ: 'h',
  ㄐ: 'j', ㄑ: 'q', ㄒ: 'x',
  ㄓ: 'zh', ㄔ: 'ch', ㄕ: 'sh', ㄖ: 'r',
  ㄗ: 'z', ㄘ: 'c', ㄙ: 's',
};

const STANDALONE_INITIALS = new Set(['ㄓ', 'ㄔ', 'ㄕ', 'ㄖ', 'ㄗ', 'ㄘ', 'ㄙ']);

const RIME_TO_PINYIN: Record<string, string> = {
  ㄚ: 'a', ㄛ: 'o', ㄜ: 'e', ㄝ: 'e',
  ㄞ: 'ai', ㄟ: 'ei', ㄠ: 'ao', ㄡ: 'ou',
  ㄢ: 'an', ㄣ: 'en', ㄤ: 'ang', ㄥ: 'eng', ㄦ: 'er',
  ㄧ: 'i', ㄧㄚ: 'ia', ㄧㄛ: 'io', ㄧㄝ: 'ie', ㄧㄞ: 'iai',
  ㄧㄠ: 'iao', ㄧㄡ: 'iu', ㄧㄢ: 'ian', ㄧㄣ: 'in', ㄧㄤ: 'iang', ㄧㄥ: 'ing',
  ㄨ: 'u', ㄨㄚ: 'ua', ㄨㄛ: 'uo', ㄨㄞ: 'uai', ㄨㄟ: 'ui',
  ㄨㄢ: 'uan', ㄨㄣ: 'un', ㄨㄤ: 'uang', ㄨㄥ: 'ong',
  ㄩ: 'v', ㄩㄝ: 've', ㄩㄢ: 'van', ㄩㄣ: 'vn', ㄩㄥ: 'iong',
};

const ZERO_INITIAL_RIME_TO_PINYIN: Record<string, string> = {
  ㄧ: 'yi', ㄧㄚ: 'ya', ㄧㄛ: 'yo', ㄧㄝ: 'ye', ㄧㄞ: 'yai',
  ㄧㄠ: 'yao', ㄧㄡ: 'you', ㄧㄢ: 'yan', ㄧㄣ: 'yin', ㄧㄤ: 'yang', ㄧㄥ: 'ying',
  ㄨ: 'wu', ㄨㄚ: 'wa', ㄨㄛ: 'wo', ㄨㄞ: 'wai', ㄨㄟ: 'wei',
  ㄨㄢ: 'wan', ㄨㄣ: 'wen', ㄨㄤ: 'wang', ㄨㄥ: 'weng',
  ㄩ: 'yu', ㄩㄝ: 'yue', ㄩㄢ: 'yuan', ㄩㄣ: 'yun', ㄩㄥ: 'yong',
};

function zhuyinBaseToPinyin(base: string): string {
  if (!base) return '';
  const first = base[0];
  const initPy = INITIAL_TO_PINYIN[first];
  if (initPy) {
    const rest = base.slice(1);
    if (!rest) {
      return STANDALONE_INITIALS.has(first) ? `${initPy}i` : initPy;
    }
    let rimePy = RIME_TO_PINYIN[rest] ?? '';
    if ((first === 'ㄐ' || first === 'ㄑ' || first === 'ㄒ') && rimePy.startsWith('v')) {
      rimePy = `u${rimePy.slice(1)}`;
    }
    if ((first === 'ㄅ' || first === 'ㄆ' || first === 'ㄇ' || first === 'ㄈ') && rest === 'ㄛ') {
      rimePy = 'o';
    }
    return `${initPy}${rimePy}`;
  }
  return ZERO_INITIAL_RIME_TO_PINYIN[base] ?? RIME_TO_PINYIN[base] ?? '';
}

function toneToNumber(tone: string): string {
  if (tone === 'ˊ') return '2';
  if (tone === 'ˇ') return '3';
  if (tone === 'ˋ') return '4';
  if (tone === '˙') return '5';
  return '1';
}

const googleImeCache = new Map<string, string[]>();

async function queryGoogleImeFallback(tonedSyllables: string[]): Promise<string[]> {
  if (tonedSyllables.length < 2 || tonedSyllables.length > 5) return [];
  const cacheKey = tonedSyllables.join(' ');
  const cached = googleImeCache.get(cacheKey);
  if (cached) return cached;

  const parsed = tonedSyllables.map((s) => {
    const { base, tone } = splitTonedSyllable(s);
    const py = zhuyinBaseToPinyin(base).replace(/v/g, 'u');
    return { py, pyToned: `${py}${toneToNumber(tone)}` };
  });

  if (parsed.some((p) => !p.py)) return [];
  const joinedPy = parsed.map((p) => p.py).join('');
  const targetAnnotation = parsed.map((p) => p.pyToned).join(' ');

  try {
    const url = `https://inputtools.google.com/request?text=${encodeURIComponent(joinedPy)}&itc=zh-hant-t-i0-pinyin&num=16&cp=0&cs=1&ie=utf-8&oe=utf-8`;
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return [];
    const data = (await res.json()) as unknown[];
    if (!Array.isArray(data) || data[0] !== 'SUCCESS' || !Array.isArray(data[1]) || !Array.isArray(data[1][0])) {
      return [];
    }
    const candidates = (data[1][0][1] as string[]) ?? [];
    const meta = (data[1][0][3] as { annotation?: string[] } | undefined) ?? {};
    const annotations = meta.annotation ?? [];

    const exactMatches: string[] = [];
    const looseMatches: string[] = [];
    const expectedLen = tonedSyllables.length;

    for (let i = 0; i < candidates.length; i++) {
      const word = candidates[i];
      if (!word || Array.from(word).length !== expectedLen) continue;
      if (!/^[\u4e00-\u9fff]+$/.test(word)) continue;
      const ann = (annotations[i] ?? '').trim();
      if (ann === targetAnnotation) {
        exactMatches.push(word);
      } else if (ann.replace(/[1-5]/g, '') === parsed.map((p) => p.py).join(' ')) {
        looseMatches.push(word);
      }
    }

    const combined = exactMatches.length > 0 ? exactMatches : looseMatches.slice(0, 4);
    if (googleImeCache.size > 4000) {
      googleImeCache.clear();
    }
    googleImeCache.set(cacheKey, combined);
    return combined;
  } catch {
    return [];
  }
}

export async function lookupZhuyinCandidates(params: {
  syllables: string[];
  usedWords?: string[];
  bossWeaknessSymbols?: string[];
}): Promise<ZhuyinCandidateResponse> {
  const cleanSyllables = params.syllables
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 5);

  const usedSet = new Set(params.usedWords ?? []);
  const weaknessSet = new Set(params.bossWeaknessSymbols ?? []);

  if (cleanSyllables.length === 0) {
    return { words: [], chars: [], activeCharSyllable: null };
  }

  // Single-character candidates are always for the FIRST pending syllable
  // so the player can either pick a full multi-syllable word OR peel off 1 character at a time.
  const activeCharSyllable = cleanSyllables[0];
  const chars = getSingleCharCandidates(activeCharSyllable, 24);

  if (cleanSyllables.length < 2) {
    return { words: [], chars, activeCharSyllable };
  }

  // Check if any syllable atom hits a Boss Zhuyin weakness
  const allAtoms = cleanSyllables.flatMap((s) =>
    decomposeSyllableToAtoms(splitTonedSyllable(s).base),
  );
  const hitsWeakness = allAtoms.some((atom) => weaknessSet.has(atom));

  const seen = new Set<string>();
  const rawWords: string[] = [];

  // 1. Instant local Taiwan Chewing exact-tone phrase lookup (0.1ms)
  const exactKey = cleanSyllables.join(' ');
  const localExact = phraseIndex[exactKey];
  if (localExact) {
    for (const w of localExact.split('|')) {
      if (w && !seen.has(w)) {
        seen.add(w);
        rawWords.push(w);
      }
    }
  }

  // 2. Check our curated RPG/Bible/Idiom dictionary by tone-free base key
  const baseKey = cleanSyllables.map((s) => splitTonedSyllable(s).base).join(' ');
  const offlineMatches = offlineByBaseKey.get(baseKey);
  if (offlineMatches) {
    for (const w of offlineMatches) {
      if (!seen.has(w)) {
        seen.add(w);
        rawWords.push(w);
      }
    }
  }

  // 3. If fewer than 4 exact matches, query Google Input Tools Traditional Chinese IME (cached)
  if (rawWords.length < 4) {
    const liveMatches = await queryGoogleImeFallback(cleanSyllables);
    for (const w of liveMatches) {
      if (!seen.has(w)) {
        seen.add(w);
        rawWords.push(w);
      }
    }
  }

  const words: ZhuyinWordCandidate[] = rawWords.slice(0, 12).map((word) => {
    const meta = wordMetaMap.get(word);
    return {
      word,
      used: usedSet.has(word),
      isBible: Boolean(meta?.isBible || isCuratedBibleWord(word)),
      isIdiom: meta?.isIdiom,
      hitsWeakness,
    };
  });

  // Sort unused words before already-used words while preserving relative frequency order
  words.sort((a, b) => Number(a.used) - Number(b.used));

  return {
    words,
    chars,
    activeCharSyllable,
  };
}
