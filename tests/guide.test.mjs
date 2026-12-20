import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PLANS, CAUTIONS, LABELS, BOARD_PATHS, boardPath, matchPlans, searchArticles, selectionURL } from "../finder.mjs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
// src/index.html 是正文来源；index.html 等页面由 scripts/sync.mjs 生成。
const source = read("src/index.html");
const home = read("index.html");
const index = JSON.parse(read("search.json"));
const pages = [...read("sitemap.xml").matchAll(/<loc>https:\/\/useoverseas.com(\/[^<]*)<\/loc>/g)]
  .map(match => match[1]);
const file = path => path === "/404.html" ? "404.html" : path.slice(1) + "index.html";
// 站内链接只能指向站点地图里的页面，或页脚的 RSS 订阅地址。
const linkable = path => pages.includes(path) || path === "/feed.xml";
const articles = [...source.matchAll(/<article class="mini" id="([^"]+)" data-post="post-(\d+)"(.*?)<\/article>/gs)];

test("未勾选时不推送路线，只选 Claude 时按真实缺口展示", () => {
  assert(Object.values(matchPlans([], [])).every(items => !items.length));
  const {missing, pending, confirmed} = matchPlans(["claude"], []);
  assert(missing.length && missing.every(item => item.missing.length >= 2 && !item.matched.length));
  assert(!pending.length && !confirmed.length);
  assert(matchPlans(["claude"], ["ai_account"]).missing.every(item => item.missing.length === 1));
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
  const claude = matchPlans(["claude"], ["ai_account","alipay"], "claude");
  assert(!claude.confirmed.length && claude.risks.some(i => i.plan.title.includes("代充")));
  const gpt = matchPlans(["gpt"], ["wechat"]);
  assert(!gpt.pending.length && gpt.risks.some(i => i.plan.title.includes("共享")));
  assert.doesNotMatch(home, /无，按帖子步骤走即可|不需要额外材料|现在就能走/);
});

test("微信和旧合并值不能匹配仅支持支付宝的路线", () => {
  const hasAlipay = payment => matchPlans(["grok"], ["ai_account", payment])
    .pending.some(item => item.plan.title.includes("支付宝"));
  assert(hasAlipay("alipay"));
  assert(!hasAlipay("wechat") && !hasAlipay("alipay_wechat"));
});

test("清空地址参数保留路径、其他参数与锚点，分享不写入资格", () => {
  for (const suffix of ["", "#boards", "#gpt"]) {
    const base = "https://example.org/guide/?lang=zh" + suffix;
    const saved = selectionURL(base, ["claude","gpt"], ["alipay","ai_account"]);
    assert.equal(new URL(saved).searchParams.get("have"), "alipay,ai_account");
    assert.equal(selectionURL(saved, [], []), base);
  }
  assert.equal(selectionURL("https://example.org/?ai=gpt&have=wechat", [], []), "https://example.org/");
});

test("每个材料都有匹配用途，所有筛选目标都属于对应板块", () => {
  const values = [...home.matchAll(/name="have" value="([^"]+)"/g)].map(m => m[1]);
  const used = [...PLANS.flatMap(p => p.needs.flatMap(([, keys]) => keys)),
    ...CAUTIONS.flatMap(p => p.trigger)].filter(key => key !== "__always");
  assert.deepEqual(new Set(values), new Set(used));
  assert.deepEqual(new Set(values), new Set(Object.keys(LABELS)));
  for (const plan of [...PLANS,...CAUTIONS]) {
    const panel = source.split('id="panel-' + plan.board + '"')[1].split("</section>")[0];
    assert(panel.includes('id="' + plan.post + '"'), plan.post);
  }
});

test("报错全文搜索不区分大小写，多个关键词须全部命中", () => {
  assert.equal(searchArticles(index, "  PLUS   insufficient_QUOTA ")[0].id, "chatgpt-plus-api-insufficient-quota");
  assert.deepEqual(searchArticles(index, " "), []);
  assert.deepEqual(searchArticles(index, "不存在的报错000000"), []);
});

test("首页只放摘要，全文在板块页和文章页，搜索索引覆盖全部文章", () => {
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

test("每页首屏绘制前应用外观选择，带三态切换，样式地址随内容变化", () => {
  const hash = path => createHash("sha256").update(readFileSync(new URL("../" + path, import.meta.url))).digest("hex").slice(0, 10);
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
  const css = read("assets/site.css");
  const vars = pattern => css.match(pattern)[1].replace(/\s+/g, "");
  assert.equal(vars(/:root:not\(\[data-theme="light"\]\)\{([^}]*)\}/), vars(/:root\[data-theme="dark"\]\{([^}]*)\}/));
});

test("标题不超过约 32 个汉字宽，分享卡片用所属板块的 1200×630 图", () => {
  const hash = path => createHash("sha256").update(readFileSync(new URL("../" + path, import.meta.url))).digest("hex").slice(0, 10);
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
    const png = readFileSync(new URL(`../assets/og/${key}.png`, import.meta.url));
    assert.equal(png.toString("latin1", 1, 4), "PNG", key);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], key);
  }
});

test("访问统计由 Cloudflare 自动注入：页面不自带第三方脚本，HTML 不禁止改写，页脚有说明", () => {
  for (const path of [...pages, "/404.html"]) {
    const html = read(file(path));
    assert.doesNotMatch(html, /<script[^>]* src="https?:/, path);
    assert.match(html.match(/<footer class="site-footer">.*?<\/footer>/)[0], /访问统计用 Cloudflare Web Analytics，不用 cookie/, path);
  }
  // Cache-Control 带 no-transform 时 Cloudflare 不再注入统计脚本，统计会静默中断。
  assert.doesNotMatch(read("_headers"), /no-transform/);
});

test("RSS 按核对日期列出全部文章，地址有效、编号不重复，每页声明订阅地址", () => {
  const feed = read("feed.xml");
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

test("站点地图、文章与板块一致，内链有效，纠错地址不带筛选状态", () => {
  assert.equal(new Set(pages).size, pages.length);
  assert.equal(pages.length, 1 + 8 + articles.length);
  let articlePages = 0;
  for (const path of pages) {
    const html = read(file(path));
    assert.equal(html.match(/<h1\b/g)?.length, 1, path);
    assert(html.includes(`rel="canonical" href="https://useoverseas.com${path}"`), path);
    assert.doesNotMatch(html, /(?:改区|改 Play 区).{0,5}12 个月|12 个月冷却期/);
    for (const [,url] of html.matchAll(/<a href="(\/[^"]*)"/g)) {
      const [target, id] = url.split("#");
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
  const html = read("404.html");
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

test("部署时不发布仓库元数据、文档、脚本和测试", () => {
  const ignored = read(".assetsignore").split("\n").map(line => line.trim());
  for (const entry of [".git", ".github", "docs", "scripts", "src", "tests", "wrangler.jsonc", "*.md"]) {
    assert(ignored.includes(entry), entry);
  }
});
