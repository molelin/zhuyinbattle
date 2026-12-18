import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Heart,
  Sparkles,
} from 'lucide-react';
import { STAGES, getNextStage } from '../shared/jobs.ts';
import {
  ALL_LAMB_SKILL_IDS,
  DEFAULT_LAMB_SKILL_BY_STAGE,
  LAMB_SKILLS,
  LAMB_STAGE_ORDER,
  LOST_LAMB_DEFS,
  PRIMARY_LAMB_SKILL_IDS,
  type LostLambInfo,
} from '../shared/lambPets.ts';
import type { LambSkillId, LambStageId } from '../shared/types.ts';
import { preloadLambSprites, useLambSpriteUrl } from '../utils/lambSprites.ts';
import { sound } from '../utils/sound.ts';
import { STAGE_BACKDROPS, STAGE_FALLBACK_GRADIENTS } from '../utils/stageAssets.ts';
import {
  isAbyssUnlocked,
  recordRescuedLamb,
  setLambEquippedSkill,
  type RescuedLambProgress,
} from '../utils/storage.ts';
import { LambSkillIcon } from './LambPetLoadoutModal.tsx';
import { MonsterPixelSprite } from './PixelSprites.tsx';

export type { LostLambInfo };
export const LOST_LAMBS: Record<LambStageId, LostLambInfo> = LOST_LAMB_DEFS;

interface LostLambPixelSpriteProps {
  stageId: LambStageId;
  rescued: boolean;
  size?: number;
  showHeart?: boolean;
  facing?: 'left' | 'right';
  disableDefaultMotion?: boolean;
}

const FALLBACK_WOOL_BY_STAGE: Record<
  LambStageId,
  { main: string; hi: string; shade: string; face: string; ear: string }
> = {
  ancient_forest: {
    main: '#fffef7',
    hi: '#ffffff',
    shade: '#e2ecd9',
    face: '#fde7d8',
    ear: '#e5bea5',
  },
  ember_ruins: {
    main: '#fff1d6',
    hi: '#fff9eb',
    shade: '#f5cfa0',
    face: '#fce0c5',
    ear: '#e5a97c',
  },
  astral_sanctum: {
    main: '#f2efff',
    hi: '#ffffff',
    shade: '#d4cff7',
    face: '#f7e9f5',
    ear: '#cbbde8',
  },
};

/** Crisp HD-2D pixel-art companion lamb with chapter silhouette, trapped seal, and rescued glow */
export function LostLambPixelSprite({
  stageId,
  rescued,
  size = 124,
  showHeart = true,
  facing = 'right',
  disableDefaultMotion = false,
}: LostLambPixelSpriteProps) {
  const lamb = LOST_LAMBS[stageId];
  const spriteUrl = useLambSpriteUrl(stageId);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    preloadLambSprites();
  }, []);

  useEffect(() => {
    setImgFailed(false);
  }, [stageId, spriteUrl]);

  const wool = FALLBACK_WOOL_BY_STAGE[stageId];
  const flipX = facing === 'left';

  return (
    <div
      className={`relative inline-flex items-end justify-center select-none pointer-events-none ${
        disableDefaultMotion ? '' : rescued ? 'animate-breathe' : 'animate-pulse'
      }`}
      style={{ width: `${size}px`, height: `${size}px` }}
      role="img"
      aria-label={`${lamb.name}（${lamb.epithet}・${rescued ? '已解救' : '受困中'}）`}
    >
      {spriteUrl && !imgFailed ? (
        <img
          src={spriteUrl}
          alt={`${lamb.name}（${lamb.epithet}）`}
          width={size}
          height={size}
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain select-none pointer-events-none"
          style={{
            imageRendering: size <= 64 ? 'auto' : 'pixelated',
            transform: flipX ? 'scaleX(-1)' : undefined,
            filter: rescued
              ? `drop-shadow(0 6px 8px rgba(0, 0, 0, 0.65)) drop-shadow(0 0 10px ${lamb.accentHex}99)`
              : 'drop-shadow(0 6px 10px rgba(0, 0, 0, 0.8)) brightness(0.92) saturate(0.9)',
          }}
        />
      ) : (
        /* Distinct tailored SVG fallback while sprite decodes (Zero-Broken-Image Policy) */
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          shapeRendering="crispEdges"
          aria-hidden="true"
          style={{
            imageRendering: 'pixelated',
            transform: flipX ? undefined : 'scaleX(-1)',
            filter: rescued
              ? `drop-shadow(0 0 10px ${lamb.accentHex}aa)`
              : 'drop-shadow(0 4px 10px rgba(0,0,0,0.75))',
          }}
        >
          <rect x="6" y="10" width="11" height="7" fill={wool.main} />
          <rect x="5" y="11" width="13" height="5" fill={wool.main} />
          <rect x="7" y="9" width="9" height="2" fill={wool.hi} />
          <rect x="8" y="15" width="9" height="2" fill={wool.shade} />
          <rect x="17" y="12" width="2" height="3" fill={wool.hi} />
          <rect x="7" y="17" width="2" height="4" fill="#334155" />
          <rect x="10" y="17" width="2" height="4" fill="#475569" />
          <rect x="13" y="17" width="2" height="4" fill="#334155" />
          <rect x="15" y="17" width="2" height="4" fill="#475569" />
          <rect x="3" y="8" width="5" height="6" fill={wool.face} />
          <rect x="2" y="9" width="2" height="3" fill={wool.ear} />
          <rect x="8" y="9" width="2" height="2" fill={wool.ear} />
          <rect x="3" y="7" width="6" height="2" fill={wool.hi} />
          <rect x="4" y="6" width="4" height="1" fill={wool.hi} />
          <rect x="4" y="10" width="1" height="1" fill="#1e293b" />
          <rect x="6" y="10" width="1" height="1" fill="#1e293b" />
          <rect x="3" y="12" width="1" height="1" fill="#fda4af" />
          <rect x="7" y="12" width="1" height="1" fill="#fda4af" />
          <rect x="5" y="12" width="1" height="1" fill="#f472b6" />
          {stageId === 'ancient_forest' && (
            <>
              <rect x="5" y="4" width="1" height="2" fill="#22c55e" />
              <rect x="6" y="3" width="2" height="1" fill="#4ade80" />
              <rect x="6" y="13" width="4" height="1" fill={lamb.ribbonHex} />
              <rect x="6" y="14" width="2" height="2" fill="#facc15" />
            </>
          )}
          {stageId === 'ember_ruins' && (
            <>
              <rect x="7" y="5" width="2" height="2" fill="#f59e0b" />
              <rect x="6" y="13" width="5" height="2" fill={lamb.ribbonHex} />
              <rect x="5" y="15" width="2" height="2" fill="#facc15" />
            </>
          )}
          {stageId === 'astral_sanctum' && (
            <>
              <rect x="4" y="4" width="1" height="2" fill="#facc15" />
              <rect x="6" y="3" width="1" height="3" fill="#fef08a" />
              <rect x="8" y="4" width="1" height="2" fill="#facc15" />
              <rect x="4" y="5" width="5" height="1" fill="#e0b354" />
              <rect x="6" y="13" width="5" height="2" fill="#312e81" />
              <rect x="7" y="14" width="1" height="1" fill="#fde047" />
            </>
          )}
        </svg>
      )}

      {/* Trapped Seal Overlay vs Rescued Sparkles */}
      {!rescued ? (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          shapeRendering="crispEdges"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
          style={{ imageRendering: 'pixelated' }}
        >
          {stageId === 'ancient_forest' ? (
            <>
              <rect x="2" y="15" width="20" height="1" fill="#15803d" opacity="0.92" />
              <rect x="3" y="11" width="18" height="1" fill="#166534" opacity="0.82" />
              <rect x="7" y="7" width="1" height="14" fill="#15803d" opacity="0.78" />
              <rect x="16" y="7" width="1" height="14" fill="#166534" opacity="0.78" />
              <rect x="6" y="10" width="2" height="1" fill="#4ade80" opacity="0.88" />
              <rect x="16" y="14" width="2" height="1" fill="#4ade80" opacity="0.88" />
            </>
          ) : stageId === 'ember_ruins' ? (
            <>
              <rect x="1" y="17" width="22" height="1" fill="#ea580c" opacity="0.92" />
              <rect x="2" y="14" width="1" height="5" fill="#fb923c" opacity="0.9" />
              <rect x="21" y="14" width="1" height="5" fill="#fb923c" opacity="0.9" />
              <rect x="5" y="16" width="2" height="2" fill="#facc15" opacity="0.88" />
              <rect x="17" y="16" width="2" height="2" fill="#facc15" opacity="0.88" />
              <rect x="11" y="17" width="2" height="2" fill="#fde047" opacity="0.9" />
            </>
          ) : (
            <>
              <rect x="2" y="3" width="20" height="1" fill="#38bdf8" opacity="0.85" />
              <rect x="2" y="21" width="20" height="1" fill="#38bdf8" opacity="0.7" />
              <rect x="2" y="3" width="1" height="19" fill="#38bdf8" opacity="0.78" />
              <rect x="21" y="3" width="1" height="19" fill="#38bdf8" opacity="0.78" />
              <rect x="11" y="3" width="1" height="19" fill="#818cf8" opacity="0.45" />
            </>
          )}
        </svg>
      ) : (
        showHeart && (
          <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            shapeRendering="crispEdges"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={{ imageRendering: 'pixelated' }}
          >
            <rect x="17" y="1" width="1" height="1" fill="#fb7185" />
            <rect x="19" y="1" width="1" height="1" fill="#fb7185" />
            <rect x="16" y="2" width="5" height="2" fill="#fb7185" />
            <rect x="17" y="4" width="3" height="1" fill="#fb7185" />
            <rect x="18" y="5" width="1" height="1" fill="#fb7185" />
            <rect x="2" y="3" width="1" height="1" fill="#fef08a" />
            <rect x="21" y="8" width="1" height="1" fill="#fef08a" />
          </svg>
        )
      )}
    </div>
  );
}

interface LostLambRescueModalProps {
  stageId: LambStageId;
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

  const [rescued, setRescued] = useState(false);
  const [progress, setProgress] = useState<RescuedLambProgress>(initialProgress);
  const [showAllSkills, setShowAllSkills] = useState(false);
  const [abyssRevealPhase, setAbyssRevealPhase] = useState<'none' | 'tremor' | 'revealed'>('none');

  const abyssUnlockedNow = isAbyssUnlocked(progress);
  const nextIsAbyss = nextStage?.id === 'babel_abyss';
  const canAdvance = Boolean(
    nextStage && onNextStage && isHost && (!nextIsAbyss || abyssUnlockedNow),
  );

  const selectedSkillId =
    progress.equippedSkills[stageId] ?? DEFAULT_LAMB_SKILL_BY_STAGE[stageId];
  const visibleSkillIds = showAllSkills ? ALL_LAMB_SKILL_IDS : PRIMARY_LAMB_SKILL_IDS;

  // Progress the surprise Abyss Awakening sequence from Beat 1 (tremor) -> Beat 2 (Boss unveiled)
  useEffect(() => {
    if (abyssRevealPhase !== 'tremor') return;
    const t = setTimeout(() => {
      sound.playMaxEnergy();
      setAbyssRevealPhase('revealed');
    }, 1550);
    return () => clearTimeout(t);
  }, [abyssRevealPhase]);

  const handleRescue = () => {
    if (rescued) return;
    const wasUnlockedBefore = isAbyssUnlocked(progress);
    sound.playLambRescue();
    const updated = recordRescuedLamb(stageId);
    setProgress(updated);
    setRescued(true);
    onRescued(updated);

    // Surprise! The exact moment the 3rd and final lamb is reunited, tear open the hidden Abyss!
    if (!wasUnlockedBefore && isAbyssUnlocked(updated)) {
      setTimeout(() => {
        sound.playBreak();
        setAbyssRevealPhase('tremor');
      }, 820);
    }
  };

  const handlePickSkill = (skillId: LambSkillId) => {
    sound.playConfirm();
    const updated = setLambEquippedSkill(stageId, skillId);
    setProgress(updated);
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
              已解救 {progress.rescuedStageIds.length} / {LAMB_STAGE_ORDER.length} 隻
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
            <LostLambPixelSprite stageId={stageId} rescued={rescued} size={132} />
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
            <p className="mt-1 text-xs text-[#cbd5e1]">
              {lamb.epithet} · {lamb.personality}
            </p>
            <p className="mt-0.5 text-[11px] text-[#9ea6b8]">
              {lamb.woolStyle}
            </p>
          </div>

          {/* 3-Chapter Lamb Progress Row */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            {LAMB_STAGE_ORDER.map((stId) => {
              const st = STAGES[stId];
              const info = LOST_LAMBS[stId];
              const isSaved = progress.rescuedStageIds.includes(stId);
              const isCurrent = stId === stageId;
              return (
                <div
                  key={stId}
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
            <div className="pt-1 space-y-3 text-left">
              {/* Post-Rescue 3-Choice (Expandable to 4) Skill Equip Picker */}
              <div className="rounded-lg bg-[#111522] border border-[#e0b354]/45 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-display font-bold text-[#fef08a]">
                    為「{lamb.name}」裝備戰鬥技能（{showAllSkills ? '全部 4 招' : '三選一'}）
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playCursor();
                      setShowAllSkills((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7dd3fc] hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <span>{showAllSkills ? '收合為三選一' : '看全部 4 招'}</span>
                    {showAllSkills ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="space-y-1.5">
                  {visibleSkillIds.map((skillId) => {
                    const skill = LAMB_SKILLS[skillId];
                    const active = selectedSkillId === skillId;
                    return (
                      <button
                        key={skillId}
                        type="button"
                        onClick={() => handlePickSkill(skillId)}
                        className={`w-full rounded-md px-3 py-2 border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                          active
                            ? 'bg-[#261f12] border-[#e0b354] shadow-[0_0_14px_rgba(224,179,84,0.2)]'
                            : 'bg-[#151a29] border-[#2c3549] hover:border-[#6e5e3e]'
                        }`}
                      >
                        <div
                          className="w-7 h-7 rounded border flex items-center justify-center shrink-0 mt-0.5"
                          style={{
                            borderColor: `${skill.accentHex}70`,
                            backgroundColor: `${skill.accentHex}1c`,
                            color: skill.accentHex,
                          }}
                        >
                          <LambSkillIcon skillId={skillId} className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#f3efe6] truncate">
                              {skill.name}
                            </span>
                            {active ? (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#34d399] shrink-0">
                                <Check className="w-3.5 h-3.5" />
                                已裝備
                              </span>
                            ) : (
                              <span className="text-[10px] font-mono tabular-nums text-[#94a3b8] shrink-0">
                                {skill.cooldownSec}s
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#b5ae9f] mt-0.5 leading-snug">
                            {skill.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {abyssUnlockedNow && (
                <div className="rounded-lg bg-gradient-to-r from-[#241038]/95 via-[#2e1545]/95 to-[#291b10]/95 border border-[#e879f9]/70 px-3.5 py-2.5 text-center space-y-1 shadow-[0_0_24px_rgba(232,121,249,0.25)]">
                  <div className="inline-flex items-center gap-1.5 text-xs font-display font-black text-[#f5d0fe]">
                    <Sparkles className="w-3.5 h-3.5 text-[#facc15]" />
                    <span>大地裂開了……隱藏終章《沉默巴別深淵》現世！</span>
                  </div>
                  <p className="text-[11px] text-[#e2d8f0] leading-snug">
                    三隻小羊全數歸隊並喚醒牧者共鳴——可前往挑戰最終三階段深淵首領（亦已現身於章節選單）！
                  </p>
                </div>
              )}

              {mode === 'coop' && !isHost && nextStage && (!nextIsAbyss || abyssUnlockedNow) && (
                <p className="text-xs text-[#fde68a] text-center">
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
                  className={`w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg font-display font-black text-base transition-all cursor-pointer ${
                    nextIsAbyss
                      ? 'bg-gradient-to-r from-[#a855f7] via-[#e879f9] to-[#facc15] text-[#11101a] hover:brightness-110 shadow-[0_0_28px_rgba(232,121,249,0.45)]'
                      : 'bg-gradient-to-r from-[#eab308] to-[#facc15] text-[#11131a] hover:from-[#facc15] hover:to-[#fef08a] shadow-[0_0_24px_rgba(250,204,21,0.36)]'
                  }`}
                >
                  <span>
                    {nextIsAbyss
                      ? `踏入隱藏深淵：${nextStage.name}`
                      : `前往下一關：${nextStage.name}`}
                  </span>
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

      {/* SURPRISE ABYSS AWAKENING CUTSCENE (triggers once the exact moment all 3 lambs reunite!) */}
      {abyssRevealPhase !== 'none' && (
        <div
          className={`fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#07030e]/92 backdrop-blur-md ${
            abyssRevealPhase === 'tremor' ? 'animate-abyss-tremor' : ''
          }`}
          role="alertdialog"
          aria-modal="true"
          aria-label="隱藏終章覺醒"
        >
          {/* Violet-gold fissure flash across screen */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 animate-abyss-rift-flash"
            style={{
              background:
                'radial-gradient(circle at 50% 48%, rgba(232,121,249,0.52) 0%, rgba(147,51,234,0.28) 38%, transparent 72%)',
            }}
          />

          {abyssRevealPhase === 'tremor' ? (
            <div className="relative z-10 max-w-md w-full text-center space-y-4 px-5 py-8">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#2b0f3b] border-2 border-[#e879f9] text-[#facc15] shadow-[0_0_32px_rgba(232,121,249,0.75)] animate-pulse">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <div className="font-display text-2xl sm:text-3xl font-black text-[#f5d0fe] tracking-wider drop-shadow-[0_0_20px_rgba(232,121,249,0.85)]">
                ……轟隆！！大地裂開了！
              </div>
              <p className="text-sm text-[#e2d8f0] leading-relaxed">
                三隻迷途小羊全數重逢的聖言共鳴，震碎了巴別塔底最深處的古老封印……
              </p>
              <div className="h-0.5 w-48 mx-auto bg-gradient-to-r from-transparent via-[#e879f9] to-transparent animate-pulse" />
            </div>
          ) : (
            <div className="relative z-10 max-w-lg w-full rounded-xl overflow-hidden border-2 border-[#e879f9]/85 bg-[#120a1f] shadow-[0_0_64px_rgba(168,85,247,0.55)] animate-abyss-card-emerge">
              {/* Abyssal Rift Stage Backdrop + Rising Leviathan Boss */}
              <div
                className="relative h-56 sm:h-64 w-full overflow-hidden flex flex-col items-center justify-end pb-4"
                style={{ background: STAGE_FALLBACK_GRADIENTS.babel_abyss }}
              >
                <img
                  src={STAGE_BACKDROPS.babel_abyss}
                  alt={STAGES.babel_abyss.name}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#120a1f] via-[#120a1f]/35 to-[#090414]/65" />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 58%, rgba(232,121,249,0.38) 0%, rgba(250,204,21,0.12) 42%, transparent 72%)',
                  }}
                />
                <div className="absolute top-3 left-0 right-0 flex justify-center">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#210b30]/92 border border-[#e879f9]/80 text-[11px] font-display font-black text-[#fef08a] tracking-widest shadow-lg">
                    <Sparkles className="w-3.5 h-3.5 text-[#facc15]" />
                    <span>隱藏終章現世・未知深淵開啟</span>
                  </span>
                </div>
                <div className="relative z-10 animate-abyss-boss-rise">
                  <MonsterPixelSprite monsterKey="babel_leviathan" size={172} />
                </div>
              </div>

              <div className="p-5 sm:p-6 text-center space-y-4">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-[#e879f9] tracking-wider">
                    {STAGES.babel_abyss.chapter} · 真結局最終試煉
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-black text-[#f3efe6] drop-shadow-[0_0_16px_rgba(232,121,249,0.5)]">
                    {STAGES.babel_abyss.name}
                  </h3>
                  <div className="text-xs font-semibold text-[#fde68a]">
                    首領：{STAGES.babel_abyss.boss.name}（三階段・限時 5 分鐘）
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-[#d6cbe6] leading-relaxed">
                  原以為旅程已經落幕，吞噬失落言語的深淵巨獸卻在塔底甦醒！快為剛重逢的三隻小羊整裝技能，在三階決戰啟動「牧者共鳴」迎戰最終試煉吧！
                </p>

                <div className="space-y-2 pt-1">
                  {canAdvance && nextIsAbyss ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playBoost(2);
                          setAbyssRevealPhase('none');
                          onNextStage?.();
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-gradient-to-r from-[#a855f7] via-[#e879f9] to-[#facc15] text-[#11101a] font-display font-black text-base hover:brightness-110 shadow-[0_0_28px_rgba(232,121,249,0.5)] transition-all cursor-pointer"
                      >
                        <span>立即踏入深淵：{STAGES.babel_abyss.name}</span>
                        <ArrowRight className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playCursor();
                          setAbyssRevealPhase('none');
                        }}
                        className="w-full py-2 px-4 rounded-md border border-[#4c3468] text-xs font-semibold text-[#e2d8f0] hover:border-[#e879f9] hover:text-white transition-colors cursor-pointer"
                      >
                        先幫小羊裝備技能再出發
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playConfirm();
                        setAbyssRevealPhase('none');
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-gradient-to-r from-[#a855f7] via-[#e879f9] to-[#facc15] text-[#11101a] font-display font-black text-base hover:brightness-110 shadow-[0_0_28px_rgba(232,121,249,0.5)] transition-all cursor-pointer"
                    >
                      <span>前往裝備小羊技能・迎戰深淵</span>
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
