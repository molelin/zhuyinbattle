import { useState } from 'react';
import { ArrowLeft, Check, Palette, Swords } from 'lucide-react';
import {
  getPoolSkinTheme,
  getTitleDef,
  type PoolSkinId,
  type TravelerTitleId,
} from '../shared/achievements.ts';
import { JOB_LIST, STAGE_LIST, getScaledBossPreview } from '../shared/jobs.ts';
import type {
  DictionarySettings,
  JobId,
  StageId,
} from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { STAGE_BACKDROPS, STAGE_FALLBACK_GRADIENTS } from '../utils/stageAssets.ts';
import { Hd2dAvatarButton } from './Hd2dAvatarButton.tsx';
import { HeroPixelSprite, MonsterPixelSprite } from './PixelSprites.tsx';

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
  const [dictSettings, setDictSettings] = useState<DictionarySettings>({
    general: true,
    bible: true,
    idiom: true,
  });

  const equippedTitle = getTitleDef(equippedTitleId);
  const equippedSkin = getPoolSkinTheme(equippedPoolSkinId);

  const toggleDict = (key: keyof DictionarySettings) => {
    const next = { ...dictSettings, [key]: !dictSettings[key] };
    if (!next.general && !next.bible && !next.idiom) return; // keep at least 1 enabled
    sound.playCursor();
    setDictSettings(next);
  };

  return (
    <div className="max-w-[1220px] mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#e0b354]/20">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-[#a6a092] hover:text-[#e0b354] mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            返回旅人起點
          </button>
          <h1 className="font-display text-3xl font-bold text-[#f3efe6]">
            單人冒險整備
          </h1>
          <p className="text-sm text-[#b5ae9f] mt-1">
            單人模式操作 <strong className="text-[#f3efe6]">1 位旅人</strong> 限時 3 分鐘挑戰單一大型首領；持續輸入詞彙集能、每詞解鎖 +1 注音，隨時施放技能！
          </p>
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
              卡池外觀：<strong style={{ color: equippedSkin.accentHex }}>{equippedSkin.name}</strong>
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

      {/* Step 1: Choose 1 of 6 Job Classes */}
      <section className="mt-7">
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="font-display text-lg font-bold text-[#e0b354]">
            01. 挑選你的旅人職業（六選一）
          </h2>
          <span className="text-xs text-[#94a3b8]">每種職業擁有專屬組詞被動與技能</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {JOB_LIST.map((job) => {
            const active = job.id === jobId;
            return (
              <Hd2dAvatarButton
                key={job.id}
                accentHex={job.accentHex}
                active={active}
                onClick={() => {
                  sound.playCursor();
                  setJobId(job.id);
                }}
                className={`text-left rounded-lg p-4 border transition-all ${
                  active
                    ? 'bg-[#211d15]'
                    : 'bg-[#141824] border-[#2b3245] hover:border-[#5e523a]'
                }`}
                contentClassName="flex gap-4 items-start w-full"
              >
                <div className="relative shrink-0 pt-1">
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute -inset-2 rounded-full blur-md transition-opacity duration-300 ${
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
                    <HeroPixelSprite jobId={job.id} size={78} facing="right" />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-base font-bold text-[#f3efe6]">
                      {job.name}
                    </span>
                    <span className="text-[11px]" style={{ color: job.accentHex }}>
                      {job.title}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#94a3b8] mt-1">
                    HP {job.maxHp} · 攻 {job.atk}
                  </div>
                  <p className="text-xs text-[#cbd5e1] mt-1.5 leading-relaxed">
                    {job.roleSummary}
                  </p>
                  <p className="text-[11px] text-[#34d399] mt-1.5 leading-snug">
                    {job.wordBonusSummary}
                  </p>
                </div>
              </Hd2dAvatarButton>
            );
          })}
        </div>
      </section>

      {/* Step 2: Choose Stage & Dictionary Topics */}
      <section className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <h2 className="font-display text-lg font-bold text-[#e0b354] mb-3">
            02. 選擇冒險章節
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {STAGE_LIST.map((stage) => {
              const active = stage.id === stageId;
              const preview = getScaledBossPreview(stage.id, 1);
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => {
                    sound.playCursor();
                    setStageId(stage.id);
                  }}
                  className={`text-left rounded-lg overflow-hidden border transition-all cursor-pointer flex flex-col ${
                    active
                      ? 'border-[#e0b354] bg-[#1d1c19] shadow-[0_0_20px_rgba(224,179,84,0.18)]'
                      : 'border-[#2b3245] bg-[#141824] hover:border-[#5e523a]'
                  }`}
                >
                  <div
                    className="relative h-32 w-full overflow-hidden"
                    style={{ background: STAGE_FALLBACK_GRADIENTS[stage.id] }}
                  >
                    <img
                      src={STAGE_BACKDROPS[stage.id]}
                      alt={stage.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#12151f] via-[#12151f]/25 to-transparent" />
                    <div className="absolute right-2 bottom-2 animate-boss-hover pointer-events-none">
                      <MonsterPixelSprite monsterKey={stage.boss.key} size={76} />
                    </div>
                    <div className="absolute bottom-2 left-3 right-20 flex flex-col gap-0.5 text-xs">
                      <span className="font-semibold text-[#e0b354]">{stage.chapter}</span>
                      <span className="text-[#cbd5e1] text-[11px]">{stage.difficulty}</span>
                    </div>
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="font-display text-base font-bold text-[#f3efe6]">
                        {stage.name}
                      </div>
                      <p className="text-xs text-[#a6a092] mt-1 leading-relaxed">
                        {stage.description}
                      </p>
                    </div>
                    <div className="mt-2.5 pt-2 border-t border-[#252c3e] space-y-0.5 text-[11px] text-[#94a3b8]">
                      <div>首領：{stage.boss.name}（限時 3 分鐘）</div>
                      <div className="font-mono tabular-nums text-[#cbd5e1]">
                        {preview.scaling.tierLabel} · HP {preview.maxHp.toLocaleString()} · 護盾 {preview.phase1Shields}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dictionary Topic Toggles + Embark Button */}
        <div className="lg:col-span-4 flex flex-col justify-between hd2d-panel rounded-lg p-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#e0b354]">
              03. 注音詞庫主題開關
            </h2>
            <p className="text-xs text-[#a6a092] mt-1">
              可自由開關本場戰鬥啟用的詞庫，怪物弱點也會自動對應已啟用的主題。
            </p>

            <div className="mt-4 space-y-2.5">
              {(
                [
                  {
                    key: 'general',
                    title: '一般常用詞',
                    desc: '2–3 字常用與冒險詞彙，節奏明快好上手',
                  },
                  {
                    key: 'bible',
                    title: '聖經詞語',
                    desc: '收錄人物、地名與信仰詞彙，聖職者享有共鳴加成',
                  },
                  {
                    key: 'idiom',
                    title: '四字成語',
                    desc: '四字成語集能快，學者再額外 +2 能量',
                  },
                ] as const
              ).map((item) => {
                const enabled = dictSettings[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleDict(item.key)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-md border flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                      enabled
                        ? 'bg-[#1c2334] border-[#e0b354]/65 text-[#f3efe6]'
                        : 'bg-[#12151f] border-[#2a3142] text-[#7b8499]'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold">{item.title}</div>
                      <div className="text-[11px] text-[#9ea6b8] mt-0.5">{item.desc}</div>
                    </div>
                    <span
                      className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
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
            className="mt-6 w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-md bg-[#e0b354] text-[#11131a] font-bold text-base hover:bg-[#f2ca70] shadow-[0_0_24px_rgba(224,179,84,0.3)] transition-colors cursor-pointer"
          >
            <Swords className="w-5 h-5" />
            單人啟程開戰
          </button>
        </div>
      </section>
    </div>
  );
}
