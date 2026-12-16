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

export function getInitialOfSyllable(syllable: string): string | null {
  if (!syllable) return null;
  return INITIAL_SET.has(syllable[0]) ? syllable[0] : null;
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
  { w: '光明', c: 'general', s: ['ㄍㄨㄤ', 'ㄇㄧㄥ'], m: '光亮明亮，驅散黑暗' },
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
  { w: '榮耀', c: 'general', s: ['ㄖㄨㄥ', 'ㄧㄠ'], m: '歷經試煉贏得的光彩尊榮' },
  { w: '力量', c: 'general', s: ['ㄌㄧ', 'ㄌㄧㄤ'], m: '湧現於身心之中的強大動能' },
  { w: '智慧', c: 'general', s: ['ㄓ', 'ㄏㄨㄟ'], m: '洞察局勢與明辨是非的眼光' },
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
  { w: '祝福', c: 'general', s: ['ㄓㄨ', 'ㄈㄨ'], m: '傾注於同伴身上的美好祝願' },
  { w: '真理', c: 'general', s: ['ㄓㄣ', 'ㄌㄧ'], m: '永恆不變的至高法則' },
  { w: '生命', c: 'general', s: ['ㄕㄥ', 'ㄇㄧㄥ'], m: '珍貴而充滿活力的氣息' },
  { w: '道路', c: 'general', s: ['ㄉㄠ', 'ㄌㄨ'], m: '通往遠方目標的堅實路徑' },
  { w: '英雄', c: 'general', s: ['ㄧㄥ', 'ㄒㄩㄥ'], m: '挺身拯救眾人的傳奇人物' },
  { w: '詩歌', c: 'general', s: ['ㄕ', 'ㄍㄜ'], m: '傳頌於大地之間的動人樂章' },
  { w: '太陽', c: 'general', s: ['ㄊㄞ', 'ㄧㄤ'], m: '賜予大地生機的烈日' },
  { w: '彩虹', c: 'general', s: ['ㄘㄞ', 'ㄏㄨㄥ'], m: '雨過天青時橫跨天際的七彩橋' },
  { w: '高山', c: 'general', s: ['ㄍㄠ', 'ㄕㄢ'], m: '巍峨聳立入雲的壯麗山岳' },
  { w: '清泉', c: 'general', s: ['ㄑㄧㄥ', 'ㄑㄩㄢ'], m: '澄澈甘甜的湧出泉水' },
  { w: '黃金', c: 'general', s: ['ㄏㄨㄤ', 'ㄐㄧㄣ'], m: '閃耀不朽光澤的珍貴金屬' },

  // 聖經詞語（亦供書卷名與離線備援）
  { w: '聖經', c: 'bible', s: ['ㄕㄥ', 'ㄐㄧㄥ'], m: '聖經都是神所默示的，於教訓、督責、使人歸正都是有益的', ref: '提後 3:16' },
  { w: '耶穌', c: 'bible', s: ['ㄧㄝ', 'ㄙㄨ'], m: '救主之名，意為耶和華是拯救', ref: '太 1:21' },
  { w: '耶和華', c: 'bible', s: ['ㄧㄝ', 'ㄏㄜ', 'ㄏㄨㄚ'], m: '自有永有的真神聖名', ref: '出 3:14' },
  { w: '大衛', c: 'bible', s: ['ㄉㄚ', 'ㄨㄟ'], m: '合神心意的牧羊人與以色列君王', ref: '撒上 16:13' },
  { w: '摩西', c: 'bible', s: ['ㄇㄛ', 'ㄒㄧ'], m: '帶領以色列人出埃及的先知', ref: '出 3:10' },
  { w: '雅各', c: 'bible', s: ['ㄧㄚ', 'ㄍㄜ'], m: '與神摔跤得名以色列的先祖', ref: '創 32:28' },
  { w: '約瑟', c: 'bible', s: ['ㄩㄝ', 'ㄙㄜ'], m: '憑智慧與信心拯救全家的埃及宰相', ref: '創 41:41' },
  { w: '保羅', c: 'bible', s: ['ㄅㄠ', 'ㄌㄨㄛ'], m: '向外邦傳揚福音的使徒', ref: '羅 1:1' },
  { w: '彼得', c: 'bible', s: ['ㄅㄧ', 'ㄉㄜ'], m: '意為磐石的使徒', ref: '太 16:18' },
  { w: '方舟', c: 'bible', s: ['ㄈㄤ', 'ㄓㄡ'], m: '挪亞在大洪水中保存生命的巨船', ref: '創 6:14' },
  { w: '紅海', c: 'bible', s: ['ㄏㄨㄥ', 'ㄏㄞ'], m: '摩西舉杖分開海水之處', ref: '出 14:21' },
  { w: '十誡', c: 'bible', s: ['ㄕ', 'ㄐㄧㄝ'], m: '神在西奈山頒布的十條誡命', ref: '出 20:1' },
  { w: '約櫃', c: 'bible', s: ['ㄩㄝ', 'ㄍㄨㄟ'], m: '象徵神同在的聖物', ref: '書 3:3' },
  { w: '嗎哪', c: 'bible', s: ['ㄇㄚ', 'ㄋㄚ'], m: '曠野從天而降的奇妙食糧', ref: '出 16:31' },
  { w: '活水', c: 'bible', s: ['ㄏㄨㄛ', 'ㄕㄨㄟ'], m: '湧流到永生的生命之水', ref: '約 4:14' },
  { w: '磐石', c: 'bible', s: ['ㄆㄢ', 'ㄕ'], m: '堅固不動搖的根基與避難所', ref: '詩 18:2' },
  { w: '曠野', c: 'bible', s: ['ㄎㄨㄤ', 'ㄧㄝ'], m: '經歷試煉與仰望神供應之地', ref: '出 15:22' },
  { w: '救恩', c: 'bible', s: ['ㄐㄧㄡ', 'ㄣ'], m: '出於慈愛與憐憫的拯救大恩', ref: '詩 62:1' },
  { w: '福音', c: 'bible', s: ['ㄈㄨ', 'ㄧㄣ'], m: '帶來拯救與盼望的好消息', ref: '羅 1:16' },
  { w: '聖靈', c: 'bible', s: ['ㄕㄥ', 'ㄌㄧㄥ'], m: '賜予能力與引導的保惠師', ref: '約 14:26' },
  { w: '恩典', c: 'bible', s: ['ㄣ', 'ㄉㄧㄢ'], m: '白白賜下的慈愛禮物', ref: '弗 2:8' },
  { w: '慈愛', c: 'bible', s: ['ㄘ', 'ㄞ'], m: '永遠長存的深厚愛心', ref: '詩 136:1' },
  { w: '公義', c: 'bible', s: ['ㄍㄨㄥ', 'ㄧ'], m: '正直公平如江河滔滔', ref: '摩 5:24' },
  { w: '平安', c: 'bible', s: ['ㄆㄧㄥ', 'ㄢ'], m: '出人意外、保守心懷意念的平靜', ref: '腓 4:7' },
  { w: '喜樂', c: 'bible', s: ['ㄒㄧ', 'ㄌㄜ'], m: '源自內心深處的喜悅力量', ref: '尼 8:10' },
  { w: '讚美', c: 'bible', s: ['ㄗㄢ', 'ㄇㄟ'], m: '向至高者獻上的敬拜歌頌', ref: '詩 150:6' },
  { w: '禱告', c: 'bible', s: ['ㄉㄠ', 'ㄍㄠ'], m: '傾心吐意與天父對話', ref: '帖前 5:17' },
  { w: '阿們', c: 'bible', s: ['ㄚ', 'ㄇㄣ'], m: '誠心所願、實實在在', ref: '啟 22:21' },
  { w: '信心', c: 'bible', s: ['ㄒㄧㄣ', 'ㄒㄧㄣ'], m: '所望之事的實底', ref: '來 11:1' },
  { w: '盼望', c: 'bible', s: ['ㄆㄢ', 'ㄨㄤ'], m: '如同靈魂之錨的堅定指望', ref: '羅 15:13' },
  { w: '天國', c: 'bible', s: ['ㄊㄧㄢ', 'ㄍㄨㄛ'], m: '充滿公義和平與喜樂的國度', ref: '太 4:17' },
  { w: '永生', c: 'bible', s: ['ㄩㄥ', 'ㄕㄥ'], m: '永恆不朽的生命', ref: '約 3:16' },
  { w: '得勝', c: 'bible', s: ['ㄉㄜ', 'ㄕㄥ'], m: '靠著愛我們的主得勝有餘', ref: '羅 8:37' },
  { w: '先知', c: 'bible', s: ['ㄒㄧㄢ', 'ㄓ'], m: '傳講真理信息的代言人', ref: '摩 3:7' },
  { w: '使徒', c: 'bible', s: ['ㄕ', 'ㄊㄨ'], m: '奉差遣見證福音的領袖', ref: '徒 1:8' },
  { w: '聖殿', c: 'bible', s: ['ㄕㄥ', 'ㄉㄧㄢ'], m: '敬拜神與禱告的莊嚴殿宇', ref: '王上 8:13' },
  { w: '詩篇', c: 'bible', s: ['ㄕ', 'ㄆㄧㄢ'], m: '舊約讚美與祈禱詩集（聖經書卷）', ref: '舊約書卷' },
  { w: '箴言', c: 'bible', s: ['ㄓㄣ', 'ㄧㄢ'], m: '教導敬畏與智慧的書卷（聖經書卷）', ref: '舊約書卷' },
  { w: '創世記', c: 'bible', s: ['ㄔㄨㄤ', 'ㄕ', 'ㄐㄧ'], m: '聖經第一卷書，記載起初創造', ref: '舊約書卷' },
  { w: '啟示錄', c: 'bible', s: ['ㄑㄧ', 'ㄕ', 'ㄌㄨ'], m: '新約終卷，展現得勝異象', ref: '新約書卷' },
  { w: '以馬內利', c: 'bible', s: ['ㄧ', 'ㄇㄚ', 'ㄋㄟ', 'ㄌㄧ'], m: '神與我們同在', ref: '賽 7:14' },
  { w: '哈利路亞', c: 'bible', s: ['ㄏㄚ', 'ㄌㄧ', 'ㄌㄨ', 'ㄧㄚ'], m: '你們要讚美耶和華', ref: '啟 19:1' },
  { w: '五餅二魚', c: 'bible', s: ['ㄨ', 'ㄅㄧㄥ', 'ㄦ', 'ㄩ'], m: '耶穌祝謝擘開餵飽五千人的神蹟', ref: '太 14:17' },
  { w: '耶路撒冷', c: 'bible', s: ['ㄧㄝ', 'ㄌㄨ', 'ㄙㄚ', 'ㄌㄥ'], m: '平安之城、大君王的聖城', ref: '詩 122:6' },
  { w: '亞伯拉罕', c: 'bible', s: ['ㄧㄚ', 'ㄅㄛ', 'ㄌㄚ', 'ㄏㄢ'], m: '憑信心領受應許的信心之父', ref: '創 17:5' },
  { w: '牧羊人', c: 'bible', s: ['ㄇㄨ', 'ㄧㄤ', 'ㄖㄣ'], m: '細心引領羊群的好牧人', ref: '約 10:11' },
  { w: '生命樹', c: 'bible', s: ['ㄕㄥ', 'ㄇㄧㄥ', 'ㄕㄨ'], m: '佇立聖城結滿果實之樹', ref: '啟 22:2' },
  { w: '伊甸園', c: 'bible', s: ['ㄧ', 'ㄉㄧㄢ', 'ㄩㄢ'], m: '起初神預備的樂園', ref: '創 2:8' },
  { w: '伯利恆', c: 'bible', s: ['ㄅㄛ', 'ㄌㄧ', 'ㄏㄥ'], m: '大衛與耶穌誕生之城', ref: '彌 5:2' },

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

/** Curated Bible book titles & phrases that may not appear verbatim inside verse text */
export const OFFLINE_BIBLE_TITLES = new Map<string, string>([
  ['創世記', '舊約第一卷書'],
  ['出埃及記', '舊約第二卷書'],
  ['利未記', '舊約第三卷書'],
  ['民數記', '舊約第四卷書'],
  ['申命記', '舊約第五卷書'],
  ['約書亞記', '舊約書卷'],
  ['士師記', '舊約書卷'],
  ['路得記', '舊約書卷'],
  ['詩篇', '舊約詩歌書'],
  ['箴言', '舊約智慧書'],
  ['傳道書', '舊約智慧書'],
  ['雅歌', '舊約詩歌書'],
  ['以賽亞書', '舊約先知書'],
  ['耶利米書', '舊約先知書'],
  ['以西結書', '舊約先知書'],
  ['但以理書', '舊約先知書'],
  ['馬太福音', '新約福音書'],
  ['馬可福音', '新約福音書'],
  ['路加福音', '新約福音書'],
  ['約翰福音', '新約福音書'],
  ['使徒行傳', '新約歷史書'],
  ['羅馬書', '新約書信'],
  ['加拉太書', '新約書信'],
  ['以弗所書', '新約書信'],
  ['腓立比書', '新約書信'],
  ['歌羅西書', '新約書信'],
  ['希伯來書', '新約書信'],
  ['雅各書', '新約書信'],
  ['啟示錄', '新約末卷'],
  ['五餅二魚', '太 14:17 神蹟'],
  ['十誡', '出 20 章'],
  ['信望愛', '林前 13:13'],
  ['主禱文', '太 6:9-13'],
  ['登山寶訓', '太 5-7 章'],
  ['應許之地', '舊約迦南美地'],
  ['好撒馬利亞人', '路 10:30-37'],
  ['浪子回頭', '路 15:11-32'],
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
  entry: { category: WordCategory; isBible?: boolean; isIdiom?: boolean; syllables: string[] },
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
  return false;
}

export function getHitWeaknesses(
  entry: { category: WordCategory; isBible?: boolean; isIdiom?: boolean; syllables: string[] },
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

  const missingWeakInitials = targetWeaknesses
    .filter((w) => w.kind === 'initial' && INITIAL_SET.has(w.value) && !owned.has(w.value))
    .map((w) => w.value);

  if (missingWeakInitials.length > 0 && Math.random() < 0.5) {
    chosen = missingWeakInitials[Math.floor(Math.random() * missingWeakInitials.length)];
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
