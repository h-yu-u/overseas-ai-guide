import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseContent } from "../scripts/lib/content.mjs";
import { readSource } from "../scripts/lib/guide-files.mjs";
import { checkItem, classifyPage, extractFacts, findFact, htmlToClauses, htmlToText, normalize, renderReport, staleClaims, staleItems }
  from "../scripts/lib/source-check.mjs";

const keys = clause => extractFacts(clause).map(fact => fact.key);
const found = (clause, source) => extractFacts(clause).map(fact => findFact(fact, normalize(source)));
const page = text => ({state: "ok", note: "", text: normalize(text)});

test("从正文里找出带单位的数字：价格与区间、百分比、时长、容量、倍数、人数、日期", () => {
  assert.deepEqual(keys("代充 ¥49–138/月，约 168–189 元"), ["money:cny/jpy:49", "money:cny/jpy:138", "money:cny:168", "money:cny:189"]);
  assert.deepEqual(keys("Ultra $99.99（5x），含 20TB、Flow 25,000 credits"),
    ["money:usd:99.99", "unit:times:5", "unit:tb:20", "unit:credits:25000"]);
  assert.deepEqual(keys("兑换费 0.9%，至少等 90 天，每 12 个月一次，最多 5 人"),
    ["percent:0.9", "unit:day:90", "unit:month:12", "unit:people:5"]);
  assert.deepEqual(keys("2025-01-31 停服；12-05 起；2026-10 月下旬；7 月下线；10–11 月"),
    ["date:2025-1-31", "date:-12-5", "date:2026-10-", "date:-7-", "date:-10-", "date:-11-"]);
  assert.deepEqual(keys("冻结 50U，先备 15–20 USDT，HK$50 起，700 卢比"),
    ["money:usd:50", "money:usdt/usd:15", "money:usdt/usd:20", "money:hkd:50", "money:inr:700"]);
  assert.equal(extractFacts("港区面额 HK$50 起")[0].raw, "HK$50", "报告里显示原文大小写");
});

test("编号、型号、等级和核对日期不算要核对的数字", () => {
  assert.deepEqual(keys("见指南 41 和指南 06；GPT-5 与 Tier3 月刷；VIP5 档；2026-12-20 核对"), []);
});

test("来源换一种写法也能对上；币种、单位或数值不同就对不上", () => {
  const source = "Google AI Pro US$19.99/month · 49元/月 · wait 90 days · up to 5 family members · 20 TB · 0.9 % fee · " +
    "December 5, 2025 · 2026年1月31日 · 复测 ¥134.44 与 ¥135.98 · 注册后 48h 内 · 月上限 18 USDS · 价格 ¥49-138";
  assert.deepEqual(found("Pro $19.99、¥49/月、90 天、最多 5 人、20TB、0.9%", source), Array(6).fill(true));
  assert.deepEqual(found("12-05 反馈，2026-01-31 停服，48 小时内，月上限 $18", source), Array(4).fill(true));
  assert.deepEqual(found("约 ¥134–136，代充 ¥138", source), [true, true, true], "整数价格认四舍五入，区间后一端也认");
  assert.deepEqual(found("¥19.99、$49、91 天、6 人、30TB、1.9%、$4.99", source), Array(7).fill(false));
});

test("来源网页转纯文本：去掉脚本和样式，保留描述与时间，解码实体", () => {
  const text = htmlToText(`<html><head><title>T</title><meta name="description" content="Plus $4.99"><style>p{}</style>
    <script>var price = "$999"</script></head><body><p>A&amp;B&nbsp;&#165;49</p><time datetime="2025-12-05">2 days ago</time></body></html>`);
  assert.match(text, /plus \$4\.99/);
  assert.match(text, /a&b ¥49/);
  assert.match(text, /2025-12-05/);
  assert.doesNotMatch(text, /999|p\{\}/);
  assert.deepEqual(htmlToClauses("<ul><li>先查 <b>Play 区</b>。再付款；</li><li>别囤卡</li></ul>"), ["先查 Play 区", "再付款", "别囤卡"]);
});

test("判断来源能不能用：失效、被拦截、内容过少、出错、跳转到其他网站", () => {
  const long = `<p>${"内容".repeat(300)}</p>`;
  const url = "https://example.com/a";
  assert.equal(classifyPage({url, status: 404, html: ""}).state, "dead");
  assert.equal(classifyPage({url, status: 403, html: "<title>Just a moment...</title>"}).state, "blocked");
  assert.equal(classifyPage({url, status: 200, contentType: "text/html", html: `<title>页面不存在</title>${long}`}).state, "dead");
  assert.equal(classifyPage({url, status: 200, contentType: "text/html", html: "<div id=app></div>"}).state, "thin");
  assert.equal(classifyPage({url, error: "30 秒超时"}).state, "error");
  const moved = classifyPage({url, status: 200, finalUrl: "https://other.example/x", contentType: "text/html", html: long});
  assert.deepEqual([moved.state, moved.note], ["ok", "跳转到 other.example"]);
});

test("逐条核对：来源找到、台账已记录、找不到、来源读不了；同一说法只算一次", () => {
  const pages = new Map([["https://a.example", page("Pro 档 $19.99/月，等 90 天")], ["https://b.example", {state: "blocked", note: "HTTP 403"}]]);
  const item = {clauses: ["Pro $19.99，等 90 天", "代充 ¥138", "每 12 个月换一次", "Pro $19.99"], urls: ["https://a.example"],
    ledger: ["成员每 12 个月只能更换一次家人群组"]};
  assert.deepEqual(checkItem(item, pages).map(fact => [fact.raw, fact.status]),
    [["$19.99", "found"], ["90 天", "found"], ["¥138", "missing"], ["12 个月", "ledger"]]);
  assert.deepEqual(checkItem({...item, urls: ["https://b.example"], ledger: []}, pages).map(fact => fact.status), Array(4).fill("unverifiable"));
});

test("过期提醒：文章按核对日期，只写到月份的按当月 1 日；台账按 last_verified", () => {
  const posts = [{number: "01", date: "2026-11-20"}, {number: "02", date: "2026-11-19"}, {number: "03", date: "2026-11"}, {number: "04", date: "2026-12"}];
  assert.deepEqual(staleItems(posts, "2026-12-20", 30).map(post => post.number), ["03", "02"]);
  const claims = [{claim: "甲", status: "有效", last_verified: "2026-09-20"}, {claim: "乙", status: "有效", last_verified: "2026-09-21"},
    {claim: "丙", status: "存疑", last_verified: "2026-01-01"}];
  assert.deepEqual(staleClaims(claims, "2026-12-20", 90).map(record => record.claim), ["甲"], "只提醒仍标「有效」的过期台账");
});

test("报告列出找不到出处的数字，区间只有一端找不到时注明是哪一端", () => {
  const facts = extractFacts("代充 ¥49–138/月").map((fact, i) => ({...fact, clause: "代充 ¥49–138/月", status: i ? "missing" : "found"}));
  const report = renderReport({date: "2026-12-20", scope: "1 篇文章", staleDays: 30, stale: [],
    results: [{item: {label: "指南 06 · 测试", path: "/gemini/x/"}, facts}],
    pages: new Map([["https://a.example", {state: "ok", note: ""}]]), refs: new Map([["https://a.example", new Set(["指南 06"])]])});
  assert.match(report, /找不到出处 1/);
  assert.match(report, /### 指南 06 · 测试（\/gemini\/x\/）\n- \*\*¥49-138\*\* — 「代充 ¥49–138\/月」（其中 138 找不到）/);
  assert.doesNotMatch(report, /不能当核对结论/);
});

test("还有来源没读到时，找不到的数字分开列；大半来源读不了时在开头提醒", () => {
  const urls = ["https://a.example", "https://b.example", "https://c.example"];
  const pages = new Map([[urls[0], page("无关内容")], [urls[1], {state: "error", note: "超时"}], [urls[2], {state: "blocked", note: "HTTP 403"}]]);
  const item = {label: "指南 06 · 测试", clauses: ["月费 $20"], ledger: []};
  const facts = checkItem({...item, urls}, pages);
  assert.deepEqual(facts.map(({status, unread}) => [status, unread]), [["missing", 2]]);
  assert.equal(checkItem({...item, urls: [urls[0]]}, pages)[0].unread, 0);
  const report = renderReport({date: "2026-12-20", scope: "1 篇文章", staleDays: 30, stale: [], results: [{item, facts}], pages,
    refs: new Map(urls.map(url => [url, new Set(["指南 06"])]))});
  assert.match(report, /只读到 1\/3 个来源，结果不能当核对结论/);
  assert.match(report, /还有来源没读到，先人工打开\n\n### 指南 06 · 测试（2 个来源没读到）/);
  assert.doesNotMatch(report, /来源都读到了/);
});

test("现有文章都能拆出正文和来源，核对脚本可以覆盖全部文章", () => {
  const {posts} = parseContent(readSource(), readFileSync("docs/claim-ledger.csv", "utf8"));
  for (const post of posts.values()) {
    assert.match(post.sourceLinks, /href="https?:\/\//, `指南 ${post.number} 没有来源链接`);
    assert(htmlToClauses(post.verdict).length, `指南 ${post.number} 没有结论`);
  }
});
