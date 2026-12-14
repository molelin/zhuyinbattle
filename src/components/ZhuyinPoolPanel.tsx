import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  ALL_ZHUYIN_SYMBOLS,
  ZHUYIN_FINALS,
  ZHUYIN_INITIALS,
  ZHUYIN_MEDIALS,
} from '../shared/dictionary.ts';
import { getPoolSkinTheme, type PoolSkinId } from '../shared/achievements.ts';
import type {
  DictionarySettings,
  Weakness,
  WordSubmitFeedback,
  WordVerificationResult,
  ZhuyinTile,
} from '../shared/types.ts';
import { sound } from '../utils/sound.ts';

interface ZhuyinPoolPanelProps {
  pool: ZhuyinTile[];
  dictSettings: DictionarySettings;
  usedWords: string[];
  targetWeaknesses: Weakness[];
  disabled: boolean;
  redrawCooldownMs: number;
  lastUnlocked: { symbol: string; timestamp: number } | null;
  wordFeedback: WordSubmitFeedback | null;
  submittingWord: boolean;
  onSubmitWord: (word: string) => void;
  onRedrawPool: () => void;
  poolSkinId?: PoolSkinId;
}

interface StrikeBurst {
  id: number;
  tone: 'normal' | 'weak' | 'break' | 'error';
  word: string;
  label: string;
}

interface KeystrokeSpark {
  id: number;
  tone: 'emerald' | 'gold' | 'crimson';
}

const TOTAL_ZHUYIN_COUNT =
  ZHUYIN_INITIALS.length + ZHUYIN_MEDIALS.length + ZHUYIN_FINALS.length; // 37

const KEYSTROKE_SPARK_VECTORS: ReadonlyArray<{ x: string; y: string; size: number }> = [
  { x: '-16px', y: '-18px', size: 4 },
  { x: '16px', y: '-16px', size: 4 },
  { x: '-12px', y: '14px', size: 3 },
  { x: '14px', y: '12px', size: 3 },
];

const STRIKE_SPARK_VECTORS: ReadonlyArray<{ x: string; y: string; size: number; delay: number }> = [
  { x: '-84px', y: '-26px', size: 5, delay: 0 },
  { x: '-52px', y: '-32px', size: 4, delay: 25 },
  { x: '-20px', y: '-34px', size: 5, delay: 40 },
  { x: '24px', y: '-32px', size: 4, delay: 30 },
  { x: '58px', y: '-26px', size: 5, delay: 15 },
  { x: '88px', y: '-18px', size: 4, delay: 45 },
  { x: '-62px', y: '24px', size: 4, delay: 35 },
  { x: '66px', y: '22px', size: 4, delay: 20 },
];

export function ZhuyinPoolPanel({
  pool,
  dictSettings,
  usedWords,
  targetWeaknesses,
  disabled,
  redrawCooldownMs,
  lastUnlocked,
  wordFeedback,
  submittingWord,
  onSubmitWord,
  onRedrawPool,
  poolSkinId = 'classic_filigree',
}: ZhuyinPoolPanelProps) {
  const skin = useMemo(() => getPoolSkinTheme(poolSkinId), [poolSkinId]);
  const [inputText, setInputText] = useState('');
  const [isComposing, setIsComposing] = useState(false);
  const [composingText, setComposingText] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<WordVerificationResult | null>(null);
  const [keystrokeSpark, setKeystrokeSpark] = useState<KeystrokeSpark | null>(null);
  const [strikeBurst, setStrikeBurst] = useState<StrikeBurst | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestSeqRef = useRef(0);
  const prevTrailLenRef = useRef(0);
  const lastFeedbackIdRef = useRef<string | null>(null);
  const effectSeqRef = useRef(1);

  const initials = useMemo(() => pool.filter((t) => t.kind === 'initial'), [pool]);
  const medials = useMemo(() => pool.filter((t) => t.kind === 'medial'), [pool]);
  const finals = useMemo(() => pool.filter((t) => t.kind === 'final'), [pool]);
  const unlockedCount = initials.length + medials.length + finals.length;

  const poolSymbols = useMemo(
    () => pool.filter((t) => t.kind !== 'wildcard').map((t) => t.symbol),
    [pool],
  );
  const poolSymbolSet = useMemo(() => new Set(poolSymbols), [poolSymbols]);
  const poolKey = poolSymbols.join(',');
  const usedKey = usedWords.join(',');
  const wildcardCount = useMemo(
    () => pool.filter((t) => t.kind === 'wildcard').length,
    [pool],
  );

  // Deduplicated live input text (most browsers include composingText inside inputText)
  const effectiveInputText = useMemo(() => {
    if (composingText && !inputText.includes(composingText)) {
      return `${inputText}${composingText}`;
    }
    return inputText || composingText;
  }, [inputText, composingText]);

  // Extract raw Zhuyin symbols currently being typed via IME composition or direct input
  const liveZhuyinSymbols = useMemo(() => {
    const list: string[] = [];
    for (const ch of effectiveInputText) {
      if (ALL_ZHUYIN_SYMBOLS.has(ch)) {
        list.push(ch);
      }
    }
    return list;
  }, [effectiveInputText]);

  // Committed Chinese characters (strip in-progress Zhuyin/tone marks so earlier characters still verify live)
  const committedChineseText = useMemo(
    () => effectiveInputText.replace(/[ㄅ-ㄦˊˇˋ˙\s]/g, '').trim(),
    [effectiveInputText],
  );

  const committedChars = useMemo(
    () => Array.from(committedChineseText),
    [committedChineseText],
  );

  // Highlight recently unlocked symbol for 3.5 seconds
  const isRecentlyUnlocked = (sym: string) => {
    if (!lastUnlocked || lastUnlocked.symbol !== sym) return false;
    return Date.now() - lastUnlocked.timestamp < 3600;
  };

  // Trigger snappy micro-strike spark + soft pentatonic chime whenever a new Zhuyin/character enters the trail
  const totalTrailTokens = committedChars.length + liveZhuyinSymbols.length;
  useEffect(() => {
    const prev = prevTrailLenRef.current;
    prevTrailLenRef.current = totalTrailTokens;

    if (totalTrailTokens <= prev || totalTrailTokens === 0) return;

    const latestZhuyin = liveZhuyinSymbols[liveZhuyinSymbols.length - 1];
    let tone: KeystrokeSpark['tone'] = 'gold';
    if (latestZhuyin) {
      tone = poolSymbolSet.has(latestZhuyin) ? 'emerald' : 'crimson';
    }

    const id = ++effectSeqRef.current;
    setKeystrokeSpark({ id, tone });

    if (tone === 'crimson') {
      sound.playTileUndo();
    } else {
      sound.playTileSelect(totalTrailTokens - 1);
    }

    const timer = setTimeout(() => {
      setKeystrokeSpark((cur) => (cur?.id === id ? null : cur));
    }, 360);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalTrailTokens]);

  // Trigger dramatic strike light burst whenever a submitted word returns feedback
  useEffect(() => {
    if (!wordFeedback || wordFeedback.id === lastFeedbackIdRef.current) return;
    lastFeedbackIdRef.current = wordFeedback.id;

    const id = ++effectSeqRef.current;
    let tone: StrikeBurst['tone'] = 'normal';
    let label = '符文打擊!';

    if (!wordFeedback.ok) {
      tone = 'error';
      label = '符文失準';
    } else if (wordFeedback.triggeredBreak) {
      tone = 'break';
      label = 'BREAK 破防貫穿!';
    } else if (wordFeedback.hitWeakness) {
      tone = 'weak';
      label = `弱點破盾 -${wordFeedback.shieldsBroken}!`;
    } else if (typeof wordFeedback.damage === 'number' && wordFeedback.damage > 0) {
      label = `詠唱命中 -${wordFeedback.damage}`;
    }

    setStrikeBurst({
      id,
      tone,
      word: wordFeedback.word,
      label,
    });

    const timer = setTimeout(() => {
      setStrikeBurst((cur) => (cur?.id === id ? null : cur));
    }, 640);
    return () => clearTimeout(timer);
  }, [wordFeedback]);

  // Debounced live preview verification against MOE Dictionary & Union Bible
  useEffect(() => {
    const trimmed = committedChineseText;
    if (!trimmed || disabled) {
      setVerification(null);
      setVerifying(false);
      return;
    }

    const seq = ++requestSeqRef.current;
    setVerifying(true);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/verify-word', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            word: trimmed,
            poolSymbols,
            dictSettings,
            usedWords,
            wildcardAllowance: wildcardCount,
          }),
        });
        if (seq !== requestSeqRef.current) return;
        const data = (await res.json()) as WordVerificationResult;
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

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committedChineseText, poolKey, usedKey, wildcardCount, disabled]);

  const highlightedSymbols = useMemo(() => {
    const set = new Set<string>();
    // 1. Instant zero-latency highlight for Zhuyin symbols currently being typed!
    for (const s of liveZhuyinSymbols) set.add(s);
    // 2. Highlight Zhuyin symbols belonging to committed Chinese characters!
    if (verification?.usedSymbols) {
      for (const s of verification.usedSymbols) set.add(s);
    }
    return set;
  }, [liveZhuyinSymbols, verification]);

  // Check if preview word matches a target weakness
  const previewHitsWeakness = useMemo(() => {
    if (!verification || !verification.valid) return false;
    return targetWeaknesses.some((w) => {
      if (w.kind === 'category') {
        if (w.value === 'bible') return verification.isBible;
        if (w.value === 'idiom') return verification.isIdiom;
        return verification.category === w.value;
      }
      if (w.kind === 'length') {
        return verification.word.length >= Number(w.value);
      }
      if (w.kind === 'initial') {
        return verification.usedSymbols.includes(w.value);
      }
      return false;
    });
  }, [verification, targetWeaknesses]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (disabled || submittingWord || isComposing) return;
    const trimmed = inputText.trim();
    if (!trimmed) return;

    // If preview already confirmed invalid, play error sound & crimson recoil pulse
    if (verification && verification.word === trimmed && !verification.valid) {
      sound.playError();
      const id = ++effectSeqRef.current;
      setStrikeBurst({
        id,
        tone: 'error',
        word: trimmed,
        label: verification.errors[0] || '詞語不符',
      });
      setTimeout(() => {
        setStrikeBurst((cur) => (cur?.id === id ? null : cur));
      }, 520);
      return;
    }

    onSubmitWord(trimmed);
    setInputText('');
    setComposingText('');
    setVerification(null);
    requestSeqRef.current += 1;
    setVerifying(false);
    // Keep focus on input box for rapid continuous typing!
    setTimeout(() => {
      inputRef.current?.focus();
    }, 10);
  };

  const redrawSec = Math.ceil(redrawCooldownMs / 1000);
  const canRedraw = !disabled && redrawCooldownMs <= 0 && unlockedCount < TOTAL_ZHUYIN_COUNT;

  // Determine overall trail mood for the rail & border
  const hasMissingLiveZhuyin = liveZhuyinSymbols.some((sym) => !poolSymbolSet.has(sym));
  const isVerifiedMatch = Boolean(
    verification && verification.word === committedChineseText && verification.valid,
  );
  const isVerifiedError = Boolean(
    verification && verification.word === committedChineseText && !verification.valid,
  );

  const trailState: 'idle' | 'typing' | 'ready' | 'weak' | 'error' =
    totalTrailTokens === 0
      ? 'idle'
      : hasMissingLiveZhuyin || isVerifiedError
        ? 'error'
        : isVerifiedMatch && previewHitsWeakness
          ? 'weak'
          : isVerifiedMatch
            ? 'ready'
            : 'typing';

  const railProgress =
    totalTrailTokens === 0
      ? 0
      : isVerifiedMatch
        ? 1
        : Math.min(0.92, 0.2 + committedChars.length * 0.22 + liveZhuyinSymbols.length * 0.12);

  const railGradientClass =
    trailState === 'error'
      ? 'from-[#fb7185] via-[#f43f5e] to-[#fda4af]'
      : trailState === 'weak'
        ? 'from-[#f59e0b] via-[#facc15] to-[#fef08a]'
        : trailState === 'ready'
          ? 'from-[#10b981] via-[#34d399] to-[#e0b354]'
          : 'from-[#059669] via-[#34d399] to-[#6ee7b7]';

  const trackBorderClass =
    strikeBurst?.tone === 'break' || strikeBurst?.tone === 'weak'
      ? 'border-[#facc15] shadow-[0_0_20px_rgba(250,204,21,0.45)]'
      : strikeBurst?.tone === 'normal'
        ? 'border-[#34d399] shadow-[0_0_18px_rgba(52,211,153,0.4)]'
        : strikeBurst?.tone === 'error'
          ? 'border-[#fb7185] shadow-[0_0_16px_rgba(251,113,133,0.4)] animate-trail-reject'
          : trailState === 'weak'
            ? 'border-[#facc15]/70 shadow-[0_0_14px_rgba(250,204,21,0.22)]'
            : trailState === 'ready'
              ? 'border-[#34d399]/65 shadow-[0_0_12px_rgba(52,211,153,0.18)]'
              : trailState === 'error'
                ? 'border-[#fb7185]/60'
                : trailState === 'typing'
                  ? 'border-[#34d399]/40'
                  : 'border-[#2c3549]';

  const renderSymbolRow = (
    label: string,
    tiles: ZhuyinTile[],
    accentClass: string,
  ) => (
    <div className="flex items-start gap-2">
      <span className={`text-[11px] font-semibold w-9 shrink-0 pt-1.5 ${skin.rowLabelClass}`}>
        {label}
      </span>
      <div className="flex flex-wrap gap-1.5 flex-1">
        {tiles.map((tile) => {
          const isMatched = highlightedSymbols.has(tile.symbol);
          const isNew = isRecentlyUnlocked(tile.symbol);
          return (
            <span
              key={tile.id}
              className={`relative inline-flex items-center justify-center min-w-[2.05rem] h-8 px-1.5 rounded border font-bold text-sm select-none transition-all duration-150 ${
                isMatched
                  ? 'bg-[#059669]/35 border-[#34d399] text-[#ecfdf5] shadow-[0_0_16px_rgba(52,211,153,0.75)] ring-2 ring-[#34d399]/75 scale-105 z-10'
                  : isNew
                    ? 'bg-[#362c14] border-[#fde047] text-[#fef08a] shadow-[0_0_14px_rgba(250,204,21,0.55)] scale-105'
                    : accentClass
              }`}
            >
              {tile.symbol}
              {isNew && (
                <span className="absolute -top-2 -right-1.5 px-1 rounded bg-[#facc15] text-[#11131a] text-[9px] font-black leading-tight">
                  NEW
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );

  const strikePrimaryHex =
    strikeBurst?.tone === 'break' || strikeBurst?.tone === 'weak'
      ? '#facc15'
      : strikeBurst?.tone === 'error'
        ? '#fb7185'
        : '#34d399';

  const strikeAccentHex =
    strikeBurst?.tone === 'break' || strikeBurst?.tone === 'weak'
      ? '#fef08a'
      : strikeBurst?.tone === 'error'
        ? '#fda4af'
        : '#e0b354';

  return (
    <div className={`${skin.panelClass} rounded-lg p-3.5 sm:p-4 flex flex-col justify-between gap-3 transition-colors duration-300`}>
      {/* Header: Growing Personal Pool Progress & Redraw */}
      <div className={`flex flex-wrap items-center justify-between gap-2 pb-2 border-b ${skin.headerBorderClass}`}>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`font-display text-sm font-bold ${skin.headerTitleClass}`}>
            專屬注音卡池
          </span>
          {skin.id !== 'classic_filigree' && (
            <>
              <span aria-hidden="true" className="text-[#475569]">·</span>
              <span className="text-[11px] font-medium" style={{ color: skin.accentHex }}>
                {skin.name}
              </span>
            </>
          )}
          <span aria-hidden="true" className="text-[#475569]">·</span>
          <span className="font-mono tabular-nums text-[#cbd5e1]">
            {unlockedCount}/{TOTAL_ZHUYIN_COUNT} 音
          </span>
          <span aria-hidden="true" className="text-[#475569]">·</span>
          <span className="text-[#34d399]">
            {unlockedCount >= TOTAL_ZHUYIN_COUNT
              ? '已解鎖全部 37 注音'
              : '每打對 1 詞解鎖 +1 新注音'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!canRedraw) return;
            sound.playCursor();
            onRedrawPool();
          }}
          disabled={!canRedraw}
          title={
            unlockedCount >= TOTAL_ZHUYIN_COUNT
              ? '已解鎖全部 37 個注音符號'
              : '保留已解鎖數量重新洗牌（冷卻 12 秒）'
          }
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
            canRedraw
              ? 'border-[#4a556d] text-[#dbeafe] hover:border-[#e0b354] hover:text-white'
              : 'border-[#252c3b] text-[#64748b] cursor-not-allowed'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {redrawSec > 0 ? `重抽 ${redrawSec}s` : '重抽卡池'}
        </button>
      </div>

      {/* Atomic Zhuyin Symbol Rows */}
      <div className="space-y-1.5">
        {renderSymbolRow('聲母', initials, skin.initialTileClass)}
        {renderSymbolRow('介音', medials, skin.medialTileClass)}
        {renderSymbolRow('韻母', finals, skin.finalTileClass)}
      </div>

      {/* Continuous Chinese Word Input Form */}
      <form onSubmit={handleSubmit} className="space-y-2 pt-1">
        <div className="flex gap-2">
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
                setComposingText(e.data ?? '');
              }}
              onCompositionEnd={(e) => {
                setIsComposing(false);
                setComposingText('');
                setInputText(e.currentTarget.value);
              }}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                disabled
                  ? '戰鬥結束或角色已陣亡'
                  : '連續輸入繁中詞語、聖經詞或成語，按 Enter 即時集能破盾…'
              }
              autoFocus
              className={`w-full px-3.5 py-2.5 pr-9 rounded-md border text-base font-semibold text-[#f3efe6] placeholder:text-[#64748b] placeholder:text-xs placeholder:font-normal focus:outline-none disabled:opacity-45 ${skin.inputClass}`}
            />
            {(verifying || submittingWord) && (
              <Loader2 className="w-4 h-4 text-[#e0b354] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
            )}
          </div>

          <button
            type="submit"
            disabled={disabled || !inputText.trim() || submittingWord}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md font-bold text-sm disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${skin.submitBtnClass}`}
          >
            <Send className="w-4 h-4" />
            送出集能
          </button>
        </div>

        {/* Fluid Character Spelling Trail & Strike Impact Light Deck */}
        <div
          className={`relative overflow-hidden rounded-md border px-3 py-2 min-h-[3.15rem] flex flex-col justify-center transition-colors duration-150 ${skin.trailDeckBgClass} ${trackBorderClass}`}
        >
          {/* Strike Impact Overlay (Slash Beam + Diamond Shockwave + Pixel Sparks + Stamp) */}
          {strikeBurst && (
            <div
              key={strikeBurst.id}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
            >
              {/* Interior luminous impact flash */}
              <div
                className="absolute inset-0 animate-trail-strike-flash"
                style={{
                  background:
                    strikeBurst.tone === 'error'
                      ? 'radial-gradient(ellipse at 50% 50%, rgba(251,113,133,0.34), transparent 72%)'
                      : strikeBurst.tone === 'break' || strikeBurst.tone === 'weak'
                        ? 'radial-gradient(ellipse at 50% 50%, rgba(250,204,21,0.36), rgba(224,179,84,0.12) 55%, transparent 80%)'
                        : 'radial-gradient(ellipse at 50% 50%, rgba(52,211,153,0.32), rgba(224,179,84,0.1) 55%, transparent 80%)',
                }}
              />

              {/* Fast horizontal light slash beam */}
              {strikeBurst.tone !== 'error' && (
                <>
                  <div
                    className="absolute inset-y-0 left-0 w-2/3 animate-trail-strike-sweep"
                    style={{
                      background: `linear-gradient(90deg, transparent 0%, ${strikePrimaryHex}66 42%, ${strikeAccentHex}ee 52%, ${strikePrimaryHex}55 64%, transparent 100%)`,
                    }}
                  />
                  {/* Razor horizontal core line */}
                  <div
                    className="absolute top-1/2 left-0 right-0 h-[2px] -translate-y-1/2 animate-trail-strike-flash"
                    style={{
                      background: `linear-gradient(90deg, transparent, ${strikeAccentHex}, ${strikePrimaryHex}, transparent)`,
                      boxShadow: `0 0 12px ${strikePrimaryHex}`,
                    }}
                  />
                  {/* Central pixel diamond shockwave */}
                  <div
                    className="absolute left-1/2 top-1/2 w-8 h-8 border-2 animate-trail-impact-diamond"
                    style={{
                      borderColor: strikeAccentHex,
                      boxShadow: `0 0 14px ${strikePrimaryHex}`,
                    }}
                  />
                  {/* Radial pixel sparks */}
                  {STRIKE_SPARK_VECTORS.map((sp, i) => (
                    <span
                      key={i}
                      className="absolute left-1/2 top-1/2 animate-hd2d-spark"
                      style={
                        {
                          width: `${sp.size}px`,
                          height: `${sp.size}px`,
                          backgroundColor: i % 2 === 0 ? strikeAccentHex : strikePrimaryHex,
                          boxShadow: `0 0 8px ${strikePrimaryHex}`,
                          animationDelay: `${sp.delay}ms`,
                          '--spark-x': sp.x,
                          '--spark-y': sp.y,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </>
              )}

              {/* Brief strike impact stamp */}
              <div
                className="absolute left-1/2 top-1/2 whitespace-nowrap text-xs font-black tracking-wide animate-trail-strike-label"
                style={{
                  color: strikeAccentHex,
                  textShadow: `0 0 10px ${strikePrimaryHex}, 0 1px 2px rgba(0,0,0,0.9)`,
                }}
              >
                {strikeBurst.label}
              </div>
            </div>
          )}

          {/* Main Spelling Trail Row */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            {totalTrailTokens === 0 ? (
              <div className="flex items-center gap-2 text-xs text-[#64748b] select-none">
                <span className="inline-block w-1.5 h-3.5 rounded-[1px] bg-[#e0b354]/60 animate-rune-caret" />
                <span>鍵入注音符文即可即時呈現拼寫軌跡與打擊光效</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-y-1.5">
                {/* 1. Committed Chinese Character Rune Nodes */}
                {committedChars.map((ch, idx) => {
                  const cc =
                    verification && verification.word === committedChineseText
                      ? verification.charChecks[idx]
                      : undefined;
                  const isNewestCommitted =
                    liveZhuyinSymbols.length === 0 && idx === committedChars.length - 1;
                  const nodeOk = cc ? cc.ok : true;
                  const nodeToneClass = !cc
                    ? 'bg-[#171f31] border-[#4f6287] text-[#f3efe6]'
                    : cc.ok
                      ? previewHitsWeakness && isVerifiedMatch
                        ? 'bg-[#31250f] border-[#facc15] text-[#fef08a] shadow-[0_0_12px_rgba(250,204,21,0.35)]'
                        : 'bg-[#102b24] border-[#34d399]/80 text-[#ecfdf5] shadow-[0_0_10px_rgba(52,211,153,0.28)]'
                      : 'bg-[#32141d] border-[#fb7185] text-[#fecdd3] shadow-[0_0_10px_rgba(251,113,133,0.28)]';

                  return (
                    <div key={`ch_${idx}_${ch}`} className="inline-flex items-center">
                      {idx > 0 && (
                        <span
                          aria-hidden="true"
                          className={`mx-1 w-3.5 h-[2px] rounded-full animate-rune-link-flow ${
                            nodeOk
                              ? previewHitsWeakness && isVerifiedMatch
                                ? 'bg-gradient-to-r from-[#f59e0b] to-[#facc15] shadow-[0_0_6px_rgba(250,204,21,0.75)]'
                                : 'bg-gradient-to-r from-[#059669] to-[#34d399] shadow-[0_0_6px_rgba(52,211,153,0.7)]'
                              : 'bg-gradient-to-r from-[#9f1239] to-[#fb7185]'
                          }`}
                        />
                      )}

                      <div
                        className={`relative inline-flex items-baseline gap-1 px-2 py-0.5 rounded border animate-rune-node-pop ${nodeToneClass}`}
                      >
                        <span className="text-sm font-black leading-none">{ch}</span>
                        {cc && (
                          <span className="text-[10px] font-mono leading-none opacity-85">
                            {cc.pron}
                          </span>
                        )}
                        {cc && !cc.ok && cc.missing.length > 0 && (
                          <span className="text-[10px] font-bold text-[#fda4af] leading-none">
                            缺{cc.missing.join('')}
                          </span>
                        )}

                        {/* Keystroke micro-ripple on newest committed rune */}
                        {isNewestCommitted && keystrokeSpark && (
                          <span
                            key={keystrokeSpark.id}
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0"
                          >
                            <span
                              className="absolute left-1/2 top-1/2 w-7 h-7 rounded border animate-rune-keystroke-ring"
                              style={{
                                borderColor:
                                  keystrokeSpark.tone === 'crimson'
                                    ? '#fb7185'
                                    : keystrokeSpark.tone === 'emerald'
                                      ? '#34d399'
                                      : '#facc15',
                              }}
                            />
                            {KEYSTROKE_SPARK_VECTORS.map((v, vi) => (
                              <span
                                key={vi}
                                className="absolute left-1/2 top-1/2 animate-hd2d-spark"
                                style={
                                  {
                                    width: `${v.size}px`,
                                    height: `${v.size}px`,
                                    backgroundColor:
                                      keystrokeSpark.tone === 'crimson' ? '#fb7185' : '#fde047',
                                    '--spark-x': v.x,
                                    '--spark-y': v.y,
                                  } as React.CSSProperties
                                }
                              />
                            ))}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Connector between committed characters and live composing Zhuyin */}
                {committedChars.length > 0 && liveZhuyinSymbols.length > 0 && (
                  <span
                    aria-hidden="true"
                    className="mx-1.5 w-4 h-[2px] rounded-full bg-gradient-to-r from-[#e0b354] to-[#34d399] shadow-[0_0_8px_rgba(52,211,153,0.75)] animate-rune-link-flow"
                  />
                )}

                {/* 2. Live In-Progress Zhuyin Symbol Trail (Instant Green / Red Feedback) */}
                {liveZhuyinSymbols.map((sym, idx) => {
                  const hasInPool = poolSymbolSet.has(sym);
                  const isNewestZhuyin = idx === liveZhuyinSymbols.length - 1;
                  return (
                    <div key={`zy_${idx}_${sym}`} className="inline-flex items-center">
                      {idx > 0 && (
                        <span
                          aria-hidden="true"
                          className={`mx-0.5 w-2 h-[2px] rounded-full animate-rune-link-flow ${
                            hasInPool ? 'bg-[#34d399]/80' : 'bg-[#fb7185]/80'
                          }`}
                        />
                      )}
                      <span
                        className={`relative inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-xs font-black animate-rune-node-pop ${
                          hasInPool
                            ? 'bg-[#059669]/35 border-[#34d399] text-[#ecfdf5] shadow-[0_0_12px_rgba(52,211,153,0.6)]'
                            : 'bg-[#3d1722] border-[#fb7185] text-[#fecdd3] shadow-[0_0_10px_rgba(251,113,133,0.45)]'
                        }`}
                      >
                        <span>{sym}</span>
                        <span className="text-[10px] font-bold opacity-90">
                          {hasInPool ? '✓' : '缺'}
                        </span>

                        {/* Per-keystroke luminous micro-ripple & sparks on active Zhuyin symbol */}
                        {isNewestZhuyin && keystrokeSpark && (
                          <span
                            key={keystrokeSpark.id}
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0"
                          >
                            <span
                              className="absolute left-1/2 top-1/2 w-6 h-6 rounded border animate-rune-keystroke-ring"
                              style={{
                                borderColor: hasInPool ? '#34d399' : '#fb7185',
                              }}
                            />
                            {KEYSTROKE_SPARK_VECTORS.map((v, vi) => (
                              <span
                                key={vi}
                                className="absolute left-1/2 top-1/2 animate-hd2d-spark"
                                style={
                                  {
                                    width: `${v.size}px`,
                                    height: `${v.size}px`,
                                    backgroundColor: hasInPool ? '#6ee7b7' : '#fda4af',
                                    '--spark-x': v.x,
                                    '--spark-y': v.y,
                                  } as React.CSSProperties
                                }
                              />
                            ))}
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}

                {/* Active luminous typing caret at the end of the trail */}
                <span
                  aria-hidden="true"
                  className={`ml-1.5 inline-block w-1.5 h-4 rounded-[1px] animate-rune-caret ${
                    trailState === 'error'
                      ? 'bg-[#fb7185]'
                      : trailState === 'weak'
                        ? 'bg-[#facc15]'
                        : 'bg-[#34d399]'
                  }`}
                />
              </div>
            )}

            {/* Right-side compact status readout (unboxed typography, non-hue-only) */}
            {committedChineseText.length > 0 && verification && verification.word === committedChineseText && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] shrink-0">
                {verification.valid ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                    {verification.dictStatus === 'found' && (
                      <span className="text-[#7dd3fc] font-medium">教育部辭典 ✓</span>
                    )}
                    {verification.bibleStatus === 'found' && (
                      <span className="text-[#fde68a] font-medium">
                        和合本({verification.bibleRef}) ✓
                      </span>
                    )}
                    {previewHitsWeakness && (
                      <span className="font-black text-[#facc15]">命中弱點破盾！</span>
                    )}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[#fda4af] font-medium">
                    <AlertCircle className="w-3.5 h-3.5 text-[#fb7185] shrink-0" />
                    <span>{verification.errors[0]}</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Bottom Luminous Energy Progress Rail (compositor scaleX) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-[#1a2133]"
          >
            <div
              className={`h-full w-full origin-left bg-gradient-to-r transition-transform duration-200 ease-out ${railGradientClass}`}
              style={{
                transform: `scaleX(${railProgress})`,
                boxShadow:
                  railProgress > 0
                    ? trailState === 'error'
                      ? '0 0 10px rgba(251,113,133,0.7)'
                      : trailState === 'weak'
                        ? '0 0 12px rgba(250,204,21,0.85)'
                        : '0 0 10px rgba(52,211,153,0.75)'
                    : 'none',
              }}
            />
          </div>
        </div>

        {/* Most recent submitted word feedback (shows +EP, +New Zhuyin, & Verse/Def) */}
        {wordFeedback && (
          <div
            className={`rounded-md px-3 py-2 border text-xs transition-all ${
              wordFeedback.ok
                ? 'bg-[#141d2e] border-[#e0b354]/40 text-[#e2e8f0]'
                : 'bg-[#2a151b] border-[#fb7185]/50 text-[#fecdd3]'
            }`}
          >
            {wordFeedback.ok ? (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[#e0b354] shrink-0" />
                    <span className="font-bold text-[#f3efe6]">【{wordFeedback.word}】</span>
                    {typeof wordFeedback.damage === 'number' && wordFeedback.damage > 0 && (
                      <span className="font-mono tabular-nums text-[#fb7185] font-semibold">
                        傷害 -{wordFeedback.damage}
                      </span>
                    )}
                    <span className="font-mono tabular-nums text-[#38bdf8] font-semibold">
                      +{wordFeedback.energyGain} 能量
                    </span>
                    {wordFeedback.unlockedSymbol && (
                      <span className="text-[#fde047] font-bold">
                        解鎖新注音「{wordFeedback.unlockedSymbol}」
                      </span>
                    )}
                    {wordFeedback.shieldsBroken > 0 && (
                      <span className="text-[#fb923c] font-bold">
                        破盾 -{wordFeedback.shieldsBroken}
                      </span>
                    )}
                    {wordFeedback.triggeredBreak && (
                      <span className="text-[#facc15] font-black">BREAK 破防！</span>
                    )}
                  </div>
                  {wordFeedback.passiveNote && (
                    <span className="text-[11px] text-[#34d399]">{wordFeedback.passiveNote}</span>
                  )}
                </div>
                {(wordFeedback.bibleSnippet || wordFeedback.dictDef) && (
                  <div className="text-[11px] text-[#a9b3c7] flex items-start gap-1.5 truncate">
                    <BookOpen className="w-3 h-3 mt-0.5 shrink-0 text-[#94a3b8]" />
                    <span className="truncate">
                      {wordFeedback.bibleSnippet
                        ? `${wordFeedback.bibleRef ? `[${wordFeedback.bibleRef}] ` : ''}「${wordFeedback.bibleSnippet}」`
                        : wordFeedback.dictDef}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-[#fb7185] shrink-0" />
                <span>{wordFeedback.message}</span>
              </div>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
