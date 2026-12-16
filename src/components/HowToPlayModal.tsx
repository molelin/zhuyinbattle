import { useEffect } from 'react';
import { Flame, HelpCircle, Shield, Sparkles, X } from 'lucide-react';
import { sound } from '../utils/sound.ts';

interface HowToPlayModalProps {
  onClose: () => void;
}

const HOW_TO_PLAY_STEPS = [
  {
    step: '步驟 1・注音拼詞',
    summary: '點選注音拼出詞彙，立即累積能量。',
    icon: Sparkles,
    accent: '#e0b354',
  },
  {
    step: '步驟 2・弱點削盾',
    summary: '長詞與弱點詞可加倍集能並削盾。',
    icon: Shield,
    accent: '#38bdf8',
  },
  {
    step: '步驟 3・破防爆發',
    summary: '護盾歸零定身首領，施放技能重創。',
    icon: Flame,
    accent: '#fb7185',
  },
] as const;

export function HowToPlayModal({ onClose }: HowToPlayModalProps) {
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
      aria-labelledby="how-to-play-title"
    >
      <div
        className="hd2d-panel rounded-xl p-4 sm:p-6 max-w-2xl w-full max-h-[90dvh] overflow-y-auto border-[#e0b354]/55 shadow-[0_24px_64px_rgba(0,0,0,0.7)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#e0b354]/20">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#e0b354] shrink-0" />
            <h2
              id="how-to-play-title"
              className="font-display text-xl font-bold text-[#f3efe6] tracking-wide"
            >
              玩法說明
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playCursor();
              onClose();
            }}
            aria-label="關閉玩法說明"
            className="p-1.5 rounded-md border border-[#3b4459] text-[#cbd5e1] hover:text-white hover:border-[#e0b354] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {HOW_TO_PLAY_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="rounded-lg bg-[#141824] border border-[#2b3245] p-4 flex flex-col gap-3"
              >
                <div
                  className="w-9 h-9 rounded-md flex items-center justify-center border"
                  style={{
                    borderColor: `${item.accent}55`,
                    backgroundColor: `${item.accent}18`,
                    color: item.accent,
                  }}
                >
                  <Icon className="w-4.5 h-4.5" />
                </div>
                <div className="font-display text-base font-bold text-[#f3efe6]">
                  {item.step}
                </div>
                <p className="text-sm text-[#cbd5e1] leading-relaxed">
                  {item.summary}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => {
              sound.playCursor();
              onClose();
            }}
            className="px-5 py-2 rounded-md bg-[#e0b354] text-[#11131a] text-sm font-bold hover:bg-[#f2ca70] transition-colors cursor-pointer whitespace-nowrap"
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
}
