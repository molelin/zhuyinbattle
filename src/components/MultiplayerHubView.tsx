import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Cloud,
  Copy,
  Crown,
  Info,
  Link2,
  LogIn,
  LogOut,
  Maximize2,
  Palette,
  Plus,
  QrCode,
  RefreshCw,
  Share2,
  Swords,
  Trash2,
  UserCheck,
  Users,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { MultiplayerApi } from '../hooks/useMultiplayer.ts';
import {
  getPoolSkinTheme,
  getTitleDef,
  type PoolSkinId,
  type TravelerTitleId,
} from '../shared/achievements.ts';
import { JOB_LIST, JOBS, STAGES } from '../shared/jobs.ts';
import type { DictionarySettings, JobId, LambStageId, StageId } from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { loadRescuedLambs, type RescuedLambProgress } from '../utils/storage.ts';
import { AdventureChapterSelector } from './AdventureChapterSelector.tsx';
import { JOB_CORE_TAGS, JobDetailModal } from './DetailModals.tsx';
import { Hd2dAvatarButton } from './Hd2dAvatarButton.tsx';
import { LambFlockSummaryStrip, LambPetLoadoutModal } from './LambPetLoadoutModal.tsx';
import { HeroPixelSprite } from './PixelSprites.tsx';

interface MultiplayerHubViewProps {
  mp: MultiplayerApi;
  playerId: string;
  nickname: string;
  equippedTitleId: TravelerTitleId;
  equippedPoolSkinId: PoolSkinId;
  onOpenAchievements: (tab?: 'achievements' | 'titles' | 'skins') => void;
  initialMode: 'coop' | 'pvp';
  initialJoinCode?: string | null;
  onBack: () => void;
}

export function MultiplayerHubView({
  mp,
  playerId,
  nickname,
  equippedTitleId,
  equippedPoolSkinId,
  onOpenAchievements,
  initialMode,
  initialJoinCode,
  onBack,
}: MultiplayerHubViewProps) {
  const [createMode, setCreateMode] = useState<'coop' | 'pvp'>(initialMode);
  const [createStage, setCreateStage] = useState<StageId>('ancient_forest');
  const [createJob, setCreateJob] = useState<JobId>('warrior');
  const [createDict, setCreateDict] = useState<DictionarySettings>({
    general: true,
    bible: true,
    idiom: true,
  });
  const [joinCode, setJoinCode] = useState(initialJoinCode ?? '');
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [showQrModal, setShowQrModal] = useState(false);
  const [inspectJobId, setInspectJobId] = useState<JobId | null>(null);
  const [lambProgress, setLambProgress] = useState<RescuedLambProgress>(() => loadRescuedLambs());
  const [lambModalStage, setLambModalStage] = useState<LambStageId | null | undefined>(undefined);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!showQrModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowQrModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showQrModal]);

  const copyTextWithFallback = (text: string): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      return navigator.clipboard
        .writeText(text)
        .then(() => true)
        .catch(() => fallbackExecCopy(text));
    }
    return Promise.resolve(fallbackExecCopy(text));
  };

  const fallbackExecCopy = (text: string): boolean => {
    if (typeof document === 'undefined') return false;
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const triggerCopiedFeedback = (kind: 'code' | 'link') => {
    sound.playConfirm();
    setCopied(kind);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      setCopied(null);
      copiedTimerRef.current = null;
    }, 2000);
  };

  const equippedTitle = getTitleDef(equippedTitleId);
  const equippedSkin = getPoolSkinTheme(equippedPoolSkinId);

  const toggleCreateDict = (key: keyof DictionarySettings) => {
    const next = { ...createDict, [key]: !createDict[key] };
    if (!next.general && !next.bible && !next.idiom) return;
    sound.playCursor();
    setCreateDict(next);
  };

  // ==================== INSIDE A ROOM LOBBY ====================
  if (mp.room) {
    const { room } = mp;
    const isHost = room.hostPlayerId === playerId;
    const mySlot = room.slots.find((s) => s.playerId === playerId);

    const toggleRoomDict = (key: keyof DictionarySettings) => {
      if (!isHost) return;
      const next = { ...room.dictSettings, [key]: !room.dictSettings[key] };
      if (!next.general && !next.bible && !next.idiom) return;
      sound.playCursor();
      mp.updateSettings({ dictSettings: next });
    };

    const connParam = mp.transport === 'firebase' ? '&conn=cloud' : '&conn=p2p';
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${room.code}${connParam}`;

    const copyRoomCode = () => {
      void copyTextWithFallback(room.code);
      triggerCopiedFeedback('code');
    };

    const copyInviteLink = () => {
      void copyTextWithFallback(shareUrl);
      triggerCopiedFeedback('link');
    };

    const shareInvite = () => {
      sound.playCursor();
      const inviteText = `快來一起打魔王！《注音光旅》房號 ${room.code}（${STAGES[room.stageId].name}）`;
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        navigator
          .share({
            title: '注音光旅 — 多人派對邀請',
            text: inviteText,
            url: shareUrl,
          })
          .catch(() => {
            copyInviteLink();
          });
      } else {
        copyInviteLink();
      }
    };

    const emptySlotCount = Math.max(0, 4 - room.slots.length);
    const humanSlots = room.slots.filter((s) => !s.isBot);
    const readyHumans = humanSlots.filter((s) => s.ready || s.playerId === room.hostPlayerId);
    const allHumansReady = humanSlots.length > 0 && readyHumans.length === humanSlots.length;

    return (
      <div className="max-w-[1220px] mx-auto px-4 sm:px-6 pt-5 pb-24 lg:py-7">
        {/* Room Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#e0b354]/25">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#f3efe6]">
                {room.name}
              </h1>
              <span className="text-xs font-semibold text-[#e0b354]">
                {room.mode === 'coop' ? '合作討伐・2–4人' : '競技對戰・1v1 / 2v2'}
              </span>
              <span className="text-[11px] font-medium text-[#94a3b8]">
                · {mp.transport === 'p2p' ? '免登入 P2P 直連' : 'Firebase 雲端同步'}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#94a3b8]">
              <span>
                頭銜：
                <strong
                  className="font-display"
                  style={{
                    color: equippedTitle.colorHex,
                    textShadow: `0 0 8px ${equippedTitle.glowHex}`,
                  }}
                >
                  《{equippedTitle.name}》
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                卡池外觀：<strong style={{ color: equippedSkin.accentHex }}>{equippedSkin.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  sound.playCursor();
                  onOpenAchievements('skins');
                }}
                className="inline-flex items-center gap-1 text-[#fde68a] hover:text-white underline underline-offset-4 cursor-pointer"
              >
                <Palette className="w-3 h-3" />
                更換外觀
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyRoomCode}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md border font-mono tabular-nums font-bold text-base tracking-[0.22em] transition-colors cursor-pointer whitespace-nowrap ${
                copied === 'code'
                  ? 'bg-[#0e2a21] border-[#34d399] text-[#a7f3d0]'
                  : 'bg-[#1f1b13] border-[#e0b354] text-[#fde68a] hover:bg-[#2c2518]'
              }`}
              title="點擊複製 4 位數房號"
            >
              <span>{room.code}</span>
              {copied === 'code' ? (
                <Check className="w-4 h-4 text-[#34d399]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              {copied === 'code' && (
                <span className="text-xs font-sans tracking-normal text-[#34d399]">已複製</span>
              )}
            </button>

            <button
              type="button"
              onClick={copyInviteLink}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                copied === 'link'
                  ? 'bg-[#0e2a21] border-[#34d399] text-[#a7f3d0] shadow-[0_0_16px_rgba(52,211,153,0.28)]'
                  : 'bg-[#e0b354] border-[#f2ca70] text-[#11131a] hover:bg-[#f2ca70] shadow-[0_0_14px_rgba(224,179,84,0.24)]'
              }`}
              title="一鍵複製邀請連結給好友"
            >
              {copied === 'link' ? (
                <Check className="w-3.5 h-3.5 text-[#34d399]" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
              {copied === 'link' ? '已複製邀請連結！' : '一鍵複製邀請連結'}
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                setShowQrModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#182133] border border-[#e0b354]/65 text-xs font-semibold text-[#fde68a] hover:bg-[#22304a] transition-colors cursor-pointer whitespace-nowrap"
              title="開啟快速掃描 QR Code 彈窗"
            >
              <QrCode className="w-4 h-4" />
              快速掃描 QR Code
            </button>

            <button
              type="button"
              onClick={shareInvite}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#132620] border border-[#34d399]/55 text-xs font-semibold text-[#a7f3d0] hover:bg-[#1a352c] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              分享好友
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                mp.leaveRoom();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#5c2c34] text-xs text-[#fda4af] hover:bg-[#3b151e] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              離開房間
            </button>
          </div>
        </div>

        {mp.error && (
          <div className="mt-4 px-4 py-2.5 rounded-md bg-[#3b151e] border border-[#fb7185]/60 text-xs text-[#fecdd3] flex items-center justify-between">
            <span>{mp.error}</span>
            <button type="button" onClick={mp.clearError} className="underline cursor-pointer">
              關閉
            </button>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: 4 Traveler Slots + Job Picker */}
          <div className="lg:col-span-8 space-y-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="font-display text-lg font-bold text-[#e0b354]">
                  隊伍成員（{room.slots.length} / 4）
                </h2>
                {isHost && room.slots.length < 4 && (
                  <div className="flex items-center gap-2">
                    {room.mode === 'coop' ? (
                      <button
                        type="button"
                        onClick={() => {
                          sound.playCursor();
                          mp.addBot(undefined, 'party');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#38bdf8]/60 bg-[#132234] text-xs font-medium text-[#bae6fd] hover:bg-[#1a304a] transition-colors cursor-pointer"
                      >
                        <Bot className="w-3.5 h-3.5" />
                        加入電腦夥伴
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            sound.playCursor();
                            mp.addBot(undefined, 'red');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#fb7185]/55 bg-[#2b141a] text-xs text-[#fecdd3] hover:bg-[#3b1922] cursor-pointer"
                        >
                          <Bot className="w-3.5 h-3.5" />
                          +紅隊電腦
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            sound.playCursor();
                            mp.addBot(undefined, 'blue');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#38bdf8]/55 bg-[#122236] text-xs text-[#bae6fd] hover:bg-[#19304d] cursor-pointer"
                        >
                          <Bot className="w-3.5 h-3.5" />
                          +藍隊電腦
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {room.slots.map((slot) => {
                  const job = JOBS[slot.jobId];
                  const isMe = slot.playerId === playerId;
                  const isSlotHost = slot.playerId === room.hostPlayerId;
                  return (
                    <div
                      key={slot.id}
                      className={`rounded-lg p-3.5 border flex flex-col gap-2.5 ${
                        isMe
                          ? 'bg-[#1f1c16] border-[#e0b354]'
                          : 'bg-[#141824] border-[#2c3447]'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="relative shrink-0">
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none absolute -inset-1.5 rounded-full blur-md ${
                              isMe ? 'opacity-85 animate-hd2d-halo' : 'opacity-45'
                            }`}
                            style={{
                              background: `radial-gradient(circle, ${job.accentHex}70 0%, transparent 72%)`,
                            }}
                          />
                          <div
                            className="relative"
                            style={{
                              filter: `drop-shadow(0 0 8px ${job.accentHex}99)`,
                            }}
                          >
                            <HeroPixelSprite jobId={slot.jobId} size={68} facing="right" />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          {!slot.isBot && slot.titleId && (() => {
                            const titleDef = getTitleDef(slot.titleId);
                            return (
                              <div
                                className="text-[10px] font-display font-bold truncate leading-tight"
                                style={{
                                  color: titleDef.colorHex,
                                  textShadow: `0 0 8px ${titleDef.glowHex}`,
                                }}
                              >
                                《{titleDef.name}》
                              </div>
                            );
                          })()}
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-sm text-[#f3efe6] truncate">
                              {slot.name}
                            </span>
                            {isSlotHost && <Crown className="w-3.5 h-3.5 text-[#e0b354] shrink-0" />}
                            {slot.isBot && (
                              <span className="text-[10px] text-[#7dd3fc] shrink-0">電腦</span>
                            )}
                          </div>
                          <div className="text-xs text-[#b5ae9f] mt-0.5">
                            {job.name} · {job.title}
                          </div>
                          <div className="mt-1.5 flex items-center gap-2 text-[11px]">
                            {room.mode === 'pvp' && (
                              <span
                                className={
                                  slot.team === 'red' ? 'text-[#fb7185] font-semibold' : 'text-[#38bdf8] font-semibold'
                                }
                              >
                                {slot.team === 'red' ? '紅隊' : '藍隊'}
                              </span>
                            )}
                            <span
                              className={
                                !slot.isBot && !slot.connected
                                  ? 'text-[#fbbf24]'
                                  : slot.ready || isSlotHost
                                    ? 'text-[#34d399]'
                                    : 'text-[#94a3b8]'
                              }
                            >
                              {!slot.isBot && !slot.connected
                                ? '重連中…'
                                : isSlotHost
                                  ? '房主'
                                  : slot.ready
                                    ? '已準備'
                                    : '準備中…'}
                            </span>
                          </div>
                        </div>
                        {isHost && slot.isBot && (
                          <button
                            type="button"
                            onClick={() => {
                              sound.playCursor();
                              mp.removeBot(slot.id);
                            }}
                            className="p-1.5 rounded border border-[#4c232b] text-[#fda4af] hover:bg-[#3b151e] cursor-pointer self-start"
                            title="移除電腦"
                            aria-label="移除電腦"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {isHost && slot.isBot && (
                        <div className="pt-2 border-t border-[#252c3f]">
                          <div className="flex items-center justify-between text-[10px] text-[#8f9bb0] mb-1.5">
                            <span>指派電腦職業</span>
                            <span className="text-[#64748b]">同隊不可重複</span>
                          </div>
                          <div className="grid grid-cols-6 gap-1">
                            {JOB_LIST.map((candidateJob) => {
                              const isSelected = slot.jobId === candidateJob.id;
                              const takenBy = room.slots.find(
                                (s) =>
                                  s.id !== slot.id &&
                                  s.team === slot.team &&
                                  s.jobId === candidateJob.id
                              );
                              const isDisabled = Boolean(takenBy);
                              return (
                                <button
                                  key={candidateJob.id}
                                  type="button"
                                  disabled={isDisabled}
                                  title={
                                    takenBy
                                      ? `「${takenBy.name}」已選 ${candidateJob.name}（同隊不可重複）`
                                      : `切換為 ${candidateJob.name}（${candidateJob.title}）`
                                  }
                                  onClick={() => {
                                    if (isDisabled || isSelected) return;
                                    sound.playCursor();
                                    mp.setBotJob(slot.id, candidateJob.id);
                                  }}
                                  style={
                                    isSelected
                                      ? {
                                          borderColor: candidateJob.accentHex,
                                          backgroundColor: `${candidateJob.accentHex}28`,
                                          color: '#fef08a',
                                        }
                                      : undefined
                                  }
                                  className={`py-1 px-1 rounded border text-[11px] font-semibold transition-all text-center ${
                                    isSelected
                                      ? 'shadow-[0_0_8px_rgba(224,179,84,0.22)] cursor-default'
                                      : isDisabled
                                      ? 'border-[#202636] bg-[#0e111a] text-[#525c70] opacity-40 line-through cursor-not-allowed'
                                      : 'border-[#2c3447] bg-[#101420] text-[#cbd5e1] hover:border-[#e0b354]/60 hover:text-white cursor-pointer'
                                  }`}
                                >
                                  {candidateJob.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {Array.from({ length: emptySlotCount }).map((_, idx) => (
                  <div
                    key={`empty_${idx}`}
                    className="rounded-lg p-4 border border-dashed border-[#2f374a] bg-[#10131d]/70 flex items-center justify-center text-xs text-[#64748b] min-h-[92px]"
                  >
                    等待連線旅人加入（房號 {room.code}）或加入電腦
                  </div>
                ))}
              </div>
            </div>

            {/* My Class & Team Selection */}
            {mySlot && (
              <div className="hd2d-panel rounded-lg p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-baseline gap-2">
                    <h3 className="font-display text-base font-bold text-[#e0b354]">
                      選擇職業
                    </h3>
                    <span className="text-[11px] text-[#94a3b8]">同隊不可重複</span>
                  </div>
                  {room.mode === 'pvp' && (
                    <div className="flex items-center gap-1 p-1 bg-[#121622] rounded-md border border-[#2d3446]">
                      <button
                        type="button"
                        onClick={() => mp.toggleTeam('red')}
                        className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                          mySlot.team === 'red'
                            ? 'bg-[#be123c] text-white'
                            : 'text-[#94a3b8] hover:text-white'
                        }`}
                      >
                        紅隊
                      </button>
                      <button
                        type="button"
                        onClick={() => mp.toggleTeam('blue')}
                        className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                          mySlot.team === 'blue'
                            ? 'bg-[#0284c7] text-white'
                            : 'text-[#94a3b8] hover:text-white'
                        }`}
                      >
                        藍隊
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {JOB_LIST.map((job) => {
                    const active = mySlot.jobId === job.id;
                    const takenByTeammate = room.slots.find(
                      (s) => s.id !== mySlot.id && s.team === mySlot.team && s.jobId === job.id
                    );
                    const isTaken = Boolean(takenByTeammate);
                    return (
                      <div key={job.id} className="relative">
                        <Hd2dAvatarButton
                          accentHex={job.accentHex}
                          active={active}
                          disabled={isTaken}
                          title={
                            takenByTeammate
                              ? `「${takenByTeammate.name}」已選 ${job.name}`
                              : `${job.name}・${JOB_CORE_TAGS[job.id]}`
                          }
                          onClick={() => {
                            if (isTaken) return;
                            sound.playCursor();
                            mp.selectJob(job.id);
                          }}
                          className={`w-full text-left p-2.5 pr-9 rounded-md border transition-all ${
                            active
                              ? 'bg-[#251f14] text-[#fef08a]'
                              : isTaken
                              ? 'bg-[#10131d]/75 border-[#252b3b] text-[#768097] opacity-50'
                              : 'bg-[#141824] border-[#2b3245] text-[#d6cfc0] hover:border-[#685a3d]'
                          }`}
                          contentClassName="flex items-center gap-2.5 w-full"
                        >
                          <div className="relative shrink-0">
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute -inset-1.5 rounded-full blur-sm transition-opacity ${
                                active
                                  ? 'opacity-90 animate-hd2d-halo'
                                  : isTaken
                                  ? 'opacity-0'
                                  : 'opacity-20 group-hover:opacity-75'
                              }`}
                              style={{
                                background: `radial-gradient(circle, ${job.accentHex}75 0%, transparent 72%)`,
                              }}
                            />
                            <div
                              className={`relative transition-transform duration-200 ${
                                isTaken ? 'grayscale opacity-70' : 'group-hover:scale-105'
                              }`}
                              style={{
                                filter: active
                                  ? `drop-shadow(0 0 8px ${job.accentHex}cc)`
                                  : isTaken
                                  ? undefined
                                  : `drop-shadow(0 0 4px ${job.accentHex}44)`,
                              }}
                            >
                              <HeroPixelSprite jobId={job.id} size={42} facing="right" />
                            </div>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-bold truncate">{job.name}</div>
                            {takenByTeammate ? (
                              <div className="text-[11px] text-[#f59e0b] truncate">
                                已選 · {takenByTeammate.name}
                              </div>
                            ) : (
                              <div
                                className="text-[11px] truncate"
                                style={{ color: job.accentHex }}
                              >
                                {JOB_CORE_TAGS[job.id]}
                              </div>
                            )}
                          </div>
                        </Hd2dAvatarButton>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            sound.playCursor();
                            setInspectJobId(job.id);
                          }}
                          aria-label={`查看 ${job.name} 詳情`}
                          title={`查看 ${job.name} 詳情`}
                          className="absolute top-1.5 right-1.5 z-10 p-1 rounded bg-[#101420]/90 border border-[#3a4256] text-[#cbd5e1] hover:border-[#e0b354] hover:text-[#fef08a] transition-colors cursor-pointer"
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Co-op Rescued Lamb Companions Strip */}
            {room.mode === 'coop' && (
              <LambFlockSummaryStrip
                progress={lambProgress}
                onOpenLoadout={(stId) => setLambModalStage(stId ?? null)}
                title={isHost ? '本場出戰小羊夥伴（房主裝備）' : '我的小羊夥伴裝備'}
                helperNote={
                  isHost
                    ? '合作討伐開戰時，你已解救的小羊會隨全隊出戰（支援 0.5× 協助復活、補血與詞語提示）。'
                    : '合作討伐將以房主解救並裝備的小羊隨隊出戰；你也可先調整自己的小羊配置。'
                }
              />
            )}
          </div>

          {/* Right: QR Code Invite + Host Room Settings + Start / Ready CTA */}
          <div className="lg:col-span-4 hd2d-panel rounded-lg p-5 flex flex-col justify-between gap-5">
            <div className="space-y-5">
              {/* Scannable QR Code & Numeric Room Code Invite Card */}
              <div className="rounded-md bg-[#111522] border border-[#e0b354]/40 p-3.5 flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    sound.playCursor();
                    setShowQrModal(true);
                  }}
                  title="點擊放大 QR Code"
                  className="shrink-0 p-1.5 rounded bg-white hover:scale-105 transition-transform cursor-pointer shadow-[0_0_16px_rgba(224,179,84,0.28)]"
                >
                  <QRCodeSVG
                    value={shareUrl}
                    size={92}
                    bgColor="#ffffff"
                    fgColor="#11131a"
                    level="M"
                  />
                </button>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#b5ae9f]">
                    多機掃碼直連房間
                  </div>
                  <div className="font-mono tabular-nums text-2xl font-black tracking-[0.22em] text-[#fde68a] leading-none">
                    {room.code}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={copyInviteLink}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        copied === 'link'
                          ? 'border-[#34d399] bg-[#0e2a21] text-[#a7f3d0]'
                          : 'border-[#e0b354]/60 bg-[#1e1a12] text-[#fde68a] hover:bg-[#2a2417]'
                      }`}
                    >
                      {copied === 'link' ? (
                        <Check className="w-3 h-3 text-[#34d399]" />
                      ) : (
                        <Link2 className="w-3 h-3" />
                      )}
                      {copied === 'link' ? '已複製連結' : '複製邀請連結'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playCursor();
                        setShowQrModal(true);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#3a455e] bg-[#161c2c] text-[11px] text-[#cbd5e1] hover:border-[#e0b354]/60 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Maximize2 className="w-3 h-3" />
                      掃碼彈窗
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="font-display text-base font-bold text-[#e0b354] mb-2">
                  {room.mode === 'coop' ? '選擇冒險章節' : '戰鬥模式與場景'}
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'coop', title: '合作討伐', tag: '2–4 人共戰首領' },
                      { id: 'pvp', title: '競技對戰', tag: '1v1 / 2v2 搶分' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => mp.updateSettings({ mode: m.id })}
                      className={`py-2 px-3 rounded border text-left transition-colors cursor-pointer disabled:cursor-default ${
                        room.mode === m.id
                          ? 'bg-[#2a2315] border-[#e0b354] text-[#fef08a]'
                          : 'bg-[#131722] border-[#2c3447] text-[#94a3b8]'
                      }`}
                    >
                      <div className="text-xs font-bold">{m.title}</div>
                      <div className="text-[11px] opacity-80 mt-0.5 truncate">{m.tag}</div>
                    </button>
                  ))}
                </div>

                <div className="mt-3">
                  <AdventureChapterSelector
                    stageId={room.stageId}
                    onSelect={(nextStage) => mp.updateSettings({ stageId: nextStage })}
                    partySize={Math.max(2, room.slots.length)}
                    disabled={!isHost}
                    mode={room.mode}
                    layout="stack"
                  />
                </div>
              </div>

              {/* Room Dictionary Switches */}
              <div>
                <h3 className="font-display text-base font-bold text-[#e0b354] mb-2">
                  本房注音詞庫開關
                </h3>
                <div className="space-y-2">
                  {(
                    [
                      { key: 'general', label: '一般常用詞' },
                      { key: 'bible', label: '聖經詞語' },
                      { key: 'idiom', label: '四字成語' },
                    ] as const
                  ).map((item) => {
                    const on = room.dictSettings[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        disabled={!isHost}
                        onClick={() => toggleRoomDict(item.key)}
                        className={`w-full px-3 py-2 rounded border text-xs flex items-center justify-between transition-colors cursor-pointer disabled:cursor-default ${
                          on
                            ? 'bg-[#1b2333] border-[#e0b354]/60 text-[#f3efe6]'
                            : 'bg-[#12151f] border-[#282f40] text-[#64748b]'
                        }`}
                      >
                        <span>{item.label}</span>
                        <span className={on ? 'text-[#34d399] font-semibold' : ''}>
                          {on ? '已啟用' : '關閉'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {/* Live Party Ready Progress Strip */}
              <div
                className={`rounded-md px-3 py-2 border text-xs flex items-center justify-between gap-2 ${
                  allHumansReady
                    ? 'bg-[#0e261e] border-[#34d399]/60 text-[#a7f3d0]'
                    : 'bg-[#141824] border-[#2e3850] text-[#cbd5e1]'
                }`}
              >
                <span className="font-semibold">
                  {allHumansReady
                    ? humanSlots.length > 1
                      ? `全員已就緒（${readyHumans.length}/${humanSlots.length}）`
                      : '準備完成，可隨時開戰'
                    : `隊友準備中（${readyHumans.length}/${humanSlots.length}）`}
                </span>
                {isHost && room.mode === 'coop' && room.slots.length < 4 && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playCursor();
                      const need = 4 - room.slots.length;
                      for (let i = 0; i < need; i++) {
                        mp.addBot(undefined, 'party');
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7dd3fc] hover:text-white underline underline-offset-2 cursor-pointer shrink-0"
                  >
                    <Bot className="w-3 h-3" />
                    補滿 4 人
                  </button>
                )}
              </div>

              {isHost ? (
                <button
                  type="button"
                  onClick={() => {
                    sound.playBoost(2);
                    mp.startRoomBattle();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-md bg-[#e0b354] text-[#11131a] font-bold text-base hover:bg-[#f2ca70] shadow-[0_0_24px_rgba(224,179,84,0.3)] transition-colors cursor-pointer"
                >
                  <Swords className="w-5 h-5" />
                  全員啟程開戰
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    sound.playCursor();
                    mp.toggleReady();
                  }}
                  className={`w-full py-3 px-4 rounded-md font-bold text-sm transition-colors cursor-pointer ${
                    mySlot?.ready
                      ? 'bg-[#14332a] border border-[#10b981] text-[#a7f3d0]'
                      : 'bg-[#e0b354] text-[#11131a] hover:bg-[#f2ca70]'
                  }`}
                >
                  {mySlot?.ready ? '已準備就緒（點擊取消）' : '按下準備就緒'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Sticky Lobby Action Dock (< lg): always reachable with 1 thumb! */}
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-[#0d1019]/95 backdrop-blur-md border-t border-[#e0b354]/40 px-3 py-2.5 flex items-center gap-2 shadow-[0_-8px_24px_rgba(0,0,0,0.55)]">
          <button
            type="button"
            onClick={() => {
              sound.playCursor();
              setShowQrModal(true);
            }}
            title="開啟快速掃描 QR Code"
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-2.5 rounded-md bg-[#182133] border border-[#e0b354]/55 text-xs font-bold text-[#fde68a] active:scale-95 transition-transform"
          >
            <QrCode className="w-4 h-4" />
            <span className="font-mono tracking-wider">{room.code}</span>
          </button>
          <button
            type="button"
            onClick={copyInviteLink}
            title="一鍵複製邀請連結"
            className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-2.5 rounded-md border text-xs font-bold active:scale-95 transition-all ${
              copied === 'link'
                ? 'bg-[#0e2a21] border-[#34d399] text-[#a7f3d0]'
                : 'bg-[#1f1b13] border-[#e0b354]/55 text-[#fde68a]'
            }`}
          >
            {copied === 'link' ? (
              <Check className="w-4 h-4 text-[#34d399]" />
            ) : (
              <Link2 className="w-4 h-4" />
            )}
            <span>{copied === 'link' ? '已複製' : '複製連結'}</span>
          </button>
          {isHost ? (
            <button
              type="button"
              onClick={() => {
                sound.playBoost(2);
                mp.startRoomBattle();
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-md bg-[#e0b354] text-[#11131a] font-black text-sm shadow-[0_0_18px_rgba(224,179,84,0.35)] active:scale-[0.98] transition-transform"
            >
              <Swords className="w-4 h-4 shrink-0" />
              <span className="truncate">
                開戰（{room.slots.length}/4）
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                mp.toggleReady();
              }}
              className={`flex-1 py-2.5 px-3 rounded-md font-black text-sm active:scale-[0.98] transition-transform truncate ${
                mySlot?.ready
                  ? 'bg-[#14332a] border border-[#10b981] text-[#a7f3d0]'
                  : 'bg-[#e0b354] text-[#11131a]'
              }`}
            >
              {mySlot?.ready ? '已就緒（等開戰）' : '一鍵準備就緒'}
            </button>
          )}
        </div>

        {/* Enlarged Quick-Scan QR Code & Invite Link Modal */}
        {showQrModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="qr-invite-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
            onClick={() => setShowQrModal(false)}
          >
            <div
              className="hd2d-panel rounded-xl p-5 sm:p-6 max-w-md w-full max-h-[92dvh] overflow-y-auto text-center space-y-4 border-[#e0b354]/75 shadow-[0_24px_64px_rgba(0,0,0,0.75)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 text-left">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#fde68a]/85">
                    <QrCode className="w-3.5 h-3.5 text-[#e0b354]" />
                    <span>好友快速掃碼入房</span>
                  </div>
                  <h3
                    id="qr-invite-modal-title"
                    className="font-display text-lg sm:text-xl font-bold text-[#f3efe6] truncate mt-0.5"
                  >
                    {room.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQrModal(false)}
                  aria-label="關閉 QR Code 視窗"
                  className="shrink-0 p-1.5 rounded border border-[#3b4459] text-[#cbd5e1] hover:text-white hover:border-[#e0b354] cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Room Quick Metadata Row */}
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-3 py-1.5 rounded-md bg-[#111522] border border-[#2d364d] text-[11px] text-[#cbd5e1]">
                <span className="font-semibold text-[#e0b354]">
                  {room.mode === 'coop' ? '合作討伐' : '競技對戰'}
                </span>
                <span aria-hidden="true" className="text-[#475569]">·</span>
                <span>{STAGES[room.stageId].name}</span>
                <span aria-hidden="true" className="text-[#475569]">·</span>
                <span className="text-[#7dd3fc] font-semibold">
                  目前 {room.slots.length}/4 人
                </span>
              </div>

              {/* High-Contrast Scannable QR Plate with HD-2D Gold Corners */}
              <div className="flex flex-col items-center">
                <div className="relative p-3 rounded-xl bg-[#111522] border border-[#e0b354]/45 shadow-[0_0_32px_rgba(224,179,84,0.22)]">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1.5 left-1.5 w-3.5 h-3.5 border-t-2 border-l-2 border-[#e0b354]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1.5 right-1.5 w-3.5 h-3.5 border-t-2 border-r-2 border-[#e0b354]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-1.5 left-1.5 w-3.5 h-3.5 border-b-2 border-l-2 border-[#e0b354]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-1.5 right-1.5 w-3.5 h-3.5 border-b-2 border-r-2 border-[#e0b354]"
                  />
                  <div className="p-3 rounded-lg bg-white">
                    <QRCodeSVG
                      value={shareUrl}
                      size={224}
                      bgColor="#ffffff"
                      fgColor="#11131a"
                      level="M"
                      includeMargin
                    />
                  </div>
                </div>
                <p className="text-[11px] text-[#94a3b8] mt-2">
                  好友以手機相機掃描，無須輸入房號即可直連本場房間
                </p>
              </div>

              {/* 4-Digit Room Code */}
              <div className="pt-0.5">
                <div className="text-[11px] text-[#a6a092]">4 位數字房號</div>
                <div className="font-mono tabular-nums text-3xl sm:text-4xl font-black tracking-[0.28em] text-[#fde68a] mt-0.5">
                  {room.code}
                </div>
              </div>

              {/* Selectable Direct Invite Link Box */}
              <div className="text-left space-y-1.5">
                <label
                  htmlFor="room-invite-link-input"
                  className="block text-[11px] font-semibold text-[#a6a092]"
                >
                  專屬邀請連結
                </label>
                <div className="flex items-center gap-1.5 rounded-md bg-[#0e121d] border border-[#323c54] px-2.5 py-1.5 focus-within:border-[#e0b354]">
                  <Link2 className="w-3.5 h-3.5 text-[#e0b354] shrink-0" />
                  <input
                    id="room-invite-link-input"
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    onClick={(e) => e.currentTarget.select()}
                    className="w-full bg-transparent text-xs font-mono text-[#e2e8f0] focus:outline-none truncate"
                  />
                  <button
                    type="button"
                    onClick={copyInviteLink}
                    aria-label="複製邀請連結"
                    className={`shrink-0 p-1.5 rounded transition-colors cursor-pointer ${
                      copied === 'link'
                        ? 'bg-[#0e2a21] text-[#34d399]'
                        : 'text-[#cbd5e1] hover:text-[#fde68a] hover:bg-[#1b2234]'
                    }`}
                  >
                    {copied === 'link' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Primary + Secondary Quick Invite Actions */}
              <div className="space-y-2 pt-0.5">
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-sm font-bold transition-colors cursor-pointer ${
                    copied === 'link'
                      ? 'bg-[#0e2a21] border border-[#34d399] text-[#a7f3d0]'
                      : 'bg-[#e0b354] text-[#11131a] hover:bg-[#f2ca70] shadow-[0_0_20px_rgba(224,179,84,0.28)]'
                  }`}
                >
                  {copied === 'link' ? (
                    <Check className="w-4 h-4 text-[#34d399]" />
                  ) : (
                    <Link2 className="w-4 h-4" />
                  )}
                  {copied === 'link' ? '已複製邀請連結！快貼給好友' : '一鍵複製邀請連結'}
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={copyRoomCode}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md border text-xs font-bold transition-colors cursor-pointer ${
                      copied === 'code'
                        ? 'bg-[#0e2a21] border-[#34d399] text-[#a7f3d0]'
                        : 'bg-[#1f1b13] border-[#e0b354]/65 text-[#fde68a] hover:bg-[#2c2518]'
                    }`}
                  >
                    {copied === 'code' ? (
                      <Check className="w-3.5 h-3.5 text-[#34d399]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copied === 'code' ? '已複製房號' : '複製 4 碼房號'}
                  </button>
                  <button
                    type="button"
                    onClick={shareInvite}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-[#132620] border border-[#34d399]/55 text-xs font-bold text-[#a7f3d0] hover:bg-[#1a352c] transition-colors cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    系統分享好友
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {inspectJobId && mySlot && (() => {
          const takenBy = room.slots.find(
            (s) => s.id !== mySlot.id && s.team === mySlot.team && s.jobId === inspectJobId,
          );
          return (
            <JobDetailModal
              jobId={inspectJobId}
              mode={room.mode}
              isSelected={mySlot.jobId === inspectJobId}
              disabledSelect={Boolean(takenBy)}
              disabledReason={takenBy ? `隊友「${takenBy.name}」已選此職業` : undefined}
              onSelect={(nextJob) => mp.selectJob(nextJob)}
              onClose={() => setInspectJobId(null)}
            />
          );
        })()}

        {lambModalStage !== undefined && (
          <LambPetLoadoutModal
            progress={lambProgress}
            initialStageId={lambModalStage ?? undefined}
            onChange={setLambProgress}
            onClose={() => setLambModalStage(undefined)}
          />
        )}
      </div>
    );
  }

  // ==================== MULTIPLAYER BROWSER / CREATE ROOM ====================
  return (
    <div className="max-w-[1220px] mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#e0b354]/20">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-[#a6a092] hover:text-[#e0b354] mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            返回標題
          </button>
          <h1 className="font-display text-3xl font-bold text-[#f3efe6]">
            多人連線酒館
          </h1>
        </div>

        <div className="text-right space-y-1">
          <div className="text-xs text-[#b5ae9f]">
            <span
              className="font-display font-bold mr-1"
              style={{
                color: equippedTitle.colorHex,
                textShadow: `0 0 10px ${equippedTitle.glowHex}`,
              }}
            >
              《{equippedTitle.name}》
            </span>
            <span className="font-semibold text-[#f3efe6]">{nickname.trim() || '旅人'}</span>
          </div>
          <div className="flex items-center justify-end gap-2 text-[11px] text-[#94a3b8]">
            <span>
              卡池外觀：<strong style={{ color: equippedSkin.accentHex }}>{equippedSkin.name}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                onOpenAchievements('skins');
              }}
              className="inline-flex items-center gap-1 text-[#fde68a] hover:text-white underline underline-offset-4 cursor-pointer"
            >
              <Palette className="w-3 h-3" />
              更換外觀
            </button>
          </div>
          <div className="flex items-center justify-end gap-2 text-[11px] text-[#94a3b8]">
            {mp.transport === 'p2p' ? (
              <span>
                連線狀態：
                <strong className="text-[#34d399] font-semibold">
                  {mp.p2pBusy ? 'P2P 連線建立中…' : 'P2P 免登入直連就緒'}
                </strong>
              </span>
            ) : (
              <>
                <span>
                  雲端連線：
                  {!mp.authReady
                    ? '初始化中…'
                    : !mp.authUser
                      ? '尚未登入'
                      : mp.connected
                        ? mp.authUser.isAnonymous
                          ? 'Firebase 同步中（匿名旅人）'
                          : 'Firebase 即時同步中'
                        : '暫時無法連線'}
                </span>
                {mp.authUser && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playCursor();
                        void mp.signOut();
                      }}
                      className="text-[#fda4af] hover:text-white underline underline-offset-4 cursor-pointer"
                    >
                      登出
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Dual-Transport Mode Switcher */}
      <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            sound.playCursor();
            mp.setTransport('p2p');
          }}
          className={`rounded-lg px-4 py-3.5 border text-left transition-all cursor-pointer flex items-start gap-3 ${
            mp.transport === 'p2p'
              ? 'bg-[#231d12] border-[#e0b354] shadow-[0_0_20px_rgba(224,179,84,0.16)]'
              : 'bg-[#131722] border-[#2c3447] hover:border-[#5e523a]'
          }`}
        >
          <Zap
            className={`w-5 h-5 shrink-0 mt-0.5 ${
              mp.transport === 'p2p' ? 'text-[#fde68a]' : 'text-[#94a3b8]'
            }`}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`font-display text-sm sm:text-base font-bold ${
                  mp.transport === 'p2p' ? 'text-[#fef08a]' : 'text-[#e2e8f0]'
                }`}
              >
                免登入掃碼直連（P2P）
              </span>
              {mp.transport === 'p2p' && (
                <span className="text-[11px] font-semibold text-[#34d399]">使用中</span>
              )}
            </div>
            <p className="text-xs text-[#a6a092] mt-1 leading-relaxed">
              完全免帳號登入，開房立即產生 4 碼房號與 QR Code，好友掃碼秒連同樂。
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playCursor();
            mp.setTransport('firebase');
          }}
          className={`rounded-lg px-4 py-3.5 border text-left transition-all cursor-pointer flex items-start gap-3 ${
            mp.transport === 'firebase'
              ? 'bg-[#142033] border-[#38bdf8] shadow-[0_0_20px_rgba(56,189,248,0.16)]'
              : 'bg-[#131722] border-[#2c3447] hover:border-[#3b5575]'
          }`}
        >
          <Cloud
            className={`w-5 h-5 shrink-0 mt-0.5 ${
              mp.transport === 'firebase' ? 'text-[#7dd3fc]' : 'text-[#94a3b8]'
            }`}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`font-display text-sm sm:text-base font-bold ${
                  mp.transport === 'firebase' ? 'text-[#bae6fd]' : 'text-[#e2e8f0]'
                }`}
              >
                雲端公開大廳（Firebase）
              </span>
              {mp.transport === 'firebase' && (
                <span className="text-[11px] font-semibold text-[#38bdf8]">使用中</span>
              )}
            </div>
            <p className="text-xs text-[#a6a092] mt-1 leading-relaxed">
              支援公開房間列表與嚴格防火牆／校園網路穿透，可選匿名或 Google 登入。
            </p>
          </div>
        </button>
      </div>

      {mp.transport === 'firebase' && mp.authReady && !mp.authUser && (
        <div className="mt-5 hd2d-panel hd2d-frame-gold rounded-xl px-6 py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#7dd3fc]">
              <Cloud className="w-4 h-4" />
              <span>Firebase 雲端即時多人連線</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#f3efe6]">
              選擇匿名或 Google 登入以進入雲端公開大廳
            </h2>
            <p className="text-xs sm:text-sm text-[#cbd5e1] leading-relaxed">
              若想完全免登入直接掃碼遊玩，也可點擊上方切換回「免登入掃碼直連（P2P）」模式。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={mp.signingIn}
              onClick={() => {
                sound.playCursor();
                void mp.signInAnonymous();
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-[#e0b354] text-[#11131a] text-sm font-bold hover:bg-[#f2ca70] disabled:opacity-55 shadow-[0_0_24px_rgba(224,179,84,0.28)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserCheck className="w-4 h-4" />
              {mp.signingIn ? '連線驗證中…' : '免帳號匿名進入'}
            </button>
            <button
              type="button"
              disabled={mp.signingIn}
              onClick={() => {
                sound.playCursor();
                void mp.signIn();
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md border border-[#e0b354]/65 bg-[#1e1a12] text-sm font-semibold text-[#fde68a] hover:bg-[#2a2417] disabled:opacity-55 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              Google 帳號登入
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                mp.setTransport('p2p');
              }}
              className="px-4 py-3 rounded-md border border-[#3a455e] bg-[#161c2c] text-xs font-semibold text-[#cbd5e1] hover:border-[#e0b354] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              改用免登入 P2P
            </button>
          </div>
        </div>
      )}

      {mp.transport === 'firebase' && mp.authUser && !mp.connected && mp.serverUnavailable && (
        <div className="mt-5 rounded-lg border border-[#e0b354]/55 bg-[#1b1812]/95 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <WifiOff className="w-5 h-5 text-[#e0b354] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-display text-sm font-bold text-[#fde68a]">
                雲端多人連線暫時無法使用
              </div>
              <p className="text-xs text-[#cbd5e1] leading-relaxed">
                可能是網路暫時中斷或雲端資料庫額度受限；你可以立即改用「免登入 P2P 直連」或重試連線。
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                mp.setTransport('p2p');
              }}
              className="px-3.5 py-2 rounded-md bg-[#e0b354] text-[#11131a] text-xs font-bold hover:bg-[#f2ca70] transition-colors cursor-pointer whitespace-nowrap"
            >
              改用免登入 P2P
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                mp.retryConnection();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#3a455e] bg-[#161c2c] text-xs font-semibold text-[#cbd5e1] hover:border-[#e0b354] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              重試連線
            </button>
          </div>
        </div>
      )}

      {mp.error && (
        <div className="mt-4 px-4 py-2.5 rounded-md bg-[#3b151e] border border-[#fb7185]/60 text-xs text-[#fecdd3] flex items-center justify-between gap-3">
          <span>{mp.error}</span>
          <button type="button" onClick={mp.clearError} className="underline cursor-pointer shrink-0">
            關閉
          </button>
        </div>
      )}

      {/* Mobile-First Party Fast-Track Bar: Instant 4-Digit Join OR One-Tap Create right above the fold */}
      <div className="mt-4 hd2d-panel hd2d-frame-gold rounded-xl p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const cleaned = joinCode.replace(/\D/g, '');
            if (cleaned.length < 4) return;
            sound.playCursor();
            mp.joinRoom(cleaned, createJob);
          }}
          className="md:col-span-7 flex items-center gap-2"
        >
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={4}
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="輸入 4 碼房號秒進"
            aria-label="輸入 4 位數字房號快速加入"
            className="flex-1 min-w-0 px-3.5 py-2.5 rounded-md bg-[#111520] border border-[#3e4963] font-mono tabular-nums text-base font-bold tracking-[0.26em] text-[#fef08a] placeholder:text-[#64748b] placeholder:tracking-normal placeholder:font-sans placeholder:text-xs focus:outline-none focus:border-[#e0b354]"
          />
          <button
            type="submit"
            disabled={!mp.connected || mp.p2pBusy || joinCode.replace(/\D/g, '').length < 4}
            className="shrink-0 px-4 sm:px-5 py-2.5 rounded-md bg-[#1e2a42] border border-[#e0b354]/75 text-xs sm:text-sm font-bold text-[#fef08a] hover:bg-[#2a3957] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            {mp.p2pBusy ? '連線中…' : '秒進房間'}
          </button>
        </form>

        <div className="md:col-span-5 flex items-center gap-2">
          <button
            type="button"
            disabled={!mp.connected || mp.p2pBusy}
            onClick={() => {
              sound.playBoost(1);
              mp.createRoom({
                mode: createMode,
                stageId: createStage,
                dictSettings: createDict,
                jobId: createJob,
              });
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-[#e0b354] text-[#11131a] font-black text-xs sm:text-sm hover:bg-[#f2ca70] disabled:opacity-45 shadow-[0_0_18px_rgba(224,179,84,0.28)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>
              {mp.p2pBusy
                ? '開房中…'
                : `一鍵開房（${createMode === 'coop' ? '合作' : '競技'}·${STAGES[createStage].name}）`}
            </span>
          </button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Create Room Panel */}
        <div className="lg:col-span-7 hd2d-panel rounded-lg p-5 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#e0b354]">建立新房間</h2>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                setCreateMode('coop');
              }}
              className={`py-2.5 px-3.5 rounded-md border text-left cursor-pointer transition-colors ${
                createMode === 'coop'
                  ? 'bg-[#2a2315] border-[#e0b354] text-[#fef08a]'
                  : 'bg-[#141824] border-[#2c3447] text-[#cbd5e1] hover:border-[#5e523a]'
              }`}
            >
              <div className="font-display text-sm font-bold">合作討伐</div>
              <div className="text-[11px] opacity-80 mt-0.5">2–4 人共戰首領</div>
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                setCreateMode('pvp');
              }}
              className={`py-2.5 px-3.5 rounded-md border text-left cursor-pointer transition-colors ${
                createMode === 'pvp'
                  ? 'bg-[#2a2315] border-[#e0b354] text-[#fef08a]'
                  : 'bg-[#141824] border-[#2c3447] text-[#cbd5e1] hover:border-[#5e523a]'
              }`}
            >
              <div className="font-display text-sm font-bold">競技對戰</div>
              <div className="text-[11px] opacity-80 mt-0.5">1v1 / 2v2 即時搶分</div>
            </button>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-2">
              <span className="text-xs font-semibold text-[#e0b354]">起始職業</span>
              <span className="text-[11px] text-[#94a3b8]">點圖示查看技能詳情</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {JOB_LIST.map((j) => {
                const active = createJob === j.id;
                return (
                  <div key={j.id} className="relative">
                    <Hd2dAvatarButton
                      accentHex={j.accentHex}
                      active={active}
                      onClick={() => {
                        sound.playCursor();
                        setCreateJob(j.id);
                      }}
                      className={`w-full py-2.5 px-2.5 pr-8 rounded-md border text-left transition-all ${
                        active
                          ? 'bg-[#241f14] text-[#fef08a]'
                          : 'bg-[#141824] border-[#2b3245] text-[#cbd5e1] hover:border-[#5e523a]'
                      }`}
                      contentClassName="flex items-center gap-2.5 w-full"
                    >
                      <div
                        className="relative shrink-0 transition-transform duration-200 group-hover:scale-110"
                        style={{
                          filter: active
                            ? `drop-shadow(0 0 8px ${j.accentHex}cc)`
                            : `drop-shadow(0 0 4px ${j.accentHex}44)`,
                        }}
                      >
                        <HeroPixelSprite jobId={j.id} size={36} facing="right" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold truncate">{j.name}</div>
                        <div
                          className="text-[11px] truncate mt-0.5"
                          style={{ color: j.accentHex }}
                        >
                          {JOB_CORE_TAGS[j.id]}
                        </div>
                      </div>
                    </Hd2dAvatarButton>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        sound.playCursor();
                        setInspectJobId(j.id);
                      }}
                      aria-label={`查看 ${j.name} 詳情`}
                      title={`查看 ${j.name} 詳情`}
                      className="absolute top-1.5 right-1.5 z-10 p-1 rounded bg-[#101420]/90 border border-[#3a4256] text-[#cbd5e1] hover:border-[#e0b354] hover:text-[#fef08a] transition-colors cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#e0b354] mb-2">
              {createMode === 'coop' ? '選擇冒險章節' : '選擇競技場場景'}
            </div>
            <AdventureChapterSelector
              stageId={createStage}
              onSelect={setCreateStage}
              partySize={2}
              mode={createMode}
              layout="grid"
            />
          </div>

          <div>
            <div className="text-xs text-[#b5ae9f] mb-1.5">啟用注音詞庫主題</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { key: 'general', label: '一般常用詞' },
                  { key: 'bible', label: '聖經詞語' },
                  { key: 'idiom', label: '四字成語' },
                ] as const
              ).map((d) => {
                const on = createDict[d.key];
                return (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => toggleCreateDict(d.key)}
                    className={`py-2 px-2 rounded border text-xs flex items-center justify-center gap-1 cursor-pointer ${
                      on
                        ? 'bg-[#1a2434] border-[#e0b354]/70 text-[#f3efe6]'
                        : 'bg-[#12151f] border-[#282f40] text-[#64748b]'
                    }`}
                  >
                    {on && <Check className="w-3 h-3 text-[#e0b354]" />}
                    <span>{d.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={!mp.connected || mp.p2pBusy}
            onClick={() => {
              sound.playBoost(1);
              mp.createRoom({
                mode: createMode,
                stageId: createStage,
                dictSettings: createDict,
                jobId: createJob,
              });
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-md bg-[#e0b354] text-[#11131a] font-bold text-sm hover:bg-[#f2ca70] disabled:opacity-45 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {mp.p2pBusy
              ? '建立房間連線中…'
              : mp.transport === 'p2p'
                ? '免登入建立房間並產生 QR Code'
                : '建立雲端公開房間並取得房號'}
          </button>
        </div>

        {/* Right: Join by Code + Live Public Room List / P2P Guide */}
        <div className="lg:col-span-5 space-y-5">
          {/* Direct Code Join */}
          <div className="hd2d-panel rounded-lg p-5">
            <h2 className="font-display text-lg font-bold text-[#e0b354] mb-3">
              輸入 4 位數字房號加入好友房間
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = joinCode.replace(/\D/g, '');
                if (!cleaned) return;
                sound.playCursor();
                mp.joinRoom(cleaned, createJob);
              }}
              className="flex flex-wrap sm:flex-nowrap gap-2.5"
            >
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="例如：4829"
                className="flex-1 px-4 py-2.5 rounded-md bg-[#121520] border border-[#3a4256] font-mono tabular-nums text-base tracking-[0.28em] text-[#f3efe6] placeholder:text-[#64748b] placeholder:tracking-normal focus:outline-none focus:border-[#e0b354]"
              />
              <button
                type="submit"
                disabled={!mp.connected || mp.p2pBusy || joinCode.replace(/\D/g, '').length < 4}
                className="px-6 py-2.5 rounded-md bg-[#232b3e] border border-[#e0b354]/60 text-sm font-semibold text-[#fef08a] hover:bg-[#2d364d] disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                {mp.p2pBusy ? '連線中…' : '加入房間'}
              </button>
            </form>
          </div>

          {/* Public Rooms (Firebase) OR P2P Quick Guide */}
          {mp.transport === 'p2p' ? (
            <div className="hd2d-panel rounded-lg p-5 space-y-4">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#e0b354]" />
                <h2 className="font-display text-lg font-bold text-[#f3efe6]">
                  P2P 掃碼直連說明
                </h2>
              </div>
              <div className="space-y-2.5 text-xs text-[#cbd5e1] leading-relaxed">
                <p>
                  1. 點擊左側「免登入建立房間」，系統會立即產生 <strong className="text-[#fde68a]">4 位數房號</strong> 與專屬 QR Code。
                </p>
                <p>
                  2. 好友直接用手機掃描 QR Code 或輸入房號即可秒連入房，全程不需註冊或登入帳號。
                </p>
                <p className="text-[#94a3b8]">
                  若在公司／校園嚴格防火牆下無法點對點直連，或想瀏覽公開房間列表，可一鍵切換到 Firebase 雲端公開大廳。
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playCursor();
                  mp.setTransport('firebase');
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md border border-[#38bdf8]/55 bg-[#122236] text-xs font-semibold text-[#bae6fd] hover:bg-[#19304d] transition-colors cursor-pointer"
              >
                <Cloud className="w-4 h-4" />
                切換至雲端公開大廳（Firebase）
              </button>
            </div>
          ) : (
            <div className="hd2d-panel rounded-lg p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#e0b354]" />
                  <h2 className="font-display text-lg font-bold text-[#f3efe6]">
                    公開房間大廳
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sound.playCursor();
                    mp.refreshRooms();
                  }}
                  className="inline-flex items-center gap-1 text-xs text-[#a6a092] hover:text-[#e0b354] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  重新整理
                </button>
              </div>

              {mp.publicRooms.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#8d96ab] border border-dashed border-[#2c3447] rounded-md">
                  目前尚無進行中的公開房間，立即在左側建立一個房間邀請夥伴或加入電腦開戰吧！
                </div>
              ) : (
                <div className="space-y-2.5">
                  {mp.publicRooms.map((r) => {
                    const totalSeats = r.playerCount + r.botCount;
                    const canJoin = r.status === 'lobby' && totalSeats < r.maxPlayers;
                    return (
                      <div
                        key={r.code}
                        className="rounded-md bg-[#131723] border border-[#2c3447] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-sm text-[#e0b354]">
                              #{r.code}
                            </span>
                            <span className="font-semibold text-sm text-[#f3efe6]">
                              {r.name}
                            </span>
                            <span className="text-xs text-[#94a3b8]">
                              · {r.mode === 'coop' ? '合作打怪' : '競技對戰'}
                            </span>
                          </div>
                          <div className="text-xs text-[#9ea6b8] mt-1">
                            {STAGES[r.stageId].name} · 人數 {totalSeats}/{r.maxPlayers}
                            {r.botCount > 0 ? `（含 ${r.botCount} 電腦）` : ''} ·{' '}
                            {[
                              r.dictSettings.general && '一般',
                              r.dictSettings.bible && '聖經',
                              r.dictSettings.idiom && '成語',
                            ]
                              .filter(Boolean)
                              .join('/')}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!canJoin}
                          onClick={() => {
                            sound.playCursor();
                            mp.joinRoom(r.code, createJob);
                          }}
                          className="px-4 py-1.5 rounded bg-[#e0b354] text-[#11131a] font-bold text-xs hover:bg-[#f2ca70] disabled:bg-[#252c3d] disabled:text-[#64748b] cursor-pointer whitespace-nowrap"
                        >
                          {r.status === 'battle' ? '戰鬥中' : totalSeats >= 4 ? '已滿員' : '加入'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {inspectJobId && (
        <JobDetailModal
          jobId={inspectJobId}
          mode={createMode}
          isSelected={createJob === inspectJobId}
          onSelect={setCreateJob}
          onClose={() => setInspectJobId(null)}
        />
      )}
    </div>
  );
}
