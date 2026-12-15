import type {
  BossIntent,
  BossPartyScaling,
  DictionarySettings,
  JobDefinition,
  JobId,
  StageId,
  Weakness,
} from './types.ts';

export const JOBS: Record<JobId, JobDefinition> = {
  warrior: {
    id: 'warrior',
    name: '劍士',
    englishName: 'Warrior',
    title: '誓約鐵衛',
    roleSummary: '破防重斬與全體防禦屏障，穩住 Boss 狂暴攻勢。',
    wordBonusSummary: '輸入詞彙命中弱點時，額外追加 1 層破盾！',
    accentHex: '#dc5b4b',
    maxHp: 320,
    atk: 44,
    skills: [
      {
        id: 'warrior_slash',
        name: '破甲斬',
        description: '消耗 3 能量斬擊目標，額外削減 1 層護盾並賦予 8 秒破防（承傷 +20%）。',
        targetType: 'single_enemy',
        energyCost: 3,
        powerMultiplier: 1.55,
        bonusBreak: 1,
        kind: 'attack',
      },
      {
        id: 'warrior_guard',
        name: '鋼鐵聖壁',
        description: '消耗 5 能量展開全體守護屏障，賦予厚實護盾與 10 秒減傷。',
        targetType: 'all_allies',
        energyCost: 5,
        powerMultiplier: 1.0,
        bonusBreak: 0,
        kind: 'shield',
      },
      {
        id: 'warrior_ultimate',
        name: '誓約劍氣斬',
        description: '消耗 8 能量釋放奧義斬擊並賦予 10 秒灼燒，對破防目標造成 2.2 倍毀滅重創！',
        targetType: 'single_enemy',
        energyCost: 8,
        powerMultiplier: 3.45,
        bonusBreak: 2,
        kind: 'attack',
      },
    ],
  },
  scholar: {
    id: 'scholar',
    name: '學者',
    englishName: 'Scholar',
    title: '古卷星術師',
    roleSummary: '洞察弱點、全隊集能增幅與最高單發星辰爆發。',
    wordBonusSummary: '輸入「四字成語」時觸發博學共鳴：額外獲得 +2 能量！',
    accentHex: '#4f9de8',
    maxHp: 260,
    atk: 48,
    skills: [
      {
        id: 'scholar_analyze',
        name: '洞察符彈',
        description: '消耗 3 能量施放魔彈破盾 2 層，並賦予目標 12 秒「弱點看破」（承受傷害 +20%）！',
        targetType: 'single_enemy',
        energyCost: 3,
        powerMultiplier: 1.35,
        bonusBreak: 2,
        kind: 'analyze',
      },
      {
        id: 'scholar_haste',
        name: '星圖增幅陣',
        description: '消耗 5 能量替全隊賦予 15 秒攻擊提升，期間命中弱點詞額外 +1 能量。',
        targetType: 'all_allies',
        energyCost: 5,
        powerMultiplier: 1.0,
        bonusBreak: 0,
        kind: 'buff',
      },
      {
        id: 'scholar_meteor',
        name: '真理隕星',
        description: '消耗 8 能量召喚星辰轟炸並賦予 10 秒灼燒，造成最高單發元素爆發傷害！',
        targetType: 'all_enemies',
        energyCost: 8,
        powerMultiplier: 3.65,
        bonusBreak: 1,
        kind: 'attack',
      },
    ],
  },
  cleric: {
    id: 'cleric',
    name: '聖職者',
    englishName: 'Cleric',
    title: '晨曦牧者',
    roleSummary: '全隊急救回血、遙遠的聖城 12 秒無敵守護與聖經詞彙共鳴。',
    wordBonusSummary: '輸入「聖經詞語」時觸發恩典共鳴：額外 +1 能量並即時微幅治療全隊！',
    accentHex: '#e0b354',
    maxHp: 270,
    atk: 39,
    skills: [
      {
        id: 'cleric_heal',
        name: '恩典治癒',
        description: '消耗 3 能量為全體隊友回復大量 HP。',
        targetType: 'all_allies',
        energyCost: 3,
        powerMultiplier: 1.45,
        bonusBreak: 0,
        kind: 'heal',
      },
      {
        id: 'cleric_smite',
        name: '聖光裁決',
        description: '消耗 5 能量以神聖光柱懲戒 Boss，並同步替全隊回復少量 HP。',
        targetType: 'single_enemy',
        energyCost: 5,
        powerMultiplier: 2.45,
        bonusBreak: 1,
        kind: 'attack',
      },
      {
        id: 'cleric_aegis',
        name: '遙遠的聖城',
        description: '消耗 8 能量為全隊大回血，並展開聖光護盾保護隊員 12 秒內不受任何傷害！',
        targetType: 'all_allies',
        energyCost: 8,
        powerMultiplier: 2.5,
        bonusBreak: 0,
        kind: 'shield',
      },
    ],
  },
  hunter: {
    id: 'hunter',
    name: '獵人',
    englishName: 'Hunter',
    title: '蒼林神射手',
    roleSummary: '長詞高速充能、多段箭矢連射與擊退 Boss 行動條。',
    wordBonusSummary: '輸入 3 字以上長詞時，額外獲得 +1 能量！',
    accentHex: '#3fb984',
    maxHp: 278,
    atk: 46,
    skills: [
      {
        id: 'hunter_volley',
        name: '疾風三連矢',
        description: '消耗 3 能量快速射出 3 發箭矢，穩定壓低血線並削盾 1 層。',
        targetType: 'single_enemy',
        energyCost: 3,
        powerMultiplier: 1.75,
        bonusBreak: 1,
        hitCount: 3,
        kind: 'attack',
      },
      {
        id: 'hunter_snare',
        name: '縛影狙擊',
        description: '消耗 5 能量強力狙擊破盾 2 層、賦予 8 秒破防（承傷 +20%），並擊退 Boss 行動條 35%！',
        targetType: 'single_enemy',
        energyCost: 5,
        powerMultiplier: 2.25,
        bonusBreak: 2,
        kind: 'disrupt',
      },
      {
        id: 'hunter_rain',
        name: '星雨五連箭',
        description: '消耗 8 能量發動 5 段高暴擊箭雨，對破防目標造成 2.05 倍爆發重創！',
        targetType: 'all_enemies',
        energyCost: 8,
        powerMultiplier: 3.6,
        bonusBreak: 2,
        hitCount: 5,
        kind: 'attack',
      },
    ],
  },
  thief: {
    id: 'thief',
    name: '盜賊',
    englishName: 'Thief',
    title: '暗影行者',
    roleSummary: '全職業最低耗能速攻、削弱 Boss 攻擊與高頻破盾暗影爆發。',
    wordBonusSummary: '輸入詞彙命中弱點時，額外獲得 +1 能量！',
    accentHex: '#a371f7',
    maxHp: 255,
    atk: 43,
    skills: [
      {
        id: 'thief_strike',
        name: '影刃奇襲',
        description: '消耗 2 能量發動全職業最低耗能速攻，迅速補刀並削盾 1 層。',
        targetType: 'single_enemy',
        energyCost: 2,
        powerMultiplier: 1.3,
        bonusBreak: 1,
        kind: 'attack',
      },
      {
        id: 'thief_pilfer',
        name: '破甲毒刃',
        description: '消耗 5 能量削盾 2 層、賦予 15 秒降攻與 12 秒劇毒，同時延緩行動條 20%！',
        targetType: 'single_enemy',
        energyCost: 5,
        powerMultiplier: 1.85,
        bonusBreak: 2,
        kind: 'disrupt',
      },
      {
        id: 'thief_phantom',
        name: '幻影四連斬',
        description: '消耗 8 能量釋放 4 段暗影連斬，對破防目標追加致命暴擊！',
        targetType: 'single_enemy',
        energyCost: 8,
        powerMultiplier: 3.5,
        bonusBreak: 2,
        hitCount: 4,
        kind: 'attack',
      },
    ],
  },
  bard: {
    id: 'bard',
    name: '吟遊詩人',
    englishName: 'Bard',
    title: '拂曉樂師',
    roleSummary: '讚美詩充能隊友、普天頌讚提前解鎖全隊新注音與歌唱永不停增傷。',
    wordBonusSummary: '每輸入 2 個有效詞彙，自動奏響餘韻替全隊回復 +1 能量！',
    accentHex: '#ec7fa9',
    maxHp: 260,
    atk: 40,
    skills: [
      {
        id: 'bard_charge',
        name: '讚美詩',
        description: '消耗 3 能量替其他隊友即時回復 +2 能量（無其他存活隊友時轉為音波打擊、自身回血與 10 秒增傷）！',
        targetType: 'all_allies',
        energyCost: 3,
        powerMultiplier: 1.0,
        bonusBreak: 0,
        kind: 'buff',
      },
      {
        id: 'bard_inspire',
        name: '普天頌讚',
        description: '消耗 4 能量立刻替全隊每位旅人解鎖 +1 個全新注音符號！',
        targetType: 'all_allies',
        energyCost: 4,
        powerMultiplier: 1.0,
        bonusBreak: 0,
        kind: 'unlock_symbol',
      },
      {
        id: 'bard_finale',
        name: '歌唱永不停',
        description: '消耗 8 能量轟擊 Boss，同時替全隊賦予 18 秒增傷並回復 HP！',
        targetType: 'all_enemies',
        energyCost: 8,
        powerMultiplier: 3.25,
        bonusBreak: 1,
        kind: 'attack',
      },
    ],
  },
};

export const JOB_LIST: JobDefinition[] = [
  JOBS.warrior,
  JOBS.scholar,
  JOBS.cleric,
  JOBS.hunter,
  JOBS.thief,
  JOBS.bard,
];

export interface BossBlueprint {
  key: string;
  name: string;
  title: string;
  /** Solo 1-player base HP tuned for ~2.5-3 min raid; scales up for 2-4 players */
  baseHp: number;
  baseAtk: number;
  /** Base ATB fill rate in percentage points per second (e.g., 10 = attacks every 10s in Phase 1) */
  atbRatePerSec: number;
  baseShields: number;
  weaknessCount: number;
  preferredInitials: string[];
  phase2Initials: string[];
  phase1Intents: BossIntent[];
  phase2Intents: BossIntent[];
}

export interface StageDefinition {
  id: StageId;
  chapter: string;
  name: string;
  subtitle: string;
  difficulty: '普通' | '進階' | '史詩';
  description: string;
  boss: BossBlueprint;
}

export const STAGES: Record<StageId, StageDefinition> = {
  ancient_forest: {
    id: 'ancient_forest',
    chapter: '第一章',
    name: '幽暗古林',
    subtitle: 'Ancient Whispering Woods',
    difficulty: '普通',
    description: '單一首領試煉！在 3 分鐘內以連續注音組詞擊破古樹王護盾，提防半血後的劇毒孢子風暴。',
    boss: {
      key: 'forest_treant',
      name: '苔蘚古樹王',
      title: '古林守衛首領',
      baseHp: 1500,
      baseAtk: 34,
      atbRatePerSec: 9.2, // ~10.8s per attack in Phase 1, ~8.6s in Phase 2
      baseShields: 4,
      weaknessCount: 4,
      preferredInitials: ['ㄏ', 'ㄐ', 'ㄇ', 'ㄉ', 'ㄍ'],
      phase2Initials: ['ㄕ', 'ㄌ', 'ㄅ', 'ㄈ', 'ㄓ'],
      phase1Intents: [
        { name: '古木重擊（單體）', target: 'single', powerMultiplier: 1.0 },
        { name: '藤蔓纏繞（單體）', target: 'single', powerMultiplier: 1.1 },
        { name: '落葉震盪（全體）', target: 'all', powerMultiplier: 0.72 },
      ],
      phase2Intents: [
        { name: '狂暴巨根重鎚（單體）', target: 'single', powerMultiplier: 1.25, phase2Only: true },
        { name: '劇毒孢子風暴（全體）', target: 'all', powerMultiplier: 0.92, phase2Only: true },
        { name: '森林怒嚎（全體）', target: 'all', powerMultiplier: 0.88, phase2Only: true },
      ],
    },
  },
  ember_ruins: {
    id: 'ember_ruins',
    chapter: '第二章',
    name: '灰燼遺跡',
    subtitle: 'Emberstone Temple Ruins',
    difficulty: '進階',
    description: '熾熱神殿中的單一巨龍首領！攻勢凌厲且半血重鑄高護盾，考驗破防打斷龍息詠唱的默契。',
    boss: {
      key: 'ember_drake',
      name: '熾焰石像龍',
      title: '灰燼霸主',
      baseHp: 1950,
      baseAtk: 42,
      atbRatePerSec: 10.6, // ~9.4s per attack in Phase 1, ~7.5s in Phase 2
      baseShields: 5,
      weaknessCount: 4,
      preferredInitials: ['ㄌ', 'ㄕ', 'ㄔ', 'ㄑ', 'ㄆ'],
      phase2Initials: ['ㄐ', 'ㄒ', 'ㄓ', 'ㄊ', 'ㄏ'],
      phase1Intents: [
        { name: '岩爪撕裂（單體）', target: 'single', powerMultiplier: 1.05 },
        { name: '灰燼熱浪（全體）', target: 'all', powerMultiplier: 0.78 },
        { name: '龍尾掃擊（單體）', target: 'single', powerMultiplier: 1.15 },
      ],
      phase2Intents: [
        { name: '焚城龍息（全體）', target: 'all', powerMultiplier: 1.0, phase2Only: true },
        { name: '熔核爆裂（單體）', target: 'single', powerMultiplier: 1.35, phase2Only: true },
        { name: '紅蓮烈焰（全體）', target: 'all', powerMultiplier: 0.94, phase2Only: true },
      ],
    },
  },
  astral_sanctum: {
    id: 'astral_sanctum',
    chapter: '終章',
    name: '星辰聖殿',
    subtitle: 'Astral Cathedral Sanctum',
    difficulty: '史詩',
    description: '直面吞噬言語的聖殿終極巨像！高速行動條與半血弱點重寫，全力在 3 分鐘內解放極限詞彙火力！',
    boss: {
      key: 'astral_archon',
      name: '星界律法巨像',
      title: '聖殿終極首領',
      baseHp: 2400,
      baseAtk: 48,
      atbRatePerSec: 11.8, // ~8.5s per attack in Phase 1, ~6.8s in Phase 2
      baseShields: 6,
      weaknessCount: 4,
      preferredInitials: ['ㄐ', 'ㄓ', 'ㄕ', 'ㄅ', 'ㄉ'],
      phase2Initials: ['ㄒ', 'ㄙ', 'ㄗ', 'ㄎ', 'ㄇ'],
      phase1Intents: [
        { name: '星律光束（單體）', target: 'single', powerMultiplier: 1.1 },
        { name: '失語波紋（全體）', target: 'all', powerMultiplier: 0.82 },
        { name: '聖殿鎮壓（單體）', target: 'single', powerMultiplier: 1.2 },
      ],
      phase2Intents: [
        { name: '審判星雨（全體）', target: 'all', powerMultiplier: 1.05, phase2Only: true },
        { name: '虛空裂解（單體）', target: 'single', powerMultiplier: 1.4, phase2Only: true },
        { name: '星穹終末波（全體）', target: 'all', powerMultiplier: 1.0, phase2Only: true },
      ],
    },
  },
};

export const STAGE_LIST: StageDefinition[] = [
  STAGES.ancient_forest,
  STAGES.ember_ruins,
  STAGES.astral_sanctum,
];

/** Returns the next adventure chapter in sequence, or null if already on the final chapter */
export function getNextStage(currentStageId: StageId): StageDefinition | null {
  const idx = STAGE_LIST.findIndex((s) => s.id === currentStageId);
  if (idx < 0 || idx >= STAGE_LIST.length - 1) return null;
  return STAGE_LIST[idx + 1];
}

/**
 * Multi-dimensional Boss difficulty & HP scaling for 1–4 players:
 * - Scales HP sub-linearly for shared-word contention yet rewards multi-class synergy
 * - Scales Shields & Phase 2 Shield Reforge so 3–4 players can't trivially permastun
 * - Scales ATK, ATB speed, Phase 2 enrage speed, AoE intent weight, and BREAK window
 */
export const BOSS_PARTY_SCALING: Record<1 | 2 | 3 | 4, BossPartyScaling> = {
  1: {
    partySize: 1,
    tierLabel: '單人試煉',
    hpMultiplier: 0.92,
    atkMultiplier: 0.76,
    atbSpeedMultiplier: 0.84,
    phase2AtbMultiplier: 1.18,
    shieldBonus: 0,
    phase2ShieldBonus: 1,
    breakDurationMs: 10_000,
    aoeIntentWeight: 0.6,
    summary: '單人節奏較緩和，破防窗口長達 10 秒，且每次破防自動回氣 15% HP。',
  },
  2: {
    partySize: 2,
    tierLabel: '雙人協作',
    hpMultiplier: 1.78,
    atkMultiplier: 0.98,
    atbSpeedMultiplier: 1.0,
    phase2AtbMultiplier: 1.24,
    shieldBonus: 2,
    phase2ShieldBonus: 1,
    breakDurationMs: 9_000,
    aoeIntentWeight: 1.0,
    summary: '標準雙人首領強度，護盾 +2，破防窗口 9 秒，考驗攻補協同。',
  },
  3: {
    partySize: 3,
    tierLabel: '三人遠征',
    hpMultiplier: 2.95,
    atkMultiplier: 1.15,
    atbSpeedMultiplier: 1.16,
    phase2AtbMultiplier: 1.3,
    shieldBonus: 6,
    phase2ShieldBonus: 2,
    breakDurationMs: 7_500,
    aoeIntentWeight: 1.45,
    summary: '首領強化護盾 +6 且二階段再 +2，破防恢復後反擊加速，需善用減傷與治療！',
  },
  4: {
    partySize: 4,
    tierLabel: '四人討伐團',
    hpMultiplier: 4.15,
    atkMultiplier: 1.28,
    atbSpeedMultiplier: 1.28,
    phase2AtbMultiplier: 1.35,
    shieldBonus: 9,
    phase2ShieldBonus: 3,
    breakDurationMs: 6_500,
    aoeIntentWeight: 1.85,
    summary: '史詩四人團戰！超高血量、厚盾 +9 與高頻全體狂攻，全力發揮職業連線與聖盾防禦！',
  },
};

export function getBossPartyScaling(partySize: number): BossPartyScaling {
  const clamped = Math.max(1, Math.min(4, Math.round(partySize))) as 1 | 2 | 3 | 4;
  return BOSS_PARTY_SCALING[clamped];
}

export function getScaledBossPreview(stageId: StageId, partySize: number) {
  const bp = STAGES[stageId].boss;
  const scaling = getBossPartyScaling(partySize);
  const maxHp = Math.round(bp.baseHp * scaling.hpMultiplier);
  const atk = Math.round(bp.baseAtk * scaling.atkMultiplier);
  const phase1Shields = bp.baseShields + scaling.shieldBonus;
  const phase2Shields = phase1Shields + scaling.phase2ShieldBonus;
  const phase1AttackIntervalSec = Number(
    (100 / (bp.atbRatePerSec * scaling.atbSpeedMultiplier)).toFixed(1),
  );
  return {
    boss: bp,
    scaling,
    maxHp,
    atk,
    phase1Shields,
    phase2Shields,
    phase1AttackIntervalSec,
  };
}

/**
 * Generates purely Zhuyin & Vocabulary Weaknesses (NO job-attribute weaknesses!).
 * Guarantees all generated weaknesses are achievable under the active dictionary settings.
 */
export function generateVocabularyWeaknesses(
  count: number,
  dictSettings: DictionarySettings,
  preferredInitials: string[] = ['ㄓ', 'ㄕ', 'ㄐ', 'ㄌ', 'ㄍ', 'ㄅ', 'ㄉ', 'ㄏ'],
  excludeIds: string[] = [],
): Weakness[] {
  const excludeSet = new Set(excludeIds);
  const candidates: Weakness[] = [];

  if (dictSettings.idiom) {
    candidates.push({
      id: 'wk_cat_idiom',
      kind: 'category',
      value: 'idiom',
      label: '弱：四字成語',
      shortLabel: '成語',
    });
  }
  if (dictSettings.bible) {
    candidates.push({
      id: 'wk_cat_bible',
      kind: 'category',
      value: 'bible',
      label: '弱：聖經詞語',
      shortLabel: '聖經',
    });
  }
  if (dictSettings.idiom || dictSettings.bible || dictSettings.general) {
    candidates.push({
      id: 'wk_len_3',
      kind: 'length',
      value: '3',
      label: '弱：3字以上長詞',
      shortLabel: '3字+',
    });
  }

  const allInitials = Array.from(
    new Set([...preferredInitials, 'ㄅ', 'ㄉ', 'ㄍ', 'ㄏ', 'ㄐ', 'ㄌ', 'ㄇ', 'ㄕ', 'ㄓ', 'ㄒ', 'ㄙ', 'ㄊ']),
  );

  const selected: Weakness[] = [];
  const shuffledCats = [...candidates].sort(() => Math.random() - 0.5);
  // Prefer fresh category weaknesses on Phase 2 if available, otherwise fall back
  const freshCats = shuffledCats.filter((c) => !excludeSet.has(c.id));
  const catOrder = [...freshCats, ...shuffledCats.filter((c) => excludeSet.has(c.id))];

  for (const cw of catOrder) {
    if (selected.length < Math.min(2, count - 1)) {
      selected.push(cw);
    }
  }

  // Fill remaining slots with specific Zhuyin initial weaknesses (avoiding previous phase initials first)
  const freshInits = allInitials.filter((init) => !excludeSet.has(`wk_init_${init}`));
  const fallbackInits = allInitials.filter((init) => excludeSet.has(`wk_init_${init}`));
  const orderedInitials = [
    ...freshInits.sort(() => Math.random() - 0.5),
    ...fallbackInits.sort(() => Math.random() - 0.5),
  ];

  for (const init of orderedInitials) {
    if (selected.length >= count) break;
    selected.push({
      id: `wk_init_${init}`,
      kind: 'initial',
      value: init,
      label: `弱：含「${init}」音`,
      shortLabel: `${init}音`,
    });
  }

  return selected;
}
