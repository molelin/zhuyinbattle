import { useEffect } from 'react';
import {
  Award,
  Music,
  Palette,
  Settings,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  getPoolSkinTheme,
  getTitleDef,
  type PoolSkinId,
  type TravelerTitleId,
} from '../shared/achievements.ts';
import { sound } from '../utils/sound.ts';
import type { AchievementsTab } from './AchievementsModal.tsx';

interface SettingsModalProps {
  nickname: string;
  onNicknameChange: (value: string) => void;
  equippedTitleId: TravelerTitleId;
  equippedPoolSkinId: PoolSkinId;
  bgmEnabled: boolean;
  bgmTrackLabel: string;
  onToggleBgm: () => void;
  sfxMuted: boolean;
  onToggleSfx: () => void;
  onOpenAchievements: (tab: AchievementsTab) => void;
  onClose: () => void;
}

export function SettingsModal({
  nickname,
  onNicknameChange,
  equippedTitleId,
  equippedPoolSkinId,
  bgmEnabled,
  bgmTrackLabel,
  onToggleBgm,
  sfxMuted,
  onToggleSfx,
  onOpenAchievements,
  onClose,
}: SettingsModalProps) {
  const equippedTitle = getTitleDef(equippedTitleId);
  const equippedSkin = getPoolSkinTheme(equippedPoolSkinId);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        sound.playCursor();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => {
        sound.playCursor();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div
        className="hd2d-panel rounded-xl p-4 sm:p-6 max-w-md w-full max-h-[90dvh] overflow-y-auto border-[#e0b354]/55 shadow-[0_24px_64px_rgba(0,0,0,0.7)] space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-3.5 border-b border-[#e0b354]/20">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#e0b354] shrink-0" />
            <h2
              id="settings-modal-title"
              className="font-display text-xl font-bold text-[#f3efe6] tracking-wide"
            >
              旅人設定
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playCursor();
              onClose();
            }}
            aria-label="關閉設定"
            className="p-1.5 rounded-md border border-[#3b4459] text-[#cbd5e1] hover:text-white hover:border-[#e0b354] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Nickname */}
        <div className="space-y-1.5">
          <label
            htmlFor="traveler-nickname-input"
            className="flex items-center gap-1.5 text-xs font-semibold text-[#b5ae9f]"
          >
            <User className="w-3.5 h-3.5 text-[#e0b354]" />
            <span>旅人暱稱</span>
          </label>
          <input
            id="traveler-nickname-input"
            type="text"
            value={nickname}
            onChange={(e) => onNicknameChange(e.target.value)}
            placeholder="輸入旅人暱稱"
            maxLength={14}
            className="w-full px-3.5 py-2.5 rounded-md bg-[#121622] border border-[#3a4256] text-sm font-semibold text-[#f3efe6] placeholder:text-[#64748b] focus:outline-none focus:border-[#e0b354]"
          />
        </div>

        {/* Equipped Title & Pool Skin */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#b5ae9f]">頭銜與卡池外觀</div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                onClose();
                onOpenAchievements('titles');
              }}
              className="flex items-center gap-2 px-3 py-2.5 rounded-md bg-[#141824] border border-[#2b3245] hover:border-[#e0b354] text-left transition-colors cursor-pointer min-w-0"
            >
              <Award className="w-4 h-4 shrink-0" style={{ color: equippedTitle.colorHex }} />
              <div className="min-w-0">
                <div className="text-[11px] text-[#94a3b8]">配戴頭銜</div>
                <div
                  className="text-xs font-display font-bold truncate"
                  style={{ color: equippedTitle.colorHex }}
                >
                  {equippedTitle.name}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                onClose();
                onOpenAchievements('skins');
              }}
              className="flex items-center gap-2 px-3 py-2.5 rounded-md bg-[#141824] border border-[#2b3245] hover:border-[#e0b354] text-left transition-colors cursor-pointer min-w-0"
            >
              <Palette className="w-4 h-4 shrink-0" style={{ color: equippedSkin.accentHex }} />
              <div className="min-w-0">
                <div className="text-[11px] text-[#94a3b8]">注音卡池</div>
                <div className="text-xs font-semibold text-[#f3efe6] truncate">
                  {equippedSkin.name}
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Audio Toggles */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#b5ae9f]">
            <span>聲音設定</span>
            {bgmEnabled && (
              <span className="text-[11px] font-normal text-[#94a3b8] truncate max-w-[180px]">
                {bgmTrackLabel}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onToggleBgm}
              className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                bgmEnabled
                  ? 'border-[#e0b354]/60 bg-[#1f1c15] text-[#fde68a]'
                  : 'border-[#2b3245] bg-[#141824] text-[#94a3b8] hover:text-[#e2d8c5]'
              }`}
            >
              <Music className="w-4 h-4" />
              <span>{bgmEnabled ? '音樂開啟' : '音樂關閉'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleSfx}
              className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                !sfxMuted
                  ? 'border-[#e0b354]/60 bg-[#1f1c15] text-[#fde68a]'
                  : 'border-[#2b3245] bg-[#141824] text-[#94a3b8] hover:text-[#e2d8c5]'
              }`}
            >
              {sfxMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{sfxMuted ? '音效關閉' : '音效開啟'}</span>
            </button>
          </div>
        </div>

        <div className="pt-1 flex justify-end">
          <button
            type="button"
            onClick={() => {
              sound.playCursor();
              onClose();
            }}
            className="px-5 py-2 rounded-md bg-[#e0b354] text-[#11131a] text-sm font-bold hover:bg-[#f2ca70] transition-colors cursor-pointer whitespace-nowrap"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
}
