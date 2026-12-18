import { useState } from 'react';
import { ArrowLeft, Check, Heart, Info, Palette, Swords } from 'lucide-react';
import {
  getPoolSkinTheme,
  getTitleDef,
  type PoolSkinId,
  type TravelerTitleId,
} from '../shared/achievements.ts';
import { JOB_LIST } from '../shared/jobs.ts';
import { LAMB_STAGE_ORDER } from '../shared/lambPets.ts';
import type {
  DictionarySettings,
  JobId,
  LambStageId,
  StageId,
} from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { isAbyssUnlocked, loadRescuedLambs, type RescuedLambProgress } from '../utils/storage.ts';
import { AdventureChapterSelector } from './AdventureChapterSelector.tsx';
import { JOB_CORE_TAGS, JobDetailModal } from './DetailModals.tsx';
import { Hd2dAvatarButton } from './Hd2dAvatarButton.tsx';
import { LambFlockSummaryStrip, LambPetLoadoutModal } from './LambPetLoadoutModal.tsx';
import { HeroPixelSprite } from './PixelSprites.tsx';

interface SoloSetupViewProps {
  nickname: string;
  equippedTitleId: TravelerTitleId;
  equippedPoolSkinId: PoolSkinId;
  onOpenAchievements: (tab?: 'achievements' | 'titles' | 'skins') => void;
  onStartSolo: (params: {
    jobId: JobId;
    stageId: StageId;
    dictSettings: DictionarySettings;
  }) => void;
  onBack: () => void;
}

export function SoloSetupView({
  nickname,
  equippedTitleId,
  equippedPoolSkinId,
  onOpenAchievements,
  onStartSolo,
  onBack,
}: SoloSetupViewProps) {
  const [jobId, setJobId] = useState<JobId>('warrior');
  const [stageId, setStageId] = useState<StageId>('ancient_forest');
  const [inspectJobId, setInspectJobId] = useState<JobId | null>(null);
  const [dictSettings, setDictSettings] = useState<DictionarySettings>({
    general: true,
    bible: true,
    idiom: true,
  });

  const equippedTitle = getTitleDef(equippedTitleId);
  const equippedSkin = getPoolSkinTheme(equippedPoolSkinId);
  const [lambProgress, setLambProgress] = useState<RescuedLambProgress>(() => loadRescuedLambs());
  const [lambModalStage, setLambModalStage] = useState<LambStageId | null | undefined>(undefined);
  const rescuedLambCount = lambProgress.rescuedStageIds.length;
  const abyssUnlocked = isAbyssUnlocked(lambProgress);

  const toggleDict = (key: keyof DictionarySettings) => {
    const next = { ...dictSettings, [key]: !dictSettings[key] };
    if (!next.general && !next.bible && !next.idiom) return;
    sound.playCursor();
    setDictSettings(next);
  };

  return (
    <div className="max-w-[1220px] mx-auto px-4 sm:px-6 py-7">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#e0b354]/20">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-[#a6a092] hover:text-[#e0b354] mb-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            返回標題
          </button>
          <h1 className="font-display text-3xl font-bold text-[#f3efe6]">
            單人冒險
          </h1>
        </div>

        <div className="text-right space-y-1">
          <div className="text-xs text-[#b5ae9f]">
            <span
              className="font-display font-bold mr-1"
              style={{
                color: equippedTitle.colorHex,
                textShadow: `0 0 10px ${equippedTitle.glowHex}`,
              }}
            >
              《{equippedTitle.name}》
            </span>
            <span className="font-semibold text-[#f3efe6]">{nickname.trim() || '旅人'}</span>
          </div>
          <div className="flex items-center justify-end gap-2 text-[11px] text-[#94a3b8]">
            <span>
              卡池：<strong style={{ color: equippedSkin.accentHex }}>{equippedSkin.name}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                sound.playCursor();
                onOpenAchievements('skins');
              }}
              className="inline-flex items-center gap-1 text-[#fde68a] hover:text-white underline underline-offset-4 cursor-pointer"
            >
              <Palette className="w-3 h-3" />
              更換外觀
            </button>
          </div>
        </div>
      </div>

      {/* Step 1: Choose 1 of 6 Job Classes (Concise cards + Detail button) */}
      <section className="mt-6">
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="font-display text-lg font-bold text-[#e0b354]">
            01. 選擇職業
          </h2>
          <span className="text-xs text-[#94a3b8]">點擊「詳情」查看技能與被動</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {JOB_LIST.map((job) => {
            const active = job.id === jobId;
            return (
              <div key={job.id} className="relative">
                <Hd2dAvatarButton
                  accentHex={job.accentHex}
                  active={active}
                  onClick={() => {
                    sound.playCursor();
                    setJobId(job.id);
                  }}
                  className={`w-full text-left rounded-lg px-4 py-3.5 pr-16 border transition-all ${
                    active
                      ? 'bg-[#211d15]'
                      : 'bg-[#141824] border-[#2b3245] hover:border-[#5e523a]'
                  }`}
                  contentClassName="flex gap-3.5 items-center w-full"
                >
                  <div className="relative shrink-0">
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute -inset-1.5 rounded-full blur-md transition-opacity duration-300 ${
                        active ? 'opacity-90 animate-hd2d-halo' : 'opacity-20 group-hover:opacity-75'
                      }`}
                      style={{
                        background: `radial-gradient(circle, ${job.accentHex}75 0%, transparent 72%)`,
                      }}
                    />
                    <div
                      className="relative transition-transform duration-200 group-hover:scale-105"
                      style={{
                        filter: active
                          ? `drop-shadow(0 0 10px ${job.accentHex}cc)`
                          : `drop-shadow(0 0 5px ${job.accentHex}44)`,
                      }}
                    >
                      <HeroPixelSprite jobId={job.id} size={62} facing="right" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-base font-bold text-[#f3efe6] truncate">
                      {job.name}
                    </div>
                    <div
                      className="text-xs font-medium mt-0.5 truncate"
                      style={{ color: job.accentHex }}
                    >
                      {job.name}・{JOB_CORE_TAGS[job.id]}
                    </div>
                  </div>
                </Hd2dAvatarButton>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    sound.playCursor();
                    setInspectJobId(job.id);
                  }}
                  aria-label={`查看 ${job.name} 詳情`}
                  title={`查看 ${job.name} 技能與被動`}
                  className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 px-2 py-1 rounded bg-[#101420]/90 border border-[#3a4256] text-[11px] font-medium text-[#cbd5e1] hover:border-[#e0b354] hover:text-[#fef08a] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Info className="w-3 h-3" />
                  <span>詳情</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Step 2: Choose Stage & Dictionary Topics */}
      <section className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="font-display text-lg font-bold text-[#e0b354]">
              02. 選擇章節
            </h2>
            <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-[#fde68a]">
              <Heart className="w-3.5 h-3.5 text-[#fb7185] fill-[#fb7185]" />
              <span>
                已解救小羊 {rescuedLambCount}/{LAMB_STAGE_ORDER.length}
                {abyssUnlocked ? ' · 深淵已解鎖' : ''}
              </span>
            </span>
          </div>
          <AdventureChapterSelector
            stageId={stageId}
            onSelect={setStageId}
            partySize={1}
            mode="solo"
            layout="grid"
          />
        </div>

        {/* Dictionary Topic Toggles + Embark Button */}
        <div className="lg:col-span-4 flex flex-col justify-between hd2d-panel rounded-lg p-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#e0b354]">
              03. 詞庫主題
            </h2>

            <div className="mt-3.5 space-y-2">
              {(
                [
                  { key: 'general', title: '一般常用詞' },
                  { key: 'bible', title: '聖經詞語' },
                  { key: 'idiom', title: '四字成語' },
                ] as const
              ).map((item) => {
                const enabled = dictSettings[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleDict(item.key)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-md border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      enabled
                        ? 'bg-[#1c2334] border-[#e0b354]/65 text-[#f3efe6]'
                        : 'bg-[#12151f] border-[#2a3142] text-[#7b8499]'
                    }`}
                  >
                    <span className="text-sm font-semibold">{item.title}</span>
                    <span
                      className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                        enabled
                          ? 'bg-[#e0b354] border-[#fef08a] text-[#11131a]'
                          : 'border-[#475569]'
                      }`}
                    >
                      {enabled && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playBoost(2);
              onStartSolo({ jobId, stageId, dictSettings });
            }}
            className="mt-5 w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-md bg-[#e0b354] text-[#11131a] font-bold text-base hover:bg-[#f2ca70] shadow-[0_0_24px_rgba(224,179,84,0.3)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Swords className="w-5 h-5" />
            出發開戰
          </button>
        </div>
      </section>

      {/* Rescued Lamb Companions & Equipable Skills */}
      <section className="mt-6">
        <LambFlockSummaryStrip
          progress={lambProgress}
          onOpenLoadout={(stId) => setLambModalStage(stId ?? null)}
          helperNote="已解救的小羊將自動隨隊出戰，幫你補血、提示卡池詞語或破盾。"
        />
      </section>

      {inspectJobId && (
        <JobDetailModal
          jobId={inspectJobId}
          mode="solo"
          isSelected={inspectJobId === jobId}
          onSelect={setJobId}
          onClose={() => setInspectJobId(null)}
        />
      )}

      {lambModalStage !== undefined && (
        <LambPetLoadoutModal
          progress={lambProgress}
          initialStageId={lambModalStage ?? undefined}
          onChange={setLambProgress}
          onClose={() => setLambModalStage(undefined)}
        />
      )}
    </div>
  );
}
