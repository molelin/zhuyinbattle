import { Award, Palette, Trophy, X } from 'lucide-react';
import type { AchievementToastItem } from '../hooks/useAchievements.ts';
import {
  RARITY_META,
  TRAVELER_TITLES,
  ZHUYIN_POOL_SKINS,
} from '../shared/achievements.ts';

interface AchievementToastProps {
  toasts: AchievementToastItem[];
  onDismiss: (toastKey: string) => void;
  onOpenAchievements: () => void;
}

export function AchievementToastStack({
  toasts,
  onDismiss,
  onOpenAchievements,
}: AchievementToastProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-16 right-4 z-[60] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map(({ toastKey, achievement }) => {
        const rarity = RARITY_META[achievement.rarity];
        const titleReward = achievement.rewardTitleId
          ? TRAVELER_TITLES[achievement.rewardTitleId]
          : null;
        const skinReward = achievement.rewardSkinId
          ? ZHUYIN_POOL_SKINS[achievement.rewardSkinId]
          : null;

        return (
          <div
            key={toastKey}
            className="pointer-events-auto hd2d-panel hd2d-frame-gold rounded-lg p-3.5 shadow-[0_14px_38px_rgba(0,0,0,0.75)] animate-achievement-toast"
            style={{
              borderColor: `${rarity.accentHex}99`,
            }}
          >
            <div className="flex items-start gap-3">
              <div
                className="w-9 h-9 rounded-md border flex items-center justify-center shrink-0 bg-[#1a160d]"
                style={{
                  borderColor: `${rarity.accentHex}aa`,
                  color: rarity.accentHex,
                  boxShadow: `0 0 14px ${rarity.accentHex}44`,
                }}
              >
                <Trophy className="w-4 h-4" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-bold tracking-wider text-[#e0b354]">
                    冒險成就解鎖 · <span className={rarity.textClass}>{rarity.label}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDismiss(toastKey)}
                    aria-label="關閉成就通知"
                    className="text-[#94a3b8] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="font-display text-sm font-black text-[#f3efe6] mt-0.5 truncate">
                  {achievement.title}
                </div>

                <div className="mt-1.5 space-y-1 text-[11px]">
                  {titleReward && (
                    <div className="flex items-center gap-1.5 text-[#cbd5e1]">
                      <Award
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: titleReward.colorHex }}
                      />
                      <span>
                        解鎖頭銜：
                        <strong style={{ color: titleReward.colorHex }}>
                          《{titleReward.name}》
                        </strong>
                      </span>
                    </div>
                  )}
                  {skinReward && (
                    <div className="flex items-center gap-1.5 text-[#cbd5e1]">
                      <Palette
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: skinReward.accentHex }}
                      />
                      <span>
                        解鎖卡池外觀：
                        <strong style={{ color: skinReward.accentHex }}>
                          {skinReward.name}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onDismiss(toastKey);
                    onOpenAchievements();
                  }}
                  className="mt-2 text-[11px] font-semibold text-[#fde68a] hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  前往裝備獎勵
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
