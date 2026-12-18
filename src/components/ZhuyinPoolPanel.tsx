import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Delete,
  Flame,
  Keyboard,
  Lightbulb,
  Loader2,
  Lock,
  RotateCcw,
  Send,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  ALL_ZHUYIN_SYMBOLS,
  ZHUYIN_FINALS,
  ZHUYIN_INITIALS,
  ZHUYIN_MEDIALS,
  getHitWeaknesses,
  getWeaknessHighlightSymbols,
} from '../shared/dictionary.ts';
import { getPoolSkinTheme, type PoolSkinId } from '../shared/achievements.ts';
import { getActiveSilencedSymbol } from '../shared/battleEngine.ts';
import {
  EMPTY_SYLLABLE_DRAFT,
  ZHUYIN_TONES,
  applyZhuyinTileToDraft,
  backspaceDraft,
  computeZhuyinKeyboardLighting,
  draftToBase,
  formatTonedSyllableDisplay,
  getSingleCharCandidates,
  type SyllableDraft,
  type ZhuyinTone,
} from '../shared/zhuyinPhonetics.ts';
import type {
  BattleLambPetHint,
  BossMechanicState,
  DictionarySettings,
  HeatedTileEntry,
  StageId,
  Weakness,
  WordSubmitFeedback,
  WordVerificationResult,
  ZhuyinTile,
} from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { triggerHaptic } from '../utils/stageCamera.ts';
import {
  lookupZhuyinCandidatesWithFallback,
  verifyWordWithFallback,
  type ZhuyinWordCandidate,
} from '../utils/wordApiClient.ts';
import { LavaPoolCanvasVfx, type LavaBurstRequest } from './LavaPoolCanvasVfx.tsx';

interface ZhuyinPoolPanelProps {
  pool: ZhuyinTile[];
  dictSettings: DictionarySettings;
  usedWords: string[];
  targetWeaknesses: Weakness[];
  bossMechanic?: BossMechanicState;
  myCombatantId?: string | null;
  disabled: boolean;
  paused?: boolean;
  revivingTargetName?: string | null;
  lambHint?: (BattleLambPetHint & { lambName: string; lambId: StageId }) | null;
  lastUnlocked: { symbol: string; timestamp: number } | null;
  wordFeedback: WordSubmitFeedback | null;
  submittingWord: boolean;
  onSubmitWord: (word: string) => void;
  poolSkinId?: PoolSkinId;
  stageId?: StageId;
  astralPullWarningActive?: boolean;
}

const TOTAL_ZHUYIN_COUNT =
  ZHUYIN_INITIALS.length + ZHUYIN_MEDIALS.length + ZHUYIN_FINALS.length; // 37

export function ZhuyinPoolPanel({
  pool,
  dictSettings,
  usedWords,
  targetWeaknesses,
  bossMechanic,
  myCombatantId,
  disabled,
  paused = false,
  revivingTargetName = null,
  lambHint = null,
  lastUnlocked,
  wordFeedback,
  submittingWord,
  onSubmitWord,
  poolSkinId = 'classic_filigree',
  stageId,
  astralPullWarningActive = false,
}: ZhuyinPoolPanelProps) {
  const skin = useMemo(() => getPoolSkinTheme(poolSkinId), [poolSkinId]);

  // Default to interactive clickable Zhuyin rune keyboard ('pool'); desktop users can toggle to 'keyboard'
  const [inputMode, setInputMode] = useState<'pool' | 'keyboard'>('pool');

  // --- Interactive Zhuyin Rune Pool Mode State (方式 B: Hybrid Single-Char + Multi-Syllable Word Candidates) ---
  const [committedChars, setCommittedChars] = useState('');
  const [pendingSyllables, setPendingSyllables] = useState<string[]>([]);
  const [draft, setDraft] = useState<SyllableDraft>(EMPTY_SYLLABLE_DRAFT);
  const [wordCandidates, setWordCandidates] = useState<ZhuyinWordCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);

  // --- Optional Physical Keyboard Mode State ---
  const [inputText, setInputText] = useState('');
  const [isComposing, setIsComposing] = useState(false);
  const [composingText, setComposingText] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<WordVerificationResult | null>(null);
  const [localKeyboardError, setLocalKeyboardError] = useState<{
    word: string;
    message: string;
    missingSymbols: string[];
    timestamp: number;
  } | null>(null);
  const [errorShakeKey, setErrorShakeKey] = useState(0);
  const [lastTappedTile, setLastTappedTile] = useState<{ symbol: string; key: number } | null>(null);
  const [submitSuccessBurst, setSubmitSuccessBurst] = useState<{
    id: string;
    colorHex: string;
  } | null>(null);
  const [lavaBurstQueue, setLavaBurstQueue] = useState<LavaBurstRequest[]>([]);
  const [lavaBlastFlash, setLavaBlastFlash] = useState<{ key: number; symbols: string[] } | null>(
    null,
  );
  const [lavaTileCallouts, setLavaTileCallouts] = useState<
    Array<{ id: string; symbol: string; label: string; kind: 'explode' | 'consume' }>
  >([]);
  const [astralTearFlash, setAstralTearFlash] = useState<{ key: number; symbol: string } | null>(
    null,
  );

  const poolPanelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestSeqRef = useRef(0);
  const candSeqRef = useRef(0);
  const syncRafRef = useRef<number | null>(null);
  const syncTimeoutRef = useRef<number | null>(null);
  const successBurstTimerRef = useRef<number | null>(null);
  const tapSparkTimerRef = useRef<number | null>(null);
  const lavaBlastTimerRef = useRef<number | null>(null);
  const astralTearTimerRef = useRef<number | null>(null);
  const prevHeatedSymbolsRef = useRef<Map<string, number>>(new Map());
  const lastLavaExplodedTsRef = useRef<number>(0);
  const lastAstralTearTsRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (syncRafRef.current !== null) cancelAnimationFrame(syncRafRef.current);
      if (syncTimeoutRef.current !== null) window.clearTimeout(syncTimeoutRef.current);
      if (successBurstTimerRef.current !== null) window.clearTimeout(successBurstTimerRef.current);
      if (tapSparkTimerRef.current !== null) window.clearTimeout(tapSparkTimerRef.current);
      if (lavaBlastTimerRef.current !== null) window.clearTimeout(lavaBlastTimerRef.current);
      if (astralTearTimerRef.current !== null) window.clearTimeout(astralTearTimerRef.current);
    };
  }, []);

  const initials = useMemo(() => pool.filter((t) => t.kind === 'initial'), [pool]);
  const medials = useMemo(() => pool.filter((t) => t.kind === 'medial'), [pool]);
  const finals = useMemo(() => pool.filter((t) => t.kind === 'final'), [pool]);
  const unlockedCount = initials.length + medials.length + finals.length;

  const silencedSymbol = getActiveSilencedSymbol(bossMechanic);

  const myHeatedTiles = useMemo<HeatedTileEntry[]>(
    () => (myCombatantId ? (bossMechanic?.heatedTilesByCombatantId?.[myCombatantId] ?? []) : []),
    [bossMechanic?.heatedTilesByCombatantId, myCombatantId],
  );
  const heatedTileMap = useMemo(() => {
    const map = new Map<string, HeatedTileEntry>();
    for (const h of myHeatedTiles) map.set(h.symbol, h);
    return map;
  }, [myHeatedTiles]);

  const hasCriticalLavaTile = useMemo(
    () => myHeatedTiles.some((h) => h.remainingMs <= 4_200),
    [myHeatedTiles],
  );

  // Detect Overheated Lava Tile Ignitions, Forged Consumes, and Volcanic Explosions
  useEffect(() => {
    const explodedEv = bossMechanic?.lastLavaExplodedEvent;
    const explodedSymbolsForMe =
      explodedEv &&
      myCombatantId &&
      explodedEv.timestamp > lastLavaExplodedTsRef.current &&
      Date.now() - explodedEv.timestamp < 3_500
        ? (explodedEv.symbolsByCombatantId[myCombatantId] ?? [])
        : [];

    const newBursts: LavaBurstRequest[] = [];
    const newCallouts: Array<{
      id: string;
      symbol: string;
      label: string;
      kind: 'explode' | 'consume';
    }> = [];
    const explodedSet = new Set<string>();

    if (explodedEv && explodedSymbolsForMe.length > 0) {
      lastLavaExplodedTsRef.current = explodedEv.timestamp;
      for (const sym of explodedSymbolsForMe) {
        explodedSet.add(sym);
        const burstId = `lava_exp_${explodedEv.timestamp}_${sym}`;
        newBursts.push({ id: burstId, symbol: sym, kind: 'explode' });
        newCallouts.push({ id: burstId, symbol: sym, label: '爆裂!', kind: 'explode' });
      }
      sound.playLavaExplosion();
      triggerHaptic([35, 22, 55]);
      setLavaBlastFlash({ key: explodedEv.timestamp, symbols: explodedSymbolsForMe });
      if (lavaBlastTimerRef.current !== null) window.clearTimeout(lavaBlastTimerRef.current);
      lavaBlastTimerRef.current = window.setTimeout(() => {
        lavaBlastTimerRef.current = null;
        setLavaBlastFlash(null);
      }, 600);
    }

    const prevMap = prevHeatedSymbolsRef.current;
    const currMap = new Map<string, number>();
    let ignitedAny = false;
    let consumedAny = false;

    for (const h of myHeatedTiles) {
      currMap.set(h.symbol, h.remainingMs);
      if (!prevMap.has(h.symbol)) {
        ignitedAny = true;
        newBursts.push({
          id: `lava_ign_${Date.now()}_${h.symbol}_${Math.random().toString(36).slice(2, 6)}`,
          symbol: h.symbol,
          kind: 'ignite',
        });
      }
    }

    for (const [prevSym, prevRemMs] of prevMap.entries()) {
      if (!currMap.has(prevSym) && !explodedSet.has(prevSym)) {
        // If tile vanished with > 1.2s remaining (not expired), player forged/consumed it!
        if (prevRemMs > 1_200) {
          consumedAny = true;
          const id = `lava_con_${Date.now()}_${prevSym}_${Math.random().toString(36).slice(2, 6)}`;
          newBursts.push({ id, symbol: prevSym, kind: 'consume' });
          newCallouts.push({ id, symbol: prevSym, label: '熔岩+30%', kind: 'consume' });
        }
      }
    }

    prevHeatedSymbolsRef.current = currMap;

    if (ignitedAny && explodedSet.size === 0) {
      sound.playLavaIgnite();
      triggerHaptic([12, 16, 12]);
    } else if (consumedAny && explodedSet.size === 0) {
      sound.playLavaConsume();
      triggerHaptic([14, 16, 22]);
    }

    if (newBursts.length > 0) {
      setLavaBurstQueue((prev) => [...prev.slice(-16), ...newBursts]);
    }
    if (newCallouts.length > 0) {
      setLavaTileCallouts((prev) => [...prev.slice(-8), ...newCallouts]);
      const addedIds = new Set(newCallouts.map((c) => c.id));
      window.setTimeout(() => {
        setLavaTileCallouts((prev) => prev.filter((c) => !addedIds.has(c.id)));
      }, 920);
    }
  }, [myHeatedTiles, bossMechanic?.lastLavaExplodedEvent, myCombatantId]);

  const recentAbsorbedSymbol = useMemo(() => {
    const ev = bossMechanic?.lastAbsorbedEvent;
    if (!ev || !myCombatantId) return null;
    if (Date.now() - ev.timestamp > 5_200) return null;
    return ev.symbolsByCombatantId[myCombatantId] ?? null;
  }, [bossMechanic?.lastAbsorbedEvent, myCombatantId]);

  const isAstralPullWarning = Boolean(!paused && astralPullWarningActive);

  // Trigger upward void-tear recoil flash on the Zhuyin pool when a tile gets sucked out
  useEffect(() => {
    const ev = bossMechanic?.lastAbsorbedEvent;
    if (!ev || !myCombatantId) return;
    if (ev.timestamp <= lastAstralTearTsRef.current) return;
    if (Date.now() - ev.timestamp > 4_000) return;
    const sym = ev.symbolsByCombatantId[myCombatantId];
    if (!sym) return;
    lastAstralTearTsRef.current = ev.timestamp;
    setAstralTearFlash({ key: ev.timestamp, symbol: sym });
    if (astralTearTimerRef.current !== null) window.clearTimeout(astralTearTimerRef.current);
    astralTearTimerRef.current = window.setTimeout(() => {
      astralTearTimerRef.current = null;
      setAstralTearFlash(null);
    }, 660);
  }, [bossMechanic?.lastAbsorbedEvent, myCombatantId]);

  const poolSymbols = useMemo(
    () =>
      pool
        .filter((t) => t.kind !== 'wildcard' && (!silencedSymbol || t.symbol !== silencedSymbol))
        .map((t) => t.symbol),
    [pool, silencedSymbol],
  );
  const unlockedPoolSet = useMemo(() => new Set(poolSymbols), [poolSymbols]);
  const poolKey = poolSymbols.join(',');
  const usedKey = usedWords.join(',');
  const wildcardCount = useMemo(
    () => pool.filter((t) => t.kind === 'wildcard').length,
    [pool],
  );

  // Weakness Zhuyin symbols on the current target (initials, finals, retroflex) for tile & candidate glow
  const bossWeaknessSymbols = useMemo(
    () => getWeaknessHighlightSymbols(targetWeaknesses),
    [targetWeaknesses],
  );
  const bossWeaknessSet = useMemo(() => new Set(bossWeaknessSymbols), [bossWeaknessSymbols]);
  const weaknessKey = bossWeaknessSymbols.join(',');

  // Compute real-time smart-dimming lighting for Zhuyin tiles and 5 tone buttons
  const lighting = useMemo(
    () => computeZhuyinKeyboardLighting(draft, unlockedPoolSet, wildcardCount),
    [draft, unlockedPoolSet, wildcardCount],
  );

  // If a Zhuyin symbol currently in the player's click-draft gets silenced or absorbed, clear draft safely
  useEffect(() => {
    if (!draft.initial && !draft.medial && !draft.final) return;
    const parts = [draft.initial, draft.medial, draft.final].filter(Boolean) as string[];
    const hasBlocked = parts.some((sym) => !unlockedPoolSet.has(sym));
    if (hasBlocked) {
      setDraft(EMPTY_SYLLABLE_DRAFT);
    }
  }, [draft, unlockedPoolSet]);

  const hasDraft = Boolean(draft.initial || draft.medial || draft.final);
  const hasPoolBuffer = Boolean(committedChars || pendingSyllables.length > 0 || hasDraft);

  // Instant 0ms single-character candidates for the first pending syllable (for char-by-char picking)
  const singleCharCandidates = useMemo(() => {
    if (pendingSyllables.length === 0) return [];
    return getSingleCharCandidates(pendingSyllables[0], 20);
  }, [pendingSyllables]);

  // Fetch multi-syllable homophone full-word candidates (e.g. ㄕ + ㄕㄥ -> 師生, 失聲)
  const pendingKey = pendingSyllables.join(' ');
  useEffect(() => {
    if (inputMode !== 'pool' || pendingSyllables.length < 2 || paused || disabled) {
      candSeqRef.current += 1;
      setWordCandidates([]);
      setLoadingCandidates(false);
      return;
    }

    const seq = ++candSeqRef.current;
    setLoadingCandidates(true);

    const controller = new AbortController();
    lookupZhuyinCandidatesWithFallback(
      {
        syllables: pendingSyllables,
        usedWords,
        bossWeaknessSymbols,
      },
      controller.signal,
    )
      .then((data) => {
        if (seq !== candSeqRef.current) return;
        setWordCandidates(Array.isArray(data.words) ? data.words : []);
      })
      .catch(() => {
        if (seq !== candSeqRef.current) return;
        setWordCandidates([]);
      })
      .finally(() => {
        if (seq === candSeqRef.current) {
          setLoadingCandidates(false);
        }
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputMode, pendingKey, usedKey, weaknessKey, paused, disabled]);

  // Clear pending state on pause/disable to prevent pause-cheating or stale highlights
  useEffect(() => {
    if (paused || disabled) {
      inputRef.current?.blur();
      setIsComposing(false);
      setComposingText('');
      setVerification(null);
      setVerifying(false);
      if (disabled) {
        setDraft(EMPTY_SYLLABLE_DRAFT);
      }
      requestSeqRef.current += 1;
      candSeqRef.current += 1;
    } else if (!disabled && inputMode === 'keyboard') {
      const t = setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
      return () => clearTimeout(t);
    }
  }, [paused, disabled, inputMode]);

  const clearKeyboardTransientState = useCallback(() => {
    setIsComposing(false);
    setComposingText('');
    setVerification(null);
    setVerifying(false);
    setLocalKeyboardError(null);
    requestSeqRef.current += 1;
  }, []);

  const syncKeyboardInputFromDom = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const domVal = el.value;
    if (!domVal) {
      setInputText('');
      clearKeyboardTransientState();
      return;
    }
    setInputText(domVal);
    setComposingText((prev) => (prev && domVal.includes(prev) ? prev : ''));
  }, [clearKeyboardTransientState]);

  const scheduleDomInputSync = useCallback(() => {
    if (syncRafRef.current !== null) cancelAnimationFrame(syncRafRef.current);
    if (syncTimeoutRef.current !== null) window.clearTimeout(syncTimeoutRef.current);
    syncRafRef.current = requestAnimationFrame(() => {
      syncRafRef.current = null;
      syncKeyboardInputFromDom();
    });
    syncTimeoutRef.current = window.setTimeout(() => {
      syncTimeoutRef.current = null;
      syncKeyboardInputFromDom();
    }, 35);
  }, [syncKeyboardInputFromDom]);

  // --- Physical Keyboard Mode Live Verification ---
  const effectiveInputText = useMemo(() => {
    if (!isComposing || !composingText) {
      return inputText;
    }
    if (!inputText.includes(composingText)) {
      return `${inputText}${composingText}`;
    }
    return inputText;
  }, [inputText, isComposing, composingText]);

  const liveZhuyinSymbols = useMemo(() => {
    const list: string[] = [];
    for (const ch of effectiveInputText) {
      if (ALL_ZHUYIN_SYMBOLS.has(ch)) {
        list.push(ch);
      }
    }
    return list;
  }, [effectiveInputText]);

  const committedChineseText = useMemo(
    () => effectiveInputText.replace(/[ㄅ-ㄦˊˇˋ˙\s]/g, '').trim(),
    [effectiveInputText],
  );

  useEffect(() => {
    if (inputMode !== 'keyboard') return;
    const trimmed = committedChineseText;
    if (!trimmed || disabled || paused) {
      requestSeqRef.current += 1;
      setVerification(null);
      setVerifying(false);
      return;
    }

    const seq = ++requestSeqRef.current;
    setVerifying(true);

    const timer = setTimeout(async () => {
      try {
        const data = await verifyWordWithFallback({
          word: trimmed,
          poolSymbols,
          dictSettings,
          usedWords,
          wildcardAllowance: wildcardCount,
        });
        if (seq !== requestSeqRef.current) return;
        setVerification(data);
      } catch {
        if (seq !== requestSeqRef.current) return;
        setVerification(null);
      } finally {
        if (seq === requestSeqRef.current) {
          setVerifying(false);
        }
      }
    }, 120);

    return () => {
      clearTimeout(timer);
      requestSeqRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputMode, committedChineseText, poolKey, usedKey, wildcardCount, disabled, paused]);

  // Trigger subtle visual shake on failed word OR luminous beam-launch flash on successful word submit
  const lastErrFeedbackIdRef = useRef<string | null>(null);
  const lastOkFeedbackIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!wordFeedback) return;
    if (!wordFeedback.ok && wordFeedback.id !== lastErrFeedbackIdRef.current) {
      lastErrFeedbackIdRef.current = wordFeedback.id;
      setErrorShakeKey((k) => k + 1);
      triggerHaptic([14, 24, 14]);
    } else if (wordFeedback.ok && wordFeedback.id !== lastOkFeedbackIdRef.current) {
      lastOkFeedbackIdRef.current = wordFeedback.id;
      const isBible =
        wordFeedback.category === 'bible' ||
        Boolean(wordFeedback.isBibleAndIdiom) ||
        Boolean(wordFeedback.bibleRef);
      const colorHex =
        isBible || wordFeedback.triggeredBreak || wordFeedback.isCrit
          ? '#fde047'
          : wordFeedback.hitWeakness
            ? '#fb923c'
            : wordFeedback.category === 'idiom'
              ? '#38bdf8'
              : '#34d399';
      setSubmitSuccessBurst({ id: wordFeedback.id, colorHex });
      if (successBurstTimerRef.current !== null) {
        window.clearTimeout(successBurstTimerRef.current);
      }
      successBurstTimerRef.current = window.setTimeout(() => {
        successBurstTimerRef.current = null;
        setSubmitSuccessBurst(null);
      }, 420);
    }
  }, [wordFeedback]);

  const activeVerification = useMemo(() => {
    if (!committedChineseText || !verification || verification.word !== committedChineseText) {
      return null;
    }
    return verification;
  }, [committedChineseText, verification]);

  const keyboardHighlightedSymbols = useMemo(() => {
    const set = new Set<string>();
    for (const s of liveZhuyinSymbols) set.add(s);
    if (activeVerification?.usedSymbols) {
      for (const s of activeVerification.usedSymbols) set.add(s);
    }
    return set;
  }, [liveZhuyinSymbols, activeVerification]);

  const verificationMissingSymbols = useMemo(() => {
    if (!activeVerification || activeVerification.valid) return [];
    const seen = new Set<string>();
    for (const cc of activeVerification.charChecks ?? []) {
      for (const m of cc.missing ?? []) {
        seen.add(m);
      }
    }
    return Array.from(seen);
  }, [activeVerification]);

  const verificationHitsWeakness = useMemo(() => {
    if (!activeVerification || !activeVerification.valid || targetWeaknesses.length === 0) return false;
    return getHitWeaknesses(activeVerification, targetWeaknesses).length > 0;
  }, [activeVerification, targetWeaknesses]);

  const isRecentlyUnlocked = (sym: string) => {
    if (!lastUnlocked || lastUnlocked.symbol !== sym) return false;
    return Date.now() - lastUnlocked.timestamp < 3600;
  };

  // --- Pool Mode Actions ---
  const clearPoolComposer = useCallback(() => {
    setCommittedChars('');
    setPendingSyllables([]);
    setDraft(EMPTY_SYLLABLE_DRAFT);
    setWordCandidates([]);
  }, []);

  const submitComposedWord = useCallback(
    (wordToSend: string) => {
      const clean = wordToSend.trim();
      if (!clean || disabled || submittingWord) return;
      onSubmitWord(clean);
      clearPoolComposer();
    },
    [disabled, submittingWord, onSubmitWord, clearPoolComposer],
  );

  const handleTileClick = (symbol: string) => {
    if (disabled || paused || submittingWord) return;
    if (inputMode !== 'pool') return;
    if (!lighting.litSymbols.has(symbol)) {
      sound.playError();
      triggerHaptic([10, 18, 10]);
      return;
    }
    const draftStep =
      [draft.initial, draft.medial, draft.final].filter(Boolean).length + pendingSyllables.length;
    sound.playTileSelect(draftStep);
    triggerHaptic(8);
    setLastTappedTile({ symbol, key: Date.now() });
    if (tapSparkTimerRef.current !== null) window.clearTimeout(tapSparkTimerRef.current);
    tapSparkTimerRef.current = window.setTimeout(() => {
      tapSparkTimerRef.current = null;
      setLastTappedTile(null);
    }, 240);
    setDraft((prev) => applyZhuyinTileToDraft(prev, symbol));
  };

  const handleToneClick = (tone: ZhuyinTone) => {
    if (disabled || paused || submittingWord) return;
    if (!lighting.litTones.has(tone)) {
      sound.playError();
      triggerHaptic([10, 18, 10]);
      return;
    }
    const base = draftToBase(draft);
    if (!base) return;
    const toned = `${base}${tone}`;
    sound.playToneLock(pendingSyllables.length);
    triggerHaptic(12);
    setPendingSyllables((prev) => [...prev.slice(-4), toned]);
    setDraft(EMPTY_SYLLABLE_DRAFT);
  };

  const handlePickSingleChar = (ch: string) => {
    if (disabled || paused || submittingWord) return;
    sound.playConfirm();
    triggerHaptic(14);
    setCommittedChars((prev) => `${prev}${ch}`);
    setPendingSyllables((prev) => prev.slice(1));
  };

  const handlePickFullWord = (cand: ZhuyinWordCandidate) => {
    if (disabled || paused || submittingWord) return;
    if (cand.used) {
      sound.playError();
      triggerHaptic([10, 18, 10]);
      return;
    }
    sound.playConfirm();
    triggerHaptic(16);
    submitComposedWord(`${committedChars}${cand.word}`);
  };

  const handlePoolBackspace = useCallback(() => {
    if (disabled || paused || submittingWord) return;
    if (draft.initial || draft.medial || draft.final) {
      setDraft((prev) => backspaceDraft(prev));
      sound.playTileUndo();
      triggerHaptic(6);
    } else if (pendingSyllables.length > 0) {
      setPendingSyllables((prev) => prev.slice(0, -1));
      sound.playTileUndo();
      triggerHaptic(6);
    } else if (committedChars.length > 0) {
      setCommittedChars((prev) => Array.from(prev).slice(0, -1).join(''));
      sound.playTileUndo();
      triggerHaptic(6);
    }
  }, [disabled, paused, submittingWord, draft, pendingSyllables.length, committedChars.length]);

  const primaryAutoCandidate = useMemo(
    () => wordCandidates.find((w) => !w.used) ?? wordCandidates[0] ?? null,
    [wordCandidates],
  );

  const canSubmitPoolWord = useMemo(() => {
    if (disabled || submittingWord) return false;
    if (Array.from(committedChars).length >= 2 && pendingSyllables.length === 0 && !hasDraft) {
      return true;
    }
    if (primaryAutoCandidate && !primaryAutoCandidate.used && !hasDraft) {
      const totalLen = Array.from(committedChars).length + Array.from(primaryAutoCandidate.word).length;
      return totalLen >= 2;
    }
    return false;
  }, [disabled, submittingWord, committedChars, pendingSyllables.length, hasDraft, primaryAutoCandidate]);

  const handlePoolSubmitClick = useCallback(() => {
    if (!canSubmitPoolWord) return;
    if (Array.from(committedChars).length >= 2 && pendingSyllables.length === 0) {
      submitComposedWord(committedChars);
      return;
    }
    if (primaryAutoCandidate && !primaryAutoCandidate.used) {
      submitComposedWord(`${committedChars}${primaryAutoCandidate.word}`);
    }
  }, [canSubmitPoolWord, committedChars, pendingSyllables.length, primaryAutoCandidate, submitComposedWord]);

  // Allow Backspace, Escape & Enter on desktop even when using clickable Zhuyin rune pool mode
  useEffect(() => {
    if (inputMode !== 'pool' || paused || disabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if ((e.key === 'Backspace' || e.code === 'Backspace') && hasPoolBuffer) {
        e.preventDefault();
        handlePoolBackspace();
      } else if ((e.key === 'Escape' || e.code === 'Escape') && hasPoolBuffer) {
        e.preventDefault();
        sound.playCursor();
        clearPoolComposer();
      } else if (e.key === 'Enter' && canSubmitPoolWord) {
        e.preventDefault();
        handlePoolSubmitClick();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    inputMode,
    paused,
    disabled,
    hasPoolBuffer,
    canSubmitPoolWord,
    handlePoolBackspace,
    clearPoolComposer,
    handlePoolSubmitClick,
  ]);

  // --- Keyboard Mode Submit ---
  const handleKeyboardSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (disabled || submittingWord || isComposing) return;
    const trimmed = inputText.trim();
    if (!trimmed) return;

    const cleanChinese = trimmed.replace(/[ㄅ-ㄦˊˇˋ˙\s]/g, '');
    if (Array.from(cleanChinese).length < 2) {
      sound.playError();
      setLocalKeyboardError({
        word: trimmed,
        message: '請輸入至少 2 個繁體中文字組成的詞彙！',
        missingSymbols: [],
        timestamp: Date.now(),
      });
      setErrorShakeKey((k) => k + 1);
      inputRef.current?.focus();
      return;
    }

    if (verification && verification.word === cleanChinese && !verification.valid) {
      sound.playError();
      setLocalKeyboardError({
        word: cleanChinese,
        message: verification.errors[0] || '詞彙未通過辭典／注音卡池檢核。',
        missingSymbols: verificationMissingSymbols,
        timestamp: Date.now(),
      });
      setErrorShakeKey((k) => k + 1);
      inputRef.current?.focus();
      return;
    }

    setLocalKeyboardError(null);
    onSubmitWord(trimmed);
    setInputText('');
    setComposingText('');
    setVerification(null);
    requestSeqRef.current += 1;
    setVerifying(false);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 10);
  };

  // Render molten magma veins, turbulent SVG leaping flame crown & burning fuse bar on heated tiles
  const renderLavaTileFx = (heatedEntry: HeatedTileEntry, isCritical: boolean) => {
    const maxMs = Math.max(1000, heatedEntry.maxMs || 10000);
    const pct = Math.max(0, Math.min(100, (heatedEntry.remainingMs / maxMs) * 100));
    return (
      <>
        {/* Corner-framed Molten Magma Veins leaving the central glyph unobstructed */}
        <svg
          aria-hidden="true"
          viewBox="0 0 36 32"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full rounded overflow-hidden animate-lava-crack-pulse opacity-65"
        >
          <path
            d="M2 28 L8 22 L4 15 M29 28 L25 22 L33 17 M3 4 L9 9 M33 5 L27 10"
            fill="none"
            stroke={isCritical ? '#fde047' : '#fb923c'}
            strokeWidth={isCritical ? '1.35' : '1.1'}
            strokeLinecap="round"
            strokeOpacity="0.8"
          />
          <path
            d="M2 28 L8 22 M33 5 L27 10"
            fill="none"
            stroke="#fffbeb"
            strokeWidth="0.55"
            strokeLinecap="round"
            strokeOpacity={isCritical ? '0.85' : '0.45'}
          />
        </svg>

        {/* Sleek Leaping SVG Flame Crown perched strictly above the top border */}
        <svg
          aria-hidden="true"
          viewBox="0 0 40 24"
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 w-[112%] opacity-85 ${
            isCritical
              ? '-top-3 h-3.5 animate-lava-flame-crown-critical'
              : '-top-2.5 h-3 animate-lava-flame-crown'
          }`}
          style={{ filter: 'url(#lava-flame-turbulence)' }}
        >
          {/* Outer blazing flame tongues */}
          <path
            d="M5 24 C4 17 8 12 10 6 C12 11 15 12 17 3 C20 9 22 10 25 2 C27 10 29 11 31 7 C34 13 36 18 35 24 Z"
            fill="url(#lavaCrownOuter)"
          />
          {/* Inner incandescent core tongues */}
          <path
            d="M11 24 C11 19 14 15 16 10 C18 14 19 14 21 8 C23 14 25 15 27 11 C29 16 29 20 29 24 Z"
            fill="url(#lavaCrownCore)"
          />
        </svg>

        {/* Burning Countdown Fuse Bar along bottom edge */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0.5 bottom-0.5 h-[3px] rounded-full bg-black/55 overflow-hidden"
        >
          <span
            className={`block h-full rounded-full transition-[width] duration-100 ${
              isCritical
                ? 'bg-gradient-to-r from-[#ef4444] via-[#facc15] to-[#ffffff]'
                : 'bg-gradient-to-r from-[#dc2626] via-[#f97316] to-[#fde047]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </span>
      </>
    );
  };

  // Render an interactive (or highlighted) Zhuyin tile button
  const renderTile = (tile: ZhuyinTile, accentClass: string) => {
    const isNew = isRecentlyUnlocked(tile.symbol);
    const isWeakness = bossWeaknessSet.has(tile.symbol);
    const isSilenced = Boolean(silencedSymbol && tile.symbol === silencedSymbol);
    const heatedEntry = heatedTileMap.get(tile.symbol);
    const heatedSec = heatedEntry ? Math.ceil(heatedEntry.remainingMs / 1000) : 0;
    const isHeatedCritical = Boolean(heatedEntry && heatedEntry.remainingMs <= 4_200);
    const tileCallout = lavaTileCallouts.find((c) => c.symbol === tile.symbol);

    if (inputMode === 'keyboard') {
      const isMatched = !isSilenced && keyboardHighlightedSymbols.has(tile.symbol);
      return (
        <span
          key={tile.id}
          data-zhuyin-symbol={tile.symbol}
          title={
            isSilenced
              ? `【失語靜默】暫時封鎖「${tile.symbol}」`
              : heatedEntry
                ? `【過熱熔岩注音】使用傷害 +30%・破盾 +1（${heatedSec}秒後爆裂）`
                : undefined
          }
          className={`relative inline-flex items-center justify-center min-w-[2rem] h-7 sm:h-8 px-1.5 rounded border font-bold text-sm select-none transition-all duration-150 ${
            isSilenced
              ? 'bg-[#1f1033]/85 border-[#a855f7]/75 text-[#a78bfa]/70 line-through opacity-75'
              : isMatched
                ? 'bg-[#059669]/35 border-[#34d399] text-[#ecfdf5] shadow-[0_0_14px_rgba(52,211,153,0.75)] ring-2 ring-[#34d399]/75 scale-105 z-10'
                : heatedEntry
                  ? `bg-gradient-to-b from-[#6b1d0b] via-[#3a0a06] to-[#240604] text-white z-10 ${
                      isHeatedCritical
                        ? 'border-[#fef08a] ring-1 ring-[#ef4444] animate-lava-critical-tile'
                        : 'border-[#fb923c] animate-lava-molten-tile'
                    }`
                  : isNew
                    ? 'bg-[#362c14] border-[#fde047] text-[#fef08a] shadow-[0_0_12px_rgba(250,204,21,0.55)] scale-105'
                    : accentClass
          }`}
        >
          {heatedEntry && !isSilenced && renderLavaTileFx(heatedEntry, isHeatedCritical)}
          <span
            className={
              heatedEntry && !isSilenced
                ? 'relative z-20 font-black text-white [text-shadow:0_0_4px_#090202,0_1px_4px_#000,0_0_8px_rgba(0,0,0,0.95)]'
                : 'relative z-10 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
            }
          >
            {tile.symbol}
          </span>
          {tileCallout && (
            <span
              key={tileCallout.id}
              aria-hidden="true"
              className={`pointer-events-none absolute -top-2 left-1/2 z-30 whitespace-nowrap rounded px-1 py-0.5 text-[9px] font-black shadow-lg animate-lava-pop-callout ${
                tileCallout.kind === 'explode'
                  ? 'bg-[#dc2626] text-[#fef08a] border border-[#fde047]'
                  : 'bg-[#ea580c] text-[#fffbeb] border border-[#fef08a]'
              }`}
            >
              {tileCallout.label}
            </span>
          )}
          {isWeakness && !isSilenced && (
            <span
              className="absolute -top-1 -left-1 z-20 w-2 h-2 rounded-full bg-[#facc15] shadow-[0_0_6px_rgba(250,204,21,0.9)]"
              title="命中首領弱點注音"
            />
          )}
          {isSilenced && (
            <span className="absolute -top-1.5 -right-1.5 z-20 w-3.5 h-3.5 rounded-full bg-[#7c3aed] text-white flex items-center justify-center shadow">
              <Lock className="w-2 h-2" />
            </span>
          )}
          {heatedEntry && !isSilenced && (
            <span
              className={`absolute -top-2 -right-1.5 z-20 px-1 rounded text-[8px] font-mono font-black leading-tight shadow ${
                isHeatedCritical
                  ? 'bg-[#dc2626] text-[#fef08a] ring-1 ring-[#fde047] animate-pulse'
                  : 'bg-[#ea580c] text-[#fff7ed]'
              }`}
            >
              {heatedSec}s
            </span>
          )}
          {isNew && !heatedEntry && !isSilenced && (
            <span className="absolute -top-2 -right-1.5 z-20 px-1 rounded bg-[#facc15] text-[#11131a] text-[8px] font-black leading-tight">
              NEW
            </span>
          )}
        </span>
      );
    }

    const isSelected = !isSilenced && lighting.selectedSymbols.has(tile.symbol);
    const isLit = !isSilenced && lighting.litSymbols.has(tile.symbol);
    const isGuiding = hasDraft && isLit && !isSelected;

    return (
      <button
        key={tile.id}
        data-zhuyin-symbol={tile.symbol}
        type="button"
        disabled={disabled || !isLit || isSilenced}
        onClick={() => handleTileClick(tile.symbol)}
        title={
          isSilenced
            ? `【失語靜默】暫時封鎖「${tile.symbol}」`
            : heatedEntry
              ? `【過熱熔岩注音】使用傷害 +30%・破盾 +1（${heatedSec}秒後爆裂）`
              : undefined
        }
        className={`relative inline-flex items-center justify-center min-w-[2.2rem] h-9 sm:min-w-[1.85rem] sm:h-7 px-1 rounded border font-bold text-[15px] sm:text-[13px] select-none transition-all duration-120 active:scale-90 touch-manipulation ${
          isSilenced
            ? 'bg-[#1f1033]/85 border-[#a855f7]/75 text-[#a78bfa]/65 line-through opacity-70 cursor-not-allowed'
            : isSelected
              ? heatedEntry
                ? 'bg-gradient-to-b from-[#f59e0b] via-[#ea580c] to-[#b91c1c] border-[#fef08a] text-[#fffbeb] shadow-[0_0_16px_rgba(253,224,71,0.95)] ring-2 ring-[#fef08a] scale-105 z-20 cursor-pointer'
                : 'bg-[#e0b354] border-[#fef08a] text-[#0d1018] shadow-[0_0_12px_rgba(250,204,21,0.85)] ring-2 ring-[#fef08a]/80 scale-105 z-10 cursor-pointer'
              : isGuiding
                ? heatedEntry
                  ? `bg-gradient-to-b from-[#7c2d12] via-[#450d08] to-[#240604] text-white z-10 hover:scale-110 cursor-pointer ${
                      isHeatedCritical
                        ? 'border-[#fef08a] ring-1 ring-[#ef4444] animate-lava-critical-tile'
                        : 'border-[#fb923c] animate-lava-molten-tile'
                    }`
                  : 'bg-[#0c2d2a] border-[#34d399] text-[#ecfdf5] shadow-[0_0_10px_rgba(52,211,153,0.5)] hover:bg-[#11423d] hover:scale-105 cursor-pointer'
                : isLit
                  ? heatedEntry
                    ? `bg-gradient-to-b from-[#6b1d0b] via-[#3a0a06] to-[#240604] text-white z-10 hover:brightness-125 hover:scale-110 cursor-pointer ${
                        isHeatedCritical
                          ? 'border-[#fef08a] ring-1 ring-[#ef4444] animate-lava-critical-tile'
                          : 'border-[#fb923c] animate-lava-molten-tile'
                      }`
                    : isNew
                      ? 'bg-[#362c14] border-[#fde047] text-[#fef08a] shadow-[0_0_10px_rgba(250,204,21,0.5)] hover:brightness-125 cursor-pointer'
                      : `${accentClass} hover:brightness-125 hover:border-[#e0b354] hover:scale-105 active:scale-95 cursor-pointer`
                  : heatedEntry
                    ? 'bg-gradient-to-b from-[#54140a]/85 to-[#1f0604]/95 border-[#f97316]/65 text-[#fed7aa]/85 opacity-65 scale-[0.96] cursor-not-allowed'
                    : 'bg-[#0d111b]/60 border-[#1e2638]/70 text-[#475569] opacity-25 scale-[0.95] cursor-not-allowed'
        }`}
      >
        {heatedEntry && !isSilenced && renderLavaTileFx(heatedEntry, isHeatedCritical)}
        <span
          className={
            heatedEntry && !isSilenced
              ? 'relative z-20 font-black text-white [text-shadow:0_0_4px_#090202,0_1px_4px_#000,0_0_8px_rgba(0,0,0,0.95)]'
              : 'relative z-10 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]'
          }
        >
          {tile.symbol}
        </span>
        {tileCallout && (
          <span
            key={tileCallout.id}
            aria-hidden="true"
            className={`pointer-events-none absolute -top-2 left-1/2 z-30 whitespace-nowrap rounded px-1 py-0.5 text-[9px] font-black shadow-lg animate-lava-pop-callout ${
              tileCallout.kind === 'explode'
                ? 'bg-[#dc2626] text-[#fef08a] border border-[#fde047]'
                : 'bg-[#ea580c] text-[#fffbeb] border border-[#fef08a]'
            }`}
          >
            {tileCallout.label}
          </span>
        )}
        {lastTappedTile?.symbol === tile.symbol && (
          <span
            key={lastTappedTile.key}
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1 z-20 rounded border-2 border-[#fef08a] shadow-[0_0_12px_rgba(250,204,21,0.9)] animate-tile-tap-spark"
          />
        )}
        {isWeakness && isLit && (
          <span
            className="absolute -top-1 -left-1 z-20 w-2 h-2 rounded-full bg-[#facc15] shadow-[0_0_6px_rgba(250,204,21,0.95)]"
            title="命中首領弱點注音"
          />
        )}
        {isSilenced && (
          <span className="absolute -top-1.5 -right-1.5 z-20 w-3.5 h-3.5 rounded-full bg-[#7c3aed] text-white flex items-center justify-center shadow">
            <Lock className="w-2 h-2" />
          </span>
        )}
        {heatedEntry && !isSilenced && !isSelected && (
          <span
            className={`absolute -top-2 -right-1.5 z-20 px-1 rounded text-[8px] font-mono font-black leading-tight shadow ${
              isHeatedCritical
                ? 'bg-[#dc2626] text-[#fef08a] ring-1 ring-[#fde047] animate-pulse'
                : 'bg-[#ea580c] text-[#fff7ed]'
            }`}
          >
            {heatedSec}s
          </span>
        )}
        {isNew && isLit && !isSelected && !heatedEntry && (
          <span className="absolute -top-2 -right-1.5 z-20 px-1 rounded bg-[#facc15] text-[#11131a] text-[8px] font-black leading-tight">
            NEW
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      ref={poolPanelRef}
      data-zhuyin-pool-panel="true"
      className={`${skin.panelClass} relative overflow-hidden rounded-lg px-2.5 py-2 sm:px-3 sm:py-2 flex flex-col justify-between gap-1.5 transition-colors duration-300 h-full ${
        lavaBlastFlash
          ? 'animate-lava-panel-blast'
          : astralTearFlash
            ? 'animate-astral-pool-tear'
            : submitSuccessBurst
              ? 'animate-composer-recoil-punch'
              : ''
      }`}
    >
      {/* Hidden SVG Turbulence Filter & Flame Gradients for Organic Leaping Tile Flames */}
      <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0">
        <defs>
          <linearGradient id="lavaCrownOuter" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#dc2626" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#f97316" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lavaCrownCore" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#fb923c" stopOpacity="0.98" />
            <stop offset="50%" stopColor="#fef08a" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <filter id="lava-flame-turbulence" x="-25%" y="-25%" width="150%" height="150%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.06 0.14"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="3.2"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      {/* Ambient Radiant Volcanic Heat Haze when Overheated Lava Tiles are active */}
      {myHeatedTiles.length > 0 && !paused && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-0 rounded-lg transition-opacity duration-300 ${
            hasCriticalLavaTile ? 'opacity-100' : 'opacity-70'
          }`}
          style={{
            background: hasCriticalLavaTile
              ? 'radial-gradient(ellipse at 50% 100%, rgba(239, 68, 68, 0.24) 0%, rgba(249, 115, 22, 0.1) 48%, transparent 78%)'
              : 'radial-gradient(ellipse at 50% 100%, rgba(249, 115, 22, 0.18) 0%, rgba(220, 38, 38, 0.07) 48%, transparent 76%)',
            boxShadow: hasCriticalLavaTile
              ? 'inset 0 0 26px rgba(239, 68, 68, 0.42)'
              : 'inset 0 0 18px rgba(249, 115, 22, 0.24)',
          }}
        />
      )}

      {/* Real-Time HTML5 Canvas Additive Fire, Ember & Volcanic Explosion Overlay */}
      <LavaPoolCanvasVfx
        containerRef={poolPanelRef}
        heatedTiles={myHeatedTiles}
        burstQueue={lavaBurstQueue}
        paused={paused}
      />

      {/* Pre-Devour Gravitational Pull Tension Rim along top of Zhuyin Pool */}
      {isAstralPullWarning && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-lg animate-pulse"
          style={{
            background:
              stageId === 'babel_abyss'
                ? 'linear-gradient(180deg, rgba(232, 121, 249, 0.24) 0%, rgba(251, 113, 133, 0.08) 38%, transparent 70%)'
                : 'linear-gradient(180deg, rgba(168, 85, 247, 0.24) 0%, rgba(56, 189, 248, 0.08) 38%, transparent 70%)',
            boxShadow:
              stageId === 'babel_abyss'
                ? 'inset 0 2px 18px rgba(232, 121, 249, 0.5)'
                : 'inset 0 2px 18px rgba(168, 85, 247, 0.5)',
          }}
        />
      )}

      {/* Upward Cosmic Void-Tear Suction Flash when Boss rips a tile from the pool */}
      {astralTearFlash && (
        <div
          key={`astral_tear_${astralTearFlash.key}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 rounded-lg border-2 border-[#e879f9] animate-astral-tear-flash"
          style={{
            background:
              stageId === 'babel_abyss'
                ? 'linear-gradient(0deg, transparent 10%, rgba(217, 70, 239, 0.34) 55%, rgba(251, 113, 133, 0.42) 100%)'
                : 'linear-gradient(0deg, transparent 10%, rgba(168, 85, 247, 0.34) 55%, rgba(56, 189, 248, 0.4) 100%)',
            boxShadow: 'inset 0 0 32px rgba(192, 132, 252, 0.85)',
          }}
        />
      )}

      {/* Scorching Volcanic Detonation Screen-Edge Flash when a Heated Tile Explodes */}
      {lavaBlastFlash && (
        <div
          key={`lava_blast_${lavaBlastFlash.key}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 rounded-lg border-2 border-[#fde047] animate-lava-scorch-flash"
          style={{
            background:
              'radial-gradient(ellipse at 50% 60%, rgba(254, 240, 138, 0.32) 0%, rgba(249, 115, 22, 0.34) 42%, rgba(220, 38, 38, 0.48) 100%)',
            boxShadow: 'inset 0 0 38px rgba(239, 68, 68, 0.9), 0 0 24px rgba(249, 115, 22, 0.75)',
          }}
        />
      )}

      {/* Luminous Particle Sweep Overlay across Zhuyin Pool on Word Launch */}
      {submitSuccessBurst && (
        <div
          key={`panel_launch_${submitSuccessBurst.id}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 overflow-hidden rounded-lg"
        >
          <div
            className="absolute inset-y-0 w-1/2 animate-composer-launch-sweep"
            style={{
              background: `linear-gradient(90deg, transparent 0%, ${submitSuccessBurst.colorHex}45 45%, #ffffffaa 62%, ${submitSuccessBurst.colorHex}35 80%, transparent 100%)`,
            }}
          />
          <div
            className="absolute inset-0 rounded-lg border-2 animate-vfx-crit-flash"
            style={{
              borderColor: submitSuccessBurst.colorHex,
              boxShadow: `inset 0 0 24px ${submitSuccessBurst.colorHex}66`,
            }}
          />
        </div>
      )}
      {/* Compact Header: Pool Progress + Subtle Mode Toggle */}
      <div
        className={`flex items-center justify-between gap-2 pb-1 border-b ${skin.headerBorderClass}`}
      >
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs min-w-0">
          <span className={`font-display text-xs sm:text-sm font-bold ${skin.headerTitleClass}`}>
            專屬注音卡池
          </span>
          {skin.id !== 'classic_filigree' && (
            <>
              <span aria-hidden="true" className="text-[#475569] hidden sm:inline">·</span>
              <span
                className="text-[11px] font-medium hidden sm:inline"
                style={{ color: skin.accentHex }}
              >
                {skin.name}
              </span>
            </>
          )}
          <span aria-hidden="true" className="text-[#475569]">·</span>
          <span className="font-mono tabular-nums text-[#cbd5e1]">
            {unlockedCount}/{TOTAL_ZHUYIN_COUNT} 音
          </span>
          <span aria-hidden="true" className="text-[#475569] hidden md:inline">·</span>
          <span className="text-[#34d399] hidden md:inline truncate">
            {unlockedCount >= TOTAL_ZHUYIN_COUNT
              ? '已解鎖全部 37 注音'
              : bossWeaknessSymbols.length > 0
                ? '打對 +1 新注音 · 黃點＝弱點'
                : '每打對 1 詞解鎖 +1 新注音'}
          </span>
        </div>

        {/* Mode Toggle: Clickable Zhuyin Rune Pool (default) vs Desktop Physical Keyboard */}
        <button
          type="button"
          onClick={() => {
            sound.playCursor();
            clearKeyboardTransientState();
            setDraft(EMPTY_SYLLABLE_DRAFT);
            setInputMode((prev) => (prev === 'pool' ? 'keyboard' : 'pool'));
          }}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#3a4663] bg-[#141a2a] text-[11px] font-semibold text-[#cbd5e1] hover:border-[#e0b354] hover:text-[#fef08a] transition-colors cursor-pointer shrink-0"
          title={
            inputMode === 'pool'
              ? '切換為實體鍵盤直接打字輸入'
              : '切換回免鍵盤注音卡池點選拼詞'
          }
        >
          {inputMode === 'pool' ? (
            <>
              <Keyboard className="w-3 h-3 text-[#e0b354]" />
              <span>鍵盤輸入</span>
            </>
          ) : (
            <>
              <Wand2 className="w-3 h-3 text-[#34d399]" />
              <span>注音點選</span>
            </>
          )}
        </button>
      </div>

      {paused ? (
        <div className="flex-1 min-h-[155px] rounded-md border border-[#e0b354]/30 bg-[#0a0e18]/90 px-4 py-5 flex flex-col items-center justify-center text-center gap-2 select-none">
          <div className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#1d1810] border border-[#e0b354]/60 text-[#facc15]">
            <Lock className="w-4 h-4" />
          </div>
          <div className="font-display text-sm font-bold text-[#f3efe6]">
            暫停中 · 注音卡池已封鎖
          </div>
          <p className="text-[11px] text-[#94a3b8] max-w-sm leading-relaxed">
            為避免暫停期間預先檢視注音與構思詞彙，卡池符號與拼詞欄已暫時隱藏，繼續戰鬥後將立即恢復。
          </p>
        </div>
      ) : (
        <>
          {/* Teammate Hold-to-Revive Channeling Lockout Banner */}
          {revivingTargetName && (
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-[#facc15]/85 bg-[#2a1f08]/95 text-[11px] sm:text-xs text-[#fef08a] shadow-[0_0_16px_rgba(250,204,21,0.28)]">
              <Sparkles className="w-3.5 h-3.5 text-[#facc15] shrink-0 animate-pulse" />
              <span className="truncate font-bold">
                正在長按復活【{revivingTargetName}】… 暫停輸入注音與施法（放開角色即可恢復）
              </span>
            </div>
          )}

          {/* Rescued Lamb Pet First-Character Word Hint Banner */}
          {lambHint && !revivingTargetName && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-md border border-[#38bdf8]/75 bg-[#0d2236]/95 text-[11px] sm:text-xs text-[#e0f2fe] shadow-[0_0_14px_rgba(56,189,248,0.26)]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Lightbulb className="w-3.5 h-3.5 text-[#facc15] shrink-0 animate-pulse" />
                <span className="truncate">
                  <strong className="text-[#7dd3fc]">小羊【{lambHint.lambName}】靈感：</strong>
                  卡池可組未拼過的「
                  <strong className="text-[#fef08a] text-sm font-black mx-0.5">
                    {lambHint.firstChar}
                  </strong>
                  …」開頭 <strong className="font-mono">{lambHint.wordLength}</strong> 字詞
                  {lambHint.hitsWeakness && (
                    <span className="ml-1.5 text-[#facc15] font-bold">· 命中弱點</span>
                  )}
                  {lambHint.isBible && (
                    <span className="ml-1.5 text-[#fde047] font-bold">· 聖經詞</span>
                  )}
                </span>
              </div>
              <span className="font-mono tabular-nums text-[10px] text-[#93c5fd] shrink-0">
                {Math.max(1, Math.ceil((lambHint.expiresAt - Date.now()) / 1000))}s
              </span>
            </div>
          )}

          {/* Compact Boss Pool Mechanic Alert Strip (Lava Tiles / Silenced Symbol / Absorbed Flash) */}
          {(myHeatedTiles.length > 0 || silencedSymbol || recentAbsorbedSymbol) && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] sm:text-[11px]">
              {myHeatedTiles.length > 0 && (
                <div
                  className={`relative overflow-hidden flex-1 min-w-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded border transition-colors ${
                    hasCriticalLavaTile
                      ? 'border-[#fde047] bg-gradient-to-r from-[#581209]/95 via-[#7c1d0c]/95 to-[#450a0a]/95 text-[#fef08a] shadow-[0_0_16px_rgba(239,68,68,0.65)]'
                      : 'border-[#f97316]/85 bg-gradient-to-r from-[#3a1207]/95 via-[#4d180a]/95 to-[#2d0d06]/95 text-[#fed7aa] shadow-[0_0_12px_rgba(249,115,22,0.4)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#fde047]/35 to-transparent animate-lava-strip-sweep"
                  />
                  <Flame
                    className={`relative z-10 w-3.5 h-3.5 shrink-0 ${
                      hasCriticalLavaTile ? 'text-[#fef08a] animate-bounce' : 'text-[#fb923c]'
                    }`}
                  />
                  <span className="relative z-10 truncate">
                    <strong className="text-[#fffbeb]">
                      過熱熔岩「
                      {myHeatedTiles
                        .map((h) => `${h.symbol} ${Math.ceil(h.remainingMs / 1000)}s`)
                        .join('・')}
                      」
                    </strong>
                    {hasCriticalLavaTile
                      ? ' 即將爆裂！快趁熱打出 +30% 傷・破盾 +1！'
                      : '：趁熱組詞傷害 +30%・破盾 +1，逾時爆裂灼傷'}
                  </span>
                </div>
              )}
              {silencedSymbol && (
                <div className="flex-1 min-w-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-[#a855f7]/70 bg-[#1e1030]/90 text-[#e9d5ff]">
                  <Lock className="w-3 h-3 text-[#c084fc] shrink-0" />
                  <span className="truncate">
                    <strong className="text-[#f5d0fe]">失語靜默「{silencedSymbol}」</strong>
                    ：暫時封鎖，避開組詞額外 +1 能或破盾解除
                  </span>
                </div>
              )}
              {recentAbsorbedSymbol && (
                <div className="flex-1 min-w-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-[#e879f9]/85 bg-gradient-to-r from-[#2e103d]/95 via-[#3d102a]/95 to-[#220a2e]/95 text-[#fae8ff] shadow-[0_0_14px_rgba(192,132,252,0.45)] animate-pulse">
                  <AlertCircle className="w-3 h-3 text-[#f0abfc] shrink-0" />
                  <span className="truncate">
                    <strong className="text-white">
                      注音「{recentAbsorbedSymbol}」已被
                      {stageId === 'babel_abyss' ? '吞言巨獸' : '星界巨像'}吸走吞噬！
                    </strong>
                    持續打詞可重新解鎖新注音
                  </span>
                </div>
              )}
            </div>
          )}

          {/* TOP COMPOSER & HYBRID CANDIDATE STRIP (Pool Mode) OR Classic Input (Keyboard Mode) */}
          {inputMode === 'pool' ? (
            <div className="space-y-1">
              {/* Composer Readout Bar + Mobile Inline Backspace/Clear/Send Controls (zero extra bottom row on phones!) */}
              <div className="flex items-stretch gap-1">
                <div
                  data-zhuyin-composer="true"
                  className={`flex-1 min-w-0 min-h-[2.25rem] sm:min-h-[2rem] px-2.5 py-0.5 rounded-md border flex items-center gap-1.5 overflow-x-auto ${skin.inputClass}`}
                >
                  {committedChars && (
                    <span className="text-sm font-black tracking-wide text-[#fef08a] shrink-0">
                      {committedChars}
                    </span>
                  )}
                  {pendingSyllables.map((syl, idx) => (
                    <span
                      key={`${syl}_${idx}`}
                      className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#182940] border border-[#38bdf8]/60 text-[11px] font-bold text-[#e0f2fe] shrink-0"
                    >
                      {formatTonedSyllableDisplay(syl)}
                    </span>
                  ))}
                  {hasDraft && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#2e2410] border border-[#facc15] text-[11px] font-black text-[#fef08a] shrink-0 animate-pulse">
                      {lighting.draftBase}
                    </span>
                  )}
                  {!hasPoolBuffer && (
                    <span className="text-[11px] text-[#64748b] truncate select-none">
                      {revivingTargetName
                        ? `長按復活【${revivingTargetName}】中…`
                        : disabled
                          ? '戰鬥結束或角色已陣亡'
                          : '點注音＋聲調拼詞'}
                    </span>
                  )}
                  {(loadingCandidates || submittingWord) && (
                    <Loader2 className="w-3.5 h-3.5 text-[#e0b354] animate-spin ml-auto shrink-0" />
                  )}
                </div>

                {/* Mobile-only inline action buttons right beside the composer readout */}
                <div className="flex sm:hidden items-stretch gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={disabled || !hasPoolBuffer}
                    onClick={handlePoolBackspace}
                    aria-label="倒退一格"
                    title="倒退一格"
                    className="inline-flex items-center justify-center w-9 rounded-md border border-[#33405c] bg-[#141a29] text-[#cbd5e1] active:scale-90 disabled:opacity-30 cursor-pointer touch-manipulation"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled || !hasPoolBuffer}
                    onClick={() => {
                      sound.playTileUndo();
                      triggerHaptic(6);
                      clearPoolComposer();
                    }}
                    aria-label="清空目前拼音"
                    title="清空"
                    className="inline-flex items-center justify-center w-9 rounded-md border border-[#33405c] bg-[#141a29] text-[#94a3b8] active:scale-90 disabled:opacity-30 cursor-pointer touch-manipulation"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canSubmitPoolWord}
                    onClick={handlePoolSubmitClick}
                    aria-label="送出集能"
                    className={`inline-flex items-center justify-center gap-1 px-2.5 rounded-md font-black text-xs whitespace-nowrap active:scale-95 disabled:opacity-35 transition-transform cursor-pointer touch-manipulation ${skin.submitBtnClass}`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>送出</span>
                  </button>
                </div>
              </div>

              {/* FIXED-HEIGHT HYBRID CANDIDATE BAR (方式 B) — Also displays compact feedback/errors when idle */}
              <div
                key={!hasPoolBuffer && wordFeedback && !wordFeedback.ok ? `pool_err_${errorShakeKey}` : 'pool_bar'}
                className={`h-9 sm:h-8 rounded-md border px-2 flex items-center gap-1.5 overflow-x-auto transition-colors ${
                  !hasPoolBuffer && wordFeedback && !wordFeedback.ok
                    ? 'border-[#fb7185]/80 bg-[#2a1218]/95 animate-hit'
                    : 'border-[#2a344c] bg-[#0b0f19]/90'
                }`}
              >
                {pendingSyllables.length > 0 ? (
                  <>
                    {/* 1. Multi-syllable Homophone Full-Word Candidates (1-tap instant cast!) */}
                    {wordCandidates.length > 0 && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-bold text-[#e0b354] whitespace-nowrap select-none">
                          詞彙:
                        </span>
                        {wordCandidates.map((cand) => {
                          const fullWord = committedChars ? `${committedChars}${cand.word}` : cand.word;
                          const baseSyllables = pendingSyllables.map((s) => s.replace(/[ˊˇˋ˙]/g, ''));
                          const hitsCreativeWeakness =
                            !cand.used &&
                            (Boolean(cand.hitsWeakness) ||
                              (targetWeaknesses.length > 0 &&
                                getHitWeaknesses(
                                  {
                                    word: fullWord,
                                    category: cand.isBible
                                      ? 'bible'
                                      : cand.isIdiom
                                        ? 'idiom'
                                        : 'general',
                                    isBible: cand.isBible,
                                    isIdiom: cand.isIdiom,
                                    syllables: baseSyllables,
                                  },
                                  targetWeaknesses,
                                ).length > 0));
                          return (
                            <button
                              key={cand.word}
                              type="button"
                              disabled={disabled || cand.used || submittingWord}
                              onClick={() => handlePickFullWord(cand)}
                              className={`inline-flex items-center gap-1 h-8 sm:h-7 px-2.5 rounded border text-xs font-black transition-all active:scale-95 touch-manipulation whitespace-nowrap shrink-0 ${
                                cand.used
                                  ? 'bg-[#151822] border-[#282f42] text-[#64748b] line-through cursor-not-allowed'
                                  : hitsCreativeWeakness
                                    ? 'bg-[#36280d] border-[#facc15] text-[#fef08a] shadow-[0_0_10px_rgba(250,204,21,0.45)] hover:bg-[#4a3712] cursor-pointer'
                                    : 'bg-[#122b29] border-[#34d399]/80 text-[#ecfdf5] shadow-[0_0_8px_rgba(52,211,153,0.3)] hover:bg-[#173a37] cursor-pointer'
                              }`}
                              title={
                                cand.used
                                  ? '本場已使用過此詞'
                                  : hitsCreativeWeakness
                                    ? `命中首領弱點！點選立即施放「${fullWord}」`
                                    : `點選立即施放「${fullWord}」`
                              }
                            >
                              <span>{fullWord}</span>
                              {cand.used ? (
                                <span className="text-[9px] font-semibold">已用</span>
                              ) : cand.isBible ? (
                                <span className="text-[9px] text-[#fde047]">聖</span>
                              ) : cand.isIdiom ? (
                                <span className="text-[9px] text-[#7dd3fc]">成</span>
                              ) : null}
                            </button>
                          );
                        })}
                        <span aria-hidden="true" className="text-[#334155] mx-0.5">|</span>
                      </div>
                    )}

                    {/* 2. Single-Character Candidates for First Pending Syllable (for custom/Bible spelling) */}
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[10px] text-[#94a3b8] whitespace-nowrap select-none">
                        {pendingSyllables.length >= 2 ? '單字:' : '選字或續拼:'}
                      </span>
                      {singleCharCandidates.map((ch) => (
                        <button
                          key={ch}
                          type="button"
                          disabled={disabled || submittingWord}
                          onClick={() => handlePickSingleChar(ch)}
                          className="inline-flex items-center justify-center min-w-[2.1rem] h-8 sm:min-w-[1.8rem] sm:h-7 px-1.5 rounded border border-[#313d57] bg-[#151b2b] text-sm font-bold text-[#f3efe6] hover:border-[#e0b354] hover:bg-[#232b40] hover:text-[#fef08a] active:scale-90 transition-all touch-manipulation cursor-pointer shrink-0"
                        >
                          {ch}
                        </button>
                      ))}
                    </div>
                  </>
                ) : hasDraft ? (
                  <div className="flex items-center gap-2 text-xs text-[#94a3b8] whitespace-nowrap">
                    <Sparkles className="w-3.5 h-3.5 text-[#facc15] shrink-0" />
                    {lighting.canCommitTone ? (
                      <span>
                        已拼「<strong className="text-[#fef08a]">{lighting.draftBase}</strong>」—
                        點選亮起的<strong className="text-[#38bdf8] mx-1">聲調</strong>完成此字音，或繼續點亮起的韻母
                      </span>
                    ) : (
                      <span>
                        已選「<strong className="text-[#fef08a]">{lighting.draftBase}</strong>」—
                        請點選下方亮起的介音或韻母
                      </span>
                    )}
                  </div>
                ) : committedChars ? (
                  <div className="flex items-center gap-2 text-xs text-[#cbd5e1] whitespace-nowrap">
                    <Sparkles className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                    {Array.from(committedChars).length >= 2 ? (
                      <span>
                        已組「<strong className="text-[#fef08a]">{committedChars}</strong>」—
                        可按「送出集能」立即攻擊，或繼續拼第 {Array.from(committedChars).length + 1} 字
                      </span>
                    ) : (
                      <span>
                        已選第一字「<strong className="text-[#fef08a]">{committedChars}</strong>」—
                        請繼續點選注音拼下一個字
                      </span>
                    )}
                  </div>
                ) : wordFeedback ? (
                  <div
                    className={`flex items-center gap-2 text-xs w-full min-w-0 ${
                      wordFeedback.ok ? 'text-[#e2e8f0]' : 'text-[#fecdd3]'
                    }`}
                  >
                    {wordFeedback.ok ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5 text-[#e0b354] shrink-0" />
                        <span className="font-bold text-[#fef08a] shrink-0">
                          【{wordFeedback.word}】
                        </span>
                        {typeof wordFeedback.damage === 'number' && wordFeedback.damage > 0 && (
                          <span className="font-mono text-[#fb7185] font-semibold shrink-0">
                            -{wordFeedback.damage}
                          </span>
                        )}
                        <span className="font-mono text-[#38bdf8] font-semibold shrink-0">
                          +{wordFeedback.energyGain}能
                        </span>
                        {wordFeedback.unlockedSymbol && (
                          <span className="text-[#fde047] font-bold shrink-0">
                            +{wordFeedback.unlockedSymbol}音
                          </span>
                        )}
                        {wordFeedback.shieldsBroken > 0 && (
                          <span className="text-[#fb923c] font-bold shrink-0">
                            破盾-{wordFeedback.shieldsBroken}
                          </span>
                        )}
                        {(wordFeedback.bibleSnippet || wordFeedback.dictDef) && (
                          <span className="text-[11px] text-[#94a3b8] truncate inline-flex items-center gap-1 ml-1">
                            <BookOpen className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {wordFeedback.bibleSnippet
                                ? `${wordFeedback.bibleRef ? `[${wordFeedback.bibleRef}] ` : ''}${wordFeedback.bibleSnippet}`
                                : wordFeedback.dictDef}
                            </span>
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-3.5 h-3.5 text-[#fb7185] shrink-0" />
                        <span className="truncate">{wordFeedback.message}</span>
                      </>
                    )}
                  </div>
                ) : (
                  <span className="text-[11px] text-[#64748b] select-none truncate">
                    提示：連拼多字注音（例如 ㄕˉ + ㄕㄥˉ）將自動列出「師生 / 失聲」等所有同音詞，點選即可一鍵出招！
                  </span>
                )}
              </div>
            </div>
          ) : (
            /* Optional Desktop Physical Keyboard Input Form */
            <form onSubmit={handleKeyboardSubmit} className="space-y-1.5">
              <div className="flex gap-1.5">
                <div className="relative flex-1">
                  <input
                    ref={inputRef}
                    type="text"
                    value={inputText}
                    disabled={disabled}
                    onCompositionStart={(e) => {
                      setIsComposing(true);
                      setComposingText(e.data ?? '');
                    }}
                    onCompositionUpdate={(e) => {
                      const data = e.data ?? '';
                      const domVal = e.currentTarget.value;
                      setComposingText(data);
                      if (!data && !domVal) {
                        setInputText('');
                        clearKeyboardTransientState();
                      } else {
                        setIsComposing(Boolean(data || domVal));
                      }
                    }}
                    onCompositionEnd={(e) => {
                      const domVal = e.currentTarget.value;
                      setIsComposing(false);
                      setComposingText('');
                      setInputText(domVal);
                      setLocalKeyboardError(null);
                      if (!domVal.replace(/[ㄅ-ㄦˊˇˋ˙\s]/g, '').trim()) {
                        setVerification(null);
                        setVerifying(false);
                        requestSeqRef.current += 1;
                      }
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      const nativeEvt = e.nativeEvent as InputEvent | undefined;
                      const nativeComposing = Boolean(nativeEvt?.isComposing);
                      const isDeleteAction = Boolean(nativeEvt?.inputType?.startsWith('delete'));
                      setInputText(val);
                      setLocalKeyboardError(null);
                      if (!val) {
                        clearKeyboardTransientState();
                      } else if (!nativeComposing) {
                        setIsComposing(false);
                        setComposingText('');
                      } else {
                        setIsComposing(true);
                        setComposingText((prev) => {
                          if (isDeleteAction) return '';
                          return prev && val.includes(prev) ? prev : '';
                        });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.key === 'Backspace' ||
                        e.key === 'Delete' ||
                        e.key === 'Escape' ||
                        e.code === 'Backspace' ||
                        e.code === 'Delete' ||
                        e.code === 'Escape'
                      ) {
                        scheduleDomInputSync();
                      }
                    }}
                    onKeyUp={(e) => {
                      if (
                        e.key === 'Backspace' ||
                        e.key === 'Delete' ||
                        e.key === 'Escape' ||
                        e.code === 'Backspace' ||
                        e.code === 'Delete' ||
                        e.code === 'Escape'
                      ) {
                        scheduleDomInputSync();
                      }
                    }}
                    onBlur={(e) => {
                      const domVal = e.currentTarget.value;
                      setIsComposing(false);
                      setComposingText('');
                      setInputText(domVal);
                      if (!domVal) {
                        clearKeyboardTransientState();
                      }
                    }}
                    placeholder={
                      revivingTargetName
                        ? `正在長按復活【${revivingTargetName}】，放開即可恢復輸入…`
                        : disabled
                          ? '戰鬥結束或角色已陣亡'
                          : '直接輸入繁中詞語、聖經詞或成語，按 Enter 集能破盾…'
                    }
                    autoFocus
                    data-zhuyin-composer="true"
                    className={`w-full h-9 px-3 pr-8 rounded-md border text-base sm:text-sm font-semibold text-[#f3efe6] placeholder:text-[#64748b] placeholder:text-xs placeholder:font-normal focus:outline-none disabled:opacity-45 transition-colors ${
                      localKeyboardError || (activeVerification && !activeVerification.valid)
                        ? 'bg-[#1b0e13] border-[#fb7185] focus:border-[#fb7185]'
                        : activeVerification && activeVerification.valid
                          ? 'bg-[#0d1d19] border-[#34d399] focus:border-[#34d399]'
                          : skin.inputClass
                    }`}
                  />
                  {(verifying || submittingWord) && (
                    <Loader2 className="w-3.5 h-3.5 text-[#e0b354] animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
                  )}
                </div>

                <button
                  type="submit"
                  disabled={disabled || !inputText.trim() || submittingWord}
                  className={`inline-flex items-center gap-1 h-9 px-3.5 rounded-md font-bold text-xs sm:text-sm disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${skin.submitBtnClass}`}
                >
                  <Send className="w-3.5 h-3.5" />
                  送出集能
                </button>
              </div>

              {/* Dedicated Live Hint & Error Feedback Strip for Keyboard Input */}
              {(() => {
                const hasTyped = Boolean(effectiveInputText.trim());
                const chineseLen = Array.from(committedChineseText).length;
                const matchedVerification =
                  committedChineseText &&
                  verification &&
                  verification.word === committedChineseText
                    ? verification
                    : null;

                // Determine active state: local submit error > live verification error > live verification ok > live hint > last server feedback > idle hint
                const isLiveInvalid = Boolean(matchedVerification && !matchedVerification.valid);
                const isLiveValid = Boolean(matchedVerification && matchedVerification.valid);
                const showLocalErr = Boolean(localKeyboardError);
                const showServerErr = Boolean(
                  !hasTyped && !showLocalErr && wordFeedback && !wordFeedback.ok,
                );
                const isErrorState = showLocalErr || isLiveInvalid || showServerErr;

                return (
                  <div
                    key={isErrorState ? `kb_err_${errorShakeKey}` : 'kb_hint'}
                    className={`min-h-[2rem] rounded-md border px-2.5 py-1 flex items-center gap-2 text-xs overflow-x-auto transition-colors ${
                      isErrorState
                        ? 'border-[#fb7185]/85 bg-[#2a1218]/95 text-[#fecdd3] animate-hit'
                        : isLiveValid
                          ? 'border-[#34d399]/75 bg-[#0e241f]/95 text-[#d1fae5]'
                          : 'border-[#2a344c] bg-[#0b0f19]/90 text-[#cbd5e1]'
                    }`}
                  >
                    {showLocalErr && localKeyboardError ? (
                      <>
                        <AlertCircle className="w-3.5 h-3.5 text-[#fb7185] shrink-0" />
                        <span className="font-bold text-[#fecdd3] shrink-0">無法送出：</span>
                        <span className="truncate">{localKeyboardError.message}</span>
                        {localKeyboardError.missingSymbols.length > 0 && (
                          <span className="inline-flex items-center gap-1 ml-auto shrink-0">
                            <span className="text-[10px] text-[#fda4af]">缺注音</span>
                            {localKeyboardError.missingSymbols.map((sym) => (
                              <span
                                key={sym}
                                className="px-1 py-0.2 rounded bg-[#4c1420] border border-[#fb7185]/70 text-[11px] font-black text-white"
                              >
                                {sym}
                              </span>
                            ))}
                          </span>
                        )}
                      </>
                    ) : isLiveInvalid && matchedVerification ? (
                      <>
                        <AlertCircle className="w-3.5 h-3.5 text-[#fb7185] shrink-0" />
                        <span className="font-bold text-[#fecdd3] shrink-0">
                          【{matchedVerification.word}】
                        </span>
                        <span className="truncate">
                          {matchedVerification.errors[0] || '詞彙不符合卡池注音或辭典規則'}
                        </span>
                        {verificationMissingSymbols.length > 0 && (
                          <span className="inline-flex items-center gap-1 ml-auto shrink-0">
                            <span className="text-[10px] text-[#fda4af]">缺注音</span>
                            {verificationMissingSymbols.map((sym) => (
                              <span
                                key={sym}
                                className="px-1 py-0.2 rounded bg-[#4c1420] border border-[#fb7185]/70 text-[11px] font-black text-white"
                              >
                                {sym}
                              </span>
                            ))}
                          </span>
                        )}
                      </>
                    ) : isLiveValid && matchedVerification ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                        <span className="font-bold text-[#fef08a] shrink-0">
                          可施放【{matchedVerification.word}】
                        </span>
                        {matchedVerification.isBible && (
                          <span className="px-1.5 py-0.2 rounded bg-[#3b2d10] border border-[#facc15]/60 text-[10px] font-bold text-[#fde047] shrink-0">
                            聖經
                          </span>
                        )}
                        {matchedVerification.isIdiom && (
                          <span className="px-1.5 py-0.2 rounded bg-[#142a40] border border-[#38bdf8]/60 text-[10px] font-bold text-[#7dd3fc] shrink-0">
                            成語
                          </span>
                        )}
                        {verificationHitsWeakness && (
                          <span className="px-1.5 py-0.2 rounded bg-[#3b260d] border border-[#fb923c]/70 text-[10px] font-bold text-[#fdba74] shrink-0">
                            命中弱點!
                          </span>
                        )}
                        {(matchedVerification.bibleSnippet || matchedVerification.dictDef) && (
                          <span className="text-[11px] text-[#a7f3d0]/90 truncate">
                            {matchedVerification.bibleSnippet
                              ? `${matchedVerification.bibleRef ? `[${matchedVerification.bibleRef}] ` : ''}${matchedVerification.bibleSnippet}`
                              : matchedVerification.dictDef}
                          </span>
                        )}
                        <span className="text-[10px] font-semibold text-[#6ee7b7] ml-auto shrink-0">
                          按 Enter 送出
                        </span>
                      </>
                    ) : hasTyped ? (
                      verifying ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 text-[#e0b354] animate-spin shrink-0" />
                          <span className="text-[#cbd5e1] truncate">
                            正在檢核「{committedChineseText}」與注音卡池…
                          </span>
                        </>
                      ) : isComposing && liveZhuyinSymbols.length > 0 ? (
                        <>
                          <Sparkles className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                          <span className="text-[#bae6fd] truncate">
                            拼字中（{liveZhuyinSymbols.join(' ')}）— 對應注音已在下方卡池亮起
                          </span>
                        </>
                      ) : chineseLen < 2 ? (
                        <>
                          <Sparkles className="w-3.5 h-3.5 text-[#facc15] shrink-0" />
                          <span className="text-[#fde68a] truncate">
                            提示：請輸入至少 2 個繁體中文字（目前 {chineseLen} 字），下方卡池會同步亮起對應注音
                          </span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5 text-[#e0b354] shrink-0" />
                          <span className="text-[#cbd5e1] truncate">
                            輸入完成後按 Enter 即可詠唱「{committedChineseText}」集能攻擊
                          </span>
                        </>
                      )
                    ) : wordFeedback ? (
                      wordFeedback.ok ? (
                        <>
                          <Sparkles className="w-3.5 h-3.5 text-[#e0b354] shrink-0" />
                          <span className="font-bold text-[#fef08a] shrink-0">
                            【{wordFeedback.word}】
                          </span>
                          {typeof wordFeedback.damage === 'number' && wordFeedback.damage > 0 && (
                            <span className="font-mono text-[#fb7185] font-semibold shrink-0">
                              -{wordFeedback.damage}
                            </span>
                          )}
                          <span className="font-mono text-[#38bdf8] font-semibold shrink-0">
                            +{wordFeedback.energyGain}能
                          </span>
                          {wordFeedback.unlockedSymbol && (
                            <span className="text-[#fde047] font-bold shrink-0">
                              +{wordFeedback.unlockedSymbol}音
                            </span>
                          )}
                          {wordFeedback.shieldsBroken > 0 && (
                            <span className="text-[#fb923c] font-bold shrink-0">
                              破盾-{wordFeedback.shieldsBroken}
                            </span>
                          )}
                          {(wordFeedback.bibleSnippet || wordFeedback.dictDef) && (
                            <span className="text-[11px] text-[#94a3b8] truncate inline-flex items-center gap-1 ml-1">
                              <BookOpen className="w-3 h-3 shrink-0" />
                              <span className="truncate">
                                {wordFeedback.bibleSnippet
                                  ? `${wordFeedback.bibleRef ? `[${wordFeedback.bibleRef}] ` : ''}${wordFeedback.bibleSnippet}`
                                  : wordFeedback.dictDef}
                              </span>
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3.5 h-3.5 text-[#fb7185] shrink-0" />
                          <span className="font-bold text-[#fecdd3] shrink-0">
                            {wordFeedback.word ? `【${wordFeedback.word}】` : '送出失敗：'}
                          </span>
                          <span className="truncate">{wordFeedback.message}</span>
                        </>
                      )
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 text-[#e0b354] shrink-0" />
                        <span className="text-[11px] text-[#94a3b8] truncate">
                          {bossWeaknessSymbols.length > 0
                            ? `提示：輸入含弱點注音「${bossWeaknessSymbols.join(' / ')}」的 2–4 字詞可破盾，輸入時將即時檢查是否可用`
                            : '提示：輸入 2–4 字繁中詞語、成語或聖經詞按 Enter 集能，輸入時將即時檢查並標示缺少注音'}
                        </span>
                      </>
                    )}
                  </div>
                );
              })()}
            </form>
          )}

          {/* SMART-DIMMING INTERACTIVE ZHUYIN RUNE MATRIX + RESPONSIVE ACTION KEYPAD */}
          <div className="flex flex-col sm:flex-row items-stretch gap-1.5 sm:gap-2">
            <div className="flex-1 min-w-0 space-y-1">
              {/* Row 1: 聲母 */}
              <div className="flex items-start gap-1.5">
                <span
                  className={`text-[10px] font-semibold w-7 shrink-0 pt-2 sm:pt-1.5 select-none ${skin.rowLabelClass}`}
                >
                  聲母
                </span>
                <div className="flex flex-wrap gap-1 flex-1">
                  {initials.map((tile) => renderTile(tile, skin.initialTileClass))}
                </div>
              </div>

              {/* Row 2: 介音 + 5 聲調按鈕 (Combined compact row!) */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-[10px] font-semibold w-7 shrink-0 select-none ${skin.rowLabelClass}`}
                  >
                    介音
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {medials.map((tile) => renderTile(tile, skin.medialTileClass))}
                  </div>
                </div>

                {inputMode === 'pool' && (
                  <div className="flex items-center gap-1 pl-0 sm:pl-2 sm:border-l border-[#2e3a56]">
                    <span className="text-[10px] font-semibold text-[#7dd3fc] w-7 sm:w-auto shrink-0 select-none">
                      聲調
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {ZHUYIN_TONES.map((t) => {
                        const isToneLit = lighting.litTones.has(t.tone);
                        return (
                          <button
                            key={t.label}
                            type="button"
                            disabled={disabled || !isToneLit}
                            onClick={() => handleToneClick(t.tone)}
                            className={`inline-flex items-center justify-center h-9 sm:h-7 px-2 min-w-[2.25rem] sm:min-w-[2rem] rounded border text-xs font-black select-none transition-all duration-120 touch-manipulation ${
                              isToneLit
                                ? 'bg-[#12334d] border-[#38bdf8] text-[#e0f2fe] shadow-[0_0_10px_rgba(56,189,248,0.6)] hover:bg-[#1a486b] hover:scale-105 active:scale-90 cursor-pointer'
                                : 'bg-[#0d111b]/60 border-[#1e2638]/70 text-[#475569] opacity-25 cursor-not-allowed'
                            }`}
                            title={`${t.label}（${t.displayMark}）`}
                          >
                            {t.tone === '' ? '一聲' : t.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Row 3: 韻母 */}
              <div className="flex items-start gap-1.5">
                <span
                  className={`text-[10px] font-semibold w-7 shrink-0 pt-2 sm:pt-1.5 select-none ${skin.rowLabelClass}`}
                >
                  韻母
                </span>
                <div className="flex flex-wrap gap-1 flex-1">
                  {finals.map((tile) => renderTile(tile, skin.finalTileClass))}
                </div>
              </div>
            </div>

            {/* Desktop/Tablet Right-Hand Action Keypad (hidden on mobile portrait because inline composer actions handle it!) */}
            {inputMode === 'pool' && (
              <div className="hidden sm:flex shrink-0 sm:w-[5rem] sm:pl-2 sm:border-l border-[#2a344c]/80 flex-col gap-1">
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    disabled={disabled || !hasPoolBuffer}
                    onClick={handlePoolBackspace}
                    className="inline-flex items-center justify-center gap-1 h-7 rounded border border-[#33405c] bg-[#141a29] text-[#cbd5e1] hover:border-[#e0b354] hover:text-white disabled:opacity-35 cursor-pointer text-[11px]"
                    title="倒退一格 (Backspace)"
                    aria-label="倒退一格"
                  >
                    <Delete className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={disabled || !hasPoolBuffer}
                    onClick={() => {
                      sound.playTileUndo();
                      clearPoolComposer();
                    }}
                    className="inline-flex items-center justify-center gap-1 h-7 rounded border border-[#33405c] bg-[#141a29] text-[#94a3b8] hover:border-[#fb7185] hover:text-[#fecdd3] disabled:opacity-35 cursor-pointer text-[11px]"
                    title="清空目前拼音"
                    aria-label="清空目前拼音"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!canSubmitPoolWord}
                  onClick={handlePoolSubmitClick}
                  className={`flex-1 min-h-[3.25rem] inline-flex flex-col items-center justify-center gap-0.5 px-1.5 rounded-md font-bold text-xs leading-tight disabled:opacity-35 transition-colors cursor-pointer whitespace-nowrap ${skin.submitBtnClass}`}
                  title="送出目前組好的詞彙集能攻擊 (Enter)"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>送出集能</span>
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
