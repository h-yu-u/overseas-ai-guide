import test from "node:test";
import "./finder-decision.test.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { PLANS, CAUTIONS, LABELS, RULES, BOARD_PATHS, GAP_POSTS, REGIONS, boardPath, findArticles, matchPlans, planGuides, searchArticles, selectionURL, materialTags, MATERIAL_TERMS } from "../src/finder.mjs";
import { TEMPLATES, checkSections, parseContent } from "../scripts/lib/content.mjs";
import { readSource } from "../scripts/lib/guide-files.mjs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
// src/index.html 和 src/guides/ 是正文来源；public/ 里的页面由 scripts/sync.mjs 生成。
const source = readSource();
const home = read("public/index.html");
const homeScript = read("src/home.mjs");
const index = JSON.parse(read("public/search.json"));
const pages = [...read("public/sitemap.xml").matchAll(/<loc>https:\/\/useoverseas.com(\/[^<]*)<\/loc>/g)]
  .map(match => match[1]);
const file = path => "public" + (path === "/404.html" ? path : path + "index.html");
// 站内链接只能指向站点地图里的页面，或页脚的 RSS 订阅地址。
const linkable = path => pages.includes(path) || path === "/feed.xml";
const articles = [...source.matchAll(/<article class="mini" id="([^"]+)" data-post="post-(\d+)"(.*?)<\/article>/gs)];

test("未勾选时不推送路线，只选 Claude 时按真实缺口展示", () => {
  assert(Object.values(matchPlans([], [])).every(items => !items.length));
  const {missing, pending, confirmed} = matchPlans(["claude"], []);
  assert(missing.length && missing.every(item => item.missing.length >= 2 && !item.matched.length));
  assert(!pending.length && !confirmed.length);
  // 勾了海外手机号后，Claude 各路线都用上了它，剩下的缺口随之减少。
  const withPhone = matchPlans(["claude"], ["overseas_phone"]).missing;
  assert(withPhone.length && withPhone.some(item => item.matched.includes("海外手机号")));
  assert(withPhone.every(item => item.missing.length <= 2));
});

test("材料齐全、账号资格与风险提示相互独立", () => {
  const all = Object.keys(LABELS);
  for (const ai of ["claude","gpt","gemini","grok","muse"]) {
    const result = matchPlans([ai], all);
    assert(result.pending.length && !result.confirmed.length);
    const checked = matchPlans([ai], all, ai);
    assert.deepEqual(checked.confirmed, result.pending.filter(item => !item.plan.unverified));
    assert.deepEqual(checked.pending, result.pending.filter(item => item.plan.unverified));
    assert.deepEqual(checked.risks, result.risks);
    assert(checked.risks.every(item => item.plan.ais.includes(ai)));
  }
  assert(!matchPlans(["claude","gpt"], all, "claude").confirmed.length);
  assert(!matchPlans(["gpt"], all, "claude").confirmed.length);
  assert(!PLANS.some(p => /代充|共享|第三方|拼车/.test(p.title) || p.board === "ucard"));
  // 风险提示不影响路线匹配：U 卡风险卡出现时，官网直付路线仍按材料匹配展示。
  const gpt = matchPlans(["gpt"], ["ucard"], "gpt");
  assert(gpt.confirmed.some(i => i.plan.title.includes("官网")) && gpt.risks.some(i => i.plan.title.includes("U 卡")));
  // Claude 例外：指南 01 写着别用 U 卡付款，筛选就不能把它算成材料匹配，要进「不推荐」。
  for (const have of [["ucard", "overseas_phone"], ["ucard", "google_pay", "overseas_phone"]]) {
    const claude = matchPlans(["claude"], have, "claude");
    assert(![...claude.confirmed, ...claude.pending].some(i => i.plan.title.includes("官网")), have.join("+"));
    assert(claude.risks.some(i => i.plan.title.includes("U 卡付 Claude") && i.plan.postLabel.includes("01")), have.join("+"));
  }
  assert(matchPlans(["claude"], ["overseas_card", "overseas_phone"], "claude").confirmed.some(i => i.plan.title.includes("官网")));
  assert.doesNotMatch(home + homeScript, /无，按帖子步骤走即可|不需要额外材料|现在就能走/);
});

test("只认 12 个新材料键，已移除的旧键不会命中任何路线或提示", () => {
  assert.deepEqual(Object.keys(LABELS), ["apple_id", "google_account", "apple_pay", "google_pay", "paypal",
    "apple_gift", "overseas_card", "ucard", "cn_card", "overseas_phone", "cn_phone", "passport"]);
  const old = ["iphone", "android", "apple_us", "apple_hk_jp", "google_us", "google_hk", "email_overseas", "ai_account",
    "alipay", "wechat", "alipay_wechat", "foreign_card", "paypal_us", "play_gift", "bybit_card", "bitget_wallet_card",
    "gate_card", "giffgaff", "us_sim", "hk_sim", "other_sim", "sms_platform"];
  for (const ai of [[], ["claude"], ["gpt"], ["grok"]]) {
    assert.equal(JSON.stringify(matchPlans(ai, old)), JSON.stringify(matchPlans(ai, [])), ai.join(","));
  }
});

test("只选平台时每家都有方案，其他平台材料齐全也不会挤掉已选平台", () => {
  const platforms = [...new Set(PLANS.map(plan => plan.ai))];
  for (let mask = 1; mask < 2 ** platforms.length; mask++) {
    const selected = platforms.filter((_, i) => mask & (1 << i));
    for (const have of [[], ["overseas_card"], ["apple_id", "apple_gift"]]) {
      const {pending, missing} = matchPlans(selected, have);
      const shown = [...pending, ...missing].map(item => item.plan.ai);
      assert.deepEqual(new Set(shown), new Set(selected), selected.join(","));
    }
  }
  const {missing} = matchPlans(["claude", "gpt"], []);
  assert.deepEqual(missing.map(item => [item.plan.ai, item.missing.length]), [["gpt", 1], ["claude", 2]]);
  const all = matchPlans([], ["overseas_card"]);
  assert.deepEqual(new Set([...all.pending, ...all.missing].map(item => item.plan.ai)), new Set(platforms));
});

test("PayPal / Apple Pay 只是支付通道，要搭配银行卡类型才算 App Store 内购的付款来源", () => {
  const base = ["apple_id", "overseas_phone"];
  const store = item => item.plan.title.includes("App Store 内购");
  for (const confirmed of ["", "claude"]) {
    const group = confirmed ? "confirmed" : "pending";
    for (const wallet of ["paypal", "apple_pay"]) {
      const alone = matchPlans(["claude"], [...base, wallet], confirmed);
      assert(![...alone.pending, ...alone.confirmed].some(store), wallet);
      assert(alone.missing.some(store), wallet);
      // 国内卡不算 Apple 账户的直接付款来源（应先买礼品卡）；Apple Pay 只认海外实体卡，PayPal 认海外实体卡或 U 卡。
      const ok = wallet === "apple_pay" ? ["overseas_card"] : ["overseas_card", "ucard"];
      for (const card of ["overseas_card", "ucard", "cn_card"]) {
        const combo = matchPlans(["claude"], [...base, wallet, card], confirmed);
        if (ok.includes(card)) assert(combo[group].some(store), wallet + "+" + card);
        else {
          assert(![...combo.pending, ...combo.confirmed].some(store), wallet + "+" + card);
          assert(combo.missing.some(store), wallet + "+" + card);
        }
      }
    }
    assert(matchPlans(["claude"], [...base, "apple_gift"], confirmed)[group].some(store));
  }
  assert(matchPlans(["grok"], ["paypal"]).risks.some(item => item.plan.title.includes("PayPal")));
});

test("清空地址参数保留路径、其他参数与锚点，分享不写入资格", () => {
  for (const suffix of ["", "#boards", "#gpt"]) {
    const base = "https://example.org/guide/?lang=zh" + suffix;
    const saved = selectionURL(base, ["claude","gpt"], ["apple_pay","apple_id"]);
    assert.equal(new URL(saved).searchParams.get("have"), "apple_pay,apple_id");
    assert.equal(selectionURL(saved, [], []), base);
  }
  assert.equal(selectionURL("https://example.org/?ai=gpt&have=apple_id", [], []), "https://example.org/");
});

test("每个材料都有匹配用途，所有筛选目标都属于对应主题", () => {
  const values = [...home.matchAll(/name="have" value="([^"]+)"/g)].map(m => m[1]);
  const triggerKeys = trigger => [...(trigger.all || []), ...(trigger.any || []), ...(trigger.none || [])];
  const used = [...PLANS.flatMap(p => p.needs.flatMap(([, keys]) => keys.flat())),
    ...CAUTIONS.flatMap(p => triggerKeys(p.trigger))];
  assert.deepEqual(new Set(values), new Set(used));
  assert.deepEqual(new Set(values), new Set(Object.keys(LABELS)));
  for (const plan of CAUTIONS) {
    const panel = source.split('id="panel-' + plan.board + '"')[1].split("</section>")[0];
    assert(panel.includes('id="' + plan.post + '"'), plan.post);
  }
});

test("报错全文搜索不区分大小写，多个关键词须全部命中", () => {
  assert.equal(searchArticles(index, "  PLUS   insufficient_QUOTA ")[0].id, "chatgpt-plus-api-insufficient-quota");
  assert.deepEqual(searchArticles(index, " "), []);
  assert.deepEqual(searchArticles(index, "不存在的报错000000"), []);
});

test("缺几项相同时用上已勾材料的路线排前面，缺口链到相关文章", () => {
  // 只勾国内卡：用上这张卡的 Google Play 路线（ChatGPT）排在前面，而不是只差海外卡的官网路线。
  assert.equal(matchPlans([], ["cn_card"]).missing[0].plan.ai, "gpt");
  assert(matchPlans([], ["cn_card"]).missing[0].matched.includes("国内 Visa / Mastercard"));
  for (const [ais, have] of [[[], ["cn_card"]], [[], ["apple_id"]], [["claude", "gpt"], ["cn_card"]],
    [["gemini"], ["cn_card"]], [[], ["google_account", "google_pay"]], [["claude"], ["overseas_phone"]]]) {
    const items = matchPlans(ais, have).missing;
    // 排序键：生态信号 > 缺几项 > 是否用上已勾材料。
    const key = item => [Number(!item.ecoFirst), item.missing.length, Number(!item.matched.length)];
    for (let i = 1; i < items.length; i++) {
      const [a, b] = [key(items[i - 1]), key(items[i])];
      const cmp = a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
      assert(cmp <= 0, JSON.stringify([ais, have, i]));
    }
  }
  // 搜索索引没到时先给出加载提示。
  assert.match(homeScript, /if \(!indexData\) hits\.textContent = "正在加载搜索…";\s*let index;\s*try \{\s*index = await loadIndex\(\)/);
});

// 用词与日期说明的约定见 docs/writing/README.md 第 4 节。
test("日期说明统一为「核对日期 · 资料截至」，正文用词统一，评论反馈不重复小标题", () => {
  const internal = /案例拆条|核心实体审计|算账拆条|核至|核价|核实|复核|核查|反馈至/;
  for (const post of index) {
    const html = read(file(post.path));
    const meta = html.match(/<p class="byline"><span>指南 \d+<\/span><span>(.*?)<\/span>/)[1];
    assert.match(meta, /^<time datetime="(\d{4}-\d{2}-\d{2})">\1<\/time> 核对(?: · [^·<]+)*$/, `${post.path} 日期说明：${meta}`);
    assert.doesNotMatch(meta, internal, post.path);
    const article = html.split('<article class="post"')[1].split('<section class="sources"')[0].replace(/<[^>]+>/g, "");
    assert.doesNotMatch(article, /U 卡/, `${post.path} 写成「U卡」`);
    assert.doesNotMatch(article, /(?<![A-Za-z.])\d+(?:\.\d+)?U(?![A-Za-z0-9])/, `${post.path} 金额写全「USDT」`);
    assert.doesNotMatch(article, /(?<![A-Za-z])GPT(?![-A-Za-z0-9（(])/, `${post.path} 产品名写「ChatGPT」`);
    assert.doesNotMatch(article, /Visa\/Master(?!card)/, `${post.path} 写全「Mastercard」`);
    assert.doesNotMatch(article, /反馈显示（/, `${post.path} 评论反馈不要以「评论反馈显示（…）：」开头，来源放段尾`);
  }
});

test("文章类型模板：小标题按顺序检查，按类型写的文章有「写给」、表格带列名", () => {
  // 模板检查本身：必需小标题缺失、顺序颠倒、表外小标题都要报错，可选小标题可省略。
  assert.equal(checkSections("fix", ["先看是哪种失败", "按顺序排查", "别做这些", "还是不行"]), "");
  assert.match(checkSections("fix", ["先看是哪种失败", "别做这些", "还是不行"]), /按顺序排查/);
  assert.match(checkSections("fix", ["按顺序排查", "先看是哪种失败", "别做这些", "还是不行"]), /先看是哪种失败/);
  assert.match(checkSections("fix", ["先看是哪种失败", "按顺序排查", "别做这些", "还是不行", "适合谁"]), /不在/);
  assert.equal(checkSections("howto", ["开始前确认", "步骤", "别做这些"]), "");
  assert.equal(checkSections("compare", ["三种号码对比", "怎么选", "各自的坑"]), "");
  assert.equal(checkSections("price", ["各卡对比", "容易混的地方", "价格以哪里为准"]), "");
  assert.match(checkSections("price", ["各档说明", "容易混的地方", "价格以哪里为准"]), /对比/);
  assert.match(checkSections("nope", []), /未知/);
  for (const [type, {doc}] of Object.entries(TEMPLATES)) assert(read(doc).includes("## 正文结构"), `${type} 的文档 ${doc}`);

  const typed = [...source.matchAll(/<article class="mini" id="([\w-]+)" data-post="post-(\d+)"[^>]* data-type="(\w+)"/g)];
  assert.equal(typed.length, articles.length, "每篇文章都要写 data-type");
  for (const [, id, n, type] of typed) {
    const html = read(file(index.find(p => p.n === n).path));
    const article = html.split('<article class="post"')[1].split('<section class="sources"')[0];
    const headings = [...article.matchAll(/<h2(?: id="next-step")?>(.*?)<\/h2>/g)].map(m => m[1]).filter(h => h !== "评论反馈");
    if (type !== "howto") {
      assert.match(article, /href="#next-step"/, id);
      assert.equal(article.match(/<h2 id="next-step">/g)?.length, 1, id);
      assert(article.indexOf('href="#next-step"') < article.indexOf('id="next-step"'), id);
    }
    assert.equal(checkSections(type, headings), "", `指南 ${n}`);
    assert.match(article, /<p class="for-whom"><b>写给：<\/b>/, `指南 ${n}`);
    assert.doesNotMatch(article, /<h2>适合谁<\/h2>/, `指南 ${n}`);
    for (const table of article.match(/<table>[\s\S]*?<\/table>/g) || []) {
      assert(/^<table>/.test(table) && article.includes(`<div class="tbl">${table}`), `指南 ${n} 表格要包在 .tbl 里`);
      assert.doesNotMatch(table.replace(/<thead>[\s\S]*?<\/thead>/, ""), /<td>/, `指南 ${n} 每个单元格都要有列名`);
    }
  }
});

test("材料筛选按类别分行，选项不重不漏，没勾选时不占结果区", () => {
  const finder = home.match(/<section class="finder" id="finder"[\s\S]*?<\/section>/)[0];
  const values = [...finder.matchAll(/<input type="checkbox" name="(ai|have)" value="([^"]+)"/g)];
  assert.equal(new Set(values.map(m => m[2])).size, values.length, "选项重复");
  assert.deepEqual(values.filter(m => m[1] === "ai").map(m => m[2]).sort(), [...new Set(PLANS.map(plan => plan.ai))].sort());
  // 路线、风险提示用到的材料都要能勾到；页面上的材料也都要有名称。
  const have = new Set(values.filter(m => m[1] === "have").map(m => m[2]));
  for (const key of PLANS.flatMap(plan => plan.needs.flatMap(([, keys]) => keys.flat()))) assert(have.has(key), `筛选里没有材料 ${key}`);
  for (const key of have) assert(LABELS[key], `材料 ${key} 没有名称`);
  // 除平台外，每一类都有手机上用的展开按钮，且指向自己的选项。
  const rows = finder.split('<div class="material-row ').slice(1);
  assert.equal(rows.length, 5);
  assert.deepEqual(rows.map(row => row.match(/^row-(\w+)/)[1]), ["ai", "account", "channel", "card", "phone"]);
  assert.equal(have.size, 12);
  assert.doesNotMatch(finder, /legacy-note/);
  assert.doesNotMatch(home + homeScript, /legacy-note|alipay_wechat/);
  for (const row of rows) {
    const id = row.match(/^row-(\w+)/)[1];
    assert(row.includes(`id="items-${id}"`) && row.includes(`aria-labelledby="label-${id}"`), id);
    assert.equal(row.includes(`class="material-toggle" aria-expanded="false" aria-controls="items-${id}"`), id !== "ai", id);
  }
  for (const part of ['class="result-strip" hidden', 'id="finder-side" hidden', 'id="finder-clear" hidden']) assert(finder.includes(part), part);
  assert.match(finder, /<button type="button" id="finder-example"/);
});

test("悬停样式只给鼠标设备，勾选选项只变色", () => {
  const css = read("public/assets/site.css").replace(/\/\*[\s\S]*?\*\//g, "");
  // 去掉 @media (hover:hover) 块之后，不应再有 :hover，否则手机点按后会残留悬停态。
  let rest = "";
  for (let i = 0; i < css.length;) {
    const start = css.indexOf("@media (hover:hover){", i);
    if (start < 0) { rest += css.slice(i); break; }
    rest += css.slice(i, start);
    let depth = 0, j = css.indexOf("{", start);
    do { depth += css[j] === "{" ? 1 : css[j] === "}" ? -1 : 0; j++; } while (depth);
    i = j;
  }
  assert.doesNotMatch(rest, /:hover/, "悬停样式要写在 @media (hover:hover) 里");
  // 字重、内边距、边框粗细一变，按钮宽度就会跳；对号也不要。
  for (const [, selector, body] of rest.matchAll(/([^{}]*\.chip[^{}]*(?:\.on|:checked)[^{}]*)\{([^{}]*)\}/g)) {
    assert.doesNotMatch(selector, /::before|::after/, selector);
    for (const name of body.split(";").map(rule => rule.split(":")[0].trim()).filter(Boolean)) {
      assert(["background", "border-color", "color"].includes(name), `${selector.trim()} 勾选时改了 ${name}`);
    }
  }
});

test("文章有多个来源时逐条列出，不再首尾相连", () => {
  let lists = 0;
  for (const post of index) {
    const sources = read(file(post.path)).split('<section class="sources"')[1].split("</section>")[0];
    assert.doesNotMatch(sources, /<\/a><a\b/, post.path);
    const list = sources.match(/<ul class="src-list">(.*?)<\/ul>/);
    if (!list) continue;
    lists++;
    const items = list[1].match(/<li><a\b[^>]*>.*?<\/a><\/li>/g);
    assert.equal(items.join(""), list[1], post.path);
    assert(items.length >= 2 && sources.includes(`· ${items.length} 个</span>`), post.path);
  }
  assert(lists >= 30, `多来源文章只有 ${lists} 篇`);
});

test("中文问句、换序与拒付报错能找到专文，完整错误码和其他条件不能丢", () => {
  for (const [n, queries] of [
    ["24", ["收不到码", "验证码收不到", "收不到验证码", "手机收不到验证码", "收不到短信"]],
    ["38", ["Claude 付款失败", "Claude 绑卡失败", "Claude支付失败", "银行卡被拒", "Your card was declined."]],
    ["37", ["Claude 注册失败"]], ["16", ["Claude 封号"]],
    ["03", ["如何开通 ChatGPT Plus？", "如何开通ChatGPT Plus", "ChatGPT Plus"]], ["04", ["ChatGPT 怎么充值"]],
    ["01", ["怎么开通claude", "如何开通 Claude"]], ["06", ["开通 Gemini"]],
    ["40", ["insufficient_quota", "429", "api 余额不足"]], ["42", ["Gemini 家庭组"]],
    ["53", ["not eligible", "Antigravity 登录", "反重力 登录不上"]], ["54", ["Antigravity 403", "antigravity 封号"]],
    ["55", ["Agent terminated", "MODEL_CAPACITY_EXHAUSTED"]], ["56", ["Antigravity 额度", "反重力 额度"]]
  ]) {
    for (const q of queries) assert.equal(searchArticles(index, q)[0]?.n, n, q);
  }
  for (const q of ["?", "如何", "收不到码 不存在的报错000000", "insufficient_quota_extra"]) {
    assert.deepEqual(searchArticles(index, q), [], q);
  }
});

test("每张卡的全部指南编号都能独立跳转，每个平台都有官方核对入口", () => {
  const links = JSON.parse(home.match(/<script type="application\/json" id="finder-posts">(.+?)<\/script>/)[1]);
  for (const plan of [...PLANS, ...CAUTIONS]) {
    const numbers = plan.guides ? planGuides(plan) : plan.postLabel.match(/\d+/g);
    if (!plan.guides) assert.equal(index.find(p => p.id === plan.post).n, numbers[0]);
    for (const n of numbers) {
      assert.equal(links[n].path, index.find(p => p.n === n).path);
      assert(links[n].title);
    }
  }
  for (const ai of new Set(PLANS.map(plan => plan.ai))) {
    assert(home.includes('<a data-ai="' + ai + '" href="https://'), ai);
  }
});

test("文章与主题按平台预选，正文引用逐个链接，社区等待期保留证据边界", () => {
  const platforms = new Set(PLANS.map(plan => plan.ai));
  const names = {claude:/claude/i, gpt:/chatgpt|gpt|codex/i, gemini:/gemini/i, grok:/grok/i, muse:/muse/i};
  for (const path of pages.filter(path => path !== "/")) {
    const board = path.split("/")[1];
    const short = index.some(p => p.path === path) && read(file(path)).match(/<title>(.*?)｜/)[1];
    const mentioned = short ? Object.keys(names).filter(ai => names[ai].test(short)) : [];
    const ai = platforms.has(board) ? board : mentioned.length === 1 ? mentioned[0] : "";
    const query = ai ? "?ai=" + ai : "";
    const main = read(file(path)).match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
    assert(main.includes('href="/' + query + '#finder"'), path);
    assert.doesNotMatch(main, /<a\b[^>]*>(?:(?!<\/a>)[\s\S])*?<a\b/, path);
    for (const [, url, n] of main.matchAll(/<a href="([^"]+)" aria-label="指南 (\d+) · /g)) {
      assert.equal(url, index.find(p => p.n === n).path);
    }
  }
  const article = n => read(file(index.find(p => p.n === n).path));
  assert.match(article("29"), /指南 <a [^>]+>01<\/a>\/<a [^>]+>02<\/a>\/<a [^>]+>16<\/a>/);
  assert.match(article("12"), /指南 <a [^>]+>27<\/a>、<a [^>]+>28<\/a>/);
  // 礼品卡主题讲 Claude 的文章预选 Claude；完整标题顺带提到 Claude 的手机卡对比文不预选。
  assert.match(article("50"), /<a href="\/\?ai=claude#finder" class="finder-link">按我的材料查 Claude 开通条件 →<\/a>/);
  assert.match(article("25"), /<a href="\/#finder" class="finder-link">按已有材料比较开通方案 →<\/a>/);
  const refund = article("50");
  assert.doesNotMatch(refund.match(/<h1.*?<\/h1>/)[0], /180 天/);
  assert.match(refund, /社区汇总 · 存疑/);
  assert.match(refund, /官方说明 · 有效/);
  assert.match(refund, /社区提到的 180 天解绑等待期尚未得到官方确认/);
  // 原「美区 PayPal」路线已并入海外 App Store 内购路线，180 天解绑等待期的存疑说明跟着保留在那里。
  assert.match(PLANS.find(plan => plan.ai === "claude" && plan.title.includes("App Store 内购")).risk, /社区.*180 天.*尚未确认/);
});

test("主题页和指南详情使用桌面宽版，首页保留共享版心", () => {
  for (const path of pages.filter(path => path !== "/")) {
    assert(read(file(path)).includes('<main class="read read-guide" id="main">'), path);
  }
  assert(read("public/404.html").includes('<main class="read" id="main">'));
  assert(home.includes('class="wrap"'));
});

test("首页只放摘要，全文在主题页和文章页，搜索索引覆盖全部文章", () => {
  assert(!home.includes("<article ") && !home.includes('class="digest-grid"'));
  assert.equal(index.length, articles.length);
  for (const [, id, n] of articles) {
    const entry = index.find(item => item.id === id);
    assert(entry && entry.n === n && pages.includes(entry.path), id);
  }
  for (const key of Object.keys(BOARD_PATHS)) {
    const panel = home.split(`id="panel-${key}"`)[1].split("</section>")[0];
    const rows = panel.match(/<li><a href="\/[^"]+\/"/g)?.length ?? 0;
    assert(rows >= 1 && rows <= 4, key);
    assert(panel.includes(`href="${boardPath(key)}"`), key);
  }
  const text = home.replace(/<head>[\s\S]*?<\/head>|<script[\s\S]*?<\/script>/g, "")
    .replace(/<[^>]+>/g, "").replace(/\s+/g, "");
  assert(text.length < 10000, `首页可见文字 ${text.length} 字`);
});

test("指南目录、首页主题、结构化数据和搜索索引随内容同步", () => {
  const {boards, posts} = parseContent(source, read("docs/claim-ledger.csv"));
  const graph = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])["@graph"];
  const topics = graph.find(item => item["@id"] === "#boards-list");
  assert.equal(topics.name, "指南目录");
  assert.equal(topics.numberOfItems, boards.length);
  assert.deepEqual(topics.itemListElement.map(item => new URL(item.url).pathname), boards.map(b => b.path));
  // 文章清单在各主题页，首页不重复列。以前首页有 66 KB 是全部文章的结构化数据。
  assert.deepEqual(graph.map(item => item["@type"]), ["WebSite", "WebPage", "ItemList"]);
  assert.equal(graph[1].dateModified, [...posts.values()].map(post => post.date).concat(graph[1].dateModified).sort().at(-1));
  assert(home.includes(" 更新 · " + posts.size + " 篇指南</p>"));
  assert(home.includes('<h2 id="boards-heading">按主题浏览</h2>'));
  const tabs = [...home.matchAll(/role="tab" id="tab-(\w+)" data-board="\1" aria-selected="(true|false)" aria-controls="panel-\1"/g)];
  assert.equal(tabs.length, boards.length);
  assert.equal(tabs.filter(tab => tab[2] === "true").length, 1);
  for (const b of boards) {
    const row = home.split('class="topic-label" aria-hidden="true">' + b.group + '</span>')[1].split("</div>")[0];
    assert(row.includes('id="tab-' + b.key + '"'), b.name);
    assert(home.includes('href="' + b.path + '">查看全部 ' + b.name + ' 指南 →</a>'));
    assert.equal(index.filter(item => item.board === b.name).length, b.posts.length);
  }
  assert.doesNotMatch(read("public/search.json") + read("public/feed.xml") + read("public/llms.txt"), /整理帖|八大板块|八个板块/);
});

test("固定顶栏提供指南目录，页尾不重复目录，指南编号和纠错标题一致", () => {
  for (const path of [...pages, "/404.html"]) {
    const html = read(file(path));
    const header = html.split("<header")[1].split("</header>")[0];
    const footer = html.split("<footer")[1].split("</footer>")[0];
    const root = path === "/" ? "" : "/";
    assert.doesNotMatch(html, /八大板块|八个板块|\d+ 个板块|整理帖|帖\s+\d{2}/, path);
    assert(header.includes("<summary>指南目录</summary>"), path);
    assert.doesNotMatch(footer, /回顶部|href="#top"/, path);
    assert.match(footer, /<button [^>]*aria-haspopup="dialog" aria-controls="site-info"[^>]*>授权与隐私<\/button>/, path);
    const info = footer.match(/<dialog id="site-info" aria-labelledby="site-info-title">([\s\S]*?)<\/dialog>/)?.[1];
    assert(info && info.includes('<h2 id="site-info-title">授权与隐私</h2>'), path);
    assert.match(info, /<form method="dialog">[\s\S]*<button aria-label="关闭"/, path);
    assert.match(info, /CC BY 4\.0[\s\S]*MIT 许可[\s\S]*Cloudflare Web Analytics/, path);
    assert(header.includes('href="' + root + '#finder">查材料'), path);
    assert(header.includes('href="' + root + '#boards">'), path);
    assert.doesNotMatch(footer, /指南目录|#boards/, path);
    assert(footer.includes('class="footer-finder" href="' + root + '#finder">查材料'), path);
    for (const key of Object.keys(BOARD_PATHS)) assert(header.includes('href="' + boardPath(key) + '"'), path);
    const post = index.find(item => item.path === path);
    if (post) {
      assert(html.includes('<span>指南 ' + post.n + '</span>'), path);
      assert(footer.includes(encodeURIComponent('[纠错] 指南 ' + post.n + " · " + post.id)), path);
    }
  }
});

test("每页首屏绘制前应用外观选择，带三态切换，样式地址随内容变化", () => {
  const hash = path => createHash("sha256").update(readFileSync(new URL("../public/" + path, import.meta.url))).digest("hex").slice(0, 10);
  for (const path of [...pages, "/404.html"]) {
    const html = read(file(path));
    const head = html.split("</head>")[0];
    const init = head.indexOf('localStorage.getItem("theme")');
    assert(init > 0 && init < head.indexOf("/assets/site.css"), path);
    assert(head.includes(`/assets/site.css?v=${hash("assets/site.css")}"`), path);
    assert(head.includes(`/assets/site.js?v=${hash("assets/site.js")}"`), path);
    assert.equal(html.match(/data-theme-set="(system|light|dark)"/g)?.length, 3, path);
    assert(html.includes("data-theme-cycle"), path);
    // 只允许 <noscript> 里的兜底样式，其余样式统一走 site.css。
    assert.doesNotMatch(html.replace(/<noscript>[\s\S]*?<\/noscript>/g, ""), /fonts\.googleapis|<style>/, path);
  }
  // 跟随系统的深色与手动选择的深色必须是同一套变量。
  const css = read("public/assets/site.css");
  const vars = pattern => css.match(pattern)[1].replace(/\s+/g, "");
  assert.equal(vars(/:root:not\(\[data-theme="light"\]\)\{([^}]*)\}/), vars(/:root\[data-theme="dark"\]\{([^}]*)\}/));
});

test("标题不超过约 32 个汉字宽，分享卡片用所属主题的 1200×630 图", () => {
  const hash = path => createHash("sha256").update(readFileSync(new URL("../public/" + path, import.meta.url))).digest("hex").slice(0, 10);
  const width = text => [...text].reduce((sum, ch) => sum + (/[\u2E80-\u9FFF\u3000-\u303F\uFF00-\uFFEF]/.test(ch) ? 2 : 1), 0);
  for (const path of pages) {
    const html = read(file(path));
    const title = html.match(/<title>(.*?)<\/title>/)[1].replaceAll("&amp;", "&");
    assert(title.endsWith("｜UseOverseas") && width(title) <= 64, `${path} 标题过长（${width(title)}），给文章加 data-short-title`);
    const key = path === "/" ? "site" : Object.keys(BOARD_PATHS).find(board => path.startsWith(boardPath(board)));
    assert(html.includes(`<meta property="og:image" content="https://useoverseas.com/assets/og/${key}.png?v=${hash(`assets/og/${key}.png`)}">`), path);
    assert.equal(html.match(/<meta name="twitter:card" content="summary_large_image">/g)?.length, 1, path);
  }
  for (const key of ["site", ...Object.keys(BOARD_PATHS)]) {
    const png = readFileSync(new URL(`../public/assets/og/${key}.png`, import.meta.url));
    assert.equal(png.toString("latin1", 1, 4), "PNG", key);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], key);
  }
});

test("访问统计由 Cloudflare 自动注入：页面不自带第三方脚本，HTML 不禁止改写，页脚有说明", () => {
  for (const path of [...pages, "/404.html"]) {
    const html = read(file(path));
    assert.doesNotMatch(html, /<script[^>]* src="https?:/, path);
    assert.match(html.match(/<footer class="site-footer">[\s\S]*?<\/footer>/)[0], /访问统计用 Cloudflare Web Analytics，不用 cookie/, path);
  }
  // Cache-Control 带 no-transform 时 Cloudflare 不再注入统计脚本，统计会静默中断。
  assert.doesNotMatch(read("public/_headers"), /no-transform/);
});

test("RSS 按核对日期列出全部文章，地址有效、编号不重复，每页声明订阅地址", () => {
  const feed = read("public/feed.xml");
  assert.doesNotMatch(feed, /&(?!amp;|lt;|gt;)/);
  const items = [...feed.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(match => match[1]);
  assert.equal(items.length, articles.length);
  const field = (item, tag) => item.match(new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`))[1];
  const guids = items.map(item => field(item, "guid"));
  assert.equal(new Set(guids).size, guids.length);
  const times = items.map(item => Date.parse(field(item, "pubDate")));
  assert(times.every(Number.isFinite));
  assert.deepEqual(times, [...times].sort((a, b) => b - a));
  for (const item of items) {
    const link = field(item, "link");
    assert(pages.includes(link.replace("https://useoverseas.com", "")), link);
    assert.match(field(item, "guid"), new RegExp(`^${link}#\\d{4}-\\d{2}-\\d{2}$`));
  }
  assert(feed.includes(`<lastBuildDate>${field(items[0], "pubDate")}</lastBuildDate>`));
  for (const path of [...pages, "/404.html"]) {
    const html = read(file(path));
    assert(html.includes('<link rel="alternate" type="application/rss+xml"') && html.includes('<a href="/feed.xml">'), path);
  }
});

test("站点地图、文章与主题一致，内链有效，纠错地址不带筛选状态", () => {
  assert.equal(new Set(pages).size, pages.length);
  assert.equal(pages.length, 1 + Object.keys(BOARD_PATHS).length + articles.length);
  let articlePages = 0;
  for (const path of pages) {
    const html = read(file(path));
    assert.equal(html.match(/<h1\b/g)?.length, 1, path);
    assert(html.includes(`rel="canonical" href="https://useoverseas.com${path}"`), path);
    assert.doesNotMatch(html, /(?:改区|改 Play 区).{0,5}12 个月|12 个月冷却期/);
    for (const [,url] of html.matchAll(/<a href="(\/[^"]*)"/g)) {
      const {pathname: target, hash, search} = new URL(url, "https://useoverseas.com");
      const id = hash.slice(1);
      if (search) {
        assert.equal(target, "/");
        assert.equal(id, "finder");
        assert(PLANS.some(plan => search === "?ai=" + plan.ai), url);
      }
      assert(linkable(target), url);
      if (id) assert(read(file(target)).includes(`id="${id}"`), url);
    }
    for (const [,id] of html.matchAll(/<a href="#([^"]+)"/g)) assert(html.includes('id="'+id+'"'), id);
    for (const [,data] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(data);
    if (path === "/") continue;
    assert(!html.includes('class="site-mini"'));
    assert(!html.includes('<h3 class="post-title"'));
    assert.match(html, new RegExp(`<a href="/${path.split("/")[1]}/" aria-current="(page|true)">`), path);
    if (!html.includes("<article ")) continue;
    articlePages++;
    const issues = [...html.matchAll(/href="(https:\/\/github.com\/[^"]+\/issues\/new[^"]+)"/g)];
    assert.equal(issues.length, 1, path);
    const params = new URL(issues[0][1].replaceAll("&amp;", "&")).searchParams;
    assert.deepEqual([...params.keys()], ["template","title"]);
    assert(params.get("title").includes(path.split("/")[2]));
  }
  assert.equal(articlePages, articles.length);
  assert.match(source, /至少等.{0,1} 90 天/);
  assert.match(source, /12 个月仅能换组一次/);
});

test("404 页不进站点地图、不被收录，站内链接有效", () => {
  const html = read("public/404.html");
  assert(!pages.includes("/404.html"));
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(html, /rel="canonical"/);
  assert.equal(html.match(/<h1\b/g)?.length, 1);
  for (const [,url] of html.matchAll(/<a href="(\/[^"]*)"/g)) {
    const [path, id] = url.split("#");
    assert(linkable(path), url);
    if (id) assert(read(file(path)).includes(`id="${id}"`), url);
  }
});

test("只发布 public/，里面没有文档、源文件、脚本和隐藏文件", () => {
  assert.equal(JSON.parse(read("wrangler.jsonc")).assets.directory, "public");
  const files = readdirSync(new URL("../public/", import.meta.url), {recursive: true}).map(path => path.replaceAll("\\", "/"));
  for (const path of files) {
    assert.doesNotMatch(path, /\.(md|csv|jsonc|env.*)$|(^|\/)(docs|scripts|src|tests|node_modules)(\/|$)/, path);
    assert(!path.startsWith(".") || path.startsWith(".well-known") || path === ".DS_Store", path);
  }
});

// issue #37 组合对照表：每个组合排第一的路线、必须出现 / 不能出现的路线和提示。改规则时这里任何一行变了都会报错。
const STORE = "App Store 内购", PLAY = "Google Play", WEB = "官网";
const COMBOS = [
  {ai:"claude", have:["apple_id","apple_gift","overseas_phone"], ok:[STORE]},
  {ai:"claude", have:["apple_pay","cn_card"], first:STORE, bridge:STORE, show:[PLAY, WEB], notes:["Apple Pay 绑国内卡"], hide:["可以用 Apple Pay"]},
  {ai:"claude", have:["apple_id","apple_pay","cn_card","overseas_phone"], first:STORE, bridge:STORE},
  {ai:"claude", have:["apple_id","apple_pay","ucard"], first:STORE, show:[WEB], notes:["Apple Pay 绑 U 卡", "U 卡付 Claude"], hide:["可以用 Apple Pay", "Apple 账户能添加"]},
  {ai:"claude", have:["apple_id","apple_pay","overseas_card","overseas_phone"], ok:[STORE, WEB], notes:["Apple Pay 绑海外实体卡"], hide:["Apple 账户能添加"]},
  {ai:"claude", have:["paypal","ucard"], first:STORE, notes:["U 卡付 Claude"], paypal:1},
  {ai:"claude", have:["paypal","cn_card"], first:PLAY, show:[WEB, STORE], paypal:1},
  {ai:"claude", have:["google_account","google_pay","cn_card","overseas_phone"], ok:[PLAY]},
  {ai:"claude", have:["cn_card","cn_phone"], first:PLAY, notes:["只有国内手机号"]},
  {ai:"gpt", have:["apple_id","apple_pay","cn_card"], first:STORE, bridge:STORE},
  {ai:"gpt", have:["google_pay","ucard"], ok:[WEB], first:PLAY},
  {ai:"gemini", have:["google_account","cn_card"], ok:[PLAY]},
  {ai:"grok", have:["paypal","cn_card"], first:WEB, notes:["结账页", "想用国内卡走 Google Play"]},
  {ai:"grok", have:["ucard"], ok:[WEB], notes:["用 U 卡"]},
  {ai:"muse", have:["apple_pay","ucard"], notes:["支付组合提示暂不适用", "邀请码"]},
  {ai:"muse", have:["apple_id"], ok:["官方注册"], hide:["支付组合提示暂不适用"]},
  {ai:"", have:["apple_pay"], firstAis:["gpt","claude"], firstTitle:STORE, notes:["只勾了 Apple Pay"], hide:["Apple 账户能添加"]}
];

test("组合对照表：生态信号、可补齐与组合提示", () => {
  for (const c of COMBOS) {
    const name = (c.ai || "全部") + " · " + c.have.join("+");
    const g = matchPlans(c.ai ? [c.ai] : [], c.have, c.ai);
    const ok = [...g.confirmed, ...g.pending], miss = g.missing;
    const tips = [...g.notes, ...g.risks].map(item => item.plan.title + item.plan.why);
    for (const t of c.ok || []) assert(ok.some(item => item.plan.title.includes(t)), name + " 应满足 " + t);
    if (c.first) assert(miss[0]?.plan.title.includes(c.first), name + " 缺口第一条应为 " + c.first + "，实际 " + miss[0]?.plan.title);
    for (const t of c.show || []) assert(miss.some(item => item.plan.title.includes(t)), name + " 应列出 " + t);
    if (c.bridge) {
      const item = miss.find(item => item.plan.title.includes(c.bridge));
      assert(Object.values(item.bridges).some(text => text.startsWith("可补齐")), name + " 应显示可补齐");
    } else assert(miss.every(item => !Object.keys(item.bridges).length), name + " 不应有可补齐");
    for (const t of c.notes || []) assert(tips.some(x => x.includes(t)), name + " 应有提示 " + t);
    for (const t of c.hide || []) assert(!tips.some(x => x.includes(t)), name + " 不应有提示 " + t);
    if (c.paypal) assert.equal(tips.filter(x => x.includes("PayPal")).length, c.paypal, name + " PayPal 提示应合并成一张");
    if (c.firstAis) {
      assert.deepEqual(miss.slice(0, c.firstAis.length).map(item => item.plan.ai), c.firstAis, name);
      assert(miss.slice(0, c.firstAis.length).every(item => item.plan.title.includes(c.firstTitle)), name);
    }
  }
});

test("材料标签按整词匹配：Apple Pay / Google Pay 不命中 PayPal、PayGo、google payments", () => {
  assert.deepEqual(materialTags("PayPal 和 Ultra PayGo"), ["paypal"]);
  assert.deepEqual(materialTags("看 google payments 页面"), []);
  assert.deepEqual(materialTags("ApplePay 绑卡，也可用 Apple  Pay"), ["apple_pay"]);
  assert.deepEqual(materialTags("Google Pay 与 Apple ID"), ["apple_id", "google_pay"]);
  assert.deepEqual(Object.keys(MATERIAL_TERMS).filter(key => !Object.hasOwn(LABELS, key)), []);
  // 每篇文章的标签和正文一致：标签里有的正文必须提到，正文提到的必须打上。
  for (const post of index) assert.deepEqual(post.tags, materialTags(post.title + " " + post.text, post.id), post.n);
  for (const [q, key] of [["Google Pay", "google_pay"], ["Apple Pay", "apple_pay"], ["applepay", "apple_pay"], ["PayPal", "paypal"]]) {
    const found = searchArticles(index, q);
    assert(found.length, q);
    assert(found.every(post => post.tags.includes(key)), q);
    assert.deepEqual(found.map(p => p.n).sort(), index.filter(p => p.tags.includes(key)).map(p => p.n).sort(), q);
  }
  // 标签和其余关键词同时生效。
  const declined = searchArticles(index, "Apple Pay 被拒");
  assert(declined.length && declined.every(post => post.tags.includes("apple_pay") && post.text.includes("被拒")));
});

// 路线和指南的对应关系。以前每条路线写死一两篇指南，用户换一种付款方式就对不上，还会把 Grok 用户带到 ChatGPT 的文章。
const AI_NAMES = {claude:/claude/i, gpt:/chatgpt|codex/i, gemini:/gemini|antigravity/i, grok:/grok/i, muse:/muse/i};
const AI_BOARDS = {Claude:"claude", ChatGPT:"gpt", Gemini:"gemini", Grok:"grok", Muse:"muse"};
// 指南正文（已转小写）里怎么称呼这种付款方式。礼品卡要认准 Apple 的，只讲 Google Play 礼品卡的不算。
const PAY_TERMS = {apple_gift:/apple ?礼品卡|apple id ?\+ ?礼品卡|美区内购（礼品卡/, apple_pay:/apple ?pay/, google_pay:/google ?pay/, paypal:/paypal/,
  overseas_card:/(?:海外|境外)(?:实体)?(?:银行)?卡|实体(?:银行)?卡/, ucard:/u ?卡|虚拟卡|交易所卡/, cn_card:/国内 ?(?:visa|万事达|mastercard|双币)/};
// 指南属于别的平台，或标题只讲别的平台，就不能给这个平台用。
const fitsPlatform = (n, ai) => {
  const post = index.find(p => p.n === n);
  assert(post, `没有指南 ${n}`);
  const board = AI_BOARDS[post.board], named = Object.keys(AI_NAMES).filter(key => AI_NAMES[key].test(post.title));
  return board ? board === ai : !named.length || named.includes(ai);
};

test("每种「平台 × 付款方式」都写明对应指南，指南要讲这个平台、提到这种付款方式", () => {
  for (const plan of PLANS) {
    const name = `${plan.aiName} · ${plan.title}`;
    assert(plan.guides.length, `${name} 没有路线指南`);
    for (const n of planGuides(plan)) assert(fitsPlatform(n, plan.ai), `${name} 链到了别的平台的指南 ${n}`);
    const pay = plan.needs.find(([label]) => RULES.payNeeds.includes(label));
    const ways = (pay?.[1] || []).map(way => way.join("+"));
    // 漏写或多写一种付款组合都要报错；站内没有就明确写 []。
    assert.deepEqual(Object.keys(plan.payGuides || {}).sort(), [...ways].sort(), name);
    for (const [way, numbers] of Object.entries(plan.payGuides || {})) {
      for (const n of numbers) assert.match(index.find(p => p.n === n).text, PAY_TERMS[way.split("+")[0]], `${name}：指南 ${n} 没提到 ${way}`);
    }
  }
});

test("每个「需求 × 平台」都写明缺材料时看哪篇，不链到别的平台", () => {
  const wanted = new Set(PLANS.flatMap(plan => plan.needs.map(([label]) => label + "|" + plan.ai)));
  const written = Object.entries(GAP_POSTS).flatMap(([label, byAi]) => Object.keys(byAi).map(ai => label + "|" + ai));
  assert.deepEqual(written.sort(), [...wanted].sort());
  for (const [label, byAi] of Object.entries(GAP_POSTS)) {
    for (const [ai, n] of Object.entries(byAi)) if (n !== null) assert(fitsPlatform(n, ai), `${ai} 缺「${label}」时链到了别的平台的指南 ${n}`);
  }
});

test("「已匹配」只列付得了款的最少材料，不把多勾的钱包写成必需", () => {
  const web = (ai, have) => { const g = matchPlans(ai ? [ai] : [], have); return [...g.pending, ...g.missing].filter(item => /官网/.test(item.plan.title) && item.matched.length).map(item => item.matched.join("、")); };
  for (const wallet of ["apple_pay", "google_pay", "paypal"]) {
    const shown = web("", [wallet, "overseas_card"]);
    assert(shown.length >= 3 && shown.every(text => text === "海外实体银行卡"), `${wallet}：${shown}`);
  }
  // 礼品卡和「Apple Pay + 海外卡」是两种各自成立的付法，都要列；单靠钱包付不了的组合照旧列全。
  const apple = have => matchPlans(["gpt"], ["apple_id", ...have]).pending.find(item => item.plan.title.includes("App Store")).matched[1];
  assert.equal(apple(["apple_pay", "overseas_card"]), "Apple Pay / 海外实体银行卡");
  assert.equal(apple(["apple_gift", "apple_pay", "overseas_card"]).split(" / ").length, 3);
  // 只影响显示：钱包对应的指南和保留的路线不变。
  assert(matchPlans(["claude"], ["apple_pay", "overseas_card"]).missing.find(item => /官网/.test(item.plan.title)).guides.includes("38"));
});

test("匹配结果按用户勾的付款方式给指南，没有就说明暂无", () => {
  const route = (ai, have, title) => {
    const g = matchPlans([ai], have);
    return [...g.pending, ...g.missing].find(item => item.plan.title.includes(title));
  };
  // 同一条路线，付款方式不同，指南不同。
  const gift = route("gpt", ["apple_id", "apple_gift"], "App Store"), paypal = route("gpt", ["apple_id", "paypal", "ucard"], "App Store");
  assert.deepEqual([gift.guides, gift.noPayGuide], [["03", "13", "30"], false]);
  assert.deepEqual([paypal.guides, paypal.noPayGuide], [["30"], true]);
  // 缺付款方式时按平台给指南。
  assert.deepEqual(["claude", "gpt", "gemini", "grok"].map(ai => Object.entries(route(ai, ["passport"], "官网").gapGuides).find(([label]) => label.startsWith("官网"))[1]), ["01", "04", "18", "09"]);
  assert.equal(route("claude", ["passport"], "Google Play").gapGuides[Object.keys(GAP_POSTS).find(label => label.startsWith("Google Play"))], "01");
  // Gemini 有 App Store 路线；Grok 没有，只给说明，不让用户为旧档买礼品卡。
  const gemini = matchPlans(["gemini"], ["apple_id", "apple_gift", "google_account"]);
  assert(gemini.pending.some(item => item.plan.title.includes("App Store")));
  const grok = matchPlans(["grok"], ["apple_id", "apple_gift"]);
  assert(![...grok.pending, ...grok.missing].some(item => item.plan.title.includes("App Store")));
  assert(grok.notes.some(item => item.plan.postLabel === "指南 32"));
  // Muse 卡等候名单的指南能从筛选器找到。
  assert(matchPlans(["muse"], ["google_account"]).notes.some(item => item.plan.postLabel === "指南 45 / 57 / 58"));
  // 页面和命令行都用匹配结果里的指南，不自己再查一遍。
  assert.match(homeScript, /if \(noPayGuide\) row\("付款指南", NO_GUIDE_TEXT\);/);
});

test("各主题的指南列表把新写的排在前面，首页显示最新 4 篇", () => {
  const numbers = html => [...html.matchAll(/<span class="pr-no">(\d+)<\/span>/g)].map(match => match[1]);
  for (const [key, path] of Object.entries(BOARD_PATHS)) {
    const page = read(file(boardPath(key)));
    const listed = numbers(page.match(/<ol class="post-rows">[\s\S]*?<\/ol>/)[0]);
    assert.deepEqual(listed, index.filter(post => post.path.startsWith(boardPath(key))).map(post => post.n).sort().reverse(), path);
    const panel = home.match(new RegExp(`id="panel-${key}"[\\s\\S]*?<ol class="post-rows">([\\s\\S]*?)</ol>`))[1];
    assert.deepEqual(numbers(panel), listed.slice(0, 4), `首页 ${path}`);
  }
});

test("首页、主题页和文章页正文都写明 Skill 安装命令，每页页脚都能到达用法", () => {
  const command = "npx skills add https://useoverseas.com";
  const section = home.match(/<section class="agent" id="agent"[\s\S]*?<\/section>/)[0];
  assert(section.replace(/<[^>]+>/g, "").includes(command));
  assert.match(home, /<a href="#agent">Agent Skill<\/a>/);
  for (const path of pages.filter(path => path !== "/")) {
    const html = read(file(path));
    assert.match(html, /<a href="\/#agent">Agent Skill<\/a>/, path);
    assert(html.match(/<main[\s\S]*<\/main>/)[0].includes(`<code>${command}</code>`), path);
  }
});

test("整句提问也能找到指南，无关问题仍然没有结果（issue #56）", () => {
  const top = q => searchArticles(index, q).slice(0, 3).map(post => Number(post.n));
  for (const [q, wanted] of [
    ["ChatGPT 付款被拒怎么办？", [61]], ["Claude封号怎么申诉", [16]], ["Claude 为啥收不到验证码", [1, 2]], ["Plus 买了为什么 API 还是 429", [40]],
    ["Claude 付款一直失败怎么办", [38]], ["国区 Apple ID 可以改美区吗", [60]], ["Grok 银行卡被拒怎么办", [19]], ["muse 年龄验证过不去", [46]],
    ["Google Play 礼品卡兑换不了", [14]], ["claude 被封了能退款吗", [50]], ["u卡哪个好", [34]], ["香港号能不能注册 Claude", [25]]
  ]) {
    assert(wanted.some(n => top(q).includes(n)), `「${q}」前三条是 ${top(q)}，应有 ${wanted}`);
    assert.equal(findArticles(index, q).loose, true, `「${q}」是放宽后的结果，要标出来`);
  }
  // 能严格匹配的照旧，不走放宽。
  for (const [q, first] of [["insufficient_quota", 40], ["Your card was declined.", 38], ["Apple Pay", 59], ["PayPal", 1]]) {
    assert.equal(top(q)[0], first, q);
    assert.equal(findArticles(index, q).loose, false, q);
  }
  for (const q of ["今天天气怎么样", "红烧肉怎么做", "北京到上海的高铁多少钱", "Claude 会做饭吗", "ChatGPT 能写小说吗", "iPhone 屏幕碎了怎么修", "kubernetes pod 重启", "怎么办", "？？？"]) {
    assert.deepEqual(findArticles(index, q), {posts: [], loose: false}, q);
  }
});

test("筛选里的礼品卡写清是能在 App Store 兑换的卡（issue #53）", () => {
  assert.equal(LABELS.apple_gift, "海外 App Store 礼品卡");
  assert(home.includes('value="apple_gift" aria-label="' + LABELS.apple_gift + '"'));
  for (const text of [home, homeScript, JSON.stringify(RULES), read("skills/useoverseas/SKILL.md"), read("public/llms.txt")]) assert.doesNotMatch(text, /Apple Store (<br>)?礼品卡/);
  assert.match(CAUTIONS.find(item => item.title.startsWith(LABELS.apple_gift)).risk, /Apple Store 充值卡在 App Store 兑换不了/);
});

test("指南 58 不再让读者把验证码交给 Bot（issue #54）", () => {
  const {posts} = parseContent(source, read("docs/claim-ledger.csv"));
  const post = posts.get("muse-grok-bot-cloud-mac-signup");
  assert.match(post.title + post.verdict, /验证码自己填.*自己接管/s);
  const steps = post.sections.find(([heading]) => heading === "步骤")[1];
  assert.doesNotMatch(steps, /验证码交给|代填/);
  assert.match(steps, /Take control.*无法亲自接管时，停在这一步/s);
  assert.match(post.sections[0][1], /^<ul><li><b>所在地和账号资格/, "地区资格写在最前面");
  for (const page of [home, read("public/muse/index.html"), read("public/feed.xml"), JSON.stringify(RULES)]) assert.doesNotMatch(page, /代填邮箱|把邮件验证码交给/);
});

test("依据要能对上台账，更新说明要跟着核对日期走（issue #57、#58）", () => {
  const ledger = read("docs/claim-ledger.csv");
  const {posts} = parseContent(source, ledger);
  const by = n => [...posts.values()].find(post => post.number === n);
  assert.deepEqual(by("38").basis.map(item => item.kind), ["官方说明", "社区汇总"]);
  assert.deepEqual(by("40").basis.map(item => item.kind), ["官方说明", "官方说明", "本站建议"]);
  for (const n of ["38", "40"]) {
    const html = read("public" + by(n).path + "index.html");
    const verdict = html.match(/<div class="verdict">[\s\S]*?<\/ul><\/div>/)[0];
    for (const {kind} of by(n).basis) assert(verdict.includes(`<li><b>${kind}</b>`), `指南 ${n} 的依据写在结论里`);
  }
  assert.doesNotMatch(read("public" + by("61").path + "index.html"), /class="basis"/, "没标依据的文章不自动推断");

  const broken = (from, to) => { assert(source.includes(from), from); return () => parseContent(source.replace(from, to), ledger); };
  assert.throws(broken("<li><b>社区汇总</b>「最多试 2 次」", "<li><b>官方说明</b>「最多试 2 次」"), /指南 38 的依据「官方说明」要带一个来源链接/);
  assert.throws(broken("<li><b>本站建议</b>先查密钥", "<li><b>官方认证</b>先查密钥"), /不在约定的几种里/);
  const line = source.match(/data-post="post-40"[\s\S]*?(<p class="digest-change"[^>]*>.*?<\/p>)/)[1];
  assert.throws(broken(line, line.replace(/data-date="[^"]+"/, 'data-date="2026-12-19"')), /指南 40 的更新说明还是 2026-12-19 的/);
  assert.throws(broken(line, ""), /指南 40 缺少更新说明/);

  // 首页、RSS 和文章页用同一句话。
  const recent = home.match(/<aside id="changes"[\s\S]*?<\/aside>/)[0];
  const listed = [...posts.values()].filter(post => recent.includes(`href="${post.path}"`));
  assert.equal(listed.length, 3);
  for (const post of listed) {
    assert(recent.includes(`<time datetime="${post.date}">`) && recent.includes(post.change.kind) && recent.includes(post.change.text));
    assert(read("public/feed.xml").includes(`${post.change.kind}：${post.change.text}`));
    assert(read("public" + post.path + "index.html").includes(`${post.change.kind}：</b>${post.change.text}`));
  }
});

test("顶栏、页脚和网页图标用同一个 logo，图标文件是真正的图片", async () => {
  const { LOGO_GLYPH } = await import("../scripts/lib/brand.mjs");
  assert.equal(home.split(LOGO_GLYPH).length - 1, 2, "顶栏和页脚各一处");
  assert(read("public/favicon.svg").includes(LOGO_GLYPH));
  // 曾经误存成 base64 文本，浏览器拿到的不是图片。
  const png = readFileSync(new URL("../public/favicon.png", import.meta.url));
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [192, 192]);
  const ico = readFileSync(new URL("../public/favicon.ico", import.meta.url));
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)], [0, 1, 3]);
  assert.deepEqual([0, 1, 2].map(i => ico[6 + i * 16]), [16, 32, 48]);
  for (const i of [0, 1, 2]) assert.equal(ico.subarray(ico.readUInt32LE(6 + i * 16 + 12)).subarray(1, 4).toString(), "PNG");
});

test("常搜的词先给对的指南，英文按整词找", () => {
  const found = q => findArticles(index, q);
  // 每行：查询、应该排第一的指南。
  for (const [q, first] of [["claude 充值", "01"], ["Claude怎么充值", "01"], ["chatgpt 被封", "62"], ["gpt 封号", "62"], ["ChatGPT 付款失败", "61"], ["chatgpt 充值", "04"],
    ["unsupported_country_region_territory", "40"], ["unsupported country", "40"], ["App unavailable", "37"],
    // 换个叫法也要找到专文：手机号验证 = 手机验证，野卡 = WildCard，身份验证 = KYC。
    ["codex 手机号验证", "39"], ["野卡", "11"], ["wildcard", "12"], ["身份验证", "01"]]) {
    assert.equal(found(q).posts[0]?.n, first, `「${q}」`);
    assert.equal(found(q).loose, false, q);
  }
  assert(found("claude 充值").posts.slice(0, 4).some(post => post.n === "15")); // 指南 64「Claude 付款怎么选」排进前三，15 顺延到第 4
  for (const n of ["13", "22", "59"]) assert(found("苹果礼品卡").posts.some(post => post.n === n), `苹果礼品卡要找到指南 ${n}`);
  // iphone、stripe 里有 ip，declined 里有 cli，都不算命中。
  for (const [q, word] of [["ip 被封", "ip"], ["gemini cli", "cli"], ["claude pro", "pro"]]) {
    const {posts} = found(q);
    assert(posts.length && posts.every(post => new RegExp(`(?<![a-z0-9])${word}(?![a-z0-9])`).test(post.text)), q);
  }
  // 还没打完的词按词头找，找到的和打完后一样。
  assert.deepEqual(found("byb").posts.map(post => post.n).sort(), found("bybit").posts.map(post => post.n).sort());
  assert.deepEqual(found("nsupported").posts, []);
});

test("地区限制和路线风险写在筛选结果里，和指南说法一致", () => {
  assert.deepEqual(Object.keys(REGIONS).sort(), [...new Set(PLANS.map(plan => plan.ai))].sort());
  assert.deepEqual(RULES.regions, REGIONS);
  const {posts} = parseContent(source, read("docs/claim-ledger.csv"));
  const by = n => [...posts.values()].find(post => post.number === n);
  for (const ai of ["claude", "gpt"]) assert.match(REGIONS[ai], /不含中国大陆、香港和澳门/);
  for (const n of ["01", "15", "29", "37", "40", "62"]) assert.match(index.find(post => post.n === n).text, /不(?:含|在).*(?:大陆|香港)|(?:大陆|香港).*不在|没有中国大陆/, `指南 ${n}`);
  // 指南 01、15 的结论、筛选的第一句风险说的是同一件事。
  const store = PLANS.find(plan => plan.ai === "claude" && plan.title.includes("App Store"));
  for (const text of [by("01").verdict, by("15").verdict, store.risk.split("；")[0]]) assert.match(text, /首次订阅别只靠礼品卡余额/);
  assert.match(by("01").verdict, /U卡/);
  // 风险里写的「指南 NN」在首页有对应链接，点得开。
  const links = JSON.parse(home.match(/<script type="application\/json" id="finder-posts">(.+?)<\/script>/)[1]);
  for (const plan of PLANS) for (const [, group] of plan.risk.matchAll(/指南 (\d{2}(?: \/ \d{2})*)/g)) {
    for (const n of group.split(" / ")) assert(links[n], `${plan.aiName} · ${plan.title} 的风险引用了指南 ${n}`);
  }
});

const schemaOf = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);

test("文章页的结构化数据写明作者、上线日期、修改日期和配图，主题页列出本主题的文章", () => {
  const {boards, posts} = parseContent(source, read("docs/claim-ledger.csv"));
  for (const post of posts.values()) {
    const html = read(file(post.path)), schema = schemaOf(html), name = `指南 ${post.number}`;
    assert.equal(schema["@type"], "Article", name);
    assert.equal(schema.headline, post.title, name);
    for (const key of ["author", "publisher"]) assert.deepEqual(schema[key], {"@type":"Organization", name:"UseOverseas", url:"https://useoverseas.com/"}, name);
    assert.equal(schema.datePublished, post.published, name);
    assert.match(schema.dateModified, /^\d{4}-\d{2}-\d{2}$/, name);
    // 资料可能先核对、后上线：修改日期不能早于上线日期。
    assert(schema.dateModified >= schema.datePublished && schema.dateModified >= post.date, name);
    assert(html.includes(`<meta property="og:image" content="${schema.image}">`), name);
  }
  for (const board of boards) {
    const {mainEntity} = schemaOf(read(file(board.path)));
    assert.equal(mainEntity.numberOfItems, board.posts.length, board.name);
    assert.deepEqual(mainEntity.itemListElement.map(item => new URL(item.url).pathname).sort(), board.posts.map(post => post.path).sort(), board.name);
  }
  assert.throws(() => parseContent(source.replace(/ data-published="[^"]+"/, ""), read("docs/claim-ledger.csv")), /缺少 data-published/);
});

test("_headers 的每条规则都能匹配到实际发布的地址", () => {
  // 网页按目录访问（/gpt/），不带 index.html。以前写的 /*.html 一个页面都匹配不到。
  const urls = readdirSync(new URL("../public/", import.meta.url), {recursive: true})
    .map(path => ("/" + path.replaceAll("\\", "/")).replace(/\/index\.html$/, "/")).filter(path => path !== "/404.html");
  const rules = read("public/_headers").split("\n").filter(line => line.startsWith("/"));
  assert(rules.length > 3);
  for (const rule of rules) {
    const pattern = new RegExp("^" + rule.split("*").map(part => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
    assert(urls.some(url => pattern.test(url)), `${rule} 匹配不到任何地址`);
  }
});

test("首页脚本是单独的文件，用到的元素首页里都有", () => {
  assert(home.includes('<script type="module" src="/home.mjs"></script>'));
  assert.equal(read("public/home.mjs"), homeScript);
  // 预加载的地址要和脚本实际引用的一致，否则会下载两遍。
  const preloads = [...home.matchAll(/<link rel="modulepreload" href="\/([\w-]+\.mjs)">/g)].map(match => match[1]);
  assert.deepEqual(preloads, [...homeScript.matchAll(/^import .* from "\.\/([\w-]+\.mjs)";$/gm)].map(match => match[1]));
  const ids = new Set([...homeScript.matchAll(/(?:byId|getElementById)\("([\w-]+)"\)/g)].map(match => match[1]));
  assert(ids.size > 20);
  for (const id of ids) assert(home.includes(`id="${id}"`), `首页没有 #${id}`);
});
