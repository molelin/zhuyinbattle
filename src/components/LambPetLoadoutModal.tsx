import { useState } from 'react';
import {
  Check,
  Heart,
  LifeBuoy,
  Lightbulb,
  Lock,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import { STAGES } from '../shared/jobs.ts';
import {
  DEFAULT_LAMB_SKILL_BY_STAGE,
  LAMB_SKILL_LIST,
  LAMB_SKILLS,
  LAMB_STAGE_ORDER,
  LOST_LAMB_DEFS,
} from '../shared/lambPets.ts';
import type { LambSkillId, LambStageId } from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { setLambEquippedSkill, type RescuedLambProgress } from '../utils/storage.ts';
import { LostLambPixelSprite } from './LostLambRescueModal.tsx';

export function LambSkillIcon({
  skillId,
  className = 'w-4 h-4',
}: {
  skillId: LambSkillId;
  className?: string;
}) {
  switch (skillId) {
    case 'heal_nuzzle':
      return <Heart className={className} />;
    case 'revive_helper':
      return <LifeBuoy className={className} />;
    case 'word_hint':
      return <Lightbulb className={className} />;
    case 'shield_bonk':
      return <ShieldAlert className={className} />;
  }
}

interface LambPetLoadoutModalProps {
  progress: RescuedLambProgress;
  initialStageId?: LambStageId;
  onChange: (next: RescuedLambProgress) => void;
  onClose: () => void;
}

export function LambPetLoadoutModal({
  progress,
  initialStageId,
  onChange,
  onClose,
}: LambPetLoadoutModalProps) {
  const firstRescued: LambStageId =
    initialStageId ??
    LAMB_STAGE_ORDER.find((st) => progress.rescuedStageIds.includes(st)) ??
    'ancient_forest';
  const [activeStageId, setActiveStageId] = useState<LambStageId>(firstRescued);

  const activeLamb = LOST_LAMB_DEFS[activeStageId];
  const isRescued = progress.rescuedStageIds.includes(activeStageId);
  const equippedSkillId =
    progress.equippedSkills[activeStageId] ?? DEFAULT_LAMB_SKILL_BY_STAGE[activeStageId];

  const handleEquip = (skillId: LambSkillId) => {
    if (!isRescued) return;
    sound.playConfirm();
    const updated = setLambEquippedSkill(activeStageId, skillId);
    onChange(updated);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lamb-loadout-title"
      onClick={onClose}
    >
      <div
        className="hd2d-panel hd2d-frame-gold rounded-xl max-w-2xl w-full max-h-[92dvh] overflow-y-auto shadow-[0_24px_70px_rgba(0,0,0,0.82)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#e0b354]/25 flex items-center justify-between gap-3">
          <div>
            <h2
              id="lamb-loadout-title"
              className="font-display text-xl font-black text-[#fef08a]"
            >
              牧羊夥伴・小羊技能裝備
            </h2>
            <p className="text-xs text-[#9ea6b8] mt-0.5">
              已解救的小羊會自動隨隊出戰（單人與合作討伐生效），可隨時幫每隻小羊切換技能。
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playCursor();
              onClose();
            }}
            aria-label="關閉小羊技能裝備"
            className="p-2 rounded-md border border-[#3a4256] text-[#cbd5e1] hover:border-[#e0b354] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* 3 Lamb Selector Tabs */}
          <div className="grid grid-cols-3 gap-2.5">
            {LAMB_STAGE_ORDER.map((stId) => {
              const info = LOST_LAMB_DEFS[stId];
              const saved = progress.rescuedStageIds.includes(stId);
              const selected = activeStageId === stId;
              const skill =
                LAMB_SKILLS[progress.equippedSkills[stId] ?? DEFAULT_LAMB_SKILL_BY_STAGE[stId]];
              return (
                <button
                  key={stId}
                  type="button"
                  onClick={() => {
                    sound.playCursor();
                    setActiveStageId(stId);
                  }}
                  className={`rounded-lg p-2.5 sm:p-3 border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                    selected
                      ? 'bg-[#211c12] border-[#e0b354] shadow-[0_0_18px_rgba(224,179,84,0.22)]'
                      : saved
                        ? 'bg-[#141926] border-[#2c3549] hover:border-[#685a3d]'
                        : 'bg-[#10131d] border-[#222838] opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className={`shrink-0 ${saved ? '' : 'grayscale opacity-65'}`}>
                    <LostLambPixelSprite stageId={stId} rescued={saved} showHeart={false} size={52} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="font-display text-sm font-bold text-[#f3efe6] truncate">
                        {info.name}
                      </span>
                      {!saved && <Lock className="w-3 h-3 text-[#64748b] shrink-0" />}
                    </div>
                    <div
                      className="text-[11px] font-semibold truncate mt-0.5"
                      style={{ color: saved ? skill.accentHex : '#64748b' }}
                    >
                      {saved ? skill.shortTag : STAGES[stId].chapter}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Lamb Banner */}
          <div className="rounded-lg bg-[#121622] border border-[#2c3549] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className={`shrink-0 ${isRescued ? '' : 'grayscale opacity-70'}`}>
                <LostLambPixelSprite stageId={activeStageId} rescued={isRescued} showHeart={false} size={76} />
              </div>
              <div className="min-w-0">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="font-display text-lg font-black text-[#f3efe6]">
                    {activeLamb.name}
                  </span>
                  <span
                    className="text-xs font-semibold"
                    style={{ color: activeLamb.accentHex }}
                  >
                    {activeLamb.epithet}
                  </span>
                  <span className="text-[11px] text-[#94a3b8]">
                    · {activeLamb.personality}
                  </span>
                </div>
                <p className="text-[11px] text-[#aeb8cc] mt-1 leading-relaxed">
                  {activeLamb.woolStyle} — {activeLamb.signatureTrait}
                </p>
                {isRescued ? (
                  <p className="text-xs text-[#cbd5e1] mt-1">
                    目前裝備：
                    <strong style={{ color: LAMB_SKILLS[equippedSkillId].accentHex }}>
                      {LAMB_SKILLS[equippedSkillId].name}
                    </strong>
                  </p>
                ) : (
                  <p className="text-xs text-[#94a3b8] mt-1">
                    通關「{STAGES[activeStageId].chapter}・{STAGES[activeStageId].name}」並解救後即可裝備技能出戰。
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* 4-Skill Equip Grid */}
          <div>
            <div className="flex items-baseline justify-between mb-2.5">
              <h3 className="font-display text-sm font-bold text-[#e0b354]">
                可裝備技能（共 4 招，支援自由搭配）
              </h3>
              <span className="text-[11px] text-[#94a3b8]">
                可讓多隻小羊裝不同技能，或重複疊加
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {LAMB_SKILL_LIST.map((skill) => {
                const active = isRescued && equippedSkillId === skill.id;
                return (
                  <button
                    key={skill.id}
                    type="button"
                    disabled={!isRescued}
                    onClick={() => handleEquip(skill.id)}
                    className={`rounded-lg p-3 border text-left transition-all flex items-start gap-3 ${
                      active
                        ? 'bg-[#231d12] border-[#e0b354] shadow-[0_0_16px_rgba(224,179,84,0.2)] cursor-default'
                        : isRescued
                          ? 'bg-[#141824] border-[#2c3447] hover:border-[#6e5e3e] hover:bg-[#191f2e] cursor-pointer'
                          : 'bg-[#10131c] border-[#222838] opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <div
                      className="w-8 h-8 rounded-md border flex items-center justify-center shrink-0 mt-0.5"
                      style={{
                        borderColor: `${skill.accentHex}70`,
                        backgroundColor: `${skill.accentHex}1c`,
                        color: skill.accentHex,
                      }}
                    >
                      <LambSkillIcon skillId={skill.id} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#f3efe6] truncate">
                          {skill.name}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums shrink-0">
                          {active ? (
                            <span className="inline-flex items-center gap-0.5 text-[#34d399] font-bold">
                              <Check className="w-3.5 h-3.5" />
                              裝備中
                            </span>
                          ) : (
                            <span className="text-[#94a3b8]">{skill.cooldownSec}s</span>
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-[#b5ae9f] mt-1 leading-relaxed">
                        {skill.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-md bg-[#111521] border border-[#2a3245] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#b5ae9f]">
            <span>
              已解救的小羊會於單人冒險與多人合作討伐中隨隊出戰，自動依序施放裝備的技能。
            </span>
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                onClose();
              }}
              className="px-4 py-1.5 rounded-md bg-[#e0b354] text-[#11131a] font-bold text-xs hover:bg-[#f2ca70] transition-colors cursor-pointer whitespace-nowrap"
            >
              完成裝備
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface LambFlockSummaryStripProps {
  progress: RescuedLambProgress;
  onOpenLoadout: (stageId?: LambStageId) => void;
  title?: string;
  helperNote?: string;
}

export function LambFlockSummaryStrip({
  progress,
  onOpenLoadout,
  title = '隨隊小羊夥伴',
  helperNote,
}: LambFlockSummaryStripProps) {
  const rescuedCount = progress.rescuedStageIds.length;

  return (
    <div className="hd2d-panel rounded-lg p-3.5 sm:p-4 border border-[#e0b354]/35">
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Heart className="w-4 h-4 text-[#fb7185] fill-[#fb7185] shrink-0" />
          <h3 className="font-display text-sm sm:text-base font-bold text-[#e0b354] truncate">
            {title}
          </h3>
          <span className="text-xs font-mono tabular-nums text-[#cbd5e1]">
            {rescuedCount}/{LAMB_STAGE_ORDER.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            sound.playCursor();
            onOpenLoadout();
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1f1a10] border border-[#e0b354]/70 text-xs font-bold text-[#fde68a] hover:bg-[#2c2416] hover:border-[#facc15] transition-colors cursor-pointer whitespace-nowrap min-h-[36px]"
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>{rescuedCount > 0 ? '裝備小羊技能' : '預覽小羊技能'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {LAMB_STAGE_ORDER.map((stId) => {
          const info = LOST_LAMB_DEFS[stId];
          const saved = progress.rescuedStageIds.includes(stId);
          const skillId = progress.equippedSkills[stId] ?? DEFAULT_LAMB_SKILL_BY_STAGE[stId];
          const skill = LAMB_SKILLS[skillId];
          return (
            <button
              key={stId}
              type="button"
              onClick={() => {
                sound.playCursor();
                onOpenLoadout(stId);
              }}
              className={`rounded-md px-2.5 py-2 border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                saved
                  ? 'bg-[#171c2b] border-[#38435e] hover:border-[#e0b354]/70'
                  : 'bg-[#10131d] border-[#222838] opacity-70 hover:opacity-95'
              }`}
            >
              <div className={`shrink-0 ${saved ? '' : 'grayscale opacity-65'}`}>
                <LostLambPixelSprite stageId={stId} rescued={saved} showHeart={false} size={44} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#f3efe6] flex items-center gap-1">
                  <span className="truncate">{info.name}</span>
                  <span className="text-[10px] font-normal text-[#94a3b8] truncate">
                    · {info.epithet.replace('小羊', '')}
                  </span>
                  {!saved && <Lock className="w-3 h-3 text-[#64748b] shrink-0" />}
                </div>
                {saved ? (
                  <div
                    className="text-[11px] font-semibold truncate mt-0.5 flex items-center gap-1"
                    style={{ color: skill.accentHex }}
                  >
                    <LambSkillIcon skillId={skill.id} className="w-3 h-3 shrink-0" />
                    <span className="truncate">{skill.name}</span>
                  </div>
                ) : (
                  <div className="text-[11px] text-[#64748b] truncate mt-0.5">
                    通關{STAGES[stId].chapter}解救
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {helperNote && (
        <p className="mt-2 text-[11px] text-[#94a3b8]">
          {helperNote}
        </p>
      )}
    </div>
  );
}
