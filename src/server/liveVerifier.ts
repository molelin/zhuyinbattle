import {
  isMoedictDefinitionBiblical,
  lookupCuratedBibleTerm,
  validateBibleVerseRecords,
} from '../shared/bibleClassifier.ts';
import {
  ALL_ZHUYIN_SYMBOLS,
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

interface MoedictWordCacheEntry {
  status: 'found' | 'not_found' | 'offline';
  readings: string[][];
  def: string;
}

interface BibleCacheEntry {
  status: 'found' | 'not_found' | 'offline';
  source: 'curated' | 'verse' | 'none';
  count: number;
  ref: string;
  snippet: string;
}

const moedictWordCache = new Map<string, MoedictWordCacheEntry>();
const moedictCharCache = new Map<string, string[] | null>();
const bibleCache = new Map<string, BibleCacheEntry>();

async function fetchWithTimeout(url: string, timeoutMs = 4000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'ZhuyinTravelersRPG/1.0',
        Accept: 'application/json',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Strips tone marks (ˊ ˇ ˋ ˙ ˉ) and Moedict annotations like （又音）/（語音）
 * and splits into an array of clean tone-free syllables.
 */
function parseBopomofoReadings(rawBopo: string, expectedLen: number): string[][] {
  if (!rawBopo) return [];
  // Remove parenthetical annotations such as （語音）, （讀音）, （又音）
  const cleaned = rawBopo
    .replace(/（[^）]*）/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[ˊˇˋ˙ˉ]/g, '')
    .trim();

  // Some entries separate alternate readings with 「或」 or commas/semicolons
  const variants = cleaned.split(/[、；;，,]|或/).map((v) => v.trim()).filter(Boolean);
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
    } else if (expectedLen === 1 && tokens.length >= 1) {
      results.push([tokens[0]]);
    }
  }

  return results;
}

interface MoedictRawPayload {
  title?: string;
  heteronyms?: Array<{
    bopomofo?: string;
    definitions?: Array<{
      def?: string;
      type?: string;
    }>;
  }>;
}

async function fetchMoedictRaw(term: string): Promise<{ status: 'found' | 'not_found' | 'offline'; data?: MoedictRawPayload }> {
  const enc = encodeURIComponent(term);
  const urls = [
    `https://www.moedict.tw/uni/${enc}`,
    `https://www.moedict.tw/a/${enc}.json`,
  ];

  let sawNotFound = false;
  for (const url of urls) {
    try {
      const res = await fetchWithTimeout(url, 3800);
      if (res.status === 404) {
        sawNotFound = true;
        continue;
      }
      if (!res.ok) continue;
      const data = (await res.json()) as MoedictRawPayload;
      if (data && Array.isArray(data.heteronyms) && data.heteronyms.length > 0) {
        return { status: 'found', data };
      }
      sawNotFound = true;
    } catch {
      // Network error or timeout — try next endpoint
    }
  }

  return { status: sawNotFound ? 'not_found' : 'offline' };
}

export async function lookupMoedictWord(word: string): Promise<MoedictWordCacheEntry> {
  const cached = moedictWordCache.get(word);
  if (cached) return cached;

  const chars = Array.from(word);
  const raw = await fetchMoedictRaw(word);
  if (raw.status === 'found' && raw.data?.heteronyms) {
    const readings: string[][] = [];
    let firstDef = '';
    for (const h of raw.data.heteronyms) {
      if (h.bopomofo) {
        for (const r of parseBopomofoReadings(h.bopomofo, chars.length)) {
          const key = r.join('|');
          if (!readings.some((existing) => existing.join('|') === key)) {
            readings.push(r);
          }
        }
      }
      if (!firstDef && Array.isArray(h.definitions) && h.definitions[0]?.def) {
        firstDef = h.definitions[0].def
          .replace(/`([^~]+)~/g, '$1')
          .trim()
          .slice(0, 90);
      }
    }
    const entry: MoedictWordCacheEntry = {
      status: 'found',
      readings,
      def: firstDef || '教育部重編國語辭典收錄詞彙',
    };
    moedictWordCache.set(word, entry);
    return entry;
  }

  if (raw.status === 'not_found') {
    const entry: MoedictWordCacheEntry = { status: 'not_found', readings: [], def: '' };
    moedictWordCache.set(word, entry);
    return entry;
  }

  // Network offline fallback: check local offline lexicon without poisoning cache
  const offline = OFFLINE_WORD_BY_TEXT.get(word);
  if (offline && (offline.category === 'general' || offline.category === 'idiom')) {
    return {
      status: 'found',
      readings: [offline.syllables],
      def: `${offline.meaning}（離線備援辭典）`,
    };
  }
  return { status: 'offline', readings: [], def: '' };
}

export async function lookupMoedictChar(ch: string): Promise<string[] | null> {
  if (moedictCharCache.has(ch)) {
    return moedictCharCache.get(ch) ?? null;
  }

  const raw = await fetchMoedictRaw(ch);
  if (raw.status === 'found' && raw.data?.heteronyms) {
    const prons: string[] = [];
    for (const h of raw.data.heteronyms) {
      if (h.bopomofo) {
        for (const r of parseBopomofoReadings(h.bopomofo, 1)) {
          if (r[0] && !prons.includes(r[0])) {
            prons.push(r[0]);
          }
        }
      }
    }
    if (prons.length > 0) {
      moedictCharCache.set(ch, prons);
      return prons;
    }
  }

  if (raw.status === 'not_found') {
    moedictCharCache.set(ch, null);
    return null;
  }

  return null;
}

interface FhlBibleResponse {
  status?: string;
  record_count?: number;
  record?: Array<{
    chineses?: string;
    chap?: number | string;
    sec?: number | string;
    bible_text?: string;
  }>;
}

export async function lookupUnionBibleWord(word: string): Promise<BibleCacheEntry> {
  const cached = bibleCache.get(word);
  if (cached) return cached;

  // Tier 1: Authoritative curated Bible lexicon (books, people, places, theology, iconic phrases)
  const curated = lookupCuratedBibleTerm(word);
  if (curated) {
    const result: BibleCacheEntry = {
      status: 'found',
      source: 'curated',
      count: 1,
      ref: curated.ref,
      snippet: curated.snippet,
    };
    bibleCache.set(word, result);
    return result;
  }

  // Tier 3: Live FHL Union Bible search with strict two-sided word-boundary & anti-fragment validation
  try {
    const url = `https://bible.fhl.net/json/se.php?VERSION=unv&orig=0&q=${encodeURIComponent(word)}&RANGE=0&limit=20&gb=0`;
    const res = await fetchWithTimeout(url, 4000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as FhlBibleResponse;
    const records = Array.isArray(data.record) ? data.record : [];

    if (records.length > 0) {
      const validated = validateBibleVerseRecords(word, records);
      if (validated.matched) {
        const result: BibleCacheEntry = {
          status: 'found',
          source: 'verse',
          count: Math.max(validated.cleanMatchCount, data.record_count ?? records.length),
          ref: validated.ref,
          snippet: validated.snippet,
        };
        bibleCache.set(word, result);
        return result;
      }
    }

    const notFound: BibleCacheEntry = {
      status: 'not_found',
      source: 'none',
      count: 0,
      ref: '',
      snippet: '',
    };
    bibleCache.set(word, notFound);
    return notFound;
  } catch {
    return { status: 'offline', source: 'none', count: 0, ref: '', snippet: '' };
  }
}

/**
 * Evaluates a word's characters against a player's personal atomic Zhuyin pool (聲母/介音/韻母).
 * Supports polyphonic characters (破音字) and optional BP wildcard allowance!
 */
function evaluateAtomicPoolMatch(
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
  // Build candidate reading arrays to test (word-level readings first, then per-char optimal)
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
      checks.push({
        ch,
        pron,
        ok: missing.length === 0,
        missing,
      });
    }

    return { checks, syllables, usedSymbols: Array.from(usedSet), totalMissing };
  };

  let best: ReturnType<typeof evaluateCandidate> | null = null;

  // 1. Test full word-level readings from MOE dictionary
  for (const reading of wordReadings) {
    if (reading.length === chars.length) {
      const res = evaluateCandidate(reading);
      if (!best || res.totalMissing < best.totalMissing) {
        best = res;
      }
    }
  }

  // 2. Also test greedy optimal per-character reading (critical for Bible phrases & polyphonic chars!)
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
  if (!best || perCharRes.totalMissing < best.totalMissing) {
    best = perCharRes;
  }

  const allKnown = best.checks.every((c) => c.pron !== '?') && (wordReadings.length > 0 || allCharsHavePron);

  // Apply wildcard allowance cleanly to missing symbols (marking those chars as ok via wildcard)
  let remainingWilds = wildcardAllowance;
  const finalChecks: CharZhuyinCheck[] = best.checks.map((c) => {
    if (c.ok || c.pron === '?') return c;
    if (c.missing.length <= remainingWilds) {
      remainingWilds -= c.missing.length;
      return { ...c, ok: true, usedWildcard: true };
    }
    return c;
  });

  const uncoveredMissing = finalChecks.reduce(
    (sum, c) => (c.ok ? sum : sum + c.missing.length),
    0,
  );

  return {
    charChecks: finalChecks,
    syllables: best.syllables,
    usedSymbols: best.usedSymbols,
    missingSymbolCount: uncoveredMissing,
    allKnown,
  };
}

/**
 * Full real-time verification matching Zhuyin Duel's live Taiwan MOE Dictionary + Union Bible engine!
 */
export async function verifyWordLive(params: {
  rawWord: string;
  poolSymbols: string[];
  dictSettings: DictionarySettings;
  usedWords?: string[];
  wildcardAllowance?: number;
}): Promise<WordVerificationResult> {
  const normalized = params.rawWord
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

  // Ensure pure Chinese characters
  const nonCjk = chars.filter((c) => !/[\u4e00-\u9fff]/.test(c));
  if (nonCjk.length > 0) {
    errors.push(`請輸入純繁體中文字詞（包含非中文字元：${nonCjk.join('')}）。`);
  }

  if (chars.length < 2) {
    errors.push('字數不足：至少需輸入 2 個字以上的詞語。');
  }

  // Rule 1: Duplicate check within same battle
  if (params.usedWords?.includes(normalized)) {
    errors.push(`本場已重複：「${normalized}」已在本場戰鬥中使用過，請換一個詞！`);
  }

  // Live parallel lookups: MOE Dictionary word + Union Bible + each character's MOE Zhuyin!
  const uniqueChars = Array.from(new Set(chars.filter((c) => /[\u4e00-\u9fff]/.test(c))));
  const [dictRes, bibleRes, charPronsEntries] = await Promise.all([
    chars.length >= 2 && nonCjk.length === 0
      ? lookupMoedictWord(normalized)
      : Promise.resolve<MoedictWordCacheEntry>({ status: 'not_found', readings: [], def: '' }),
    chars.length >= 2 && nonCjk.length === 0
      ? lookupUnionBibleWord(normalized)
      : Promise.resolve<BibleCacheEntry>({
          status: 'not_found',
          source: 'none',
          count: 0,
          ref: '',
          snippet: '',
        }),
    Promise.all(
      uniqueChars.map(async (ch) => {
        const prons = await lookupMoedictChar(ch);
        return [ch, prons ?? []] as const;
      }),
    ),
  ]);

  const charPronsMap = new Map<string, string[]>(charPronsEntries);
  // Seed offline word char readings if any char missed due to offline
  const offlineEntry = OFFLINE_WORD_BY_TEXT.get(normalized);
  if (offlineEntry && offlineEntry.syllables.length === chars.length) {
    chars.forEach((ch, idx) => {
      const existing = charPronsMap.get(ch) ?? [];
      if (!existing.includes(offlineEntry.syllables[idx])) {
        charPronsMap.set(ch, [...existing, offlineEntry.syllables[idx]]);
      }
    });
  }

  const isDictFound = dictRes.status === 'found';
  const isCuratedBible = bibleRes.status === 'found' && bibleRes.source === 'curated';
  const isMoedictBibleDef = isDictFound && isMoedictDefinitionBiblical(dictRes.def);
  // Ordinary general dictionary words (e.g., 加大, 大家, 一下, 大地, 之家) must NOT be
  // promoted to 聖經詞 merely because their characters appear inside the CUV Bible text.
  const isBibleFound =
    isCuratedBible ||
    isMoedictBibleDef ||
    (!isDictFound && bibleRes.status === 'found' && bibleRes.source === 'verse');
  const isWordVerified = isDictFound || isBibleFound;

  // Rule 3: Repeated identical character spam (e.g., 好好)
  if (chars.length >= 2) {
    const freq = new Set(chars);
    if (freq.size === 1) {
      errors.push(`不可使用同字疊字湊詞（「${normalized}」）。`);
    }
  }

  // Rule 4: Verified in Taiwan MOE Dictionary OR Union Bible
  if (chars.length >= 2 && nonCjk.length === 0 && !isWordVerified) {
    if (dictRes.status === 'offline' && bibleRes.status === 'offline') {
      errors.push(`目前無法連線教育部辭典與聖經查詢伺服器，暫時無法驗證「${normalized}」。`);
    } else {
      errors.push(`查無此詞：台灣教育部辭典與和合本聖經皆未收錄「${normalized}」。`);
    }
  }

  // Determine classification & check against room's enabled dictionary switches
  const isIdiom = chars.length >= 4 && isDictFound;
  const isBible = isBibleFound;
  const isGeneral = isDictFound && !isIdiom;

  let category: WordCategory = 'general';
  if (isIdiom && params.dictSettings.idiom) {
    category = 'idiom';
  } else if (isBible && params.dictSettings.bible) {
    category = 'bible';
  } else if (isGeneral && params.dictSettings.general) {
    category = 'general';
  } else if (isIdiom) {
    category = 'idiom';
  } else if (isBible) {
    category = 'bible';
  }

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

  // Rule 5: Personal Atomic Zhuyin Pool Match Check (zero tones!)
  const poolSet = new Set(params.poolSymbols);
  const matchEval = evaluateAtomicPoolMatch(
    chars,
    dictRes.readings.length > 0
      ? dictRes.readings
      : offlineEntry
        ? [offlineEntry.syllables]
        : [],
    charPronsMap,
    poolSet,
    wildcardAllowance,
  );

  if (!matchEval.allKnown && nonCjk.length === 0 && chars.length >= 2) {
    const unknowns = matchEval.charChecks.filter((c) => c.pron === '?').map((c) => c.ch);
    errors.push(`無法解析注音：「${unknowns.join('、')}」查無教育部辭典讀音。`);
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
    dictStatus: dictRes.status,
    dictDef: dictRes.def,
    bibleStatus: isBibleFound
      ? 'found'
      : bibleRes.status === 'offline'
        ? 'offline'
        : 'not_found',
    bibleCount: isBibleFound ? Math.max(1, bibleRes.count) : 0,
    bibleRef: isBibleFound ? bibleRes.ref || '聖經／信仰詞彙' : '',
    bibleSnippet: isBibleFound ? bibleRes.snippet || dictRes.def : '',
    charChecks: matchEval.charChecks,
    missingSymbolCount: matchEval.missingSymbolCount,
    wildcardAllowance,
    errors,
  };
}
