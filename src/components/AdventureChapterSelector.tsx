import { useMemo, useState } from 'react';
import { Heart, Info } from 'lucide-react';
import { STAGE_LIST } from '../shared/jobs.ts';
import type { StageId } from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { STAGE_BACKDROPS, STAGE_FALLBACK_GRADIENTS } from '../utils/stageAssets.ts';
import { loadRescuedLambs } from '../utils/storage.ts';
import { PVP_STAGE_TAGS, StageDetailModal } from './DetailModals.tsx';
import { LOST_LAMBS } from './LostLambRescueModal.tsx';
import { MonsterPixelSprite } from './PixelSprites.tsx';

interface AdventureChapterSelectorProps {
  stageId: StageId;
  onSelect: (stageId: StageId) => void;
  partySize?: number;
  disabled?: boolean;
  /** 'solo' | 'coop' shows Boss sprite & chapter tag; 'pvp' shows visual PvP arena backdrop cards */
  mode?: 'solo' | 'coop' | 'pvp';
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
  const [inspectStageId, setInspectStageId] = useState<StageId | null>(null);
  const rescuedLambIds = useMemo(() => loadRescuedLambs().rescuedStageIds, []);
  const isStack = layout === 'stack';
  const isPvp = mode === 'pvp';

  return (
    <>
      <div
        className={
          isStack
            ? 'grid grid-cols-1 gap-2.5'
            : 'grid grid-cols-1 md:grid-cols-3 gap-3'
        }
      >
        {STAGE_LIST.map((stage) => {
          const active = stage.id === stageId;
          return (
            <div
              key={stage.id}
              className={`relative rounded-lg overflow-hidden border transition-all flex flex-col ${
                active
                  ? 'border-[#e0b354] bg-[#1d1c19] shadow-[0_0_20px_rgba(224,179,84,0.18)]'
                  : 'border-[#2b3245] bg-[#141824] hover:border-[#5e523a]'
              }`}
            >
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  if (disabled) return;
                  sound.playCursor();
                  onSelect(stage.id);
                }}
                className={`text-left flex flex-col flex-1 w-full ${
                  disabled ? 'cursor-default' : 'cursor-pointer'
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
                        size={isStack ? 58 : 70}
                      />
                    </div>
                  )}
                  <div className={`absolute bottom-2 left-3 ${isPvp ? 'right-12' : 'right-20'} flex items-center gap-1.5 text-xs`}>
                    <span className="font-semibold text-[#e0b354]">
                      {isPvp ? '競技場' : stage.chapter}
                    </span>
                    {!isPvp && (
                      <>
                        <span aria-hidden="true" className="text-[#64748b]">·</span>
                        <span className="text-[#cbd5e1] text-[11px]">{stage.difficulty}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className={`${isStack ? 'px-3 py-2.5' : 'px-3.5 py-3'} flex-1 flex flex-col justify-center`}>
                  <div className="font-display text-sm sm:text-base font-bold text-[#f3efe6] truncate">
                    {stage.name}
                  </div>
                  <div className="text-xs text-[#9ea6b8] mt-0.5 truncate">
                    {isPvp ? PVP_STAGE_TAGS[stage.id] : `首領・${stage.boss.name}`}
                  </div>
                  {!isPvp && (
                    <div className="mt-1 inline-flex items-center gap-1 text-[11px] truncate">
                      <Heart
                        className={`w-3 h-3 shrink-0 ${
                          rescuedLambIds.includes(stage.id)
                            ? 'text-[#fb7185] fill-[#fb7185]'
                            : 'text-[#64748b]'
                        }`}
                      />
                      <span
                        className={
                          rescuedLambIds.includes(stage.id)
                            ? 'text-[#fde68a] font-medium'
                            : 'text-[#7b8499]'
                        }
                      >
                        {rescuedLambIds.includes(stage.id)
                          ? `已解救小羊・${LOST_LAMBS[stage.id].name}`
                          : `待解救小羊・${LOST_LAMBS[stage.id].name}`}
                      </span>
                    </div>
                  )}
                </div>
              </button>

              {/* Corner Detail Trigger */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  sound.playCursor();
                  setInspectStageId(stage.id);
                }}
                aria-label={`查看 ${stage.name} 詳情`}
                title={`查看 ${stage.name} 詳情`}
                className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0e1017]/80 border border-[#3a4256] text-[11px] font-medium text-[#cbd5e1] hover:border-[#e0b354] hover:text-[#fef08a] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Info className="w-3 h-3" />
                <span>詳情</span>
              </button>
            </div>
          );
        })}
      </div>

      {inspectStageId && (
        <StageDetailModal
          stageId={inspectStageId}
          mode={mode}
          partySize={partySize}
          isSelected={inspectStageId === stageId}
          disabledSelect={disabled}
          onSelect={disabled ? undefined : onSelect}
          onClose={() => setInspectStageId(null)}
        />
      )}
    </>
  );
}
