// 来源核对：抓取文章引用的来源和关联台账的来源，检查正文里带单位的数字（价格、天数、百分比、日期等）能不能在来源里找到。
// 范围按 src/guides/ 和 src/finder.mjs 自动生成：每篇文章、每个主题的要点、「帮我选」的每个条目。新增内容不用另外登记。
//
// 用法：node scripts/check-sources.mjs [选项]
//   --post 06,12      只查这几篇（文章编号）
//   --board gemini    只查一个主题：主题要点、该主题的文章和「帮我选」条目
//   --refresh         忽略缓存，全部重新抓取（默认复用 24 小时内的缓存）
//   --offline         只用缓存，不联网
//   --stale-days 30   文章核对日期早于多少天算过期，默认 30（台账按 docs/RESEARCH.md 固定 90 天）
//   --strict          有找不到出处的数字或失效来源时以退出码 1 结束，给定时任务用
//
// 报告打印到终端，同时写入 .cache/source-report.md 和 .cache/source-report.json。
// 需要联网，不进 CI。来源页缓存在 .cache/sources/，.gitignore 已排除 .cache。
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { CAUTIONS, PLANS, planGuides } from "../src/finder.mjs";
import { parseContent } from "./lib/content.mjs";
import { readSource } from "./lib/guide-files.mjs";
import { checkItem, classifyPage, decodeEntities, htmlToClauses, renderReport, staleClaims, staleItems } from "./lib/source-check.mjs";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));

const usage = "用法：node scripts/check-sources.mjs [--post 06,12] [--board gemini] [--refresh | --offline] [--stale-days 30] [--strict]";
const args = process.argv.slice(2), options = {};
for (let i = 0; i < args.length; i++) {
  const name = args[i].replace(/^--/, "");
  if (["refresh", "offline", "strict"].includes(name)) options[name] = true;
  else if (["post", "board", "stale-days"].includes(name) && args[i + 1] && !args[i + 1].startsWith("--")) options[name] = args[++i];
  else { console.error(`无法识别的参数：${args[i]}\n${usage}`); process.exit(2); }
}
const staleDays = Number(options["stale-days"] ?? 30);
if (!Number.isInteger(staleDays) || staleDays < 1) { console.error(`--stale-days 需要正整数\n${usage}`); process.exit(2); }

const read = path => readFileSync(path, "utf8");
const unique = list => [...new Set(list)];
const {boards, posts, claims} = parseContent(readSource(), read("docs/claim-ledger.csv"));
const links = html => [...html.matchAll(/href="(https?:\/\/[^"]+)"/g)].map(match => decodeEntities(match[1]));
const ledgerFor = numbers => claims.filter(record => record.status === "有效" && record.ids.some(id => numbers.includes(id)));

// 每项内容：要核对的句子、可用的来源网址、关联台账记录的说法原文。
const postItem = post => {
  const ledger = ledgerFor([post.number]);
  return {kind: "post", short: `指南 ${post.number}`, label: `指南 ${post.number} · ${post.shortTitle}`, path: post.path,
    board: post.board.key, number: post.number,
    clauses: [post.titleHtml, post.verdict, ...post.sections.map(([, list]) => list), post.forWhom].flatMap(htmlToClauses),
    urls: unique([...links(post.sourceLinks), ...ledger.map(record => record.source_urls)]), ledger: ledger.map(record => record.claim)};
};
const postItems = [...posts.values()].map(postItem);
const sourcesOf = numbers => {
  const related = postItems.filter(item => numbers.includes(item.number));
  return {urls: unique(related.flatMap(item => item.urls)), ledger: unique(related.flatMap(item => item.ledger))};
};
const boardItems = boards.map(board => ({kind: "board", short: `${board.name}主题要点`, label: `${board.name}主题要点`, path: board.path,
  board: board.key, clauses: htmlToClauses(board.head + board.rest), ...sourcesOf(board.posts.map(post => post.number))}));
const finderItems = [...PLANS, ...CAUTIONS].map(entry => ({kind: "finder", short: `帮我选「${entry.title}」`, label: `帮我选「${entry.title}」`,
  board: entry.board, clauses: [entry.cost, entry.risk].filter(Boolean).flatMap(htmlToClauses),
  ...sourcesOf(unique((entry.guides ? planGuides(entry) : entry.postLabel.match(/\d+/g)).map(n => n.padStart(2, "0"))
    .concat(posts.get(entry.post)?.number ?? [])))}));

let items = [...postItems, ...boardItems, ...finderItems];
if (options.post) {
  const wanted = options.post.split(",").map(n => n.trim().padStart(2, "0"));
  const unknown = wanted.filter(n => !postItems.some(item => item.number === n));
  if (unknown.length) { console.error(`没有这些编号的文章：${unknown.join("、")}`); process.exit(2); }
  items = postItems.filter(item => wanted.includes(item.number));
}
if (options.board) {
  if (!boards.some(board => board.key === options.board)) { console.error(`没有这个主题：${options.board}（可选 ${boards.map(b => b.key).join(" ")}）`); process.exit(2); }
  items = items.filter(item => item.board === options.board);
}

// 抓取：同一网站逐个请求，最多 6 个网站同时进行；失败或 5xx 隔 2 秒重试一次。
const CACHE = ".cache/sources", MAX_AGE = 24 * 3600 * 1000;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const cacheFile = url => `${CACHE}/${createHash("sha256").update(url).digest("hex").slice(0, 20)}.json.gz`;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function download(url) {
  try {
    const response = await fetch(url, {redirect: "follow", signal: AbortSignal.timeout(30000),
      headers: {"user-agent": UA, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8", "accept-language": "zh-CN,zh;q=0.9,en;q=0.8"}});
    const bytes = Buffer.from(await response.arrayBuffer());
    const contentType = response.headers.get("content-type") ?? "";
    const charset = (contentType.match(/charset=["']?([\w-]+)/i) ?? bytes.subarray(0, 4096).toString("latin1").match(/<meta[^>]+charset=["']?([\w-]+)/i))?.[1] ?? "utf-8";
    let html;
    try { html = new TextDecoder(charset).decode(bytes); } catch { html = bytes.toString("utf8"); }
    return {url, status: response.status, finalUrl: response.url, contentType, html};
  } catch (error) {
    return {url, error: error.name === "TimeoutError" ? "30 秒超时" : `${error.cause?.code ?? error.name}：${error.cause?.message ?? error.message}`};
  }
}

async function load(url) {
  const file = cacheFile(url);
  const hit = existsSync(file) ? JSON.parse(gunzipSync(readFileSync(file))) : null;
  if (options.offline) return hit ?? {url, error: "离线模式下没有缓存"};
  if (hit && !options.refresh && !hit.error && hit.status < 500 && Date.now() - hit.fetchedAt < MAX_AGE) return hit;
  let page = await download(url);
  if (page.error || page.status >= 500) { await sleep(2000); page = await download(url); }
  // 这次没抓到时不覆盖以前抓到的内容，--offline 还能用；报告照实写这次出错。
  const failed = result => Boolean(result.error) || result.status >= 500;
  if (!failed(page) || !hit || failed(hit)) writeFileSync(file, gzipSync(JSON.stringify({...page, fetchedAt: Date.now()})));
  return page;
}

async function fetchAll(urls) {
  mkdirSync(CACHE, {recursive: true});
  const groups = new Map();
  for (const url of urls) {
    const host = new URL(url).hostname;
    groups.set(host, [...(groups.get(host) ?? []), url]);
  }
  const queue = [...groups.values()], pages = new Map();
  let done = 0;
  const worker = async () => {
    while (queue.length) for (const url of queue.shift()) {
      pages.set(url, classifyPage(await load(url)));
      if (process.stderr.isTTY) process.stderr.write(`\r抓取来源 ${++done}/${urls.length}`);
    }
  };
  await Promise.all(Array.from({length: 6}, worker));
  if (process.stderr.isTTY) process.stderr.write("\n");
  return new Map(urls.map(url => [url, pages.get(url)]));
}

const urls = unique(items.flatMap(item => item.urls));
const pages = await fetchAll(urls);
const refs = new Map(urls.map(url => [url, new Set(items.filter(item => item.urls.includes(url) && item.kind === "post").map(item => item.short))]));
for (const [url, set] of refs) if (!set.size) items.filter(item => item.urls.includes(url)).forEach(item => set.add(item.short));

const today = new Intl.DateTimeFormat("sv-SE", {timeZone: "Asia/Shanghai"}).format(new Date());
const results = items.map(item => ({item, facts: checkItem(item, pages)}));
const checkedPosts = [...posts.values()].filter(post => items.some(item => item.kind === "post" && item.number === post.number));
const stale = staleItems(checkedPosts, today, staleDays);
const checkedNumbers = checkedPosts.map(post => post.number);
const staleLedger = staleClaims(claims.filter(record => record.ids.some(id => checkedNumbers.includes(id))), today, 90);
const count = kind => items.filter(item => item.kind === kind).length;
const scope = [[count("post"), "篇文章"], [count("board"), "个主题要点"], [count("finder"), "条「帮我选」"]]
  .filter(([n]) => n).map(([n, unit]) => `${n} ${unit}`).join("、");
const report = renderReport({date: today, scope, results, pages, refs, stale, staleDays, staleLedger});

writeFileSync(".cache/source-report.md", report + "\n");
writeFileSync(".cache/source-report.json", JSON.stringify({
  date: today, scope,
  pages: Object.fromEntries([...pages].map(([url, {state, note, title}]) => [url, {state, note, title}])),
  items: results.map(({item, facts}) => ({label: item.label, path: item.path, urls: item.urls,
    facts: facts.map(({raw, key, clause, status, url, unread}) => ({raw, key, clause, status, url, unread}))})),
  stale: stale.map(({number, title, date}) => ({number, title, date})),
  staleLedger: staleLedger.map(({claim, last_verified, post_ids}) => ({claim, last_verified, post_ids})),
}, null, 2) + "\n");
console.log(report);
console.error(`\n报告已保存到 .cache/source-report.md（另有 JSON 版 .cache/source-report.json）`);

const missing = results.some(({facts}) => facts.some(fact => fact.status === "missing"));
const dead = [...pages.values()].some(page => page.state === "dead");
if (options.strict && (missing || dead)) process.exitCode = 1;
