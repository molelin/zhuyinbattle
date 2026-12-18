import {
  MOE_FIRE_RADICAL_SET,
  MOE_HEART_RADICAL_SET,
  MOE_SPEECH_RADICAL_SET,
  MOE_WATER_RADICAL_SET,
} from './radicalWeaknesses.ts';
import type {
  DictionarySettings,
  Weakness,
  WordCategory,
  WordEntry,
  ZhuyinTile,
} from './types.ts';

export const ZHUYIN_INITIALS = [
  'ㄅ', 'ㄆ', 'ㄇ', 'ㄈ',
  'ㄉ', 'ㄊ', 'ㄋ', 'ㄌ',
  'ㄍ', 'ㄎ', 'ㄏ',
  'ㄐ', 'ㄑ', 'ㄒ',
  'ㄓ', 'ㄔ', 'ㄕ', 'ㄖ',
  'ㄗ', 'ㄘ', 'ㄙ',
] as const;

export const ZHUYIN_MEDIALS = ['ㄧ', 'ㄨ', 'ㄩ'] as const;

export const ZHUYIN_FINALS = [
  'ㄚ', 'ㄛ', 'ㄜ', 'ㄝ',
  'ㄞ', 'ㄟ', 'ㄠ', 'ㄡ',
  'ㄢ', 'ㄣ', 'ㄤ', 'ㄥ', 'ㄦ',
] as const;

export const INITIAL_SET = new Set<string>(ZHUYIN_INITIALS);
export const MEDIAL_SET = new Set<string>(ZHUYIN_MEDIALS);
export const FINAL_SET = new Set<string>(ZHUYIN_FINALS);
export const ALL_ZHUYIN_SYMBOLS = new Set<string>([
  ...ZHUYIN_INITIALS,
  ...ZHUYIN_MEDIALS,
  ...ZHUYIN_FINALS,
]);

/** Decompose any tone-free Zhuyin syllable into individual atomic symbols (聲母 / 介音 / 韻母) */
export function decomposeSyllableToAtoms(syllable: string): string[] {
  const atoms: string[] = [];
  for (const ch of syllable) {
    if (ALL_ZHUYIN_SYMBOLS.has(ch)) {
      atoms.push(ch);
    }
  }
  return atoms;
}

/** Official Taiwan MOE Dictionary (教育部國語辭典／萌典) radical sets for Boss-signature weaknesses */
export const WEAKNESS_THEME_CHAR_SETS: Record<string, Set<string>> = {
  fire_light: MOE_FIRE_RADICAL_SET, // 古樹王：火部（175 字）
  water_ice: MOE_WATER_RADICAL_SET, // 石像龍：水部（572 字）
  heart_love: MOE_HEART_RADICAL_SET, // 律法巨像：心部（348 字）
  voice_word: MOE_SPEECH_RADICAL_SET, // 巴別巨獸：言部（242 字）
};

export function getInitialOfSyllable(syllable: string): string | null {
  if (!syllable) return null;
  return INITIAL_SET.has(syllable[0]) ? syllable[0] : null;
}

/** Collects all Zhuyin symbols on the rune board that directly assist hitting active Boss weaknesses */
export function getWeaknessHighlightSymbols(weaknesses: Weakness[]): string[] {
  const syms = new Set<string>();
  for (const w of weaknesses) {
    if (w.kind === 'initial' && w.value && ALL_ZHUYIN_SYMBOLS.has(w.value)) {
      syms.add(w.value);
    }
  }
  return Array.from(syms);
}

export function getSymbolKind(sym: string): 'initial' | 'medial' | 'final' | 'wildcard' {
  if (INITIAL_SET.has(sym)) return 'initial';
  if (MEDIAL_SET.has(sym)) return 'medial';
  if (FINAL_SET.has(sym)) return 'final';
  return 'wildcard';
}

export function computeWordPower(
  category: WordCategory,
  charLen: number,
  isBibleAndIdiom = false,
): number {
  const lenFactor = charLen <= 2 ? 28 : charLen === 3 ? 44 : 64 + Math.min(20, (charLen - 4) * 8);
  if (isBibleAndIdiom) return lenFactor + 26;
  if (category === 'idiom') return lenFactor + 14;
  if (category === 'bible') return lenFactor + 10;
  return lenFactor;
}

interface RawWordDef {
  w: string;
  c: WordCategory;
  s: string[];
  m: string;
  ref?: string;
}

/**
 * Curated offline fallback lexicon & Bot/Seed word pool.
 * Real-time player inputs are verified LIVE against Taiwan MOE Dictionary (萌典) & CUV Bible (信望愛和合本)!
 */
const RAW_DICTIONARY: RawWordDef[] = [
  // 一般常用詞
  { w: '勇氣', c: 'general', s: ['ㄩㄥ', 'ㄑㄧ'], m: '無畏艱難、挺身而出的膽量' },
  { w: '閃電', c: 'general', s: ['ㄕㄢ', 'ㄉㄧㄢ'], m: '劃破長空的疾速雷光' },
  { w: '烈焰', c: 'general', s: ['ㄌㄧㄝ', 'ㄧㄢ'], m: '熾熱燃燒的熊熊火光' },
  { w: '風暴', c: 'general', s: ['ㄈㄥ', 'ㄅㄠ'], m: '席捲戰場的狂風驟雨' },
  { w: '星辰', c: 'general', s: ['ㄒㄧㄥ', 'ㄔㄣ'], m: '高懸夜空指引旅人的繁星' },
  { w: '希望', c: 'general', s: ['ㄒㄧ', 'ㄨㄤ'], m: '照亮前路的期盼與信念' },
  { w: '守護', c: 'general', s: ['ㄕㄡ', 'ㄏㄨ'], m: '堅定看守並保護身旁夥伴' },
  { w: '長劍', c: 'general', s: ['ㄔㄤ', 'ㄐㄧㄢ'], m: '銳利無匹的長刃' },
  { w: '盾牌', c: 'general', s: ['ㄉㄨㄣ', 'ㄆㄞ'], m: '抵擋猛烈攻勢的堅固壁壘' },
  { w: '奇蹟', c: 'general', s: ['ㄑㄧ', 'ㄐㄧ'], m: '超越常理的驚人轉機' },
  { w: '力量', c: 'general', s: ['ㄌㄧ', 'ㄌㄧㄤ'], m: '湧現於身心之中的強大動能' },
  { w: '和平', c: 'general', s: ['ㄏㄜ', 'ㄆㄧㄥ'], m: '止息紛爭、安穩祥和' },
  { w: '旅人', c: 'general', s: ['ㄌㄩ', 'ㄖㄣ'], m: '踏上遠方冒險旅程的探索者' },
  { w: '黎明', c: 'general', s: ['ㄌㄧ', 'ㄇㄧㄥ'], m: '黑夜褪去後升起的第一道曙光' },
  { w: '山谷', c: 'general', s: ['ㄕㄢ', 'ㄍㄨ'], m: '群峰環繞的幽深峽谷' },
  { w: '森林', c: 'general', s: ['ㄙㄣ', 'ㄌㄧㄣ'], m: '古木參天的靜謐林海' },
  { w: '海洋', c: 'general', s: ['ㄏㄞ', 'ㄧㄤ'], m: '遼闊無垠的深藍大海' },
  { w: '月光', c: 'general', s: ['ㄩㄝ', 'ㄍㄨㄤ'], m: '灑落古遺跡的銀白光輝' },
  { w: '火焰', c: 'general', s: ['ㄏㄨㄛ', 'ㄧㄢ'], m: '炙熱跳躍的赤紅火舌' },
  { w: '雷鳴', c: 'general', s: ['ㄌㄟ', 'ㄇㄧㄥ'], m: '震懾群魔的轟隆雷聲' },
  { w: '疾風', c: 'general', s: ['ㄐㄧ', 'ㄈㄥ'], m: '迅捷如箭的強勁氣流' },
  { w: '勝利', c: 'general', s: ['ㄕㄥ', 'ㄌㄧ'], m: '克敵制勝的最終凱旋' },
  { w: '信念', c: 'general', s: ['ㄒㄧㄣ', 'ㄋㄧㄢ'], m: '矢志不移的內心堅持' },
  { w: '冒險', c: 'general', s: ['ㄇㄠ', 'ㄒㄧㄢ'], m: '向未知世界邁進的壯舉' },
  { w: '夥伴', c: 'general', s: ['ㄏㄨㄛ', 'ㄅㄢ'], m: '並肩作戰的隊友' },
  { w: '英雄', c: 'general', s: ['ㄧㄥ', 'ㄒㄩㄥ'], m: '挺身拯救眾人的傳奇人物' },
  { w: '詩歌', c: 'general', s: ['ㄕ', 'ㄍㄜ'], m: '傳頌於大地之間的動人樂章' },
  { w: '太陽', c: 'general', s: ['ㄊㄞ', 'ㄧㄤ'], m: '賜予大地生機的烈日' },
  { w: '高山', c: 'general', s: ['ㄍㄠ', 'ㄕㄢ'], m: '巍峨聳立入雲的壯麗山岳' },
  { w: '清泉', c: 'general', s: ['ㄑㄧㄥ', 'ㄑㄩㄢ'], m: '澄澈甘甜的湧出泉水' },
  { w: '黃金', c: 'general', s: ['ㄏㄨㄤ', 'ㄐㄧㄣ'], m: '閃耀不朽光澤的珍貴金屬' },

  // 聖經詞語（供注音聯想推薦、電腦夥伴、旅人典籍與離線備援；線上另支援和合本全經文即時檢索）
  // ── 聖經核心與神聖稱號 ──
  { w: '聖經', c: 'bible', s: ['ㄕㄥ', 'ㄐㄧㄥ'], m: '聖經都是神所默示的，於教訓、督責、使人歸正都是有益的', ref: '提後 3:16' },
  { w: '舊約', c: 'bible', s: ['ㄐㄧㄡ', 'ㄩㄝ'], m: '從創世記至瑪拉基書的三十九卷聖經', ref: '林後 3:14' },
  { w: '新約', c: 'bible', s: ['ㄒㄧㄣ', 'ㄩㄝ'], m: '基督以寶血所立的全新救恩盟約', ref: '路 22:20' },
  { w: '上帝', c: 'bible', s: ['ㄕㄤ', 'ㄉㄧ'], m: '創造天地萬物的獨一真神', ref: '創 1:1' },
  { w: '真神', c: 'bible', s: ['ㄓㄣ', 'ㄕㄣ'], m: '活著的永生神，萬有的創造主', ref: '耶 10:10' },
  { w: '天父', c: 'bible', s: ['ㄊㄧㄢ', 'ㄈㄨ'], m: '在天上慈愛看顧兒女的父神', ref: '太 6:9' },
  { w: '耶和華', c: 'bible', s: ['ㄧㄝ', 'ㄏㄜ', 'ㄏㄨㄚ'], m: '自有永有的真神聖名', ref: '出 3:14' },
  { w: '耶穌', c: 'bible', s: ['ㄧㄝ', 'ㄙㄨ'], m: '救主之名，意為耶和華是拯救', ref: '太 1:21' },
  { w: '基督', c: 'bible', s: ['ㄐㄧ', 'ㄉㄨ'], m: '受膏者，神所應許差來的救贖君王', ref: '太 16:16' },
  { w: '耶穌基督', c: 'bible', s: ['ㄧㄝ', 'ㄙㄨ', 'ㄐㄧ', 'ㄉㄨ'], m: '神的兒子，世人的救主與萬王之王', ref: '可 1:1' },
  { w: '彌賽亞', c: 'bible', s: ['ㄇㄧ', 'ㄙㄞ', 'ㄧㄚ'], m: '希伯來文「受膏者」，即基督', ref: '約 1:41' },
  { w: '聖靈', c: 'bible', s: ['ㄕㄥ', 'ㄌㄧㄥ'], m: '賜予能力、真理與引導的保惠師', ref: '約 14:26' },
  { w: '保惠師', c: 'bible', s: ['ㄅㄠ', 'ㄏㄨㄟ', 'ㄕ'], m: '奉主名差來永遠與信徒同在的聖靈', ref: '約 14:16' },
  { w: '救主', c: 'bible', s: ['ㄐㄧㄡ', 'ㄓㄨ'], m: '將百姓從罪惡裡救出來的拯救者', ref: '路 2:11' },
  { w: '救贖主', c: 'bible', s: ['ㄐㄧㄡ', 'ㄕㄨ', 'ㄓㄨ'], m: '我知道我的救贖主活著', ref: '伯 19:25' },
  { w: '造物主', c: 'bible', s: ['ㄗㄠ', 'ㄨ', 'ㄓㄨ'], m: '起初創造諸天與大地的全能主', ref: '羅 1:25' },
  { w: '全能神', c: 'bible', s: ['ㄑㄩㄢ', 'ㄋㄥ', 'ㄕㄣ'], m: '無所不能、行奇事的至高真神', ref: '創 17:1' },
  { w: '至高者', c: 'bible', s: ['ㄓ', 'ㄍㄠ', 'ㄓㄜ'], m: '住在至高者隱密處的，必住在全能者蔭下', ref: '詩 91:1' },
  { w: '人子', c: 'bible', s: ['ㄖㄣ', 'ㄗ'], m: '耶穌自稱的彌賽亞稱號，來為尋找拯救失喪的人', ref: '路 19:10' },
  { w: '羔羊', c: 'bible', s: ['ㄍㄠ', 'ㄧㄤ'], m: '看哪，神的羔羊，除去世人罪孽的', ref: '約 1:29' },
  { w: '好牧人', c: 'bible', s: ['ㄏㄠ', 'ㄇㄨ', 'ㄖㄣ'], m: '我是好牧人，好牧人為羊捨命', ref: '約 10:11' },
  { w: '牧羊人', c: 'bible', s: ['ㄇㄨ', 'ㄧㄤ', 'ㄖㄣ'], m: '細心引領羊群的好牧人', ref: '詩 23:1' },
  { w: '以馬內利', c: 'bible', s: ['ㄧ', 'ㄇㄚ', 'ㄋㄟ', 'ㄌㄧ'], m: '神與我們同在', ref: '賽 7:14' },
  { w: '哈利路亞', c: 'bible', s: ['ㄏㄚ', 'ㄌㄧ', 'ㄌㄨ', 'ㄧㄚ'], m: '你們要讚美耶和華', ref: '啟 19:1' },
  { w: '和散那', c: 'bible', s: ['ㄏㄜ', 'ㄙㄢ', 'ㄋㄚ'], m: '求你拯救！高高在上和散那', ref: '太 21:9' },
  { w: '阿們', c: 'bible', s: ['ㄚ', 'ㄇㄣ'], m: '誠心所願、實實在在', ref: '啟 22:21' },
  { w: '阿爸父', c: 'bible', s: ['ㄚ', 'ㄅㄚ', 'ㄈㄨ'], m: '兒女向天父親密呼求的稱呼', ref: '羅 8:15' },
  { w: '萬王之王', c: 'bible', s: ['ㄨㄢ', 'ㄨㄤ', 'ㄓ', 'ㄨㄤ'], m: '在萬國萬王之上掌權的至高君王', ref: '啟 19:16' },
  { w: '萬主之主', c: 'bible', s: ['ㄨㄢ', 'ㄓㄨ', 'ㄓ', 'ㄓㄨ'], m: '超越一切權柄與主宰的至高主', ref: '啟 19:16' },

  // ── 舊約與新約人物 ──
  { w: '亞當', c: 'bible', s: ['ㄧㄚ', 'ㄉㄤ'], m: '神照自己形像所造的第一個人', ref: '創 2:7' },
  { w: '夏娃', c: 'bible', s: ['ㄒㄧㄚ', 'ㄨㄚ'], m: '眾生之母，亞當的配偶', ref: '創 3:20' },
  { w: '挪亞', c: 'bible', s: ['ㄋㄨㄛ', 'ㄧㄚ'], m: '憑信心建造方舟的義人', ref: '創 6:9' },
  { w: '亞伯拉罕', c: 'bible', s: ['ㄧㄚ', 'ㄅㄛ', 'ㄌㄚ', 'ㄏㄢ'], m: '憑信心領受應許的信心之父', ref: '創 17:5' },
  { w: '撒拉', c: 'bible', s: ['ㄙㄚ', 'ㄌㄚ'], m: '亞伯拉罕之妻、多國之母', ref: '創 17:15' },
  { w: '以撒', c: 'bible', s: ['ㄧ', 'ㄙㄚ'], m: '亞伯拉罕憑應許所生之子，名意喜笑', ref: '創 21:3' },
  { w: '雅各', c: 'bible', s: ['ㄧㄚ', 'ㄍㄜ'], m: '與神摔跤得名以色列的先祖', ref: '創 32:28' },
  { w: '約瑟', c: 'bible', s: ['ㄩㄝ', 'ㄙㄜ'], m: '憑智慧與信心拯救全家的埃及宰相', ref: '創 41:41' },
  { w: '摩西', c: 'bible', s: ['ㄇㄛ', 'ㄒㄧ'], m: '帶領以色列人出埃及的先知', ref: '出 3:10' },
  { w: '亞倫', c: 'bible', s: ['ㄧㄚ', 'ㄌㄨㄣ'], m: '摩西的兄長，以色列第一位大祭司', ref: '出 28:1' },
  { w: '米利暗', c: 'bible', s: ['ㄇㄧ', 'ㄌㄧ', 'ㄢ'], m: '過紅海後擊鼓讚美的女先知', ref: '出 15:20' },
  { w: '約書亞', c: 'bible', s: ['ㄩㄝ', 'ㄕㄨ', 'ㄧㄚ'], m: '剛強壯膽帶領百姓進入迦南的領袖', ref: '書 1:9' },
  { w: '迦勒', c: 'bible', s: ['ㄐㄧㄚ', 'ㄌㄜ'], m: '專心跟從耶和華、老當益壯的勇士', ref: '書 14:14' },
  { w: '底波拉', c: 'bible', s: ['ㄉㄧ', 'ㄅㄛ', 'ㄌㄚ'], m: '以色列的女士師與先知', ref: '士 4:4' },
  { w: '基甸', c: 'bible', s: ['ㄐㄧ', 'ㄉㄧㄢ'], m: '率領三百勇士倚靠神克敵致勝的士師', ref: '士 7:7' },
  { w: '參孫', c: 'bible', s: ['ㄕㄣ', 'ㄙㄨㄣ'], m: '生來歸神作拿細耳人的大力士師', ref: '士 13:24' },
  { w: '路得', c: 'bible', s: ['ㄌㄨ', 'ㄉㄜ'], m: '以忠誠孝心跟隨婆婆的摩押女子', ref: '得 1:16' },
  { w: '波阿斯', c: 'bible', s: ['ㄅㄛ', 'ㄚ', 'ㄙ'], m: '伯利恆恩待路得的至近親屬', ref: '得 2:1' },
  { w: '撒母耳', c: 'bible', s: ['ㄙㄚ', 'ㄇㄨ', 'ㄦ'], m: '從小在聖殿事奉、膏立君王的先知', ref: '撒上 3:20' },
  { w: '掃羅', c: 'bible', s: ['ㄙㄠ', 'ㄌㄨㄛ'], m: '以色列第一位君王', ref: '撒上 10:1' },
  { w: '大衛', c: 'bible', s: ['ㄉㄚ', 'ㄨㄟ'], m: '合神心意的牧羊人與以色列君王', ref: '撒上 16:13' },
  { w: '約拿單', c: 'bible', s: ['ㄩㄝ', 'ㄋㄚ', 'ㄉㄢ'], m: '與大衛結為生死之交的王子', ref: '撒上 18:1' },
  { w: '所羅門', c: 'bible', s: ['ㄙㄨㄛ', 'ㄌㄨㄛ', 'ㄇㄣ'], m: '求神賜下智慧並建造聖殿的君王', ref: '王上 3:9' },
  { w: '以利亞', c: 'bible', s: ['ㄧ', 'ㄌㄧ', 'ㄧㄚ'], m: '迦密山祈求天火降下的大先知', ref: '王上 18:36' },
  { w: '以利沙', c: 'bible', s: ['ㄧ', 'ㄌㄧ', 'ㄕㄚ'], m: '領受加倍感動接續以利亞的先知', ref: '王下 2:9' },
  { w: '約伯', c: 'bible', s: ['ㄩㄝ', 'ㄅㄛ'], m: '在極大苦難中仍堅守信心的完全正直人', ref: '伯 1:1' },
  { w: '以賽亞', c: 'bible', s: ['ㄧ', 'ㄙㄞ', 'ㄧㄚ'], m: '預言彌賽亞降生與受苦僕人的先知', ref: '賽 6:8' },
  { w: '耶利米', c: 'bible', s: ['ㄧㄝ', 'ㄌㄧ', 'ㄇㄧ'], m: '為百姓哀哭守望的流淚先知', ref: '耶 1:5' },
  { w: '以西結', c: 'bible', s: ['ㄧ', 'ㄒㄧ', 'ㄐㄧㄝ'], m: '在迦巴魯河邊看見神榮耀異象的先知', ref: '結 1:1' },
  { w: '但以理', c: 'bible', s: ['ㄉㄢ', 'ㄧ', 'ㄌㄧ'], m: '在獅子坑中蒙神保守的忠心先知', ref: '但 6:22' },
  { w: '約拿', c: 'bible', s: ['ㄩㄝ', 'ㄋㄚ'], m: '在魚腹中禱告後往尼尼微傳道的先知', ref: '拿 2:1' },
  { w: '尼希米', c: 'bible', s: ['ㄋㄧ', 'ㄒㄧ', 'ㄇㄧ'], m: '帶領百姓五十二天重建耶路撒冷城牆的省長', ref: '尼 6:15' },
  { w: '以斯帖', c: 'bible', s: ['ㄧ', 'ㄙ', 'ㄊㄧㄝ'], m: '勇敢進見王、拯救本族的波斯王后', ref: '斯 4:14' },
  { w: '馬利亞', c: 'bible', s: ['ㄇㄚ', 'ㄌㄧ', 'ㄧㄚ'], m: '蒙大恩順服神旨意的耶穌母親', ref: '路 1:38' },
  { w: '施洗約翰', c: 'bible', s: ['ㄕ', 'ㄒㄧ', 'ㄩㄝ', 'ㄏㄢ'], m: '在曠野為主預備道路的先鋒', ref: '太 3:1' },
  { w: '彼得', c: 'bible', s: ['ㄅㄧ', 'ㄉㄜ'], m: '意為磐石的使徒，建立初期教會的柱石', ref: '太 16:18' },
  { w: '約翰', c: 'bible', s: ['ㄩㄝ', 'ㄏㄢ'], m: '主所愛的門徒，撰寫福音書與啟示錄', ref: '約 21:20' },
  { w: '馬太', c: 'bible', s: ['ㄇㄚ', 'ㄊㄞ'], m: '蒙主呼召跟從的稅吏使徒', ref: '太 9:9' },
  { w: '馬可', c: 'bible', s: ['ㄇㄚ', 'ㄎㄜ'], m: '馬可福音作者，與彼得保羅同工', ref: '提後 4:11' },
  { w: '路加', c: 'bible', s: ['ㄌㄨ', 'ㄐㄧㄚ'], m: '親愛的醫生，路加福音與使徒行傳作者', ref: '西 4:14' },
  { w: '保羅', c: 'bible', s: ['ㄅㄠ', 'ㄌㄨㄛ'], m: '向外邦傳揚福音、寫下多卷書信的使徒', ref: '羅 1:1' },
  { w: '提摩太', c: 'bible', s: ['ㄊㄧ', 'ㄇㄛ', 'ㄊㄞ'], m: '保羅在真道上的年輕真兒子與牧者', ref: '提前 1:2' },
  { w: '巴拿巴', c: 'bible', s: ['ㄅㄚ', 'ㄋㄚ', 'ㄅㄚ'], m: '意為勸慰子，提攜保羅同去宣教的同工', ref: '徒 4:36' },
  { w: '司提反', c: 'bible', s: ['ㄙ', 'ㄊㄧ', 'ㄈㄢ'], m: '滿有聖靈與智慧的首位殉道執事', ref: '徒 7:55' },
  { w: '多馬', c: 'bible', s: ['ㄉㄨㄛ', 'ㄇㄚ'], m: '親見復活主後高呼「我的主、我的神」的門徒', ref: '約 20:28' },
  { w: '拉撒路', c: 'bible', s: ['ㄌㄚ', 'ㄙㄚ', 'ㄌㄨ'], m: '死後四天蒙耶穌呼喚復活走出墳墓的友人', ref: '約 11:43' },
  { w: '馬大', c: 'bible', s: ['ㄇㄚ', 'ㄉㄚ'], m: '熱心接待耶穌的伯大尼姊妹', ref: '路 10:38' },
  { w: '撒該', c: 'bible', s: ['ㄙㄚ', 'ㄍㄞ'], m: '爬上桑樹仰望耶穌而生命翻轉的稅吏長', ref: '路 19:2' },
  { w: '尼哥底母', c: 'bible', s: ['ㄋㄧ', 'ㄍㄜ', 'ㄉㄧ', 'ㄇㄨ'], m: '夜裡來見耶穌領受重生真理的猶太官', ref: '約 3:1' },
  { w: '哥尼流', c: 'bible', s: ['ㄍㄜ', 'ㄋㄧ', 'ㄌㄧㄡ'], m: '虔誠敬畏神、領受聖靈的外邦百夫長', ref: '徒 10:1' },
  { w: '彼拉多', c: 'bible', s: ['ㄅㄧ', 'ㄌㄚ', 'ㄉㄨㄛ'], m: '審判耶穌的猶太巡撫', ref: '太 27:2' },

  // ── 聖經地名、事件與聖物 ──
  { w: '伊甸園', c: 'bible', s: ['ㄧ', 'ㄉㄧㄢ', 'ㄩㄢ'], m: '起初神在東方預備的美好樂園', ref: '創 2:8' },
  { w: '生命樹', c: 'bible', s: ['ㄕㄥ', 'ㄇㄧㄥ', 'ㄕㄨ'], m: '佇立聖城結滿十二樣果子之樹', ref: '啟 22:2' },
  { w: '方舟', c: 'bible', s: ['ㄈㄤ', 'ㄓㄡ'], m: '挪亞在大洪水中保存生命的巨船', ref: '創 6:14' },
  { w: '洪水', c: 'bible', s: ['ㄏㄨㄥ', 'ㄕㄨㄟ'], m: '挪亞時代淹沒大地的大水與彩虹立約', ref: '創 7:17' },
  { w: '彩虹', c: 'bible', s: ['ㄘㄞ', 'ㄏㄨㄥ'], m: '神立在雲彩中永不再以洪水滅世的記號', ref: '創 9:13' },
  { w: '巴別塔', c: 'bible', s: ['ㄅㄚ', 'ㄅㄧㄝ', 'ㄊㄚ'], m: '人類企圖塔頂通天而被變亂口音之塔', ref: '創 11:4' },
  { w: '所多瑪', c: 'bible', s: ['ㄙㄨㄛ', 'ㄉㄨㄛ', 'ㄇㄚ'], m: '亞伯拉罕曾為其中的義人代求之城', ref: '創 18:20' },
  { w: '埃及', c: 'bible', s: ['ㄞ', 'ㄐㄧ'], m: '神伸出大能膀臂領以色列人離開的為奴之地', ref: '出 12:41' },
  { w: '紅海', c: 'bible', s: ['ㄏㄨㄥ', 'ㄏㄞ'], m: '摩西舉杖分開海水讓百姓走乾地之處', ref: '出 14:21' },
  { w: '曠野', c: 'bible', s: ['ㄎㄨㄤ', 'ㄧㄝ'], m: '經歷試煉與仰望神嗎哪供應之地', ref: '出 15:22' },
  { w: '嗎哪', c: 'bible', s: ['ㄇㄚ', 'ㄋㄚ'], m: '曠野早晨從天而降如霜的奇妙食糧', ref: '出 16:31' },
  { w: '雲柱', c: 'bible', s: ['ㄩㄣ', 'ㄓㄨ'], m: '日間在曠野引導以色列人行路的榮耀雲彩', ref: '出 13:21' },
  { w: '火柱', c: 'bible', s: ['ㄏㄨㄛ', 'ㄓㄨ'], m: '夜間在曠野光照百姓前行的神同在記號', ref: '出 13:21' },
  { w: '西奈山', c: 'bible', s: ['ㄒㄧ', 'ㄋㄞ', 'ㄕㄢ'], m: '神降臨烈火密雲中頒布十誡的聖山', ref: '出 19:20' },
  { w: '十誡', c: 'bible', s: ['ㄕ', 'ㄐㄧㄝ'], m: '神在西奈山頒布刻於石版的十條誡命', ref: '出 20:1' },
  { w: '會幕', c: 'bible', s: ['ㄏㄨㄟ', 'ㄇㄨ'], m: '曠野中百姓與神相會的移動帳幕', ref: '出 25:8' },
  { w: '約櫃', c: 'bible', s: ['ㄩㄝ', 'ㄍㄨㄟ'], m: '內藏法版、象徵神同在的精金聖物', ref: '書 3:3' },
  { w: '至聖所', c: 'bible', s: ['ㄓ', 'ㄕㄥ', 'ㄙㄨㄛ'], m: '安置約櫃與施恩座的聖殿最深處', ref: '來 9:3' },
  { w: '施恩座', c: 'bible', s: ['ㄕ', 'ㄣ', 'ㄗㄨㄛ'], m: '約櫃之上基路伯遮掩、神施憐憫之處', ref: '出 25:17' },
  { w: '金燈臺', c: 'bible', s: ['ㄐㄧㄣ', 'ㄉㄥ', 'ㄊㄞ'], m: '精金錘出七盞常明之燈的聖所器物', ref: '出 25:31' },
  { w: '祭壇', c: 'bible', s: ['ㄐㄧ', 'ㄊㄢ'], m: '獻祭禱告與神立約敬拜的聖壇', ref: '創 8:20' },
  { w: '迦南', c: 'bible', s: ['ㄐㄧㄚ', 'ㄋㄢ'], m: '神起誓賜給亞伯拉罕後裔的流奶與蜜之地', ref: '創 12:5' },
  { w: '約旦河', c: 'bible', s: ['ㄩㄝ', 'ㄉㄢ', 'ㄏㄜ'], m: '祭司抬約櫃踏入即分開、亦為耶穌受洗之河', ref: '書 3:17' },
  { w: '耶利哥', c: 'bible', s: ['ㄧㄝ', 'ㄌㄧ', 'ㄍㄜ'], m: '百姓繞城七日呼喊吹角而城牆倒塌之城', ref: '書 6:20' },
  { w: '耶路撒冷', c: 'bible', s: ['ㄧㄝ', 'ㄌㄨ', 'ㄙㄚ', 'ㄌㄥ'], m: '平安之城、大君王的聖城', ref: '詩 122:6' },
  { w: '錫安', c: 'bible', s: ['ㄒㄧ', 'ㄢ'], m: '大衛之城與聖殿所在的神聖保障', ref: '詩 48:2' },
  { w: '錫安山', c: 'bible', s: ['ㄒㄧ', 'ㄢ', 'ㄕㄢ'], m: '神所揀選永遠居住的聖山', ref: '詩 125:1' },
  { w: '聖殿', c: 'bible', s: ['ㄕㄥ', 'ㄉㄧㄢ'], m: '敬拜神與萬民禱告的莊嚴殿宇', ref: '王上 8:13' },
  { w: '伯利恆', c: 'bible', s: ['ㄅㄛ', 'ㄌㄧ', 'ㄏㄥ'], m: '意為糧食之家，大衛與耶穌誕生之城', ref: '彌 5:2' },
  { w: '拿撒勒', c: 'bible', s: ['ㄋㄚ', 'ㄙㄚ', 'ㄌㄜ'], m: '耶穌自幼成長的加利利山城', ref: '太 2:23' },
  { w: '加利利', c: 'bible', s: ['ㄐㄧㄚ', 'ㄌㄧ', 'ㄌㄧ'], m: '耶穌傳道行神蹟與呼召門徒的湖區', ref: '太 4:18' },
  { w: '迦百農', c: 'bible', s: ['ㄐㄧㄚ', 'ㄅㄞ', 'ㄋㄨㄥ'], m: '耶穌在加利利海邊傳道的宣教中心', ref: '太 4:13' },
  { w: '橄欖山', c: 'bible', s: ['ㄍㄢ', 'ㄌㄢ', 'ㄕㄢ'], m: '耶穌祈禱、教導並榮耀升天之山', ref: '徒 1:12' },
  { w: '客西馬尼', c: 'bible', s: ['ㄎㄜ', 'ㄒㄧ', 'ㄇㄚ', 'ㄋㄧ'], m: '耶穌被賣前切切禱告順服父旨之園', ref: '太 26:36' },
  { w: '各各他', c: 'bible', s: ['ㄍㄜ', 'ㄍㄜ', 'ㄊㄚ'], m: '耶穌為世人背負十架受難之處', ref: '約 19:17' },
  { w: '十字架', c: 'bible', s: ['ㄕ', 'ㄗ', 'ㄐㄧㄚ'], m: '基督捨命成就救贖與慈愛的永恆記號', ref: '林前 1:18' },
  { w: '撒瑪利亞', c: 'bible', s: ['ㄙㄚ', 'ㄇㄚ', 'ㄌㄧ', 'ㄧㄚ'], m: '耶穌在井旁賜下活水真理之地', ref: '約 4:4' },
  { w: '巴比倫', c: 'bible', s: ['ㄅㄚ', 'ㄅㄧ', 'ㄌㄨㄣ'], m: '猶大百姓曾被擄七十年之古國', ref: '詩 137:1' },
  { w: '尼尼微', c: 'bible', s: ['ㄋㄧ', 'ㄋㄧ', 'ㄨㄟ'], m: '聽見約拿傳道全城披麻悔改的大城', ref: '拿 3:5' },
  { w: '安提阿', c: 'bible', s: ['ㄢ', 'ㄊㄧ', 'ㄚ'], m: '門徒首次被稱為基督徒的宣教重鎮', ref: '徒 11:26' },
  { w: '大馬色', c: 'bible', s: ['ㄉㄚ', 'ㄇㄚ', 'ㄙㄜ'], m: '保羅在路上遇見大光歸主之城', ref: '徒 9:3' },
  { w: '哥林多', c: 'bible', s: ['ㄍㄜ', 'ㄌㄧㄣ', 'ㄉㄨㄛ'], m: '保羅建立教會並寫下愛的真諦書信之城', ref: '林前 1:2' },
  { w: '以弗所', c: 'bible', s: ['ㄧ', 'ㄈㄨ', 'ㄙㄨㄛ'], m: '保羅教導全副軍裝的亞西亞大城', ref: '弗 1:1' },
  { w: '腓立比', c: 'bible', s: ['ㄈㄟ', 'ㄌㄧ', 'ㄅㄧ'], m: '歐洲首間教會，充滿喜樂的書信收信城', ref: '腓 1:1' },
  { w: '羅馬', c: 'bible', s: ['ㄌㄨㄛ', 'ㄇㄚ'], m: '保羅寫下因信稱義書信並見證福音之都', ref: '羅 1:7' },
  { w: '以色列', c: 'bible', s: ['ㄧ', 'ㄙㄜ', 'ㄌㄧㄝ'], m: '神所揀選立約的十二支派選民之國', ref: '創 32:28' },

  // ── 福音真理、美德、敬拜與教會 ──
  { w: '活水', c: 'bible', s: ['ㄏㄨㄛ', 'ㄕㄨㄟ'], m: '湧流到永生的生命之水', ref: '約 4:14' },
  { w: '磐石', c: 'bible', s: ['ㄆㄢ', 'ㄕ'], m: '堅固不動搖的根基與避難所', ref: '詩 18:2' },
  { w: '房角石', c: 'bible', s: ['ㄈㄤ', 'ㄐㄧㄠ', 'ㄕ'], m: '匠人所棄的石頭已成了房角的頭塊石頭', ref: '詩 118:22' },
  { w: '葡萄樹', c: 'bible', s: ['ㄆㄨ', 'ㄊㄠ', 'ㄕㄨ'], m: '我是葡萄樹，你們是枝子，常在我裡面的就多結果子', ref: '約 15:5' },
  { w: '救恩', c: 'bible', s: ['ㄐㄧㄡ', 'ㄣ'], m: '出於慈愛與憐憫的拯救大恩', ref: '詩 62:1' },
  { w: '福音', c: 'bible', s: ['ㄈㄨ', 'ㄧㄣ'], m: '神的大能，要救一切相信的好消息', ref: '羅 1:16' },
  { w: '恩典', c: 'bible', s: ['ㄣ', 'ㄉㄧㄢ'], m: '本乎恩、因著信白白賜下的禮物', ref: '弗 2:8' },
  { w: '真理', c: 'bible', s: ['ㄓㄣ', 'ㄌㄧ'], m: '你們必曉得真理，真理必叫你們得以自由', ref: '約 8:32' },
  { w: '道路', c: 'bible', s: ['ㄉㄠ', 'ㄌㄨ'], m: '我就是道路、真理、生命', ref: '約 14:6' },
  { w: '生命', c: 'bible', s: ['ㄕㄥ', 'ㄇㄧㄥ'], m: '我來了，是要叫羊得生命，並且得的更豐盛', ref: '約 10:10' },
  { w: '光明', c: 'bible', s: ['ㄍㄨㄤ', 'ㄇㄧㄥ'], m: '光照在黑暗裡，黑暗卻不接受光', ref: '約 1:5' },
  { w: '慈愛', c: 'bible', s: ['ㄘ', 'ㄞ'], m: '祂的慈愛永遠長存', ref: '詩 136:1' },
  { w: '公義', c: 'bible', s: ['ㄍㄨㄥ', 'ㄧ'], m: '惟願公平如大水滾滾，使公義如江河滔滔', ref: '摩 5:24' },
  { w: '聖潔', c: 'bible', s: ['ㄕㄥ', 'ㄐㄧㄝ'], m: '你們要聖潔，因為我是聖潔的', ref: '彼前 1:16' },
  { w: '憐憫', c: 'bible', s: ['ㄌㄧㄢ', 'ㄇㄧㄣ'], m: '憐恤人的人有福了，因為他們必蒙憐恤', ref: '太 5:7' },
  { w: '平安', c: 'bible', s: ['ㄆㄧㄥ', 'ㄢ'], m: '出人意外、保守心懷意念的平靜', ref: '腓 4:7' },
  { w: '喜樂', c: 'bible', s: ['ㄒㄧ', 'ㄌㄜ'], m: '靠耶和華而得的喜樂是你們的力量', ref: '尼 8:10' },
  { w: '信心', c: 'bible', s: ['ㄒㄧㄣ', 'ㄒㄧㄣ'], m: '信就是所望之事的實底，是未見之事的確據', ref: '來 11:1' },
  { w: '盼望', c: 'bible', s: ['ㄆㄢ', 'ㄨㄤ'], m: '如同靈魂之錨又堅固又牢靠的指望', ref: '來 6:19' },
  { w: '愛心', c: 'bible', s: ['ㄞ', 'ㄒㄧㄣ'], m: '愛是恆久忍耐，又有恩慈', ref: '林前 13:4' },
  { w: '忍耐', c: 'bible', s: ['ㄖㄣ', 'ㄋㄞ'], m: '患難生忍耐，忍耐生老練，老練生盼望', ref: '羅 5:3' },
  { w: '恩慈', c: 'bible', s: ['ㄣ', 'ㄘ'], m: '聖靈所結的果子之一，以溫厚待人', ref: '加 5:22' },
  { w: '良善', c: 'bible', s: ['ㄌㄧㄤ', 'ㄕㄢ'], m: '聖靈所結的果子之一，正直行善', ref: '加 5:22' },
  { w: '信實', c: 'bible', s: ['ㄒㄧㄣ', 'ㄕ'], m: '每早晨都是新的，你的誠實極其廣大', ref: '哀 3:23' },
  { w: '溫柔', c: 'bible', s: ['ㄨㄣ', 'ㄖㄡ'], m: '溫柔的人有福了，因為他們必承受地土', ref: '太 5:5' },
  { w: '節制', c: 'bible', s: ['ㄐㄧㄝ', 'ㄓ'], m: '聖靈所結的果子之一，凡事自守有度', ref: '加 5:23' },
  { w: '謙卑', c: 'bible', s: ['ㄑㄧㄢ', 'ㄅㄟ'], m: '行公義，好憐憫，存謙卑的心與神同行', ref: '彌 6:8' },
  { w: '順服', c: 'bible', s: ['ㄕㄨㄣ', 'ㄈㄨ'], m: '聽命勝於獻祭，順從勝於公羊的脂油', ref: '撒上 15:22' },
  { w: '敬畏', c: 'bible', s: ['ㄐㄧㄥ', 'ㄨㄟ'], m: '敬畏耶和華是智慧的開端', ref: '箴 9:10' },
  { w: '智慧', c: 'bible', s: ['ㄓ', 'ㄏㄨㄟ'], m: '認識至聖者便是聰明', ref: '箴 9:10' },
  { w: '榮耀', c: 'bible', s: ['ㄖㄨㄥ', 'ㄧㄠ'], m: '諸天述說神的榮耀，穹蒼傳揚祂的手段', ref: '詩 19:1' },
  { w: '權柄', c: 'bible', s: ['ㄑㄩㄢ', 'ㄅㄧㄥ'], m: '天上地下所有的權柄都賜給我了', ref: '太 28:18' },
  { w: '能力', c: 'bible', s: ['ㄋㄥ', 'ㄌㄧ'], m: '我靠著那加給我力量的，凡事都能做', ref: '腓 4:13' },
  { w: '祝福', c: 'bible', s: ['ㄓㄨ', 'ㄈㄨ'], m: '願耶和華賜福給你，保護你', ref: '民 6:24' },
  { w: '應許', c: 'bible', s: ['ㄧㄥ', 'ㄒㄩ'], m: '神的應許不論有多少，在基督都是是的', ref: '林後 1:20' },
  { w: '立約', c: 'bible', s: ['ㄌㄧ', 'ㄩㄝ'], m: '神與人立定永不廢棄的恩典之約', ref: '創 9:11' },
  { w: '天國', c: 'bible', s: ['ㄊㄧㄢ', 'ㄍㄨㄛ'], m: '充滿公義、和平與聖靈中喜樂的國度', ref: '太 4:17' },
  { w: '天堂', c: 'bible', s: ['ㄊㄧㄢ', 'ㄊㄤ'], m: '神榮耀居所，基督升上高天之處', ref: '來 9:24' },
  { w: '樂園', c: 'bible', s: ['ㄌㄜ', 'ㄩㄢ'], m: '今日你要同我在樂園裡了', ref: '路 23:43' },
  { w: '永生', c: 'bible', s: ['ㄩㄥ', 'ㄕㄥ'], m: '叫一切信祂的，不致滅亡，反得永生', ref: '約 3:16' },
  { w: '復活', c: 'bible', s: ['ㄈㄨ', 'ㄏㄨㄛ'], m: '復活在我，生命也在我', ref: '約 11:25' },
  { w: '升天', c: 'bible', s: ['ㄕㄥ', 'ㄊㄧㄢ'], m: '耶穌復活四十日後在門徒眼前榮耀升天', ref: '徒 1:9' },
  { w: '審判', c: 'bible', s: ['ㄕㄣ', 'ㄆㄢ'], m: '按公義審判世界的主', ref: '詩 9:8' },
  { w: '悔改', c: 'bible', s: ['ㄏㄨㄟ', 'ㄍㄞ'], m: '天國近了，你們應當悔改', ref: '太 4:17' },
  { w: '赦免', c: 'bible', s: ['ㄕㄜ', 'ㄇㄧㄢ'], m: '我們若認自己的罪，神必要赦免我們的罪', ref: '約一 1:9' },
  { w: '饒恕', c: 'bible', s: ['ㄖㄠ', 'ㄕㄨ'], m: '不是到七次，乃是到七十個七次', ref: '太 18:22' },
  { w: '稱義', c: 'bible', s: ['ㄔㄥ', 'ㄧ'], m: '我們既因信稱義，就藉著主與神相和', ref: '羅 5:1' },
  { w: '成聖', c: 'bible', s: ['ㄔㄥ', 'ㄕㄥ'], m: '神的旨意就是要你們成為聖潔', ref: '帖前 4:3' },
  { w: '重生', c: 'bible', s: ['ㄔㄨㄥ', 'ㄕㄥ'], m: '人若不重生，就不能見神的國', ref: '約 3:3' },
  { w: '得救', c: 'bible', s: ['ㄉㄜ', 'ㄐㄧㄡ'], m: '你若口裡認耶穌為主，心裡信神叫祂復活，就必得救', ref: '羅 10:9' },
  { w: '得勝', c: 'bible', s: ['ㄉㄜ', 'ㄕㄥ'], m: '靠著愛我們的主，在這一切的事上已經得勝有餘', ref: '羅 8:37' },
  { w: '贖罪', c: 'bible', s: ['ㄕㄨ', 'ㄗㄨㄟ'], m: '以寶血洗淨過犯、使人與神和好', ref: '羅 3:25' },
  { w: '寶血', c: 'bible', s: ['ㄅㄠ', 'ㄒㄧㄝ'], m: '憑著基督的寶血，如同無瑕疵無玷污的羔羊之血', ref: '彼前 1:19' },
  { w: '神蹟', c: 'bible', s: ['ㄕㄣ', 'ㄐㄧ'], m: '彰顯神大能與榮耀的超自然作為', ref: '約 2:11' },
  { w: '奇事', c: 'bible', s: ['ㄑㄧ', 'ㄕ'], m: '惟獨你行奇事，你的名永遠受讚美', ref: '詩 72:18' },
  { w: '讚美', c: 'bible', s: ['ㄗㄢ', 'ㄇㄟ'], m: '凡有氣息的都要讚美耶和華', ref: '詩 150:6' },
  { w: '敬拜', c: 'bible', s: ['ㄐㄧㄥ', 'ㄅㄞ'], m: '用心靈和誠實拜父', ref: '約 4:24' },
  { w: '感恩', c: 'bible', s: ['ㄍㄢ', 'ㄣ'], m: '當稱謝進入祂的門，當讚美進入祂的院', ref: '詩 100:4' },
  { w: '禱告', c: 'bible', s: ['ㄉㄠ', 'ㄍㄠ'], m: '不住的禱告，凡事謝恩', ref: '帖前 5:17' },
  { w: '祈禱', c: 'bible', s: ['ㄑㄧ', 'ㄉㄠ'], m: '義人祈禱所發的力量是大有功效的', ref: '雅 5:16' },
  { w: '禁食', c: 'bible', s: ['ㄐㄧㄣ', 'ㄕ'], m: '刻苦己心、專一尋求神面貌的屬靈操練', ref: '太 6:17' },
  { w: '奉獻', c: 'bible', s: ['ㄈㄥ', 'ㄒㄧㄢ'], m: '將身體獻上，當作活祭，是聖潔的，是神所喜悅的', ref: '羅 12:1' },
  { w: '洗禮', c: 'bible', s: ['ㄒㄧ', 'ㄌㄧ'], m: '歸入基督死與復活的生命記號', ref: '羅 6:4' },
  { w: '受洗', c: 'bible', s: ['ㄕㄡ', 'ㄒㄧ'], m: '信而受洗的必然得救', ref: '可 16:16' },
  { w: '聖餐', c: 'bible', s: ['ㄕㄥ', 'ㄘㄢ'], m: '擘餅飲杯記念主捨身流血之愛', ref: '林前 11:24' },
  { w: '擘餅', c: 'bible', s: ['ㄅㄛ', 'ㄅㄧㄥ'], m: '初期教會恆心遵守使徒教訓、彼此交接擘餅祈禱', ref: '徒 2:42' },
  { w: '教會', c: 'bible', s: ['ㄐㄧㄠ', 'ㄏㄨㄟ'], m: '基督的身體，萬有中充滿萬有者所充滿的', ref: '弗 1:23' },
  { w: '會堂', c: 'bible', s: ['ㄏㄨㄟ', 'ㄊㄤ'], m: '安息日誦讀律法與先知書的聚會之處', ref: '路 4:16' },
  { w: '門徒', c: 'bible', s: ['ㄇㄣ', 'ㄊㄨ'], m: '跟隨耶穌學習真理、作萬民榜樣的跟隨者', ref: '太 28:19' },
  { w: '使徒', c: 'bible', s: ['ㄕ', 'ㄊㄨ'], m: '奉主差遣到地極作見證的領袖', ref: '徒 1:8' },
  { w: '先知', c: 'bible', s: ['ㄒㄧㄢ', 'ㄓ'], m: '領受默示、傳講神心意的代言人', ref: '摩 3:7' },
  { w: '祭司', c: 'bible', s: ['ㄐㄧ', 'ㄙ'], m: '在聖殿供職獻祭、為民代求的僕人', ref: '彼前 2:9' },
  { w: '大祭司', c: 'bible', s: ['ㄉㄚ', 'ㄐㄧ', 'ㄙ'], m: '基督為我們升入高天尊榮的大祭司', ref: '來 4:14' },
  { w: '利未人', c: 'bible', s: ['ㄌㄧ', 'ㄨㄟ', 'ㄖㄣ'], m: '蒙揀選專職看守會幕與敬拜讚美的支派', ref: '民 3:6' },
  { w: '長老', c: 'bible', s: ['ㄓㄤ', 'ㄌㄠ'], m: '在教會中按著神旨意牧養群羊的領袖', ref: '彼前 5:2' },
  { w: '執事', c: 'bible', s: ['ㄓ', 'ㄕ'], m: '有好名聲、被聖靈充滿的教會服事同工', ref: '徒 6:3' },
  { w: '聖徒', c: 'bible', s: ['ㄕㄥ', 'ㄊㄨ'], m: '在基督裡蒙召分別為聖的眾信徒', ref: '羅 1:7' },
  { w: '法利賽人', c: 'bible', s: ['ㄈㄚ', 'ㄌㄧ', 'ㄙㄞ', 'ㄖㄣ'], m: '嚴守古人遺傳與律法條文的猶太教派', ref: '太 23:2' },
  { w: '文士', c: 'bible', s: ['ㄨㄣ', 'ㄕ'], m: '精通抄寫與講解摩西律法的學者', ref: '太 7:29' },
  { w: '稅吏', c: 'bible', s: ['ㄕㄨㄟ', 'ㄌㄧ'], m: '耶穌仍以慈愛呼召並接納的收稅人', ref: '路 18:13' },
  { w: '安息日', c: 'bible', s: ['ㄢ', 'ㄒㄧ', 'ㄖ'], m: '神造物完畢賜福定為聖日、歇工敬拜之日', ref: '出 20:8' },
  { w: '逾越節', c: 'bible', s: ['ㄩ', 'ㄩㄝ', 'ㄐㄧㄝ'], m: '記念神以羔羊血拯救以色列人出埃及的節期', ref: '出 12:11' },
  { w: '五旬節', c: 'bible', s: ['ㄨ', 'ㄒㄩㄣ', 'ㄐㄧㄝ'], m: '聖靈如火焰降臨、教會誕生的聖日', ref: '徒 2:1' },
  { w: '住棚節', c: 'bible', s: ['ㄓㄨ', 'ㄆㄥ', 'ㄐㄧㄝ'], m: '秋收感恩並記念曠野住棚恩典的節期', ref: '利 23:34' },
  { w: '天使', c: 'bible', s: ['ㄊㄧㄢ', 'ㄕ'], m: '奉差遣為承受救恩之人效力的服役之靈', ref: '來 1:14' },
  { w: '米迦勒', c: 'bible', s: ['ㄇㄧ', 'ㄐㄧㄚ', 'ㄌㄜ'], m: '護衛神百姓的天使長', ref: '但 12:1' },
  { w: '加百列', c: 'bible', s: ['ㄐㄧㄚ', 'ㄅㄞ', 'ㄌㄧㄝ'], m: '向馬利亞報喜信的侍立神前天使', ref: '路 1:26' },
  { w: '撒旦', c: 'bible', s: ['ㄙㄚ', 'ㄉㄢ'], m: '意為敵對者、控告弟兄的邪惡勢力', ref: '啟 12:9' },
  { w: '魔鬼', c: 'bible', s: ['ㄇㄛ', 'ㄍㄨㄟ'], m: '務要抵擋魔鬼，魔鬼就必離開你們逃跑了', ref: '雅 4:7' },
  { w: '律法', c: 'bible', s: ['ㄌㄩ', 'ㄈㄚ'], m: '耶和華的律法全備，能甦醒人心', ref: '詩 19:7' },
  { w: '誡命', c: 'bible', s: ['ㄐㄧㄝ', 'ㄇㄧㄥ'], m: '愛神與愛人如己為一切律法誡命的總綱', ref: '太 22:40' },
  { w: '異象', c: 'bible', s: ['ㄧ', 'ㄒㄧㄤ'], m: '沒有異象，民就放肆', ref: '箴 29:18' },
  { w: '預言', c: 'bible', s: ['ㄩ', 'ㄧㄢ'], m: '先知被聖靈感動說出神的話語', ref: '彼後 1:21' },
  { w: '啟示', c: 'bible', s: ['ㄑㄧ', 'ㄕ'], m: '神向人揭開奧祕與真理的光照', ref: '弗 1:17' },
  { w: '見證', c: 'bible', s: ['ㄐㄧㄢ', 'ㄓㄥ'], m: '聖靈降臨在你們身上，你們就必作我的見證', ref: '徒 1:8' },
  { w: '傳道', c: 'bible', s: ['ㄔㄨㄢ', 'ㄉㄠ'], m: '務要傳道，無論得時不得時總要專心', ref: '提後 4:2' },
  { w: '試煉', c: 'bible', s: ['ㄕ', 'ㄌㄧㄢ'], m: '忍受試探的人是有福的，經過試驗必得生命冠冕', ref: '雅 1:12' },
  { w: '冠冕', c: 'bible', s: ['ㄍㄨㄢ', 'ㄇㄧㄢ'], m: '那美好的仗我已經打過，有公義的冠冕為我存留', ref: '提後 4:8' },
  { w: '生命冊', c: 'bible', s: ['ㄕㄥ', 'ㄇㄧㄥ', 'ㄘㄜ'], m: '記載蒙恩得救者名字的天上名冊', ref: '啟 21:27' },
  { w: '寶座', c: 'bible', s: ['ㄅㄠ', 'ㄗㄨㄛ'], m: '只管坦然無懼地來到施恩的寶座前', ref: '來 4:16' },
  { w: '義人', c: 'bible', s: ['ㄧ', 'ㄖㄣ'], m: '義人必因信得生', ref: '羅 1:17' },
  { w: '罪人', c: 'bible', s: ['ㄗㄨㄟ', 'ㄖㄣ'], m: '基督耶穌降世，為要拯救罪人', ref: '提前 1:15' },

  // ── 聖經書卷與經典四字聖經詞 ──
  { w: '創世記', c: 'bible', s: ['ㄔㄨㄤ', 'ㄕ', 'ㄐㄧ'], m: '聖經第一卷書，記載起初創造與先祖歷史', ref: '舊約書卷' },
  { w: '出埃及記', c: 'bible', s: ['ㄔㄨ', 'ㄞ', 'ㄐㄧ', 'ㄐㄧ'], m: '記載神領百姓出埃及、過紅海與頒布十誡', ref: '舊約書卷' },
  { w: '利未記', c: 'bible', s: ['ㄌㄧ', 'ㄨㄟ', 'ㄐㄧ'], m: '教導敬拜獻祭與聖潔生活的舊約律法書', ref: '舊約書卷' },
  { w: '民數記', c: 'bible', s: ['ㄇㄧㄣ', 'ㄕㄨ', 'ㄐㄧ'], m: '記載百姓在曠野數點與行軍的歷史', ref: '舊約書卷' },
  { w: '申命記', c: 'bible', s: ['ㄕㄣ', 'ㄇㄧㄥ', 'ㄐㄧ'], m: '摩西在約旦河東重申律法與祝福的書卷', ref: '舊約書卷' },
  { w: '約書亞記', c: 'bible', s: ['ㄩㄝ', 'ㄕㄨ', 'ㄧㄚ', 'ㄐㄧ'], m: '記載征服迦南與分配應許之地的歷史書', ref: '舊約書卷' },
  { w: '士師記', c: 'bible', s: ['ㄕ', 'ㄕ', 'ㄐㄧ'], m: '記載神興起士師拯救百姓的歷史書', ref: '舊約書卷' },
  { w: '路得記', c: 'bible', s: ['ㄌㄨ', 'ㄉㄜ', 'ㄐㄧ'], m: '洋溢救贖與忠誠之愛的溫馨書卷', ref: '舊約書卷' },
  { w: '約伯記', c: 'bible', s: ['ㄩㄝ', 'ㄅㄛ', 'ㄐㄧ'], m: '探討苦難、信心與神主權的智慧詩歌書', ref: '舊約書卷' },
  { w: '詩篇', c: 'bible', s: ['ㄕ', 'ㄆㄧㄢ'], m: '舊約讚美、祈禱與敬拜的詩歌集', ref: '舊約書卷' },
  { w: '箴言', c: 'bible', s: ['ㄓㄣ', 'ㄧㄢ'], m: '教導敬畏神與處世智慧的格言書卷', ref: '舊約書卷' },
  { w: '傳道書', c: 'bible', s: ['ㄔㄨㄢ', 'ㄉㄠ', 'ㄕㄨ'], m: '省思日光之下人生意義的智慧書', ref: '舊約書卷' },
  { w: '雅歌', c: 'bible', s: ['ㄧㄚ', 'ㄍㄜ'], m: '歌詠純潔愛情與良人佳偶的詩歌書', ref: '舊約書卷' },
  { w: '以賽亞書', c: 'bible', s: ['ㄧ', 'ㄙㄞ', 'ㄧㄚ', 'ㄕㄨ'], m: '充滿彌賽亞救恩應許的大先知書', ref: '舊約書卷' },
  { w: '但以理書', c: 'bible', s: ['ㄉㄢ', 'ㄧ', 'ㄌㄧ', 'ㄕㄨ'], m: '記載堅守信仰與末世異象的先知書', ref: '舊約書卷' },
  { w: '馬太福音', c: 'bible', s: ['ㄇㄚ', 'ㄊㄞ', 'ㄈㄨ', 'ㄧㄣ'], m: '見證耶穌為應許君王與登山寶訓的福音書', ref: '新約書卷' },
  { w: '馬可福音', c: 'bible', s: ['ㄇㄚ', 'ㄎㄜ', 'ㄈㄨ', 'ㄧㄣ'], m: '節奏明快見證耶穌服事與十架的福音書', ref: '新約書卷' },
  { w: '路加福音', c: 'bible', s: ['ㄌㄨ', 'ㄐㄧㄚ', 'ㄈㄨ', 'ㄧㄣ'], m: '詳述好撒馬利亞人與浪子比喻的福音書', ref: '新約書卷' },
  { w: '約翰福音', c: 'bible', s: ['ㄩㄝ', 'ㄏㄢ', 'ㄈㄨ', 'ㄧㄣ'], m: '闡明太初有道與耶穌七個「我是」的福音書', ref: '新約書卷' },
  { w: '使徒行傳', c: 'bible', s: ['ㄕ', 'ㄊㄨ', 'ㄒㄧㄥ', 'ㄓㄨㄢ'], m: '記載聖靈降臨與福音傳遍地極的教會歷史', ref: '新約書卷' },
  { w: '羅馬書', c: 'bible', s: ['ㄌㄨㄛ', 'ㄇㄚ', 'ㄕㄨ'], m: '系統闡釋因信稱義與救恩真理的書信', ref: '新約書卷' },
  { w: '以弗所書', c: 'bible', s: ['ㄧ', 'ㄈㄨ', 'ㄙㄨㄛ', 'ㄕㄨ'], m: '論教會合一與屬靈全副軍裝的書信', ref: '新約書卷' },
  { w: '腓立比書', c: 'bible', s: ['ㄈㄟ', 'ㄌㄧ', 'ㄅㄧ', 'ㄕㄨ'], m: '保羅在獄中寫下滿溢靠主喜樂的書信', ref: '新約書卷' },
  { w: '希伯來書', c: 'bible', s: ['ㄒㄧ', 'ㄅㄛ', 'ㄌㄞ', 'ㄕㄨ'], m: '闡述基督超越大祭司與信心偉人榜的書信', ref: '新約書卷' },
  { w: '啟示錄', c: 'bible', s: ['ㄑㄧ', 'ㄕ', 'ㄌㄨ'], m: '新約終卷，展現羔羊得勝與新天新地異象', ref: '新約書卷' },
  { w: '五餅二魚', c: 'bible', s: ['ㄨ', 'ㄅㄧㄥ', 'ㄦ', 'ㄩ'], m: '耶穌祝謝擘開餵飽五千人的神蹟', ref: '太 14:17' },
  { w: '流奶與蜜', c: 'bible', s: ['ㄌㄧㄡ', 'ㄋㄞ', 'ㄩ', 'ㄇㄧ'], m: '形容神所應許迦南美地的豐饒富足', ref: '出 3:8' },
  { w: '信望愛', c: 'bible', s: ['ㄒㄧㄣ', 'ㄨㄤ', 'ㄞ'], m: '如今常存的有信、有望、有愛，其中最大的是愛', ref: '林前 13:13' },
  { w: '主禱文', c: 'bible', s: ['ㄓㄨ', 'ㄉㄠ', 'ㄨㄣ'], m: '耶穌親口教導門徒的禱告典範', ref: '太 6:9' },
  { w: '登山寶訓', c: 'bible', s: ['ㄉㄥ', 'ㄕㄢ', 'ㄅㄠ', 'ㄒㄩㄣ'], m: '耶穌在山上頒布八福與天國倫理的教導', ref: '太 5:1' },
  { w: '全副軍裝', c: 'bible', s: ['ㄑㄩㄢ', 'ㄈㄨ', 'ㄐㄩㄣ', 'ㄓㄨㄤ'], m: '穿戴神所賜的全副軍裝，就能抵擋仇敵詭計', ref: '弗 6:11' },
  { w: '聖靈果子', c: 'bible', s: ['ㄕㄥ', 'ㄌㄧㄥ', 'ㄍㄨㄛ', 'ㄗ'], m: '仁愛、喜樂、和平、忍耐、恩慈、良善、信實、溫柔、節制', ref: '加 5:22' },
  { w: '彼此相愛', c: 'bible', s: ['ㄅㄧ', 'ㄘ', 'ㄒㄧㄤ', 'ㄞ'], m: '我賜給你們一條新命令，乃是叫你們彼此相愛', ref: '約 13:34' },
  { w: '愛人如己', c: 'bible', s: ['ㄞ', 'ㄖㄣ', 'ㄖㄨ', 'ㄐㄧ'], m: '全律法都包在愛人如己這一句話之內', ref: '加 5:14' },
  { w: '浪子回頭', c: 'bible', s: ['ㄌㄤ', 'ㄗ', 'ㄏㄨㄟ', 'ㄊㄡ'], m: '天父張開雙臂擁抱歸回浪子的比喻', ref: '路 15:20' },
  { w: '新天新地', c: 'bible', s: ['ㄒㄧㄣ', 'ㄊㄧㄢ', 'ㄒㄧㄣ', 'ㄉㄧ'], m: '不再有眼淚與悲哀的永恆榮耀國度', ref: '啟 21:1' },
  { w: '平靜風浪', c: 'bible', s: ['ㄆㄧㄥ', 'ㄐㄧㄥ', 'ㄈㄥ', 'ㄌㄤ'], m: '耶穌斥責風和海，海就大大平靜的神蹟', ref: '可 4:39' },
  { w: '大使命', c: 'bible', s: ['ㄉㄚ', 'ㄕ', 'ㄇㄧㄥ'], m: '去，使萬民作我的門徒，我就常與你們同在', ref: '太 28:19' },
  { w: '應許之地', c: 'bible', s: ['ㄧㄥ', 'ㄒㄩ', 'ㄓ', 'ㄉㄧ'], m: '神應許賜給亞伯拉罕與以色列民的迦南美地', ref: '來 11:9' },
  { w: '挪亞方舟', c: 'bible', s: ['ㄋㄨㄛ', 'ㄧㄚ', 'ㄈㄤ', 'ㄓㄡ'], m: '挪亞遵照神指示建造以度過洪水的方舟', ref: '創 6:14' },

  // 四字成語
  { w: '一箭雙鵰', c: 'idiom', s: ['ㄧ', 'ㄐㄧㄢ', 'ㄕㄨㄤ', 'ㄉㄧㄠ'], m: '一發箭同時射中兩目標，一舉兩得' },
  { w: '破釜沉舟', c: 'idiom', s: ['ㄆㄛ', 'ㄈㄨ', 'ㄔㄣ', 'ㄓㄡ'], m: '下定決心不留退路、誓死克敵制勝' },
  { w: '風起雲湧', c: 'idiom', s: ['ㄈㄥ', 'ㄑㄧ', 'ㄩㄣ', 'ㄩㄥ'], m: '氣勢磅礡如狂風捲動烏雲' },
  { w: '雷霆萬鈞', c: 'idiom', s: ['ㄌㄟ', 'ㄊㄧㄥ', 'ㄨㄢ', 'ㄐㄩㄣ'], m: '威力如雷電萬鈞，銳不可當' },
  { w: '勢如破竹', c: 'idiom', s: ['ㄕ', 'ㄖㄨ', 'ㄆㄛ', 'ㄓㄨ'], m: '節節勝利、攻勢如劈竹般勢不可擋' },
  { w: '百步穿楊', c: 'idiom', s: ['ㄅㄞ', 'ㄅㄨ', 'ㄔㄨㄢ', 'ㄧㄤ'], m: '百步之外精準射中柳葉' },
  { w: '水落石出', c: 'idiom', s: ['ㄕㄨㄟ', 'ㄌㄨㄛ', 'ㄕ', 'ㄔㄨ'], m: '真相大白，所有弱點無所遁形' },
  { w: '旗開得勝', c: 'idiom', s: ['ㄑㄧ', 'ㄎㄞ', 'ㄉㄜ', 'ㄕㄥ'], m: '剛一交戰便取得壓倒性的勝利' },
  { w: '馬到成功', c: 'idiom', s: ['ㄇㄚ', 'ㄉㄠ', 'ㄔㄥ', 'ㄍㄨㄥ'], m: '戰馬一到即刻奏凱，迅速建功' },
  { w: '力挽狂瀾', c: 'idiom', s: ['ㄌㄧ', 'ㄨㄢ', 'ㄎㄨㄤ', 'ㄌㄢ'], m: '在危急關頭竭力扭轉險峻局勢' },
  { w: '畫龍點睛', c: 'idiom', s: ['ㄏㄨㄚ', 'ㄌㄨㄥ', 'ㄉㄧㄢ', 'ㄐㄧㄥ'], m: '在關鍵一筆賦予整體神韻與威力' },
  { w: '雪中送炭', c: 'idiom', s: ['ㄒㄩㄝ', 'ㄓㄨㄥ', 'ㄙㄨㄥ', 'ㄊㄢ'], m: '在隊友最危急時刻給予及時救援' },
  { w: '天衣無縫', c: 'idiom', s: ['ㄊㄧㄢ', 'ㄧ', 'ㄨ', 'ㄈㄥ'], m: '配合與佈局完美無缺，毫無破綻' },
  { w: '勇往直前', c: 'idiom', s: ['ㄩㄥ', 'ㄨㄤ', 'ㄓ', 'ㄑㄧㄢ'], m: '毫不畏懼地向目標奮勇衝刺' },
  { w: '同舟共濟', c: 'idiom', s: ['ㄊㄨㄥ', 'ㄓㄡ', 'ㄍㄨㄥ', 'ㄐㄧ'], m: '團結一心共度驚濤駭浪的難關' },
  { w: '一鳴驚人', c: 'idiom', s: ['ㄧ', 'ㄇㄧㄥ', 'ㄐㄧㄥ', 'ㄖㄣ'], m: '平時沉潛蓄力，一出手便震驚全場' },
  { w: '乘風破浪', c: 'idiom', s: ['ㄔㄥ', 'ㄈㄥ', 'ㄆㄛ', 'ㄌㄤ'], m: '駕馭強風劈開巨浪，無畏險阻' },
  { w: '全力以赴', c: 'idiom', s: ['ㄑㄩㄢ', 'ㄌㄧ', 'ㄧ', 'ㄈㄨ'], m: '投入全部心力決一勝負' },
  { w: '化險為夷', c: 'idiom', s: ['ㄏㄨㄚ', 'ㄒㄧㄢ', 'ㄨㄟ', 'ㄧ'], m: '將危機巧妙轉化為安穩順境' },
  { w: '反敗為勝', c: 'idiom', s: ['ㄈㄢ', 'ㄅㄞ', 'ㄨㄟ', 'ㄕㄥ'], m: '於劣勢中絕地反擊，逆轉取勝' },
  { w: '守望相助', c: 'idiom', s: ['ㄕㄡ', 'ㄨㄤ', 'ㄒㄧㄤ', 'ㄓㄨ'], m: '夥伴之間互相警戒照應、彼此扶持' },
  { w: '志同道合', c: 'idiom', s: ['ㄓ', 'ㄊㄨㄥ', 'ㄉㄠ', 'ㄏㄜ'], m: '理想與信念一致的旅人結伴同行' },
  { w: '排山倒海', c: 'idiom', s: ['ㄆㄞ', 'ㄕㄢ', 'ㄉㄠ', 'ㄏㄞ'], m: '推開高山傾覆大海般的磅礡氣勢' },
  { w: '星火燎原', c: 'idiom', s: ['ㄒㄧㄥ', 'ㄏㄨㄛ', 'ㄌㄧㄠ', 'ㄩㄢ'], m: '微弱星火也能蔓延成熊熊火海' },
  { w: '金石為開', c: 'idiom', s: ['ㄐㄧㄣ', 'ㄕ', 'ㄨㄟ', 'ㄎㄞ'], m: '精誠所至，連最堅硬的護盾也能劈開' },
  { w: '出奇制勝', c: 'idiom', s: ['ㄔㄨ', 'ㄑㄧ', 'ㄓ', 'ㄕㄥ'], m: '以意想不到的妙招一舉擊敗對手' },
  { w: '百發百中', c: 'idiom', s: ['ㄅㄞ', 'ㄈㄚ', 'ㄅㄞ', 'ㄓㄨㄥ'], m: '每次出手皆精準命中敵人要害' },
  { w: '齊心協力', c: 'idiom', s: ['ㄑㄧ', 'ㄒㄧㄣ', 'ㄒㄧㄝ', 'ㄌㄧ'], m: '眾人思想一致、合力擊破強敵' },
  { w: '滴水穿石', c: 'idiom', s: ['ㄉㄧ', 'ㄕㄨㄟ', 'ㄔㄨㄢ', 'ㄕ'], m: '持之以恆連綿攻勢終能瓦解堅盾' },
  { w: '一馬當先', c: 'idiom', s: ['ㄧ', 'ㄇㄚ', 'ㄉㄤ', 'ㄒㄧㄢ'], m: '搶佔先機、率先衝鋒破陣' },
];

export const DICTIONARY: WordEntry[] = RAW_DICTIONARY.map((raw) => {
  const atoms = Array.from(new Set(raw.s.flatMap(decomposeSyllableToAtoms)));
  return {
    word: raw.w,
    category: raw.c,
    syllables: raw.s,
    tiles: atoms,
    basePower: computeWordPower(raw.c, raw.s.length),
    meaning: raw.m,
    bibleRef: raw.ref,
    isBible: raw.c === 'bible',
    isIdiom: raw.c === 'idiom',
  };
});

export const OFFLINE_WORD_BY_TEXT = new Map<string, WordEntry>(
  DICTIONARY.map((entry) => [entry.word, entry]),
);

/** Complete 66 Bible book titles & iconic phrases that may not appear verbatim inside verse text */
export const OFFLINE_BIBLE_TITLES = new Map<string, string>([
  // 舊約 39 卷
  ['創世記', '舊約第 1 卷・摩西五經'],
  ['出埃及記', '舊約第 2 卷・摩西五經'],
  ['利未記', '舊約第 3 卷・摩西五經'],
  ['民數記', '舊約第 4 卷・摩西五經'],
  ['申命記', '舊約第 5 卷・摩西五經'],
  ['約書亞記', '舊約第 6 卷・歷史書'],
  ['士師記', '舊約第 7 卷・歷史書'],
  ['路得記', '舊約第 8 卷・歷史書'],
  ['撒母耳記上', '舊約第 9 卷・歷史書'],
  ['撒母耳記下', '舊約第 10 卷・歷史書'],
  ['列王紀上', '舊約第 11 卷・歷史書'],
  ['列王紀下', '舊約第 12 卷・歷史書'],
  ['歷代志上', '舊約第 13 卷・歷史書'],
  ['歷代志下', '舊約第 14 卷・歷史書'],
  ['以斯拉記', '舊約第 15 卷・歷史書'],
  ['尼希米記', '舊約第 16 卷・歷史書'],
  ['以斯帖記', '舊約第 17 卷・歷史書'],
  ['約伯記', '舊約第 18 卷・詩歌智慧書'],
  ['詩篇', '舊約第 19 卷・詩歌智慧書'],
  ['箴言', '舊約第 20 卷・詩歌智慧書'],
  ['傳道書', '舊約第 21 卷・詩歌智慧書'],
  ['雅歌', '舊約第 22 卷・詩歌智慧書'],
  ['以賽亞書', '舊約第 23 卷・大先知書'],
  ['耶利米書', '舊約第 24 卷・大先知書'],
  ['耶利米哀歌', '舊約第 25 卷・大先知書'],
  ['以西結書', '舊約第 26 卷・大先知書'],
  ['但以理書', '舊約第 27 卷・大先知書'],
  ['何西阿書', '舊約第 28 卷・小先知書'],
  ['約珥書', '舊約第 29 卷・小先知書'],
  ['阿摩司書', '舊約第 30 卷・小先知書'],
  ['俄巴底亞書', '舊約第 31 卷・小先知書'],
  ['約拿書', '舊約第 32 卷・小先知書'],
  ['彌迦書', '舊約第 33 卷・小先知書'],
  ['那鴻書', '舊約第 34 卷・小先知書'],
  ['哈巴谷書', '舊約第 35 卷・小先知書'],
  ['西番雅書', '舊約第 36 卷・小先知書'],
  ['哈該書', '舊約第 37 卷・小先知書'],
  ['撒迦利亞書', '舊約第 38 卷・小先知書'],
  ['瑪拉基書', '舊約第 39 卷・小先知書'],
  // 新約 27 卷
  ['馬太福音', '新約第 1 卷・福音書'],
  ['馬可福音', '新約第 2 卷・福音書'],
  ['路加福音', '新約第 3 卷・福音書'],
  ['約翰福音', '新約第 4 卷・福音書'],
  ['使徒行傳', '新約第 5 卷・歷史書'],
  ['羅馬書', '新約第 6 卷・保羅書信'],
  ['哥林多前書', '新約第 7 卷・保羅書信'],
  ['哥林多後書', '新約第 8 卷・保羅書信'],
  ['加拉太書', '新約第 9 卷・保羅書信'],
  ['以弗所書', '新約第 10 卷・保羅書信'],
  ['腓立比書', '新約第 11 卷・保羅書信'],
  ['歌羅西書', '新約第 12 卷・保羅書信'],
  ['帖撒羅尼迦前書', '新約第 13 卷・保羅書信'],
  ['帖撒羅尼迦後書', '新約第 14 卷・保羅書信'],
  ['提摩太前書', '新約第 15 卷・保羅書信'],
  ['提摩太後書', '新約第 16 卷・保羅書信'],
  ['提多書', '新約第 17 卷・保羅書信'],
  ['腓利門書', '新約第 18 卷・保羅書信'],
  ['希伯來書', '新約第 19 卷・普通書信'],
  ['雅各書', '新約第 20 卷・普通書信'],
  ['彼得前書', '新約第 21 卷・普通書信'],
  ['彼得後書', '新約第 22 卷・普通書信'],
  ['約翰一書', '新約第 23 卷・普通書信'],
  ['約翰二書', '新約第 24 卷・普通書信'],
  ['約翰三書', '新約第 25 卷・普通書信'],
  ['猶大書', '新約第 26 卷・普通書信'],
  ['啟示錄', '新約第 27 卷・預言書'],
  // 經典聖經典故與專有名詞
  ['聖經', '提後 3:16'],
  ['舊約聖經', '舊約 39 卷'],
  ['新約聖經', '新約 27 卷'],
  ['摩西五經', '創世記至申命記'],
  ['四福音', '太・可・路・約'],
  ['五餅二魚', '太 14:17 神蹟'],
  ['十誡', '出 20 章'],
  ['十災', '出 7–12 章'],
  ['八福', '太 5:3–10'],
  ['信望愛', '林前 13:13'],
  ['主禱文', '太 6:9–13'],
  ['登山寶訓', '太 5–7 章'],
  ['大使命', '太 28:19–20'],
  ['應許之地', '舊約迦南美地'],
  ['流奶與蜜', '出 3:8'],
  ['好撒馬利亞人', '路 10:30–37'],
  ['好撒瑪利亞人', '路 10:30–37'],
  ['浪子回頭', '路 15:11–32'],
  ['聖靈果子', '加 5:22–23'],
  ['全副軍裝', '弗 6:11–17'],
  ['屬靈軍裝', '弗 6:11–17'],
  ['最後晚餐', '太 26:26–29'],
  ['空墳墓', '路 24:1–6'],
  ['挪亞方舟', '創 6:14'],
  ['平靜風浪', '可 4:39'],
  ['行走海面', '太 14:25'],
  ['水變酒', '約 2:1–11'],
  ['新天新地', '啟 21:1'],
  ['新耶路撒冷', '啟 21:2'],
  ['作鹽作光', '太 5:13–14'],
  ['彼此相愛', '約 13:34'],
  ['愛人如己', '太 22:39'],
]);

export function getEnabledWords(settings: DictionarySettings): WordEntry[] {
  const anyEnabled = settings.general || settings.bible || settings.idiom;
  const effective: DictionarySettings = anyEnabled
    ? settings
    : { general: true, bible: true, idiom: true };
  return DICTIONARY.filter((entry) => effective[entry.category]);
}

export function getCategoryLabel(category: WordCategory): string {
  if (category === 'bible') return '聖經詞語';
  if (category === 'idiom') return '四字成語';
  return '一般詞語';
}

export function doesWordHitWeakness(
  entry: {
    word?: string;
    category: WordCategory;
    isBible?: boolean;
    isIdiom?: boolean;
    syllables: string[];
  },
  weakness: Weakness,
): boolean {
  if (weakness.kind === 'category') {
    if (weakness.value === 'bible') return entry.category === 'bible' || Boolean(entry.isBible);
    if (weakness.value === 'idiom') return entry.category === 'idiom' || Boolean(entry.isIdiom);
    return entry.category === weakness.value;
  }
  if (weakness.kind === 'length') {
    const minLen = Number(weakness.value);
    return entry.syllables.length >= minLen;
  }
  if (weakness.kind === 'initial') {
    return entry.syllables.some((syl) => getInitialOfSyllable(syl) === weakness.value);
  }
  if (weakness.kind === 'theme') {
    const charSet = WEAKNESS_THEME_CHAR_SETS[weakness.value];
    if (!charSet || !entry.word) return false;
    for (const ch of entry.word) {
      if (charSet.has(ch)) return true;
    }
    return false;
  }
  return false;
}

export function getHitWeaknesses(
  entry: {
    word?: string;
    category: WordCategory;
    isBible?: boolean;
    isIdiom?: boolean;
    syllables: string[];
  },
  weaknesses: Weakness[],
): Weakness[] {
  return weaknesses.filter((w) => doesWordHitWeakness(entry, w));
}

/** Checks if a WordEntry can be formed from a set of atomic Zhuyin symbols (with optional wildcard count) */
export function canFormWordFromAtomicPool(
  entry: WordEntry,
  pool: ZhuyinTile[],
  extraWildcards = 0,
): boolean {
  const symbolSet = new Set(pool.filter((t) => t.kind !== 'wildcard').map((t) => t.symbol));
  const totalWilds = pool.filter((t) => t.kind === 'wildcard').length + extraWildcards;
  let missing = 0;
  for (const sym of entry.tiles) {
    if (!symbolSet.has(sym)) {
      missing += 1;
      if (missing > totalWilds) return false;
    }
  }
  return true;
}

export function findCuratedFormableWords(
  pool: ZhuyinTile[],
  settings: DictionarySettings,
  usedWords: string[] = [],
  extraWildcards = 0,
): WordEntry[] {
  const usedSet = new Set(usedWords);
  const enabled = getEnabledWords(settings);
  const matches = enabled.filter(
    (entry) => !usedSet.has(entry.word) && canFormWordFromAtomicPool(entry, pool, extraWildcards),
  );
  matches.sort((a, b) => b.basePower - a.basePower);
  return matches;
}

let tileCounter = 1;
export function makeTile(symbol: string, kind?: ZhuyinTile['kind']): ZhuyinTile {
  tileCounter += 1;
  return {
    id: `tile_${Date.now().toString(36)}_${tileCounter}_${Math.random().toString(36).slice(2, 5)}`,
    symbol,
    kind: kind ?? getSymbolKind(symbol),
  };
}

function shuffleArray<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sortByStandardOrder(symbols: string[], orderRef: readonly string[]): string[] {
  const idxMap = new Map(orderRef.map((s, i) => [s, i]));
  return [...symbols].sort((a, b) => (idxMap.get(a) ?? 99) - (idxMap.get(b) ?? 99));
}

/**
 * Generates a balanced personal atomic Zhuyin pool.
 * Default starter pool has 13 symbols (6 Initials + 2 Medials + 5 Finals),
 * guaranteed to form multiple enabled words & align with Boss weaknesses,
 * and expands by +1 new Zhuyin symbol on every valid word submitted!
 */
export function generatePersonalPool(
  settings: DictionarySettings,
  targetWeaknesses: Weakness[] = [],
  options?: {
    extraWildcards?: number;
    preferCategory?: WordCategory;
    usedWords?: string[];
    targetInitials?: number;
    targetMedials?: number;
    targetFinals?: number;
  },
): { pool: ZhuyinTile[]; hintSeedWord: string } {
  const enabled = getEnabledWords(settings);
  const usedSet = new Set(options?.usedWords ?? []);
  const freshEnabled = enabled.filter((w) => !usedSet.has(w.word));
  const sourceWords = freshEnabled.length > 0 ? freshEnabled : enabled;

  const targetInitials = Math.min(ZHUYIN_INITIALS.length, options?.targetInitials ?? 6);
  const targetMedials = Math.min(ZHUYIN_MEDIALS.length, options?.targetMedials ?? 2);
  const targetFinals = Math.min(ZHUYIN_FINALS.length, options?.targetFinals ?? 5);

  const initSet = new Set<string>();
  const medSet = new Set<string>();
  const finSet = new Set<string>();

  const seedWords: WordEntry[] = [];

  const tryAddWordAtoms = (entry: WordEntry): boolean => {
    const nextInit = new Set(initSet);
    const nextMed = new Set(medSet);
    const nextFin = new Set(finSet);
    for (const sym of entry.tiles) {
      if (INITIAL_SET.has(sym)) nextInit.add(sym);
      else if (MEDIAL_SET.has(sym)) nextMed.add(sym);
      else if (FINAL_SET.has(sym)) nextFin.add(sym);
    }
    if (
      nextInit.size <= targetInitials &&
      nextMed.size <= targetMedials &&
      nextFin.size <= targetFinals
    ) {
      for (const s of nextInit) initSet.add(s);
      for (const s of nextMed) medSet.add(s);
      for (const s of nextFin) finSet.add(s);
      seedWords.push(entry);
      return true;
    }
    return false;
  };

  // 1. Ensure 1–2 enemy initial weaknesses are represented in the starter pool
  for (const w of targetWeaknesses) {
    if (w.kind === 'initial' && INITIAL_SET.has(w.value) && initSet.size < Math.min(2, targetInitials)) {
      initSet.add(w.value);
    }
  }

  // 2. Seed a weakness-hitting 2–3 char word so players can break shields early
  if (targetWeaknesses.length > 0) {
    const weakWords = shuffleArray(
      sourceWords.filter(
        (w) => w.word.length <= 3 && targetWeaknesses.some((wk) => doesWordHitWeakness(w, wk)),
      ),
    );
    for (const cand of weakWords.slice(0, 20)) {
      if (tryAddWordAtoms(cand)) break;
    }
  }

  // 3. Seed a job-preferred or crisp starter word
  const preferredList = shuffleArray(
    options?.preferCategory
      ? sourceWords.filter((w) => w.category === options.preferCategory && w.word.length <= 4)
      : sourceWords.filter((w) => w.word.length <= 3),
  );
  for (const cand of preferredList.slice(0, 20)) {
    if (tryAddWordAtoms(cand)) break;
  }

  // 4. Seed 1–2 more compact words to guarantee immediate playable words
  for (const cand of shuffleArray(sourceWords.filter((w) => w.word.length <= 3)).slice(0, 30)) {
    if (seedWords.length >= 3) break;
    tryAddWordAtoms(cand);
  }

  // 5. Fill remaining slots with balanced high-frequency symbols
  const highFreqInitials = shuffleArray([
    'ㄅ', 'ㄆ', 'ㄇ', 'ㄈ', 'ㄉ', 'ㄊ', 'ㄋ', 'ㄌ', 'ㄍ', 'ㄎ', 'ㄏ',
    'ㄐ', 'ㄑ', 'ㄒ', 'ㄓ', 'ㄔ', 'ㄕ', 'ㄖ', 'ㄗ', 'ㄘ', 'ㄙ',
  ]);
  for (const sym of highFreqInitials) {
    if (initSet.size >= targetInitials) break;
    initSet.add(sym);
  }

  for (const sym of shuffleArray(ZHUYIN_MEDIALS)) {
    if (medSet.size >= targetMedials) break;
    medSet.add(sym);
  }

  const highFreqFinals = shuffleArray([
    'ㄚ', 'ㄛ', 'ㄜ', 'ㄝ', 'ㄞ', 'ㄟ', 'ㄠ', 'ㄡ', 'ㄢ', 'ㄣ', 'ㄤ', 'ㄥ', 'ㄦ',
  ]);
  for (const sym of highFreqFinals) {
    if (finSet.size >= targetFinals) break;
    finSet.add(sym);
  }

  const orderedSymbols = [
    ...sortByStandardOrder(Array.from(initSet), ZHUYIN_INITIALS),
    ...sortByStandardOrder(Array.from(medSet), ZHUYIN_MEDIALS),
    ...sortByStandardOrder(Array.from(finSet), ZHUYIN_FINALS),
  ];

  const pool: ZhuyinTile[] = orderedSymbols.map((sym) => makeTile(sym));
  const wildCount = options?.extraWildcards ?? 0;
  for (let i = 0; i < wildCount; i++) {
    pool.push(makeTile('★', 'wildcard'));
  }

  const sortedSeeds = [...seedWords].sort((a, b) => b.basePower - a.basePower);
  const hintSeedWord = sortedSeeds[0]?.word ?? '';

  return { pool, hintSeedWord };
}

/**
 * Sorts a ZhuyinTile array cleanly in standard Bopomofo order (聲母 → 介音 → 韻母 → ★).
 */
export function sortPoolTiles(pool: ZhuyinTile[]): ZhuyinTile[] {
  const initOrder = new Map<string, number>(ZHUYIN_INITIALS.map((s, i) => [s, i]));
  const medOrder = new Map<string, number>(ZHUYIN_MEDIALS.map((s, i) => [s, 100 + i]));
  const finOrder = new Map<string, number>(ZHUYIN_FINALS.map((s, i) => [s, 200 + i]));

  const rank = (tile: ZhuyinTile): number => {
    if (tile.kind === 'wildcard') return 300;
    return initOrder.get(tile.symbol) ?? medOrder.get(tile.symbol) ?? finOrder.get(tile.symbol) ?? 299;
  };

  return [...pool].sort((a, b) => rank(a) - rank(b));
}

/**
 * Unlocks +1 brand-new Zhuyin symbol not yet in the player's personal pool.
 * Balances initials/medials/finals naturally and gently favors unowned Boss weakness initials.
 */
export function unlockNextZhuyinSymbol(
  currentPool: ZhuyinTile[],
  targetWeaknesses: Weakness[] = [],
): { nextPool: ZhuyinTile[]; unlockedSymbol: string | null } {
  const owned = new Set(currentPool.filter((t) => t.kind !== 'wildcard').map((t) => t.symbol));

  const missingInitials = ZHUYIN_INITIALS.filter((s) => !owned.has(s));
  const missingMedials = ZHUYIN_MEDIALS.filter((s) => !owned.has(s));
  const missingFinals = ZHUYIN_FINALS.filter((s) => !owned.has(s));

  if (missingInitials.length === 0 && missingMedials.length === 0 && missingFinals.length === 0) {
    return { nextPool: currentPool, unlockedSymbol: null };
  }

  const ownedInitCount = ZHUYIN_INITIALS.length - missingInitials.length;
  const ownedMedCount = ZHUYIN_MEDIALS.length - missingMedials.length;
  const ownedFinCount = ZHUYIN_FINALS.length - missingFinals.length;

  let chosen: string | null = null;

  const missingWeakSymbols = getWeaknessHighlightSymbols(targetWeaknesses).filter((sym) => !owned.has(sym));

  if (missingWeakSymbols.length > 0 && Math.random() < 0.5) {
    chosen = missingWeakSymbols[Math.floor(Math.random() * missingWeakSymbols.length)];
  }

  if (!chosen) {
    const groups: Array<{ ratio: number; list: string[] }> = [];
    if (missingInitials.length > 0) {
      groups.push({ ratio: ownedInitCount / ZHUYIN_INITIALS.length, list: missingInitials });
    }
    if (missingMedials.length > 0) {
      groups.push({ ratio: ownedMedCount / ZHUYIN_MEDIALS.length, list: missingMedials });
    }
    if (missingFinals.length > 0) {
      groups.push({ ratio: ownedFinCount / ZHUYIN_FINALS.length, list: missingFinals });
    }
    groups.sort((a, b) => a.ratio - b.ratio);
    const pickGroup = groups.length > 1 && Math.random() < 0.28 ? groups[1] : groups[0];
    chosen = pickGroup.list[Math.floor(Math.random() * pickGroup.list.length)];
  }

  const nextPool = sortPoolTiles([...currentPool, makeTile(chosen)]);
  return { nextPool, unlockedSymbol: chosen };
}

/**
 * Redraws a fresh personal pool while preserving the exact number of unlocked symbols!
 */
export function reshufflePoolPreservingCount(
  currentPool: ZhuyinTile[],
  settings: DictionarySettings,
  targetWeaknesses: Weakness[] = [],
  options?: { preferCategory?: WordCategory; usedWords?: string[] },
): { pool: ZhuyinTile[]; hintSeedWord: string } {
  const initCount = Math.max(6, currentPool.filter((t) => t.kind === 'initial').length);
  const medCount = Math.max(2, currentPool.filter((t) => t.kind === 'medial').length);
  const finCount = Math.max(5, currentPool.filter((t) => t.kind === 'final').length);

  return generatePersonalPool(settings, targetWeaknesses, {
    preferCategory: options?.preferCategory,
    usedWords: options?.usedWords,
    targetInitials: initCount,
    targetMedials: medCount,
    targetFinals: finCount,
  });
}
