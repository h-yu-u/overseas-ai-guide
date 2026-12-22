#!/usr/bin/env node
// UseOverseas 命令行筛选，不在这里另写任何材料规则。匹配代码是同目录的 finder.mjs、finder-decision.mjs
// （由仓库的 scripts/sync.mjs 从 src/ 同名文件复制，不要手改），随 Skill 一起安装。
// 线上只下载两份 JSON 数据：finder-rules.json（规则）和 search.json（指南索引），缓存 1 小时；不下载、不执行线上脚本。
// 在仓库里运行、传 --local 或设置 USEOVERSEAS_LOCAL_DIR 时改读本地的这两份 JSON。零依赖，需要 Node.js 18+。
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NO_GUIDE_TEXT, RULES, findArticles, matchPlans } from "./finder.mjs";
import { GROUP_LABELS, finderDecision, resultSummary, riskPoints } from "./finder-decision.mjs";

const ORIGIN = "https://useoverseas.com";
const RULES_FILE = "finder-rules.json", SEARCH_FILE = "search.json";
const FILES = [RULES_FILE, SEARCH_FILE];
const TTL_MS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 15_000;
const COMMANDS = new Set(["filter", "search", "list", "help"]);

const HELP = `UseOverseas 开通方案筛选（规则来自 ${ORIGIN}，完全免费、无需 API key）

用法：
  node cli.mjs filter --ai <平台> --have <材料> [--self-checked] [--json] [--url-only]
  node cli.mjs search <关键词> [--limit 5] [--json]
  node cli.mjs list [--json]

子命令：
  filter   按已有材料筛选开通路线（直接传 --ai / --have 时也按 filter 处理）
  search   检索站内指南，和首页搜索框同一套匹配规则
  list     列出可用的平台 ID 和材料 ID

选项：
  --ai <ids>        平台，逗号分隔或重复传入，如 claude,gpt；省略则比较全部平台
  --have <ids>      已有材料，逗号分隔或重复传入，见 list
  --self-checked    用户已在官网自行核对地区与账号资格
  --limit <n>       search 返回条数，默认 5
  --json            输出结构化 JSON
  --url-only        filter 只输出官网复现链接
  --local [<目录>]  读本地仓库文件而不是线上；不带目录时自动查找仓库根目录
  --refresh         忽略缓存，强制重新拉取线上规则
  --offline         只用本地缓存，不联网
  -h, --help        显示本帮助

环境变量：
  USEOVERSEAS_LOCAL_DIR   本地仓库根目录（等同 --local）
  XDG_CACHE_HOME          缓存根目录，缓存放在其下的 useoverseas/

退出码：0 成功；1 参数错误；2 规则或数据加载失败。`;

class CliError extends Error {
  constructor(message, { code = 1, details = {} } = {}) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

// ---------- 参数 ----------
const VALUE_OPTIONS = new Set(["ai", "have", "limit"]);
const BOOL_OPTIONS = new Set(["self-checked", "json", "url-only", "refresh", "offline", "help"]);

function parseArgs(argv) {
  const opts = { ai: [], have: [], json: false, selfChecked: false, urlOnly: false, refresh: false, offline: false, help: false };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h") { opts.help = true; continue; }
    if (!arg.startsWith("--") || arg === "--") {
      if (arg === "--") { positional.push(...argv.slice(i + 1)); break; }
      positional.push(arg);
      continue;
    }
    let name = arg.slice(2), value;
    const eq = name.indexOf("=");
    if (eq >= 0) { value = name.slice(eq + 1); name = name.slice(0, eq); }
    if (name === "local") {
      if (value === undefined && argv[i + 1] !== undefined && !argv[i + 1].startsWith("-") && (existsSync(resolve(argv[i + 1])) || !COMMANDS.has(argv[i + 1]))) {
        value = argv[++i];
      }
      opts.local = value === undefined ? true : value;
      continue;
    }
    if (VALUE_OPTIONS.has(name)) {
      if (value === undefined) {
        value = argv[++i];
        if (value === undefined || (value.startsWith("--"))) throw new CliError(`--${name} 缺少取值`);
      }
      if (name === "limit") opts.limit = value;
      else opts[name].push(...value.split(/[,，]/).map(s => s.trim()).filter(Boolean));
      continue;
    }
    if (BOOL_OPTIONS.has(name)) {
      if (value !== undefined && value !== "true" && value !== "false") throw new CliError(`--${name} 不接受取值`);
      const on = value !== "false";
      if (name === "self-checked") opts.selfChecked = on;
      else if (name === "url-only") opts.urlOnly = on;
      else opts[name] = on;
      continue;
    }
    throw new CliError(`未知选项 --${name}，用 --help 查看用法`);
  }
  let command = "filter";
  if (positional.length && COMMANDS.has(positional[0])) command = positional.shift();
  else if (positional.length && opts.ai.length === 0 && opts.have.length === 0) {
    throw new CliError(`未知子命令 ${positional[0]}，可用：filter、search、list`);
  }
  opts.command = command;
  opts.positional = positional;
  return opts;
}

const unique = list => [...new Set(list)];

// ---------- 规则与数据加载 ----------
// 两份数据在仓库的 public/ 里。--local 写仓库根目录，或直接写数据所在的目录都可以。
const dataDir = dir => [join(dir, "public"), dir].find(path => FILES.every(file => existsSync(join(path, file)))) ?? null;

function findRepoData(start) {
  let dir = resolve(start);
  for (;;) {
    const data = dataDir(dir);
    if (data && existsSync(join(dir, "src", "index.html"))) return data;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function localDir(opts) {
  if (typeof opts.local === "string") {
    const dir = dataDir(resolve(opts.local));
    if (!dir) throw new CliError(`--local ${opts.local} 下找不到 ${FILES.join("、")}`, { code: 2 });
    return dir;
  }
  if (process.env.USEOVERSEAS_LOCAL_DIR) {
    const dir = dataDir(resolve(process.env.USEOVERSEAS_LOCAL_DIR));
    if (!dir) throw new CliError(`USEOVERSEAS_LOCAL_DIR=${process.env.USEOVERSEAS_LOCAL_DIR} 下找不到 ${FILES.join("、")}`, { code: 2 });
    return dir;
  }
  if (opts.local === true) {
    const dir = findRepoData(process.cwd()) || findRepoData(dirname(fileURLToPath(import.meta.url)));
    if (!dir) throw new CliError("--local 没有找到仓库根目录，请写成 --local <目录>", { code: 2 });
    return dir;
  }
  // Skill 装在仓库里（skills/useoverseas/scripts/）时直接用仓库文件，离线也能跑。
  return findRepoData(dirname(fileURLToPath(import.meta.url)));
}

const cacheDir = () => join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "useoverseas");

function readCached(file) {
  const path = join(cacheDir(), file);
  try {
    return { text: readFileSync(path, "utf8"), mtime: statSync(path).mtimeMs };
  } catch {
    return null;
  }
}

function writeCached(file, text) {
  mkdirSync(cacheDir(), { recursive: true });
  const path = join(cacheDir(), file);
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, text);
  renameSync(tmp, path);
}

async function fetchText(file) {
  const response = await fetch(`${ORIGIN}/${file}`, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { "user-agent": "useoverseas-skill-cli" } });
  if (!response.ok) throw new Error(`${ORIGIN}/${file} HTTP ${response.status}`);
  return response.text();
}

// 下载或缓存的内容都先核对结构再用，格式不对就报错，不带着残缺规则给出结论。
const isText = value => typeof value === "string";
const isList = (value, ok) => Array.isArray(value) && value.every(ok);
const isMap = (value, ok) => value !== null && typeof value === "object" && !Array.isArray(value) && Object.values(value).every(ok);
const isKeys = value => isList(value, isText);
const isTrigger = value => isMap(value, () => true) && ["all", "any", "none"].every(key => value[key] === undefined || isKeys(value[key]));
const isNeed = value => Array.isArray(value) && value.length === 2 && isText(value[0]) && isList(value[1], isKeys);
// 每个需求都有「还缺」的指南表，付款需求的每种组合都写明了指南（没有就是空列表）。
const hasGuides = (plan, rules) => isKeys(plan.guides) && plan.needs.every(([label, ways]) => Object.hasOwn(rules.gapPosts, label) &&
  (!rules.payNeeds.includes(label) || ways.every(way => isKeys(plan.payGuides?.[way.join("+")]))));
const hasTexts = (value, keys) => isMap(value, () => true) && keys.every(key => isText(value[key]));

function parseData(texts) {
  const rules = JSON.parse(texts[RULES_FILE]);
  if (!Number.isInteger(rules?.version)) throw new Error(`${RULES_FILE} 缺少版本号`);
  if (rules.version !== RULES.version) {
    throw new CliError(`筛选规则是第 ${rules.version} 版，本 Skill 只支持第 ${RULES.version} 版。请重新安装或更新 Skill，或直接用网页筛选：${ORIGIN}/#finder`,
      { code: 2, details: { rulesVersion: rules.version, supportedVersion: RULES.version } });
  }
  const rulesOk = isMap(rules.labels, isText) && isKeys(rules.cards) && isMap(rules.ecoSignals, isKeys) && isKeys(rules.payNeeds) &&
    isMap(rules.gapPosts, byAi => isMap(byAi, n => n === null || isText(n))) && isList(rules.bridges, item => hasTexts(item, ["need", "text"]) && isTrigger(item.trigger)) &&
    isList(rules.plans, plan => hasTexts(plan, ["ai", "aiName", "board", "title", "cost", "risk"]) && isList(plan.needs, isNeed) && hasGuides(plan, rules) &&
      (plan.eco === undefined || Object.hasOwn(rules.ecoSignals, plan.eco))) && rules.plans.length > 0 &&
    isList(rules.cautions, plan => hasTexts(plan, ["title", "risk", "postLabel"]) && isKeys(plan.ais) && isTrigger(plan.trigger)) &&
    (rules.regions === undefined || isMap(rules.regions, isText));
  if (!rulesOk) throw new Error(`${RULES_FILE} 格式不对`);
  const posts = JSON.parse(texts[SEARCH_FILE]);
  // path 会拼进给用户的链接，只收站内的「/主题/文章/」。
  if (!isList(posts, post => hasTexts(post, ["title", "text", "board", "path"]) && /^\/[\w-]+\/[\w-]+\/$/.test(post.path)) || !posts.length) {
    throw new Error(`${SEARCH_FILE} 格式不对`);
  }
  return { rules, posts };
}

async function loadData(opts) {
  const dir = localDir(opts);
  if (dir) {
    const texts = Object.fromEntries(FILES.map(file => [file, readFileSync(join(dir, file), "utf8")]));
    return { ...parseData(texts), source: { type: "local", dir }, cacheStale: false };
  }
  const cached = Object.fromEntries(FILES.map(file => [file, readCached(file)]));
  const complete = FILES.every(file => cached[file]);
  const fresh = complete && FILES.every(file => Date.now() - cached[file].mtime < TTL_MS);
  const fromCache = cacheStale => ({
    ...parseData(Object.fromEntries(FILES.map(file => [file, cached[file].text]))),
    source: { type: "cache", origin: ORIGIN, cacheDir: cacheDir() }, cacheStale
  });
  if (opts.offline) {
    if (!complete) throw new CliError(`--offline 但缓存不完整（${cacheDir()}），请先联网运行一次`, { code: 2 });
    return fromCache(!fresh);
  }
  if (fresh && !opts.refresh) {
    // 缓存损坏，或是更新 Skill 之前留下的旧版规则时，重新下载。
    try { return fromCache(false); } catch (error) { process.emitWarning(`本地缓存不可用（${error.message}），重新下载`); }
  }
  let texts, data;
  try {
    const fetched = await Promise.all(FILES.map(fetchText));
    texts = Object.fromEntries(FILES.map((file, i) => [file, fetched[i]]));
    data = parseData(texts);
  } catch (error) {
    // 线上规则已换版本：旧缓存只会越来越旧，直接提示更新 Skill。
    if (error instanceof CliError) throw error;
    if (!complete) throw new CliError(`无法从 ${ORIGIN} 获取规则，且本地没有可用缓存：${error.message}`, { code: 2 });
    process.emitWarning(`无法从 ${ORIGIN} 更新规则（${error.message}），改用本地旧缓存`);
    return fromCache(true);
  }
  for (const file of FILES) {
    try { writeCached(file, texts[file]); } catch (error) { process.emitWarning(`写入缓存失败：${error.message}`); }
  }
  return { ...data, source: { type: "cdn", origin: ORIGIN, cacheDir: cacheDir() }, cacheStale: false };
}

// ---------- 输出整理 ----------
const platforms = plans => {
  const seen = new Map();
  for (const plan of plans) if (!seen.has(plan.ai)) seen.set(plan.ai, plan.aiName);
  return [...seen].map(([id, name]) => ({ id, name }));
};

function guideIndex(posts) {
  const byNumber = new Map(posts.map(post => [String(post.n), post]));
  return numbers => [...new Set(numbers)].map(n => {
    const post = byNumber.get(n);
    return post ? { number: n, title: post.title, url: ORIGIN + post.path } : { number: n };
  });
}

function routeItem(item, guides) {
  const plan = item.plan;
  const refs = guides(item.guides);
  const out = {
    ai: plan.ai,
    aiName: plan.aiName,
    title: plan.title,
    cost: plan.cost,
    matched: item.matched,
    guideLabel: "指南 " + item.guides.join(" / "),
    guides: refs,
    guideUrl: refs[0]?.url || ORIGIN + "/" + plan.board + "/"
  };
  if (item.noPayGuide) out.guideNote = NO_GUIDE_TEXT;
  if (item.missing.length) {
    out.missingCount = item.missing.length;
    out.gaps = item.missing.map(need => {
      const gap = { need };
      const n = item.gapGuides[need];
      if (n) gap.guide = guides([n])[0];
      if (item.bridges?.[need]) gap.bridge = item.bridges[need];
      return gap;
    });
  }
  out.risk = plan.risk;
  return out;
}

function cautionItem(item, guides) {
  const plan = item.plan;
  const refs = guides(String(plan.postLabel || "").match(/\d+/g) || []);
  return { aiName: plan.aiName, title: plan.title, why: plan.why, cost: plan.cost, risk: plan.risk, guideLabel: plan.postLabel, guides: refs, guideUrl: refs[0]?.url };
}

function webUrl(ais, have) {
  const url = new URL(ORIGIN + "/");
  if (ais.length) url.searchParams.set("ai", ais.join(","));
  if (have.length) url.searchParams.set("have", have.join(","));
  url.hash = "finder";
  return url.href;
}

function checkIds(values, valid, flag, label) {
  const bad = values.filter(value => !valid.includes(value));
  if (bad.length) {
    throw new CliError(`无效的 ${flag} 取值：${bad.join("、")}。可用${label}：${valid.join("、")}`, { details: { invalid: bad, [`valid${flag === "--ai" ? "Ais" : "Have"}`]: valid } });
  }
}

const DECISION_TEXT = {
  choose: "还没选平台：先确定想开通哪个平台，再看对应路线。",
  compare: "选了多个平台：各平台要求不同，逐个平台核对。",
  eligibility: "先别付款：先核对平台支持地区和账号资格。",
  checkout: "材料匹配，且已自行核对资格：下一步核对结算页。",
  "verify-route": "材料匹配，但路线待核实：先看指南里的适用条件。",
  missing: "已自行核对资格，但目前没有材料齐全的路线：先看最接近的路线还缺什么。",
  "no-route": "暂无匹配路线：调整材料或查阅站内指南。"
};

// ---------- 子命令 ----------
function runList(opts, { rules, source, cacheStale }) {
  const ais = platforms(rules.plans);
  const materials = Object.entries(rules.labels).map(([id, label]) => ({ id, label }));
  if (opts.json) return print({ ais, materials, source, cacheStale });
  const lines = ["平台（--ai）：", ...ais.map(a => `  ${a.id.padEnd(16)}${a.name}`), "", "材料（--have）：", ...materials.map(m => `  ${m.id.padEnd(16)}${m.label}`)];
  console.log(lines.join("\n"));
}

function runFilter(opts, { rules, posts, source, cacheStale }) {
  const ais = unique(opts.ai), have = unique(opts.have);
  const validAis = platforms(rules.plans).map(a => a.id);
  const validHave = Object.keys(rules.labels);
  checkIds(ais, validAis, "--ai", "平台");
  checkIds(have, validHave, "--have", "材料");
  const url = webUrl(ais, have);
  if (opts.urlOnly) return console.log(url);
  if (!ais.length && !have.length) throw new CliError("请至少传 --ai 或 --have，例如 filter --ai claude --have apple_id,apple_gift --json");

  const groups = matchPlans(ais, have, opts.selfChecked && ais.length === 1 ? ais[0] : "", rules);
  const state = finderDecision(ais, groups, opts.selfChecked);
  const guides = guideIndex(posts);
  const confirmed = groups.confirmed.map(item => routeItem(item, guides));
  const pending = groups.pending.map(item => routeItem(item, guides));
  const missing = groups.missing.map(item => routeItem(item, guides));
  const notes = groups.notes.map(item => cautionItem(item, guides));
  const risks = groups.risks.map(item => cautionItem(item, guides));
  const result = {
    decision: state,
    decisionText: DECISION_TEXT[state] || "",
    summary: resultSummary(ais, groups, opts.selfChecked).text,
    // 旧缓存里的规则可能还没有 regions。
    regions: ais.filter(id => rules.regions?.[id]).map(id => ({ ai: id, name: platforms(rules.plans).find(a => a.id === id).name, text: rules.regions[id] })),
    webUrl: url,
    ais,
    have,
    selfChecked: opts.selfChecked,
    matched: [...confirmed, ...pending],
    confirmed,
    pending,
    missing,
    notes,
    risks,
    source,
    cacheStale
  };
  if (opts.json) return print(result);

  const label = id => rules.labels[id];
  const aiName = id => platforms(rules.plans).find(a => a.id === id)?.name || id;
  const lines = [];
  lines.push(`平台：${ais.length ? ais.map(aiName).join("、") : "全部平台"}｜材料：${have.length ? have.map(label).join("、") : "未选"}`);
  lines.push(`结论：${result.decisionText}`, `汇总：${result.summary}`);
  for (const region of result.regions) lines.push(`地区：${region.name} ${region.text}`);
  const section = (title, items, gap) => {
    if (!items.length) return;
    lines.push("", `${title}（${items.length} 条）`);
    items.forEach((item, i) => {
      lines.push(`${i + 1}. [${item.aiName}] ${item.title}${item.cost && item.cost !== "—" ? "｜" + item.cost : ""}`);
      if (item.matched.length) lines.push(`   已匹配：${item.matched.join("、")}`);
      for (const g of item.gaps || []) {
        lines.push(`   还缺：${g.need}${g.guide?.url ? `（指南 ${g.guide.number} ${g.guide.url}）` : ""}`);
        if (g.bridge) lines.push(`   ${g.bridge}`);
      }
      if (!gap && item.guides.length) lines.push(`   指南：${item.guides.map(g => `${g.number} ${g.url}`).join("；")}`);
      if (!gap && item.guideNote) lines.push(`   ${item.guideNote}`);
      if (item.risk) lines.push(`   要注意：${gap ? riskPoints(item.risk)[0] : item.risk}`);
    });
  };
  section(`${GROUP_LABELS.matched} · 资格已自行核对`, confirmed);
  section(`${GROUP_LABELS.matched} · 资格待核对`, pending);
  section(GROUP_LABELS.missing, missing, true);
  const caution = (title, items) => {
    if (!items.length) return;
    lines.push("", `${title}（${items.length} 条）`);
    items.forEach((item, i) => {
      lines.push(`${i + 1}. ${item.title}`);
      if (item.risk) lines.push(`   ${item.risk}`);
      if (item.guides.length) lines.push(`   指南：${item.guides.map(g => `${g.number} ${g.url}`).join("；")}`);
    });
  };
  caution(GROUP_LABELS.notes, notes);
  caution(GROUP_LABELS.risks, risks);
  lines.push("", `在官网查看：${url}`, "材料匹配只核对付款与账号条件，不含地区资格与实时风控，付款前请在官方结算页核对。");
  if (cacheStale) lines.push("注意：线上规则暂时拉取失败或处于离线模式，本次使用的是本地旧缓存。");
  console.log(lines.join("\n"));
}

function runSearch(opts, { posts, source, cacheStale }) {
  const query = opts.positional.join(" ").trim();
  if (!query) throw new CliError("search 需要关键词，例如 search \"Apple Pay\" --json");
  let limit = 5;
  if (opts.limit !== undefined) {
    limit = Number(opts.limit);
    if (!Number.isInteger(limit) || limit < 1) throw new CliError(`--limit 需要正整数，收到：${opts.limit}`);
  }
  const {posts: all, loose} = findArticles(posts, query);
  const results = all.slice(0, limit).map(post => ({
    number: String(post.n),
    title: post.title,
    board: post.board,
    summary: summarize(post),
    url: ORIGIN + post.path
  }));
  if (opts.json) return print({ query, total: all.length, loose, results, source, cacheStale });
  if (!results.length) return console.log(`没有找到与「${query}」相关的指南。`);
  if (loose) console.log("没有完全对上的指南，下面是按关键词找到的相近内容：");
  console.log(results.map((r, i) => `${i + 1}. 指南 ${r.number} · ${r.title}\n   ${r.url}`).join("\n"));
}

function summarize(post) {
  const text = String(post.text || "");
  const at = text.indexOf("先说结论");
  const body = (at >= 0 ? text.slice(at) : text).replace(/\s+/g, " ").trim();
  return body.length > 120 ? body.slice(0, 120) + "…" : body;
}

const print = value => console.log(JSON.stringify(value, null, 2));

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  if (opts.help || opts.command === "help") {
    console.log(HELP);
    return;
  }
  try {
    if (opts.command === "search" && opts.urlOnly) throw new CliError("--url-only 只用于 filter");
    const data = await loadData(opts);
    if (opts.command === "list") return runList(opts, data);
    if (opts.command === "search") return runSearch(opts, data);
    if (opts.positional.length) throw new CliError(`filter 不接受多余参数：${opts.positional.join(" ")}`);
    return runFilter(opts, data);
  } catch (error) {
    const code = error instanceof CliError ? error.code : 2;
    const message = error instanceof CliError ? error.message : `加载或运行失败：${error.message}`;
    if (opts.json) print({ error: message, ...(error.details || {}) });
    else console.error(message);
    process.exitCode = code;
  }
}

await main();
