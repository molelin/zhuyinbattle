import type { LambSkillId, LambStageId } from './types.ts';

export interface LostLambInfo {
  stageId: LambStageId;
  name: string;
  epithet: string;
  woolStyle: string;
  personality: string;
  signatureTrait: string;
  sealLabel: string;
  trappedLine: string;
  rescuedLine: string;
  blessing: string;
  accentHex: string;
  ribbonHex: string;
}

export const LAMB_STAGE_ORDER: LambStageId[] = [
  'ancient_forest',
  'ember_ruins',
  'astral_sanctum',
];

export function isLambStageId(val: unknown): val is LambStageId {
  return val === 'ancient_forest' || val === 'ember_ruins' || val === 'astral_sanctum';
}

export const LOST_LAMB_DEFS: Record<LambStageId, LostLambInfo> = {
  ancient_forest: {
    stageId: 'ancient_forest',
    name: '露露',
    epithet: '古林翠鈴小羊',
    woolStyle: '奶油雲朵白毛・頭頂嫩芽與雛菊',
    personality: '溫柔治癒系・愛蹭人撒嬌',
    signatureTrait: '垂垂軟耳配翡翠金鈴項圈，總會悄悄跑到受傷隊友身旁撒嬌療癒。',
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
    woolStyle: '蜂蜜焦糖暖毛・捲捲小角與流蘇圍巾',
    personality: '元氣熱血系・勇敢衝鋒小英雄',
    signatureTrait: '翹起小蹄配飄揚赤金圍巾，隊友倒地衝最快，連巨龍都敢迎面頭槌！',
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
    woolStyle: '月光薰衣草捲毛・星月金冠與星空披肩',
    personality: '夢幻靈感系・愛望星空冒點子',
    signatureTrait: '雙眼映著閃耀星芒，披著星辰斗篷，總能在卡關瞬間遞來破局靈感。',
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
    shortTag: '已損5%補血',
    description: '每 12 秒跑到血量最低的隊友身旁蹭一下，恢復已失去生命值的 5%（滿血則賦予薄護盾）。',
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
    shortTag: '未拼詞首字',
    description: '每 20 秒幫隨機隊友提示目前注音卡池可用且該角色尚未拼出過詞語的「第一個字」（優先弱點或聖經詞）。',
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
];

export const LAMB_SKILL_LIST: LambSkillDefinition[] = ALL_LAMB_SKILL_IDS.map(
  (id) => LAMB_SKILLS[id],
);

export const DEFAULT_LAMB_SKILL_BY_STAGE: Record<LambStageId, LambSkillId> = {
  ancient_forest: 'heal_nuzzle',
  ember_ruins: 'revive_helper',
  astral_sanctum: 'word_hint',
};

export function isValidLambSkillId(val: unknown): val is LambSkillId {
  return typeof val === 'string' && Object.prototype.hasOwnProperty.call(LAMB_SKILLS, val);
}
