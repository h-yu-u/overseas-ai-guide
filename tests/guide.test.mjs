import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLANS, CAUTIONS, LABELS, matchPlans, searchArticles, selectionURL } from "../finder.mjs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const home = read("index.html");
const pages = [...read("sitemap.xml").matchAll(/<loc>https:\/\/useoverseas.com(\/[^<]*)<\/loc>/g)]
  .map(match => match[1]);
const articles = [...home.matchAll(/<article class="mini" id="([^"]+)" data-post="post-(\d+)"(.*?)<\/article>/gs)];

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
    const panel = home.split('id="panel-' + plan.board + '"')[1].split("</section>")[0];
    assert(panel.includes('id="' + plan.post + '"'), plan.post);
  }
});

test("报错全文搜索不区分大小写，多个关键词须全部命中", () => {
  const data = articles.map(([,id,,html]) => ({
    id, title:html.match(/<h3.*?>(.*?)<\/h3>/)[1], text:html.replace(/<[^>]*>/g,"").toLowerCase()
  }));
  assert.equal(searchArticles(data, "  PLUS   insufficient_QUOTA ")[0].id, "chatgpt-plus-api-insufficient-quota");
  assert.deepEqual(searchArticles(data, " "), []);
  assert.deepEqual(searchArticles(data, "不存在的报错000000"), []);
});

test("站点地图、文章与板块一致，内链有效，纠错地址不带筛选状态", () => {
  assert.equal(new Set(pages).size, pages.length);
  assert.equal(pages.length, 1 + 8 + articles.length);
  assert.equal((home.match(/issues\/new\?template=correction/g) || []).length, articles.length);
  for (const path of pages) {
    const html = read(path.slice(1)+"index.html");
    assert.equal(html.match(/<h1\b/g)?.length, 1, path);
    assert(html.includes(`rel="canonical" href="https://useoverseas.com${path}"`), path);
    assert.doesNotMatch(html, /(?:改区|改 Play 区).{0,5}12 个月|12 个月冷却期/);
    for (const [,url] of html.matchAll(/<a href="(\/[^"]+)"/g)) assert(pages.includes(url), url);
    for (const [,id] of html.matchAll(/<a href="#([^"]+)"/g)) assert(html.includes('id="'+id+'"'), id);
    for (const [,data] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(data);
    if (path === "/") continue;
    assert(!html.includes('class="site-mini"'));
    assert(!html.includes('<h3 class="post-title"'));
    if (!html.includes("<article ")) continue;
    const issue = html.match(/href="(https:\/\/github.com\/[^"]+\/issues\/new[^"]+)"/)[1];
    const params = new URL(issue.replaceAll("&amp;", "&")).searchParams;
    assert.deepEqual([...params.keys()], ["template","title"]);
    assert(params.get("title").includes(path.split("/")[2]));
  }
  assert.match(home, /至少等.{0,1} 90 天/);
  assert.match(home, /12 个月仅能换组一次/);
});

test("404 页不进站点地图、不被收录，站内链接有效", () => {
  const html = read("404.html");
  assert(!pages.includes("/404.html"));
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(html, /rel="canonical"/);
  assert.equal(html.match(/<h1\b/g)?.length, 1);
  for (const [,url] of html.matchAll(/<a href="(\/[^"]*)"/g)) {
    const [path, id] = url.split("#");
    assert(pages.includes(path), url);
    if (id) assert(home.includes(`id="${id}"`), url);
  }
});

test("部署时不发布仓库元数据、文档、脚本和测试", () => {
  const ignored = read(".assetsignore").split("\n").map(line => line.trim());
  for (const entry of [".git", ".github", "docs", "scripts", "tests", "wrangler.jsonc", "*.md"]) {
    assert(ignored.includes(entry), entry);
  }
});
