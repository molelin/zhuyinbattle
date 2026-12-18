import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, Flame, ShieldAlert, Swords } from 'lucide-react';
import { STAGES } from '../shared/jobs.ts';
import type { GameMode, StageId } from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { STAGE_BACKDROPS, STAGE_FALLBACK_GRADIENTS } from '../utils/stageAssets.ts';
import { triggerHaptic } from '../utils/stageCamera.ts';
import { MonsterPixelSprite } from './PixelSprites.tsx';

interface BattleIntroOverlayProps {
  battleId: string;
  mode: GameMode;
  stageId: StageId;
  bossName?: string;
  bossMonsterKey?: string;
  introRemainingMs: number;
  paused?: boolean;
  canSkip?: boolean;
  onSkip?: () => void;
}

interface TerritoryIntroConfig {
  realmSubtitle: string;
  bossEpithet: string;
  taunts: string[];
  accentHex: string;
  glowRgba: string;
  mistGradient: string;
}

const TERRITORY_CONFIGS: Record<StageId, TerritoryIntroConfig> = {
  ancient_forest: {
    realmSubtitle: '翠霧瀰漫，腐朽古樹的根鬚悄然封鎖退路⋯⋯',
    bossEpithet: '森域吞噬者',
    taunts: [
      '膽敢踏入腐朽聖林的螻蟻⋯⋯就化作吾根鬚下的養分吧！',
      '迷失在迷霧裡的旅人啊，你們的詞語在古林深處毫無意義！',
      '想救走那隻小羊？先撐過吾的萬藤毒棘再說吧！',
    ],
    accentHex: '#4ade80',
    glowRgba: 'rgba(74, 222, 128, 0.52)',
    mistGradient:
      'radial-gradient(ellipse 80% 60% at 50% 62%, rgba(22, 101, 52, 0.42), rgba(5, 16, 12, 0.88) 76%)',
  },
  ember_ruins: {
    realmSubtitle: '滾燙熱浪撲面而來，焚城巨龍於崩毀祭壇甦醒⋯⋯',
    bossEpithet: '焚城赤翼',
    taunts: [
      '哈哈哈！又來送死的旅人嗎？本王的龍炎會把你們連同注音一起燒成灰燼！',
      '踏入赤龍領地的蠢貨，準備好在焚城龍息之下化為焦炭吧！',
      '就憑你們幾個也想挑戰赤翼之王？看我把你們的卡池燒得滾燙爆裂！',
    ],
    accentHex: '#fb923c',
    glowRgba: 'rgba(251, 146, 60, 0.58)',
    mistGradient:
      'radial-gradient(ellipse 80% 60% at 50% 60%, rgba(154, 52, 18, 0.46), rgba(16, 6, 4, 0.9) 76%)',
  },
  astral_sanctum: {
    realmSubtitle: '星軌驟然凝滯，無上神諭的審判目光垂降殿堂⋯⋯',
    bossEpithet: '星諭審判者',
    taunts: [
      '凡塵之語豈能觸及星辰？跪伏在絕對律法面前，接受失語審判吧！',
      '膽敢擅闖星輝聖殿者，吾將逐一吞噬爾等的言語與星光！',
      '唯有純淨之言能撼動神諭——展示你們的智慧，否則永墜星淵！',
    ],
    accentHex: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.55)',
    mistGradient:
      'radial-gradient(ellipse 80% 60% at 50% 56%, rgba(30, 58, 138, 0.46), rgba(6, 10, 26, 0.9) 76%)',
  },
  babel_abyss: {
    realmSubtitle: '言語崩解的終焉裂隙張開巨顎，吞世古獸自虛無現身⋯⋯',
    bossEpithet: '終焉裂界之主',
    taunts: [
      '一切言語終將歸於虛無⋯⋯連同你們的靈魂與注音，我一併吞噬殆盡！',
      '竟敢步入巴別語淵的深處？在終末崩滅面前，所有音節都將徹底瓦解！',
      '聽啊！世界崩塌的回響——你們將是最後一批沉默於深淵的旅人！',
    ],
    accentHex: '#e879f9',
    glowRgba: 'rgba(232, 121, 249, 0.58)',
    mistGradient:
      'radial-gradient(ellipse 80% 62% at 50% 56%, rgba(112, 26, 117, 0.52), rgba(10, 4, 18, 0.94) 76%)',
  },
};

function pickTauntIndex(battleId: string, length: number): number {
  let hash = 0;
  for (let i = 0; i < battleId.length; i += 1) {
    hash = (hash * 31 + battleId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % Math.max(1, length);
}

const VOICE_BAR_DELAYS = ['0ms', '90ms', '45ms', '140ms', '70ms', '120ms', '30ms'];

export const BattleIntroOverlay: React.FC<BattleIntroOverlayProps> = ({
  battleId,
  mode,
  stageId,
  bossName,
  bossMonsterKey,
  introRemainingMs,
  paused = false,
  canSkip = false,
  onSkip,
}) => {
  const stage = STAGES[stageId];
  const cfg = TERRITORY_CONFIGS[stageId];
  const isPvp = mode === 'pvp';

  const tauntText = useMemo(() => {
    const idx = pickTauntIndex(battleId, cfg.taunts.length);
    return cfg.taunts[idx] ?? cfg.taunts[0];
  }, [battleId, cfg.taunts]);

  const [showGoBurst, setShowGoBurst] = useState(false);
  const goTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevRemainingRef = useRef<number>(introRemainingMs);
  const territoryPlayedForRef = useRef<string | null>(null);
  const roarPlayedForRef = useRef<string | null>(null);
  const lastCountdownStepRef = useRef<number>(0);
  const skippedRef = useRef<boolean>(false);

  // Reset tracking refs on new battle
  useEffect(() => {
    prevRemainingRef.current = introRemainingMs;
    territoryPlayedForRef.current = null;
    roarPlayedForRef.current = null;
    lastCountdownStepRef.current = 0;
    skippedRef.current = false;
    setShowGoBurst(false);
    if (goTimerRef.current) {
      clearTimeout(goTimerRef.current);
      goTimerRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battleId]);

  useEffect(() => {
    return () => {
      if (goTimerRef.current) clearTimeout(goTimerRef.current);
    };
  }, []);

  const phase: 'territory' | 'taunt' | 'countdown' | 'done' =
    introRemainingMs <= 0
      ? 'done'
      : introRemainingMs <= 3_000
        ? 'countdown'
        : isPvp
          ? 'territory'
          : introRemainingMs <= 5_600
            ? 'taunt'
            : 'territory';

  const countdownNum: 3 | 2 | 1 | null =
    phase === 'countdown'
      ? (Math.min(3, Math.max(1, Math.ceil(introRemainingMs / 1000))) as 3 | 2 | 1)
      : null;

  // Synchronized SFX & Haptics across Territory -> Boss Roar -> 3 -> 2 -> 1 -> FIGHT!
  useEffect(() => {
    if (paused) return;

    if (phase === 'territory' && territoryPlayedForRef.current !== battleId) {
      territoryPlayedForRef.current = battleId;
      sound.playTerritoryEnter(stageId);
    }

    if (phase === 'taunt' && !isPvp && roarPlayedForRef.current !== battleId) {
      roarPlayedForRef.current = battleId;
      sound.playBossRoar(bossMonsterKey ?? stage.boss.key);
      triggerHaptic([35, 22, 55]);
    }

    if (phase === 'countdown' && countdownNum !== null && lastCountdownStepRef.current !== countdownNum) {
      lastCountdownStepRef.current = countdownNum;
      sound.playCountdownTick(countdownNum);
      triggerHaptic(countdownNum === 1 ? [26, 18, 46] : 22);
    }

    if (prevRemainingRef.current > 0 && introRemainingMs <= 0) {
      if (!skippedRef.current) {
        sound.playBattleStartGo();
        triggerHaptic([30, 18, 60]);
        setShowGoBurst(true);
        if (goTimerRef.current) clearTimeout(goTimerRef.current);
        goTimerRef.current = setTimeout(() => {
          goTimerRef.current = null;
          setShowGoBurst(false);
        }, 780);
      }
    }
    prevRemainingRef.current = introRemainingMs;
  }, [battleId, bossMonsterKey, countdownNum, introRemainingMs, isPvp, paused, phase, stage.boss.key, stageId]);

  const handleSkipClick = () => {
    if (!onSkip) return;
    skippedRef.current = true;
    sound.playBattleStartGo();
    setShowGoBurst(true);
    if (goTimerRef.current) clearTimeout(goTimerRef.current);
    goTimerRef.current = setTimeout(() => {
      goTimerRef.current = null;
      setShowGoBurst(false);
    }, 620);
    onSkip();
  };

  if (phase === 'done' && !showGoBurst) return null;

  // Non-blocking explosive "戰鬥開始！" shatter flash (combat is already live!)
  if (phase === 'done' && showGoBurst) {
    return (
      <div
        aria-live="assertive"
        className="pointer-events-none fixed inset-0 z-[80] flex items-center justify-center overflow-hidden"
      >
        <div
          className="absolute inset-0 animate-aaa-finisher-flash"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.85) 0%, rgba(253,224,71,0.45) 36%, rgba(249,115,22,0.12) 70%, transparent 100%)',
          }}
        />
        <div
          className="absolute left-1/2 top-1/2 w-[55vmin] h-[55vmin] rounded-full border-4 border-[#fef08a] animate-intro-countdown-ring"
          style={{ boxShadow: '0 0 40px rgba(250,204,21,0.9)' }}
        />
        <div className="animate-intro-go-burst relative text-center px-6">
          <div className="text-xs sm:text-sm font-mono font-black tracking-[0.45em] text-[#fef08a] drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
            BATTLE START
          </div>
          <div className="mt-1 font-display text-5xl sm:text-7xl font-black italic tracking-widest bg-gradient-to-b from-white via-[#fef08a] to-[#f97316] bg-clip-text text-transparent drop-shadow-[0_6px_26px_rgba(251,146,60,0.95)]">
            戰鬥開始！
          </div>
        </div>
      </div>
    );
  }

  const countdownPalette =
    countdownNum === 1
      ? {
          textGrad: 'from-white via-[#fde047] to-[#ef4444]',
          ringColor: '#ef4444',
          glow: 'rgba(239, 68, 68, 0.95)',
          subLabel: '全力出擊！',
        }
      : countdownNum === 2
        ? {
            textGrad: 'from-white via-[#fef08a] to-[#f97316]',
            ringColor: '#fb923c',
            glow: 'rgba(251, 146, 60, 0.92)',
            subLabel: '鎖定弱點！',
          }
        : {
            textGrad: 'from-white via-[#e0f2fe] to-[#38bdf8]',
            ringColor: '#38bdf8',
            glow: 'rgba(56, 189, 248, 0.9)',
            subLabel: '準備迎戰！',
          };

  return (
    <div
      role="dialog"
      aria-label="戰鬥開場演出"
      className={`fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-hidden select-none ${
        phase === 'taunt' ? 'animate-intro-roar-shake' : ''
      }`}
    >
      {/* 1. Background Scrim: Full immersive territory backdrop during Territory/Taunt, translucent arena glimpse during 3-2-1 Countdown */}
      {phase === 'countdown' ? (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#050812]/58 backdrop-blur-[2px] transition-opacity duration-300"
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-[#05070e]">
          <div
            className="absolute inset-0 animate-intro-backdrop-push"
            style={{ background: STAGE_FALLBACK_GRADIENTS[stageId] }}
          >
            <img
              src={STAGE_BACKDROPS[stageId]}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-75"
            />
          </div>
          <div className="absolute inset-0" style={{ background: cfg.mistGradient }} />
          {/* Atmospheric Volumetric Diagonal Beam */}
          <div
            className="absolute -top-16 left-[18%] w-52 h-[140%] opacity-50 blur-xl"
            style={{
              transform: 'rotate(-16deg)',
              background: `linear-gradient(180deg, ${cfg.glowRgba} 0%, transparent 80%)`,
            }}
          />
        </div>
      )}

      {/* 2. Cinematic Widescreen Letterbox Bars */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 z-20 bg-black/95 border-b border-white/10 transition-all duration-500 ${
          phase === 'countdown' ? 'h-5 sm:h-7' : 'h-10 sm:h-14'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-black/95 border-t border-white/10 transition-all duration-500 ${
          phase === 'countdown' ? 'h-5 sm:h-7' : 'h-10 sm:h-14'
        }`}
      />

      {/* 3A. PHASE 1: WALKING INTO BOSS TERRITORY */}
      {phase === 'territory' && (
        <div className="relative z-10 max-w-[680px] mx-auto px-6 text-center animate-intro-territory-crest">
          <div
            className="inline-flex items-center gap-2 text-[11px] sm:text-xs font-mono font-black tracking-[0.34em] uppercase"
            style={{ color: cfg.accentHex }}
          >
            {isPvp ? <Swords className="w-4 h-4" /> : <Flame className="w-4 h-4" />}
            <span>{isPvp ? 'RUNE ARENA · LIVE DUEL' : `${stage.chapter} · BOSS TERRITORY`}</span>
          </div>

          <div className="my-3 h-px w-52 sm:w-72 mx-auto bg-gradient-to-r from-transparent via-[#e0b354] to-transparent" />

          <h2 className="font-display text-3xl sm:text-5xl font-black tracking-[0.18em] text-[#fffbeb] drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)]">
            {isPvp ? '即時競技場' : stage.name}
          </h2>

          <p className="mt-3 text-sm sm:text-base font-medium tracking-wider text-[#e2d8c5]/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
            {isPvp ? '雙方旅人就位，以詞為刃、一決勝負！' : cfg.realmSubtitle}
          </p>
        </div>
      )}

      {/* 3B. PHASE 2: BOSS REVEAL & ROARING TAUNT */}
      {phase === 'taunt' && !isPvp && (
        <div className="relative z-10 w-full max-w-[780px] mx-auto px-4 sm:px-6 flex flex-col items-center">
          {/* Radial speedlines & roaring aura behind Boss */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -m-16 animate-aaa-speedlines"
            style={{
              background: `repeating-conic-gradient(from 0deg at 50% 42%, ${cfg.glowRgba} 0deg 2deg, transparent 2deg 15deg)`,
              WebkitMaskImage:
                'radial-gradient(circle at 50% 42%, transparent 20%, black 75%)',
              maskImage:
                'radial-gradient(circle at 50% 42%, transparent 20%, black 75%)',
            }}
          />

          {/* Giant Backlit Boss Entrance */}
          <div className="relative flex flex-col items-center animate-intro-boss-slam">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-8 rounded-full blur-2xl opacity-75"
              style={{
                background: `radial-gradient(circle, ${cfg.glowRgba} 0%, transparent 70%)`,
              }}
            />
            <MonsterPixelSprite
              monsterKey={bossMonsterKey ?? stage.boss.key}
              size={188}
              facing="left"
              bossPhase={1}
              pose="attack"
            />
          </div>

          {/* Boss Title & Roaring Taunt Banner */}
          <div className="relative mt-2 w-full max-w-[640px] animate-intro-taunt-slam">
            <div className="flex items-center justify-center gap-2 mb-2">
              <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: cfg.accentHex }} />
              <span
                className="text-xs sm:text-sm font-black tracking-[0.26em] uppercase drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
                style={{ color: cfg.accentHex }}
              >
                {cfg.bossEpithet}
              </span>
              <span aria-hidden="true" className="text-white/40">·</span>
              <span className="font-display text-base sm:text-xl font-black text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                {bossName ?? stage.boss.name}
              </span>
            </div>

            {/* Roaring Speech Plaque with Animated Voice Wave Bars */}
            <div
              className="relative px-5 py-3.5 sm:px-7 sm:py-4 rounded-lg border-2 bg-[#0a0d18]/92 backdrop-blur-md text-center"
              style={{
                borderColor: cfg.accentHex,
                boxShadow: `0 0 36px ${cfg.glowRgba}, inset 0 0 24px rgba(0,0,0,0.85)`,
              }}
            >
              {/* Animated Boss Voice-Wave Equalizer Indicator */}
              <div
                aria-hidden="true"
                className="flex items-center justify-center gap-1 mb-2 h-3.5"
              >
                {VOICE_BAR_DELAYS.map((delay, idx) => (
                  <span
                    key={idx}
                    className="w-1 h-full rounded-full animate-intro-voicebar"
                    style={{
                      backgroundColor: cfg.accentHex,
                      animationDelay: delay,
                    }}
                  />
                ))}
              </div>

              <p className="font-display text-base sm:text-2xl font-black leading-relaxed text-[#fffbeb] drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                「{tauntText}」
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 3C. PHASE 3: FULLSCREEN 3 · 2 · 1 COUNTDOWN */}
      {phase === 'countdown' && countdownNum !== null && (
        <div
          key={`cd_${countdownNum}`}
          aria-live="assertive"
          className="relative z-10 flex flex-col items-center justify-center w-full h-full"
        >
          {/* Expanding Fullscreen Dual Shockwave Rings */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 w-[48vmin] h-[48vmin] rounded-full border-4 animate-intro-countdown-ring"
            style={{
              borderColor: countdownPalette.ringColor,
              boxShadow: `0 0 38px ${countdownPalette.glow}`,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 w-[32vmin] h-[32vmin] rounded-full border-2 border-white/85 animate-intro-countdown-ring"
            style={{ animationDelay: '75ms' }}
          />

          {/* Radial Adrenaline Speedlines */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 animate-aaa-speedlines"
            style={{
              background: `repeating-conic-gradient(from 0deg at 50% 50%, ${countdownPalette.glow} 0deg 1.6deg, transparent 1.6deg 16deg)`,
              WebkitMaskImage:
                'radial-gradient(circle at 50% 50%, transparent 40%, black 92%)',
              maskImage:
                'radial-gradient(circle at 50% 50%, transparent 40%, black 92%)',
            }}
          />

          {/* RGB Edge Split Flash on final "1" */}
          {countdownNum === 1 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 animate-aaa-chromatic"
              style={{
                boxShadow:
                  'inset 8px 0 32px rgba(34,211,238,0.55), inset -8px 0 32px rgba(244,63,94,0.6)',
              }}
            />
          )}

          {/* Giant Center Slam Numeral */}
          <div className="animate-intro-countdown-slam flex flex-col items-center">
            <span
              className={`font-display font-black italic leading-none text-[8.5rem] sm:text-[13rem] tabular-nums bg-gradient-to-b ${countdownPalette.textGrad} bg-clip-text text-transparent`}
              style={{
                filter: `drop-shadow(0 8px 34px ${countdownPalette.glow}) drop-shadow(0 2px 6px rgba(0,0,0,0.95))`,
              }}
            >
              {countdownNum}
            </span>
            <span className="mt-2 font-display text-lg sm:text-2xl font-black tracking-[0.34em] text-[#fffbeb] drop-shadow-[0_3px_12px_rgba(0,0,0,0.98)]">
              {countdownPalette.subLabel}
            </span>
          </div>
        </div>
      )}

      {/* Optional Discreet Skip Button (Solo Mode only, before final 3-2-1 countdown) */}
      {canSkip && onSkip && phase !== 'countdown' && (
        <button
          type="button"
          onClick={handleSkipClick}
          className="absolute bottom-14 sm:bottom-16 right-4 sm:right-6 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#e0b354]/55 bg-[#0d111b]/85 text-xs font-bold text-[#fde68a] hover:bg-[#1e2538] hover:border-[#fde047] transition-colors cursor-pointer backdrop-blur-sm"
        >
          <FastForward className="w-3.5 h-3.5" />
          <span>略過開場</span>
        </button>
      )}
    </div>
  );
};
