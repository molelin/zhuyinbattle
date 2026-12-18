import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  HelpCircle,
  Music,
  Settings,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AchievementsModal, type AchievementsTab } from './components/AchievementsModal.tsx';
import { AchievementToastStack } from './components/AchievementToast.tsx';
import { BattleArena } from './components/BattleArena.tsx';
import { CompendiumModal } from './components/CompendiumModal.tsx';
import { HowToPlayModal } from './components/HowToPlayModal.tsx';
import { MultiplayerHubView } from './components/MultiplayerHubView.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { SoloSetupView } from './components/SoloSetupView.tsx';
import { useAchievements } from './hooks/useAchievements.ts';
import { useMultiplayer } from './hooks/useMultiplayer.ts';
import {
  advanceBattleTick,
  castHeroSkill,
  createInitialBattleState,
  getEffectivePoolForVerification,
  redrawPersonalPool,
  setReviveTarget,
  skipBattleIntro,
  submitHeroWord,
  toggleBattlePause,
} from './shared/battleEngine.ts';
import { getNextStage } from './shared/jobs.ts';
import type {
  BattleState,
  DictionarySettings,
  JobId,
  StageId,
  WordEntry,
  WordSubmitFeedback,
  WordVerificationResult,
} from './shared/types.ts';
import { bgm, type BgmIntensity, type BgmTrackId } from './utils/bgm.ts';
import { sound } from './utils/sound.ts';
import { TITLE_VISTA_IMAGE } from './utils/stageAssets.ts';
import {
  getEquippedLambPets,
  getOrCreatePlayerId,
  loadNickname,
  saveNickname,
} from './utils/storage.ts';
import { verifyWordWithFallback } from './utils/wordApiClient.ts';

type AppScreen = 'title' | 'solo_setup' | 'solo_battle' | 'multiplayer';

const SOLO_TICK_MS = 250;

export default function App() {
  const playerId = useMemo(() => getOrCreatePlayerId(), []);
  const [nickname, setNickname] = useState(() => loadNickname());
  const initialUrlRoomCode = useMemo(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('room');
      const digits = param ? param.replace(/\D/g, '').slice(0, 6) : '';
      return digits || null;
    } catch {
      return null;
    }
  }, []);

  const [screen, setScreen] = useState<AppScreen>(initialUrlRoomCode ? 'multiplayer' : 'title');
  const [mpInitialMode, setMpInitialMode] = useState<'coop' | 'pvp'>('coop');
  const [showCompendium, setShowCompendium] = useState(false);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [achievementsModalTab, setAchievementsModalTab] = useState<AchievementsTab | null>(null);
  const [muted, setMuted] = useState(sound.isMuted());
  const [bgmEnabled, setBgmEnabled] = useState(() => bgm.isEnabled());
  const [heroImgError, setHeroImgError] = useState(false);

  // Adventure Achievements, Rare Traveler Titles & Special Zhuyin Pool Skins
  const achievements = useAchievements();

  const openAchievements = (tab: AchievementsTab = 'achievements') => {
    setAchievementsModalTab(tab);
  };

  // Solo real-time battle state
  const [soloBattle, setSoloBattle] = useState<BattleState | null>(null);
  const soloBattleRef = useRef<BattleState | null>(null);
  soloBattleRef.current = soloBattle;
  const [soloWordFeedback, setSoloWordFeedback] = useState<WordSubmitFeedback | null>(null);
  const [soloSubmittingWord, setSoloSubmittingWord] = useState(false);
  const [lastSoloConfig, setLastSoloConfig] = useState<{
    jobId: JobId;
    stageId: StageId;
    dictSettings: DictionarySettings;
  } | null>(null);

  // Connect WebSocket only when entering multiplayer hub/rooms (supports QR ?room=XXXX auto-join + Rare Title sync)
  const mp = useMultiplayer(
    playerId,
    nickname,
    screen === 'multiplayer',
    initialUrlRoomCode,
    achievements.profile.equippedTitleId,
  );

  // Unified live battle reference for real-time Achievement tracking across Solo & Multiplayer
  const activeBattle =
    screen === 'solo_battle'
      ? soloBattle
      : screen === 'multiplayer' && mp.room && mp.room.status !== 'lobby'
        ? mp.battle
        : null;
  const activeMyCombatantId = screen === 'solo_battle' ? 'solo_hero' : mp.myCombatantId;

  const currentBgmScene = useMemo<{
    track: BgmTrackId;
    intensity: BgmIntensity;
    paused: boolean;
  }>(() => {
    if (!activeBattle) {
      return { track: 'title', intensity: 'normal', paused: false };
    }

    const me = activeBattle.combatants.find((c) => c.id === activeMyCombatantId);

    if (activeBattle.status === 'victory') {
      if (
        activeBattle.mode === 'pvp' &&
        me &&
        activeBattle.winnerTeam &&
        activeBattle.winnerTeam !== me.team
      ) {
        return { track: 'defeat', intensity: 'normal', paused: false };
      }
      return { track: 'victory', intensity: 'normal', paused: false };
    }

    if (activeBattle.status === 'defeat') {
      return { track: 'defeat', intensity: 'normal', paused: false };
    }

    const track: BgmTrackId =
      activeBattle.mode === 'pvp' ? 'pvp' : activeBattle.stageId;

    const opponents = activeBattle.combatants.filter((c) =>
      activeBattle.mode === 'pvp' ? (me ? c.team !== me.team : c.team === 'blue') : c.isMonster,
    );
    const hasBrokenOpponent = opponents.some((c) => c.alive && c.isBroken);
    const bossUnit = activeBattle.mode !== 'pvp' ? opponents[0] : null;
    const isBossClimax = Boolean(
      bossUnit &&
        bossUnit.alive &&
        (activeBattle.bossPhase === 3 ||
          bossUnit.hp / Math.max(1, bossUnit.maxHp) <= 0.25 ||
          (activeBattle.bossMechanic?.breathChargeMs ?? 0) > 0),
    );
    const isPhase2Escalation =
      (activeBattle.mode !== 'pvp' && activeBattle.bossPhase >= 2) ||
      (activeBattle.mode === 'pvp' && activeBattle.timeRemainingMs <= 60_000);

    const intensity: BgmIntensity = hasBrokenOpponent
      ? 'break'
      : isBossClimax
        ? 'climax'
        : isPhase2Escalation
          ? 'phase2'
          : 'normal';

    return {
      track,
      intensity,
      paused: activeBattle.paused,
    };
  }, [activeBattle, activeMyCombatantId]);

  useEffect(() => {
    bgm.syncScene(currentBgmScene);
  }, [currentBgmScene]);

  const handleToggleBgm = () => {
    sound.playCursor();
    setBgmEnabled(bgm.toggle());
  };

  const handleToggleSfx = () => {
    setMuted(sound.toggleMute());
  };

  const currentBgmLabel = bgm.getTrackLabel(currentBgmScene.track);

  const activeWordFeedback =
    screen === 'solo_battle' ? soloWordFeedback : mp.wordFeedback;

  useEffect(() => {
    if (activeBattle?.id) {
      achievements.clearBattleNewUnlocks();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBattle?.id]);

  // Track word achievements from private per-player feedback (never overwritten by teammates/bots)
  useEffect(() => {
    if (!activeWordFeedback || !activeWordFeedback.ok || !activeMyCombatantId) return;
    if (activeWordFeedback.actorId !== activeMyCombatantId) return;
    const poolSize = activeBattle?.poolsByCombatantId[activeMyCombatantId]?.length ?? 13;
    achievements.recordWordEvent(activeWordFeedback, poolSize);
  }, [
    activeWordFeedback,
    activeBattle?.poolsByCombatantId,
    activeMyCombatantId,
    achievements.recordWordEvent,
  ]);

  // Reconcile skillsCast & breaksTriggered (both word & skill breaks) directly from authoritative combatant stats
  useEffect(() => {
    if (!activeBattle || !activeMyCombatantId) return;
    achievements.syncCombatantStats(activeBattle, activeMyCombatantId);
  }, [activeBattle, activeMyCombatantId, achievements.syncCombatantStats]);

  useEffect(() => {
    if (!activeBattle || activeBattle.status === 'ongoing') return;
    achievements.recordBattleResult(activeBattle, activeMyCombatantId);
  }, [activeBattle, activeMyCombatantId, achievements.recordBattleResult]);

  // Clean ?room= & ?conn= query params from address bar once entered room so later reloads stay clean
  useEffect(() => {
    if (!initialUrlRoomCode || !mp.room) return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('room') || url.searchParams.has('conn')) {
        url.searchParams.delete('room');
        url.searchParams.delete('conn');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // Ignore history API restrictions
    }
  }, [initialUrlRoomCode, mp.room]);

  const updateNickname = (val: string) => {
    const trimmed = val.slice(0, 14);
    setNickname(trimmed);
    saveNickname(trimmed);
  };

  // Drive 250ms real-time ATB tick loop in Solo mode (3:00 timer, Boss ATB, BREAK recovery, Buffs)
  useEffect(() => {
    if (screen !== 'solo_battle' || !soloBattle || soloBattle.status !== 'ongoing') {
      return;
    }
    const timer = setInterval(() => {
      setSoloBattle((prev) => (prev && prev.status === 'ongoing' ? advanceBattleTick(prev, SOLO_TICK_MS) : prev));
    }, SOLO_TICK_MS);

    return () => clearInterval(timer);
  }, [screen, soloBattle?.id, soloBattle?.status]);

  const startSoloBattle = (config: {
    jobId: JobId;
    stageId: StageId;
    dictSettings: DictionarySettings;
  }) => {
    setLastSoloConfig(config);
    setSoloWordFeedback(null);
    const soloSlot = {
      id: 'solo_hero',
      playerId,
      name: nickname.trim() || '旅人',
      titleId: achievements.profile.equippedTitleId,
      isBot: false,
      jobId: config.jobId,
      team: 'party' as const,
      ready: true,
      connected: true,
    };

    const battle = createInitialBattleState({
      mode: 'solo',
      stageId: config.stageId,
      dictSettings: config.dictSettings,
      slots: [soloSlot],
      lambPets: getEquippedLambPets(),
    });

    setSoloBattle(battle);
    setScreen('solo_battle');
  };

  const handleSoloSubmitWord = async (rawWord: string, targetId?: string) => {
    const current = soloBattleRef.current;
    if (!current || current.status !== 'ongoing') return;

    const myPool = getEffectivePoolForVerification(
      current.poolsByCombatantId.solo_hero ?? [],
      current.bossMechanic,
    );
    const poolSymbols = myPool.filter((t) => t.kind !== 'wildcard').map((t) => t.symbol);
    const wildcardCount = myPool.filter((t) => t.kind === 'wildcard').length;

    setSoloSubmittingWord(true);
    try {
      const check: WordVerificationResult = await verifyWordWithFallback({
        word: rawWord,
        poolSymbols,
        dictSettings: current.dictSettings,
        usedWords: current.usedWords,
        wildcardAllowance: wildcardCount,
      });

      if (!check.valid) {
        sound.playError();
        setSoloWordFeedback({
          id: `err_${Date.now().toString(36)}`,
          ok: false,
          actorId: 'solo_hero',
          actorName: nickname.trim() || '旅人',
          word: check.word || rawWord,
          message: check.errors[0] || '詞彙未通過教育部辭典／和合本聖經檢核。',
          energyGain: 0,
          unlockedSymbol: null,
          hitWeakness: false,
          shieldsBroken: 0,
          triggeredBreak: false,
          timestamp: Date.now(),
        });
        return;
      }

      const verifiedWord: WordEntry = {
        word: check.word,
        category: check.category,
        syllables: check.syllables,
        tiles: check.usedSymbols,
        basePower: check.basePower,
        meaning: check.dictDef || check.bibleSnippet || '教育部辭典／和合本聖經核可詞彙',
        bibleRef: check.bibleRef || undefined,
        bibleSnippet: check.bibleSnippet || undefined,
        isBible: check.isBible,
        isIdiom: check.isIdiom,
      };

      setSoloBattle((prev) => {
        if (!prev || prev.status !== 'ongoing') return prev;
        const result = submitHeroWord(prev, {
          actorId: 'solo_hero',
          targetId,
          verifiedWord,
        });
        setSoloWordFeedback(result.feedback);
        return result.battle;
      });
    } catch {
      sound.playError();
      setSoloWordFeedback({
        id: `err_${Date.now().toString(36)}`,
        ok: false,
        actorId: 'solo_hero',
        actorName: nickname.trim() || '旅人',
        word: rawWord,
        message: '即時辭典與聖經連線忙碌，請再試一次。',
        energyGain: 0,
        unlockedSymbol: null,
        hitWeakness: false,
        shieldsBroken: 0,
        triggeredBreak: false,
        timestamp: Date.now(),
      });
    } finally {
      setSoloSubmittingWord(false);
    }
  };

  // ==================== RENDER ACTIVE BATTLE ARENA ====================
  if (screen === 'solo_battle' && soloBattle) {
    return (
      <>
        <BattleArena
          key={soloBattle.id}
          battle={soloBattle}
          myCombatantId="solo_hero"
          wordFeedback={soloWordFeedback}
          isHost
          submittingWord={soloSubmittingWord}
          onSubmitWord={handleSoloSubmitWord}
          onCastSkill={(params) => {
            setSoloBattle((prev) =>
              prev
                ? castHeroSkill(prev, {
                    actorId: 'solo_hero',
                    skillId: params.skillId,
                    targetId: params.targetId,
                  })
                : prev,
            );
          }}
          onTogglePause={() => {
            setSoloBattle((prev) =>
              prev ? toggleBattlePause(prev, nickname.trim() || '旅人') : prev,
            );
          }}
          onSkipIntro={() => {
            setSoloBattle((prev) => (prev ? skipBattleIntro(prev) : prev));
          }}
          onRedrawPool={() => {
            setSoloBattle((prev) => (prev ? redrawPersonalPool(prev, 'solo_hero') : prev));
          }}
          onSetReviveTarget={(targetId) => {
            setSoloBattle((prev) => (prev ? setReviveTarget(prev, 'solo_hero', targetId) : prev));
          }}
          onRestartOrLobby={() => {
            if (lastSoloConfig) startSoloBattle(lastSoloConfig);
          }}
          onNextStage={() => {
            const next = getNextStage(soloBattle.stageId);
            if (next && lastSoloConfig) {
              startSoloBattle({ ...lastSoloConfig, stageId: next.id });
            }
          }}
          onExit={() => {
            setSoloBattle(null);
            setSoloWordFeedback(null);
            setScreen('solo_setup');
          }}
          onOpenCompendium={() => setShowCompendium(true)}
          poolSkinId={achievements.profile.equippedPoolSkinId}
          battleNewUnlocks={achievements.battleNewUnlocks}
          onOpenAchievements={openAchievements}
          bgmEnabled={bgmEnabled}
          bgmTrackLabel={currentBgmLabel}
          onToggleBgm={handleToggleBgm}
          sfxMuted={muted}
          onToggleSfx={handleToggleSfx}
        />
        {showCompendium && (
          <CompendiumModal onClose={() => setShowCompendium(false)} />
        )}
        {achievementsModalTab && (
          <AchievementsModal
            achievements={achievements}
            nickname={nickname}
            initialTab={achievementsModalTab}
            onClose={() => setAchievementsModalTab(null)}
          />
        )}
        <AchievementToastStack
          toasts={achievements.toasts}
          onDismiss={achievements.dismissToast}
          onOpenAchievements={() => openAchievements('achievements')}
        />
      </>
    );
  }

  if (screen === 'multiplayer' && mp.room && mp.battle && mp.room.status !== 'lobby') {
    const isHost = mp.room.hostPlayerId === mp.effectivePlayerId;
    return (
      <>
        <BattleArena
          key={mp.battle.id}
          battle={mp.battle}
          myCombatantId={mp.myCombatantId}
          wordFeedback={mp.wordFeedback}
          serverError={mp.error}
          onClearServerError={mp.clearError}
          isHost={isHost}
          submittingWord={mp.submittingWord}
          onSubmitWord={mp.submitWord}
          onCastSkill={mp.castSkill}
          onTogglePause={mp.togglePause}
          onRedrawPool={mp.redrawPool}
          onSetReviveTarget={mp.setReviveTarget}
          onSendPing={mp.sendPing}
          onRematch={mp.rematchBattle}
          onRestartOrLobby={mp.returnToLobby}
          onNextStage={mp.room.mode === 'coop' ? mp.startNextStage : undefined}
          onExit={() => {
            mp.leaveRoom();
            setScreen('title');
          }}
          onOpenCompendium={() => setShowCompendium(true)}
          poolSkinId={achievements.profile.equippedPoolSkinId}
          battleNewUnlocks={achievements.battleNewUnlocks}
          onOpenAchievements={openAchievements}
          bgmEnabled={bgmEnabled}
          bgmTrackLabel={currentBgmLabel}
          onToggleBgm={handleToggleBgm}
          sfxMuted={muted}
          onToggleSfx={handleToggleSfx}
        />
        {showCompendium && (
          <CompendiumModal onClose={() => setShowCompendium(false)} />
        )}
        {achievementsModalTab && (
          <AchievementsModal
            achievements={achievements}
            nickname={nickname}
            initialTab={achievementsModalTab}
            onClose={() => setAchievementsModalTab(null)}
          />
        )}
        <AchievementToastStack
          toasts={achievements.toasts}
          onDismiss={achievements.dismissToast}
          onOpenAchievements={() => openAchievements('achievements')}
        />
      </>
    );
  }

  // ==================== IMMERSIVE FULL-SCREEN TITLE VIEW ====================
  if (screen === 'title') {
    return (
      <div className="relative min-h-dvh safe-area-page w-full overflow-x-hidden flex flex-col justify-between bg-[#0e1017] text-[#f3efe6]">
        {/* Full-Bleed Existing HD-2D Background Vista */}
        <div className="absolute inset-0 pointer-events-none">
          {!heroImgError && (
            <img
              src={TITLE_VISTA_IMAGE}
              alt="注音旅人 HD-2D 像素奇幻山谷"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              className="w-full h-full object-cover object-center opacity-80"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-[#0e1017]/65 via-[#0e1017]/28 to-[#0e1017]/88" />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(14,16,23,0.48) 0%, rgba(14,16,23,0.18) 55%, rgba(14,16,23,0.72) 100%)',
            }}
          />
        </div>

        {/* Top-Right Compact Utility Icon Bar (Icon + 2-char label, zero subtitles) */}
        <header className="relative z-20 w-full px-3 sm:px-6 pt-3 sm:pt-5 flex items-center justify-end">
          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                setShowHowToPlay(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-md bg-[#0e1017]/75 backdrop-blur-md border border-[#e0b354]/45 text-xs font-semibold text-[#fde68a] hover:bg-[#1a1f2e]/90 hover:border-[#e0b354] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="玩法說明"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#e0b354]" />
              <span>玩法</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                setShowCompendium(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-md bg-[#0e1017]/75 backdrop-blur-md border border-[#3a4256]/80 text-xs font-medium text-[#e2d8c5] hover:bg-[#1a1f2e]/90 hover:border-[#e0b354] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="詞庫圖鑑"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>圖鑑</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                openAchievements('achievements');
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-md bg-[#0e1017]/75 backdrop-blur-md border border-[#3a4256]/80 text-xs font-medium text-[#e2d8c5] hover:bg-[#1a1f2e]/90 hover:border-[#e0b354] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="冒險成就"
            >
              <Trophy className="w-3.5 h-3.5 text-[#e0b354]" />
              <span>成就</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                setShowSettings(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-md bg-[#0e1017]/75 backdrop-blur-md border border-[#3a4256]/80 text-xs font-medium text-[#e2d8c5] hover:bg-[#1a1f2e]/90 hover:border-[#e0b354] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="旅人設定"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>設定</span>
            </button>

            <button
              type="button"
              onClick={handleToggleBgm}
              title={
                bgmEnabled
                  ? `關閉音樂（${currentBgmLabel}）`
                  : `開啟音樂（${currentBgmLabel}）`
              }
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-md bg-[#0e1017]/75 backdrop-blur-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                bgmEnabled
                  ? 'border-[#e0b354]/45 text-[#f3e5c0] hover:border-[#e0b354] hover:text-white'
                  : 'border-[#3a4256]/80 text-[#9ea6b8] hover:border-[#e0b354] hover:text-white'
              }`}
            >
              <Music className={`w-3.5 h-3.5 ${bgmEnabled ? 'text-[#e0b354]' : 'opacity-60'}`} />
              <span>音樂</span>
            </button>

            <button
              type="button"
              onClick={handleToggleSfx}
              title={muted ? '開啟音效' : '關閉音效'}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-md bg-[#0e1017]/75 backdrop-blur-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !muted
                  ? 'border-[#3a4256]/80 text-[#e2d8c5] hover:border-[#e0b354] hover:text-white'
                  : 'border-[#3a4256]/80 text-[#9ea6b8] hover:border-[#e0b354] hover:text-white'
              }`}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 opacity-60" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>音效</span>
            </button>
          </div>
        </header>

        {/* Center Focal Anchor: Main Title + Two Primary Action Buttons */}
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-5 py-4 sm:py-10 text-center">
          <h1
            className="font-display text-3xl sm:text-6xl lg:text-[4.25rem] font-black tracking-[0.12em] text-[#f8f3e6] leading-tight [text-wrap:balance]"
            style={{
              textShadow:
                '0 4px 28px rgba(0,0,0,0.85), 0 0 42px rgba(224,179,84,0.38)',
            }}
          >
            注音旅人
            <span className="block sm:inline text-[#e0b354]">：符文遠征</span>
          </h1>

          <div className="mt-6 sm:mt-12 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 w-full max-w-md sm:max-w-none">
            <button
              type="button"
              onClick={() => {
                sound.playBoost(1);
                setScreen('solo_setup');
              }}
              className="w-full sm:w-52 inline-flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3.5 sm:py-4 rounded-lg bg-[#e0b354] text-[#11131a] font-display font-bold text-base sm:text-lg tracking-wider hover:bg-[#f2ca70] hover:-translate-y-0.5 shadow-[0_12px_36px_rgba(224,179,84,0.38)] transition-all cursor-pointer whitespace-nowrap"
            >
              <Swords className="w-5 h-5" />
              <span>單人冒險</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                setMpInitialMode('coop');
                setScreen('multiplayer');
              }}
              className="w-full sm:w-52 inline-flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3.5 sm:py-4 rounded-lg bg-[#141926]/88 backdrop-blur-md border border-[#e0b354]/65 text-[#f8f3e6] font-display font-bold text-base sm:text-lg tracking-wider hover:bg-[#1e2638]/95 hover:border-[#f2ca70] hover:-translate-y-0.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)] transition-all cursor-pointer whitespace-nowrap"
            >
              <Users className="w-5 h-5 text-[#e0b354]" />
              <span>多人連線</span>
            </button>
          </div>
        </main>

        {/* Quiet Bottom Spacer for Vertical Optical Balance */}
        <div className="h-3 sm:h-10 shrink-0" aria-hidden="true" />

        {showHowToPlay && (
          <HowToPlayModal onClose={() => setShowHowToPlay(false)} />
        )}
        {showSettings && (
          <SettingsModal
            nickname={nickname}
            onNicknameChange={updateNickname}
            equippedTitleId={achievements.profile.equippedTitleId}
            equippedPoolSkinId={achievements.profile.equippedPoolSkinId}
            bgmEnabled={bgmEnabled}
            bgmTrackLabel={currentBgmLabel}
            onToggleBgm={handleToggleBgm}
            sfxMuted={muted}
            onToggleSfx={handleToggleSfx}
            onOpenAchievements={openAchievements}
            onClose={() => setShowSettings(false)}
          />
        )}
        {showCompendium && (
          <CompendiumModal onClose={() => setShowCompendium(false)} />
        )}
        {achievementsModalTab && (
          <AchievementsModal
            achievements={achievements}
            nickname={nickname}
            initialTab={achievementsModalTab}
            onClose={() => setAchievementsModalTab(null)}
          />
        )}
        <AchievementToastStack
          toasts={achievements.toasts}
          onDismiss={achievements.dismissToast}
          onOpenAchievements={() => openAchievements('achievements')}
        />
      </div>
    );
  }

  // ==================== SHARED 3-ZONE TOP BAR FOR SETUP & LOBBY VIEWS ====================
  return (
    <div className="min-h-dvh safe-area-page flex flex-col bg-[#0e1017] text-[#f3efe6]">
      <header className="sticky top-0 z-40 border-b border-[#e0b354]/20 bg-[#0e1017]/92 backdrop-blur-md">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-5 py-2.5 sm:py-3.5 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              sound.playCursor();
              if (mp.room) mp.leaveRoom();
              setScreen('title');
            }}
            className="font-display text-lg font-bold tracking-wider text-[#f3efe6] hover:text-[#e0b354] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            注音旅人：符文遠征
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#b5ae9f]">
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                if (mp.room) mp.leaveRoom();
                setScreen('solo_setup');
              }}
              className={`hover:text-[#f3efe6] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                screen === 'solo_setup' ? 'text-[#e0b354] underline underline-offset-8' : ''
              }`}
            >
              單人冒險
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                setMpInitialMode('coop');
                setScreen('multiplayer');
              }}
              className={`hover:text-[#f3efe6] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                screen === 'multiplayer' ? 'text-[#e0b354] underline underline-offset-8' : ''
              }`}
            >
              多人連線
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                openAchievements('achievements');
              }}
              className={`hover:text-[#f3efe6] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                achievementsModalTab ? 'text-[#e0b354] underline underline-offset-8' : ''
              }`}
            >
              成就
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                setShowCompendium(true);
              }}
              className="hover:text-[#f3efe6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              圖鑑
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                setShowHowToPlay(true);
              }}
              className="hover:text-[#f3efe6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              玩法
            </button>
          </nav>

          {/* Zone 3: Settings Shortcut */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                setShowSettings(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#3a4256] text-xs font-medium text-[#e2d8c5] hover:border-[#e0b354] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-[#e0b354]" />
              <span>設定</span>
            </button>
          </div>
        </div>
      </header>

      {/* SCREEN ROUTER */}
      <div className="flex-1">
        {screen === 'solo_setup' && (
          <SoloSetupView
            nickname={nickname}
            equippedTitleId={achievements.profile.equippedTitleId}
            equippedPoolSkinId={achievements.profile.equippedPoolSkinId}
            onOpenAchievements={openAchievements}
            onStartSolo={startSoloBattle}
            onBack={() => setScreen('title')}
          />
        )}

        {screen === 'multiplayer' && (
          <MultiplayerHubView
            mp={mp}
            playerId={mp.effectivePlayerId}
            nickname={nickname}
            equippedTitleId={achievements.profile.equippedTitleId}
            equippedPoolSkinId={achievements.profile.equippedPoolSkinId}
            onOpenAchievements={openAchievements}
            initialMode={mpInitialMode}
            initialJoinCode={initialUrlRoomCode}
            onBack={() => {
              if (mp.room) mp.leaveRoom();
              setScreen('title');
            }}
          />
        )}
      </div>

      {showHowToPlay && (
        <HowToPlayModal onClose={() => setShowHowToPlay(false)} />
      )}
      {showSettings && (
        <SettingsModal
          nickname={nickname}
          onNicknameChange={updateNickname}
          equippedTitleId={achievements.profile.equippedTitleId}
          equippedPoolSkinId={achievements.profile.equippedPoolSkinId}
          bgmEnabled={bgmEnabled}
          bgmTrackLabel={currentBgmLabel}
          onToggleBgm={handleToggleBgm}
          sfxMuted={muted}
          onToggleSfx={handleToggleSfx}
          onOpenAchievements={openAchievements}
          onClose={() => setShowSettings(false)}
        />
      )}
      {showCompendium && (
        <CompendiumModal onClose={() => setShowCompendium(false)} />
      )}
      {achievementsModalTab && (
        <AchievementsModal
          achievements={achievements}
          nickname={nickname}
          initialTab={achievementsModalTab}
          onClose={() => setAchievementsModalTab(null)}
        />
      )}
      <AchievementToastStack
        toasts={achievements.toasts}
        onDismiss={achievements.dismissToast}
        onOpenAchievements={() => openAchievements('achievements')}
      />
    </div>
  );
}
