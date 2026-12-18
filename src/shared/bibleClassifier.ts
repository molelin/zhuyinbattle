import { OFFLINE_BIBLE_TITLES, OFFLINE_WORD_BY_TEXT } from './dictionary.ts';

export interface FhlVerseRecord {
  chineses?: string;
  chap?: number | string;
  sec?: number | string;
  bible_text?: string;
}

export interface CuratedBibleTermInfo {
  ref: string;
  snippet: string;
}

export interface ValidatedBibleVerseMatch {
  matched: boolean;
  ref: string;
  snippet: string;
  cleanMatchCount: number;
}

/**
 * Extended curated lexicon of genuine Biblical proper nouns (people, places, tribes,
 * nations, sects), feasts, sacrifices, sacred objects, titles, theology, and iconic
 * scripture phrases (和合本聖經專有與核心信仰詞彙).
 *
 * Intentionally excludes ordinary everyday Modern Chinese words (such as 加大, 大家,
 * 一下, 大地, 一己, 之家) even if their characters happen to appear inside Bible verses.
 */
const EXTENDED_BIBLE_TERMS: Record<string, string> = {
  // ── 舊約人物 ──
  利百加: '創 24:15・以撒之妻、雅各與以掃之母',
  以掃: '創 25:25・以撒與利百加的長子',
  拉結: '創 29:6・雅各所愛之妻、約瑟與便雅憫之母',
  利亞: '創 29:16・雅各之妻、猶大等支派之母',
  拉班: '創 24:29・利百加之兄、雅各的舅父',
  該隱: '創 4:1・亞當與夏娃的長子',
  亞伯: '創 4:2・憑信心獻祭蒙神喜悅的牧羊人',
  塞特: '創 4:25・亞當所生之子',
  以諾: '創 5:24・與神同行三百年被神取去',
  瑪土撒拉: '創 5:27・聖經記載最長壽之人',
  拉麥: '創 5:25・挪亞之父',
  亞伯蘭: '創 11:26・亞伯拉罕原名',
  撒萊: '創 11:29・撒拉原名',
  羅得: '創 12:4・亞伯拉罕的姪兒',
  夏甲: '創 16:1・撒拉的使女、以實瑪利之母',
  以實瑪利: '創 16:11・亞伯拉罕與夏甲所生之子',
  麥基洗德: '創 14:18・撒冷王兼至高神的祭司',
  流便: '創 29:32・雅各長子與十二支派之一',
  西緬: '創 29:33・雅各次子與十二支派之一',
  利未: '創 29:34・雅各三子、祭司支派之祖',
  猶大: '創 29:35・雅各四子與君王支派',
  便雅憫: '創 35:18・雅各幼子與十二支派之一',
  拿弗他利: '創 30:8・以色列十二支派之一',
  迦得: '創 30:11・以色列十二支派之一',
  亞設: '創 30:13・以色列十二支派之一',
  以薩迦: '創 30:18・以色列十二支派之一',
  西布倫: '創 30:20・以色列十二支派之一',
  以法蓮: '創 41:52・約瑟次子與支派',
  瑪拿西: '創 41:51・約瑟長子與支派',
  西坡拉: '出 2:21・摩西之妻',
  葉忒羅: '出 3:1・米甸祭司、摩西的岳父',
  比撒列: '出 31:2・被聖靈充滿巧工建造會幕的工匠',
  亞何利亞伯: '出 31:6・協助比撒列建造會幕的工匠',
  可拉: '民 16:1・利未人與詩篇可拉後裔',
  巴蘭: '民 22:5・被召咒詛以色列卻改口祝福的術士',
  喇合: '書 2:1・憑信心接待探子的耶利哥女子',
  亞干: '書 7:1・取了當滅之物的猶大支派人',
  俄陀聶: '士 3:9・以色列第一位士師',
  以笏: '士 3:15・左手便利的士師',
  巴拉: '士 4:6・與底波拉並肩作戰的以色列將領',
  雅億: '士 4:17・擊殺西西拉的基尼婦人',
  耶弗他: '士 11:1・基列大能勇士與士師',
  大利拉: '士 16:4・探出參孫力氣祕密的婦人',
  拿俄米: '得 1:2・路得的婆婆',
  俄珥巴: '得 1:4・拿俄米的兒婦',
  哈拿: '撒上 1:2・切切禱告蒙應允生撒母耳之母',
  以利: '撒上 1:9・示羅祭司',
  以利加拿: '撒上 1:1・撒母耳之父',
  歌利亞: '撒上 17:4・被大衛以機弦甩石擊敗的非利士巨人',
  亞比該: '撒上 25:3・聰明俊美勸止大衛流血的婦人',
  押沙龍: '撒下 14:25・大衛之子',
  拔示巴: '撒下 11:3・所羅門之母',
  烏利亞: '撒下 11:3・忠心守紀的赫人勇士',
  拿單: '撒下 12:1・以羊羔比喻勸誡大衛的先知',
  約押: '撒下 2:13・大衛的元帥',
  米非波設: '撒下 9:6・約拿單之子，蒙大衛恩待',
  羅波安: '王上 12:1・所羅門之子、猶大王',
  耶羅波安: '王上 11:26・北國以色列首任君王',
  亞哈: '王上 16:29・以色列王',
  耶洗別: '王上 16:31・亞哈王后',
  俄巴底: '王上 18:3・敬畏耶和華並藏匿先知的家宰',
  乃縵: '王下 5:1・在約旦河沐浴七次得潔淨的亞蘭元帥',
  基哈西: '王下 4:12・以利沙的僕人',
  約沙法: '代下 17:1・敬畏神設立詩班讚美的猶大王',
  希西家: '王下 18:1・專心倚靠耶和華的猶大王',
  約西亞: '王下 22:1・八歲登基推動律法復興的猶大王',
  西底家: '王下 24:17・猶大國末代君王',
  尼布甲尼撒: '但 1:1・巴比倫王',
  伯沙撒: '但 5:1・見牆上指頭寫字的巴比倫王',
  沙得拉: '但 1:7・烈火窯中蒙神保守的但以理同伴',
  米煞: '但 1:7・烈火窯中蒙神保守的但以理同伴',
  亞伯尼歌: '但 1:7・烈火窯中蒙神保守的但以理同伴',
  古列: '拉 1:1・下詔准許猶大人歸回重建聖殿的波斯王',
  大利烏: '但 6:1・尊重但以理之神的瑪代王',
  以斯拉: '拉 7:6・敏捷的文士與祭司',
  末底改: '斯 2:5・撫養以斯帖並忠心守望的猶大人',
  哈曼: '斯 3:1・企圖陷害猶大人的亞甲族大臣',
  何西阿: '何 1:1・以堅貞之愛見證神心意的先知',
  約珥: '珥 1:1・預言聖靈澆灌凡有血氣者的先知',
  阿摩司: '摩 1:1・提哥亞牧人與公義先知',
  俄巴底亞: '俄 1:1・舊約先知',
  彌迦: '彌 1:1・預言彌賽亞生於伯利恆的先知',
  那鴻: '鴻 1:1・舊約先知',
  哈巴谷: '哈 1:1・宣告義人必因信得生的先知',
  西番雅: '番 1:1・舊約先知',
  哈該: '該 1:1・勉勵百姓重建聖殿的先知',
  撒迦利亞: '亞 1:1・舊約先知／施洗約翰之父',
  瑪拉基: '瑪 1:1・舊約末卷先知',

  // ── 新約人物 ──
  以利沙伯: '路 1:5・施洗約翰之母',
  伊利莎白: '路 1:5・施洗約翰之母',
  西面: '路 2:25・在聖殿懷抱嬰孩耶穌頌讚的義人',
  亞拿: '路 2:36・晝夜禁食祈求盼望救贖的女先知',
  希律: '太 2:1・猶太分封王',
  安得烈: '約 1:40・領彼得見耶穌的使徒',
  腓力: '約 1:43・耶穌十二使徒之一／傳福音的執事',
  巴多羅買: '太 10:3・耶穌十二使徒之一',
  拿但業: '約 1:45・心裡沒有詭詐的真以色列人',
  馬提亞: '徒 1:26・搖籤補選入十二使徒之列',
  亞拿尼亞: '徒 9:10・大馬色門徒，為保羅按手禱告',
  西拉: '徒 15:40・與保羅同行宣教並在獄中唱詩禱告的同工',
  提多: '多 1:4・保羅在革哩底託付牧養的同工',
  腓利門: '門 1:1・歌羅西愛心接待聖徒的同工',
  阿尼西母: '門 1:10・歸主後成為保羅心上人的奴僕',
  亞居拉: '徒 18:2・與保羅同業織帳棚並同工的夫妻',
  百基拉: '徒 18:2・與亞居拉一同講解神道的同工',
  亞波羅: '徒 18:24・最有學問、最能講解聖經的同工',
  呂底亞: '徒 16:14・腓立比賣紫色布疋、敞開心門信主的婦人',
  抹大拉: '約 20:1・最先見證復活主的馬利亞',
  巴底買: '可 10:46・在耶利哥路旁大聲求主開眼的瞎子',
  巴拉巴: '太 27:16・逾越節時被眾人要求釋放的囚犯',
  該亞法: '太 26:3・審問耶穌的大祭司',
  迦瑪列: '徒 5:34・眾百姓所敬重的教法師',
  非斯都: '徒 24:27・接任腓力斯的猶太巡撫',
  亞基帕: '徒 25:13・聽保羅分訴的君王',
  以巴弗: '西 1:7・歌羅西忠心代禱的同工',
  基路伯: '創 3:24・守護聖潔與約櫃的天使',
  撒拉弗: '賽 6:2・侍立寶座前高呼聖哉的六翼天使',
  巴力: '王上 18:21・迦南假神',
  別西卜: '太 12:24・鬼王之稱',
  路西法: '賽 14:12・明亮之星／墮落天使之稱',

  // ── 聖經地名、山河、民族與教派 ──
  迦勒底: '創 11:28・亞伯拉罕原居之地',
  吾珥: '創 11:28・迦勒底的吾珥',
  哈蘭: '創 11:31・亞伯拉罕與雅各曾居住之城',
  示劍: '創 12:6・亞伯拉罕在迦南首度築壇之處',
  伯特利: '創 28:19・意為神的殿，雅各夢見天梯之處',
  希伯崙: '創 13:18・亞伯拉罕搭帳棚並大衛初登基之城',
  別是巴: '創 21:31・意為盟誓的井',
  摩利亞: '創 22:2・亞伯拉罕獻以撒與所羅門建殿之山',
  摩利亞山: '代下 3:1・建造耶路撒冷聖殿之聖山',
  迦密山: '王上 18:19・以利亞祈求天火降下之山',
  黑門山: '詩 133:3・甘露降臨的以色列北疆高山',
  何烈山: '出 3:1・神的山，摩西見燒著荊棘之處',
  尼波山: '申 34:1・摩西遠眺應許之地之山',
  示羅: '書 18:1・會幕與約櫃長期安設之城',
  基遍: '書 10:12・約書亞禱告日頭停留之處',
  亞杜蘭: '撒上 22:1・大衛躲避掃羅並聚集勇士之洞',
  隱基底: '撒上 23:29・大衛在曠野藏身之綠洲',
  米吉多: '士 5:19・以色列古戰場平原',
  哈米吉多頓: '啟 16:16・末世眾王聚集爭戰之地',
  大馬士革: '徒 9:3・即大馬色，保羅蒙主光照歸主之城',
  推羅: '太 15:21・地中海東岸古貿易港城',
  西頓: '太 15:21・腓尼基古港城',
  迦薩: '士 16:1・非利士五城之一',
  非利士: '撒上 17:1・舊約中常與以色列交戰的民族',
  非利士人: '撒上 17:4・居住沿海平原的民族',
  亞述: '王下 17:6・尼尼微所在的古帝國',
  亞蘭: '王下 5:1・古敘利亞王國',
  米甸: '出 2:15・摩西牧羊四十年的曠野之地',
  摩押: '得 1:1・路得原籍之地',
  以東: '創 36:1・以掃後裔居住之地',
  亞捫: '申 2:19・約旦河東古國',
  亞瑪力: '出 17:8・在利非訂與以色列交戰之族',
  帖撒羅尼迦: '帖前 1:1・馬其頓教會所在大城',
  歌羅西: '西 1:2・保羅書信收信教會之城',
  老底嘉: '啟 3:14・啟示錄七教會之一',
  加拉太: '加 1:2・保羅建立多間教會的地區',
  馬其頓: '徒 16:9・保羅夜間見馬其頓呼聲異象之地',
  庇哩亞: '徒 17:11・甘心領受真道天天考查聖經之城',
  拔摩: '啟 1:9・使徒約翰領受啟示錄異象之海島',
  拔摩海島: '啟 1:9・約翰為主的道被放逐之島',
  伯大尼: '約 11:1・馬大、馬利亞與拉撒路居住之村',
  伯賽大: '約 1:44・彼得、安得烈與腓力的家鄉',
  以馬忤斯: '路 24:13・復活主與兩門徒同行談論聖經之路',
  革尼撒勒: '路 5:1・加利利海別稱',
  提比哩亞: '約 6:1・加利利海別稱',
  加利利海: '太 4:18・耶穌呼召門徒與平靜風浪之湖',
  死海: '創 14:3・聖經稱鹽海，約旦河注入之湖',
  鹽海: '民 34:3・死海古稱',
  幼發拉底: '創 2:14・伊甸園四道河之一',
  西羅亞: '約 9:7・瞎子奉主命洗眼得看見之池',
  畢士大: '約 5:2・耶穌醫治三十八年癱子之池',
  美門: '徒 3:2・彼得奉耶穌名醫治瘸腿者之聖殿門',
  骷髏地: '太 27:33・各各他意譯',
  蛾摩拉: '創 19:24・與所多瑪同受審判之城',
  撒冷: '創 14:18・麥基洗德作王之平安城',
  猶太: '太 2:1・耶路撒冷與伯利恆所在之地',
  猶太人: '羅 1:16・以色列選民後裔',
  猶太教: '加 1:13・以舊約律法為核心的信仰傳統',
  希伯來: '來 1:1・亞伯拉罕後裔與舊約語言',
  希伯來人: '創 14:13・聖經對以色列先祖的稱呼',
  以色列人: '出 1:7・神所揀選立約的百姓',
  外邦人: '徒 11:18・非猶太民族、同蒙福音恩典之人',
  基督徒: '徒 11:26・門徒在安提阿首獲的稱呼',
  撒都該人: '太 22:23・不信復活的猶太宗教派別',
  撒瑪利亞人: '路 10:33・好撒瑪利亞人比喻主角',
  撒馬利亞人: '路 10:33・好撒馬利亞人比喻主角',
  拿細耳人: '民 6:2・分別歸耶和華守特別許願之人',
  祭司長: '太 26:3・聖殿祭司群體首領',

  // ── 節期、祭祀、聖物與教會詞彙 ──
  除酵節: '出 12:17・緊接逾越節記念速出埃及的節期',
  初熟節: '利 23:10・獻上初熟莊稼感恩的節期',
  吹角節: '利 23:24・七月初一吹角記念的聖會',
  贖罪日: '利 16:29・大祭司一年一度進入至聖所贖罪之日',
  普珥節: '斯 9:26・記念以斯帖與猶大人蒙拯救的節期',
  修殿節: '約 10:22・記念潔淨重獻聖殿的節期',
  禧年: '利 25:10・第五十年宣告自由歸回的恩年',
  安息年: '利 25:4・第七年讓土地安息的條例',
  燔祭: '利 1:3・全牲焚燒獻上、象徵全然奉獻的祭',
  素祭: '利 2:1・以細麵加油與乳香獻上的感恩祭',
  平安祭: '利 3:1・與神和好共享團契的祭',
  贖罪祭: '利 4:2・為誤犯罪過求赦免的祭',
  贖愆祭: '利 5:15・為虧負與賠償而獻的祭',
  活祭: '羅 12:1・將身體獻上當作活祭，是神所喜悅的',
  祭物: '來 10:5・獻於祭壇的供物',
  獻祭: '創 8:20・築壇向神獻上祭物敬拜',
  築壇: '創 12:7・先祖在蒙神顯現處築壇求告',
  銅蛇: '民 21:9・摩西在曠野舉起、一望即活的銅蛇',
  金牛犢: '出 32:4・百姓在西奈山下違背誡命鑄造的偶像',
  法版: '出 31:18・神用指頭寫上十誡的兩塊石版',
  聖所: '出 26:33・會幕與聖殿擺設金燈臺與陳設餅之處',
  香壇: '出 30:1・在聖所內焚燒馨香象徵眾聖徒祈禱的壇',
  洗濯盆: '出 30:18・祭司進會幕前洗濯潔淨的銅盆',
  陳設餅: '出 25:30・聖所金桌上常擺的十二個餅',
  金燈台: '出 25:31・精金錘出七盞常明之燈',
  烏陵: '出 28:30・大祭司決斷胸牌內尋求神旨意之物',
  土明: '出 28:30・大祭司決斷胸牌內尋求神旨意之物',
  以弗得: '出 28:6・大祭司身穿的聖服背心',
  膏油: '出 30:25・分別為聖專用的聖膏油',
  受膏者: '詩 2:2・希伯來文彌賽亞、希臘文基督之意',
  割禮: '創 17:10・亞伯拉罕與神立約的記號',
  無酵餅: '出 12:8・逾越節所吃不含酵的餅',
  十架: '加 6:14・十字架簡稱',
  荊棘冠冕: '太 27:29・兵丁編作戴在耶穌頭上的冠冕',
  神國: '可 1:15・神的國近了，你們當悔改信福音',
  主耶穌: '徒 16:31・當信主耶穌，你和你一家都必得救',
  聖父: '太 28:19・三位一體真神之父神',
  聖子: '太 28:19・三位一體真神之神子基督',
  三位一體: '太 28:19・聖父、聖子、聖靈獨一真神',
  永生神: '太 16:16・你是基督，是永生神的兒子',
  大牧人: '來 13:20・憑永約之血使群羊的大牧人復活',
  和平之君: '賽 9:6・預言彌賽亞的尊貴名號',
  奇妙策士: '賽 9:6・預言彌賽亞的尊貴名號',
  明亮晨星: '啟 22:16・基督自稱我是明亮的晨星',
  生命之糧: '約 6:35・耶穌說我就是生命的糧',
  牧者: '結 34:12・看顧並尋找迷羊的牧人',
  羊圈: '約 10:1・好牧人看守群羊的安穩之處',
  迷羊: '路 15:6・失而復得的迷途小羊',
  迷途羔羊: '賽 53:6・如羊走迷、蒙好牧人尋回',
  代罪羔羊: '利 16:22・背負罪孽的替罪羊',
  道成肉身: '約 1:14・道成了肉身，住在我們中間',
  太初有道: '約 1:1・太初有道，道與神同在',
  因信稱義: '羅 3:28・人稱義是因著信，不在乎遵行律法',
  贖價: '可 10:45・人子來捨命作多人的贖價',
  挽回祭: '羅 3:25・神設立耶穌作挽回祭',
  中保: '提前 2:5・在神和人中間只有一位中保',
  救贖: '弗 1:7・我們藉這愛子的血得蒙救贖',
  主日: '啟 1:10・記念主復活敬拜聚會之日',
  主餐: '林前 11:20・即聖餐，記念主的死直等到祂來',
  浸禮: '羅 6:4・全身浸水歸入基督的洗禮',
  團契: '約一 1:3・信徒在基督裡彼此相交扶持',
  靈修: '詩 1:2・晝夜思想神話語與親近神',
  代禱: '提前 2:1・為萬人懇求禱告代求',
  宣教: '太 28:19・奉差遣向萬民傳揚福音',
  佈道: '可 16:15・往普天下去傳福音給萬民聽',
  傳福音: '羅 10:15・報福音傳喜信的人腳蹤何等佳美',
  牧師: '弗 4:11・牧養並教導教會群羊的職分',
  傳道人: '提後 4:5・專心傳講神話語的僕人',
  宣教士: '徒 13:2・奉差遣跨文化傳揚福音的僕人',
  拉比: '約 1:38・希伯來文夫子、老師之尊稱',
  百夫長: '太 8:5・大有信心懇求耶穌醫治僕人的羅馬軍官',
  細拉: '詩 3:2・詩篇中的音樂休止與默想記號',
  經文: '提後 3:16・聖經所記載的神話語',
  聖言: '羅 3:2・神所託付的聖潔話語',
  真道: '約 17:17・求你用真理使他們成聖，你的道就是真理',
  屬靈: '弗 1:3・天上各樣屬靈的福氣',
  恩賜: '羅 12:6・聖靈按己意分給各人的服事能力',
  假先知: '太 7:15・外面披著羊皮、裡面卻是殘暴的狼',
  敵基督: '約一 2:18・否認父與子的敵對勢力',
  殉道: '啟 2:13・為主名至死忠心見證',
  殉道者: '徒 22:20・為主見證流血的忠心僕人',
  四活物: '啟 4:6・圍繞天上寶座晝夜頌讚的活物',
  玻璃海: '啟 4:6・寶座前好像玻璃海如同水晶',
  生命河: '啟 22:1・從神和羔羊寶座流出明亮如水晶的生命水河',
  珍珠門: '啟 21:21・新耶路撒冷十二座珍珠城門',
  黃金街: '啟 21:21・城內的街道是精金好像明透的玻璃',
  芥菜種: '太 13:31・天國好像一粒芥菜種，長大成樹',
  無花果樹: '太 24:32・耶穌講論時代徵兆的比喻',
  香柏樹: '詩 92:12・義人要發旺如棕樹，生長如黎巴嫩的香柏樹',
  窄門: '太 7:13・引到永生的門是窄的，路是小的',
  稗子: '太 13:25・麥子與稗子的天國比喻',
  以眼還眼: '出 21:24・舊約同態復仇律法條文',
  以牙還牙: '出 21:24・舊約同態復仇律法條文',
  恩上加恩: '約 1:16・從祂豐滿的恩典裡我們都領受了，而且恩上加恩',
  力上加力: '詩 84:7・他們行走，力上加力，各人到錫安朝見神',
  福杯滿溢: '詩 23:5・你用油膏了我的頭，使我的福杯滿溢',
  青草地: '詩 23:2・祂使我躺臥在青草地上',
  溪水旁: '詩 1:3・他要像一棵樹栽在溪水旁',
  死蔭幽谷: '詩 23:4・我雖然行過死蔭的幽谷，也不怕遭害',
  如鷹展翅: '賽 40:31・等候耶和華的必從新得力，如鷹展翅上騰',
  從新得力: '賽 40:31・但那等候耶和華的，必從新得力',
  剛強壯膽: '書 1:9・你當剛強壯膽，不要懼怕也不要驚惶',
  常常喜樂: '帖前 5:16・要常常喜樂，不住的禱告，凡事謝恩',
  不住禱告: '帖前 5:17・要常常喜樂，不住的禱告，凡事謝恩',
  凡事謝恩: '帖前 5:18・凡事謝恩，因為這是神在基督耶穌裡向你們所定的旨意',
  一無掛慮: '腓 4:6・應當一無掛慮，只要凡事藉著禱告祈求和感謝',
  靠主喜樂: '腓 4:4・你們要靠主常常喜樂',
  恆久忍耐: '林前 13:4・愛是恆久忍耐，又有恩慈',
  愛的真諦: '林前 13:4–8・保羅闡述愛之真義的經典詩章',
  十一奉獻: '瑪 3:10・將當納的十分之一全然送入倉庫',
  什一奉獻: '瑪 3:10・將當納的十分之一全然送入倉庫',
  榮神益人: '林前 10:31・無論做甚麼，都要為榮耀神而行',
  敬神愛人: '太 22:37–39・愛主你的神，其次愛人如己',
  復活節: '太 28:6・記念主耶穌戰勝死亡復活的節日',
  聖誕節: '路 2:11・記念救主耶穌基督降生的節日',
  受難節: '約 19:30・記念主耶穌為世人釘十字架受難之日',
  禮拜堂: '詩 122:1・基督徒聚集敬拜禱告之聖殿堂所',
  讚美詩: '西 3:16・用詩章、頌詞、靈歌彼此教導歌頌神',
  神學院: '提後 2:15・研讀聖經真理與裝備事奉的學院',
};

/** Build unified authoritative curated Bible map once at module load */
const CURATED_BIBLE_MAP = new Map<string, CuratedBibleTermInfo>();

for (const [word, ref] of OFFLINE_BIBLE_TITLES.entries()) {
  CURATED_BIBLE_MAP.set(word, { ref, snippet: '' });
}

for (const [word, entry] of OFFLINE_WORD_BY_TEXT.entries()) {
  if (entry.category === 'bible' || entry.isBible) {
    CURATED_BIBLE_MAP.set(word, {
      ref: entry.bibleRef ?? CURATED_BIBLE_MAP.get(word)?.ref ?? '和合本聖經詞彙',
      snippet: entry.meaning,
    });
  }
}

for (const [word, detail] of Object.entries(EXTENDED_BIBLE_TERMS)) {
  if (!CURATED_BIBLE_MAP.has(word)) {
    const [refPart, ...rest] = detail.split('・');
    CURATED_BIBLE_MAP.set(word, {
      ref: refPart || '和合本聖經詞彙',
      snippet: rest.join('・') || '',
    });
  }
}

export function lookupCuratedBibleTerm(word: string): CuratedBibleTermInfo | null {
  return CURATED_BIBLE_MAP.get(word) ?? null;
}

export function isCuratedBibleWord(word: string): boolean {
  return CURATED_BIBLE_MAP.has(word);
}

/**
 * Checks whether an official MOE Dictionary definition explicitly identifies the word
 * as a Biblical, Christian, or Judaic term (so genuine Bible terms listed in Moedict
 * are still recognized even if omitted from EXTENDED_BIBLE_TERMS).
 */
const MOEDICT_BIBLE_DEF_REGEX =
  /(聖經|舊約|新約|基督教|基督徒|天主教|猶太教|耶穌|耶和華|希伯來|以色列|摩西|使徒|福音書|十字架|彌賽亞|迦南|創世記|啟示錄|保羅|受洗|施洗|猶太人)/;

export function isMoedictDefinitionBiblical(def: string): boolean {
  if (!def) return false;
  return MOEDICT_BIBLE_DEF_REGEX.test(def);
}

/**
 * Grammatical glue particles / structural function words that should NEVER form a
 * standalone 2-character auto-detected Bible term from raw verse substring search
 * (prevents false positives like 「之家」「之中」「之後」「的一」「了這」「在他」).
 */
const GLUE_PARTICLES_2CHAR = new Set(
  Array.from(
    '之的了著嗎呢吧呀啊哦嘛麼們所於與和及而且但卻若因故就便又也都從向對給把被將以為其此彼這那很太更最才剛只還仍已曾要會能可敢肯須必應該不沒無非別莫勿一',
  ),
);

const PUNCTUATION_REGEX = /[，。、；：！？「」『』（）()《》〈〉—…\-\s\u3000]/;

/** Characters that naturally precede a standalone Biblical name/place/term in CUV Chinese */
const CLEAN_LEFT_BOUNDARIES = new Set(
  Array.from(
    '的了在與和跟同向對給把被從到往於為叫稱名是有說道見生娶愛殺打問答聽看去來住進出上下立作當將使令讓就又也都便卻而乃及著得之所這那其她他我你們眾全各諸求奉靠信拜頌讚如像比因由自至入過經離回歸蒙受領賜降差遣揀選呼召派攻伐勝救醫治葬埋封膏獻祭築建造守行傳講讀寫記載論言語話告訴吩咐囑託警戒責備罰審判饒恕赦免憐憫恩待祝福咒詛王人城地山河海谷門路家室殿壇族子女兒妻母父母兄弟姊妹神主',
  ),
);

/** Characters that naturally follow a standalone Biblical name/place/term in CUV Chinese */
const CLEAN_RIGHT_BOUNDARIES = new Set(
  Array.from(
    '的了在與和跟同向對給把被從到往於為說道見就便又也都卻而乃及著得是有去來住生死哭笑問答聽看起回吩禱敬拜求呼喊叫稱名立作當成變使令讓所這那其們之王人民族國城邑地土山嶺谷野河江海湖井泉門牆路道家室殿壇幕書卷記篇季節子女兒妻母父兄弟姊妹孫裔僕婢神主軍兵眾支派省區境界邊旁前後中內外上下裡裏間時日年月代世永必要將已曾不無未非莫勿若如像因故以自從至到入出過經離歸往帶領差派攻打殺救愛恨怕懼信靠望知曉明懂想念記忘拿取收交送獻祭築建造開關破毀拆燒吃喝穿戴坐站跪躺睡醒走跑逃追趕抓捉捆綁放釋醫治葬活',
  ),
);

/** Pure grammatical left neighbors that do NOT indicate a sliced proper-noun suffix fragment */
const FREE_LEFT_NEIGHBORS = new Set(
  Array.from('的之與和跟同在對向給把被從到往於為叫稱是有說見生娶愛殺問聽看去來住就又也都便卻而乃及'),
);

/** Pure grammatical right neighbors that do NOT indicate a sliced proper-noun prefix fragment */
const FREE_RIGHT_NEIGHBORS = new Set(
  Array.from('的之了在與和對向說道就便又也都卻而乃是有去來住問答聽看'),
);

function isPunctOrEdge(ch: string): boolean {
  return ch === '' || PUNCTUATION_REGEX.test(ch);
}

/**
 * Validates raw FHL Union Bible verse records for an unlisted candidate term (Tier 3)
 * using strict two-sided word-boundary checks + left/right neighbor lock anti-fragment detection.
 *
 * Prevents cross-boundary false positives such as:
 * - 「加大」 inside 「利百加大兒子」 (left='百' invalid, right='兒' invalid)
 * - 「百加」 inside 「利百加」 (100% locked to left='利' -> suffix fragment)
 * - 「和華」 inside 「耶和華」 (100% locked to left='耶' -> suffix fragment)
 * - 「耶和」 inside 「耶和華」 (100% locked to right='華' -> prefix fragment)
 * - 「大兒」 inside 「大兒子」 (100% locked to right='子' -> prefix fragment)
 * - 「之家」 inside 「以色列之家」 (starts with glue particle '之')
 */
export function validateBibleVerseRecords(
  word: string,
  records: FhlVerseRecord[],
): ValidatedBibleVerseMatch {
  const empty: ValidatedBibleVerseMatch = {
    matched: false,
    ref: '',
    snippet: '',
    cleanMatchCount: 0,
  };

  if (!word || records.length === 0) return empty;
  const chars = Array.from(word);
  if (chars.length < 2) return empty;

  // Reject 2-char grammatical glue fragments from auto-matching raw verse text
  if (
    chars.length === 2 &&
    (GLUE_PARTICLES_2CHAR.has(chars[0]) || GLUE_PARTICLES_2CHAR.has(chars[1]))
  ) {
    return empty;
  }

  interface Occurrence {
    record: FhlVerseRecord;
    body: string;
    prevChar: string;
    nextChar: string;
    leftClean: boolean;
    rightClean: boolean;
    hardPunctEdge: boolean;
  }

  const occurrences: Occurrence[] = [];

  for (const r of records) {
    const body = String(r.bible_text || '')
      .replace(/【[^】]*】/g, '')
      .replace(/\s+/g, '');
    if (!body) continue;

    let searchFrom = 0;
    while (searchFrom <= body.length - word.length) {
      const idx = body.indexOf(word, searchFrom);
      if (idx === -1) break;
      const prevChar = idx > 0 ? body[idx - 1] : '';
      const nextIdx = idx + word.length;
      const nextChar = nextIdx < body.length ? body[nextIdx] : '';

      const leftPunct = isPunctOrEdge(prevChar);
      const rightPunct = isPunctOrEdge(nextChar);
      const leftClean = leftPunct || CLEAN_LEFT_BOUNDARIES.has(prevChar);
      const rightClean = rightPunct || CLEAN_RIGHT_BOUNDARIES.has(nextChar);

      occurrences.push({
        record: r,
        body,
        prevChar,
        nextChar,
        leftClean,
        rightClean,
        hardPunctEdge: leftPunct || rightPunct,
      });

      searchFrom = idx + word.length;
    }
  }

  if (occurrences.length === 0) return empty;

  // Anti-fragment check: if >= 2 occurrences and >= 72% (2-char) / >= 80% (3+ char) are locked
  // to the EXACT SAME non-punctuation, non-particle neighbor on left or right, this is a sliced
  // fragment of a longer word/name (e.g. 百加 <- 利百加, 和華 <- 耶和華, 大兒 -> 大兒子).
  if (occurrences.length >= 2) {
    const leftCounts = new Map<string, number>();
    const rightCounts = new Map<string, number>();
    for (const occ of occurrences) {
      if (!isPunctOrEdge(occ.prevChar) && !FREE_LEFT_NEIGHBORS.has(occ.prevChar)) {
        leftCounts.set(occ.prevChar, (leftCounts.get(occ.prevChar) ?? 0) + 1);
      }
      if (!isPunctOrEdge(occ.nextChar) && !FREE_RIGHT_NEIGHBORS.has(occ.nextChar)) {
        rightCounts.set(occ.nextChar, (rightCounts.get(occ.nextChar) ?? 0) + 1);
      }
    }
    const lockRatio = chars.length === 2 ? 0.72 : 0.8;
    const lockThreshold = Math.ceil(occurrences.length * lockRatio);
    for (const count of leftCounts.values()) {
      if (count >= lockThreshold) return empty;
    }
    for (const count of rightCounts.values()) {
      if (count >= lockThreshold) return empty;
    }
  }

  const cleanMatches = occurrences.filter((occ) => occ.leftClean && occ.rightClean);
  if (cleanMatches.length === 0) return empty;

  // Extra strictness for unlisted 2-char terms: must have at least 1 clean occurrence resting
  // directly against punctuation/verse edge so random mid-clause 2-char adjacencies never pass.
  if (chars.length === 2) {
    const hasPunctClean = cleanMatches.some((occ) => occ.hardPunctEdge);
    if (!hasPunctClean) {
      return empty;
    }
  }

  // Prefer a match with a crisp punctuation edge for the best readable verse snippet
  const best = cleanMatches.find((occ) => occ.hardPunctEdge) ?? cleanMatches[0];
  const ref =
    `${best.record.chineses || ''} ${best.record.chap || ''}:${best.record.sec || ''}`.trim() ||
    '和合本聖經';
  const snippet = best.body.trim().slice(0, 88);

  return {
    matched: true,
    ref,
    snippet,
    cleanMatchCount: cleanMatches.length,
  };
}
