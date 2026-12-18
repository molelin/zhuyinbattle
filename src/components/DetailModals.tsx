import { useEffect } from 'react';
import { Check, Shield, Sparkles, Swords, X, Zap } from 'lucide-react';
import { JOBS, STAGES, getScaledBossPreview } from '../shared/jobs.ts';
import type { JobId, StageId } from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { STAGE_BACKDROPS, STAGE_FALLBACK_GRADIENTS } from '../utils/stageAssets.ts';
import { HeroPixelSprite, MonsterPixelSprite } from './PixelSprites.tsx';

export const JOB_CORE_TAGS: Record<JobId, string> = {
  warrior: '高防破盾',
  scholar: '星術爆發',
  cleric: '聖城治癒',
  hunter: '連射控場',
  thief: '速攻破甲',
  bard: '全隊增幅',
};

export const PVP_STAGE_TAGS: Record<StageId, string> = {
  ancient_forest: '古林螢火對決',
  ember_ruins: '熔岩神殿交鋒',
  astral_sanctum: '星輝穹頂決戰',
  babel_abyss: '巴別深淵終極戰',
};

const PVP_STAGE_NOTES: Record<StageId, string> = {
  ancient_forest: '迷霧古木間的 3 分鐘即時對決，晨曦薄霧與林間螢火隨戰況推移。',
  ember_ruins: '灼熱熔岩神殿中的正面交鋒，餘燼與熱風在決戰時刻席捲全場。',
  astral_sanctum: '星輝穹頂下的頂尖競技場，極光與星雨見證最強符文旅人。',
  babel_abyss: '崩裂巴別塔底的虛空競技場，深淵紫焰與黃金符文見證巔峰對決。',
};

export function getJobPassiveLabel(
  jobId: JobId,
  mode: 'solo' | 'coop' | 'pvp' = 'solo',
): string {
  if (mode === 'pvp' && jobId === 'warrior') {
    return '輸入 3 字以上長詞／成語／聖經時，額外追加 1 層破盾！';
  }
  if (mode === 'pvp' && jobId === 'thief') {
    return '輸入 3 字以上長詞／成語／聖經時，額外獲得 +1 能量！';
  }
  return JOBS[jobId].wordBonusSummary;
}

interface JobDetailModalProps {
  jobId: JobId;
  mode?: 'solo' | 'coop' | 'pvp';
  isSelected?: boolean;
  disabledSelect?: boolean;
  disabledReason?: string;
  onSelect?: (jobId: JobId) => void;
  onClose: () => void;
}

export function JobDetailModal({
  jobId,
  mode = 'solo',
  isSelected = false,
  disabledSelect = false,
  disabledReason,
  onSelect,
  onClose,
}: JobDetailModalProps) {
  const job = JOBS[jobId];
  const displayedHp = mode === 'pvp' ? Math.round(job.maxHp * 3.2) : job.maxHp;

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
      aria-labelledby="job-detail-title"
    >
      <div
        className="hd2d-panel rounded-xl p-5 sm:p-6 max-w-lg w-full max-h-[88vh] overflow-y-auto shadow-[0_24px_64px_rgba(0,0,0,0.75)] space-y-4"
        style={{ borderColor: `${job.accentHex}75` }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-3.5 border-b border-[#e0b354]/20">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className="relative shrink-0 p-1.5 rounded-lg bg-[#121622] border"
              style={{ borderColor: `${job.accentHex}55` }}
            >
              <HeroPixelSprite jobId={job.id} size={64} facing="right" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="job-detail-title"
                  className="font-display text-xl font-bold text-[#f3efe6]"
                >
                  {job.name}
                </h2>
                <span className="text-xs font-semibold" style={{ color: job.accentHex }}>
                  {job.title}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs font-mono tabular-nums text-[#94a3b8]">
                <span>HP {displayedHp}</span>
                <span aria-hidden="true">·</span>
                <span>攻擊 {job.atk}</span>
                <span aria-hidden="true">·</span>
                <span className="font-sans text-[#cbd5e1]">{JOB_CORE_TAGS[job.id]}</span>
              </div>
              <p className="mt-1.5 text-xs text-[#cbd5e1] leading-relaxed">
                {job.roleSummary}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playCursor();
              onClose();
            }}
            aria-label="關閉職業詳情"
            className="p-1.5 rounded-md border border-[#3b4459] text-[#cbd5e1] hover:text-white hover:border-[#e0b354] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Passive */}
        <div className="rounded-lg bg-[#121a20] border border-[#34d399]/30 px-3.5 py-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#34d399]">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>專屬組詞被動</span>
          </div>
          <p className="mt-1 text-xs text-[#d1fae5] leading-relaxed">
            {getJobPassiveLabel(job.id, mode)}
          </p>
        </div>

        {/* 3 Skills */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#e0b354]">職業技能（3 招）</div>
          <div className="space-y-2">
            {job.skills.map((skill) => (
              <div
                key={skill.id}
                className="rounded-lg bg-[#141824] border border-[#2b3245] px-3.5 py-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-[#f3efe6]">
                    {skill.name}
                  </span>
                  <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#cbd5e1]">
                    <span className="inline-flex items-center gap-0.5 text-[#facc15] font-semibold">
                      <Zap className="w-3 h-3" />
                      {skill.energyCost} 能量
                    </span>
                    {skill.kind === 'attack' || skill.kind === 'disrupt' || skill.kind === 'analyze' ? (
                      <>
                        <span aria-hidden="true" className="text-[#475569]">·</span>
                        <span>倍率 {skill.powerMultiplier.toFixed(2)}×</span>
                      </>
                    ) : null}
                    {skill.bonusBreak > 0 && (
                      <>
                        <span aria-hidden="true" className="text-[#475569]">·</span>
                        <span className="inline-flex items-center gap-0.5 text-[#38bdf8]">
                          <Shield className="w-3 h-3" />
                          破盾 +{skill.bonusBreak}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-xs text-[#b5ae9f] leading-relaxed">
                  {skill.description}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="pt-1 flex items-center justify-end gap-2.5">
          {disabledReason && (
            <span className="text-xs text-[#f59e0b] mr-auto">{disabledReason}</span>
          )}
          <button
            type="button"
            onClick={() => {
              sound.playCursor();
              onClose();
            }}
            className="px-4 py-2 rounded-md border border-[#3a4256] text-xs font-semibold text-[#cbd5e1] hover:border-[#e0b354] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            關閉
          </button>
          {onSelect && !isSelected && !disabledSelect && (
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                onSelect(job.id);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#e0b354] text-[#11131a] text-xs font-bold hover:bg-[#f2ca70] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              選擇此職業
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface StageDetailModalProps {
  stageId: StageId;
  mode?: 'solo' | 'coop' | 'pvp';
  partySize?: number;
  isSelected?: boolean;
  disabledSelect?: boolean;
  lockedReason?: string;
  onSelect?: (stageId: StageId) => void;
  onClose: () => void;
}

export function StageDetailModal({
  stageId,
  mode = 'solo',
  partySize = 1,
  isSelected = false,
  disabledSelect = false,
  lockedReason,
  onSelect,
  onClose,
}: StageDetailModalProps) {
  const stage = STAGES[stageId];
  const isPvp = mode === 'pvp';
  const effectiveParty = mode === 'coop' ? Math.max(2, partySize) : 1;
  const preview = getScaledBossPreview(stageId, effectiveParty);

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
      aria-labelledby="stage-detail-title"
    >
      <div
        className="hd2d-panel rounded-xl max-w-lg w-full max-h-[90dvh] overflow-y-auto border-[#e0b354]/55 shadow-[0_24px_64px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Banner */}
        <div
          className="relative h-36 w-full overflow-hidden"
          style={{ background: STAGE_FALLBACK_GRADIENTS[stage.id] }}
        >
          <img
            src={STAGE_BACKDROPS[stage.id]}
            alt={stage.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#12151f] via-[#12151f]/35 to-black/20" />
          {!isPvp && (
            <div className="absolute right-4 bottom-2 pointer-events-none animate-boss-hover">
              <MonsterPixelSprite monsterKey={stage.boss.key} size={92} />
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              sound.playCursor();
              onClose();
            }}
            aria-label="關閉章節詳情"
            className="absolute top-3 right-3 p-1.5 rounded-md bg-[#0e1017]/80 border border-[#3b4459] text-[#cbd5e1] hover:text-white hover:border-[#e0b354] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="absolute bottom-3 left-5 right-28">
            <div className="text-xs font-semibold text-[#e0b354]">
              {isPvp ? '即時競技場' : `${stage.chapter} · ${stage.difficulty}`}
            </div>
            <h2
              id="stage-detail-title"
              className="font-display text-2xl font-bold text-[#f3efe6]"
            >
              {stage.name}
            </h2>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-[#cbd5e1] leading-relaxed">
            {isPvp ? PVP_STAGE_NOTES[stage.id] : stage.description}
          </p>

          {!isPvp ? (
            <div className="rounded-lg bg-[#141824] border border-[#2b3245] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#e0b354]">
                  <Swords className="w-3.5 h-3.5" />
                  首領：{stage.boss.name}
                </span>
                <span className="text-[#94a3b8]">
                  {preview.scaling.tierLabel}
                  {mode === 'coop' ? `（${effectiveParty} 人動態）` : '（單人）'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-mono tabular-nums text-[#cbd5e1]">
                <div>血量：{preview.maxHp.toLocaleString()}</div>
                <div>攻擊：{preview.atk}</div>
                <div>
                  護盾：{preview.phase1Shields} → 二階 {preview.phase2Shields}
                  {preview.phase3Shields ? ` → 三階 ${preview.phase3Shields}` : ''}
                </div>
                <div>攻速：每 {preview.phase1AttackIntervalSec}s</div>
                <div className="col-span-2 text-[#fde68a]">
                  破防定身窗口：{(preview.scaling.breakDurationMs / 1000).toFixed(1)} 秒 · 限時{' '}
                  {stage.id === 'babel_abyss' ? '5' : '4'} 分鐘
                </div>
              </div>
              {stage.signatureMechanics.length > 0 && (
                <div className="pt-2 border-t border-[#252c3e] space-y-1.5">
                  <div className="text-[11px] font-bold text-[#e0b354]">魔王專屬特色</div>
                  {stage.signatureMechanics.map((m) => (
                    <div key={m.name} className="text-xs leading-relaxed text-[#cbd5e1]">
                      <span className="font-bold text-[#fef08a]">{m.name}</span>
                      <span className="text-[#94a3b8]"> · {m.phaseLabel}：</span>
                      <span className="text-[#cbd5e1]">{m.detail}</span>
                    </div>
                  ))}
                </div>
              )}
              {mode === 'coop' && (
                <p className="text-[11px] text-[#9ea6b8] pt-1 border-t border-[#252c3e]">
                  {preview.scaling.summary}
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-lg bg-[#141824] border border-[#2b3245] p-3.5 text-xs text-[#cbd5e1] space-y-1">
              <div className="font-bold text-[#e0b354]">競技場規則</div>
              <p className="text-[#9ea6b8] leading-relaxed">
                支援 1v1 或 2v2 限時 3 分鐘對戰，雙方角色 HP 自動提升至 3.2 倍，率先擊倒敵方全隊或時間結束總血量百分比領先者獲勝。
              </p>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5">
            {lockedReason && (
              <span className="text-xs text-[#e879f9] mr-auto">{lockedReason}</span>
            )}
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                onClose();
              }}
              className="px-4 py-2 rounded-md border border-[#3a4256] text-xs font-semibold text-[#cbd5e1] hover:border-[#e0b354] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              關閉
            </button>
            {onSelect && !isSelected && !disabledSelect && (
              <button
                type="button"
                onClick={() => {
                  sound.playCursor();
                  onSelect(stage.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#e0b354] text-[#11131a] text-xs font-bold hover:bg-[#f2ca70] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                選擇此章節
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
