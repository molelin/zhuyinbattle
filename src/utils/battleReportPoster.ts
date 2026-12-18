import { getCategoryLabel } from '../shared/dictionary.ts';
import { JOBS, STAGES } from '../shared/jobs.ts';
import type {
  BattleMvpSummary,
  BattleState,
  CastRecord,
  CombatantRankingRow,
} from '../shared/types.ts';

export interface CuratedHighlightWord {
  record: CastRecord;
  tag: string;
  accentHex: string;
  borderHex: string;
  bgHex: string;
  score: number;
}

/**
 * Curates the most memorable, share-worthy words cast during a battle
 * (Top Damage, Bible verses, 4-char Idioms, Weakness hits) for post-battle party discussion.
 */
export function curateHighlightWords(battle: BattleState, maxCount = 6): CuratedHighlightWord[] {
  const seen = new Set<string>();
  const scored: CuratedHighlightWord[] = [];

  let highestDmg = 0;
  for (const rec of battle.castHistory) {
    if ((rec.damage ?? 0) > highestDmg) highestDmg = rec.damage ?? 0;
  }

  for (const rec of battle.castHistory) {
    if (!rec.word || seen.has(rec.word)) continue;
    seen.add(rec.word);

    const dmg = rec.damage ?? 0;
    const isTopDmg = highestDmg > 0 && dmg === highestDmg;
    const isBible = rec.category === 'bible' || Boolean(rec.bibleRef);
    const isIdiom = rec.category === 'idiom';

    let score = dmg * 0.4 + rec.word.length * 45 + rec.energyGain * 35;
    if (isTopDmg) score += 450;
    if (isBible) score += 260;
    if (isIdiom) score += 190;
    if (rec.hitWeakness) score += 160;

    let tag = '精采詠唱';
    let accentHex = '#7dd3fc';
    let borderHex = 'rgba(56, 189, 248, 0.45)';
    let bgHex = 'rgba(13, 25, 42, 0.85)';

    if (isTopDmg && dmg >= 80) {
      tag = '本場最高傷害';
      accentHex = '#fb7185';
      borderHex = 'rgba(251, 113, 133, 0.6)';
      bgHex = 'rgba(46, 14, 24, 0.85)';
    } else if (isBible) {
      tag = '聖言金句';
      accentHex = '#fde047';
      borderHex = 'rgba(250, 204, 21, 0.6)';
      bgHex = 'rgba(40, 31, 11, 0.85)';
    } else if (isIdiom) {
      tag = '成語重擊';
      accentHex = '#c084fc';
      borderHex = 'rgba(192, 132, 252, 0.55)';
      bgHex = 'rgba(28, 17, 48, 0.85)';
    } else if (rec.hitWeakness) {
      tag = '弱點破盾';
      accentHex = '#fb923c';
      borderHex = 'rgba(251, 146, 60, 0.55)';
      bgHex = 'rgba(42, 22, 10, 0.85)';
    }

    scored.push({
      record: rec,
      tag,
      accentHex,
      borderHex,
      bgHex,
      score,
    });
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, maxCount);
}

function formatElapsedTime(battle: BattleState): string {
  const elapsedMs = Math.max(0, battle.durationMs - battle.timeRemainingMs);
  const totalSec = Math.max(1, Math.round(elapsedMs / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Generates a crisp, party-friendly text战报 ready to paste into LINE / Discord / Messenger.
 */
export function buildPartyTextRecap(
  battle: BattleState,
  mvpSummary: BattleMvpSummary,
  highlights?: CuratedHighlightWord[],
): string {
  const stage = STAGES[battle.stageId];
  const modeText =
    battle.mode === 'coop'
      ? `多人合作（${mvpSummary.rankings.length}人）`
      : battle.mode === 'pvp'
        ? '競技對戰'
        : '單人冒險';
  const outcomeText = battle.status === 'victory' ? '討伐成功' : '雖敗猶榮';
  const elapsed = formatElapsedTime(battle);
  const topWords = (highlights ?? curateHighlightWords(battle, 3)).slice(0, 3);

  const lines: string[] = [
    `《注音光旅》戰役紀念戰報`,
    `${stage.name}・${modeText}｜${outcomeText}（耗時 ${elapsed}）`,
    ``,
    `本場 MVP：${mvpSummary.name}《${mvpSummary.mvpBadge}》`,
    `總傷害 ${mvpSummary.stats.damageDealt.toLocaleString()}｜破盾 ${mvpSummary.stats.shieldsBroken} 層｜BREAK ${mvpSummary.stats.breaksTriggered} 次`,
  ];

  if (mvpSummary.rankings.length > 1) {
    lines.push(``, `【全隊趣味封號榜】`);
    for (const row of mvpSummary.rankings) {
      const jobName = row.jobId ? JOBS[row.jobId].name : '旅人';
      lines.push(
        `・${row.name}（${jobName}）—《${row.awardTitle}》${row.stats.damageDealt.toLocaleString()} 傷：${row.awardQuip}`,
      );
    }
  }

  if (topWords.length > 0) {
    lines.push(``, `【本場高光神詞】`);
    for (const item of topWords) {
      const rec = item.record;
      const dmgStr = rec.damage ? ` -${rec.damage}` : '';
      const refStr = rec.bibleRef ? `（${rec.bibleRef}）` : '';
      lines.push(`・「${rec.word}」${dmgStr} — ${rec.actorName}［${item.tag}］${refStr}`);
    }
  }

  return lines.join('\n');
}

// 16x16 Crisp Pixel Crown Crest rendered directly onto Canvas2D (zero external assets)
const PIXEL_CROWN_ROWS = [
  '.......KK.......',
  '......KWWK......',
  '..KK..KYYK..KK..',
  '.KYYK.KGGK.KYYK.',
  '.KGGKKGGGGKKGGK.',
  '..KGGGGYYGGGGK..',
  '..KGGRYWWYRGGK..',
  '..KGGGRRRRGGGK..',
  '..KGGGGYYGGGGK..',
  '..KDDDDGGDDDDK..',
  '...KGGGGGGGGK...',
  '...KSSKKKKSSK...',
  '..KSSK.KK.KSSK..',
  '..KKK..KK..KKK..',
  '.......KK.......',
  '................',
];

const PIXEL_CROWN_PALETTE: Record<string, string> = {
  K: '#1a1412',
  D: '#92400e',
  G: '#eab308',
  Y: '#fef08a',
  W: '#fffbeb',
  R: '#f43f5e',
  S: '#cbd5e1',
};

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  let cur = '';
  for (const ch of chars) {
    const test = cur + ch;
    if (ctx.measureText(test).width > maxWidth && cur.length > 0) {
      lines.push(cur);
      cur = ch;
      if (lines.length === maxLines) break;
    } else {
      cur = test;
    }
  }
  if (lines.length < maxLines && cur) {
    lines.push(cur);
  }
  if (lines.length === maxLines) {
    const consumed = lines.join('').length;
    if (consumed < chars.length) {
      lines[maxLines - 1] = truncateText(ctx, `${lines[maxLines - 1]}…`, maxWidth);
    }
  }
  return lines;
}

function getAwardToneColors(tone: CombatantRankingRow['awardTone']): {
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
} {
  if (tone === 'gold') {
    return { badgeBg: '#2e220a', badgeBorder: '#facc15', badgeText: '#fef08a' };
  }
  if (tone === 'hype') {
    return { badgeBg: '#0e2438', badgeBorder: '#38bdf8', badgeText: '#bae6fd' };
  }
  if (tone === 'roast') {
    return { badgeBg: '#34111b', badgeBorder: '#fb7185', badgeText: '#fecdd3' };
  }
  return { badgeBg: '#122922', badgeBorder: '#34d399', badgeText: '#a7f3d0' };
}

export interface GeneratedPosterResult {
  dataUrl: string;
  blob: Blob | null;
  textSummary: string;
  filename: string;
}

/**
 * Renders a crisp 1080x1350 (4:5 portrait) HD-2D Battle Report Poster directly on an offscreen HTML5 Canvas.
 * Zero external image/network dependencies -> instant (<50ms) and immune to CORS canvas tainting.
 */
export async function generateBattleReportPoster(params: {
  battle: BattleState;
  mvpSummary: BattleMvpSummary;
  myCombatantId: string | null;
}): Promise<GeneratedPosterResult> {
  const { battle, mvpSummary, myCombatantId } = params;
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  const stage = STAGES[battle.stageId];
  const isVictory = battle.status === 'victory';
  const highlights = curateHighlightWords(battle, 4);
  const elapsedStr = formatElapsedTime(battle);
  const mvpJob = mvpSummary.jobId ? JOBS[mvpSummary.jobId] : null;
  const accentGold = '#e0b354';
  const brightGold = '#fef08a';
  const serifFont = '"Noto Serif TC", "Songti TC", "PMingLiU", Georgia, serif';
  const sansFont = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';
  const monoFont = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

  // ==================== 1. HD-2D ATMOSPHERIC BACKGROUND ====================
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  if (isVictory) {
    bgGrad.addColorStop(0, '#131726');
    bgGrad.addColorStop(0.42, '#0d111d');
    bgGrad.addColorStop(1, '#19141e');
  } else {
    bgGrad.addColorStop(0, '#1a1119');
    bgGrad.addColorStop(0.5, '#0e1019');
    bgGrad.addColorStop(1, '#181016');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Volumetric top golden / crimson radial bloom
  const topGlow = ctx.createRadialGradient(W * 0.5, 160, 20, W * 0.5, 160, 620);
  topGlow.addColorStop(0, isVictory ? 'rgba(250, 204, 21, 0.22)' : 'rgba(251, 113, 133, 0.2)');
  topGlow.addColorStop(0.55, isVictory ? 'rgba(224, 179, 84, 0.06)' : 'rgba(244, 63, 94, 0.05)');
  topGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, W, 760);

  // Subtle diagonal light beams
  ctx.save();
  ctx.globalAlpha = 0.055;
  ctx.fillStyle = isVictory ? '#fef08a' : '#fda4af';
  ctx.beginPath();
  ctx.moveTo(180, 0);
  ctx.lineTo(340, 0);
  ctx.lineTo(150, 700);
  ctx.lineTo(20, 700);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(740, 0);
  ctx.lineTo(860, 0);
  ctx.lineTo(660, 720);
  ctx.lineTo(570, 720);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Subtle deterministic starlight motes
  ctx.save();
  for (let i = 0; i < 42; i++) {
    const sx = ((i * 227 + 61) % (W - 80)) + 40;
    const sy = ((i * 313 + 37) % (H - 80)) + 40;
    const size = i % 5 === 0 ? 4 : 2.5;
    ctx.globalAlpha = i % 4 === 0 ? 0.45 : 0.2;
    ctx.fillStyle = i % 3 === 0 ? brightGold : '#94a3b8';
    ctx.fillRect(sx, sy, size, size);
  }
  ctx.restore();

  // Outer HD-2D double gilded frame + corner ornaments
  ctx.strokeStyle = isVictory ? 'rgba(224, 179, 84, 0.65)' : 'rgba(251, 113, 133, 0.55)';
  ctx.lineWidth = 3;
  drawRoundRect(ctx, 28, 28, W - 56, H - 56, 20);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(254, 240, 138, 0.18)';
  ctx.lineWidth = 1.5;
  drawRoundRect(ctx, 40, 40, W - 80, H - 80, 14);
  ctx.stroke();

  // Crisp gold pixel corner L-brackets
  const drawCorner = (cx: number, cy: number, dx: number, dy: number) => {
    ctx.strokeStyle = isVictory ? '#fde047' : '#fb7185';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * 28);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * 28, cy);
    ctx.stroke();
  };
  drawCorner(46, 46, 1, 1);
  drawCorner(W - 46, 46, -1, 1);
  drawCorner(46, H - 46, 1, -1);
  drawCorner(W - 46, H - 46, -1, -1);

  // ==================== 2. TOP MASTHEAD ====================
  let cursorY = 98;
  ctx.textAlign = 'left';
  ctx.fillStyle = accentGold;
  ctx.font = `700 24px ${sansFont}`;
  ctx.fillText('注音光旅 · 戰役紀念戰報', 72, cursorY);

  const modeLabel =
    battle.mode === 'coop'
      ? `多人合作・${mvpSummary.rankings.length}人小隊`
      : battle.mode === 'pvp'
        ? '競技對戰'
        : '單人遠征';

  // Outcome stamp pill (top right)
  const outcomeLabel = isVictory ? 'VICTORY · 討伐成功' : 'DEFEAT · 雖敗猶榮';
  ctx.font = `800 22px ${monoFont}`;
  const stampW = ctx.measureText(outcomeLabel).width + 44;
  drawRoundRect(ctx, W - 72 - stampW, cursorY - 30, stampW, 42, 8);
  ctx.fillStyle = isVictory ? 'rgba(250, 204, 21, 0.16)' : 'rgba(244, 63, 94, 0.18)';
  ctx.fill();
  ctx.strokeStyle = isVictory ? '#facc15' : '#fb7185';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = isVictory ? '#fef08a' : '#fecdd3';
  ctx.textAlign = 'center';
  ctx.fillText(outcomeLabel, W - 72 - stampW / 2, cursorY - 2);

  cursorY += 54;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8f5ec';
  ctx.font = `900 44px ${serifFont}`;
  ctx.fillText(stage.name, 72, cursorY);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 22px ${sansFont}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${modeLabel}   ｜   耗時 ${elapsedStr}`, W - 72, cursorY - 4);

  // Subtle gold divider
  cursorY += 26;
  const divGrad = ctx.createLinearGradient(72, cursorY, W - 72, cursorY);
  divGrad.addColorStop(0, 'rgba(224, 179, 84, 0.85)');
  divGrad.addColorStop(0.6, 'rgba(224, 179, 84, 0.28)');
  divGrad.addColorStop(1, 'rgba(224, 179, 84, 0)');
  ctx.fillStyle = divGrad;
  ctx.fillRect(72, cursorY, W - 144, 2);

  // ==================== 3. HERO MVP SPOTLIGHT CARD ====================
  cursorY += 26;
  const mvpBoxH = 292;
  drawRoundRect(ctx, 72, cursorY, W - 144, mvpBoxH, 16);
  const mvpGrad = ctx.createLinearGradient(72, cursorY, W - 72, cursorY + mvpBoxH);
  mvpGrad.addColorStop(0, '#261e11');
  mvpGrad.addColorStop(0.55, '#151927');
  mvpGrad.addColorStop(1, '#101422');
  ctx.fillStyle = mvpGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(224, 179, 84, 0.78)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Left pixel crown emblem box
  const emblemBoxX = 104;
  const emblemBoxY = cursorY + 28;
  const emblemBoxSize = 132;
  drawRoundRect(ctx, emblemBoxX, emblemBoxY, emblemBoxSize, emblemBoxSize, 14);
  ctx.fillStyle = '#0d101b';
  ctx.fill();
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const pixSize = 6;
  const crownOffsetX = emblemBoxX + (emblemBoxSize - 16 * pixSize) / 2;
  const crownOffsetY = emblemBoxY + (emblemBoxSize - 16 * pixSize) / 2;
  PIXEL_CROWN_ROWS.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx];
      const fill = PIXEL_CROWN_PALETTE[ch];
      if (!fill) continue;
      ctx.fillStyle = fill;
      ctx.fillRect(crownOffsetX + rx * pixSize, crownOffsetY + ry * pixSize, pixSize, pixSize);
    }
  });

  // MVP Title & Name
  const infoX = 262;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#facc15';
  ctx.font = `700 20px ${sansFont}`;
  ctx.fillText('本場最佳 MVP', infoX, cursorY + 52);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#fde047';
  ctx.font = `800 22px ${monoFont}`;
  ctx.fillText(`綜合貢獻 ${mvpSummary.mvpScore.toLocaleString()} 分`, W - 104, cursorY + 52);

  ctx.textAlign = 'left';
  ctx.fillStyle = brightGold;
  ctx.font = `900 42px ${serifFont}`;
  ctx.fillText(truncateText(ctx, `《${mvpSummary.mvpBadge}》`, 690), infoX, cursorY + 104);

  const mvpSubLine = `${mvpSummary.name}${mvpSummary.combatantId === myCombatantId ? '（你）' : ''}${mvpJob ? ` · ${mvpJob.name}` : ''}`;
  ctx.fillStyle = '#f3efe6';
  ctx.font = `700 28px ${sansFont}`;
  ctx.fillText(truncateText(ctx, mvpSubLine, 680), infoX, cursorY + 148);

  // MVP Reason (wrapped max 1 line cleanly)
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `500 20px ${sansFont}`;
  ctx.fillText(truncateText(ctx, mvpSummary.primaryReason, 700), infoX, cursorY + 182);

  // 4 KPI Tiles inside MVP Card bottom row
  const kpiY = cursorY + 202;
  const kpiW = (W - 144 - 64 - 36) / 4;
  const kpiH = 72;
  const kpis = [
    {
      label: '全場總傷害',
      value: battle.totalDamageDealt.toLocaleString(),
      color: '#fb7185',
    },
    {
      label: '破盾 / BREAK',
      value: `${mvpSummary.stats.shieldsBroken}層 / ${battle.totalBreaks}次`,
      color: '#facc15',
    },
    {
      label: '全場總出詞',
      value: `${battle.castHistory.length} 詞`,
      color: '#7dd3fc',
    },
    {
      label: '最高單擊',
      value: mvpSummary.stats.highestSingleHit.toLocaleString(),
      color: '#34d399',
    },
  ];
  kpis.forEach((kpi, idx) => {
    const kx = 104 + idx * (kpiW + 12);
    drawRoundRect(ctx, kx, kpiY, kpiW, kpiH, 10);
    ctx.fillStyle = 'rgba(11, 15, 26, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 16px ${sansFont}`;
    ctx.fillText(kpi.label, kx + 14, kpiY + 25);

    ctx.fillStyle = kpi.color;
    ctx.font = `800 26px ${monoFont}`;
    ctx.fillText(truncateText(ctx, kpi.value, kpiW - 24), kx + 14, kpiY + 58);
  });

  // ==================== 4. PARTY SQUAD CREATIVE AWARDS WALL ====================
  cursorY += mvpBoxH + 34;
  ctx.textAlign = 'left';
  ctx.fillStyle = accentGold;
  ctx.font = `800 26px ${serifFont}`;
  ctx.fillText(
    mvpSummary.rankings.length > 1 ? '小隊戰績與趣味封號榜' : '旅人本場戰績評價',
    72,
    cursorY,
  );
  cursorY += 18;

  const squadRows = mvpSummary.rankings.slice(0, 4);
  const rowH = squadRows.length >= 4 ? 92 : squadRows.length === 3 ? 104 : 112;
  const rowGap = 12;

  squadRows.forEach((row, idx) => {
    const ry = cursorY + idx * (rowH + rowGap);
    const job = row.jobId ? JOBS[row.jobId] : null;
    const tone = getAwardToneColors(row.awardTone);

    drawRoundRect(ctx, 72, ry, W - 144, rowH, 12);
    ctx.fillStyle = row.isMvp ? 'rgba(34, 27, 15, 0.9)' : 'rgba(15, 20, 33, 0.88)';
    ctx.fill();
    ctx.strokeStyle = row.isMvp ? 'rgba(250, 204, 21, 0.65)' : 'rgba(46, 58, 84, 0.85)';
    ctx.lineWidth = row.isMvp ? 2 : 1.5;
    ctx.stroke();

    // Job accent strip on left
    drawRoundRect(ctx, 72, ry, 7, rowH, 4);
    ctx.fillStyle = job?.accentHex ?? '#e0b354';
    ctx.fill();

    // Rank & Player Name
    ctx.textAlign = 'left';
    ctx.fillStyle = row.isMvp ? '#fde047' : '#f3efe6';
    ctx.font = `800 24px ${sansFont}`;
    const nameStr = `${idx + 1}. ${row.name}${row.combatantId === myCombatantId ? '（你）' : ''}`;
    ctx.fillText(truncateText(ctx, nameStr, 310), 96, ry + 36);

    // Creative Award Title Stamp
    const awardStr = `《${row.awardTitle}》`;
    ctx.font = `800 20px ${sansFont}`;
    const awW = Math.min(280, ctx.measureText(awardStr).width + 26);
    const awX = 420;
    drawRoundRect(ctx, awX, ry + 12, awW, 34, 7);
    ctx.fillStyle = tone.badgeBg;
    ctx.fill();
    ctx.strokeStyle = tone.badgeBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = tone.badgeText;
    ctx.textAlign = 'center';
    ctx.fillText(truncateText(ctx, awardStr, awW - 14), awX + awW / 2, ry + 36);

    // Right stats (Damage + Words)
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fb7185';
    ctx.font = `800 23px ${monoFont}`;
    ctx.fillText(`${row.stats.damageDealt.toLocaleString()} 傷`, W - 94, ry + 34);

    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 17px ${monoFont}`;
    ctx.fillText(`${row.wordsSubmitted} 詞 · 佔比 ${row.damageSharePct}%`, W - 94, ry + 62);

    // Witty Award Quip underneath
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `500 19px ${sansFont}`;
    ctx.fillText(truncateText(ctx, `${row.awardQuip}`, 640), 96, ry + rowH - 20);
  });

  cursorY += squadRows.length * (rowH + rowGap) + 26;

  // ==================== 5. HIGHLIGHT WORDS HALL OF FAME ====================
  ctx.textAlign = 'left';
  ctx.fillStyle = accentGold;
  ctx.font = `800 26px ${serifFont}`;
  ctx.fillText('本場高光神詞回顧', 72, cursorY);
  cursorY += 18;

  const availableH = H - 108 - cursorY;
  const gridCols = 2;
  const gridGap = 14;
  const cardW = (W - 144 - gridGap) / gridCols;
  const showWords = highlights.slice(0, availableH >= 240 ? 4 : 2);
  const gridRows = Math.max(1, Math.ceil(showWords.length / 2));
  const cardH = Math.min(132, Math.floor((availableH - (gridRows - 1) * gridGap) / gridRows));

  if (showWords.length === 0) {
    drawRoundRect(ctx, 72, cursorY, W - 144, 96, 12);
    ctx.fillStyle = 'rgba(15, 20, 33, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(46, 58, 84, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 22px ${sansFont}`;
    ctx.textAlign = 'center';
    ctx.fillText('本場尚無詠唱詞彙紀錄', W / 2, cursorY + 56);
  } else {
    showWords.forEach((item, idx) => {
      const col = idx % 2;
      const r = Math.floor(idx / 2);
      const cx = 72 + col * (cardW + gridGap);
      const cy = cursorY + r * (cardH + gridGap);
      const rec = item.record;

      drawRoundRect(ctx, cx, cy, cardW, cardH, 12);
      ctx.fillStyle = item.bgHex;
      ctx.fill();
      ctx.strokeStyle = item.borderHex;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Tag + Damage top row
      ctx.textAlign = 'left';
      ctx.fillStyle = item.accentHex;
      ctx.font = `800 17px ${sansFont}`;
      ctx.fillText(`${item.tag} · ${getCategoryLabel(rec.category)}`, cx + 18, cy + 28);

      if (rec.damage && rec.damage > 0) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#fef08a';
        ctx.font = `800 20px ${monoFont}`;
        ctx.fillText(`-${rec.damage}`, cx + cardW - 18, cy + 29);
      }

      // Big Word + Caster
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 32px ${serifFont}`;
      ctx.fillText(`「${rec.word}」`, cx + 14, cy + 72);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `600 18px ${sansFont}`;
      ctx.fillText(truncateText(ctx, `by ${rec.actorName}`, 175), cx + cardW - 18, cy + 70);

      // Meaning or Bible Reference snippet
      if (cardH >= 104) {
        const subText = rec.bibleRef
          ? `${rec.bibleRef}${rec.meaning ? ` — ${rec.meaning}` : ''}`
          : rec.meaning || '教育部辭典核可詞彙';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#94a3b8';
        ctx.font = `500 17px ${sansFont}`;
        const lines = wrapTextLines(ctx, subText, cardW - 36, 1);
        ctx.fillText(lines[0] ?? '', cx + 18, cy + cardH - 18);
      }
    });
  }

  // ==================== 6. FOOTER SIGNATURE ====================
  const now = new Date();
  const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748b';
  ctx.font = `600 18px ${monoFont}`;
  ctx.fillText(dateStr, 72, H - 64);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(224, 179, 84, 0.78)';
  ctx.font = `700 20px ${serifFont}`;
  ctx.fillText('注音光旅 · 多人同樂注音拼詞冒險', W - 72, H - 64);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/png');
  });

  const safeStage = stage.name.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
  const filename = `注音光旅_戰報_${safeStage}_${now.getTime().toString().slice(-4)}.png`;
  const textSummary = buildPartyTextRecap(battle, mvpSummary, highlights);

  return { dataUrl, blob, textSummary, filename };
}

export function downloadPosterPng(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function copyTextResilient(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function copyPosterImageWithFallback(
  blob: Blob | null,
  textSummary: string,
): Promise<'image' | 'text' | 'failed'> {
  if (
    blob &&
    typeof navigator !== 'undefined' &&
    navigator.clipboard?.write &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return 'image';
    } catch {
      // Clipboard image write may be blocked inside iframe or unsupported browser -> fall back to text
    }
  }
  const ok = await copyTextResilient(textSummary);
  return ok ? 'text' : 'failed';
}

export function canNativeSharePoster(blob: Blob | null, filename: string): boolean {
  if (!blob || typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  try {
    const file = new File([blob], filename, { type: 'image/png' });
    if (typeof navigator.canShare === 'function') {
      return navigator.canShare({ files: [file] });
    }
    return false;
  } catch {
    return false;
  }
}

export async function sharePosterNative(
  blob: Blob,
  filename: string,
  textSummary: string,
): Promise<boolean> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  try {
    const file = new File([blob], filename, { type: 'image/png' });
    await navigator.share({
      title: '注音光旅 — 戰役紀念戰報',
      text: textSummary,
      files: [file],
    });
    return true;
  } catch {
    return false;
  }
}
