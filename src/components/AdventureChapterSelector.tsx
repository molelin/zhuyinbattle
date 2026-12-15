import { STAGE_LIST, getScaledBossPreview } from '../shared/jobs.ts';
import type { StageId } from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { STAGE_BACKDROPS, STAGE_FALLBACK_GRADIENTS } from '../utils/stageAssets.ts';
import { MonsterPixelSprite } from './PixelSprites.tsx';

const PVP_STAGE_NOTES: Record<StageId, string> = {
  ancient_forest: '迷霧古木間的 3 分鐘對決，晨曦至薄霧與林間螢火隨戰況推移。',
  ember_ruins: '灼熱熔岩神殿中的正面交鋒，餘燼與熱風在決戰時刻席捲全場。',
  astral_sanctum: '星輝穹頂下的頂尖競技場，極光與星雨見證最強符文旅人。',
};

interface AdventureChapterSelectorProps {
  stageId: StageId;
  onSelect: (stageId: StageId) => void;
  partySize?: number;
  disabled?: boolean;
  /** 'coop' shows Boss sprite & scaled Boss stats; 'pvp' shows visual PvP arena backdrop cards */
  mode?: 'coop' | 'pvp';
  /** 'grid' renders 3 side-by-side cards (like Solo setup); 'stack' fits narrower lobby sidebars */
  layout?: 'grid' | 'stack';
}

export function AdventureChapterSelector({
  stageId,
  onSelect,
  partySize = 2,
  disabled = false,
  mode = 'coop',
  layout = 'grid',
}: AdventureChapterSelectorProps) {
  const isStack = layout === 'stack';
  const isPvp = mode === 'pvp';

  return (
    <div
      className={
        isStack
          ? 'grid grid-cols-1 gap-2.5'
          : 'grid grid-cols-1 md:grid-cols-3 gap-3'
      }
    >
      {STAGE_LIST.map((stage) => {
        const active = stage.id === stageId;
        const preview = getScaledBossPreview(stage.id, partySize);
        return (
          <button
            key={stage.id}
            type="button"
            disabled={disabled}
            onClick={() => {
              if (disabled) return;
              sound.playCursor();
              onSelect(stage.id);
            }}
            className={`text-left rounded-lg overflow-hidden border transition-all flex flex-col ${
              disabled ? 'cursor-default' : 'cursor-pointer'
            } ${
              active
                ? 'border-[#e0b354] bg-[#1d1c19] shadow-[0_0_20px_rgba(224,179,84,0.18)]'
                : 'border-[#2b3245] bg-[#141824] hover:border-[#5e523a]'
            }`}
          >
            <div
              className={`relative w-full overflow-hidden ${isStack ? 'h-20 sm:h-24' : 'h-28 sm:h-32'}`}
              style={{ background: STAGE_FALLBACK_GRADIENTS[stage.id] }}
            >
              <img
                src={STAGE_BACKDROPS[stage.id]}
                alt={stage.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#12151f] via-[#12151f]/25 to-transparent" />
              {!isPvp && (
                <div className="absolute right-2 bottom-1.5 animate-boss-hover pointer-events-none">
                  <MonsterPixelSprite
                    monsterKey={stage.boss.key}
                    size={isStack ? 64 : 72}
                  />
                </div>
              )}
              <div className={`absolute bottom-2 left-3 ${isPvp ? 'right-3' : 'right-20'} flex flex-col gap-0.5 text-xs`}>
                <span className="font-semibold text-[#e0b354]">
                  {isPvp ? '即時競技場' : stage.chapter}
                </span>
                <span className="text-[#cbd5e1] text-[11px]">
                  {isPvp ? stage.subtitle : stage.difficulty}
                </span>
              </div>
            </div>

            <div className={`${isStack ? 'p-2.5' : 'p-3'} flex-1 flex flex-col justify-between`}>
              <div>
                <div className="font-display text-sm sm:text-base font-bold text-[#f3efe6]">
                  {stage.name}
                </div>
                <p className="text-[11px] sm:text-xs text-[#a6a092] mt-1 leading-relaxed">
                  {isPvp ? PVP_STAGE_NOTES[stage.id] : stage.description}
                </p>
              </div>
              {!isPvp && (
                <div className="mt-2 pt-2 border-t border-[#252c3e] space-y-0.5 text-[11px] text-[#94a3b8]">
                  <div>首領：{stage.boss.name}（限時 3 分鐘）</div>
                  <div className="font-mono tabular-nums text-[#cbd5e1]">
                    {preview.scaling.tierLabel} · HP {preview.maxHp.toLocaleString()} · 護盾{' '}
                    {preview.phase1Shields}
                  </div>
                </div>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
