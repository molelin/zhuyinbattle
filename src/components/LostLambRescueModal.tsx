import { useState } from 'react';
import { ArrowRight, Check, FileText, Heart, Sparkles } from 'lucide-react';
import { STAGE_LIST, STAGES, getNextStage } from '../shared/jobs.ts';
import type { StageId } from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { STAGE_BACKDROPS, STAGE_FALLBACK_GRADIENTS } from '../utils/stageAssets.ts';
import { recordRescuedLamb, type RescuedLambProgress } from '../utils/storage.ts';

export interface LostLambInfo {
  stageId: StageId;
  name: string;
  epithet: string;
  sealLabel: string;
  trappedLine: string;
  rescuedLine: string;
  blessing: string;
  accentHex: string;
  ribbonHex: string;
}

export const LOST_LAMBS: Record<StageId, LostLambInfo> = {
  ancient_forest: {
    stageId: 'ancient_forest',
    name: '露露',
    epithet: '古林翠鈴小羊',
    sealLabel: '古木藤蔓',
    trappedLine: '咩⋯⋯藤蔓好緊，有人聽到我的聲音嗎？',
    rescuedLine: '咩～！謝謝你解開藤蔓，我們一起前往下一關吧！',
    blessing: '古林晨露祝福',
    accentHex: '#34d399',
    ribbonHex: '#10b981',
  },
  ember_ruins: {
    stageId: 'ember_ruins',
    name: '暖暖',
    epithet: '赤金絨巾小羊',
    sealLabel: '餘燼火環',
    trappedLine: '咩⋯⋯周圍都是火星，找不到回羊圈的路了⋯⋯',
    rescuedLine: '咩～！巨龍倒下了，這份溫暖光芒送給你！',
    blessing: '餘燼暖陽祝福',
    accentHex: '#fb923c',
    ribbonHex: '#f97316',
  },
  astral_sanctum: {
    stageId: 'astral_sanctum',
    name: '星絨',
    epithet: '星輝小冠小羊',
    sealLabel: '星象光籠',
    trappedLine: '咩⋯⋯迷失在星輝迴廊裡出不去了⋯⋯',
    rescuedLine: '咩～！終於平安重逢了，星輝永遠守護著你！',
    blessing: '星輝牧者祝福',
    accentHex: '#38bdf8',
    ribbonHex: '#818cf8',
  },
};

interface LostLambPixelSpriteProps {
  stageId: StageId;
  rescued: boolean;
  size?: number;
}

/** Crisp 32-bit style pixel-art lost lamb with chapter accessory and trapped/rescued state */
export function LostLambPixelSprite({
  stageId,
  rescued,
  size = 112,
}: LostLambPixelSpriteProps) {
  const lamb = LOST_LAMBS[stageId];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
      className={rescued ? 'animate-breathe' : 'animate-pulse'}
      aria-label={`${lamb.name}（${rescued ? '已解救' : '受困中'}）`}
      style={{
        imageRendering: 'pixelated',
        filter: rescued
          ? `drop-shadow(0 0 12px ${lamb.accentHex}aa)`
          : 'drop-shadow(0 4px 10px rgba(0,0,0,0.75))',
      }}
    >
      {/* Ground shadow */}
      <rect x="5" y="21" width="14" height="2" fill="#090c14" opacity="0.55" />

      {/* Fluffy wool body */}
      <rect x="6" y="10" width="11" height="7" fill="#f8fafc" />
      <rect x="5" y="11" width="13" height="5" fill="#f8fafc" />
      <rect x="7" y="9" width="9" height="2" fill="#ffffff" />
      <rect x="8" y="15" width="9" height="2" fill="#e2e8f0" />
      {/* Fluffy tail */}
      <rect x="17" y="12" width="2" height="3" fill="#ffffff" />
      <rect x="18" y="13" width="1" height="2" fill="#e2e8f0" />

      {/* Little hooves */}
      <rect x="7" y="17" width="2" height="4" fill="#334155" />
      <rect x="10" y="17" width="2" height="4" fill="#475569" />
      <rect x="13" y="17" width="2" height="4" fill="#334155" />
      <rect x="15" y="17" width="2" height="4" fill="#475569" />

      {/* Head & Ears */}
      <rect x="3" y="8" width="5" height="6" fill="#fde7d8" />
      <rect x="2" y="9" width="2" height="3" fill="#e2b89f" />
      <rect x="8" y="9" width="2" height="2" fill="#e2b89f" />
      {/* Wool forelock */}
      <rect x="3" y="7" width="6" height="2" fill="#ffffff" />
      <rect x="4" y="6" width="4" height="1" fill="#ffffff" />

      {/* Eyes & Cheek */}
      {rescued ? (
        <>
          {/* Happy curved eyes */}
          <rect x="4" y="10" width="1" height="1" fill="#1e293b" />
          <rect x="6" y="10" width="1" height="1" fill="#1e293b" />
          <rect x="3" y="12" width="1" height="1" fill="#fda4af" />
          <rect x="7" y="12" width="1" height="1" fill="#fda4af" />
        </>
      ) : (
        <>
          {/* Worried watery eyes */}
          <rect x="4" y="10" width="1" height="2" fill="#1e293b" />
          <rect x="6" y="10" width="1" height="2" fill="#1e293b" />
          <rect x="4" y="11" width="1" height="1" fill="#7dd3fc" />
        </>
      )}
      {/* Tiny nose */}
      <rect x="5" y="12" width="1" height="1" fill="#f472b6" />

      {/* Chapter Signature Accessory */}
      {stageId === 'ancient_forest' && (
        <>
          {/* Emerald ribbon & golden bell */}
          <rect x="6" y="13" width="4" height="1" fill={lamb.ribbonHex} />
          <rect x="6" y="14" width="2" height="2" fill="#facc15" />
        </>
      )}
      {stageId === 'ember_ruins' && (
        <>
          {/* Warm ember-gold scarf */}
          <rect x="6" y="13" width="5" height="2" fill={lamb.ribbonHex} />
          <rect x="5" y="15" width="2" height="2" fill="#facc15" />
        </>
      )}
      {stageId === 'astral_sanctum' && (
        <>
          {/* Starlight mini crown & indigo ribbon */}
          <rect x="4" y="4" width="1" height="2" fill="#facc15" />
          <rect x="6" y="3" width="1" height="3" fill="#fef08a" />
          <rect x="8" y="4" width="1" height="2" fill="#facc15" />
          <rect x="4" y="5" width="5" height="1" fill="#e0b354" />
          <rect x="6" y="13" width="4" height="1" fill={lamb.ribbonHex} />
        </>
      )}

      {/* Trapped Seal Overlay vs Rescued Sparkles */}
      {!rescued ? (
        stageId === 'ancient_forest' ? (
          <>
            {/* Forest vines */}
            <rect x="4" y="14" width="14" height="1" fill="#166534" />
            <rect x="5" y="11" width="12" height="1" fill="#15803d" opacity="0.85" />
            <rect x="9" y="10" width="1" height="8" fill="#166534" opacity="0.85" />
            <rect x="14" y="10" width="1" height="8" fill="#15803d" opacity="0.85" />
          </>
        ) : stageId === 'ember_ruins' ? (
          <>
            {/* Ember flame ring */}
            <rect x="2" y="15" width="20" height="1" fill="#ea580c" opacity="0.9" />
            <rect x="3" y="13" width="1" height="4" fill="#fb923c" />
            <rect x="20" y="13" width="1" height="4" fill="#fb923c" />
            <rect x="11" y="14" width="2" height="2" fill="#facc15" opacity="0.85" />
          </>
        ) : (
          <>
            {/* Astral light cage bars */}
            <rect x="3" y="5" width="18" height="1" fill="#38bdf8" opacity="0.8" />
            <rect x="3" y="5" width="1" height="16" fill="#38bdf8" opacity="0.7" />
            <rect x="20" y="5" width="1" height="16" fill="#38bdf8" opacity="0.7" />
            <rect x="11" y="5" width="1" height="16" fill="#818cf8" opacity="0.55" />
          </>
        )
      ) : (
        <>
          {/* Joyful golden heart & pixel sparkles */}
          <rect x="15" y="4" width="1" height="1" fill="#fb7185" />
          <rect x="17" y="4" width="1" height="1" fill="#fb7185" />
          <rect x="14" y="5" width="5" height="2" fill="#fb7185" />
          <rect x="15" y="7" width="3" height="1" fill="#fb7185" />
          <rect x="16" y="8" width="1" height="1" fill="#fb7185" />
          <rect x="2" y="4" width="1" height="1" fill="#fef08a" />
          <rect x="20" y="7" width="1" height="1" fill="#fef08a" />
        </>
      )}
    </svg>
  );
}

interface LostLambRescueModalProps {
  stageId: StageId;
  isHost: boolean;
  mode: 'solo' | 'coop';
  initialProgress: RescuedLambProgress;
  onRescued: (nextProgress: RescuedLambProgress) => void;
  onNextStage?: () => void;
  onViewSummary: () => void;
}

export function LostLambRescueModal({
  stageId,
  isHost,
  mode,
  initialProgress,
  onRescued,
  onNextStage,
  onViewSummary,
}: LostLambRescueModalProps) {
  const lamb = LOST_LAMBS[stageId];
  const stage = STAGES[stageId];
  const nextStage = getNextStage(stageId);
  const canAdvance = Boolean(nextStage && onNextStage && isHost);

  const [rescued, setRescued] = useState(false);
  const [progress, setProgress] = useState<RescuedLambProgress>(initialProgress);

  const handleRescue = () => {
    if (rescued) return;
    sound.playLambRescue();
    const updated = recordRescuedLamb(stageId);
    setProgress(updated);
    setRescued(true);
    onRescued(updated);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lamb-rescue-title"
    >
      <div className="hd2d-panel hd2d-frame-gold rounded-xl max-w-lg w-full max-h-[92dvh] overflow-y-auto shadow-[0_24px_70px_rgba(0,0,0,0.8)]">
        {/* Stage Diorama Banner with Interactive Lost Lamb */}
        <div
          className="relative h-44 sm:h-60 w-full overflow-hidden flex flex-col items-center justify-end pb-4 sm:pb-5"
          style={{ background: STAGE_FALLBACK_GRADIENTS[stageId] }}
        >
          <img
            src={STAGE_BACKDROPS[stageId]}
            alt={stage.name}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#111521] via-[#111521]/35 to-[#0e1017]/55" />

          {/* Golden Rescue Aura when Freed */}
          {rescued && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none transition-opacity duration-500"
              style={{
                background: `radial-gradient(circle at 50% 62%, ${lamb.accentHex}45 0%, rgba(250,204,21,0.16) 42%, transparent 72%)`,
              }}
            />
          )}

          {/* Top Chapter Tag */}
          <div className="absolute top-3 left-4 right-4 flex items-center justify-between text-xs">
            <span className="font-display font-bold text-[#fde68a]">
              {stage.chapter}・{stage.name} 通關
            </span>
            <span className="font-mono tabular-nums text-[#e2d8c5]">
              已解救 {progress.rescuedStageIds.length} / {STAGE_LIST.length} 隻
            </span>
          </div>

          {/* Speech Bubble */}
          <div
            className={`relative z-10 mb-2 max-w-[88%] px-3.5 py-1.5 rounded-lg border text-xs sm:text-sm font-medium text-center transition-all duration-300 ${
              rescued
                ? 'bg-[#1c1a12]/95 border-[#e0b354] text-[#fef08a]'
                : 'bg-[#121622]/92 border-[#475569] text-[#e2e8f0]'
            }`}
          >
            {rescued ? lamb.rescuedLine : lamb.trappedLine}
          </div>

          {/* Pixel Lamb Centerpiece */}
          <div
            className={`relative z-10 transition-transform duration-300 ${
              rescued ? '-translate-y-1.5 scale-105' : ''
            }`}
          >
            <LostLambPixelSprite stageId={stageId} rescued={rescued} size={112} />
          </div>
        </div>

        {/* Content & Controls */}
        <div className="p-5 sm:p-6 space-y-4 text-center">
          <div>
            <div className="text-xs font-semibold" style={{ color: lamb.accentHex }}>
              {rescued ? `已平安解救 · ${lamb.blessing}` : `發現受困於「${lamb.sealLabel}」的迷途小羊`}
            </div>
            <h2
              id="lamb-rescue-title"
              className="mt-1 font-display text-2xl font-black text-[#f3efe6]"
            >
              {rescued ? `「${lamb.name}」平安歸隊！` : `迷途小羊・${lamb.name}`}
            </h2>
            <p className="mt-1 text-xs text-[#9ea6b8]">
              {lamb.epithet}
            </p>
          </div>

          {/* 3-Chapter Lamb Progress Row */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            {STAGE_LIST.map((st) => {
              const info = LOST_LAMBS[st.id];
              const isSaved = progress.rescuedStageIds.includes(st.id);
              const isCurrent = st.id === stageId;
              return (
                <div
                  key={st.id}
                  className={`rounded-lg px-2 py-2 border flex flex-col items-center gap-1 transition-colors ${
                    isSaved
                      ? 'bg-[#1c1a13] border-[#e0b354]/60 text-[#fef08a]'
                      : isCurrent
                        ? 'bg-[#151a28] border-[#475569] text-[#cbd5e1]'
                        : 'bg-[#10141f] border-[#252c3e] text-[#64748b]'
                  }`}
                >
                  <div className="flex items-center gap-1 text-xs font-bold">
                    {isSaved ? (
                      <Check className="w-3.5 h-3.5 text-[#34d399]" />
                    ) : (
                      <Sparkles className="w-3 h-3 opacity-60" />
                    )}
                    <span>{info.name}</span>
                  </div>
                  <span className="text-[10px] opacity-80">{st.chapter}</span>
                </div>
              );
            })}
          </div>

          {/* Primary Actions */}
          {!rescued ? (
            <div className="pt-1 space-y-2">
              <button
                type="button"
                onClick={handleRescue}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-gradient-to-r from-[#eab308] to-[#facc15] text-[#11131a] font-display font-black text-base hover:from-[#facc15] hover:to-[#fef08a] shadow-[0_0_26px_rgba(250,204,21,0.38)] transition-all cursor-pointer"
              >
                <Heart className="w-5 h-5 fill-[#11131a]" />
                <span>解救迷途小羊「{lamb.name}」</span>
              </button>
            </div>
          ) : (
            <div className="pt-1 space-y-2.5">
              {mode === 'coop' && !isHost && nextStage && (
                <p className="text-xs text-[#fde68a]">
                  已解救「{lamb.name}」，等待房主前往下一關「{nextStage.name}」…
                </p>
              )}

              {canAdvance && nextStage ? (
                <button
                  type="button"
                  onClick={() => {
                    sound.playBoost(1);
                    onNextStage?.();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-gradient-to-r from-[#eab308] to-[#facc15] text-[#11131a] font-display font-black text-base hover:from-[#facc15] hover:to-[#fef08a] shadow-[0_0_24px_rgba(250,204,21,0.36)] transition-all cursor-pointer"
                >
                  <span>前往下一關：{nextStage.name}</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    sound.playCursor();
                    onViewSummary();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-[#e0b354] text-[#11131a] font-display font-black text-base hover:bg-[#f2ca70] transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>查看通關戰報</span>
                </button>
              )}

              {canAdvance && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playCursor();
                    onViewSummary();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-md border border-[#3a4256] text-xs font-semibold text-[#cbd5e1] hover:border-[#e0b354] hover:text-white transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>先看本場戰報與 MVP</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
