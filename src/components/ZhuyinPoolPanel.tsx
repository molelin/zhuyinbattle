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
import {
  lookupZhuyinCandidatesWithFallback,
  verifyWordWithFallback,
  type ZhuyinWordCandidate,
} from '../utils/wordApiClient.ts';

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

  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestSeqRef = useRef(0);
  const candSeqRef = useRef(0);
  const syncRafRef = useRef<number | null>(null);
  const syncTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (syncRafRef.current !== null) cancelAnimationFrame(syncRafRef.current);
      if (syncTimeoutRef.current !== null) window.clearTimeout(syncTimeoutRef.current);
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

  const recentAbsorbedSymbol = useMemo(() => {
    const ev = bossMechanic?.lastAbsorbedEvent;
    if (!ev || !myCombatantId) return null;
    if (Date.now() - ev.timestamp > 5_200) return null;
    return ev.symbolsByCombatantId[myCombatantId] ?? null;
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

  // Weakness Zhuyin initial symbols on the current target (for subtle visual indicator on tiles & candidates)
  const bossWeaknessSymbols = useMemo(
    () =>
      targetWeaknesses
        .filter((w) => w.kind === 'initial' && Boolean(w.value))
        .map((w) => w.value),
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

  // Trigger subtle visual shake whenever a fresh failed wordFeedback arrives from server/solo verifier
  const lastErrFeedbackIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (wordFeedback && !wordFeedback.ok && wordFeedback.id !== lastErrFeedbackIdRef.current) {
      lastErrFeedbackIdRef.current = wordFeedback.id;
      setErrorShakeKey((k) => k + 1);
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
    if (!activeVerification || !activeVerification.valid || bossWeaknessSet.size === 0) return false;
    return activeVerification.usedSymbols.some((s) => bossWeaknessSet.has(s));
  }, [activeVerification, bossWeaknessSet]);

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
      return;
    }
    sound.playCursor();
    setDraft((prev) => applyZhuyinTileToDraft(prev, symbol));
  };

  const handleToneClick = (tone: ZhuyinTone) => {
    if (disabled || paused || submittingWord) return;
    if (!lighting.litTones.has(tone)) {
      sound.playError();
      return;
    }
    const base = draftToBase(draft);
    if (!base) return;
    const toned = `${base}${tone}`;
    sound.playCursor();
    setPendingSyllables((prev) => [...prev.slice(-4), toned]);
    setDraft(EMPTY_SYLLABLE_DRAFT);
  };

  const handlePickSingleChar = (ch: string) => {
    if (disabled || paused || submittingWord) return;
    sound.playConfirm();
    setCommittedChars((prev) => `${prev}${ch}`);
    setPendingSyllables((prev) => prev.slice(1));
  };

  const handlePickFullWord = (cand: ZhuyinWordCandidate) => {
    if (disabled || paused || submittingWord) return;
    if (cand.used) {
      sound.playError();
      return;
    }
    sound.playConfirm();
    submitComposedWord(`${committedChars}${cand.word}`);
  };

  const handlePoolBackspace = useCallback(() => {
    if (disabled || paused || submittingWord) return;
    if (draft.initial || draft.medial || draft.final) {
      setDraft((prev) => backspaceDraft(prev));
      sound.playCursor();
    } else if (pendingSyllables.length > 0) {
      setPendingSyllables((prev) => prev.slice(0, -1));
      sound.playCursor();
    } else if (committedChars.length > 0) {
      setCommittedChars((prev) => Array.from(prev).slice(0, -1).join(''));
      sound.playCursor();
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

  // Render an interactive (or highlighted) Zhuyin tile button
  const renderTile = (tile: ZhuyinTile, accentClass: string) => {
    const isNew = isRecentlyUnlocked(tile.symbol);
    const isWeakness = bossWeaknessSet.has(tile.symbol);
    const isSilenced = Boolean(silencedSymbol && tile.symbol === silencedSymbol);
    const heatedEntry = heatedTileMap.get(tile.symbol);
    const heatedSec = heatedEntry ? Math.ceil(heatedEntry.remainingMs / 1000) : 0;

    if (inputMode === 'keyboard') {
      const isMatched = !isSilenced && keyboardHighlightedSymbols.has(tile.symbol);
      return (
        <span
          key={tile.id}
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
                  ? 'bg-gradient-to-b from-[#7c2d12]/90 to-[#451409]/95 border-[#fb923c] text-[#ffedd5] shadow-[0_0_12px_rgba(249,115,22,0.8)] animate-pulse'
                  : isNew
                    ? 'bg-[#362c14] border-[#fde047] text-[#fef08a] shadow-[0_0_12px_rgba(250,204,21,0.55)] scale-105'
                    : accentClass
          }`}
        >
          {tile.symbol}
          {isWeakness && !isSilenced && (
            <span
              className="absolute -top-1 -left-1 w-2 h-2 rounded-full bg-[#facc15] shadow-[0_0_6px_rgba(250,204,21,0.9)]"
              title="命中首領弱點注音"
            />
          )}
          {isSilenced && (
            <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-[#7c3aed] text-white flex items-center justify-center shadow">
              <Lock className="w-2 h-2" />
            </span>
          )}
          {heatedEntry && !isSilenced && (
            <span className="absolute -top-2 -right-1.5 px-1 rounded bg-[#ea580c] text-[#fff7ed] text-[8px] font-mono font-black leading-tight shadow">
              {heatedSec}s
            </span>
          )}
          {isNew && !heatedEntry && !isSilenced && (
            <span className="absolute -top-2 -right-1.5 px-1 rounded bg-[#facc15] text-[#11131a] text-[8px] font-black leading-tight">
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
        className={`relative inline-flex items-center justify-center min-w-[2.05rem] h-8 sm:min-w-[1.85rem] sm:h-7 px-1 rounded border font-bold text-sm sm:text-[13px] select-none transition-all duration-150 ${
          isSilenced
            ? 'bg-[#1f1033]/85 border-[#a855f7]/75 text-[#a78bfa]/65 line-through opacity-70 cursor-not-allowed'
            : isSelected
              ? 'bg-[#e0b354] border-[#fef08a] text-[#0d1018] shadow-[0_0_12px_rgba(250,204,21,0.85)] ring-2 ring-[#fef08a]/80 scale-105 z-10 cursor-pointer'
              : isGuiding
                ? heatedEntry
                  ? 'bg-[#7c2d12] border-[#fb923c] text-[#fff7ed] shadow-[0_0_12px_rgba(249,115,22,0.8)] hover:scale-105 cursor-pointer'
                  : 'bg-[#0c2d2a] border-[#34d399] text-[#ecfdf5] shadow-[0_0_10px_rgba(52,211,153,0.5)] hover:bg-[#11423d] hover:scale-105 cursor-pointer'
                : isLit
                  ? heatedEntry
                    ? 'bg-gradient-to-b from-[#7c2d12]/90 to-[#451409]/95 border-[#fb923c] text-[#ffedd5] shadow-[0_0_12px_rgba(249,115,22,0.75)] hover:brightness-125 hover:scale-105 cursor-pointer'
                    : isNew
                      ? 'bg-[#362c14] border-[#fde047] text-[#fef08a] shadow-[0_0_10px_rgba(250,204,21,0.5)] hover:brightness-125 cursor-pointer'
                      : `${accentClass} hover:brightness-125 hover:border-[#e0b354] hover:scale-105 active:scale-95 cursor-pointer`
                  : 'bg-[#0d111b]/60 border-[#1e2638]/70 text-[#475569] opacity-25 scale-[0.95] cursor-not-allowed'
        }`}
      >
        {tile.symbol}
        {isWeakness && isLit && (
          <span
            className="absolute -top-1 -left-1 w-2 h-2 rounded-full bg-[#facc15] shadow-[0_0_6px_rgba(250,204,21,0.95)]"
            title="命中首領弱點注音"
          />
        )}
        {isSilenced && (
          <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-[#7c3aed] text-white flex items-center justify-center shadow">
            <Lock className="w-2 h-2" />
          </span>
        )}
        {heatedEntry && isLit && !isSelected && (
          <span className="absolute -top-2 -right-1.5 px-1 rounded bg-[#ea580c] text-[#fff7ed] text-[8px] font-mono font-black leading-tight shadow">
            {heatedSec}s
          </span>
        )}
        {isNew && isLit && !isSelected && !heatedEntry && (
          <span className="absolute -top-2 -right-1.5 px-1 rounded bg-[#facc15] text-[#11131a] text-[8px] font-black leading-tight">
            NEW
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      className={`${skin.panelClass} rounded-lg px-2.5 py-2 sm:px-3 sm:py-2 flex flex-col justify-between gap-1.5 transition-colors duration-300 h-full`}
    >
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
                  卡池可組「
                  <strong className="text-[#fef08a] text-sm font-black mx-0.5">
                    {lambHint.firstChar}
                  </strong>
                  …」開頭的 <strong className="font-mono">{lambHint.wordLength}</strong> 字詞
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
                <div className="flex-1 min-w-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-[#f97316]/70 bg-[#2d1209]/90 text-[#fed7aa]">
                  <Flame className="w-3 h-3 text-[#fb923c] shrink-0" />
                  <span className="truncate">
                    <strong className="text-[#ffedd5]">
                      過熱熔岩「{myHeatedTiles.map((h) => h.symbol).join('、')}」
                    </strong>
                    ：趁熱組詞傷害 +30%・破盾 +1，逾時自爆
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
                <div className="flex-1 min-w-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-[#fb7185]/80 bg-[#321020]/95 text-[#fecdd3] animate-pulse">
                  <AlertCircle className="w-3 h-3 text-[#fb7185] shrink-0" />
                  <span className="truncate">
                    <strong className="text-white">
                      注音「{recentAbsorbedSymbol}」已被星界巨像吸收！
                    </strong>
                    持續打詞可重新解鎖新注音
                  </span>
                </div>
              )}
            </div>
          )}

          {/* TOP COMPOSER & HYBRID CANDIDATE STRIP (Pool Mode) OR Classic Input (Keyboard Mode) */}
          {inputMode === 'pool' ? (
            <div className="space-y-1.5">
              {/* Full-Width Composer Readout Bar */}
              <div
                className={`w-full min-h-[2rem] px-2.5 py-0.5 rounded-md border flex items-center gap-1.5 overflow-x-auto ${skin.inputClass}`}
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
                      ? `正在長按復活【${revivingTargetName}】，放開即可恢復輸入注音…`
                      : disabled
                        ? '戰鬥結束或角色已陣亡'
                        : '點擊下方注音與聲調拼詞（可連拼選同音詞或逐字點選）'}
                  </span>
                )}
                {(loadingCandidates || submittingWord) && (
                  <Loader2 className="w-3.5 h-3.5 text-[#e0b354] animate-spin ml-auto shrink-0" />
                )}
              </div>

              {/* FIXED-HEIGHT HYBRID CANDIDATE BAR (方式 B) — Also displays compact feedback/errors when idle */}
              <div
                key={!hasPoolBuffer && wordFeedback && !wordFeedback.ok ? `pool_err_${errorShakeKey}` : 'pool_bar'}
                className={`h-8 rounded-md border px-2 flex items-center gap-1.5 overflow-x-auto transition-colors ${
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
                        {wordCandidates.map((cand) => (
                          <button
                            key={cand.word}
                            type="button"
                            disabled={disabled || cand.used || submittingWord}
                            onClick={() => handlePickFullWord(cand)}
                            className={`inline-flex items-center gap-1 h-7 px-2.5 rounded border text-xs font-black transition-all whitespace-nowrap shrink-0 ${
                              cand.used
                                ? 'bg-[#151822] border-[#282f42] text-[#64748b] line-through cursor-not-allowed'
                                : cand.hitsWeakness
                                  ? 'bg-[#36280d] border-[#facc15] text-[#fef08a] shadow-[0_0_10px_rgba(250,204,21,0.45)] hover:bg-[#4a3712] cursor-pointer'
                                  : 'bg-[#122b29] border-[#34d399]/80 text-[#ecfdf5] shadow-[0_0_8px_rgba(52,211,153,0.3)] hover:bg-[#173a37] cursor-pointer'
                            }`}
                            title={
                              cand.used
                                ? '本場已使用過此詞'
                                : `點選立即施放「${committedChars}${cand.word}」`
                            }
                          >
                            <span>{committedChars ? `${committedChars}${cand.word}` : cand.word}</span>
                            {cand.used ? (
                              <span className="text-[9px] font-semibold">已用</span>
                            ) : cand.isBible ? (
                              <span className="text-[9px] text-[#fde047]">聖</span>
                            ) : cand.isIdiom ? (
                              <span className="text-[9px] text-[#7dd3fc]">成</span>
                            ) : null}
                          </button>
                        ))}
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
                          className="inline-flex items-center justify-center min-w-[1.8rem] h-7 px-1.5 rounded border border-[#313d57] bg-[#151b2b] text-sm font-bold text-[#f3efe6] hover:border-[#e0b354] hover:bg-[#232b40] hover:text-[#fef08a] transition-colors cursor-pointer shrink-0"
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
                            className={`inline-flex items-center justify-center h-8 sm:h-7 px-2 min-w-[2.1rem] sm:min-w-[2rem] rounded border text-xs font-black select-none transition-all duration-150 ${
                              isToneLit
                                ? 'bg-[#12334d] border-[#38bdf8] text-[#e0f2fe] shadow-[0_0_10px_rgba(56,189,248,0.6)] hover:bg-[#1a486b] hover:scale-105 active:scale-95 cursor-pointer'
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

            {/* Action Keypad: Bottom thumb bar on mobile portrait (< sm), right-hand keypad on landscape/desktop (sm+) */}
            {inputMode === 'pool' && (
              <div className="shrink-0 pt-1.5 sm:pt-0 border-t sm:border-t-0 sm:w-[5rem] sm:pl-2 sm:border-l border-[#2a344c]/80 grid grid-cols-4 sm:flex sm:flex-col gap-1.5 sm:gap-1">
                <div className="col-span-2 sm:col-span-1 grid grid-cols-2 gap-1.5 sm:gap-1">
                  <button
                    type="button"
                    disabled={disabled || !hasPoolBuffer}
                    onClick={handlePoolBackspace}
                    className="inline-flex items-center justify-center gap-1 h-9 sm:h-7 rounded border border-[#33405c] bg-[#141a29] text-[#cbd5e1] hover:border-[#e0b354] hover:text-white disabled:opacity-35 cursor-pointer text-xs sm:text-[11px]"
                    title="倒退一格 (Backspace)"
                    aria-label="倒退一格"
                  >
                    <Delete className="w-3.5 h-3.5" />
                    <span className="sm:hidden">倒退</span>
                  </button>

                  <button
                    type="button"
                    disabled={disabled || !hasPoolBuffer}
                    onClick={() => {
                      sound.playCursor();
                      clearPoolComposer();
                    }}
                    className="inline-flex items-center justify-center gap-1 h-9 sm:h-7 rounded border border-[#33405c] bg-[#141a29] text-[#94a3b8] hover:border-[#fb7185] hover:text-[#fecdd3] disabled:opacity-35 cursor-pointer text-xs sm:text-[11px]"
                    title="清空目前拼音"
                    aria-label="清空目前拼音"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="sm:hidden">清空</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!canSubmitPoolWord}
                  onClick={handlePoolSubmitClick}
                  className={`col-span-2 sm:col-span-1 h-9 sm:h-auto sm:flex-1 sm:min-h-[3.25rem] inline-flex sm:flex-col items-center justify-center gap-1 sm:gap-0.5 px-2 sm:px-1.5 rounded-md font-bold text-xs leading-tight disabled:opacity-35 transition-colors cursor-pointer whitespace-nowrap ${skin.submitBtnClass}`}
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
