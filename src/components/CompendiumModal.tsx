import { useMemo, useState } from 'react';
import { BookOpen, Lightbulb, Loader2, Search, X } from 'lucide-react';
import {
  ALL_ZHUYIN_SYMBOLS,
  DICTIONARY,
  getCategoryLabel,
} from '../shared/dictionary.ts';
import {
  JOB_LIST,
  STAGE_LIST,
  STAGE_SIGNATURE_THEME_WEAKNESS,
} from '../shared/jobs.ts';
import type { StageId, WordCategory, WordVerificationResult } from '../shared/types.ts';
import { BOSS_PHASE_EVOLUTION_BY_STAGE } from '../utils/bossAwakenedSprites.ts';
import { loadBossAwakeningCodex } from '../utils/storage.ts';
import { verifyWordWithFallback } from '../utils/wordApiClient.ts';
import {
  HeroPixelSprite,
  MonsterPixelSprite,
  getBossFormLabel,
  type SpritePose,
} from './PixelSprites.tsx';

interface CompendiumModalProps {
  onClose: () => void;
}

export function CompendiumModal({ onClose }: CompendiumModalProps) {
  const [tab, setTab] = useState<'live' | 'words' | 'jobs' | 'bosses'>('live');
  const [categoryFilter, setCategoryFilter] = useState<'all' | WordCategory>('all');
  const [query, setQuery] = useState('');
  const [bossCodex] = useState(() => loadBossAwakeningCodex());
  const [previewPhaseByStage, setPreviewPhaseByStage] = useState<Record<StageId, 1 | 2 | 3>>({
    ancient_forest: 2,
    ember_ruins: 2,
    astral_sanctum: 2,
    babel_abyss: 2,
  });
  const [previewPoseByStage, setPreviewPoseByStage] = useState<Record<StageId, SpritePose>>({
    ancient_forest: 'normal',
    ember_ruins: 'normal',
    astral_sanctum: 'normal',
    babel_abyss: 'normal',
  });

  // Live Lookup state
  const [liveTerm, setLiveTerm] = useState('');
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveResult, setLiveResult] = useState<WordVerificationResult | null>(null);

  const filteredWords = useMemo(() => {
    const q = query.trim();
    return DICTIONARY.filter((entry) => {
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        entry.word.includes(q) ||
        entry.syllables.join('').includes(q) ||
        entry.meaning.includes(q)
      );
    });
  }, [categoryFilter, query]);

  const handleLiveLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const term = liveTerm.trim();
    if (!term) return;
    setLiveLoading(true);
    try {
      const data = await verifyWordWithFallback({
        word: term,
        poolSymbols: Array.from(ALL_ZHUYIN_SYMBOLS),
        dictSettings: { general: true, bible: true, idiom: true },
        usedWords: [],
        wildcardAllowance: 0,
      });
      setLiveResult(data);
    } catch {
      setLiveResult(null);
    } finally {
      setLiveLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="hd2d-panel hd2d-frame-gold rounded-lg w-full max-w-4xl max-h-[86vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#e0b354]/25">
          <div className="flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-[#e0b354]" />
            <h2 className="font-display text-xl font-bold text-[#f3efe6]">
              旅人典籍 · 教育部辭典、和合本聖經與六大職業
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded border border-[#3a4256] text-[#cbd5e1] hover:border-[#e0b354] hover:text-white cursor-pointer"
            aria-label="關閉圖鑑"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[#121622] border-b border-[#2a3142]">
          <div className="flex items-center gap-1 p-1 bg-[#1b202e] rounded-md">
            <button
              type="button"
              onClick={() => setTab('live')}
              className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'live'
                  ? 'bg-[#e0b354] text-[#11131a]'
                  : 'text-[#cbd5e1] hover:text-white'
              }`}
            >
              即時辭典＆聖經查詢
            </button>
            <button
              type="button"
              onClick={() => setTab('words')}
              className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'words'
                  ? 'bg-[#e0b354] text-[#11131a]'
                  : 'text-[#cbd5e1] hover:text-white'
              }`}
            >
              精選參考詞例
            </button>
            <button
              type="button"
              onClick={() => setTab('jobs')}
              className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'jobs'
                  ? 'bg-[#e0b354] text-[#11131a]'
                  : 'text-[#cbd5e1] hover:text-white'
              }`}
            >
              六大職業詳解
            </button>
            <button
              type="button"
              onClick={() => setTab('bosses')}
              className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'bosses'
                  ? 'bg-[#e0b354] text-[#11131a]'
                  : 'text-[#cbd5e1] hover:text-white'
              }`}
            >
              魔王覺醒圖鑑
            </button>
          </div>

          {tab === 'words' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-[#1b202e] rounded-md">
                {(['all', 'general', 'bible', 'idiom'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1 rounded text-xs transition-colors cursor-pointer whitespace-nowrap ${
                      categoryFilter === cat
                        ? 'bg-[#2c354b] text-[#f3efe6] font-semibold'
                        : 'text-[#94a3b8] hover:text-[#f3efe6]'
                    }`}
                  >
                    {cat === 'all' ? '全部' : getCategoryLabel(cat)}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#94a3b8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="篩選詞例…"
                  className="pl-8 pr-3 py-1.5 rounded bg-[#181d2b] border border-[#323b50] text-xs text-[#f3efe6] placeholder:text-[#64748b] focus:outline-none focus:border-[#e0b354] w-40"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'live' && (
            <div className="max-w-2xl mx-auto space-y-4">
              <p className="text-sm text-[#c7c0b0] leading-relaxed">
                本遊戲戰鬥中不限於固定詞表，所有輸入詞彙皆
                <strong className="text-[#f3efe6]">即時連線台灣教育部國語辭典（萌典）與信望愛和合本聖經</strong>
                核對讀音與收錄狀態。您可以在此先測試任意詞語、聖經經文詞彙或成語：
              </p>

              <form onSubmit={handleLiveLookup} className="flex gap-2.5">
                <input
                  type="text"
                  value={liveTerm}
                  onChange={(e) => setLiveTerm(e.target.value)}
                  placeholder="輸入任意繁體中文詞語（如：以馬內利、流奶與蜜、破釜沉舟、微風）"
                  className="flex-1 px-4 py-2.5 rounded-md bg-[#111520] border border-[#3c465e] text-sm text-[#f3efe6] placeholder:text-[#6f798f] focus:outline-none focus:border-[#e0b354]"
                />
                <button
                  type="submit"
                  disabled={liveLoading || !liveTerm.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#e0b354] text-[#11131a] font-bold text-sm hover:bg-[#f2ca70] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  {liveLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  即時查詢
                </button>
              </form>

              {liveResult && (
                <div className="rounded-lg bg-[#131826] border border-[#3b455e] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2a3245] pb-2.5">
                    <span className="font-display text-xl font-bold text-[#f3efe6]">
                      【{liveResult.word}】
                    </span>
                    <div className="flex items-center gap-3 text-xs">
                      <span
                        className={
                          liveResult.dictStatus === 'found' ? 'text-[#7dd3fc] font-semibold' : 'text-[#64748b]'
                        }
                      >
                        教育部辭典：{liveResult.dictStatus === 'found' ? '已收錄 ✓' : '未收錄'}
                      </span>
                      <span
                        className={
                          liveResult.bibleStatus === 'found' ? 'text-[#fde68a] font-semibold' : 'text-[#64748b]'
                        }
                      >
                        和合本聖經：{liveResult.bibleStatus === 'found' ? `已收錄（${liveResult.bibleRef}）✓` : '未收錄'}
                      </span>
                    </div>
                  </div>

                  {liveResult.charChecks.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {liveResult.charChecks.map((c, idx) => (
                        <span
                          key={`${c.ch}_${idx}`}
                          className="px-2.5 py-1 rounded bg-[#1b2234] border border-[#384461] text-xs text-[#e2e8f0]"
                        >
                          {c.ch} · {c.pron}
                        </span>
                      ))}
                    </div>
                  )}

                  {liveResult.dictDef && (
                    <div className="text-xs text-[#cbd5e1] leading-relaxed">
                      <strong className="text-[#7dd3fc]">辭典釋義：</strong>
                      {liveResult.dictDef}
                    </div>
                  )}

                  {liveResult.bibleSnippet && (
                    <div className="text-xs text-[#fde68a] leading-relaxed">
                      <strong>和合本經文（{liveResult.bibleRef}）：</strong>「{liveResult.bibleSnippet}」
                    </div>
                  )}

                  {!liveResult.valid && liveResult.errors.length > 0 && (
                    <div className="text-xs text-[#fda4af]">{liveResult.errors[0]}</div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'words' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredWords.map((entry) => (
                <div
                  key={entry.word}
                  className="rounded-md border p-3 bg-[#141824] border-[#283042]"
                >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-base font-bold text-[#f3efe6]">
                        {entry.word}
                      </span>
                      <span className="text-[11px] text-[#e0b354] whitespace-nowrap">
                        {getCategoryLabel(entry.category)} · 威力 {entry.basePower}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {entry.tiles.map((t, idx) => (
                        <span
                          key={`${entry.word}_${idx}`}
                          className="px-1.5 py-0.5 rounded bg-[#0f131d] border border-[#323b4f] text-xs font-medium text-[#dbeafe]"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                    <p className="mt-1.5 text-[11px] text-[#a39c8d] leading-relaxed">
                      {entry.bibleRef ? `[${entry.bibleRef}] ` : ''}
                      {entry.meaning}
                    </p>
                </div>
              ))}
            </div>
          )}

          {tab === 'jobs' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {JOB_LIST.map((job) => (
                <div
                  key={job.id}
                  className="rounded-md bg-[#141824] border border-[#2d3548] p-4 flex gap-4"
                >
                  <div className="shrink-0 flex flex-col items-center justify-start pt-1">
                    <div className="relative">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-2 rounded-full blur-md opacity-70 animate-hd2d-halo"
                        style={{
                          background: `radial-gradient(circle, ${job.accentHex}66 0%, transparent 72%)`,
                        }}
                      />
                      <div
                        className="relative"
                        style={{ filter: `drop-shadow(0 0 8px ${job.accentHex}99)` }}
                      >
                        <HeroPixelSprite jobId={job.id} size={72} facing="right" />
                      </div>
                    </div>
                    <div className="mt-2 text-[11px] font-mono tabular-nums text-[#94a3b8] text-center">
                      HP {job.maxHp} · 攻 {job.atk}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <h3 className="font-display text-lg font-bold text-[#f3efe6]">
                        {job.name}
                      </h3>
                      <span className="text-xs text-[#e0b354]">{job.title}</span>
                    </div>
                    <p className="text-xs text-[#cbd5e1] mt-1">{job.roleSummary}</p>
                    <p className="text-xs text-[#34d399] mt-1.5 font-medium">
                      組詞被動：{job.wordBonusSummary}
                    </p>
                    <div className="mt-2.5 space-y-1 border-t border-[#2a3245] pt-2">
                      {job.skills.map((s) => (
                        <div key={s.id} className="text-[11px] text-[#b5ae9f]">
                          <strong className="text-[#f3efe6]">{s.name}</strong>
                          <span className="text-[#38bdf8] font-mono ml-1">({s.energyCost} 能量)</span>：
                          {s.description}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'bosses' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#a39c8d]">
                <span>
                  點擊下方形態按鈕可即時切換欣賞各關魔王「通常態」與「覺醒進化態」HD-2D 立繪，並查看新手破防攻略。
                </span>
                <span className="font-mono tabular-nums text-[#e0b354]">
                  本機已見證覺醒：
                  {
                    STAGE_LIST.filter((st) => (bossCodex[st.id]?.maxPhaseSeen ?? 0) >= 2).length
                  }{' '}
                  / {STAGE_LIST.length}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {STAGE_LIST.map((stage) => {
                  const evoMeta = BOSS_PHASE_EVOLUTION_BY_STAGE[stage.id];
                  const codexEntry = bossCodex[stage.id];
                  const activePhase = previewPhaseByStage[stage.id] ?? 2;
                  const activePose = previewPoseByStage[stage.id] ?? 'normal';
                  const maxPhaseSeen = codexEntry?.maxPhaseSeen ?? 0;
                  const victories = codexEntry?.victories ?? 0;
                  const sigWeakness = STAGE_SIGNATURE_THEME_WEAKNESS[stage.id];
                  const formLabel = getBossFormLabel(stage.boss.key, activePhase);
                  const phaseOptions: Array<{ phase: 1 | 2 | 3; label: string }> =
                    stage.id === 'babel_abyss'
                      ? [
                          { phase: 1, label: '一階' },
                          { phase: 2, label: '二階覺醒' },
                          { phase: 3, label: '三階終末' },
                        ]
                      : [
                          { phase: 1, label: '一階通常' },
                          { phase: 2, label: '二階狂暴' },
                        ];
                  const poseOptions: Array<{ pose: SpritePose; label: string }> = [
                    { pose: 'normal', label: '待機' },
                    { pose: 'attack', label: '攻擊' },
                    { pose: 'hit', label: '受擊' },
                  ];

                  const haloHex =
                    activePhase === 3
                      ? '#facc15'
                      : activePhase === 2
                        ? evoMeta.phase2PrimaryHex
                        : '#94a3b8';

                  const previewAnimClass =
                    activePose === 'normal'
                      ? activePhase >= 2 && stage.boss.key === 'forest_treant'
                        ? 'animate-boss-p2-idle-treant'
                        : activePhase >= 2 && stage.boss.key === 'ember_drake'
                          ? 'animate-boss-p2-idle-drake'
                          : activePhase >= 2 && stage.boss.key === 'astral_archon'
                            ? 'animate-boss-p2-idle-archon'
                            : 'animate-boss-hover'
                      : '';

                  return (
                    <div
                      key={stage.id}
                      className="rounded-md bg-[#141824] border border-[#2d3548] p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[11px] text-[#94a3b8]">
                            <span>{stage.chapter}</span>
                            <span aria-hidden="true">·</span>
                            <span>{stage.name}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-[#e0b354]">
                              {victories > 0
                                ? `已討伐 ${victories} 次`
                                : maxPhaseSeen >= 2
                                  ? '已見證覺醒'
                                  : '攻略預覽中'}
                            </span>
                          </div>
                          <h3 className="font-display text-lg font-bold text-[#f3efe6] mt-0.5">
                            {stage.boss.name}
                          </h3>
                          <div
                            className="text-xs font-semibold mt-0.5"
                            style={{ color: activePhase >= 2 ? evoMeta.phase2RimHex : '#cbd5e1' }}
                          >
                            目前形態：{formLabel}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 p-0.5 bg-[#0e121d] rounded border border-[#2a3245] shrink-0">
                          {phaseOptions.map((opt) => (
                            <button
                              key={opt.phase}
                              type="button"
                              onClick={() =>
                                setPreviewPhaseByStage((prev) => ({
                                  ...prev,
                                  [stage.id]: opt.phase,
                                }))
                              }
                              className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                activePhase === opt.phase
                                  ? 'bg-[#e0b354] text-[#11131a]'
                                  : 'text-[#cbd5e1] hover:text-white'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="shrink-0 flex flex-col items-center gap-1.5">
                          <div className="relative w-28 h-28 rounded-md bg-[#0b0e17] border border-[#252d40] flex items-center justify-center overflow-hidden">
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-2 rounded-full blur-md opacity-55"
                              style={{
                                background: `radial-gradient(circle, ${haloHex}66 0%, transparent 72%)`,
                              }}
                            />
                            <div
                              key={`${stage.id}_${activePhase}_${activePose}`}
                              className={`relative z-10 ${previewAnimClass}`}
                            >
                              <MonsterPixelSprite
                                monsterKey={stage.boss.key}
                                size={96}
                                facing="left"
                                pose={activePose}
                                bossPhase={activePhase}
                              />
                            </div>
                          </div>
                          <div className="flex items-center gap-0.5 p-0.5 bg-[#0e121d] rounded border border-[#262e42]">
                            {poseOptions.map((opt) => (
                              <button
                                key={opt.pose}
                                type="button"
                                onClick={() =>
                                  setPreviewPoseByStage((prev) => ({
                                    ...prev,
                                    [stage.id]: opt.pose,
                                  }))
                                }
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                  activePose === opt.pose
                                    ? 'bg-[#2a334a] text-[#fde68a]'
                                    : 'text-[#94a3b8] hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                          <div className="text-[#cbd5e1] leading-relaxed">
                            {activePhase === 3
                              ? evoMeta.phase3Subtitle ?? evoMeta.phase2Subtitle
                              : activePhase === 2
                                ? evoMeta.phase2Subtitle
                                : stage.description}
                          </div>
                          <div className="text-[11px] text-[#facc15]">
                            專屬破盾弱點：{sigWeakness.shortLabel}（{sigWeakness.label.replace(/^弱：/, '')}）
                          </div>
                          <div className="text-[11px] text-[#94a3b8]">
                            二階必殺特寫：{evoMeta.phase2SignatureUltimates.join('、')}
                          </div>
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-[#262e42] flex items-start gap-2 text-xs text-[#fef08a]">
                        <Lightbulb className="w-4 h-4 text-[#facc15] shrink-0 mt-0.5" />
                        <span className="leading-relaxed">
                          {activePhase === 3
                            ? evoMeta.phase3FriendlyTip ?? evoMeta.phase2FriendlyTip
                            : evoMeta.phase2FriendlyTip}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
