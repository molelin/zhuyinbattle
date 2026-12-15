import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Palette,
  Shield,
  Sparkles,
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
import { Hd2dAvatarButton } from './components/Hd2dAvatarButton.tsx';
import { MultiplayerHubView } from './components/MultiplayerHubView.tsx';
import { HeroPixelSprite } from './components/PixelSprites.tsx';
import { SoloSetupView } from './components/SoloSetupView.tsx';
import { useAchievements } from './hooks/useAchievements.ts';
import { useMultiplayer } from './hooks/useMultiplayer.ts';
import { ACHIEVEMENTS, getPoolSkinTheme, getTitleDef } from './shared/achievements.ts';
import { JOBS } from './shared/jobs.ts';
import {
  advanceBattleTick,
  castHeroSkill,
  createInitialBattleState,
  redrawPersonalPool,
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
import { sound } from './utils/sound.ts';
import { TITLE_VISTA_IMAGE } from './utils/stageAssets.ts';
import {
  getOrCreatePlayerId,
  loadNickname,
  saveNickname,
} from './utils/storage.ts';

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
  const [achievementsModalTab, setAchievementsModalTab] = useState<AchievementsTab | null>(null);
  const [muted, setMuted] = useState(sound.isMuted());
  const [heroImgError, setHeroImgError] = useState(false);
  const [featuredJobId, setFeaturedJobId] = useState<JobId>('warrior');

  // Adventure Achievements, Rare Traveler Titles & Special Zhuyin Pool Skins
  const achievements = useAchievements();
  const equippedTitle = getTitleDef(achievements.profile.equippedTitleId);
  const equippedPoolSkin = getPoolSkinTheme(achievements.profile.equippedPoolSkinId);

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

  // Clean ?room= query param from address bar once entered room so later reloads stay clean
  useEffect(() => {
    if (!initialUrlRoomCode || !mp.room) return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('room')) {
        url.searchParams.delete('room');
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
    });

    setSoloBattle(battle);
    setScreen('solo_battle');
  };

  const handleSoloSubmitWord = async (rawWord: string, targetId?: string) => {
    const current = soloBattleRef.current;
    if (!current || current.status !== 'ongoing') return;

    const myPool = current.poolsByCombatantId.solo_hero ?? [];
    const poolSymbols = myPool.filter((t) => t.kind !== 'wildcard').map((t) => t.symbol);
    const wildcardCount = myPool.filter((t) => t.kind === 'wildcard').length;

    setSoloSubmittingWord(true);
    try {
      const res = await fetch('/api/verify-word', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          word: rawWord,
          poolSymbols,
          dictSettings: current.dictSettings,
          usedWords: current.usedWords,
          wildcardAllowance: wildcardCount,
        }),
      });
      const check = (await res.json()) as WordVerificationResult;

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
          onRedrawPool={() => {
            setSoloBattle((prev) => (prev ? redrawPersonalPool(prev, 'solo_hero') : prev));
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
    const isHost = mp.room.hostPlayerId === playerId;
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

  // ==================== SHARED 3-ZONE TOP BAR FOR MENU VIEWS ====================
  return (
    <div className="min-h-screen flex flex-col bg-[#0e1017] text-[#f3efe6]">
      <header className="sticky top-0 z-40 border-b border-[#e0b354]/20 bg-[#0e1017]/92 backdrop-blur-md">
        <div className="max-w-[1320px] mx-auto px-5 py-3.5 flex items-center justify-between gap-8">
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
                setScreen('title');
              }}
              className={`hover:text-[#f3efe6] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                screen === 'title' ? 'text-[#e0b354] underline underline-offset-8' : ''
              }`}
            >
              旅人起點
            </button>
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
              冒險成就
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                setShowCompendium(true);
              }}
              className="hover:text-[#f3efe6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              詞庫圖鑑
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMuted(sound.toggleMute())}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#3a4256] text-xs font-medium text-[#e2d8c5] hover:border-[#e0b354] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{muted ? '音效關閉' : '音效開啟'}</span>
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
            playerId={playerId}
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

        {screen === 'title' && (
          <main>
            {/* Full-Bleed HD-2D Hero Section */}
            <section className="relative overflow-hidden border-b border-[#e0b354]/25">
              <div className="relative max-w-[1320px] mx-auto px-5 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                {/* Background Vista Layer */}
                <div className="absolute inset-0 -mx-20 pointer-events-none">
                  {!heroImgError && (
                    <img
                      src={TITLE_VISTA_IMAGE}
                      alt="注音旅人 HD-2D 像素奇幻山谷"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgError(true)}
                      className="w-full h-full object-cover object-center opacity-55"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-r from-[#0e1017] via-[#0e1017]/82 to-[#0e1017]/40" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0e1017] via-transparent to-[#0e1017]/50" />
                </div>

                {/* Left: Title Typography & Nickname + Modes */}
                <div className="relative z-10 lg:col-span-7">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#e0b354] tracking-widest">
                    <span>HD-2D 像素即時蓄能 Boss 討伐</span>
                    <span aria-hidden="true">·</span>
                    <span>每關 3 分鐘單一首領</span>
                    <span aria-hidden="true">·</span>
                    <span>1–4 人連線</span>
                  </div>

                  <h1 className="mt-4 font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-black text-[#f3efe6] leading-[1.16] tracking-wide [text-wrap:balance]">
                    連打注音蓄能破防，
                    <span className="text-[#e0b354]">三分鐘討伐巨獸</span>
                  </h1>

                  <p className="mt-4 text-base text-[#d2cab9] max-w-xl leading-relaxed">
                    不須等待回合！全程持續從個人注音池輸入詞彙（即時對接教育部辭典與和合本聖經），每打對一詞立即累積 0–10 整數能量、解鎖 +1 個新注音符號並擊破 Boss 弱點護盾，隨時點選六大職業技能爆發討伐！
                  </p>

                  {/* Nickname Input + Equipped Rare Title & Armory Access */}
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2.5 bg-[#141824]/95 border border-[#4a3f2b] rounded-md px-3.5 py-2">
                      <span className="text-xs text-[#a6a092] whitespace-nowrap">旅人稱號</span>
                      <input
                        type="text"
                        value={nickname}
                        onChange={(e) => updateNickname(e.target.value)}
                        placeholder="輸入暱稱"
                        maxLength={14}
                        className="bg-transparent text-sm font-semibold text-[#f3efe6] focus:outline-none w-28"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        sound.playCursor();
                        openAchievements('titles');
                      }}
                      className="inline-flex items-center gap-2 bg-[#141824]/95 border border-[#4a3f2b] hover:border-[#e0b354] rounded-md px-3.5 py-2 text-xs transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Award className="w-3.5 h-3.5 shrink-0" style={{ color: equippedTitle.colorHex }} />
                      <span
                        className="font-display font-bold"
                        style={{
                          color: equippedTitle.colorHex,
                          textShadow: `0 0 10px ${equippedTitle.glowHex}`,
                        }}
                      >
                        《{equippedTitle.name}》
                      </span>
                      <span aria-hidden="true" className="text-[#475569]">·</span>
                      <Palette className="w-3.5 h-3.5 shrink-0" style={{ color: equippedPoolSkin.accentHex }} />
                      <span className="text-[#cbd5e1]">{equippedPoolSkin.name}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        sound.playCursor();
                        openAchievements('achievements');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs text-[#fde68a] hover:text-white underline underline-offset-4 cursor-pointer whitespace-nowrap"
                    >
                      <Trophy className="w-3.5 h-3.5 text-[#e0b354]" />
                      <span className="font-mono tabular-nums">
                        成就 {achievements.profile.unlockedIds.length}/{ACHIEVEMENTS.length}
                      </span>
                    </button>
                  </div>

                  {/* Primary Action Entry Points */}
                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        sound.playBoost(1);
                        setScreen('solo_setup');
                      }}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-[#e0b354] text-[#11131a] font-bold text-sm hover:bg-[#f2ca70] shadow-[0_0_26px_rgba(224,179,84,0.32)] transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Swords className="w-4 h-4" />
                      單人首領挑戰
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        sound.playCursor();
                        setMpInitialMode('coop');
                        setScreen('multiplayer');
                      }}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-md bg-[#181e2c]/95 border border-[#e0b354]/55 text-[#f3efe6] font-semibold text-sm hover:border-[#e0b354] hover:bg-[#20283a] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Users className="w-4 h-4 text-[#e0b354]" />
                      多人合作討伐（2–4人）
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        sound.playCursor();
                        setMpInitialMode('pvp');
                        setScreen('multiplayer');
                      }}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-md bg-[#1c1622]/95 border border-[#fb7185]/45 text-[#fecdd3] font-semibold text-sm hover:border-[#fb7185] hover:bg-[#2a1a24] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Shield className="w-4 h-4 text-[#fb7185]" />
                      多人即時競技場
                    </button>
                  </div>
                </div>

                {/* Right: Six Pixel Travelers Showcase */}
                <div className="relative z-10 lg:col-span-5 hd2d-panel rounded-lg p-5">
                  <div className="flex items-center justify-between border-b border-[#e0b354]/20 pb-3 mb-4">
                    <span className="font-display text-base font-bold text-[#e0b354]">
                      六大旅人職業陣容
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCompendium(true)}
                      className="inline-flex items-center gap-1 text-xs text-[#cbd5e1] hover:text-[#e0b354] cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      即時辭典＆聖經查詢
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    {(
                      [
                        { id: 'warrior', name: '劍士', note: '破甲斬與聖壁' },
                        { id: 'scholar', name: '學者', note: '成語額外 +2 能量' },
                        { id: 'cleric', name: '聖職者', note: '遙遠的聖城無敵' },
                        { id: 'hunter', name: '獵人', note: '擊退 Boss 行動條' },
                        { id: 'thief', name: '盜賊', note: '2 費速攻破甲' },
                        { id: 'bard', name: '吟遊詩人', note: '讚美詩與普天頌讚' },
                      ] as const
                    ).map((item) => {
                      const jobInfo = JOBS[item.id];
                      const active = featuredJobId === item.id;
                      return (
                        <Hd2dAvatarButton
                          key={item.id}
                          accentHex={jobInfo.accentHex}
                          active={active}
                          onClick={() => {
                            sound.playCursor();
                            setFeaturedJobId(item.id);
                          }}
                          className={`rounded-md p-3 border transition-all ${
                            active
                              ? 'bg-[#1c1b18]/95'
                              : 'bg-[#121622]/90 border-[#2a3245] hover:border-[#5e523a]'
                          }`}
                          contentClassName="flex flex-col items-center text-center w-full"
                        >
                          <div className="relative flex items-center justify-center">
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute -inset-2 rounded-full blur-md transition-opacity duration-300 ${
                                active ? 'opacity-90 animate-hd2d-halo' : 'opacity-25 group-hover:opacity-75'
                              }`}
                              style={{
                                background: `radial-gradient(circle, ${jobInfo.accentHex}70 0%, transparent 72%)`,
                              }}
                            />
                            <div
                              className="relative animate-breathe transition-transform duration-200 group-hover:scale-105"
                              style={{
                                filter: active
                                  ? `drop-shadow(0 0 10px ${jobInfo.accentHex}cc)`
                                  : `drop-shadow(0 0 5px ${jobInfo.accentHex}55)`,
                              }}
                            >
                              <HeroPixelSprite jobId={item.id} size={74} facing="right" />
                            </div>
                          </div>
                          <div className="mt-2 text-sm font-bold text-[#f3efe6]">{item.name}</div>
                          <div className="text-[11px] text-[#9ea6b8] mt-0.5">{item.note}</div>
                        </Hd2dAvatarButton>
                      );
                    })}
                  </div>

                  {/* Interactive Featured Traveler Preview Strip */}
                  <div
                    className="mt-3.5 px-3.5 py-2.5 rounded-md bg-[#111521]/95 border transition-colors"
                    style={{ borderColor: `${JOBS[featuredJobId].accentHex}55` }}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-display font-bold text-[#f3efe6]">
                        {JOBS[featuredJobId].name} ·{' '}
                        <span style={{ color: JOBS[featuredJobId].accentHex }}>
                          {JOBS[featuredJobId].title}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[#94a3b8]">
                        HP {JOBS[featuredJobId].maxHp} · 攻 {JOBS[featuredJobId].atk}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#34d399] leading-snug">
                      {JOBS[featuredJobId].wordBonusSummary}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Concise 3-Column Mechanics Breakdown */}
            <section className="max-w-[1320px] mx-auto px-5 py-12 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-lg bg-[#131723] border border-[#2a3142] p-5">
                <div className="flex items-center gap-2 text-[#e0b354] font-display font-bold text-base">
                  <Sparkles className="w-4 h-4" />
                  <span>01. 連續打詞集能・每詞 +1 注音</span>
                </div>
                <p className="mt-2.5 text-sm text-[#b5ae9f] leading-relaxed">
                  開局手握 13 個個人起步注音（含 2 個介音，免管聲調、即時核對教育部辭典與和合本聖經）。2 字 +1、3 字 +2、成語或聖經詞 +3 能量（上限 10 格），每打對一詞再永久於本場解鎖 +1 新注音！
                </p>
              </div>

              <div className="rounded-lg bg-[#131723] border border-[#2a3142] p-5">
                <div className="flex items-center gap-2 text-[#38bdf8] font-display font-bold text-base">
                  <Shield className="w-4 h-4" />
                  <span>02. 弱點削盾與 10 秒破防窗口</span>
                </div>
                <p className="mt-2.5 text-sm text-[#b5ae9f] leading-relaxed">
                  詞語命中 Boss 的「成語 / 聖經 / 3字+ / 特定聲母」弱點立即削盾並額外 +1 能量；護盾歸零觸發 10 秒 BREAK 定身，行動條歸零並承受 1.8× 技能重創！
                </p>
              </div>

              <div className="rounded-lg bg-[#131723] border border-[#2a3142] p-5">
                <div className="flex items-center gap-2 text-[#34d399] font-display font-bold text-base">
                  <Users className="w-4 h-4" />
                  <span>03. 3 分鐘單一首領＋半血二階段</span>
                </div>
                <p className="mt-2.5 text-sm text-[#b5ae9f] leading-relaxed">
                  每一關專注挑戰 1 隻大型 Boss，半血時重鑄護盾並全面切換弱點與招式。單人獨挑大樑，或 2–4 人連線（含電腦夥伴）隨時點擊六職整數能量技能配合！
                </p>
              </div>
            </section>
          </main>
        )}
      </div>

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
