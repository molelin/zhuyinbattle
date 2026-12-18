import type { JobId, StageId } from './types.ts';

export type AchievementRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type AchievementCategory = 'combat' | 'lexicon' | 'mastery' | 'expedition';

export type TravelerTitleId =
  | 'wanderer'
  | 'rune_initiate'
  | 'word_artisan'
  | 'scripture_keeper'
  | 'idiom_sage'
  | 'shield_breaker'
  | 'weakness_hunter'
  | 'skill_virtuoso'
  | 'phonetic_grandmaster'
  | 'forest_vanquisher'
  | 'drake_slayer'
  | 'astral_sovereign'
  | 'expedition_legend'
  | 'speed_crusader'
  | 'expedition_star'
  | 'abyss_breaker';

export type PoolSkinId =
  | 'classic_filigree'
  | 'emerald_sanctuary'
  | 'sacred_parchment'
  | 'ember_forge'
  | 'astral_observatory'
  | 'imperial_jade'
  | 'babel_abyss';

export interface TravelerTitleDef {
  id: TravelerTitleId;
  name: string;
  rarity: AchievementRarity;
  colorHex: string;
  glowHex: string;
  description: string;
  unlockHint: string;
  isDefault?: boolean;
}

export interface PoolSkinTheme {
  id: PoolSkinId;
  name: string;
  subtitle: string;
  rarity: AchievementRarity;
  accentHex: string;
  secondaryHex: string;
  unlockHint: string;
  isDefault?: boolean;
  /** CSS class added to the ZhuyinPoolPanel root container */
  panelClass: string;
  headerBorderClass: string;
  headerTitleClass: string;
  rowLabelClass: string;
  initialTileClass: string;
  medialTileClass: string;
  finalTileClass: string;
  inputClass: string;
  submitBtnClass: string;
  trailDeckBgClass: string;
  swatchGradient: string;
}

export interface AdventureStats {
  totalWords: number;
  bibleWords: number;
  idiomWords: number;
  weaknessHits: number;
  totalBreaks: number;
  skillsCast: number;
  maxPoolSize: number;
  clearedStages: StageId[];
  bossVictories: number;
  fastestBossClearSec: number | null;
  coopVictories: number;
  pvpVictories: number;
  jobsWon: JobId[];
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  category: AchievementCategory;
  rarity: AchievementRarity;
  target: number;
  unit: string;
  rewardTitleId?: TravelerTitleId;
  rewardSkinId?: PoolSkinId;
  getProgress: (stats: AdventureStats) => number;
}

export const RARITY_META: Record<
  AchievementRarity,
  { label: string; textClass: string; borderClass: string; accentHex: string }
> = {
  common: {
    label: '青銅',
    textClass: 'text-[#d6cfc0]',
    borderClass: 'border-[#6b7280]/60',
    accentHex: '#cbd5e1',
  },
  rare: {
    label: '秘銀',
    textClass: 'text-[#7dd3fc]',
    borderClass: 'border-[#38bdf8]/60',
    accentHex: '#38bdf8',
  },
  epic: {
    label: '鎏金',
    textClass: 'text-[#c084fc]',
    borderClass: 'border-[#a855f7]/65',
    accentHex: '#c084fc',
  },
  legendary: {
    label: '傳說',
    textClass: 'text-[#fde047]',
    borderClass: 'border-[#facc15]/80',
    accentHex: '#facc15',
  },
};

export const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  combat: '首領討伐',
  lexicon: '詞海博學',
  mastery: '技法突破',
  expedition: '多人遠征',
};

export const TRAVELER_TITLES: Record<TravelerTitleId, TravelerTitleDef> = {
  wanderer: {
    id: 'wanderer',
    name: '初出茅廬',
    rarity: 'common',
    colorHex: '#d6cfc0',
    glowHex: 'rgba(214, 207, 192, 0.25)',
    description: '踏上奧魯斯特拉符文遠征的新晉旅人。',
    unlockHint: '初始解鎖',
    isDefault: true,
  },
  rune_initiate: {
    id: 'rune_initiate',
    name: '符文詠唱者',
    rarity: 'common',
    colorHex: '#34d399',
    glowHex: 'rgba(52, 211, 153, 0.32)',
    description: '熟練掌握注音符文共鳴，以詞彙凝聚魔力。',
    unlockHint: '達成成就「初試啼聲」',
  },
  word_artisan: {
    id: 'word_artisan',
    name: '詞林旅學者',
    rarity: 'rare',
    colorHex: '#60a5fa',
    glowHex: 'rgba(96, 165, 250, 0.38)',
    description: '出口成章、文思泉湧的旅人學者。',
    unlockHint: '達成成就「連珠妙語」',
  },
  scripture_keeper: {
    id: 'scripture_keeper',
    name: '聖言守護者',
    rarity: 'rare',
    colorHex: '#fde047',
    glowHex: 'rgba(253, 224, 71, 0.42)',
    description: '以和合本聖經真理照亮戰場的忠心守望者。',
    unlockHint: '達成成就「聖言誦讀家」',
  },
  idiom_sage: {
    id: 'idiom_sage',
    name: '博學成語師',
    rarity: 'rare',
    colorHex: '#38bdf8',
    glowHex: 'rgba(56, 189, 248, 0.42)',
    description: '精通千古四字成語，談笑間瞬間蓄滿能量。',
    unlockHint: '達成成就「四字博學士」',
  },
  shield_breaker: {
    id: 'shield_breaker',
    name: '破盾先鋒',
    rarity: 'rare',
    colorHex: '#fbbf24',
    glowHex: 'rgba(251, 191, 36, 0.42)',
    description: '撕裂巨獸防線、主導 BREAK 破防節奏的先鋒。',
    unlockHint: '達成成就「破盾先鋒」',
  },
  weakness_hunter: {
    id: 'weakness_hunter',
    name: '弱點洞察者',
    rarity: 'rare',
    colorHex: '#2dd4bf',
    glowHex: 'rgba(45, 212, 191, 0.42)',
    description: '一眼看穿敵人弱點聲母與詞庫破綻的獵手。',
    unlockHint: '達成成就「弱點洞察者」',
  },
  skill_virtuoso: {
    id: 'skill_virtuoso',
    name: '秘法劍詠者',
    rarity: 'common',
    colorHex: '#f472b6',
    glowHex: 'rgba(244, 114, 182, 0.35)',
    description: '靈活銜接六大職業技能與奧義的實戰好手。',
    unlockHint: '達成成就「秘奧義連攜」',
  },
  phonetic_grandmaster: {
    id: 'phonetic_grandmaster',
    name: '音律大宗師',
    rarity: 'legendary',
    colorHex: '#fef08a',
    glowHex: 'rgba(250, 204, 21, 0.6)',
    description: '於單場激戰中喚醒逾二十五枚注音符文的傳奇宗師。',
    unlockHint: '達成成就「全音符文師」',
  },
  forest_vanquisher: {
    id: 'forest_vanquisher',
    name: '蒼林討伐者',
    rarity: 'rare',
    colorHex: '#4ade80',
    glowHex: 'rgba(74, 222, 128, 0.42)',
    description: '突破蒼林霧障、擊倒古樹守衛者的榮耀旅人。',
    unlockHint: '達成成就「蒼林試煉征服者」',
  },
  drake_slayer: {
    id: 'drake_slayer',
    name: '燼龍弒魔者',
    rarity: 'epic',
    colorHex: '#fb923c',
    glowHex: 'rgba(251, 146, 60, 0.5)',
    description: '在熾熱焦土中斬落餘燼幼龍的烈焰勇士。',
    unlockHint: '達成成就「赤焰焦土征服者」',
  },
  astral_sovereign: {
    id: 'astral_sovereign',
    name: '星穹執政官',
    rarity: 'epic',
    colorHex: '#c084fc',
    glowHex: 'rgba(192, 132, 252, 0.55)',
    description: '直面星界裁決者並改寫星辰命運的秘殿主宰。',
    unlockHint: '達成成就「星界裁決征服者」',
  },
  expedition_legend: {
    id: 'expedition_legend',
    name: '符文遠征傳說',
    rarity: 'legendary',
    colorHex: '#fde047',
    glowHex: 'rgba(250, 204, 21, 0.65)',
    description: '征服蒼林、赤焰與星界全部三章首領的不朽傳奇。',
    unlockHint: '達成成就「三章遠征大滿貫」',
  },
  speed_crusader: {
    id: 'speed_crusader',
    name: '疾風破曉者',
    rarity: 'legendary',
    colorHex: '#fb7185',
    glowHex: 'rgba(251, 113, 133, 0.58)',
    description: '於九十秒內閃電討伐大型首領的極速傳奇。',
    unlockHint: '達成成就「疾風破曉」',
  },
  expedition_star: {
    id: 'expedition_star',
    name: '遠征聯盟之星',
    rarity: 'epic',
    colorHex: '#38bdf8',
    glowHex: 'rgba(56, 189, 248, 0.52)',
    description: '在多人連線討伐或即時競技中奪得勝利的耀眼名將。',
    unlockHint: '達成成就「並肩奪魁」',
  },
  abyss_breaker: {
    id: 'abyss_breaker',
    name: '深淵破曉者',
    rarity: 'legendary',
    colorHex: '#e879f9',
    glowHex: 'rgba(232, 121, 249, 0.65)',
    description: '攜手三隻小羊擊潰沉默巴別深淵巨獸、迎回真言曙光的傳奇牧者。',
    unlockHint: '達成成就「沉默巴別破曉者」',
  },
};

export const TRAVELER_TITLE_LIST: TravelerTitleDef[] = Object.values(TRAVELER_TITLES);

export const ZHUYIN_POOL_SKINS: Record<PoolSkinId, PoolSkinTheme> = {
  classic_filigree: {
    id: 'classic_filigree',
    name: '古金旅人捲軸',
    subtitle: '經典 HD-2D 鎏金絲絨卡盤',
    rarity: 'common',
    accentHex: '#e0b354',
    secondaryHex: '#38bdf8',
    unlockHint: '初始解鎖',
    isDefault: true,
    panelClass: 'hd2d-panel pool-skin-classic',
    headerBorderClass: 'border-[#e0b354]/20',
    headerTitleClass: 'text-[#e0b354]',
    rowLabelClass: 'text-[#9aa5bd]',
    initialTileClass: 'bg-[#171d2c] border-[#33405c] text-[#f3efe6]',
    medialTileClass: 'bg-[#17222b] border-[#2d4e63] text-[#bae6fd]',
    finalTileClass: 'bg-[#211c17] border-[#52432f] text-[#fde68a]',
    inputClass: 'bg-[#0e121c] border-[#46516d] focus:border-[#e0b354]',
    submitBtnClass: 'bg-[#e0b354] text-[#11131a] hover:bg-[#f2ca70]',
    trailDeckBgClass: 'bg-[#0b0f19]/95',
    swatchGradient: 'linear-gradient(135deg, #252b3f 0%, #131724 55%, #5c4620 100%)',
  },
  emerald_sanctuary: {
    id: 'emerald_sanctuary',
    name: '蒼翠精靈林苑',
    subtitle: '古樹苔蘚金葉與森靈微光',
    rarity: 'rare',
    accentHex: '#34d399',
    secondaryHex: '#a3e635',
    unlockHint: '討伐第一章首領「古樹守衛者」解鎖',
    panelClass: 'pool-skin-emerald',
    headerBorderClass: 'border-[#34d399]/30',
    headerTitleClass: 'text-[#6ee7b7]',
    rowLabelClass: 'text-[#86efac]/80',
    initialTileClass: 'bg-[#10261e] border-[#265c47] text-[#ecfdf5]',
    medialTileClass: 'bg-[#0f292b] border-[#24666b] text-[#a5f3fc]',
    finalTileClass: 'bg-[#212413] border-[#576128] text-[#ecfccb]',
    inputClass: 'bg-[#081712] border-[#2b6b52] focus:border-[#4ade80]',
    submitBtnClass: 'bg-[#34d399] text-[#052e16] hover:bg-[#6ee7b7]',
    trailDeckBgClass: 'bg-[#071410]/95',
    swatchGradient: 'linear-gradient(135deg, #103828 0%, #091d16 55%, #3f6212 100%)',
  },
  sacred_parchment: {
    id: 'sacred_parchment',
    name: '聖典金箔羊皮',
    subtitle: '大教堂手抄金箔與朱紅蠟印',
    rarity: 'rare',
    accentHex: '#fde047',
    secondaryHex: '#f59e0b',
    unlockHint: '累計詠唱 10 個聖經詞彙解鎖',
    panelClass: 'pool-skin-sacred',
    headerBorderClass: 'border-[#fde047]/30',
    headerTitleClass: 'text-[#fef08a]',
    rowLabelClass: 'text-[#d6c297]',
    initialTileClass: 'bg-[#261f16] border-[#665233] text-[#fef9e7]',
    medialTileClass: 'bg-[#2a1f1d] border-[#784838] text-[#fed7aa]',
    finalTileClass: 'bg-[#2e2412] border-[#8c6b26] text-[#fef08a]',
    inputClass: 'bg-[#17120c] border-[#6e5630] focus:border-[#fde047]',
    submitBtnClass: 'bg-gradient-to-r from-[#eab308] to-[#fde047] text-[#1c1406] hover:from-[#facc15] hover:to-[#fef08a]',
    trailDeckBgClass: 'bg-[#140f0a]/95',
    swatchGradient: 'linear-gradient(135deg, #423118 0%, #1f170e 55%, #854d0e 100%)',
  },
  ember_forge: {
    id: 'ember_forge',
    name: '餘燼熔岩鍛爐',
    subtitle: '龍炎鍛鐵紋路與熾焰炭火',
    rarity: 'epic',
    accentHex: '#fb923c',
    secondaryHex: '#ef4444',
    unlockHint: '討伐第二章首領「餘燼幼龍」解鎖',
    panelClass: 'pool-skin-ember',
    headerBorderClass: 'border-[#f97316]/35',
    headerTitleClass: 'text-[#fdba74]',
    rowLabelClass: 'text-[#fca5a5]/85',
    initialTileClass: 'bg-[#281512] border-[#6e3226] text-[#fff7ed]',
    medialTileClass: 'bg-[#2b1a12] border-[#7c401c] text-[#fed7aa]',
    finalTileClass: 'bg-[#30190f] border-[#9a4618] text-[#fde047]',
    inputClass: 'bg-[#170c0a] border-[#733122] focus:border-[#fb923c]',
    submitBtnClass: 'bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-[#1c0a04] hover:from-[#f97316] hover:to-[#fbbf24]',
    trailDeckBgClass: 'bg-[#140908]/95',
    swatchGradient: 'linear-gradient(135deg, #4a1912 0%, #1c0c0a 55%, #9a3412 100%)',
  },
  astral_observatory: {
    id: 'astral_observatory',
    name: '星穹星盤秘殿',
    subtitle: '紫晶星雲弧光與天體觀星盤',
    rarity: 'epic',
    accentHex: '#a78bfa',
    secondaryHex: '#38bdf8',
    unlockHint: '討伐第三章首領「星界裁決者」解鎖',
    panelClass: 'pool-skin-astral',
    headerBorderClass: 'border-[#818cf8]/35',
    headerTitleClass: 'text-[#c4b5fd]',
    rowLabelClass: 'text-[#a5b4fc]',
    initialTileClass: 'bg-[#171630] border-[#433e7a] text-[#eef2ff]',
    medialTileClass: 'bg-[#11223a] border-[#285685] text-[#bae6fd]',
    finalTileClass: 'bg-[#241638] border-[#5f3a8c] text-[#f3e8ff]',
    inputClass: 'bg-[#0b0d1f] border-[#484087] focus:border-[#a78bfa]',
    submitBtnClass: 'bg-gradient-to-r from-[#818cf8] to-[#38bdf8] text-[#090b1a] hover:from-[#a5b4fc] hover:to-[#7dd3fc]',
    trailDeckBgClass: 'bg-[#090b1a]/95',
    swatchGradient: 'linear-gradient(135deg, #2b1d52 0%, #0d1026 55%, #1d4ed8 100%)',
  },
  imperial_jade: {
    id: 'imperial_jade',
    name: '御賜翠玉玄墨',
    subtitle: '傳說翡翠鎏金雕漆與青玉光暈',
    rarity: 'legendary',
    accentHex: '#2dd4bf',
    secondaryHex: '#facc15',
    unlockHint: '征服全部三章首領（三章遠征大滿貫）解鎖',
    panelClass: 'pool-skin-jade',
    headerBorderClass: 'border-[#2dd4bf]/40',
    headerTitleClass: 'text-[#fef08a]',
    rowLabelClass: 'text-[#5eead4]',
    initialTileClass: 'bg-[#0d2426] border-[#246e70] text-[#f0fdfa]',
    medialTileClass: 'bg-[#13262e] border-[#2d7080] text-[#cffafe]',
    finalTileClass: 'bg-[#262111] border-[#826c24] text-[#fef08a]',
    inputClass: 'bg-[#071517] border-[#2a7375] focus:border-[#facc15]',
    submitBtnClass: 'bg-gradient-to-r from-[#2dd4bf] via-[#a7f3d0] to-[#facc15] text-[#071819] hover:brightness-110',
    trailDeckBgClass: 'bg-[#061315]/95',
    swatchGradient: 'linear-gradient(135deg, #114245 0%, #08181a 50%, #a16207 100%)',
  },
  babel_abyss: {
    id: 'babel_abyss',
    name: '深淵虛空金紋',
    subtitle: '沉默巴別曜石星裂與牧者聖金光輝',
    rarity: 'legendary',
    accentHex: '#e879f9',
    secondaryHex: '#facc15',
    unlockHint: '討伐隱藏深淵終章「沉默巴別・吞言巨獸」解鎖',
    panelClass: 'pool-skin-abyss',
    headerBorderClass: 'border-[#e879f9]/45',
    headerTitleClass: 'text-[#f5d0fe]',
    rowLabelClass: 'text-[#e879f9]/90',
    initialTileClass: 'bg-[#1b102c] border-[#6b21a8] text-[#faf5ff]',
    medialTileClass: 'bg-[#151535] border-[#4f46e5] text-[#e0e7ff]',
    finalTileClass: 'bg-[#2a1912] border-[#a16207] text-[#fef08a]',
    inputClass: 'bg-[#0d0818] border-[#7e22ce] focus:border-[#facc15]',
    submitBtnClass:
      'bg-gradient-to-r from-[#c026d3] via-[#a855f7] to-[#facc15] text-[#14071f] hover:brightness-110',
    trailDeckBgClass: 'bg-[#0a0614]/95',
    swatchGradient: 'linear-gradient(135deg, #3b0764 0%, #0f071f 52%, #ca8a04 100%)',
  },
};

export const ZHUYIN_POOL_SKIN_LIST: PoolSkinTheme[] = Object.values(ZHUYIN_POOL_SKINS);

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first_chant',
    title: '初試啼聲',
    description: '於戰鬥中累計成功詠唱 5 個有效詞彙。',
    category: 'lexicon',
    rarity: 'common',
    target: 5,
    unit: '詞',
    rewardTitleId: 'rune_initiate',
    getProgress: (s) => s.totalWords,
  },
  {
    id: 'word_artisan',
    title: '連珠妙語',
    description: '於戰鬥中累計成功詠唱 30 個有效詞彙。',
    category: 'lexicon',
    rarity: 'rare',
    target: 30,
    unit: '詞',
    rewardTitleId: 'word_artisan',
    getProgress: (s) => s.totalWords,
  },
  {
    id: 'scripture_keeper',
    title: '聖言誦讀家',
    description: '累計詠唱 10 個通過和合本聖經核對的詞彙。',
    category: 'lexicon',
    rarity: 'rare',
    target: 10,
    unit: '詞',
    rewardTitleId: 'scripture_keeper',
    rewardSkinId: 'sacred_parchment',
    getProgress: (s) => s.bibleWords,
  },
  {
    id: 'idiom_sage',
    title: '四字博學士',
    description: '累計詠唱 10 個四字成語，瞬間引爆高能充能。',
    category: 'lexicon',
    rarity: 'rare',
    target: 10,
    unit: '句',
    rewardTitleId: 'idiom_sage',
    getProgress: (s) => s.idiomWords,
  },
  {
    id: 'skill_virtuoso',
    title: '秘奧義連攜',
    description: '於戰鬥中累計施放 10 次六大職業技能。',
    category: 'mastery',
    rarity: 'common',
    target: 10,
    unit: '次',
    rewardTitleId: 'skill_virtuoso',
    getProgress: (s) => s.skillsCast,
  },
  {
    id: 'shield_breaker',
    title: '破盾先鋒',
    description: '累計擊碎護盾並觸發 5 次 BREAK 破防。',
    category: 'mastery',
    rarity: 'rare',
    target: 5,
    unit: '次',
    rewardTitleId: 'shield_breaker',
    getProgress: (s) => s.totalBreaks,
  },
  {
    id: 'weakness_hunter',
    title: '弱點洞察者',
    description: '累計精準命中敵人弱點 15 次。',
    category: 'mastery',
    rarity: 'rare',
    target: 15,
    unit: '次',
    rewardTitleId: 'weakness_hunter',
    getProgress: (s) => s.weaknessHits,
  },
  {
    id: 'full_phonetic_pool',
    title: '全音符文師',
    description: '於單場戰鬥中將個人注音池擴充至 25 個以上注音符號。',
    category: 'mastery',
    rarity: 'legendary',
    target: 25,
    unit: '音',
    rewardTitleId: 'phonetic_grandmaster',
    getProgress: (s) => s.maxPoolSize,
  },
  {
    id: 'clear_forest',
    title: '蒼林試煉征服者',
    description: '於限時 4 分鐘內成功討伐第一章首領「古樹守衛者」。',
    category: 'combat',
    rarity: 'rare',
    target: 1,
    unit: '章',
    rewardTitleId: 'forest_vanquisher',
    rewardSkinId: 'emerald_sanctuary',
    getProgress: (s) => (s.clearedStages.includes('ancient_forest') ? 1 : 0),
  },
  {
    id: 'clear_ember',
    title: '赤焰焦土征服者',
    description: '於限時 4 分鐘內成功討伐第二章首領「餘燼幼龍」。',
    category: 'combat',
    rarity: 'epic',
    target: 1,
    unit: '章',
    rewardTitleId: 'drake_slayer',
    rewardSkinId: 'ember_forge',
    getProgress: (s) => (s.clearedStages.includes('ember_ruins') ? 1 : 0),
  },
  {
    id: 'clear_astral',
    title: '星界裁決征服者',
    description: '於限時 4 分鐘內成功討伐第三章首領「星界裁決者」。',
    category: 'combat',
    rarity: 'epic',
    target: 1,
    unit: '章',
    rewardTitleId: 'astral_sovereign',
    rewardSkinId: 'astral_observatory',
    getProgress: (s) => (s.clearedStages.includes('astral_sanctum') ? 1 : 0),
  },
  {
    id: 'all_stages_clear',
    title: '三章遠征大滿貫',
    description: '成功討伐全部三個章節的首領（蒼林、赤焰、星界）。',
    category: 'combat',
    rarity: 'legendary',
    target: 3,
    unit: '章',
    rewardTitleId: 'expedition_legend',
    rewardSkinId: 'imperial_jade',
    getProgress: (s) =>
      (['ancient_forest', 'ember_ruins', 'astral_sanctum'] as StageId[]).filter((id) =>
        s.clearedStages.includes(id),
      ).length,
  },
  {
    id: 'clear_abyss',
    title: '沉默巴別破曉者',
    description: '救齊三隻小羊並擊潰隱藏深淵終章「沉默巴別・吞言巨獸」，見證真結局。',
    category: 'combat',
    rarity: 'legendary',
    target: 1,
    unit: '章',
    rewardTitleId: 'abyss_breaker',
    rewardSkinId: 'babel_abyss',
    getProgress: (s) => (s.clearedStages.includes('babel_abyss') ? 1 : 0),
  },
  {
    id: 'speed_crusader',
    title: '疾風破曉',
    description: '在 90 秒內閃電討伐任一章節的大型首領。',
    category: 'combat',
    rarity: 'legendary',
    target: 1,
    unit: '次',
    rewardTitleId: 'speed_crusader',
    getProgress: (s) =>
      s.fastestBossClearSec !== null && s.fastestBossClearSec <= 90 ? 1 : 0,
  },
  {
    id: 'expedition_victor',
    title: '並肩奪魁',
    description: '贏得 1 場多人合作討伐或多人即時競技對戰。',
    category: 'expedition',
    rarity: 'epic',
    target: 1,
    unit: '勝',
    rewardTitleId: 'expedition_star',
    getProgress: (s) => s.coopVictories + s.pvpVictories,
  },
];

export function isValidTitleId(val: unknown): val is TravelerTitleId {
  return typeof val === 'string' && val in TRAVELER_TITLES;
}

export function isValidPoolSkinId(val: unknown): val is PoolSkinId {
  return typeof val === 'string' && val in ZHUYIN_POOL_SKINS;
}

export function getTitleDef(titleId?: TravelerTitleId | string | null): TravelerTitleDef {
  if (titleId && isValidTitleId(titleId)) {
    return TRAVELER_TITLES[titleId];
  }
  return TRAVELER_TITLES.wanderer;
}

export function getPoolSkinTheme(skinId?: PoolSkinId | string | null): PoolSkinTheme {
  if (skinId && isValidPoolSkinId(skinId)) {
    return ZHUYIN_POOL_SKINS[skinId];
  }
  return ZHUYIN_POOL_SKINS.classic_filigree;
}

export function getDefaultAdventureStats(): AdventureStats {
  return {
    totalWords: 0,
    bibleWords: 0,
    idiomWords: 0,
    weaknessHits: 0,
    totalBreaks: 0,
    skillsCast: 0,
    maxPoolSize: 13,
    clearedStages: [],
    bossVictories: 0,
    fastestBossClearSec: null,
    coopVictories: 0,
    pvpVictories: 0,
    jobsWon: [],
  };
}
