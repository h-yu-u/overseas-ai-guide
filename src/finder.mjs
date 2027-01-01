// 筛选器只比对勾选项，不请求账号、支付或网络信息。
// 2026-12 改版：5 组 26 项 → 4 组 12 项。支付通道（Apple Pay / Google Pay / PayPal / 礼品卡）
// 与银行卡类型（海外实体卡 / U 卡 / 国内 Visa、Mastercard）分开勾选，可自由组合。
// 地区、卡种、号段差异（美区与港日区 Apple ID、香港号、giffgaff 保号、接码回收、Bybit/Bitget/Gate 差异）
// 不再做成勾选项，改为结果里的「注意 / 不推荐」。
export const LABELS = {
  apple_id: "海外 Apple ID",
  google_account: "海外 Google 账号",
  apple_pay: "Apple Pay",
  google_pay: "Google Pay",
  paypal: "PayPal",
  // Apple 官方把卡分三种：Apple Gift Card 和 App Store 充值卡能在 App Store 兑换，Apple Store 充值卡不能（issue #53）。
  apple_gift: "海外 App Store 礼品卡",
  overseas_card: "海外实体银行卡",
  ucard: "U 卡（Bybit / Bitget 等）",
  cn_card: "国内 Visa / Mastercard",
  overseas_phone: "海外手机号",
  cn_phone: "国内手机号",
  passport: "护照"
};

// 需求名（「还缺」里显示的文字）
const APPLE_ID = "海外 Apple ID";
const GOOGLE = "海外 Google 账号（先确认 Play 区）";
const GOOGLE_ID = "海外 Google 账号（个人账号）";
const APPLE_FUND = "海外 App Store 礼品卡，或绑海外卡的 Apple Pay / PayPal（国内卡请先买礼品卡）";
const PHONE = "海外手机号（支持地区的长期号，仍需核对验证状态）";
const PLAY_PAY = "Google Play 可用的付款方式（国内 / 海外卡、U 卡，或绑定了卡的 Google Pay）";
const WEB_PAY = "官网可用的付款方式（海外实体卡、U 卡，或绑定了海外卡 / U 卡的 Apple Pay / Google Pay）";
// Claude 官网付款不把 U 卡算作可用：指南 01 / 15 的来源把 U 卡列为要避开的方式，评论里有多例虚拟卡付款后很快被封。
const CLAUDE_WEB_PAY = "官网可用的付款方式（海外实体卡，或绑定了海外实体卡的 Apple Pay / Google Pay）";
const MUSE_ACCOUNT = "注册账号（海外 Apple ID / 海外 Google 账号）";

// 「还缺」的材料去哪篇看：需求名 → { 平台: 指南编号 }。同一项材料在不同平台指向不同的指南，不能把 Grok 用户带到 ChatGPT 的文章。
// 站内没有合适的就写 null，页面只列缺口、不放链接。每个「需求 × 平台」都要写，漏了测试会报错。
export const GAP_POSTS = {
  [APPLE_ID]: {claude: "60", gpt: "60", gemini: "60"},
  [APPLE_FUND]: {claude: "13", gpt: "13", gemini: "13"},
  [PHONE]: {claude: "25"},
  [GOOGLE]: {claude: null, gpt: null, gemini: "06"},
  [GOOGLE_ID]: {gemini: "31"},
  [PLAY_PAY]: {claude: "01", gpt: "17", gemini: "18"},
  [WEB_PAY]: {gpt: "04", gemini: "18", grok: "09"},
  [CLAUDE_WEB_PAY]: {claude: "01"},
  [MUSE_ACCOUNT]: {muse: "10"}
};

const CARDS = ["overseas_card", "ucard", "cn_card"];
const OVERSEAS_CARDS = ["overseas_card", "ucard"];
// 需求写法：[显示名, 组合列表]。每个组合里的材料全部勾选才算命中，命中任一组合即满足。
// 只写数据、不写函数：同一份规则要导出成 finder-rules.json 给命令行用。
// Apple 账户付款来源：礼品卡余额；或 Apple Pay / PayPal 且同时勾选了银行卡类型（钱包本身不是资金）。
// 国内卡不计入：美区等海外 Apple ID 通常绑不了国内卡，国内卡应先买礼品卡再兑换。
// Apple Pay 只认海外实体卡（多数大陆可开 U 卡不支持 Apple Pay）；PayPal 认海外实体卡或 U 卡。
const APPLE_FUND_WAYS = [["apple_gift"], ["apple_pay", "overseas_card"], ["paypal", "overseas_card"], ["paypal", "ucard"]];
// Google Play 付款：任一银行卡类型；Google Pay 只在同时勾了卡时计入。
const PLAY_PAY_WAYS = [...CARDS.map(card => [card]), ...CARDS.map(card => ["google_pay", card])];
// 官网付款：海外实体卡 / U 卡；Apple Pay / Google Pay 绑定海外卡或 U 卡时也算。国内卡官网直付不算可用。
// Apple Pay 只在绑海外实体卡时计入官网路线：Bybit / Bitget 亚太卡、Gate 蓝卡多不支持 Apple Pay。
// Google Pay 在 Bybit / Bitget 亚太卡上可用，绑 U 卡时也计入。
const WEB_PAY_WAYS = [...OVERSEAS_CARDS.map(card => [card]), ["apple_pay", "overseas_card"], ...OVERSEAS_CARDS.map(card => ["google_pay", card])];
const CLAUDE_WEB_PAY_WAYS = WEB_PAY_WAYS.filter(way => !way.includes("ucard"));
const MUSE_ACCOUNT_WAYS = [["apple_id"], ["google_account"]];

// 每条路线对应哪些指南：
//   guides     讲这条路线本身的指南，匹配时总会列出；
//   payGuides  付款组合 → 讲到「在这个平台这样付」的指南，匹配时排在前面。键是组合里的材料用 + 连起来。
// 站内没有就写 []，页面会明说暂无，不拿别的文章顶替。每个付款组合都要写，漏写、链到别的平台、
// 或者指南正文没提到这种付款方式，测试都会报错。
export const NO_GUIDE_TEXT = "站内还没有专讲这种付款方式的指南，付款前以结算页为准。";

// 材料之间的关系（issue #37）：通道离不开卡、材料分苹果 / 安卓生态、材料可以转换。
// 生态信号：勾了这些材料，说明用户在对应生态里，同等条件下对应路线排前。PayPal 不分生态，不算信号。
const ECO_SIGNALS = { apple: ["apple_id", "apple_pay", "apple_gift"], google: ["google_account", "google_pay"] };
// 可补齐：直接付款来源不满足，但已勾材料能转换成它。只提示、不计入「已满足」，#32 的规则不变：
// 国内卡仍不算 App Store 的直接付款来源，Apple Pay 绑国内卡可以先在 Apple Store App 买礼品卡再兑换。
const BRIDGES = [
  {need: APPLE_FUND, trigger: {all: ["apple_pay", "cn_card"], none: ["apple_gift"]},
   text: "可补齐：用 Apple Pay（国内卡）先在 Apple Store App 买同区礼品卡，再兑换到 Apple ID（指南 59）"}
];
// 生成脚本据此导出「可补齐」里引用的文章链接。
export const BRIDGE_TEXTS = BRIDGES.map(bridge => bridge.text);
// 付款类需求：已勾了卡却满足不了、也补不齐，说明这条路线被卡住，不再按生态信号提前。
const PAY_NEEDS = [APPLE_FUND, PLAY_PAY, WEB_PAY, CLAUDE_WEB_PAY];

const APPLE_NOTE = "需 iPhone / iPad；Apple ID 须为海外区，礼品卡地区要和 Apple ID 一致（美区优先），港区 / 日区 Apple ID 充不了美区卡（指南 13 / 22）";
const PHONE_NOTE = "先过手机号 / KYC 再付款；香港号过不了验证，接码平台号码可能被回收，长期用请自持海外号（指南 02 / 25）";

// risk 用「；」或「。」分句。网页的路线卡片直接显示第一句，其余收起，所以第一句写最影响付款决定的那条。
export const PLANS = [
{ai:"claude",aiName:"Claude",board:"claude",eco:"apple",title:"海外 App Store 内购（Apple 礼品卡 / Apple Pay / PayPal）",
 needs:[[APPLE_ID,[["apple_id"]]],[APPLE_FUND,APPLE_FUND_WAYS],[PHONE,[["overseas_phone"]]]],
 guides:["01"],payGuides:{apple_gift:["01","15","13"],"apple_pay+overseas_card":[],"paypal+overseas_card":[],"paypal+ucard":[]},
 cost:"内购价高于网页价，如 Max 网页 $100、iOS 内购约 $125",
 risk:"首次订阅别只靠礼品卡余额：2026-11 月中旬起有多名用户反馈被拦，官方没有说明，续费相对顺畅（指南 15）；" + APPLE_NOTE + "。" + PHONE_NOTE + "；被封可向 Apple 申请退款（是否获批由商店定）；社区提到的 180 天解绑等待期尚未确认适用于所有账号"},
{ai:"claude",aiName:"Claude",board:"gift",eco:"google",title:"Google Play 内购（安卓）",
 needs:[[GOOGLE,[["google_account"]]],[PLAY_PAY,PLAY_PAY_WAYS],[PHONE,[["overseas_phone"]]]],
 guides:["01","15"],payGuides:{overseas_card:[],ucard:[],cn_card:[],"google_pay+overseas_card":[],"google_pay+ucard":[],"google_pay+cn_card":[]},
 cost:"按 Play 内购价扣款，面额按内购价算、别按网页价",
 risk:"Claude 的 Play 绑卡成功记录少于 ChatGPT / Gemini，先小额验证；需安卓手机；用 Google Play 礼品卡时须在购卡国家或地区兑换，并核对 Play 区和币种（指南 14）。" + PHONE_NOTE},
{ai:"claude",aiName:"Claude",board:"claude",title:"海外实体卡官网网页直付",
 needs:[[CLAUDE_WEB_PAY,CLAUDE_WEB_PAY_WAYS],[PHONE,[["overseas_phone"]]]],
 guides:["01"],payGuides:{overseas_card:["01","15"],"apple_pay+overseas_card":["38"],"google_pay+overseas_card":["38"]},
 cost:"官网价、无内购溢价",
 risk:"被封通常不退款；付款解决不了地区资格，KYC 通过也不等于不会被封；网页上的 Apple Pay / Google Pay 仍走 Stripe 并受风控评估，不算内购。" + PHONE_NOTE},
{ai:"gpt",aiName:"ChatGPT",board:"gpt",eco:"apple",title:"海外 App Store 内购开 Plus（Apple 礼品卡 / Apple Pay / PayPal）",
 needs:[[APPLE_ID,[["apple_id"]]],[APPLE_FUND,APPLE_FUND_WAYS]],
 guides:["30"],payGuides:{apple_gift:["03","13"],"apple_pay+overseas_card":[],"paypal+overseas_card":[],"paypal+ucard":[]},
 cost:"Plus $20/月；第三方教程记录 $20 美区卡约 ¥134–136",
 risk:"商店区、礼品卡区和 App 下载区要一致，余额不可跨区、不可退款；低价黑卡会连坐封 Apple ID；需 iPhone / iPad"},
{ai:"gpt",aiName:"ChatGPT",board:"gpt",eco:"google",title:"Google Play 绑卡 / Google Pay 内购",
 needs:[[GOOGLE,[["google_account"]]],[PLAY_PAY,PLAY_PAY_WAYS]],
 guides:["17"],payGuides:{overseas_card:[],ucard:[],cn_card:["17"],"google_pay+overseas_card":[],"google_pay+ucard":[],"google_pay+cn_card":["61"]},
 cost:"Plus $20/月，Play 内自动续费",
 risk:"国内 Visa / 万事达绑 Play 有社区续费成功记录，未验证普遍适用性；先核对地区、账号和结算条件；需安卓手机"},
{ai:"gpt",aiName:"ChatGPT",board:"gpt",title:"海外实体卡 / U 卡官网直付",
 needs:[[WEB_PAY,WEB_PAY_WAYS]],
 guides:["30"],payGuides:{overseas_card:["61"],ucard:["61","17","12"],"apple_pay+overseas_card":["61"],"google_pay+overseas_card":["61"],"google_pay+ucard":["61"]},
 cost:"Plus $20/月，官网价无溢价",
 risk:"付款卡要由 OpenAI 支持地区的银行发行，名单不含中国大陆、香港和澳门（指南 61）；官网订阅退款被拒的反馈在增加，商店内购退款相对顺畅；用 U 卡时另有停卡与地区条款风险，见下方提示"},
{ai:"gemini",aiName:"Gemini",board:"gemini",eco:"google",title:"Google Play 绑卡 / Google Pay 订阅",
 needs:[[GOOGLE,[["google_account"]]],[PLAY_PAY,PLAY_PAY_WAYS]],
 guides:["18"],payGuides:{overseas_card:[],ucard:[],cn_card:["18"],"google_pay+overseas_card":[],"google_pay+ucard":[],"google_pay+cn_card":[]},
 cost:"Plus $4.99 / Pro $19.99（现名 Google AI Pro）",
 risk:"权益认付款地区不认账号地区，港币支付买到的 Pro 部分功能用不了；在安卓手机的 Play 商店里订阅，网页端绑卡失败的反馈多；社区有招行万事达成功案例，样本有限"},
{ai:"gemini",aiName:"Gemini",board:"gemini",eco:"apple",title:"海外 App Store 内购（Apple 礼品卡 / Apple Pay / PayPal）",
 needs:[[APPLE_ID,[["apple_id"]]],[APPLE_FUND,APPLE_FUND_WAYS],[GOOGLE_ID,[["google_account"]]]],
 guides:["18","31"],payGuides:{apple_gift:["18","13"],"apple_pay+overseas_card":["18"],"paypal+overseas_card":["18"],"paypal+ucard":["18"]},
 cost:"美区 App Store 列价 Plus $4.99 / Pro $19.99",
 risk:"部分购买即使用余额付，也要求账户里留一张银行卡；一个 Apple 账户只能关联一个 Google 账号；之前在网页或安卓上订过 Google One 的，可能没法在 iPhone 上升级；礼品卡地区要和 Apple ID 一致；需 iPhone / iPad，在 Gemini 或 Google One App 里订阅、由 Apple 扣款"},
{ai:"gemini",aiName:"Gemini",board:"gemini",eco:"google",title:"海外实体卡 / U 卡官网 / Play 直付",
 needs:[[GOOGLE,[["google_account"]]],[WEB_PAY,WEB_PAY_WAYS]],
 guides:["18","31"],payGuides:{overseas_card:[],ucard:[],"apple_pay+overseas_card":[],"google_pay+overseas_card":[],"google_pay+ucard":[]},
 cost:"Plus $4.99 / Pro $19.99",
 risk:"付款区与账号 Play 区须一致；改区条件见指南 06"},
{ai:"grok",aiName:"Grok",board:"grok",title:"海外实体卡 / U 卡官网直付",
 needs:[[WEB_PAY,WEB_PAY_WAYS]],
 guides:["08"],payGuides:{overseas_card:["09"],ucard:["09","44"],"apple_pay+overseas_card":["43"],"google_pay+overseas_card":["43"],"google_pay+ucard":["43"]},
 cost:"付费四档 $8 / $30 / $100 / $200，官网价无溢价",
 risk:"开通前核对当地支付选项和税费，遇到拒付不要连续换卡重试"},
{ai:"muse",aiName:"Muse",board:"muse",title:"官方注册订阅（先确认人在开放地区）",
 needs:[[MUSE_ACCOUNT,MUSE_ACCOUNT_WAYS]],
 guides:["20","10"],
 cost:"Power $20 / Maximum $100，订阅跟随购买平台",
 risk:"材料筛不出地区资格：大陆仍未开放，港台已开放（2026-12-10 起），以 muse.ai 实时提示为准；邀请码只换新人奖励、注册后 48 小时内在设置兑换，不给使用资格"}
];

// 一条路线可能链到的全部指南，生成脚本和来源核对用。
export const planGuides = plan => [...new Set([...plan.guides, ...Object.values(plan.payGuides || {}).flat()])];

// 提示卡片。trigger 为对象：
//   all: 这些键都要勾选    any: 这些键至少一个    none: 这些键一个都不能勾选    alwaysMuse: 选中 Muse 时显示
// kind: "risk" 进「不推荐」；"note" 是方案可用但有条件，进「注意」。两组在计数条里分开计数。
const AI4 = ["claude","gpt","gemini","grok"];
const APPLE_AIS = ["claude","gpt","gemini"];
export const CAUTIONS = [
// ---------- 注意 ----------
{kind:"note",ais:AI4,aiName:"手机号",board:"sim",post:"overseas-sim-giffgaff-tello-hong-kong-card",postLabel:"指南 25 / 02",title:"海外手机号：确认号段和是否自持",trigger:{any:["overseas_phone"]},
 why:"你勾选了海外手机号，但不同号段差别很大",
 cost:"giffgaff 首充 £10 后每 6 个月至少用一次保号；Tello 保号档约 $5/月",
 risk:"香港号（+852）过不了 Claude / ChatGPT 验证；接码平台号码约 20 分钟回池、可能被回收，无法用于找回账号；giffgaff 2026 年两波清退长期漫游号码，重要账号别只绑它一个；Tello 也有长期漫游删号反馈"},
{kind:"note",ais:AI4,aiName:"U卡 · 开卡材料",board:"ucard",post:"u-card-comparison-gate-okx-binance-redotpay",postLabel:"指南 34 / 27",title:"护照可用于 U 卡 KYC，但有护照不等于 U 卡随便开",trigger:{any:["passport"]},
 why:"你有护照，这是 Bybit / Bitget 等卡的常见 KYC 材料，但不是全部",
 cost:"开卡本身多为免费，贵的是地址证明与停卡损失",
 risk:"多数核心卡卡在居住地与地址证明：OKX、Binance、Plasma One、Kast、ether.fi、Avici 官方均排除大陆新户；Bybit / Gate 属条款受限但社群有回报；Gate 自 2026-11-20 起开卡须冻结 50 USDT 保证金。填假居住地是关户理由，反复 KYC 还可能被 Sumsub 标记连带其他卡"},
{kind:"note",ais:APPLE_AIS,aiName:"礼品卡",board:"gift",post:"apple-gift-card-us-region-redeem",postLabel:"指南 13 / 22",title:"海外 App Store 礼品卡：看清卡种，地区要和 Apple ID 一致",trigger:{any:["apple_gift"]},
 why:"App Store 能兑换的是 Apple Gift Card 和 App Store 充值卡，而且只能在购买地区兑换",
 cost:"美区 $20 卡约 ¥134–136",
 risk:"纯色（灰、白、银、金）的 Apple Store 充值卡在 App Store 兑换不了，别买错；区服三一致是铁律：商店区、礼品卡区、App 下载区不一致，余额充不进去且不可跨区退款；港区 / 日区 Apple ID 充不了美区卡；低价黑卡会连坐封 Apple ID"},
{kind:"note",ais:AI4,aiName:"Google Pay",board:"gemini",post:"gemini-google-play-china-mastercard",postLabel:"指南 18 / 17",title:"Google Pay 本身不是资金来源，关键看里面绑的卡",trigger:{any:["google_pay"]},
 why:"Google Pay 只是把已绑定的卡用于付款",
 cost:"按订阅价",
 risk:"Google Play 内购由 Google 收款，卡片不经过官网的 Stripe 风控；网页结账里的 Google Pay 仍走 Stripe 并受风控评估"},

// ---------- 手机号 ----------
{kind:"risk",ais:["claude","gpt"],aiName:"手机卡",board:"claude",post:"claude-phone-verification-sms-vs-overseas-sim",postLabel:"指南 02 / 25",title:"只有国内手机号：Claude / ChatGPT 注册验证需要海外号",trigger:{any:["cn_phone"],none:["overseas_phone"]},
 why:"+86 国内号不在 Claude / ChatGPT 的手机验证支持范围",
 cost:"海外自持号成本见指南 25",
 risk:"Claude 官方要求新账号都验证手机号，验证后不能换号（指南 02）；长期使用请准备自己持有的海外号，别用接码平台一次性号绑长期账号"},

// ---------- Apple Pay 与卡的组合 ----------
{kind:"risk",ais:AI4,aiName:"Apple Pay",board:"gift",post:"apple-store-app-us-gift-card-china-card",postLabel:"指南 59 / 49 / 38",title:"Apple Pay 绑国内卡：纯银联不行，多币种 Visa / Mastercard 也看发卡行",trigger:{all:["apple_pay","cn_card"],none:OVERSEAS_CARDS},
 why:"Apple Pay 扣的是绑定的国内卡",
 cost:"—",
 risk:"纯银联卡过不了海外结账；国内多币种 Visa 用 Apple Pay 在 Apple Store App 买美区 Email 礼品卡有社区成功记录（指南 59），但官网订阅仍走 Stripe 风控；被拒先问发卡行，别连续重试。更稳的是先买海外 App Store 礼品卡再内购"},
{kind:"risk",ais:AI4,aiName:"U卡 · Apple Pay",board:"ucard",post:"bybit-card-china-registration-subscription",postLabel:"指南 27 / 28 / 34",title:"Apple Pay 绑 U 卡：多数大陆可开的 U 卡暂不支持 Apple Pay",trigger:{all:["apple_pay","ucard"]},
 why:"U 卡能否加入 Apple Pay 取决于发卡区和卡组织",
 cost:"—",
 risk:"Bybit 台湾（亚太版 Visa）卡不支持 Apple Pay；Gate 蓝卡 12 月实测 Apple Pay 暂不可用；Bitget 亚太发行卡暂不支持 Apple Pay，英国 / 欧洲区卡可绑。以自己卡的实际绑卡结果为准；U 卡多可绑 Google Pay 或直接在官网绑卡"},
{kind:"note",ais:AI4,aiName:"Apple Pay",board:"claude",post:"claude-payment-failed-stripe-declined",postLabel:"指南 38",title:"Apple Pay 绑海外实体卡：官网结账仍受 Stripe 风控",trigger:{all:["apple_pay","overseas_card"]},
 why:"海外卡是最稳的资金来源，但通道仍会影响风控",
 cost:"官网价",
 risk:"网页上的 Apple Pay 仍走 Stripe 并受风控评估；账单地址填发卡行登记的真实信息，被拒别连续换方式重试"},
{kind:"note",ais:AI4,aiName:"Apple Pay",board:"gift",post:"gift-card-out-of-stock-pockyt-seagm",postLabel:"指南 49",title:"只勾了 Apple Pay：请再勾选它绑定的银行卡类型",trigger:{any:["apple_pay"],none:CARDS},
 why:"Apple Pay 能否付款取决于里面绑的卡",
 cost:"—",
 risk:"在「银行卡类型」里勾选海外实体银行卡、U 卡或国内 Visa / Mastercard，结果会按组合给出对应提醒"},

// ---------- Google Pay 与卡的组合 ----------
{kind:"note",ais:["gpt","gemini","claude"],aiName:"Google Pay",board:"gpt",post:"chatgpt-plus-google-play-china-mastercard",postLabel:"指南 17 / 18",title:"Google Pay 绑国内 Visa / Mastercard：对应 Google Play 绑卡内购路线",trigger:{all:["google_pay","cn_card"]},
 why:"国内双币卡加入 Google Pay 后，可用于 Play 内订阅",
 cost:"ChatGPT Plus $20/月；Gemini Plus $4.99 / Pro $19.99",
 risk:"需要海外 Google 账号且 Play 区支持；社区有国内万事达 / Visa 绑 Play 续费成功记录，样本有限；优先在手机端 Play 商店内订阅"},
{kind:"note",ais:AI4,aiName:"Google Pay",board:"gemini",post:"gemini-google-play-china-mastercard",postLabel:"指南 18 / 09",title:"Google Pay 绑海外实体卡：可用于 Play 内购和官网 Google Pay 结账",trigger:{all:["google_pay","overseas_card"]},
 why:"海外卡可用于 Play 和官网",
 cost:"官网价",
 risk:"Play 区与付款资料地区须一致；官网 Google Pay 仍走 Stripe 风控"},
{kind:"note",ais:AI4,aiName:"U卡 · Google Pay",board:"ucard",post:"bybit-card-china-registration-subscription",postLabel:"指南 27 / 28",title:"Google Pay 绑 U 卡：Bybit、Bitget 亚太卡支持 Google Pay",trigger:{all:["google_pay","ucard"]},
 why:"与 Apple Pay 不同，Google Pay 在多张亚太 U 卡上可用",
 cost:"另有兑换费，见各 U 卡指南",
 risk:"Bybit 台湾（亚太版 Visa）卡支持 Google Pay；Bitget 亚太发行卡支持 Google Pay。U 卡本身有停卡和地区条款风险，见下方 U 卡提示"},
{kind:"note",ais:AI4,aiName:"Google Pay",board:"gemini",post:"gemini-google-play-china-mastercard",postLabel:"指南 18",title:"只勾了 Google Pay：请再勾选它绑定的银行卡类型",trigger:{any:["google_pay"],none:CARDS},
 why:"Google Pay 能否付款取决于里面绑的卡",
 cost:"—",
 risk:"在「银行卡类型」里勾选海外实体银行卡、U 卡或国内 Visa / Mastercard，结果会按组合给出对应提醒"},

// ---------- PayPal 与卡的组合 ----------
{kind:"risk",ais:["claude","gpt","gemini"],aiName:"PayPal",board:"gift",post:"claude-ban-apple-gift-card-balance-refund",postLabel:"指南 50",title:"PayPal 绑国内卡：能否扣款取决于 PayPal 账户地区与发卡行",trigger:{all:["paypal","cn_card"],none:OVERSEAS_CARDS},
 why:"PayPal 需要可用的资金来源",
 cost:"—",
 risk:"国内卡能否绑定并扣外币以 PayPal 账户实际提示为准；Apple 账户能否使用该 PayPal 也要先确认。失败别反复重试；美区 PayPal 本身注册门槛高，不要为此买来路不明的 PayPal 号"},
{kind:"note",ais:["claude","gpt","gemini"],aiName:"PayPal",board:"gift",post:"claude-ban-apple-gift-card-balance-refund",postLabel:"指南 50 / 15",title:"PayPal 绑海外卡 / U 卡：可作为 Apple 账户的付款方式",trigger:{all:["paypal"],any:OVERSEAS_CARDS},
 why:"PayPal 绑定了海外卡或 U 卡",
 cost:"按内购价",
 risk:"先确认 Apple 账户可使用该 PayPal；绑 U 卡时 U 卡的停卡风险同样适用；美区 PayPal 本身注册门槛高，不要为此买来路不明的 PayPal 号"},
{kind:"note",ais:["claude","gpt","gemini"],aiName:"PayPal",board:"gift",post:"claude-ban-apple-gift-card-balance-refund",postLabel:"指南 50",title:"只勾了 PayPal：请再勾选它绑定的银行卡类型",trigger:{any:["paypal"],none:CARDS},
 why:"PayPal 能否付款取决于账户地区和绑定的卡",
 cost:"—",
 risk:"在「银行卡类型」里勾选海外实体银行卡、U 卡或国内 Visa / Mastercard，结果会按组合给出对应提醒；美区 PayPal 本身注册门槛高，不要为此买来路不明的 PayPal 号"},

// ---------- 原有风险提示（按新键触发） ----------
{kind:"risk",ais:["grok"],aiName:"Grok",board:"grok",post:"grok-x-subscription-pricing-plans",postLabel:"指南 08",title:"PayPal 是否可用需查看结账页",trigger:{any:["paypal"]},
 why:"你勾选了 PayPal，需核对实际结账选项",
 cost:"—",risk:"官方支付方式清单未列 PayPal，以你结账页为准；结账页没有就别在 PayPal 上耗时间，更不要为此预付第三方"},
{kind:"risk",ais:["grok"],aiName:"Grok",board:"grok",post:"grok-card-declined-cooldown-alipay",postLabel:"指南 19",title:"想用国内卡走 Google Play 订 Grok：结果不稳定",trigger:{any:["cn_card"]},
 why:"你勾选了国内卡；这条只针对安卓手机的 Google Play 内购，不走这条路可以忽略",
 cost:"按 Play 内显示档位价",risk:"没找到能核实的 Grok 成功记录，能不能付看账号和卡；被拒先停手，别连环重试"},
{kind:"risk",ais:["claude"],aiName:"Claude · U卡",board:"claude",post:"claude-register-phone-kyc-before-payment",postLabel:"指南 01 / 27",trigger:{any:["ucard"]},
 title:"用 U 卡付 Claude 官网订阅：有人成功，但不建议",
 why:"你勾选了 U 卡，它不计入 Claude 官网可用的付款方式",
 cost:"官网付款被封后通常不退款",
 risk:"评论里有多例虚拟卡付款后很快被封，第三方整理也把 U 卡列为要避开的方式（指南 01）；Bybit 有开卡和订阅成功的反馈，但官方条款排除中国大陆（指南 27）"},
{kind:"risk",ais:AI4,aiName:"U卡 · 通用",board:"ucard",post:"bybit-card-china-registration-subscription",postLabel:"指南 27 / 28 / 34 / 11 / 21",trigger:{any:["ucard"]},
 title:"用 U 卡（Bybit / Bitget 等）绑卡订阅：留意停服、停卡与余额风险",
 why:"U 卡在本站的定位是降级方案",
 cost:"开卡 / 入金 / 汇兑费用各平台不同，下单前逐项看费率表",
 risk:"Bybit：官方条款排除大陆、卡随时可能被停，官网直付才计返还，不建议预存或绑年付（指南 27）。Bitget：交易所卡停新申请，Wallet 卡大陆新户暂停，Fiat24 发的存量卡暂时不能充值（指南 28）。Gate 蓝卡：条款仍列大陆受限，2026-11-20 起须冻结 50 USDT 保证金（指南 34）。其他 U 卡：野卡、OneKey、Dupay、NobePay 已停服；OKX、Binance、Plasma One、Kast、ether.fi、Avici 大陆新户均不可开，别为开卡填假居住地（指南 11 / 21）。Infini：2025-06 停过卡，现已重新发卡，受限名单没列大陆但不保证能开（指南 69）"},
{kind:"note",ais:["grok"],aiName:"Grok · App Store",board:"grok",post:"grok-x-premium-subscription-api",postLabel:"指南 32",title:"Grok 的 App Store 内购：商店里挂的是旧档，先别为它买礼品卡",trigger:{any:["apple_id","apple_gift"]},
 why:"你有海外 Apple ID 或礼品卡，但官方现在只向新用户卖 The X Subscription，付款页只列了网页付款方式",
 cost:"美区 App Store 仍列旧档 SuperGrok $30/月",
 risk:"新用户还能不能在 App Store 里订旧档、买到什么权益，尚未核实；已经在 App Store 订的可以继续用；换到新订阅时，Grok 由官方取消并向 Apple 申请退款，Grok Build 要自己去 Apple 取消，否则两边都扣费（指南 32）"},
{kind:"note",ais:["muse"],aiName:"Muse · 地区",board:"muse",post:"muse-hong-kong-taiwan-registration-errors",postLabel:"指南 45 / 57 / 58",title:"卡在等候名单或提示地区不符：材料齐了也可能遇到",trigger:{alwaysMuse:true},
 why:"Muse 看的是商店地区、账号地区和网络，和付款材料无关",
 cost:"港台 2026-12-10 起开放，大陆仍未开放",
 risk:"港台用户先把商店地区、账号地区和网络对齐（指南 45）；未开放地区有用户用网页代理或 Grok Bot 绕行注册成功（指南 57 / 58），但账号可能被限制，方法随时可能失效；验证码和年龄验证都自己填，别交给 Bot 或别人；免费网页代理会经手登录状态，只用新邮箱"},
{kind:"note",ais:["muse"],aiName:"Muse",board:"muse",post:"muse-registration-meta-account-regions",postLabel:"指南 10 / 20",
 trigger:{museOnly:true,any:["apple_pay","google_pay","paypal","apple_gift","overseas_card","ucard","cn_card"]},
 title:"Muse 主要看开放地区和邀请码，支付组合提示暂不适用",why:"你只选了 Muse，并勾选了支付通道或银行卡",
 cost:"—",risk:"Muse 能否开通先看人是否在开放地区，以 muse.ai 实时提示为准；订阅跟随注册所在平台，勾选的通道和卡只在那个平台结账时才相关，本站暂不为 Muse 做支付组合判断"},
{kind:"risk",ais:["muse"],aiName:"Muse",board:"muse",post:"muse-registration-meta-account-regions",postLabel:"指南 10 / 20",trigger:{alwaysMuse:true},
 title:"卖 Muse 邀请码 / 代开通的，先按骗局处理",why:"本站没有核实可信的 Muse 代充或合租方案",
 cost:"邀请码本身是免费互助奖励，不该付费买",risk:"邀请码不给使用资格、地区不对填什么码都没用；不要为「代开通」交出 Meta 账号密码或验证码"}
];

// 各平台官方的地区限制，选了平台就显示在结果最前面。材料再齐也绕不过这一条，只让读者自己去查等于没说。
// 2026-12-22 核对：claude https://www.anthropic.com/legal/supported-regions
//   gemini https://support.google.com/gemini/answer/13575153?hl=zh-Hans   grok https://docs.grok.com/x-subscription/pricing
// 2026-12-21 核对：gpt 见台账指南 61、62；muse 见指南 10、45。名单有变化时改这里，并核对相关指南。
export const REGIONS = {
  claude: "官方支持地区不含中国大陆、香港和澳门。",
  gpt: "官方支持地区不含中国大陆、香港和澳门。",
  gemini: "网页版在中国大陆只对 Workspace 账号开放；香港、澳门和台湾在支持名单里。",
  grok: "官方定价页没有列出支持地区，以注册和结账页的提示为准。",
  muse: "中国大陆没有开放；香港和台湾从 2026-12-10 起开放。"
};

// 筛选规则的全部数据，不含代码。生成脚本把它写成 finder-rules.json，skills/useoverseas 的命令行只下载这份 JSON。
// 命令行的匹配代码随 Skill 安装，不会跟着网站更新。所以改了数据结构、字段含义或 matchPlans 的匹配逻辑时，把 version 加一：
// 已安装的旧命令行会停下来提示更新，而不是给出和网页不一致的结果。只改文案、路线、材料组合，或者新增旧命令行会忽略的字段（如 regions）时不用动。
export const RULES = {
  version: 2, labels: LABELS, cards: CARDS, ecoSignals: ECO_SIGNALS, payNeeds: PAY_NEEDS, bridges: BRIDGES,
  gapPosts: GAP_POSTS, plans: PLANS, cautions: CAUTIONS, regions: REGIONS
};

function triggered(t, selected, ais) {
  if (t.alwaysMuse) return ais.includes("muse");
  if (t.museOnly && !(ais.length === 1 && ais[0] === "muse")) return false;
  if (t.all && !t.all.every(k => selected.has(k))) return false;
  if (t.any && !t.any.some(k => selected.has(k))) return false;
  if (t.none && t.none.some(k => selected.has(k))) return false;
  return Boolean(t.all || t.any);
}

// 指南目录与文章地址；生成脚本和首页脚本共用，保证筛选结果、搜索结果与静态页一致。
export const BOARD_PATHS = {claude:"claude",gpt:"gpt",gemini:"gemini",grok:"grok",muse:"muse",ucard:"u-card",gift:"gift-card",sim:"sim-card"};
export const boardPath = board => "/" + BOARD_PATHS[board] + "/";
export const postPath = (board, id) => boardPath(board) + id + "/";

export function matchPlans(ais, have, confirmedFor = "", rules = RULES) {
  // 只认 labels 里的 12 个新键，其他值一律忽略。
  const selected = new Set((have || []).filter(key => Object.hasOwn(rules.labels, key)));
  const groups = { confirmed: [], pending: [], missing: [], risks: [], notes: [] };
  if (!ais.length && !selected.size) return groups;
  const hasCard = rules.cards.some(key => selected.has(key));
  const signal = eco => Boolean(eco) && rules.ecoSignals[eco].some(key => selected.has(key));

  for (const plan of rules.plans) {
    if (ais.length && !ais.includes(plan.ai)) continue;
    const matched = [], missing = [], bridges = {}, gapGuides = {};
    let blocked = false, usesChannel = false, payGuides = null;
    for (const [label, ways] of plan.needs) {
      const hitWays = ways.filter(way => way.every(key => selected.has(key)));
      // 「已匹配」只列付得了款的最少材料：海外实体卡自己就能直付时，不把同时勾的 Apple Pay / Google Pay 写成必需（issue #63）。
      const leastWays = hitWays.filter(way => !hitWays.some(other => other.length < way.length && other.every(key => way.includes(key))));
      const hits = Object.keys(rules.labels).filter(key => leastWays.some(way => way.includes(key)));
      const isPay = rules.payNeeds.includes(label);
      if (hits.length) {
        matched.push(hits.map(key => rules.labels[key]).join(" / "));
        if (isPay) payGuides = hitWays.flatMap(way => plan.payGuides[way.join("+")]);
        if (isPay && hitWays.flat().some(key => !rules.cards.includes(key))) usesChannel = true;
        continue;
      }
      missing.push(label);
      if (rules.gapPosts[label][plan.ai]) gapGuides[label] = rules.gapPosts[label][plan.ai];
      const bridge = rules.bridges.find(item => item.need === label && triggered(item.trigger, selected, ais));
      if (bridge) bridges[label] = bridge.text;
      else if (isPay && hasCard) blocked = true;
    }
    // ecoFirst：用户在这条路线的生态里，且已勾的卡没有把它卡死（没勾卡、能直接付或可补齐）。
    const inEco = signal(plan.eco);
    // 指南按实际命中的付款组合给；命中的组合都没有对应指南时 noPayGuide 为真，页面和命令行据此说明暂无。
    const guides = [...new Set([...(payGuides || []), ...plan.guides])];
    const item = { plan, matched, missing, bridges, guides, noPayGuide: payGuides?.length === 0, gapGuides, inEco, ecoFirst: inEco && !blocked, usesChannel };
    if (missing.length) {
      groups.missing.push(item);
    } else if (!plan.unverified && ais.length === 1 && confirmedFor === plan.ai) {
      groups.confirmed.push(item);
    } else {
      groups.pending.push(item);
    }
  }

  // 排序：生态信号 > 缺几项 > 是否用上了已勾材料；同分保持原顺序。
  groups.missing.sort((a, b) => Number(b.ecoFirst) - Number(a.ecoFirst) || a.missing.length - b.missing.length ||
    Number(b.matched.length > 0) - Number(a.matched.length > 0) || b.matched.length - a.matched.length);
  // 保留：只差一项的、在用户生态里的、付款项已由所选通道满足的，其余各平台独立保底，
  // 避免某个平台只差一项时把对口路线整条挤掉（issue #37：Apple Pay + U 卡、PayPal + U 卡时 App Store 消失）。
  const keep = item => item.missing.length === 1 || item.inEco || item.usesChannel;
  const kept = groups.missing.filter(keep);
  let extra = [];
  if (ais.length === 1) {
    // 单选平台：没有只差一项的路线时，按排序补足前 3 条。
    if (!groups.missing.some(item => item.missing.length === 1)) extra = groups.missing.slice(0, 3);
  } else {
    const covered = new Set([...groups.confirmed, ...groups.pending, ...kept].map(item => item.plan.ai));
    for (const item of groups.missing) {
      if (covered.has(item.plan.ai)) continue;
      extra.push(item);
      covered.add(item.plan.ai);
    }
  }
  const shown = new Set([...kept, ...extra]);
  groups.missing = groups.missing.filter(item => shown.has(item));

  for (const plan of rules.cautions) {
    if (ais.length && !plan.ais.some(ai => ais.includes(ai))) continue;
    if (!triggered(plan.trigger, selected, ais)) continue;
    (plan.kind === "note" ? groups.notes : groups.risks).push({ plan });
  }
  return groups;
}

export function selectionURL(href, ais, have) {
  const url = new URL(href);
  for (const [key, values] of [["ai", ais], ["have", have]]) {
    if (values.length) url.searchParams.set(key, values.join(","));
    else url.searchParams.delete(key);
  }
  return url.href;
}

// 材料标签（issue #37）：key 和筛选器的 LABELS 是同一套。生成脚本按整词 / 完整短语扫正文给每篇文章打标签，
// 写进 search.json；搜索时查询里出现这些短语，就按标签过滤，不再按子串匹配，「Apple Pay」不会命中 PayPal / PayGo。
// 拉丁字母部分前后不能紧挨字母或数字，中间空格可有可无（「ApplePay」「Apple Pay」都算）。
export const MATERIAL_TERMS = {
  apple_id: ["apple id", "苹果 id", "苹果账号"],
  google_account: ["google 账号", "google 账户", "谷歌账号", "谷歌账户"],
  apple_pay: ["apple pay", "苹果支付"],
  google_pay: ["google pay", "谷歌支付"],
  paypal: ["paypal", "贝宝"]
};
// 个别文章自动标签不准时在这里修正：{ "文章 id": { add: ["apple_pay"], remove: ["paypal"] } }。
export const TAG_OVERRIDES = {};

const termPattern = term => term.split(/\s+/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*")
  .replace(/^(?=[a-z0-9])/, "(?<![a-z0-9])").replace(/(?<=[a-z0-9])$/, "(?![a-z0-9])");
const TERM_RES = Object.entries(MATERIAL_TERMS).map(([key, terms]) => [key, new RegExp(terms.map(termPattern).join("|"), "gu")]);
const normalize = text => text.normalize("NFKC").toLowerCase();

export function materialTags(text, id = "") {
  const plain = normalize(text);
  const tags = new Set(TERM_RES.filter(([, re]) => { re.lastIndex = 0; return re.test(plain); }).map(([key]) => key));
  for (const key of TAG_OVERRIDES[id]?.add || []) tags.add(key);
  for (const key of TAG_OVERRIDES[id]?.remove || []) tags.delete(key);
  return Object.keys(MATERIAL_TERMS).filter(key => tags.has(key));
}

const SYNONYMS = [
  ["收不到码", "收不到验证码", "验证码收不到", "手机收不到验证码", "短信收不到", "收不到短信", "收不到验证短信", "收不到短信验证码"],
  ["银行卡被拒", "银行卡被拒绝", "绑卡被拒", "发卡行拒绝", "卡被拒", "拒付", "card_declined"],
  ["付款失败", "支付失败", "绑卡失败", "扣款失败", "付款被拒", "支付被拒"],
  ["注册失败", "注册报错", "注册成功与失败", "注册错误"],
  ["封号", "被封", "封禁", "停用", "被停用", "停号"],
  ["多少钱", "价格", "定价", "费用"],
  ["香港号", "香港手机号", "港卡", "+852"],
  ["u卡"],
  ["手机号验证", "手机验证"],
  ["身份验证", "实名认证", "kyc"],
  ["野卡", "wildcard"],
  ["苹果礼品卡", "apple 礼品卡", "app store 礼品卡"],
  ["gpt", "chatgpt"]
];
// 放宽的词：查这个词时，正文里有任一种说法都算；排序看 rank 里的词在不在标题里。
// 「开通」放宽到订阅、充值，但只有标题里写着「开通」才加分：否则标题带「订阅」的被封、续费类文章
// 会排到注册付款前面（「怎么开通 Claude」第一条曾是被封申诉）。
// 「充值」放宽到内购、付款：Claude 的付款文章都不写「充值」，搜「claude 充值」曾经一篇都找不到。
const WIDEN = {
  开通: {match: ["开通", "订阅", "充值"], rank: ["开通"]},
  充值: {match: ["充值", "内购", "付款"], rank: ["充值", "内购", "付款"]}
};

// 英文和数字按整词找：「ip」不该命中 iphone、stripe，「cli」不该命中 declined。
// 一篇都没有整词时改按词头找，这样还没打完的「byb」也能找到 Bybit。中文没有词界，照旧按子串找。
// 返回 (文本, 词) => 是否出现；文本要先转小写。
function termFinder(posts) {
  const cache = new Map();
  return (text, term) => {
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(term)) return text.includes(term);
    if (!cache.has(term)) {
      const head = "(?<![a-z0-9])" + term.replace(/[.]/g, "\\.");
      const whole = new RegExp(head + "(?![a-z0-9])");
      cache.set(term, posts.some(post => whole.test(post.text)) ? whole : new RegExp(head));
    }
    return cache.get(term).test(text);
  };
}

function strictSearch(posts, query) {
  const text = query.normalize("NFKC").toLowerCase().trim().replace(/[?!.。]+$/u, "");
  // 先把材料短语抽成标签，剩下的词再走全文匹配。
  const tags = [];
  let rest = text;
  for (const [key, re] of TERM_RES) {
    re.lastIndex = 0;
    if (!re.test(rest)) continue;
    tags.push(key);
    rest = rest.replace(re, " ");
  }
  const words = rest.replace(/\b(?:your\s+)?card\s+(?:was\s+)?declined\b/g, "card_declined")
    .replace(/(?:[您你]的)?银行卡被拒绝了?/g, "银行卡被拒")
    .replace(/(\p{Script=Han})(?=chatgpt|claude|gemini|grok|muse|codex|gpt)/gu, "$1 ")
    .replace(/(chatgpt|claude|gemini|grok|muse|codex|gpt)(?=\p{Script=Han})/gu, "$1 ")
    .replace(/(^|\s)(?:如何|怎么|怎样|请问)\s*/g, "$1")
    .split(/\s+/).filter(Boolean);
  if (!words.length && !tags.length) return [];
  const has = termFinder(posts);
  const terms = words.map(word => WIDEN[word]?.match || SYNONYMS.find(group => group.includes(word)) || [word]);
  const ranked = terms.map((group, i) => WIDEN[words[i]]?.rank || group);
  const matches = [];
  for (const post of posts) {
    if (!tags.every(key => (post.tags || []).includes(key))) continue;
    if (!terms.every(group => group.some(term => has(post.text, term)))) continue;
    const title = post.title.toLowerCase();
    const titleTags = tags.filter(key => materialTags(post.title).includes(key)).length;
    const exact = words.filter(word => has(title, word)).length + titleTags;
    const related = ranked.filter(group => group.some(term => has(title, term))).length + titleTags;
    // 完整短语优先，其次看标题覆盖了多少个查询条件，同分保留站内顺序。
    matches.push({post, phrase: Number(title.includes(text)), related, exact});
  }
  return matches.sort((a, b) => b.phrase - a.phrase || b.related - a.related || b.exact - a.exact)
    .map(item => item.post);
}

// 整句提问常常一个字都对不上（「Claude 封号怎么申诉」），严格匹配为空时再放宽一次：去掉虚词，剩下的中文拆成两字词片，
// 看问题里有多少个字能在文章里找到。平台名必须对上，其余的字要对上六成，所以和本站无关的问题仍然没有结果。
// 排序时，站内少见的词片权重高，出现在标题里的再乘三。
const PLATFORM_WORDS = ["chatgpt", "claude", "gemini", "grok", "muse", "codex", "gpt"];
const FILLER = /怎么办|怎么回事|怎么样|怎么|怎样|如何|为什么|为啥|为何|咋办|咋|是什么|什么|哪个|哪种|哪里|哪些|请问|是不是|能不能|会不会|可不可以|有没有|可以|还是|还能|一直|总是|老是|突然|已经|现在|需要|一个月|[我你您吗呢吧啊呀嘛]/gu;
const contentOf = query => normalize(query).replace(FILLER, " ").replace(/(?<=\p{Script=Han})[的了得着](?=\p{Script=Han})/gu, "").replace(/u 卡/g, "u卡");

function looseSearch(posts, query) {
  let rest = contentOf(query);
  const platforms = PLATFORM_WORDS.filter(word => {
    const found = new RegExp(`(?<![a-z0-9])${word}(?![a-z0-9])`).test(rest);
    if (found) rest = rest.replaceAll(word, " ");
    return found;
  });
  // 每一项是 [等价写法, 占几个字, 起始位置]；先认同义词，再认英文和报错代码，最后拆中文。
  const terms = [];
  for (const group of SYNONYMS) {
    const hit = group.filter(term => rest.includes(term)).sort((a, b) => b.length - a.length)[0];
    if (!hit) continue;
    terms.push({group, chars: [...hit].map((_, i) => `${hit}#${i}`)});
    rest = rest.replaceAll(hit, " ");
  }
  for (const {0: part, index} of rest.matchAll(/[a-z0-9][a-z0-9._-]*[a-z0-9]|\p{Script=Han}{2,}/gu)) {
    if (/^[a-z0-9]/.test(part)) terms.push({group: [part], chars: [0, 1, 2].map(i => `${index}#${i}`)});
    else for (let i = 0; i < part.length - 1; i++) terms.push({group: [part.slice(i, i + 2)], chars: [index + i, index + i + 1]});
  }
  if (!terms.length) return [];
  const find = termFinder(posts);
  const has = (text, group) => group.some(term => find(text, term));
  for (const term of terms) term.weight = Math.log(posts.length / (1 + posts.filter(post => has(post.text, term.group)).length) + 1);
  const total = new Set(terms.flatMap(term => term.chars)).size;
  const matches = [];
  for (const post of posts) {
    if (!platforms.every(word => post.text.includes(word))) continue;
    const title = post.title.toLowerCase();
    const hits = terms.filter(term => has(post.text, term.group));
    if (new Set(hits.flatMap(term => term.chars)).size < total * 0.6) continue;
    const score = platforms.filter(word => title.includes(word)).length * 2 +
      hits.reduce((sum, term) => sum + term.weight * (has(title, term.group) ? 3 : 1), 0);
    matches.push({post, score});
  }
  matches.sort((a, b) => b.score - a.score);
  // 只留和第一条差不多相关的，最多 8 篇，免得把沾边的都列出来。
  return matches.filter(item => item.score >= matches[0].score / 2).slice(0, 8).map(item => item.post);
}

// 网页和命令行共用。loose 为真说明没有完全对上的文章，结果是按关键词找到的相近内容，界面要照实说明。
export function findArticles(posts, query) {
  if (!contentOf(query).trim()) return {posts: [], loose: false}; // 只写了「怎么办」这类虚词
  const strict = strictSearch(posts, query);
  if (strict.length) return {posts: strict, loose: false};
  const loose = looseSearch(posts, query);
  return {posts: loose, loose: loose.length > 0};
}
export const searchArticles = (posts, query) => findArticles(posts, query).posts;
