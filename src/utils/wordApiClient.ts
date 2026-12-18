import {
  isCuratedBibleWord,
  isMoedictDefinitionBiblical,
  lookupCuratedBibleTerm,
  validateBibleVerseRecords,
} from '../shared/bibleClassifier.ts';
import {
  ALL_ZHUYIN_SYMBOLS,
  DICTIONARY,
  OFFLINE_WORD_BY_TEXT,
  computeWordPower,
  decomposeSyllableToAtoms,
} from '../shared/dictionary.ts';
import type {
  CharZhuyinCheck,
  DictionarySettings,
  WordCategory,
  WordVerificationResult,
} from '../shared/types.ts';
import { ZHUYIN_CHAR_MAP } from '../shared/zhuyinCharData.ts';
import { getSingleCharCandidates, splitTonedSyllable } from '../shared/zhuyinPhonetics.ts';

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

type BackendAvailability = 'unknown' | 'available' | 'unavailable';
let backendState: BackendAvailability = 'unknown';

export function isBackendUnavailable(): boolean {
  return backendState === 'unavailable';
}

// Lazy reverse char -> tone-free Zhuyin readings map from bundled ZHUYIN_CHAR_MAP
let cachedCharToProns: Map<string, string[]> | null = null;
function getCharToPronsMap(): Map<string, string[]> {
  if (cachedCharToProns) return cachedCharToProns;
  const map = new Map<string, string[]>();
  for (const [tonedSyl, charsStr] of Object.entries(ZHUYIN_CHAR_MAP)) {
    const base = splitTonedSyllable(tonedSyl).base;
    if (!base) continue;
    for (const ch of charsStr) {
      let list = map.get(ch);
      if (!list) {
        list = [base];
        map.set(ch, list);
      } else if (!list.includes(base)) {
        list.push(base);
      }
    }
  }
  cachedCharToProns = map;
  return map;
}

// Curated offline index from DICTIONARY
const curatedByBaseKey = new Map<string, string[]>();
const curatedMetaMap = new Map<string, { isBible: boolean; isIdiom: boolean }>();
for (const entry of DICTIONARY) {
  curatedMetaMap.set(entry.word, {
    isBible: Boolean(entry.isBible || entry.category === 'bible'),
    isIdiom: Boolean(entry.isIdiom || entry.category === 'idiom'),
  });
  const baseKey = entry.syllables.join(' ');
  const list = curatedByBaseKey.get(baseKey) ?? [];
  if (!list.includes(entry.word)) list.push(entry.word);
  curatedByBaseKey.set(baseKey, list);
}

// Lazy-loaded 78,000+ Taiwan Chewing phrase index (fetched ONLY when backend /api/* is absent, e.g. GitHub Pages)
interface StaticPhraseDb {
  byTonedKey: Record<string, string>;
  byBaseKey: Map<string, string[]>;
  wordToReadings: Map<string, string[][]>;
}

let staticPhraseDb: StaticPhraseDb | null = null;
let staticPhrasePromise: Promise<StaticPhraseDb> | null = null;

async function loadStaticPhraseDb(): Promise<StaticPhraseDb> {
  if (staticPhraseDb) return staticPhraseDb;
  if (staticPhrasePromise) return staticPhrasePromise;

  staticPhrasePromise = (async () => {
    const byBaseKey = new Map<string, string[]>();
    const wordToReadings = new Map<string, string[][]>();
    let byTonedKey: Record<string, string> = {};

    try {
      const baseUrl = import.meta.env?.BASE_URL || '/';
      const url = `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}zhuyinPhraseIndex.json`;
      const res = await fetch(url);
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('json') || !ct.includes('text/html')) {
          byTonedKey = (await res.json()) as Record<string, string>;
          for (const [tonedKey, wordsPipe] of Object.entries(byTonedKey)) {
            const baseSyllables = tonedKey.split(' ').map((s) => splitTonedSyllable(s).base);
            const baseKey = baseSyllables.join(' ');
            const words = wordsPipe.split('|');

            let baseBucket = byBaseKey.get(baseKey);
            if (!baseBucket) {
              baseBucket = [];
              byBaseKey.set(baseKey, baseBucket);
            }

            for (const w of words) {
              if (!w) continue;
              if (baseBucket.length < 18 && !baseBucket.includes(w)) {
                baseBucket.push(w);
              }
              let readings = wordToReadings.get(w);
              if (!readings) {
                readings = [baseSyllables];
                wordToReadings.set(w, readings);
              } else if (
                readings.length < 4 &&
                !readings.some((r) => r.join('|') === baseSyllables.join('|'))
              ) {
                readings.push(baseSyllables);
              }
            }
          }
        }
      }
    } catch {
      // Fall back gracefully to bundled DICTIONARY + ZHUYIN_CHAR_MAP
    }

    staticPhraseDb = { byTonedKey, byBaseKey, wordToReadings };
    return staticPhraseDb;
  })();

  return staticPhrasePromise;
}

// Optional browser-direct Moedict CORS lookup cache (for definitions / rare idioms on GitHub Pages)
interface DirectMoedictEntry {
  status: 'found' | 'not_found' | 'offline';
  readings: string[][];
  def: string;
}
const directMoedictCache = new Map<string, DirectMoedictEntry>();

function parseMoedictBopo(rawBopo: string, expectedLen: number): string[][] {
  if (!rawBopo) return [];
  const cleaned = rawBopo
    .replace(/（[^）]*）/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[ˊˇˋ˙ˉ]/g, '')
    .trim();
  const variants = cleaned
    .split(/[、；;，,]|或/)
    .map((v) => v.trim())
    .filter(Boolean);
  const results: string[][] = [];
  for (const v of variants) {
    const tokens = v
      .split(/[\s\u3000]+/)
      .map((tok) =>
        Array.from(tok)
          .filter((c) => ALL_ZHUYIN_SYMBOLS.has(c))
          .join(''),
      )
      .filter(Boolean);
    if (tokens.length === expectedLen) {
      results.push(tokens);
    }
  }
  return results;
}

async function tryDirectMoedictLookup(word: string, charLen: number): Promise<DirectMoedictEntry> {
  const cached = directMoedictCache.get(word);
  if (cached) return cached;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2400);
  try {
    const res = await fetch(`https://www.moedict.tw/uni/${encodeURIComponent(word)}`, {
      signal: controller.signal,
    });
    if (res.status === 404) {
      const entry: DirectMoedictEntry = { status: 'not_found', readings: [], def: '' };
      directMoedictCache.set(word, entry);
      return entry;
    }
    if (!res.ok) return { status: 'offline', readings: [], def: '' };
    const data = (await res.json()) as {
      heteronyms?: Array<{
        bopomofo?: string;
        definitions?: Array<{ def?: string }>;
      }>;
    };
    if (!data?.heteronyms?.length) {
      const entry: DirectMoedictEntry = { status: 'not_found', readings: [], def: '' };
      directMoedictCache.set(word, entry);
      return entry;
    }
    const readings: string[][] = [];
    let firstDef = '';
    for (const h of data.heteronyms) {
      if (h.bopomofo) {
        for (const r of parseMoedictBopo(h.bopomofo, charLen)) {
          if (!readings.some((e) => e.join('|') === r.join('|'))) readings.push(r);
        }
      }
      if (!firstDef && h.definitions?.[0]?.def) {
        firstDef = h.definitions[0].def.replace(/`([^~]+)~/g, '$1').trim().slice(0, 90);
      }
    }
    const entry: DirectMoedictEntry = {
      status: 'found',
      readings,
      def: firstDef || '教育部重編國語辭典收錄詞彙',
    };
    directMoedictCache.set(word, entry);
    return entry;
  } catch {
    return { status: 'offline', readings: [], def: '' };
  } finally {
    clearTimeout(timer);
  }
}

// Browser-direct FHL 信望愛和合本聖經 CORS lookup cache (works on GitHub Pages with no backend!)
interface DirectBibleEntry {
  status: 'found' | 'not_found' | 'offline';
  count: number;
  ref: string;
  snippet: string;
}
const directBibleCache = new Map<string, DirectBibleEntry>();

interface DirectFhlResponse {
  status?: string;
  record_count?: number;
  record?: Array<{
    chineses?: string;
    chap?: number | string;
    sec?: number | string;
    bible_text?: string;
  }>;
}

async function tryDirectFhlBibleLookup(word: string): Promise<DirectBibleEntry> {
  const cached = directBibleCache.get(word);
  if (cached) return cached;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2800);
  try {
    const url = `https://bible.fhl.net/json/se.php?VERSION=unv&orig=0&q=${encodeURIComponent(word)}&RANGE=0&limit=20&gb=0`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return { status: 'offline', count: 0, ref: '', snippet: '' };
    const data = (await res.json()) as DirectFhlResponse;
    const records = Array.isArray(data.record) ? data.record : [];

    if (records.length > 0) {
      const validated = validateBibleVerseRecords(word, records);
      if (validated.matched) {
        const entry: DirectBibleEntry = {
          status: 'found',
          count: Math.max(validated.cleanMatchCount, data.record_count ?? records.length),
          ref: validated.ref,
          snippet: validated.snippet,
        };
        directBibleCache.set(word, entry);
        return entry;
      }
    }

    const notFound: DirectBibleEntry = { status: 'not_found', count: 0, ref: '', snippet: '' };
    directBibleCache.set(word, notFound);
    return notFound;
  } catch {
    return { status: 'offline', count: 0, ref: '', snippet: '' };
  } finally {
    clearTimeout(timer);
  }
}

function evaluateAtomicPoolMatchLocal(
  chars: string[],
  wordReadings: string[][],
  charPronsMap: Map<string, string[]>,
  poolSymbolSet: Set<string>,
  wildcardAllowance: number,
): {
  charChecks: CharZhuyinCheck[];
  syllables: string[];
  usedSymbols: string[];
  missingSymbolCount: number;
  allKnown: boolean;
} {
  const evaluateCandidate = (syllables: string[]) => {
    let totalMissing = 0;
    const usedSet = new Set<string>();
    const checks: CharZhuyinCheck[] = [];

    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const pron = syllables[i] ?? '';
      if (!pron) {
        checks.push({ ch, pron: '?', ok: false, missing: ['?'] });
        totalMissing += 99;
        continue;
      }
      const atoms = decomposeSyllableToAtoms(pron);
      const missing: string[] = [];
      for (const a of atoms) {
        if (poolSymbolSet.has(a)) {
          usedSet.add(a);
        } else {
          missing.push(a);
        }
      }
      totalMissing += missing.length;
      checks.push({ ch, pron, ok: missing.length === 0, missing });
    }
    return { checks, syllables, usedSymbols: Array.from(usedSet), totalMissing };
  };

  let best: ReturnType<typeof evaluateCandidate> | null = null;
  for (const reading of wordReadings) {
    if (reading.length === chars.length) {
      const res = evaluateCandidate(reading);
      if (!best || res.totalMissing < best.totalMissing) best = res;
    }
  }

  const optimalPerChar: string[] = [];
  let allCharsHavePron = true;
  for (const ch of chars) {
    const prons = charPronsMap.get(ch) ?? [];
    if (prons.length === 0) {
      allCharsHavePron = false;
      optimalPerChar.push('');
      continue;
    }
    let bestPron = prons[0];
    let bestMissing = Infinity;
    for (const p of prons) {
      const atoms = decomposeSyllableToAtoms(p);
      const missCount = atoms.filter((a) => !poolSymbolSet.has(a)).length;
      if (missCount < bestMissing) {
        bestMissing = missCount;
        bestPron = p;
      }
    }
    optimalPerChar.push(bestPron);
  }

  const perCharRes = evaluateCandidate(optimalPerChar);
  if (!best || perCharRes.totalMissing < best.totalMissing) best = perCharRes;

  const allKnown =
    best.checks.every((c) => c.pron !== '?') && (wordReadings.length > 0 || allCharsHavePron);

  let remainingWilds = wildcardAllowance;
  const finalChecks: CharZhuyinCheck[] = best.checks.map((c) => {
    if (c.ok || c.pron === '?') return c;
    if (c.missing.length <= remainingWilds) {
      remainingWilds -= c.missing.length;
      return { ...c, ok: true, usedWildcard: true };
    }
    return c;
  });

  const uncoveredMissing = finalChecks.reduce((sum, c) => (c.ok ? sum : sum + c.missing.length), 0);

  return {
    charChecks: finalChecks,
    syllables: best.syllables,
    usedSymbols: best.usedSymbols,
    missingSymbolCount: uncoveredMissing,
    allKnown,
  };
}

async function verifyWordLocalFallback(params: {
  word: string;
  poolSymbols: string[];
  dictSettings: DictionarySettings;
  usedWords?: string[];
  wildcardAllowance?: number;
}): Promise<WordVerificationResult> {
  const normalized = params.word
    .replace(/[\s\u3000.,!?;:'"「」『』（）()【】\-_]/g, '')
    .trim();
  const chars = Array.from(normalized);
  const wildcardAllowance = Math.max(0, params.wildcardAllowance ?? 0);
  const errors: string[] = [];

  if (chars.length === 0) {
    return {
      word: '',
      valid: false,
      category: 'general',
      isBible: false,
      isIdiom: false,
      syllables: [],
      usedSymbols: [],
      basePower: 0,
      dictStatus: 'not_found',
      dictDef: '',
      bibleStatus: 'not_found',
      bibleCount: 0,
      bibleRef: '',
      bibleSnippet: '',
      charChecks: [],
      missingSymbolCount: 0,
      wildcardAllowance,
      errors: ['請輸入至少 2 個繁體中文字詞。'],
    };
  }

  const nonCjk = chars.filter((c) => !/[\u4e00-\u9fff]/.test(c));
  if (nonCjk.length > 0) {
    errors.push(`請輸入純繁體中文字詞（包含非中文字元：${nonCjk.join('')}）。`);
  }
  if (chars.length < 2) {
    errors.push('字數不足：至少需輸入 2 個字以上的詞語。');
  }
  if (params.usedWords?.includes(normalized)) {
    errors.push(`本場已重複：「${normalized}」已在本場戰鬥中使用過，請換一個詞！`);
  }
  if (chars.length >= 2 && new Set(chars).size === 1) {
    errors.push(`不可使用同字疊字湊詞（「${normalized}」）。`);
  }

  const db = await loadStaticPhraseDb();
  const offlineEntry = OFFLINE_WORD_BY_TEXT.get(normalized);
  const curatedBible = lookupCuratedBibleTerm(normalized);
  const phraseReadings = db.wordToReadings.get(normalized) ?? [];

  let dictStatus: 'found' | 'not_found' | 'offline' = 'not_found';
  let dictDef = '';
  const wordReadings: string[][] = [...phraseReadings];

  if (offlineEntry) {
    if (!wordReadings.some((r) => r.join('|') === offlineEntry.syllables.join('|'))) {
      wordReadings.unshift(offlineEntry.syllables);
    }
    if (offlineEntry.category === 'general' || offlineEntry.category === 'idiom') {
      dictStatus = 'found';
      dictDef = offlineEntry.meaning;
    }
  }

  if (phraseReadings.length > 0 && dictStatus !== 'found') {
    dictStatus = 'found';
    dictDef = chars.length >= 4 ? '台灣繁體常用成語／四字詞（離線詞庫）' : '台灣繁體常用詞彙（離線詞庫）';
  }

  let isBibleFound = Boolean(curatedBible);
  let bibleStatus: 'found' | 'not_found' | 'offline' = isBibleFound ? 'found' : 'not_found';
  let bibleCount = isBibleFound ? 1 : 0;
  let bibleRef = curatedBible?.ref ?? '';
  let bibleSnippet = curatedBible?.snippet ?? '';

  // Only query Moedict & FHL Union Bible for words NOT already resolved as a general offline phrase or curated Bible term.
  // Ordinary general words (加大, 大家, 一下, 大地, 之家) are never promoted to 聖經詞 merely via raw verse substring search.
  if (chars.length >= 2 && nonCjk.length === 0) {
    const needMoedict = dictStatus !== 'found';
    const needFhlBible = !isBibleFound && dictStatus !== 'found';
    if (needMoedict || needFhlBible) {
      const [directDict, directBible] = await Promise.all([
        needMoedict ? tryDirectMoedictLookup(normalized, chars.length) : Promise.resolve(null),
        needFhlBible ? tryDirectFhlBibleLookup(normalized) : Promise.resolve(null),
      ]);

      if (directDict?.status === 'found') {
        dictStatus = 'found';
        dictDef = directDict.def;
        for (const r of directDict.readings) {
          if (!wordReadings.some((e) => e.join('|') === r.join('|'))) {
            wordReadings.push(r);
          }
        }
      }

      const isMoedictBibleDef = dictStatus === 'found' && isMoedictDefinitionBiblical(dictDef);
      if (isMoedictBibleDef) {
        isBibleFound = true;
        bibleStatus = 'found';
        bibleCount = Math.max(1, directBible?.count ?? 1);
        bibleRef = directBible?.ref || '聖經／信仰詞彙';
        bibleSnippet = directBible?.snippet || dictDef;
      } else if (dictStatus !== 'found' && directBible?.status === 'found') {
        isBibleFound = true;
        bibleStatus = 'found';
        bibleCount = directBible.count;
        bibleRef = directBible.ref;
        bibleSnippet = directBible.snippet;
      } else if (directBible?.status === 'offline' && !isBibleFound) {
        bibleStatus = 'offline';
      }
    }
  }

  const isDictFound = dictStatus === 'found';
  const isWordVerified = isDictFound || isBibleFound;

  if (chars.length >= 2 && nonCjk.length === 0 && !isWordVerified) {
    errors.push(`查無此詞：離線台灣詞庫、教育部辭典與和合本聖經皆未收錄「${normalized}」。`);
  }

  const isIdiom = chars.length >= 4 && isDictFound;
  const isBible = isBibleFound;
  const isGeneral = isDictFound && !isIdiom;

  let category: WordCategory = 'general';
  if (isIdiom && params.dictSettings.idiom) category = 'idiom';
  else if (isBible && params.dictSettings.bible) category = 'bible';
  else if (isGeneral && params.dictSettings.general) category = 'general';
  else if (isIdiom) category = 'idiom';
  else if (isBible) category = 'bible';

  if (isWordVerified) {
    const allowedByRoom =
      (isBible && params.dictSettings.bible) ||
      (isIdiom && params.dictSettings.idiom) ||
      (isGeneral && params.dictSettings.general);

    if (!allowedByRoom) {
      const enabledNames = [
        params.dictSettings.general && '一般常用詞',
        params.dictSettings.bible && '聖經詞語',
        params.dictSettings.idiom && '四字成語',
      ]
        .filter(Boolean)
        .join('、');
      errors.push(`主題未啟用：本場僅開放「${enabledNames}」，「${normalized}」不屬於目前開放主題。`);
    }
  }

  const charPronsMap = getCharToPronsMap();
  const poolSet = new Set(params.poolSymbols);
  const matchEval = evaluateAtomicPoolMatchLocal(
    chars,
    wordReadings,
    charPronsMap,
    poolSet,
    wildcardAllowance,
  );

  if (!matchEval.allKnown && nonCjk.length === 0 && chars.length >= 2) {
    const unknowns = matchEval.charChecks.filter((c) => c.pron === '?').map((c) => c.ch);
    errors.push(`無法解析注音：「${unknowns.join('、')}」查無注音讀音。`);
  } else if (matchEval.missingSymbolCount > 0 && nonCjk.length === 0) {
    const badParts = matchEval.charChecks
      .filter((c) => !c.ok && c.pron !== '?')
      .map((c) => `「${c.ch}(${c.pron})」缺 ${c.missing.join('、')}`);
    errors.push(`注音不符你的個人卡池：${badParts.join('；')}`);
  }

  const isBibleAndIdiom = isBible && isIdiom;
  const basePower = computeWordPower(category, chars.length, isBibleAndIdiom);

  return {
    word: normalized,
    valid: errors.length === 0,
    category,
    isBible,
    isIdiom,
    syllables: matchEval.syllables,
    usedSymbols: matchEval.usedSymbols,
    basePower,
    dictStatus,
    dictDef,
    bibleStatus,
    bibleCount,
    bibleRef,
    bibleSnippet,
    charChecks: matchEval.charChecks,
    missingSymbolCount: matchEval.missingSymbolCount,
    wildcardAllowance,
    errors,
  };
}

export async function verifyWordWithFallback(params: {
  word: string;
  poolSymbols: string[];
  dictSettings: DictionarySettings;
  usedWords?: string[];
  wildcardAllowance?: number;
}): Promise<WordVerificationResult> {
  if (backendState !== 'unavailable') {
    try {
      const res = await fetch('/api/verify-word', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        backendState = 'available';
        return (await res.json()) as WordVerificationResult;
      }
      if (res.status === 404 || res.status === 405 || !ct.includes('application/json')) {
        backendState = 'unavailable';
      }
    } catch {
      backendState = 'unavailable';
    }
  }

  return verifyWordLocalFallback(params);
}

async function lookupZhuyinCandidatesLocalFallback(params: {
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

  const activeCharSyllable = cleanSyllables[0];
  const chars = getSingleCharCandidates(activeCharSyllable, 24);

  if (cleanSyllables.length < 2) {
    return { words: [], chars, activeCharSyllable };
  }

  const db = await loadStaticPhraseDb();
  const allAtoms = cleanSyllables.flatMap((s) =>
    decomposeSyllableToAtoms(splitTonedSyllable(s).base),
  );
  const hitsWeakness = allAtoms.some((atom) => weaknessSet.has(atom));

  const seen = new Set<string>();
  const rawWords: string[] = [];

  // 1. Exact-tone 78k Taiwan Chewing phrase lookup
  const exactKey = cleanSyllables.join(' ');
  const localExact = db.byTonedKey[exactKey];
  if (localExact) {
    for (const w of localExact.split('|')) {
      if (w && !seen.has(w)) {
        seen.add(w);
        rawWords.push(w);
      }
    }
  }

  // 2. Curated RPG / Bible / Idiom dictionary by tone-free base key
  const baseKey = cleanSyllables.map((s) => splitTonedSyllable(s).base).join(' ');
  const curatedMatches = curatedByBaseKey.get(baseKey);
  if (curatedMatches) {
    for (const w of curatedMatches) {
      if (!seen.has(w)) {
        seen.add(w);
        rawWords.push(w);
      }
    }
  }

  // 3. Tone-free fallback from 78k phrase index if exact tone returned < 4 results
  if (rawWords.length < 4) {
    const looseMatches = db.byBaseKey.get(baseKey);
    if (looseMatches) {
      for (const w of looseMatches) {
        if (!seen.has(w)) {
          seen.add(w);
          rawWords.push(w);
          if (rawWords.length >= 16) break;
        }
      }
    }
  }

  const words: ZhuyinWordCandidate[] = rawWords
    .map((word) => {
      const meta = curatedMetaMap.get(word);
      const isBible = Boolean(meta?.isBible || isCuratedBibleWord(word));
      const isIdiom = Boolean(meta?.isIdiom || Array.from(word).length >= 4);
      return {
        word,
        used: usedSet.has(word),
        isBible,
        isIdiom,
        hitsWeakness,
      };
    })
    .sort((a, b) => Number(a.used) - Number(b.used))
    .slice(0, 18);

  return { words, chars, activeCharSyllable };
}

export async function lookupZhuyinCandidatesWithFallback(
  params: {
    syllables: string[];
    usedWords?: string[];
    bossWeaknessSymbols?: string[];
  },
  signal?: AbortSignal,
): Promise<ZhuyinCandidateResponse> {
  if (backendState !== 'unavailable') {
    try {
      const res = await fetch('/api/zhuyin-candidates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify(params),
      });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        backendState = 'available';
        return (await res.json()) as ZhuyinCandidateResponse;
      }
      if (res.status === 404 || res.status === 405 || !ct.includes('application/json')) {
        backendState = 'unavailable';
      }
    } catch (err) {
      if (signal?.aborted) {
        return { words: [], chars: [], activeCharSyllable: null };
      }
      backendState = 'unavailable';
    }
  }

  if (signal?.aborted) {
    return { words: [], chars: [], activeCharSyllable: null };
  }
  return lookupZhuyinCandidatesLocalFallback(params);
}
