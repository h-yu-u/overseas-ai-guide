// 筛选器只比对勾选项，不请求账号、支付或网络信息。
export const LABELS = {iphone:"iPhone / iPad",android:"安卓手机",
apple_us:"美区 Apple ID",apple_hk_jp:"港区 / 日区 Apple ID",google_us:"美区 Google 账号",
google_hk:"港区 Google 账号",email_overseas:"海外邮箱",ai_account:"已有对应 AI 账号",
apple_gift:"Apple 礼品卡余额",play_gift:"Google Play 礼品卡",bybit_card:"Bybit 卡",bitget_wallet_card:"Bitget Wallet 卡",gate_card:"Gate 蓝卡",ucard:"其他 U卡",passport:"护照",
foreign_card:"境外实体银行卡",cn_card:"国内 Visa / Mastercard",paypal:"PayPal（其他地区或不确定）",paypal_us:"美区 PayPal",
alipay:"支付宝",wechat:"微信",giffgaff:"giffgaff 英国卡",us_sim:"美国 SIM / eSIM",
hk_sim:"香港手机号",other_sim:"其他海外长期手机号",sms_platform:"接码平台账号"};
const VERIFY = ["对应账号或支持地区长期手机号（仍需核对验证状态）",["ai_account","giffgaff","us_sim","other_sim"]];
// 「还缺」的材料去哪篇看：需求名 → 整理帖编号。键必须和路线里的需求名一字不差（测试会核对），
// 改了需求名而忘了这里，测试会报错，不会悄悄丢链接。没有合适文章的材料（境外实体卡等）不列。
export const GAP_POSTS = {
  "美区 Apple ID": "13",
  "Apple 礼品卡余额": "13",
  [VERIFY[0]]: "25",
  "Google 账号（先确认 Play 区）": "06",
  "Google Play 礼品卡（核对所在地、币种与 Play 区）": "14"
};
const GOOGLE = ["Google 账号（先确认 Play 区）",["google_us","google_hk"]];
export const PLANS = [
{ai:"claude",aiName:"Claude",board:"claude",post:"claude-register-phone-kyc-before-payment",postLabel:"整理帖 01 / 15",title:"美区 App Store 内购（礼品卡余额订阅）",
 needs:[["iPhone / iPad",["iphone"]],["美区 Apple ID",["apple_us"]],["Apple 礼品卡余额",["apple_gift"]],VERIFY],
 cost:"内购价高于网页价，如 Max 网页 $100、iOS 内购约 $125",risk:"先过手机号 / KYC 再买卡；2026-11 月起纯余额无备用付款方式的首订频繁被风控拦截，续费相对顺畅；被封可向 Apple 申请退款（是否获批由商店定）"},
{ai:"claude",aiName:"Claude",board:"gift",post:"claude-pro-apple-gift-card-in-app-purchase",postLabel:"整理帖 15",title:"Google Play 内购（安卓）",
 needs:[["安卓手机",["android"]],GOOGLE,["Google Play 礼品卡（核对所在地、币种与 Play 区）",["play_gift"]],VERIFY],
 cost:"按 Play 内购价扣余额，面额按内购价算、别按网页价",risk:"需在购卡国家或地区兑换，并核对 Play 区和币种；见整理帖 14"},
{ai:"claude",aiName:"Claude",board:"claude",post:"claude-register-phone-kyc-before-payment",postLabel:"整理帖 01",title:"境外实体卡官网网页直付",
 needs:[["境外实体银行卡",["foreign_card"]],VERIFY],
 cost:"官网价、无内购溢价",risk:"被封通常不退款；付款解决不了地区资格，KYC 通过也不等于不会被封"},
{ai:"gpt",aiName:"GPT",board:"gpt",post:"chatgpt-plus-apple-gift-card-top-up",postLabel:"整理帖 03 / 13",title:"美区 Apple 礼品卡内购开 Plus",
 needs:[["iPhone / iPad",["iphone"]],["美区 Apple ID",["apple_us"]],["Apple 礼品卡余额",["apple_gift"]]],
 cost:"Plus $20/月；第三方教程记录 $20 美区卡约 ¥134–136",risk:"区服三一致（商店区 = 卡区 = App 下载区）；余额不可跨区、不可退款，低价黑卡会连坐封 Apple ID"},
{ai:"gpt",aiName:"GPT",board:"gpt",post:"chatgpt-plus-google-play-china-mastercard",postLabel:"整理帖 17",title:"国内 Visa / 万事达套 Google Play 内购",
 needs:[["安卓手机",["android"]],GOOGLE,["国内 Visa / Mastercard",["cn_card"]]],
 cost:"Plus $20/月，Play 内自动续费",risk:"社区有续费成功记录，未验证普遍适用性；先核对地区、账号和结算条件"},
{ai:"gpt",aiName:"GPT",board:"gpt",post:"chatgpt-top-up-methods-compared",postLabel:"整理帖 04",title:"境外实体卡官网直付",
 needs:[["境外实体银行卡",["foreign_card"]]],
 cost:"Plus $20/月，官网价无溢价",risk:"官网订阅退款被拒的反馈在增加；商店内购退款相对顺畅"},
{ai:"gemini",aiName:"Gemini",board:"gemini",post:"gemini-google-play-china-mastercard",postLabel:"整理帖 18",title:"国内万事达 / Visa 套 Google Play 订阅",
 needs:[["安卓手机",["android"]],GOOGLE,["国内 Visa / Mastercard",["cn_card"]]],
 cost:"Plus $4.99 / Pro $19.99（现名 Google AI Pro）",risk:"社区有招行万事达成功案例，样本有限；权益认付款地区不认账号地区，港币支付买到的 Pro 部分功能用不了"},
{ai:"gemini",aiName:"Gemini",board:"gemini",post:"gemini-google-play-region-gift-card",postLabel:"整理帖 06",title:"境外实体卡官网 / Play 直付",
 needs:[GOOGLE,["境外实体银行卡",["foreign_card"]]],
 cost:"Plus $4.99 / Pro $19.99",risk:"付款区与账号 Play 区须一致；改区条件见整理帖 06"},
{ai:"grok",aiName:"Grok",board:"grok",post:"grok-payment-overseas-card-userid",postLabel:"整理帖 09 / 08",title:"境外实体卡官网直付",
 needs:[["境外实体银行卡",["foreign_card"]]],
 cost:"付费四档 $8 / $30 / $100 / $200，官网价无溢价",risk:"开通前核对当地支付选项和税费，遇到拒付不要连续换卡重试"},
{ai:"grok",aiName:"Grok",board:"grok",post:"grok-alipay-payment-availability",postLabel:"整理帖 43",title:"grok.com 网页支付宝选项（官方清单已列）",
 needs:[["支付宝",["alipay"]],["已有对应 AI 账号",["ai_account"]]],
 cost:"Plus $8 / Premium $30 起，标价不含税，首月半价以结账页为准",risk:"官方清单已列 Alipay，但部分国家可用；App 内购与 API 充值不走支付宝。结账页没有就走银行卡，别为此预付第三方"},
{ai:"claude",aiName:"Claude",board:"gift",post:"claude-ban-apple-gift-card-balance-refund",postLabel:"整理帖 50 / 15",title:"美区 App Store 内购（美区 PayPal 付款）",
 needs:[["iPhone / iPad",["iphone"]],["美区 Apple ID",["apple_us"]],["美区 PayPal（请核对账户地区）",["paypal_us"]],VERIFY],
 cost:"内购价高于网页价，如 Max 约 $125、Ultra 约 $250",risk:"先确认 Apple 账户可使用该付款方式。退款以商店审核为准。社区提到的 180 天解绑等待期尚未确认适用于所有账号。"},
{ai:"muse",aiName:"Muse",board:"muse",post:"muse-invite-code-48-hours",postLabel:"整理帖 20 / 10",title:"官方注册订阅（先确认人在开放地区）",
 needs:[["注册账号（海外邮箱 / Google / Apple / 已有账号）",["email_overseas","google_us","google_hk","apple_us","apple_hk_jp","ai_account"]]],
 cost:"Power $20 / Maximum $100，订阅跟随购买平台",risk:"材料筛不出地区资格：大陆仍未开放，港台已开放（2026-12-10 起），以 muse.ai 实时提示为准；邀请码只换新人奖励、注册后 48 小时内在设置兑换，不给使用资格"}
];
export const CAUTIONS = [
{ais:["claude"],aiName:"Claude",board:"claude",post:"claude-register-phone-kyc-before-payment",postLabel:"整理帖 01",title:"第三方代充（支付宝 / 微信付款）",trigger:["alipay","wechat"],
 cost:"价格以结算页为准",risk:"多家明说无质保；登录链接、验证码、sessionKey 谁要都不给，要求交密码的直接拉黑"},
{ais:["gpt"],aiName:"GPT",board:"gpt",post:"chatgpt-shared-account-price-breakdown",postLabel:"整理帖 05",title:"第三方代充到自己账号",trigger:["alipay","wechat"],
 cost:"约 ¥189–218.88/月",risk:"售后很窄：封号无售后、大规模掉会员无售后、退款只退平台余额；不要预付或共享登录凭据"},
{ais:["gemini"],aiName:"Gemini",board:"gemini",post:"gemini-google-play-region-gift-card",postLabel:"整理帖 06 / 07",title:"第三方代充",trigger:["alipay","wechat"],
 cost:"Pro ¥49/月起（活动号），官充与 Plus 档以结算页为准",risk:"低价档多为活动号，可能被成批清退；人工登录可能要求你交出凭据，请勿提供"},
{ais:["gemini"],aiName:"Gemini",board:"gift",post:"google-play-gift-card-gemini-region",postLabel:"整理帖 14 / 18",title:"Google Play 礼品卡自充（已降为备选）",trigger:["play_gift"],
 cost:"Plus $4.99 / Pro $19.99，扣 Play 余额",risk:"须在购卡地所属国家或地区兑换并核对币种，Play 礼品卡余额支付限制多、失败案例集中（「只能在本地使用」报错、不能叠加凑额）；不要在核对兑换和订阅条件之前买卡"},
{ais:["grok"],aiName:"Grok",board:"grok",post:"grok-payment-overseas-card-userid",postLabel:"整理帖 09",title:"第三方自助开通的账号风险",trigger:["alipay","wechat"],
 cost:"约 ¥230 起（以档位与商家报价为准）",risk:"无法核实第三方交付与售后保障，不要提供密码或登录凭据；新版联合订阅可能索取 SSO 凭据，切勿提供"},
{ais:["grok"],aiName:"Grok",board:"grok",post:"grok-card-declined-cooldown-alipay",postLabel:"整理帖 19",title:"国内卡套 Google Play 订阅（结果不稳定）",trigger:["cn_card"],
 cost:"按 Play 内显示档位价",risk:"只有成功个例（农行 Visa），也有 OR-FGEMF-86 等报错个例，结果因账号而异；被拒后冷却 24 小时再试，别连环重试"},
{ais:["claude"],aiName:"Claude",board:"ucard",post:"bybit-card-china-registration-subscription",postLabel:"整理帖 27",title:"Bybit 卡官网直付订阅（官方返还名单含 Claude Pro）",trigger:["bybit_card"],
 cost:"Claude Pro 官网价；100% 积分返还限 VIP/Tier3+，普通用户按无返还算",risk:"Bybit 官方条款排除大陆、卡随时可能被停，不建议预存或绑定年付；卡能付不等于 Claude 账号不会被封，先过手机号/KYC 再付款"},
{ais:["gpt"],aiName:"GPT",board:"ucard",post:"bybit-card-china-registration-subscription",postLabel:"整理帖 27",title:"Bybit 卡官网直付开 Plus（官方返还名单含 ChatGPT Plus）",trigger:["bybit_card"],
 cost:"Plus $20/月；加密资产出资约 0.9% 兑换费，100% 积分返还限 VIP/Tier3+",risk:"须在 OpenAI 官网直付才计返还（App 内购不计）；OpenAI API 充值有实测失败，别混为一谈；官方排除大陆，停卡风险自担"},
{ais:["claude"],aiName:"Claude",board:"ucard",post:"bitget-card-wallet-card-status",postLabel:"整理帖 28",title:"Bitget Wallet 存量卡官网绑卡（风险提示）",trigger:["bitget_wallet_card"],
 cost:"Claude Pro 官网价，另有 0.05%–0.2% 兑换费；资产返现 2%–3%",risk:"大陆新户已暂停、存量卡政策变过一次，重要订阅别只绑这一张；Claude 侧无稳定成功回报汇总，不建议用来承担长期订阅"},
{ais:["gpt"],aiName:"GPT",board:"ucard",post:"bitget-card-wallet-card-status",postLabel:"整理帖 28",title:"Bitget Wallet 存量卡官网绑卡开 Plus",trigger:["bitget_wallet_card"],
 cost:"Plus $20/月，另有 0.05%–0.2% 兑换费；资产返现 2%–3%",risk:"存量卡可继续用，但发卡行政策已变过（Fiat24 暂停大陆新户），避免预充值；新美国卡为企业采购卡机制，消费者保护弱、余额小额"},
{ais:["claude"],aiName:"Claude",board:"ucard",post:"u-card-comparison-gate-okx-binance-redotpay",postLabel:"整理帖 34",title:"Gate 蓝卡官网绑卡订阅（风险提示）",trigger:["gate_card"],
 cost:"Claude Pro 官网价；兑换费约 0.9%、非美元外汇约 1%，返现 1% 起（上限 $5）",risk:"用户协议仍把大陆列为受限、卡有被停用风险，不建议预存或绑定年付；订阅类支付官方页面未明示，不建议预付"},
{ais:["gpt"],aiName:"GPT",board:"ucard",post:"u-card-comparison-gate-okx-binance-redotpay",postLabel:"整理帖 34",title:"Gate 蓝卡官网直付开 Plus（风险提示）",trigger:["gate_card"],
 cost:"Plus $20/月；兑换费约 0.9%，返现 1% 起",risk:"条款存在地区限制，可能停卡；Stripe 预付 BIN 拒付先自查卡类型与账单地址，别连环重试"},
{ais:["claude","gpt","gemini","grok"],aiName:"U卡 · 通用",board:"ucard",post:"virtual-card-shutdown-list-yeka-onekey-dupay",postLabel:"整理帖 11 / 21 / 34",trigger:["ucard"],
 title:"用其他 U卡绑卡订阅：留意停服与余额风险",
 why:"你已有其他 U卡（非 Bybit / Bitget Wallet / Gate），但它在本站的定位是降级方案",
 cost:"开卡 / 入金 / 汇兑费用各平台不同，下单前逐项看费率表",risk:"野卡、OneKey、Dupay、NobePay 已停服；小平台成功率多为商家自述，Grok 成功率缺少独立验证；还有关户与盗刷连扣的社区反馈。避免预存大额资金。Bybit/Bitget/Gate 的单独口径见整理帖 27/28/34；OKX、Binance、Plasma One、Kast、ether.fi、Avici 大陆新户均不可开，别为开卡填假居住地"},
{ais:["claude","gpt","gemini","grok"],aiName:"U卡 · 开卡材料",board:"ucard",post:"u-card-comparison-gate-okx-binance-redotpay",postLabel:"整理帖 34",trigger:["passport"],
 title:"有护照不等于 U 卡随便开：多数核心卡卡在居住地与地址证明",
 why:"你有护照，这是 Bybit/Bitget 等卡的常见 KYC 材料，但不是全部",
 cost:"开卡本身多为免费，贵的是地址证明与停卡损失",risk:"OKX、Binance、Plasma One、Kast、ether.fi、Avici 官方均排除大陆新户；Bybit/Gate 属条款受限但社群有回报。填假居住地是关户理由，反复 KYC 还可能被 Sumsub 标记连带其他卡"},
{ais:["claude","gpt"],aiName:"手机卡",board:"sim",post:"overseas-sim-giffgaff-tello-hong-kong-card",postLabel:"整理帖 25",trigger:["hk_sim"],
 title:"香港手机号过不了 Claude / GPT 验证",
 why:"你有香港手机号，但 +852 不在 Claude / GPT 支持地区",
 cost:"港卡保号约 HK$10–15/年，便宜但不对口",risk:"先查平台的地区与验证要求，持有号码不代表有使用资格，别被「保号只要十几块」带偏"},
{ais:["claude","gpt"],aiName:"手机卡",board:"sim",post:"sms-activation-platform-herosms-risks",postLabel:"整理帖 23 / 24",trigger:["sms_platform"],
 title:"接码平台的号码可能被回收，无法用于找回账号",
 why:"一次性号码可能无法通过验证或用于找回账号",
 cost:"HeroSMS 美国号 $0.165 起（2026-11-16 核价），警惕预存余额损失",risk:"一次性号约 20 分钟窗口、超时回池；Claude / OpenAI 绑定号码不能自己换，后续二次验证基本无解；收不到码是常态，平台关停后余额难退"},
{ais:["claude","gpt","gemini","grok","muse"],aiName:"手机卡",board:"sim",post:"giffgaff-roaming-crackdown-keep-number",postLabel:"整理帖 26",trigger:["giffgaff"],
 title:"giffgaff 能用但要防清退：重要账号别只绑它一个",
 why:"你有 giffgaff，英区号段可用于 Claude 等验证",
 cost:"首充 £10 后每 6 个月至少用一次保号（发短信约 30p）",risk:"官方已停寄大陆，2026 年两波集中清退长期漫游号码，号码可能保不住；收到清退邮件先申请 PAC 码保号、换绑账号，再走投诉退余额；务必关数据漫游（约 20p/MB）"},
{ais:["claude","gpt"],aiName:"礼品卡",board:"gift",post:"apple-gift-card-us-region-redeem",postLabel:"整理帖 13 / 22",trigger:["apple_hk_jp"],
 title:"港区 / 日区 Apple ID 充不了美区礼品卡",
 why:"你有港区 / 日区 Apple ID，但本站内购路线用的是美区 ID + 美区卡",
 cost:"美区 $20 卡约 ¥134–136，需另备美区 Apple ID",risk:"区服三一致是铁律：商店区、礼品卡区、App 下载区不一致，余额充不进去且不可跨区退款"},
{ais:["gemini"],aiName:"Gemini",board:"gemini",post:"gemini-top-up-price-activity-vs-official",postLabel:"整理帖 07 / 18",trigger:["google_hk"],
 title:"港区 Google 账号订 Gemini：先确认付款币种与权益",
 why:"你有港区 Google 账号，Play 区决定能在哪区订阅",
 cost:"Pro $19.99 档，港币支付的权益与美区不同",risk:"社区反馈港币支付买到的 Pro 部分功能用不了、退款经历被拒后人工申诉；权益认付款地区，改区须核对所在地和当地支付方式，改区条件见整理帖 06"},
{ais:["grok"],aiName:"Grok",board:"grok",post:"grok-x-subscription-pricing-plans",postLabel:"整理帖 08",trigger:["paypal","paypal_us"],
 title:"PayPal 是否可用需查看结账页",
 why:"你勾选了 PayPal，需核对实际结账选项",
 cost:"—",risk:"官方支付方式清单未列 PayPal，以你结账页为准；结账页没有就别在 PayPal 上耗时间，更不要为此预付第三方"},
{ais:["gpt"],aiName:"GPT",board:"gpt",post:"chatgpt-shared-account-price-breakdown",postLabel:"整理帖 05",trigger:["alipay","wechat"],
 title:"共享号 / 拼车 / 镜像便宜，但不建议使用",
 why:"你勾选了支付宝或微信，市场上共享号 ¥29/月起、拼车 ¥69.88、镜像 ¥28.88",
 cost:"¥28.88–69.88/月",risk:"聊天可能互见、额度无保证、封号通常仅售后 1 次；重要对话不要放共享号；「Plus 年付代充」是第三方包装，官方无消费者年付"},
{ais:["muse"],aiName:"Muse",board:"muse",post:"muse-registration-meta-account-regions",postLabel:"整理帖 10 / 20",trigger:["__always"],
 title:"卖 Muse 邀请码 / 代开通的，先按骗局处理",
 why:"本站没有核实可信的 Muse 代充或合租方案",
 cost:"邀请码本身是免费互助奖励，不该付费买",risk:"邀请码不给使用资格、地区不对填什么码都没用；不要为「代开通」交出 Meta 账号密码或验证码"}
];


// 板块目录与文章地址；生成脚本和首页脚本共用，保证筛选结果、搜索结果与静态页一致。
export const BOARD_PATHS = {claude:"claude",gpt:"gpt",gemini:"gemini",grok:"grok",muse:"muse",ucard:"u-card",gift:"gift-card",sim:"sim-card"};
export const boardPath = board => `/${BOARD_PATHS[board]}/`;
export const postPath = (board, id) => boardPath(board) + id + "/";

export function matchPlans(ais, have, confirmedFor = "") {
  const selected = new Set(have);
  const groups = { confirmed: [], pending: [], missing: [], risks: [] };
  if (!ais.length && !have.length) return groups;

  for (const plan of PLANS) {
    if (ais.length && !ais.includes(plan.ai)) continue;
    const matched = [], missing = [];
    for (const [label, alternatives] of plan.needs) {
      const hits = alternatives.filter(key => selected.has(key));
      if (hits.length) matched.push(hits.map(key => LABELS[key]).join(" / "));
      else missing.push(label);
    }
    const item = { plan, matched, missing };
    if (missing.length) {
      groups.missing.push(item);
    } else if (!plan.unverified && ais.length === 1 && confirmedFor === plan.ai) {
      groups.confirmed.push(item);
    } else {
      groups.pending.push(item);
    }
  }

  groups.missing.sort((a, b) => a.missing.length - b.missing.length || b.matched.length - a.matched.length);
  // 各平台独立保底，避免某个平台只差一项时挤掉其他平台的全部路线。
  const near = groups.missing.filter(item => item.missing.length === 1);
  const covered = new Set([...groups.confirmed, ...groups.pending, ...near].map(item => item.plan.ai));
  const fallback = [];
  for (const item of groups.missing) {
    if (covered.has(item.plan.ai)) continue;
    fallback.push(item);
    if (ais.length !== 1) covered.add(item.plan.ai);
  }
  groups.missing = near.concat(ais.length === 1 ? fallback.slice(0, 3) : fallback);
  // 用上了已勾材料的路线排前面（稳定排序，组内保持原顺序）。只勾「国内 Visa / Mastercard」时，
  // 原来排第一的是只差「境外实体银行卡」、和你的材料无关的路线，真正用上这张卡的路线排到了第四。
  groups.missing.sort((a, b) => Number(b.matched.length > 0) - Number(a.matched.length > 0));

  for (const plan of CAUTIONS) {
    if (ais.length && !plan.ais.some(ai => ais.includes(ai))) continue;
    if (plan.trigger.some(key => key === "__always" ? ais.includes("muse") : selected.has(key))) {
      groups.risks.push({ plan });
    }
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

// 同一报错的常见说法。只扩展完整关键词，保留未知错误码和附加条件。
const SYNONYMS = [
  ["收不到码", "收不到验证码", "验证码收不到", "手机收不到验证码", "短信收不到", "收不到短信", "收不到验证短信", "收不到短信验证码"],
  ["银行卡被拒", "银行卡被拒绝", "绑卡被拒", "发卡行拒绝", "卡被拒", "拒付", "card_declined"],
  ["付款失败", "支付失败", "绑卡失败", "扣款失败"],
  ["注册失败", "注册报错", "注册成功与失败", "注册错误"],
  ["封号", "被封", "封禁"]
];

export function searchArticles(posts, query) {
  const text = query.normalize("NFKC").toLowerCase().trim().replace(/[?!.。]+$/u, "");
  const words = text.replace(/\b(?:your\s+)?card\s+(?:was\s+)?declined\b/g, "card_declined")
    .replace(/(?:[您你]的)?银行卡被拒绝了?/g, "银行卡被拒")
    .replace(/(\p{Script=Han})(?=chatgpt|claude|gemini|grok|muse|codex|gpt)/gu, "$1 ")
    .replace(/(chatgpt|claude|gemini|grok|muse|codex|gpt)(?=\p{Script=Han})/gu, "$1 ")
    .replace(/(^|\s)(?:如何|怎么|怎样|请问)\s*/g, "$1")
    .split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  // 「开通」放宽到订阅、充值，但只有标题里写着「开通」才加分：否则标题带「订阅」的被封、续费类文章
  // 会排到注册付款前面（「怎么开通 Claude」第一条曾是被封申诉）。
  const terms = words.map(word => word === "开通" ? ["开通", "订阅", "充值"] :
    SYNONYMS.find(group => group.includes(word)) || [word]);
  const ranked = terms.map((group, i) => words[i] === "开通" ? ["开通"] : group);
  const matches = [];
  for (const post of posts) {
    if (!terms.every(group => group.some(term => post.text.includes(term)))) continue;
    const title = post.title.toLowerCase();
    const exact = words.filter(word => title.includes(word)).length;
    const related = ranked.filter(group => group.some(term => title.includes(term))).length;
    // 完整短语优先，其次看标题覆盖了多少个查询条件，同分保留站内顺序。
    matches.push({post, phrase: Number(title.includes(text)), related, exact});
  }
  return matches.sort((a, b) => b.phrase - a.phrase || b.related - a.related || b.exact - a.exact)
    .map(item => item.post);
}
