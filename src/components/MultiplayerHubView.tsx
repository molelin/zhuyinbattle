import { useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Maximize2,
  Palette,
  Plus,
  QrCode,
  RefreshCw,
  Swords,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { MultiplayerApi } from '../hooks/useMultiplayer.ts';
import {
  getPoolSkinTheme,
  getTitleDef,
  type PoolSkinId,
  type TravelerTitleId,
} from '../shared/achievements.ts';
import { JOB_LIST, JOBS, STAGES, getScaledBossPreview } from '../shared/jobs.ts';
import type { DictionarySettings, JobId, StageId } from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { AdventureChapterSelector } from './AdventureChapterSelector.tsx';
import { Hd2dAvatarButton } from './Hd2dAvatarButton.tsx';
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

function getJobPassiveForMode(jobId: JobId, mode: 'coop' | 'pvp'): string {
  if (mode === 'pvp' && jobId === 'warrior') {
    return '輸入 3 字以上長詞／成語／聖經時，額外追加 1 層破盾！';
  }
  if (mode === 'pvp' && jobId === 'thief') {
    return '輸入 3 字以上長詞／成語／聖經時，額外獲得 +1 能量！';
  }
  return JOBS[jobId].wordBonusSummary;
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

    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${room.code}`;

    const copyRoomCode = () => {
      navigator.clipboard?.writeText(room.code).catch(() => {});
      setCopied('code');
      setTimeout(() => setCopied(null), 1800);
    };

    const copyInviteLink = () => {
      navigator.clipboard?.writeText(shareUrl).catch(() => {});
      setCopied('link');
      setTimeout(() => setCopied(null), 1800);
    };

    const emptySlotCount = Math.max(0, 4 - room.slots.length);

    return (
      <div className="max-w-[1220px] mx-auto px-4 sm:px-6 py-7">
        {/* Room Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#e0b354]/25">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#f3efe6]">
                {room.name}
              </h1>
              <span className="text-xs font-semibold text-[#e0b354]">
                {room.mode === 'coop' ? '多人合作打怪（最多4人）' : '多人對戰競技場（1v1 / 2v2）'}
              </span>
            </div>
            <p className="text-xs text-[#a6a092] mt-1">
              讓好友掃描右側 QR Code 或輸入 4 位數字房號即可跨裝置直接加入，房主也可加入電腦補齊陣容。
            </p>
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

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={copyRoomCode}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#1f1b13] border border-[#e0b354] text-[#fde68a] font-mono tabular-nums font-bold text-base tracking-[0.22em] hover:bg-[#2c2518] transition-colors cursor-pointer whitespace-nowrap"
              title="點擊複製 4 位數房號"
            >
              <span>{room.code}</span>
              <Copy className="w-4 h-4" />
              {copied === 'code' && (
                <span className="text-xs font-sans tracking-normal text-[#34d399]">已複製</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                setShowQrModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#182133] border border-[#e0b354]/55 text-xs font-semibold text-[#fde68a] hover:bg-[#22304a] transition-colors cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-4 h-4" />
              掃碼加入
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                mp.leaveRoom();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#5c2c34] text-xs text-[#fda4af] hover:bg-[#3b151e] transition-colors cursor-pointer whitespace-nowrap"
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
                  <h3 className="font-display text-base font-bold text-[#e0b354]">
                    {room.mode === 'pvp'
                      ? '選擇我的職業（同隊不可重複 · 敵我可重複）'
                      : '選擇我的職業（同隊職業不可重複）'}
                  </h3>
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
                        加入紅隊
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
                        加入藍隊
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
                      <Hd2dAvatarButton
                        key={job.id}
                        accentHex={job.accentHex}
                        active={active}
                        disabled={isTaken}
                        title={
                          takenByTeammate
                            ? `「${takenByTeammate.name}」已選擇 ${job.name}（同隊不可重複）`
                            : `${job.name} · ${job.title}`
                        }
                        onClick={() => {
                          if (isTaken) return;
                          sound.playCursor();
                          mp.selectJob(job.id);
                        }}
                        className={`text-left p-2.5 rounded-md border transition-all ${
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
                            <div className="text-[10px] text-[#f59e0b] truncate">
                              隊友已選 · {takenByTeammate.name}
                            </div>
                          ) : (
                            <div className="text-[10px] text-[#9ea6b8] truncate">{job.title}</div>
                          )}
                        </div>
                      </Hd2dAvatarButton>
                    );
                  })}
                </div>

                {/* Selected Job Stats & Passive Preview Strip (matches Solo Setup detail parity) */}
                {(() => {
                  const selectedJob = JOBS[mySlot.jobId];
                  const displayedHp =
                    room.mode === 'pvp' ? Math.round(selectedJob.maxHp * 3.2) : selectedJob.maxHp;
                  return (
                    <div
                      className="mt-3 px-3.5 py-2.5 rounded-md bg-[#111522] border"
                      style={{ borderColor: `${selectedJob.accentHex}55` }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-display font-bold text-[#f3efe6]">
                          {selectedJob.name} ·{' '}
                          <span style={{ color: selectedJob.accentHex }}>{selectedJob.title}</span>
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[#94a3b8]">
                          HP {displayedHp} · 攻 {selectedJob.atk}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#cbd5e1] leading-snug">
                        {selectedJob.roleSummary}
                      </p>
                      <p className="mt-1 text-[11px] text-[#34d399] leading-snug">
                        被動：{getJobPassiveForMode(selectedJob.id, room.mode)}
                      </p>
                    </div>
                  );
                })()}
              </div>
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
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#e0b354]/50 bg-[#1e1a12] text-[11px] font-semibold text-[#fde68a] hover:bg-[#2a2417] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Link2 className="w-3 h-3" />
                      {copied === 'link' ? '已複製連結' : '複製連結'}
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
                      放大
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="font-display text-base font-bold text-[#e0b354] mb-2">
                  {room.mode === 'coop' ? '選擇冒險章節' : '戰鬥模式與場景'}
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {(['coop', 'pvp'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={!isHost}
                      onClick={() => mp.updateSettings({ mode: m })}
                      className={`py-2 px-3 rounded border text-xs font-semibold transition-colors cursor-pointer disabled:cursor-default ${
                        room.mode === m
                          ? 'bg-[#2a2315] border-[#e0b354] text-[#fef08a]'
                          : 'bg-[#131722] border-[#2c3447] text-[#94a3b8]'
                      }`}
                    >
                      {m === 'coop' ? '合作打怪 Co-op' : '玩家對戰 PvP'}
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

                {/* Live Party-Size Boss Scaling Preview (Co-op only; matches AdventureChapterSelector minimum 2-player scaling) */}
                {room.mode === 'coop' && (() => {
                  const effectivePartySize = Math.max(2, room.slots.length);
                  const preview = getScaledBossPreview(room.stageId, effectivePartySize);
                  return (
                    <div className="mt-3 rounded-md bg-[#111522] border border-[#e0b354]/35 p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#e0b354]">
                          首領強度：{preview.scaling.tierLabel}（{effectivePartySize} 人
                          {room.slots.length < 2 ? '起' : ''}）
                        </span>
                        <span className="font-mono text-[11px] text-[#fb7185] font-semibold">
                          HP ×{preview.scaling.hpMultiplier.toFixed(2)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-[#cbd5e1]">
                        <div>血量：{preview.maxHp.toLocaleString()}</div>
                        <div>攻擊：{preview.atk}（×{preview.scaling.atkMultiplier.toFixed(2)}）</div>
                        <div>護盾：{preview.phase1Shields} → 二階 {preview.phase2Shields}</div>
                        <div>攻速：每 {preview.phase1AttackIntervalSec}s</div>
                        <div className="col-span-2 text-[#fde68a]">
                          破防定身窗口：{(preview.scaling.breakDurationMs / 1000).toFixed(1)} 秒
                        </div>
                      </div>
                      <p className="text-[11px] text-[#9ea6b8] leading-snug pt-0.5">
                        {preview.scaling.summary}
                      </p>
                    </div>
                  );
                })()}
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

            <div>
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
              <p className="text-[11px] text-[#94a3b8] text-center mt-2">
                進入戰鬥後，每位玩家只會看到自己的專屬注音卡池。
              </p>
            </div>
          </div>
        </div>

        {/* Enlarged Scannable QR Code Modal for Multi-Device Table Play */}
        {showQrModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            onClick={() => setShowQrModal(false)}
          >
            <div
              className="hd2d-panel rounded-xl p-6 max-w-sm w-full text-center space-y-4 border-[#e0b354]/70"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#e0b354]">
                  掃描 QR Code 加入房間
                </h3>
                <button
                  type="button"
                  onClick={() => setShowQrModal(false)}
                  aria-label="關閉 QR Code 視窗"
                  className="p-1.5 rounded border border-[#3b4459] text-[#cbd5e1] hover:text-white hover:border-[#e0b354] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="inline-flex p-4 rounded-lg bg-white shadow-[0_0_28px_rgba(224,179,84,0.35)]">
                <QRCodeSVG
                  value={shareUrl}
                  size={220}
                  bgColor="#ffffff"
                  fgColor="#11131a"
                  level="M"
                  includeMargin
                />
              </div>

              <div>
                <div className="text-xs text-[#a6a092]">4 位數字房號</div>
                <div className="font-mono tabular-nums text-4xl font-black tracking-[0.28em] text-[#fde68a] mt-1">
                  {room.code}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={copyRoomCode}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-md bg-[#1f1b13] border border-[#e0b354]/70 text-xs font-bold text-[#fde68a] hover:bg-[#2c2518] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copied === 'code' ? '已複製房號' : '複製房號'}
                </button>
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-md bg-[#e0b354] text-[#11131a] text-xs font-bold hover:bg-[#f2ca70] cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  {copied === 'link' ? '已複製連結' : '複製邀請連結'}
                </button>
              </div>
            </div>
          </div>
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
            返回旅人起點
          </button>
          <h1 className="font-display text-3xl font-bold text-[#f3efe6]">
            多人連線酒館（2–4 人合作與對戰）
          </h1>
          <p className="text-sm text-[#b5ae9f] mt-1">
            建立房間邀請最多 4 位好友連線冒險或競技對決，也可隨時加入電腦夥伴補齊陣容。
          </p>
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
          <div className="text-[11px] text-[#94a3b8]">
            連線伺服器：{mp.connected ? '已連線' : '連線中…'}
          </div>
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

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Create Room Panel */}
        <div className="lg:col-span-7 hd2d-panel rounded-lg p-5 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#e0b354]">建立新房間</h2>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCreateMode('coop')}
              className={`py-2.5 px-3 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
                createMode === 'coop'
                  ? 'bg-[#2a2315] border-[#e0b354] text-[#fef08a]'
                  : 'bg-[#141824] border-[#2c3447] text-[#94a3b8]'
              }`}
            >
              多人合作打怪（2–4人）
            </button>
            <button
              type="button"
              onClick={() => setCreateMode('pvp')}
              className={`py-2.5 px-3 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
                createMode === 'pvp'
                  ? 'bg-[#2a2315] border-[#e0b354] text-[#fef08a]'
                  : 'bg-[#141824] border-[#2c3447] text-[#94a3b8]'
              }`}
            >
              多人競技對戰（1v1 / 2v2）
            </button>
          </div>

          <div>
            <div className="text-xs text-[#b5ae9f] mb-1.5">起始職業</div>
            <div className="grid grid-cols-3 gap-2">
              {JOB_LIST.map((j) => {
                const active = createJob === j.id;
                return (
                  <Hd2dAvatarButton
                    key={j.id}
                    accentHex={j.accentHex}
                    active={active}
                    onClick={() => {
                      sound.playCursor();
                      setCreateJob(j.id);
                    }}
                    className={`py-2 px-2 rounded-md border text-xs font-medium transition-all ${
                      active
                        ? 'bg-[#241f14] text-[#fef08a]'
                        : 'bg-[#141824] border-[#2b3245] text-[#cbd5e1] hover:border-[#5e523a]'
                    }`}
                    contentClassName="flex flex-col items-center justify-center gap-1 w-full"
                  >
                    <div
                      className="relative transition-transform duration-200 group-hover:scale-110"
                      style={{
                        filter: active
                          ? `drop-shadow(0 0 8px ${j.accentHex}cc)`
                          : `drop-shadow(0 0 4px ${j.accentHex}44)`,
                      }}
                    >
                      <HeroPixelSprite jobId={j.id} size={34} facing="right" />
                    </div>
                    <span className="font-bold">{j.name}</span>
                  </Hd2dAvatarButton>
                );
              })}
            </div>
            {/* Selected Job Stats & Passive Preview Strip */}
            {(() => {
              const selectedJob = JOBS[createJob];
              const displayedHp =
                createMode === 'pvp' ? Math.round(selectedJob.maxHp * 3.2) : selectedJob.maxHp;
              return (
                <div
                  className="mt-2.5 px-3 py-2 rounded-md bg-[#111522] border"
                  style={{ borderColor: `${selectedJob.accentHex}55` }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-display font-bold text-[#f3efe6]">
                      {selectedJob.name} ·{' '}
                      <span style={{ color: selectedJob.accentHex }}>{selectedJob.title}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#94a3b8]">
                      HP {displayedHp} · 攻 {selectedJob.atk}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#cbd5e1] leading-snug">
                    {selectedJob.roleSummary}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#34d399] leading-snug">
                    被動：{getJobPassiveForMode(selectedJob.id, createMode)}
                  </p>
                </div>
              );
            })()}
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
            disabled={!mp.connected}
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
            建立房間並取得房號
          </button>
        </div>

        {/* Right: Join by Code + Live Public Room List */}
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
                disabled={!mp.connected || joinCode.replace(/\D/g, '').length < 4}
                className="px-6 py-2.5 rounded-md bg-[#232b3e] border border-[#e0b354]/60 text-sm font-semibold text-[#fef08a] hover:bg-[#2d364d] disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                加入房間
              </button>
            </form>
          </div>

          {/* Live Public Rooms */}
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
        </div>
      </div>
    </div>
  );
}
