import { useMemo, useState } from 'react';
import { Award, Check, Eye, Lock, Palette, Send, Trophy, X } from 'lucide-react';
import type { AchievementsApi } from '../hooks/useAchievements.ts';
import {
  ACHIEVEMENTS,
  CATEGORY_LABELS,
  RARITY_META,
  TRAVELER_TITLES,
  TRAVELER_TITLE_LIST,
  ZHUYIN_POOL_SKINS,
  ZHUYIN_POOL_SKIN_LIST,
  getPoolSkinTheme,
  getTitleDef,
  type AchievementCategory,
  type PoolSkinId,
} from '../shared/achievements.ts';
import { sound } from '../utils/sound.ts';
import { isAbyssUnlocked, loadRescuedLambs } from '../utils/storage.ts';

export type AchievementsTab = 'achievements' | 'titles' | 'skins';

interface AchievementsModalProps {
  achievements: AchievementsApi;
  nickname: string;
  initialTab?: AchievementsTab;
  onClose: () => void;
}

const PREVIEW_INITIALS = ['ㄅ', 'ㄆ', 'ㄇ', 'ㄈ', 'ㄉ', 'ㄊ'];
const PREVIEW_MEDIALS = ['ㄧ', 'ㄨ'];
const PREVIEW_FINALS = ['ㄚ', 'ㄛ', 'ㄞ', 'ㄠ', 'ㄥ'];

export function AchievementsModal({
  achievements,
  nickname,
  initialTab = 'achievements',
  onClose,
}: AchievementsModalProps) {
  const [tab, setTab] = useState<AchievementsTab>(initialTab);
  const [categoryFilter, setCategoryFilter] = useState<'all' | AchievementCategory>('all');
  const [previewSkinId, setPreviewSkinId] = useState<PoolSkinId>(
    achievements.profile.equippedPoolSkinId,
  );

  const { profile, unlockedTitleIds, unlockedSkinIds, equipTitle, equipPoolSkin } = achievements;
  const unlockedAchSet = useMemo(() => new Set(profile.unlockedIds), [profile.unlockedIds]);
  const abyssRevealed = useMemo(
    () =>
      isAbyssUnlocked(loadRescuedLambs()) ||
      unlockedAchSet.has('clear_abyss') ||
      profile.stats.clearedStages.includes('babel_abyss'),
    [unlockedAchSet, profile.stats.clearedStages],
  );

  const visibleAchievements = useMemo(
    () =>
      abyssRevealed ? ACHIEVEMENTS : ACHIEVEMENTS.filter((a) => a.id !== 'clear_abyss'),
    [abyssRevealed],
  );
  const visibleTitles = useMemo(
    () =>
      abyssRevealed
        ? TRAVELER_TITLE_LIST
        : TRAVELER_TITLE_LIST.filter((t) => t.id !== 'abyss_breaker'),
    [abyssRevealed],
  );
  const visibleSkins = useMemo(
    () =>
      abyssRevealed
        ? ZHUYIN_POOL_SKIN_LIST
        : ZHUYIN_POOL_SKIN_LIST.filter((s) => s.id !== 'babel_abyss'),
    [abyssRevealed],
  );

  const equippedTitle = getTitleDef(profile.equippedTitleId);
  const previewSkin = getPoolSkinTheme(previewSkinId);
  const previewSkinUnlocked = unlockedSkinIds.has(previewSkinId);
  const previewSkinEquipped = profile.equippedPoolSkinId === previewSkinId;

  const filteredAchievements = useMemo(() => {
    const list =
      categoryFilter === 'all'
        ? visibleAchievements
        : visibleAchievements.filter((a) => a.category === categoryFilter);
    return list;
  }, [categoryFilter, visibleAchievements]);

  const unlockedCount = visibleAchievements.filter((a) => unlockedAchSet.has(a.id)).length;
  const totalCount = visibleAchievements.length;
  const completionPct = Math.round((unlockedCount / Math.max(1, totalCount)) * 100);
  const visibleUnlockedTitles = visibleTitles.filter((t) => unlockedTitleIds.has(t.id)).length;
  const visibleUnlockedSkins = visibleSkins.filter((s) => unlockedSkinIds.has(s.id)).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/78 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="hd2d-panel hd2d-frame-gold rounded-xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-5 py-4 border-b border-[#e0b354]/25 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div>
            <div className="flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-[#e0b354] shrink-0" />
              <h2 className="font-display text-xl sm:text-2xl font-black text-[#f3efe6]">
                冒險成就與收藏館
              </h2>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#a6a092] font-mono tabular-nums">
              <span>
                已達成 <strong className="text-[#fde047]">{unlockedCount}/{totalCount}</strong> 項成就（{completionPct}%）
              </span>
              <span aria-hidden="true">·</span>
              <span>
                稀有頭銜 <strong className="text-[#f3efe6]">{visibleUnlockedTitles}/{visibleTitles.length}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                卡池外觀 <strong className="text-[#f3efe6]">{visibleUnlockedSkins}/{visibleSkins.length}</strong>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Segmented Tab Switcher */}
            <div className="flex items-center gap-1 p-1 rounded-md bg-[#0f131f] border border-[#2d354a]">
              {(
                [
                  { id: 'achievements', label: '冒險成就', icon: Trophy },
                  { id: 'titles', label: '旅人頭銜', icon: Award },
                  { id: 'skins', label: '卡池外觀', icon: Palette },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      sound.playCursor();
                      setTab(t.id);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#e0b354] text-[#11131a]'
                        : 'text-[#cbd5e1] hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="關閉冒險成就視窗"
              className="p-2 rounded-md border border-[#3a435a] text-[#cbd5e1] hover:border-[#e0b354] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* ==================== TAB 1: ACHIEVEMENTS ==================== */}
          {tab === 'achievements' && (
            <>
              {/* Lifetime Adventure Stats Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-[#101421] border border-[#2a3247] rounded-lg p-3.5 font-mono tabular-nums">
                <div>
                  <div className="text-[11px] text-[#94a3b8] font-sans">累計詠唱詞彙</div>
                  <div className="text-lg font-bold text-[#f3efe6] mt-0.5">
                    {profile.stats.totalWords}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#94a3b8] font-sans">聖經／成語詞</div>
                  <div className="text-lg font-bold text-[#fde047] mt-0.5">
                    {profile.stats.bibleWords} / {profile.stats.idiomWords}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#94a3b8] font-sans">弱點／BREAK</div>
                  <div className="text-lg font-bold text-[#38bdf8] mt-0.5">
                    {profile.stats.weaknessHits} / {profile.stats.totalBreaks}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#94a3b8] font-sans">已征服章節</div>
                  <div className="text-lg font-bold text-[#34d399] mt-0.5">
                    {profile.stats.clearedStages.length} / {abyssRevealed ? 4 : 3}
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <div className="text-[11px] text-[#94a3b8] font-sans">最快討伐紀錄</div>
                  <div className="text-lg font-bold text-[#fb923c] mt-0.5">
                    {profile.stats.fastestBossClearSec !== null
                      ? `${profile.stats.fastestBossClearSec}s`
                      : '尚未紀錄'}
                  </div>
                </div>
              </div>

              {/* Category Filters */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: '全部成就' },
                    { id: 'combat', label: CATEGORY_LABELS.combat },
                    { id: 'lexicon', label: CATEGORY_LABELS.lexicon },
                    { id: 'mastery', label: CATEGORY_LABELS.mastery },
                    { id: 'expedition', label: CATEGORY_LABELS.expedition },
                  ] as const
                ).map((cat) => {
                  const active = categoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        sound.playCursor();
                        setCategoryFilter(cat.id);
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#262014] border-[#e0b354] text-[#fef08a]'
                          : 'bg-[#121623] border-[#293145] text-[#9ea8bf] hover:text-white'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              {/* Achievements 2-Column Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredAchievements.map((ach) => {
                  const unlocked = unlockedAchSet.has(ach.id);
                  const rawProgress = ach.getProgress(profile.stats);
                  const clamped = Math.min(ach.target, rawProgress);
                  const pct = Math.min(100, Math.round((clamped / ach.target) * 100));
                  const rarity = RARITY_META[ach.rarity];
                  const rewardTitle = ach.rewardTitleId ? TRAVELER_TITLES[ach.rewardTitleId] : null;
                  const rewardSkin = ach.rewardSkinId ? ZHUYIN_POOL_SKINS[ach.rewardSkinId] : null;
                  const isTitleEquipped =
                    rewardTitle && profile.equippedTitleId === rewardTitle.id;
                  const isSkinEquipped =
                    rewardSkin && profile.equippedPoolSkinId === rewardSkin.id;

                  return (
                    <div
                      key={ach.id}
                      className={`rounded-lg p-4 border flex flex-col justify-between gap-3 transition-colors ${
                        unlocked
                          ? 'bg-[#1b1914] border-[#e0b354]/60'
                          : 'bg-[#121623] border-[#262f43]'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-[11px] text-[#94a3b8]">
                              <span>{CATEGORY_LABELS[ach.category]}</span>
                              <span aria-hidden="true">·</span>
                              <span className={`font-semibold ${rarity.textClass}`}>
                                {rarity.label}
                              </span>
                            </div>
                            <h3 className="font-display text-base font-bold text-[#f3efe6] mt-0.5">
                              {ach.title}
                            </h3>
                          </div>

                          <div
                            className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                              unlocked ? 'text-[#34d399]' : 'text-[#64748b]'
                            }`}
                          >
                            {unlocked ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>已達成</span>
                              </>
                            ) : (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                <span>未解鎖</span>
                              </>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-[#b5ae9f] mt-1.5 leading-relaxed">
                          {ach.description}
                        </p>

                        {/* Progress Bar */}
                        <div className="mt-3 flex items-center gap-2.5">
                          <div className="flex-1 h-2 rounded-full bg-[#090c14] border border-[#242c3f] overflow-hidden">
                            <div
                              className="h-full transition-all duration-300"
                              style={{
                                width: `${unlocked ? 100 : pct}%`,
                                backgroundColor: unlocked ? '#34d399' : rarity.accentHex,
                              }}
                            />
                          </div>
                          <span className="font-mono tabular-nums text-[11px] text-[#cbd5e1] shrink-0">
                            {unlocked ? ach.target : clamped}/{ach.target} {ach.unit}
                          </span>
                        </div>
                      </div>

                      {/* Rewards Row */}
                      <div className="pt-2.5 border-t border-[#283044] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="space-y-0.5 min-w-0">
                          {rewardTitle && (
                            <div className="flex items-center gap-1.5 text-[#cbd5e1]">
                              <Award
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: rewardTitle.colorHex }}
                              />
                              <span className="truncate">
                                頭銜：
                                <strong style={{ color: rewardTitle.colorHex }}>
                                  《{rewardTitle.name}》
                                </strong>
                              </span>
                            </div>
                          )}
                          {rewardSkin && (
                            <div className="flex items-center gap-1.5 text-[#cbd5e1]">
                              <Palette
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: rewardSkin.accentHex }}
                              />
                              <span className="truncate">
                                卡池外觀：
                                <strong style={{ color: rewardSkin.accentHex }}>
                                  {rewardSkin.name}
                                </strong>
                              </span>
                            </div>
                          )}
                        </div>

                        {unlocked && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {rewardTitle && (
                              <button
                                type="button"
                                disabled={Boolean(isTitleEquipped)}
                                onClick={() => equipTitle(rewardTitle.id)}
                                className={`px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer disabled:cursor-default ${
                                  isTitleEquipped
                                    ? 'border-[#34d399]/60 text-[#6ee7b7] bg-[#0e261f]'
                                    : 'border-[#e0b354]/60 text-[#fef08a] bg-[#241e12] hover:bg-[#332a18]'
                                }`}
                              >
                                {isTitleEquipped ? '頭銜裝備中' : '裝備頭銜'}
                              </button>
                            )}
                            {rewardSkin && (
                              <button
                                type="button"
                                disabled={Boolean(isSkinEquipped)}
                                onClick={() => {
                                  equipPoolSkin(rewardSkin.id);
                                  setPreviewSkinId(rewardSkin.id);
                                }}
                                className={`px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer disabled:cursor-default ${
                                  isSkinEquipped
                                    ? 'border-[#34d399]/60 text-[#6ee7b7] bg-[#0e261f]'
                                    : 'border-[#38bdf8]/60 text-[#bae6fd] bg-[#132234] hover:bg-[#1a304a]'
                                }`}
                              >
                                {isSkinEquipped ? '外觀套用中' : '套用外觀'}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ==================== TAB 2: RARE TRAVELER TITLES ==================== */}
          {tab === 'titles' && (
            <>
              {/* Equipped Nameplate Live Preview */}
              <div className="rounded-lg bg-[#101421] border border-[#e0b354]/35 p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-[#94a3b8]">目前佩戴旅人頭銜預覽（同步顯示於單人與多人戰場）</div>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
                    <span
                      className="font-display text-lg font-black tracking-wide"
                      style={{
                        color: equippedTitle.colorHex,
                        textShadow: `0 0 14px ${equippedTitle.glowHex}`,
                      }}
                    >
                      《{equippedTitle.name}》
                    </span>
                    <span className="font-display text-xl font-bold text-[#f3efe6]">
                      {nickname.trim() || '旅人'}
                    </span>
                  </div>
                  <p className="text-xs text-[#a6a092] mt-1">{equippedTitle.description}</p>
                </div>

                <div className="text-right text-xs font-mono tabular-nums text-[#cbd5e1]">
                  <div>已收藏 {visibleUnlockedTitles} / {visibleTitles.length}</div>
                  <div className={`mt-0.5 font-sans font-semibold ${RARITY_META[equippedTitle.rarity].textClass}`}>
                    品階：{RARITY_META[equippedTitle.rarity].label}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {visibleTitles.map((title) => {
                  const unlocked = unlockedTitleIds.has(title.id);
                  const equipped = profile.equippedTitleId === title.id;
                  const rarity = RARITY_META[title.rarity];

                  return (
                    <div
                      key={title.id}
                      className={`rounded-lg p-4 border flex flex-col justify-between gap-3 transition-colors ${
                        equipped
                          ? 'bg-[#211c13] border-[#e0b354]'
                          : unlocked
                            ? 'bg-[#141926] border-[#313b54]'
                            : 'bg-[#10131d] border-[#22293b] opacity-80'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className={`font-semibold ${rarity.textClass}`}>
                            {rarity.label}頭銜
                          </span>
                          <span className={unlocked ? 'text-[#34d399]' : 'text-[#64748b]'}>
                            {equipped ? '佩戴中' : unlocked ? '已解鎖' : '未解鎖'}
                          </span>
                        </div>
                        <div
                          className="font-display text-lg font-black mt-1 tracking-wide"
                          style={{
                            color: unlocked ? title.colorHex : '#64748b',
                            textShadow: unlocked ? `0 0 12px ${title.glowHex}` : undefined,
                          }}
                        >
                          《{title.name}》
                        </div>
                        <p className="text-xs text-[#a6a092] mt-1.5 leading-relaxed">
                          {title.description}
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-[#252d40] flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#94a3b8] truncate">
                          {title.unlockHint}
                        </span>
                        {unlocked ? (
                          <button
                            type="button"
                            disabled={equipped}
                            onClick={() => equipTitle(title.id)}
                            className={`px-3 py-1 rounded text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:cursor-default ${
                              equipped
                                ? 'bg-[#14332a] text-[#a7f3d0] border border-[#10b981]/60'
                                : 'bg-[#e0b354] text-[#11131a] hover:bg-[#f2ca70]'
                            }`}
                          >
                            {equipped ? '使用中' : '裝備'}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#64748b] shrink-0">
                            <Lock className="w-3 h-3" />
                            鎖定
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ==================== TAB 3: SPECIAL ZHUYIN POOL SKINS ==================== */}
          {tab === 'skins' && (
            <>
              {/* Live Interactive HD-2D Pool Skin Preview */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-[#cbd5e1]">
                    <Eye className="w-4 h-4 text-[#e0b354]" />
                    <span>
                      即時卡池外觀預覽：
                      <strong className="font-display text-sm ml-1" style={{ color: previewSkin.accentHex }}>
                        {previewSkin.name}
                      </strong>
                    </span>
                    <span aria-hidden="true" className="text-[#475569]">·</span>
                    <span className={RARITY_META[previewSkin.rarity].textClass}>
                      {RARITY_META[previewSkin.rarity].label}外觀
                    </span>
                  </div>

                  {previewSkinUnlocked ? (
                    <button
                      type="button"
                      disabled={previewSkinEquipped}
                      onClick={() => equipPoolSkin(previewSkin.id)}
                      className={`px-4 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer disabled:cursor-default ${
                        previewSkinEquipped
                          ? 'bg-[#14332a] border border-[#10b981]/65 text-[#a7f3d0]'
                          : 'bg-[#e0b354] text-[#11131a] hover:bg-[#f2ca70]'
                      }`}
                    >
                      {previewSkinEquipped ? '目前已套用此卡池外觀' : '立即套用此外觀'}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#fbbf24]">
                      <Lock className="w-3.5 h-3.5" />
                      {previewSkin.unlockHint}
                    </span>
                  )}
                </div>

                {/* Real Rendered Sample of the Zhuyin Pool Panel */}
                <div className={`${previewSkin.panelClass} rounded-lg p-4 space-y-3 transition-all duration-300`}>
                  <div className={`flex flex-wrap items-center justify-between gap-2 pb-2 border-b ${previewSkin.headerBorderClass}`}>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`font-display text-sm font-bold ${previewSkin.headerTitleClass}`}>
                        專屬注音卡池
                      </span>
                      <span aria-hidden="true" className="text-[#475569]">·</span>
                      <span style={{ color: previewSkin.accentHex }}>{previewSkin.name}</span>
                      <span aria-hidden="true" className="text-[#475569]">·</span>
                      <span className="font-mono tabular-nums text-[#cbd5e1]">13/37 音</span>
                    </div>
                    <span className="text-[11px] text-[#94a3b8]">戰鬥實機視覺預覽</span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className={`text-[11px] font-semibold w-9 shrink-0 ${previewSkin.rowLabelClass}`}>
                        聲母
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {PREVIEW_INITIALS.map((sym, idx) => (
                          <span
                            key={sym}
                            className={`inline-flex items-center justify-center min-w-[2.05rem] h-8 px-1.5 rounded border font-bold text-sm select-none ${
                              idx === 0
                                ? 'bg-[#059669]/35 border-[#34d399] text-[#ecfdf5] shadow-[0_0_14px_rgba(52,211,153,0.7)] ring-2 ring-[#34d399]/75'
                                : previewSkin.initialTileClass
                            }`}
                          >
                            {sym}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`text-[11px] font-semibold w-9 shrink-0 ${previewSkin.rowLabelClass}`}>
                        介音
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {PREVIEW_MEDIALS.map((sym) => (
                          <span
                            key={sym}
                            className={`inline-flex items-center justify-center min-w-[2.05rem] h-8 px-1.5 rounded border font-bold text-sm select-none ${previewSkin.medialTileClass}`}
                          >
                            {sym}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`text-[11px] font-semibold w-9 shrink-0 ${previewSkin.rowLabelClass}`}>
                        韻母
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {PREVIEW_FINALS.map((sym, idx) => (
                          <span
                            key={sym}
                            className={`relative inline-flex items-center justify-center min-w-[2.05rem] h-8 px-1.5 rounded border font-bold text-sm select-none ${
                              idx === 2
                                ? 'bg-[#362c14] border-[#fde047] text-[#fef08a] shadow-[0_0_12px_rgba(250,204,21,0.5)]'
                                : previewSkin.finalTileClass
                            }`}
                          >
                            {sym}
                            {idx === 2 && (
                              <span className="absolute -top-2 -right-1.5 px-1 rounded bg-[#facc15] text-[#11131a] text-[9px] font-black leading-tight">
                                NEW
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <div
                      className={`flex-1 px-3 py-2 rounded-md border text-xs text-[#94a3b8] ${previewSkin.inputClass}`}
                    >
                      連續輸入繁中詞語、聖經詞或成語，即時集能破盾…
                    </div>
                    <div
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md font-bold text-xs whitespace-nowrap shrink-0 ${previewSkin.submitBtnClass}`}
                    >
                      <Send className="w-3.5 h-3.5" />
                      送出集能
                    </div>
                  </div>
                </div>
              </div>

              {/* Skin Collection Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {visibleSkins.map((skin) => {
                  const unlocked = unlockedSkinIds.has(skin.id);
                  const equipped = profile.equippedPoolSkinId === skin.id;
                  const inspecting = previewSkinId === skin.id;
                  const rarity = RARITY_META[skin.rarity];

                  return (
                    <button
                      key={skin.id}
                      type="button"
                      onClick={() => {
                        sound.playCursor();
                        setPreviewSkinId(skin.id);
                      }}
                      className={`text-left rounded-lg p-3.5 border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                        inspecting
                          ? 'bg-[#1c1a16] border-[#e0b354] shadow-[0_0_18px_rgba(224,179,84,0.2)]'
                          : 'bg-[#121623] border-[#283146] hover:border-[#5e523a]'
                      }`}
                    >
                      <div>
                        {/* Visual Theme Swatch Strip */}
                        <div
                          className="h-12 rounded-md border border-white/10 mb-3 flex items-center justify-between px-3"
                          style={{ background: skin.swatchGradient }}
                        >
                          <div className="flex items-center gap-1">
                            <span className={`px-1.5 py-0.5 rounded border text-xs font-bold ${skin.initialTileClass}`}>
                              ㄅ
                            </span>
                            <span className={`px-1.5 py-0.5 rounded border text-xs font-bold ${skin.medialTileClass}`}>
                              ㄧ
                            </span>
                            <span className={`px-1.5 py-0.5 rounded border text-xs font-bold ${skin.finalTileClass}`}>
                              ㄚ
                            </span>
                          </div>
                          <span
                            className="text-[11px] font-bold"
                            style={{ color: skin.accentHex }}
                          >
                            {rarity.label}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-[#f3efe6]">
                            {skin.name}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              equipped
                                ? 'text-[#34d399]'
                                : unlocked
                                  ? 'text-[#cbd5e1]'
                                  : 'text-[#64748b]'
                            }`}
                          >
                            {equipped ? '套用中' : unlocked ? '已解鎖' : '未解鎖'}
                          </span>
                        </div>
                        <p className="text-xs text-[#9ea6b8] mt-1">{skin.subtitle}</p>
                      </div>

                      <div className="pt-2 border-t border-[#252d40] flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#94a3b8] truncate">{skin.unlockHint}</span>
                        {unlocked && !equipped && (
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              equipPoolSkin(skin.id);
                              setPreviewSkinId(skin.id);
                            }}
                            className="px-2.5 py-1 rounded bg-[#e0b354] text-[#11131a] font-bold hover:bg-[#f2ca70] shrink-0"
                          >
                            套用
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
