import type { LambSkillId, StageId } from './types.ts';

export interface LostLambInfo {
  stageId: StageId;
  name: string;
  epithet: string;
  sealLabel: string;
  trappedLine: string;
  rescuedLine: string;
  blessing: string;
  accentHex: string;
  ribbonHex: string;
}

export const LAMB_STAGE_ORDER: StageId[] = [
  'ancient_forest',
  'ember_ruins',
  'astral_sanctum',
];

export const LOST_LAMB_DEFS: Record<StageId, LostLambInfo> = {
  ancient_forest: {
    stageId: 'ancient_forest',
    name: '露露',
    epithet: '古林翠鈴小羊',
    sealLabel: '古木藤蔓',
    trappedLine: '咩⋯⋯藤蔓好緊，有人聽到我的聲音嗎？',
    rescuedLine: '咩～！謝謝你解開藤蔓，現在幫我裝備技能，一起上場幫忙吧！',
    blessing: '古林晨露祝福',
    accentHex: '#34d399',
    ribbonHex: '#10b981',
  },
  ember_ruins: {
    stageId: 'ember_ruins',
    name: '暖暖',
    epithet: '赤金絨巾小羊',
    sealLabel: '餘燼火環',
    trappedLine: '咩⋯⋯周圍都是火星，找不到回羊圈的路了⋯⋯',
    rescuedLine: '咩～！巨龍倒下了，替我選一招技能，我會努力保護大家！',
    blessing: '餘燼暖陽祝福',
    accentHex: '#fb923c',
    ribbonHex: '#f97316',
  },
  astral_sanctum: {
    stageId: 'astral_sanctum',
    name: '星絨',
    epithet: '星輝小冠小羊',
    sealLabel: '星象光籠',
    trappedLine: '咩⋯⋯迷失在星輝迴廊裡出不去了⋯⋯',
    rescuedLine: '咩～！終於平安重逢了，幫我裝備技能，讓星輝守護全隊吧！',
    blessing: '星輝牧者祝福',
    accentHex: '#38bdf8',
    ribbonHex: '#818cf8',
  },
};

export interface LambSkillDefinition {
  id: LambSkillId;
  name: string;
  shortTag: string;
  description: string;
  cooldownSec: number;
  accentHex: string;
  isPrimaryChoice: boolean;
}

export const LAMB_SKILLS: Record<LambSkillId, LambSkillDefinition> = {
  heal_nuzzle: {
    id: 'heal_nuzzle',
    name: '晨露蹭蹭補血',
    shortTag: '微量補血',
    description: '每 12 秒跑到血量最低的隊友身旁蹭一下，回復 7% 最大 HP（滿血則賦予薄護盾）。',
    cooldownSec: 12,
    accentHex: '#34d399',
    isPrimaryChoice: true,
  },
  revive_helper: {
    id: 'revive_helper',
    name: '咩咩急救員',
    shortTag: '0.5× 協助復活',
    description: '有隊友倒地時主動跑去協助復活（0.5× 速度，可與隊友長按疊加）；平時每 18 秒幫隊友套薄護盾。',
    cooldownSec: 18,
    accentHex: '#facc15',
    isPrimaryChoice: true,
  },
  word_hint: {
    id: 'word_hint',
    name: '靈感咩咩提示',
    shortTag: '首字詞彙提示',
    description: '每 20 秒幫隨機隊友提示目前注音卡池可用詞語的「第一個字」（優先弱點或聖經詞）。',
    cooldownSec: 20,
    accentHex: '#38bdf8',
    isPrimaryChoice: true,
  },
  shield_bonk: {
    id: 'shield_bonk',
    name: '咩咩頭槌破盾',
    shortTag: '撞擊削盾',
    description: '每 18 秒衝向首領撞擊，造成小額傷害並削掉 1 層護盾（若首領已破防則延長 BREAK 1 秒）。',
    cooldownSec: 18,
    accentHex: '#fb923c',
    isPrimaryChoice: false,
  },
  symbol_fetch: {
    id: 'symbol_fetch',
    name: '叼來星輝注音',
    shortTag: '解鎖新注音',
    description: '每 24 秒幫隨機隊友叼來 1 個尚未解鎖的注音符號（若全解鎖則轉送 +1 能量）。',
    cooldownSec: 24,
    accentHex: '#c084fc',
    isPrimaryChoice: false,
  },
  bible_chorus: {
    id: 'bible_chorus',
    name: '聖言咩咩合唱',
    shortTag: '聖經詞連攜',
    description: '隊伍打出聖經詞時合唱追加聖光傷害並讓出詞者 +1 能量；每 15 秒吹涼 1 個過熱熔岩注音。',
    cooldownSec: 15,
    accentHex: '#fde047',
    isPrimaryChoice: false,
  },
};

export const PRIMARY_LAMB_SKILL_IDS: LambSkillId[] = [
  'heal_nuzzle',
  'revive_helper',
  'word_hint',
];

export const ALL_LAMB_SKILL_IDS: LambSkillId[] = [
  'heal_nuzzle',
  'revive_helper',
  'word_hint',
  'shield_bonk',
  'symbol_fetch',
  'bible_chorus',
];

export const LAMB_SKILL_LIST: LambSkillDefinition[] = ALL_LAMB_SKILL_IDS.map(
  (id) => LAMB_SKILLS[id],
);

export const DEFAULT_LAMB_SKILL_BY_STAGE: Record<StageId, LambSkillId> = {
  ancient_forest: 'heal_nuzzle',
  ember_ruins: 'revive_helper',
  astral_sanctum: 'word_hint',
};

export function isValidLambSkillId(val: unknown): val is LambSkillId {
  return typeof val === 'string' && Object.prototype.hasOwnProperty.call(LAMB_SKILLS, val);
}
