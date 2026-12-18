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
        description: '重斬破盾 1 層，賦予 8 秒破防（承傷 +20%）。',
        targetType: 'single_enemy',
        energyCost: 3,
        powerMultiplier: 1.55,
        bonusBreak: 1,
        kind: 'attack',
      },
      {
        id: 'warrior_guard',
        name: '鋼鐵聖壁',
        description: '展開全體護盾，賦予 10 秒減傷守護。',
        targetType: 'all_allies',
        energyCost: 5,
        powerMultiplier: 1.0,
        bonusBreak: 0,
        kind: 'shield',
      },
      {
        id: 'warrior_ultimate',
        name: '誓約劍氣斬',
        description: '奧義重斬＋10 秒灼燒，破防目標 2.2 倍傷害！',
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
        description: '魔彈破盾 2 層，賦予 12 秒看破（承傷 +20%）。',
        targetType: 'single_enemy',
        energyCost: 3,
        powerMultiplier: 1.35,
        bonusBreak: 2,
        kind: 'analyze',
      },
      {
        id: 'scholar_haste',
        name: '星圖增幅陣',
        description: '全隊 15 秒增傷，弱點詞額外 +1 能量。',
        targetType: 'all_allies',
        energyCost: 5,
        powerMultiplier: 1.0,
        bonusBreak: 0,
        kind: 'buff',
      },
      {
        id: 'scholar_meteor',
        name: '真理隕星',
        description: '星辰轟炸＋10 秒灼燒，最高元素爆發！',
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
        description: '為全體隊友回復大量 HP。',
        targetType: 'all_allies',
        energyCost: 3,
        powerMultiplier: 1.45,
        bonusBreak: 0,
        kind: 'heal',
      },
      {
        id: 'cleric_smite',
        name: '聖光裁決',
        description: '聖光重擊首領，同步替全隊少量回血。',
        targetType: 'single_enemy',
        energyCost: 5,
        powerMultiplier: 2.45,
        bonusBreak: 1,
        kind: 'attack',
      },
      {
        id: 'cleric_aegis',
        name: '遙遠的聖城',
        description: '全隊大回血＋12 秒聖光無敵護盾！',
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
        description: '連射 3 箭壓低血線，並破盾 1 層。',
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
        description: '破盾 2 層＋8 秒破防，擊退行動條 35%！',
        targetType: 'single_enemy',
        energyCost: 5,
        powerMultiplier: 2.25,
        bonusBreak: 2,
        kind: 'disrupt',
      },
      {
        id: 'hunter_rain',
        name: '星雨五連箭',
        description: '5 段高暴擊箭雨，破防目標 2.05 倍傷害！',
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
        description: '極速低耗奇襲補刀，並破盾 1 層。',
        targetType: 'single_enemy',
        energyCost: 2,
        powerMultiplier: 1.3,
        bonusBreak: 1,
        kind: 'attack',
      },
      {
        id: 'thief_pilfer',
        name: '破甲毒刃',
        description: '破盾 2 層＋15 秒降攻劇毒，延緩行動 20%！',
        targetType: 'single_enemy',
        energyCost: 5,
        powerMultiplier: 1.85,
        bonusBreak: 2,
        kind: 'disrupt',
      },
      {
        id: 'thief_phantom',
        name: '幻影四連斬',
        description: '4 段暗影連斬，破防目標追加暴擊！',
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
        description: '隊友 +2 能量（獨行改音波攻＋回血增傷）。',
        targetType: 'all_allies',
        energyCost: 3,
        powerMultiplier: 1.0,
        bonusBreak: 0,
        kind: 'buff',
      },
      {
        id: 'bard_inspire',
        name: '普天頌讚',
        description: '全隊立刻各自解鎖 +1 個新注音！',
        targetType: 'all_allies',
        energyCost: 4,
        powerMultiplier: 1.0,
        bonusBreak: 0,
        kind: 'unlock_symbol',
      },
      {
        id: 'bard_finale',
        name: '歌唱永不停',
        description: '音律轟擊首領，全隊 18 秒增傷並回血！',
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
  phase3Initials?: string[];
  phase1Intents: BossIntent[];
  phase2Intents: BossIntent[];
  phase3Intents?: BossIntent[];
}

export interface StageDefinition {
  id: StageId;
  chapter: string;
  name: string;
  subtitle: string;
  difficulty: '普通' | '進階' | '史詩' | '深淵';
  description: string;
  signatureMechanics: { name: string; phaseLabel: string; detail: string }[];
  boss: BossBlueprint;
}

export const STAGES: Record<StageId, StageDefinition> = {
  ancient_forest: {
    id: 'ancient_forest',
    chapter: '第一章',
    name: '幽暗古林',
    subtitle: 'Ancient Whispering Woods',
    difficulty: '普通',
    description: '單一首領試煉！以連續注音組詞擊破古樹王護盾，提防半血後的「古木再生」詠唱與劇毒孢子風暴。',
    signatureMechanics: [
      {
        name: '古木再生',
        phaseLabel: '二階段',
        detail: '半血後定期開始詠唱回血，擊破護盾（BREAK）即可立刻中斷再生！',
      },
    ],
    boss: {
      key: 'forest_treant',
      name: '苔蘚古樹王',
      title: '古林守衛首領',
      baseHp: 1500,
      baseAtk: 48,
      atbRatePerSec: 9.0, // ~11.1s per attack in Phase 1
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
    description: '熾熱神殿中的巨龍首領！一邊活用「過熱熔岩注音」爆發增傷，一邊在「焚城龍息蓄力」結束前破防斷招觸發反噬！',
    signatureMechanics: [
      {
        name: '焚城龍息蓄力',
        phaseLabel: '全階段',
        detail: '定期進入紅光蓄力，倒數結束前擊破護盾可打斷大招並觸發「龍息反噬」炸出額外重傷！',
      },
      {
        name: '過熱熔岩注音',
        phaseLabel: '全階段',
        detail: '點燃池中 1～2 顆注音：趁熱使用傷害 +30% 且破盾 +1；逾時未用會爆裂造成微量灼傷。',
      },
    ],
    boss: {
      key: 'ember_drake',
      name: '熾焰石像龍',
      title: '灰燼霸主',
      baseHp: 1850,
      baseAtk: 52,
      atbRatePerSec: 9.6, // ~10.4s per attack in Phase 1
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
        { name: '熔核爆裂（單體）', target: 'single', powerMultiplier: 1.32, phase2Only: true },
        { name: '紅蓮烈焰（全體）', target: 'all', powerMultiplier: 0.92, phase2Only: true },
      ],
    },
  },
  astral_sanctum: {
    id: 'astral_sanctum',
    chapter: '終章',
    name: '星辰聖殿',
    subtitle: 'Astral Cathedral Sanctum',
    difficulty: '史詩',
    description: '直面吞噬言語的終極巨像！一階段輪替頒布「星界律法」考驗長詞與聖言，半血二階段每 20 秒吞噬旅人一顆注音！',
    signatureMechanics: [
      {
        name: '星界律法',
        phaseLabel: '一階段',
        detail: '定期輪替「長言之律」（3字+大增傷破盾）、「聖言試煉」（僅聖經詞可造傷並觸發爆發回血，非聖經詞 0 傷害）與「失語靜默」（暫封 1 顆注音，破防即解）。',
      },
      {
        name: '星界吞噬',
        phaseLabel: '二階段',
        detail: '半血後每 20 秒吸收旅人注音池中的 1 顆注音（暈眩期間暫停倒數），必須以高頻出詞奪回注音！',
      },
    ],
    boss: {
      key: 'astral_archon',
      name: '星界律法巨像',
      title: '聖殿終極首領',
      baseHp: 2080,
      baseAtk: 56,
      atbRatePerSec: 10.4, // ~9.6s per attack in Phase 1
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
        { name: '審判星雨（全體）', target: 'all', powerMultiplier: 1.02, phase2Only: true },
        { name: '虛空裂解（單體）', target: 'single', powerMultiplier: 1.35, phase2Only: true },
        { name: '星穹終末波（全體）', target: 'all', powerMultiplier: 0.98, phase2Only: true },
      ],
    },
  },
  babel_abyss: {
    id: 'babel_abyss',
    chapter: '深淵終章',
    name: '沉默巴別深淵',
    subtitle: 'Abyss of Silent Babel',
    difficulty: '深淵',
    description:
      '救齊三隻小羊後方可踏入的隱藏真結局試煉！直面三形態變身古神巨獸：封印聖塔態→裂界吞噬態→終末崩滅態；能量虹吸、護盾粉碎、黑炎點燃與生命虹吸接連壓境，三階段喚醒「牧者共鳴」令小羊冷卻減半逆轉戰局！',
    signatureMechanics: [
      {
        name: '封印聖塔態・餘燼與星律',
        phaseLabel: '一階段',
        detail: '點燃「過熱熔岩注音」並輪替「星界律法」，鎖鏈抽打還會抽取旅人 1 點能量並施加破防！',
      },
      {
        name: '裂界吞噬態・虹吸與碎盾',
        phaseLabel: '二階段',
        detail: '65% 裂殼變身！每 20 秒吞噬注音並蓄力寂滅吐息；漩渦虹吸能量加速、裂顎重咬粉碎護盾 (+35%)、黑炎點燃注音！',
      },
      {
        name: '終末崩滅態・六翼狂暴與牧者共鳴',
        phaseLabel: '三階段',
        detail: '30% 展開六翼！終末崩滅賦予首領攻UP、失語審判剝奪 2 點能量、萬言洪流生命虹吸；同時喚醒小羊「牧者共鳴」冷卻減半！',
      },
    ],
    boss: {
      key: 'babel_leviathan',
      name: '沉默巴別・吞言巨獸',
      title: '深淵真終局首領',
      baseHp: 2550,
      baseAtk: 60,
      atbRatePerSec: 10.6,
      baseShields: 6,
      weaknessCount: 4,
      preferredInitials: ['ㄅ', 'ㄌ', 'ㄕ', 'ㄐ', 'ㄏ'],
      phase2Initials: ['ㄓ', 'ㄒ', 'ㄇ', 'ㄉ', 'ㄘ'],
      phase3Initials: ['ㄍ', 'ㄙ', 'ㄊ', 'ㄑ', 'ㄈ'],
      phase1Intents: [
        { name: '巴別碎石震擊（單體）', target: 'single', powerMultiplier: 1.12 },
        { name: '沉默餘燼波動（全體）', target: 'all', powerMultiplier: 0.84 },
        { name: '律法鎖鏈抽打（單體）', target: 'single', powerMultiplier: 1.2 },
      ],
      phase2Intents: [
        { name: '吞言虛空漩渦（全體）', target: 'all', powerMultiplier: 1.0, phase2Only: true },
        { name: '深淵裂顎重咬（單體）', target: 'single', powerMultiplier: 1.35, phase2Only: true },
        { name: '崩塔黑炎吐息（全體）', target: 'all', powerMultiplier: 0.96, phase2Only: true },
      ],
      phase3Intents: [
        { name: '終末巴別崩滅（全體）', target: 'all', powerMultiplier: 1.08, phase3Only: true },
        { name: '失語深淵審判（單體）', target: 'single', powerMultiplier: 1.42, phase3Only: true },
        { name: '萬言歸寂洪流（全體）', target: 'all', powerMultiplier: 1.04, phase3Only: true },
      ],
    },
  },
};

export const STAGE_LIST: StageDefinition[] = [
  STAGES.ancient_forest,
  STAGES.ember_ruins,
  STAGES.astral_sanctum,
  STAGES.babel_abyss,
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
    hpMultiplier: 0.68,
    atkMultiplier: 0.85,
    atbSpeedMultiplier: 0.74,
    phase2AtbMultiplier: 1.14,
    shieldBonus: -1,
    phase2ShieldBonus: 1,
    breakDurationMs: 10_000,
    aoeIntentWeight: 0.55,
    summary: '單人節奏緩和，限時 4 分鐘，護盾減少 1 層且每次破防自動回氣 22% HP。',
  },
  2: {
    partySize: 2,
    tierLabel: '雙人協作',
    hpMultiplier: 1.58,
    atkMultiplier: 1.0,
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
    atkMultiplier: 1.18,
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
    atkMultiplier: 1.3,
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
  const phase1Shields = Math.max(3, bp.baseShields + scaling.shieldBonus);
  const phase2Shields = phase1Shields + scaling.phase2ShieldBonus;
  const phase3Shields = phase2Shields + Math.max(1, scaling.phase2ShieldBonus);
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
    phase3Shields,
    phase1AttackIntervalSec,
  };
}

export const STAGE_SIGNATURE_THEME_WEAKNESS: Record<StageId, Weakness> = {
  ancient_forest: {
    id: 'wk_theme_fire_light',
    kind: 'theme',
    value: 'fire_light',
    label: '弱：懼火光（教育部字典「火部」共 175 字）',
    shortLabel: '🔥懼火光',
    hintExample: '詞中含任一「火部」字即可破盾（例：火、炎、烈、焰、燃、燒、熱、燈、照、爆、焦、煙、烤、煮、爐等共 175 字）',
  },
  ember_ruins: {
    id: 'wk_theme_water_ice',
    kind: 'theme',
    value: 'water_ice',
    label: '弱：懼水冰（教育部字典「水部」共 572 字）',
    shortLabel: '💧懼水冰',
    hintExample: '詞中含任一「水部」字即可破盾（例：水、海、河、江、湖、泉、清、流、活、波、浪、溫、滿、源、澤、潔、潮等共 572 字）',
  },
  astral_sanctum: {
    id: 'wk_theme_heart_love',
    kind: 'theme',
    value: 'heart_love',
    label: '弱：懼心愛（教育部字典「心部」共 348 字）',
    shortLabel: '💛懼心愛',
    hintExample: '詞中含任一「心部」字即可破盾（例：心、愛、恩、情、想、感、慈、念、忠、忍、思、志、快、悟、慧、慶、懷、戀等共 348 字）',
  },
  babel_abyss: {
    id: 'wk_theme_voice_word',
    kind: 'theme',
    value: 'voice_word',
    label: '弱：懼言聲（教育部字典「言部」共 242 字）',
    shortLabel: '🎵懼言聲',
    hintExample: '詞中含任一「言部」字即可破盾（例：言、語、說、話、詩、詞、讚、誠、護、讀、記、計、訓、許、評、談、論、諾、謝等共 242 字）',
  },
};

/**
 * Generates Boss-signature official MOE radical Weaknesses plus classic Vocabulary & Zhuyin Initial Weaknesses.
 * Guarantees all generated weaknesses are achievable under the active dictionary settings.
 */
export function generateVocabularyWeaknesses(
  count: number,
  dictSettings: DictionarySettings,
  preferredInitials: string[] = ['ㄓ', 'ㄕ', 'ㄐ', 'ㄌ', 'ㄍ', 'ㄅ', 'ㄉ', 'ㄏ'],
  excludeIds: string[] = [],
  stageId?: StageId,
): Weakness[] {
  const excludeSet = new Set(excludeIds);
  const selected: Weakness[] = [];
  const addedIds = new Set<string>();
  const pushUnique = (w: Weakness) => {
    if (selected.length >= count || addedIds.has(w.id)) return;
    addedIds.add(w.id);
    selected.push(w);
  };

  // Slot 1: Boss Signature Official Radical Weakness (火部 / 水部 / 心部 / 言部)
  if (stageId && STAGE_SIGNATURE_THEME_WEAKNESS[stageId]) {
    pushUnique(STAGE_SIGNATURE_THEME_WEAKNESS[stageId]);
  }

  // Slot 2: Lexicon Category or Word Length Weakness (respecting enabled DictionarySettings)
  const catCandidates: Weakness[] = [];
  if (dictSettings.idiom) {
    catCandidates.push({
      id: 'wk_cat_idiom',
      kind: 'category',
      value: 'idiom',
      label: '弱：四字成語',
      shortLabel: '成語',
      hintExample: '輸入任一四字成語即可觸發破盾並額外集能！',
    });
  }
  if (dictSettings.bible) {
    catCandidates.push({
      id: 'wk_cat_bible',
      kind: 'category',
      value: 'bible',
      label: '弱：聖經詞語',
      shortLabel: '聖經',
      hintExample: '輸入聖經人物、地名或經文詞彙即可觸發破盾！',
    });
  }
  if (dictSettings.idiom || dictSettings.bible || dictSettings.general) {
    catCandidates.push({
      id: 'wk_len_3',
      kind: 'length',
      value: '3',
      label: '弱：3字以上長詞',
      shortLabel: '3字+',
      hintExample: '輸入 3 個字以上的詞語或成語即可觸發破盾！',
    });
  }
  const shuffledCats = [...catCandidates].sort(() => Math.random() - 0.5);
  const freshCats = shuffledCats.filter((c) => !excludeSet.has(c.id));
  const catOrder = [...freshCats, ...shuffledCats.filter((c) => excludeSet.has(c.id))];
  if (catOrder.length > 0 && selected.length < count) {
    pushUnique(catOrder[0]);
  }

  // Slot 3+: Classic Zhuyin Initial Weaknesses (avoiding previous phase initials first)
  const allInitials = Array.from(
    new Set([...preferredInitials, 'ㄅ', 'ㄉ', 'ㄍ', 'ㄏ', 'ㄐ', 'ㄌ', 'ㄇ', 'ㄕ', 'ㄓ', 'ㄒ', 'ㄙ', 'ㄊ']),
  );
  const freshInits = allInitials.filter((init) => !excludeSet.has(`wk_init_${init}`));
  const fallbackInits = allInitials.filter((init) => excludeSet.has(`wk_init_${init}`));
  const orderedInitials = [
    ...freshInits.sort(() => Math.random() - 0.5),
    ...fallbackInits.sort(() => Math.random() - 0.5),
  ];

  for (const init of orderedInitials) {
    if (selected.length >= count) break;
    pushUnique({
      id: `wk_init_${init}`,
      kind: 'initial',
      value: init,
      label: `弱：含「${init}」音`,
      shortLabel: `${init}音`,
      hintExample: `詞中任一字包含聲母「${init}」即可破盾（注音池會亮金點標記）`,
    });
  }

  return selected;
}
