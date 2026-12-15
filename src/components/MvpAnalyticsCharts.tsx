import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Coffee,
  Crown,
  Flame,
  PieChart,
  Radar,
  Sparkles,
  Timer,
} from 'lucide-react';
import { JOBS } from '../shared/jobs.ts';
import type {
  BattleMvpSummary,
  BattleState,
  CombatantRankingRow,
  CreativeAwardTone,
} from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { HeroPixelSprite } from './PixelSprites.tsx';

type MetricTab = 'damage' | 'break' | 'sustain' | 'lexicon';

const RADAR_AXES: Array<{
  key: keyof CombatantRankingRow['radar'];
  label: string;
  color: string;
}> = [
  { key: 'offense', label: '火力', color: '#fb7185' },
  { key: 'breakControl', label: '破盾', color: '#facc15' },
  { key: 'sustain', label: '續航', color: '#34d399' },
  { key: 'support', label: '支援', color: '#c084fc' },
  { key: 'lexicon', label: '詞速', color: '#38bdf8' },
];

const METRIC_TABS: Array<{ id: MetricTab; label: string; accent: string }> = [
  { id: 'damage', label: '總傷害', accent: '#fb7185' },
  { id: 'break', label: '破盾・BREAK', accent: '#facc15' },
  { id: 'sustain', label: '治療＆護盾', accent: '#34d399' },
  { id: 'lexicon', label: '詞彙＆技能', accent: '#38bdf8' },
];

const AWARD_TONE_STYLES: Record<
  CreativeAwardTone,
  {
    card: string;
    tag: string;
    title: string;
    iconColor: string;
  }
> = {
  gold: {
    card: 'bg-gradient-to-br from-[#271f11] via-[#171824] to-[#111420] border-[#e0b354]/70',
    tag: 'bg-[#3b2c10] text-[#fde047] border-[#facc15]/50',
    title: 'text-[#fef08a]',
    iconColor: '#facc15',
  },
  hype: {
    card: 'bg-gradient-to-br from-[#1b1f33] via-[#131724] to-[#0f1320] border-[#38bdf8]/55',
    tag: 'bg-[#10253b] text-[#7dd3fc] border-[#38bdf8]/45',
    title: 'text-[#bae6fd]',
    iconColor: '#38bdf8',
  },
  funny: {
    card: 'bg-gradient-to-br from-[#1d172e] via-[#141724] to-[#0f1320] border-[#a78bfa]/50',
    tag: 'bg-[#261a3d] text-[#d8b4fe] border-[#a78bfa]/45',
    title: 'text-[#e9d5ff]',
    iconColor: '#c084fc',
  },
  roast: {
    card: 'bg-gradient-to-br from-[#2a1719] via-[#171520] to-[#10121c] border-[#fb7185]/60 border-dashed',
    tag: 'bg-[#3c151d] text-[#fda4af] border-[#fb7185]/55',
    title: 'text-[#fecdd3]',
    iconColor: '#fb7185',
  },
};

/** Smooth ease-out progress 0 -> 1 triggered whenever resetKey changes */
function useEaseProgress(durationMs: number, resetKey: string | number): number {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    setProgress(0);

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setProgress(eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [durationMs, resetKey]);

  return progress;
}

function getRadarPoint(
  cx: number,
  cy: number,
  radius: number,
  axisIdx: number,
  totalAxes: number,
): { x: number; y: number } {
  const angle = -Math.PI / 2 + (axisIdx * Math.PI * 2) / totalAxes;
  return {
    x: cx + Math.cos(angle) * radius,
    y: cy + Math.sin(angle) * radius,
  };
}

interface MvpAnalyticsChartsProps {
  mvpSummary: BattleMvpSummary;
  battle: BattleState;
  myCombatantId: string | null;
  replayKey: number;
}

export function MvpAnalyticsCharts({
  mvpSummary,
  battle,
  myCombatantId,
  replayKey,
}: MvpAnalyticsChartsProps) {
  const rankings = mvpSummary.rankings;
  const mvpRow = rankings.find((r) => r.isMvp) ?? rankings[0];
  const isMulti = rankings.length > 1;

  const [selectedId, setSelectedId] = useState<string>(
    myCombatantId && rankings.some((r) => r.combatantId === myCombatantId)
      ? myCombatantId
      : mvpRow?.combatantId ?? '',
  );
  const [metricTab, setMetricTab] = useState<MetricTab>('damage');
  const [donutScope, setDonutScope] = useState<'all' | 'selected'>(isMulti ? 'all' : 'selected');

  const selectedRow =
    rankings.find((r) => r.combatantId === selectedId) ?? mvpRow ?? rankings[0];

  const radarProgress = useEaseProgress(680, `${replayKey}_${selectedRow?.combatantId ?? ''}`);
  const barProgress = useEaseProgress(640, `${replayKey}_${metricTab}`);
  const donutProgress = useEaseProgress(740, `${replayKey}_${donutScope}_${selectedRow?.combatantId ?? ''}`);

  // Word mix totals for Donut Chart
  const wordMixData = useMemo(() => {
    if (donutScope === 'selected' && selectedRow) {
      const m = selectedRow.wordMix;
      const total = m.general + m.idiom + m.bible;
      return {
        label: selectedRow.name,
        general: m.general,
        idiom: m.idiom,
        bible: m.bible,
        total,
        bestWord: selectedRow.stats.bestWord,
        bestWordDamage: selectedRow.stats.bestWordDamage ?? selectedRow.stats.highestSingleHit,
      };
    }

    let general = 0;
    let idiom = 0;
    let bible = 0;
    let bestWord: string | undefined;
    let bestWordDamage = 0;
    for (const r of rankings) {
      general += r.wordMix.general;
      idiom += r.wordMix.idiom;
      bible += r.wordMix.bible;
      const dmg = r.stats.bestWordDamage ?? r.stats.highestSingleHit;
      if (r.stats.bestWord && dmg >= bestWordDamage) {
        bestWord = r.stats.bestWord;
        bestWordDamage = dmg;
      }
    }
    return {
      label: '全場總計',
      general,
      idiom,
      bible,
      total: general + idiom + bible,
      bestWord,
      bestWordDamage,
    };
  }, [donutScope, rankings, selectedRow]);

  // Contribution Bar Chart items (multi-hero comparison OR solo 4-axis breakdown)
  const barItems = useMemo(() => {
    if (!isMulti && selectedRow) {
      const s = selectedRow.stats;
      const sustain = s.healingDone + s.shieldGranted;
      const rows = [
        {
          id: 'solo_dmg',
          label: '總輸出傷害',
          sub: s.bestWord ? `神詞【${s.bestWord}】` : `最高單擊 ${s.highestSingleHit}`,
          value: s.damageDealt,
          display: `${Math.round(s.damageDealt * barProgress).toLocaleString()}`,
          color: '#fb7185',
          pct: selectedRow.radar.offense,
        },
        {
          id: 'solo_brk',
          label: '破盾＆弱點',
          sub: `BREAK ${s.breaksTriggered} 次 · 弱點 ${s.weaknessHits} 次`,
          value: s.shieldsBroken,
          display: `${Math.round(s.shieldsBroken * barProgress)} 層`,
          color: '#facc15',
          pct: selectedRow.radar.breakControl,
        },
        {
          id: 'solo_sus',
          label: '治療＆護盾',
          sub: `治療 ${s.healingDone} · 護盾 ${s.shieldGranted}`,
          value: sustain,
          display: `${Math.round(sustain * barProgress).toLocaleString()}`,
          color: '#34d399',
          pct: selectedRow.radar.sustain,
        },
        {
          id: 'solo_lex',
          label: '詠唱詞彙＆技能',
          sub: `施放技能 ${s.skillsCast} 次`,
          value: selectedRow.wordsSubmitted,
          display: `${Math.round(selectedRow.wordsSubmitted * barProgress)} 詞`,
          color: '#38bdf8',
          pct: selectedRow.radar.lexicon,
        },
      ];
      return { isSoloBreakdown: true as const, soloRows: rows, heroRows: [] };
    }

    const getVal = (row: CombatantRankingRow): number => {
      if (metricTab === 'damage') return row.stats.damageDealt;
      if (metricTab === 'break') return row.stats.shieldsBroken + row.stats.breaksTriggered * 2;
      if (metricTab === 'sustain') return row.stats.healingDone + row.stats.shieldGranted;
      return row.wordsSubmitted + row.stats.skillsCast;
    };

    const maxVal = Math.max(1, ...rankings.map(getVal));
    const totalVal = Math.max(1, rankings.reduce((sum, r) => sum + getVal(r), 0));

    const heroRows = rankings.map((row) => {
      const raw = getVal(row);
      const pctOfMax = raw > 0 ? Math.max(8, Math.round((raw / maxVal) * 100)) : 3;
      const sharePct = Math.round((raw / totalVal) * 100);
      const animRaw = Math.round(raw * barProgress);

      let valueLabel = '';
      let subLabel = '';
      if (metricTab === 'damage') {
        valueLabel = `${animRaw.toLocaleString()}`;
        subLabel = `佔全場 ${sharePct}%`;
      } else if (metricTab === 'break') {
        valueLabel = `${Math.round(row.stats.shieldsBroken * barProgress)} 層`;
        subLabel = `BREAK ${row.stats.breaksTriggered} 次`;
      } else if (metricTab === 'sustain') {
        valueLabel = raw > 0 ? `${animRaw.toLocaleString()}` : '0';
        subLabel =
          raw > 0
            ? `補 ${row.stats.healingDone} / 盾 ${row.stats.shieldGranted}`
            : '純輸出不奶人';
      } else {
        valueLabel = `${Math.round(row.wordsSubmitted * barProgress)} 詞`;
        subLabel = `技能 ${row.stats.skillsCast} 次`;
      }

      return {
        row,
        raw,
        pctOfMax,
        valueLabel,
        subLabel,
      };
    });

    return { isSoloBreakdown: false as const, soloRows: [], heroRows };
  }, [isMulti, selectedRow, rankings, metricTab, barProgress]);

  if (!selectedRow) return null;

  const selectedJob = selectedRow.jobId ? JOBS[selectedRow.jobId] : null;
  const selectedColor = selectedJob?.accentHex ?? '#e0b354';

  // Radar Geometry
  const radarCx = 120;
  const radarCy = 108;
  const radarR = 72;
  const buildPolygonPoints = (scores: CombatantRankingRow['radar'], scale: number) =>
    RADAR_AXES.map((axis, idx) => {
      const val = (scores[axis.key] / 100) * radarR * scale;
      const pt = getRadarPoint(radarCx, radarCy, val, idx, RADAR_AXES.length);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    }).join(' ');

  // Donut Geometry
  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = useMemo(() => {
    const segs = [
      { key: 'general', label: '一般詞彙', count: wordMixData.general, color: '#38bdf8' },
      { key: 'idiom', label: '四字成語', count: wordMixData.idiom, color: '#a78bfa' },
      { key: 'bible', label: '聖經詞彙', count: wordMixData.bible, color: '#facc15' },
    ];
    const total = Math.max(1, wordMixData.total);
    let offset = 0;
    return segs.map((s) => {
      const frac = wordMixData.total > 0 ? s.count / total : 0;
      const length = frac * donutCircumference;
      const currentOffset = offset;
      offset += length;
      return {
        ...s,
        pct: wordMixData.total > 0 ? Math.round(frac * 100) : 0,
        length,
        offset: currentOffset,
      };
    });
  }, [wordMixData, donutCircumference]);

  const activeMetricMeta = METRIC_TABS.find((t) => t.id === metricTab) ?? METRIC_TABS[0];

  return (
    <div className="space-y-3">
      {/* SECTION 1 (DIRECTLY BELOW MVP): ANIMATED INTERACTIVE CONTRIBUTION BAR CHART */}
      <div className="rounded-lg bg-[#0f131f] border border-[#2a334a] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#e0b354]">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{isMulti ? '全隊貢獻動態長條圖' : '個人戰力貢獻長條圖'}</span>
          </div>

          {isMulti && (
            <div className="flex flex-wrap items-center gap-1">
              {METRIC_TABS.map((tab) => {
                const active = metricTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      sound.playCursor();
                      setMetricTab(tab.id);
                    }}
                    style={
                      active
                        ? {
                            borderColor: tab.accent,
                            backgroundColor: `${tab.accent}22`,
                            color: '#ffffff',
                          }
                        : undefined
                    }
                    className={`px-2.5 py-1 rounded border text-[11px] font-semibold transition-all cursor-pointer ${
                      active
                        ? ''
                        : 'border-[#273046] bg-[#131826] text-[#9aa5bd] hover:border-[#64748b] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          {barItems.isSoloBreakdown
            ? barItems.soloRows.map((item) => (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-[#f3efe6]">{item.label}</span>
                      <span className="text-[10px] text-[#8e9ab0] truncate">{item.sub}</span>
                    </div>
                    <span
                      className="font-mono tabular-nums font-bold shrink-0"
                      style={{ color: item.color }}
                    >
                      {item.display}
                    </span>
                  </div>
                  <div className="relative h-3 w-full rounded-full bg-[#171d2e] border border-[#242d44] overflow-hidden">
                    <div
                      className="relative h-full rounded-full overflow-hidden"
                      style={{
                        width: `${Math.max(4, Math.round(item.pct * barProgress))}%`,
                        background: `linear-gradient(90deg, ${item.color}99 0%, ${item.color} 100%)`,
                      }}
                    >
                      <span className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-mvp-bar-sheen" />
                    </div>
                  </div>
                </div>
              ))
            : barItems.heroRows.map(({ row, pctOfMax, valueLabel, subLabel }) => {
                const rowJob = row.jobId ? JOBS[row.jobId] : null;
                const barHex = rowJob?.accentHex ?? activeMetricMeta.accent;
                const isSelected = row.combatantId === selectedRow.combatantId;
                const isMeRow = row.combatantId === myCombatantId;
                const toneStyle = AWARD_TONE_STYLES[row.awardTone];

                return (
                  <button
                    key={row.combatantId}
                    type="button"
                    onClick={() => {
                      sound.playCursor();
                      setSelectedId(row.combatantId);
                    }}
                    className={`w-full text-left rounded-md p-2 border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#1a1f31] border-[#e0b354]/65'
                        : 'bg-[#121624]/85 border-[#222a3f] hover:border-[#3e4b6b]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="shrink-0 w-8 h-8 rounded bg-[#0c101b] border border-[#29324a] flex items-center justify-center overflow-hidden">
                        <HeroPixelSprite jobId={row.jobId ?? 'warrior'} size={28} facing="right" />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {row.isMvp && <Crown className="w-3.5 h-3.5 text-[#facc15] shrink-0" />}
                            <span className="font-bold text-[#f3efe6] truncate max-w-[115px]">
                              {row.name}
                            </span>
                            {isMeRow && (
                              <span className="text-[10px] text-[#fde047] font-bold">(你)</span>
                            )}
                            {row.isBot && (
                              <span className="text-[10px] font-mono text-[#7dd3fc]">[AI]</span>
                            )}
                            {battle.mode === 'pvp' && (
                              <span
                                className={`text-[10px] font-bold ${
                                  row.team === 'red' ? 'text-[#fb7185]' : 'text-[#38bdf8]'
                                }`}
                              >
                                {row.team === 'red' ? '紅' : '藍'}
                              </span>
                            )}
                            <span
                              className={`hidden sm:inline-block px-2 py-0.5 rounded border text-xs font-bold ${toneStyle.tag}`}
                            >
                              《{row.awardTitle}》
                            </span>
                          </div>

                          <div className="font-mono tabular-nums text-right shrink-0">
                            <span className="font-bold" style={{ color: activeMetricMeta.accent }}>
                              {valueLabel}
                            </span>
                            <span className="text-[10px] text-[#8e9ab0] ml-1.5">{subLabel}</span>
                          </div>
                        </div>

                        <div className="relative h-2.5 w-full rounded-full bg-[#0b0e18] border border-[#222a3f] overflow-hidden">
                          <div
                            className="relative h-full rounded-full overflow-hidden"
                            style={{
                              width: `${Math.max(3, Math.round(pctOfMax * barProgress))}%`,
                              background: `linear-gradient(90deg, ${barHex}aa 0%, ${activeMetricMeta.accent} 100%)`,
                              boxShadow: `0 0 10px ${barHex}55`,
                            }}
                          >
                            <span className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-mvp-bar-sheen" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
        </div>
      </div>

      {/* SECTION 2: 5-AXIS RADAR CHART + WORD MIX DONUT CHART */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        {/* CHART 2: 5-AXIS RADAR CHART */}
        <div className="md:col-span-6 rounded-lg bg-[#0f131f] border border-[#2a334a] p-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#e0b354]">
              <Radar className="w-3.5 h-3.5" />
              <span>五維戰力雷達</span>
            </div>
            <span className="text-[10px] font-mono text-[#94a3b8]">
              {isMulti ? '點選旅人切換對比' : '綜合戰力分佈'}
            </span>
          </div>

          {isMulti && (
            <div className="flex flex-wrap gap-1">
              {rankings.map((r) => {
                const active = r.combatantId === selectedRow.combatantId;
                const j = r.jobId ? JOBS[r.jobId] : null;
                return (
                  <button
                    key={r.combatantId}
                    type="button"
                    onClick={() => {
                      sound.playCursor();
                      setSelectedId(r.combatantId);
                    }}
                    style={
                      active
                        ? {
                            borderColor: j?.accentHex ?? '#e0b354',
                            backgroundColor: `${j?.accentHex ?? '#e0b354'}24`,
                          }
                        : undefined
                    }
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold transition-all cursor-pointer ${
                      active
                        ? 'text-[#fef08a]'
                        : 'border-[#273046] bg-[#131826] text-[#9aa5bd] hover:border-[#64748b] hover:text-white'
                    }`}
                  >
                    {r.isMvp && <Crown className="w-2.5 h-2.5 text-[#facc15]" />}
                    <span className="truncate max-w-[74px]">{r.name}</span>
                    {r.isBot && <span className="text-[9px] opacity-75">AI</span>}
                  </button>
                );
              })}
            </div>
          )}

          <div className="relative flex items-center justify-center">
            <svg
              viewBox="0 0 240 216"
              className="w-full max-w-[235px] h-auto overflow-visible"
              aria-label="五維戰力雷達圖"
            >
              {/* Concentric pentagon grid rings */}
              {[0.25, 0.5, 0.75, 1].map((ring) => {
                const pts = RADAR_AXES.map((_, idx) => {
                  const pt = getRadarPoint(radarCx, radarCy, radarR * ring, idx, RADAR_AXES.length);
                  return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                }).join(' ');
                return (
                  <polygon
                    key={ring}
                    points={pts}
                    fill={ring === 1 ? 'rgba(17, 22, 36, 0.55)' : 'none'}
                    stroke="rgba(224, 179, 84, 0.18)"
                    strokeWidth={ring === 1 ? 1.2 : 0.8}
                    strokeDasharray={ring < 1 ? '2 3' : undefined}
                  />
                );
              })}

              {/* Radial axis spokes */}
              {RADAR_AXES.map((axis, idx) => {
                const outer = getRadarPoint(radarCx, radarCy, radarR, idx, RADAR_AXES.length);
                return (
                  <line
                    key={axis.key}
                    x1={radarCx}
                    y1={radarCy}
                    x2={outer.x}
                    y2={outer.y}
                    stroke="rgba(148, 163, 184, 0.2)"
                    strokeWidth="0.9"
                  />
                );
              })}

              {/* Ghost MVP comparison polygon when inspecting a different player */}
              {mvpRow && selectedRow.combatantId !== mvpRow.combatantId && (
                <polygon
                  points={buildPolygonPoints(mvpRow.radar, radarProgress)}
                  fill="rgba(250, 204, 21, 0.08)"
                  stroke="rgba(250, 204, 21, 0.55)"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
              )}

              {/* Selected Hero animated radar polygon */}
              <polygon
                points={buildPolygonPoints(selectedRow.radar, radarProgress)}
                fill={`${selectedColor}38`}
                stroke={selectedColor}
                strokeWidth="2"
                strokeLinejoin="round"
              />

              {/* Animated glowing vertices */}
              {RADAR_AXES.map((axis, idx) => {
                const val = (selectedRow.radar[axis.key] / 100) * radarR * radarProgress;
                const pt = getRadarPoint(radarCx, radarCy, val, idx, RADAR_AXES.length);
                return (
                  <g key={`v_${axis.key}`}>
                    <circle cx={pt.x} cy={pt.y} r="4.5" fill={axis.color} opacity="0.28" />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="2.4"
                      fill="#fef9c3"
                      stroke={axis.color}
                      strokeWidth="1.2"
                    />
                  </g>
                );
              })}

              {/* Axis Labels + Animated Scores */}
              {RADAR_AXES.map((axis, idx) => {
                const labelPt = getRadarPoint(radarCx, radarCy, radarR + 21, idx, RADAR_AXES.length);
                const animVal = Math.round(selectedRow.radar[axis.key] * radarProgress);
                return (
                  <g key={`lbl_${axis.key}`}>
                    <text
                      x={labelPt.x}
                      y={labelPt.y - 3}
                      textAnchor="middle"
                      fill={axis.color}
                      fontSize="10.5"
                      fontWeight="700"
                    >
                      {axis.label}
                    </text>
                    <text
                      x={labelPt.x}
                      y={labelPt.y + 9}
                      textAnchor="middle"
                      fill="#cbd5e1"
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      {animVal}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex items-center justify-between text-[10px] text-[#94a3b8] pt-1 border-t border-[#1e2639]">
            <span className="truncate">
              檢視中：<strong style={{ color: selectedColor }}>{selectedRow.name}</strong>
              {selectedJob ? `（${selectedJob.name}）` : ''}
            </span>
            {mvpRow && selectedRow.combatantId !== mvpRow.combatantId && (
              <span className="text-[#fde047] shrink-0">虛線＝MVP 基準</span>
            )}
          </div>
        </div>

        {/* CHART 3: WORD MIX ANIMATED DONUT CHART */}
        <div className="md:col-span-6 rounded-lg bg-[#0f131f] border border-[#2a334a] p-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#e0b354]">
              <PieChart className="w-3.5 h-3.5" />
              <span>詞彙構成圓環圖</span>
            </div>
            {isMulti ? (
              <div className="inline-flex rounded border border-[#2a334a] bg-[#0b0e18] p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => {
                    sound.playCursor();
                    setDonutScope('all');
                  }}
                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition-colors ${
                    donutScope === 'all'
                      ? 'bg-[#2a2214] text-[#fde047]'
                      : 'text-[#8e9ab0] hover:text-white'
                  }`}
                >
                  全場
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.playCursor();
                    setDonutScope('selected');
                  }}
                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition-colors ${
                    donutScope === 'selected'
                      ? 'bg-[#2a2214] text-[#fde047]'
                      : 'text-[#8e9ab0] hover:text-white'
                  }`}
                >
                  {selectedRow.name.slice(0, 5)}
                </button>
              </div>
            ) : (
              <span className="text-[10px] font-mono text-[#94a3b8]">一般 / 成語 / 聖經</span>
            )}
          </div>

          <div className="flex items-center justify-center gap-4 py-1">
            {/* Animated Multi-Segment SVG Donut */}
            <div className="relative shrink-0 w-32 h-32 flex items-center justify-center">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-label="詞彙構成圓環圖">
                <circle
                  cx="60"
                  cy="60"
                  r={donutRadius}
                  fill="none"
                  stroke="#1c2336"
                  strokeWidth="13"
                />
                {wordMixData.total > 0 &&
                  donutSegments.map((seg) => {
                    if (seg.count <= 0) return null;
                    const drawnLength = Math.max(0, seg.length * donutProgress - 1.5);
                    return (
                      <circle
                        key={seg.key}
                        cx="60"
                        cy="60"
                        r={donutRadius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="13"
                        strokeLinecap="butt"
                        strokeDasharray={`${drawnLength} ${donutCircumference}`}
                        strokeDashoffset={-seg.offset * donutProgress}
                        style={{
                          filter: `drop-shadow(0 0 4px ${seg.color}66)`,
                        }}
                      />
                    );
                  })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="font-mono tabular-nums text-xl font-black text-[#f3efe6] leading-none">
                  {Math.round(wordMixData.total * donutProgress)}
                </span>
                <span className="text-[10px] text-[#94a3b8] mt-1">總詠唱詞</span>
              </div>
            </div>

            {/* Category Breakdown Legend */}
            <div className="flex-1 min-w-0 space-y-2">
              {donutSegments.map((seg) => (
                <div key={seg.key} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-[#dbe3f0] font-medium">
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      {seg.label}
                    </span>
                    <span className="font-mono tabular-nums text-[#f3efe6] font-bold">
                      {Math.round(seg.count * donutProgress)} 詞
                      <span className="text-[10px] text-[#8e9ab0] ml-1">({seg.pct}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#192033] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.round(seg.pct * donutProgress)}%`,
                        backgroundColor: seg.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Best Word Highlight Callout */}
          <div className="rounded-md bg-[#121726] border border-[#252f46] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-[#94a3b8] truncate">
              {wordMixData.bestWord ? (
                <>
                  代表神詞 <strong className="text-[#fef08a]">【{wordMixData.bestWord}】</strong>
                </>
              ) : (
                `${wordMixData.label} 本場尚無神詞紀錄`
              )}
            </span>
            {wordMixData.bestWord && (
              <span className="font-mono tabular-nums font-bold text-[#fb7185] shrink-0">
                單擊 {Math.round(wordMixData.bestWordDamage * donutProgress).toLocaleString()}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 3: CREATIVE & HUMOROUS AWARDS WALL (ALL PARTICIPANTS INCLUDING AI BOTS) */}
      <div className="rounded-lg bg-[#0f131f] border border-[#2a334a] p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[#e0b354]">
            <Award className="w-4 h-4" />
            <span>本場創意稱號頒獎台</span>
          </div>
          <span className="text-[10px] text-[#94a3b8]">
            {isMulti ? '含電腦夥伴 · 依實戰表現與待機時間自動評選' : '本場專屬稱號評選'}
          </span>
        </div>

        <div className={`grid grid-cols-1 ${isMulti ? 'sm:grid-cols-2' : ''} gap-2.5`}>
          {rankings.map((row, idx) => {
            const tone = AWARD_TONE_STYLES[row.awardTone];
            const rowJob = row.jobId ? JOBS[row.jobId] : null;
            const isSelected = row.combatantId === selectedRow.combatantId;
            const isMeRow = row.combatantId === myCombatantId;
            const isSpotlightAward = row.isMvp || row.awardTone === 'gold' || row.awardTone === 'roast';
            const ToneIcon =
              row.awardTone === 'gold'
                ? Crown
                : row.awardTone === 'roast'
                  ? Coffee
                  : row.awardTone === 'hype'
                    ? Flame
                    : Sparkles;

            return (
              <button
                key={`award_${row.combatantId}`}
                type="button"
                onClick={() => {
                  sound.playCursor();
                  setSelectedId(row.combatantId);
                }}
                style={{ animationDelay: `${80 + idx * 75}ms` }}
                className={`text-left rounded-lg border p-3.5 transition-all animate-mvp-stat-rise cursor-pointer ${tone.card} ${
                  isSelected ? 'ring-1 ring-[#fef08a]/70' : 'hover:brightness-110'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="relative shrink-0 w-12 h-12 rounded-md bg-[#0b0e18]/90 border border-[#2d364d] flex items-center justify-center">
                    <HeroPixelSprite jobId={row.jobId ?? 'warrior'} size={42} facing="right" />
                    {row.isMvp && (
                      <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#facc15] text-[#11131a] flex items-center justify-center shadow">
                        <Crown className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="inline-flex items-center gap-1.5 min-w-0">
                        <ToneIcon
                          className="w-4 h-4 shrink-0"
                          style={{ color: tone.iconColor }}
                        />
                        <span
                          className={`font-display font-black tracking-wide leading-tight ${
                            isSpotlightAward ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'
                          } ${tone.title}`}
                        >
                          《{row.awardTitle}》
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 ${tone.tag}`}
                      >
                        {row.awardTag}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#cbd5e1]">
                      <strong className="text-[#f3efe6] truncate max-w-[120px]">{row.name}</strong>
                      {isMeRow && <span className="text-[#fde047] font-bold">(你)</span>}
                      {row.isBot && <span className="text-[10px] font-mono text-[#7dd3fc]">[AI]</span>}
                      {rowJob && (
                        <span style={{ color: rowJob.accentHex }} className="text-[11px] font-semibold">
                          · {rowJob.name}
                        </span>
                      )}
                      {row.longestIdleSec >= 18 && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#fda4af]">
                          <Timer className="w-2.5 h-2.5" />
                          最長待機 {row.longestIdleSec}s
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#b9c2d4] leading-snug">{row.awardQuip}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
