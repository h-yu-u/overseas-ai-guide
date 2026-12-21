#!/usr/bin/env node
// UseOverseas 命令行筛选：复用 useoverseas.com 线上（或本仓库）的 finder.mjs、finder-decision.mjs 和 search.json，
// 不在这里另写任何材料规则。默认从 https://useoverseas.com/ 拉取规则并在本地缓存 1 小时；
// 在仓库里运行、传 --local 或设置 USEOVERSEAS_LOCAL_DIR 时直接读本地文件。零依赖，需要 Node.js 18+。
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ORIGIN = "https://useoverseas.com";
const FILES = ["finder.mjs", "finder-decision.mjs", "search.json"];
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
function isRepoRoot(dir) {
  return FILES.every(file => existsSync(join(dir, file)));
}

function findRepoRoot(start) {
  let dir = resolve(start);
  for (;;) {
    if (isRepoRoot(dir) && existsSync(join(dir, "src", "index.html"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function localDir(opts) {
  if (typeof opts.local === "string") {
    const dir = resolve(opts.local);
    if (!isRepoRoot(dir)) throw new CliError(`--local ${opts.local} 下找不到 ${FILES.join("、")}`, { code: 2 });
    return dir;
  }
  if (process.env.USEOVERSEAS_LOCAL_DIR) {
    const dir = resolve(process.env.USEOVERSEAS_LOCAL_DIR);
    if (!isRepoRoot(dir)) throw new CliError(`USEOVERSEAS_LOCAL_DIR=${process.env.USEOVERSEAS_LOCAL_DIR} 下找不到 ${FILES.join("、")}`, { code: 2 });
    return dir;
  }
  if (opts.local === true) {
    const dir = findRepoRoot(process.cwd()) || findRepoRoot(dirname(fileURLToPath(import.meta.url)));
    if (!dir) throw new CliError("--local 没有找到仓库根目录，请写成 --local <目录>", { code: 2 });
    return dir;
  }
  // Skill 装在仓库里（skills/useoverseas/scripts/）时直接用仓库文件，离线也能跑。
  return findRepoRoot(dirname(fileURLToPath(import.meta.url)));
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
  const text = await response.text();
  if (file.endsWith(".json")) JSON.parse(text);
  else if (!/\bexport\b/.test(text)) throw new Error(`${ORIGIN}/${file} 返回的不是脚本`);
  return text;
}

async function loadData(opts) {
  const dir = localDir(opts);
  if (dir) {
    const texts = Object.fromEntries(FILES.map(file => [file, readFileSync(join(dir, file), "utf8")]));
    return { texts, files: Object.fromEntries(FILES.map(file => [file, join(dir, file)])), source: { type: "local", dir }, cacheStale: false };
  }
  const cached = Object.fromEntries(FILES.map(file => [file, readCached(file)]));
  const complete = FILES.every(file => cached[file]);
  const fresh = complete && FILES.every(file => Date.now() - cached[file].mtime < TTL_MS);
  let texts, stale = false, from = "cache";
  if (opts.offline) {
    if (!complete) throw new CliError(`--offline 但缓存不完整（${cacheDir()}），请先联网运行一次`, { code: 2 });
    texts = Object.fromEntries(FILES.map(file => [file, cached[file].text]));
    stale = !fresh;
  } else if (fresh && !opts.refresh) {
    texts = Object.fromEntries(FILES.map(file => [file, cached[file].text]));
  } else {
    try {
      const fetched = await Promise.all(FILES.map(fetchText));
      texts = Object.fromEntries(FILES.map((file, i) => [file, fetched[i]]));
      from = "network";
      for (const file of FILES) {
        try { writeCached(file, texts[file]); } catch (error) { process.emitWarning(`写入缓存失败：${error.message}`); }
      }
    } catch (error) {
      if (!complete) throw new CliError(`无法从 ${ORIGIN} 获取规则，且本地没有可用缓存：${error.message}`, { code: 2 });
      texts = Object.fromEntries(FILES.map(file => [file, cached[file].text]));
      stale = true;
      process.emitWarning(`无法从 ${ORIGIN} 更新规则（${error.message}），改用本地旧缓存`);
    }
  }
  // 模块按文件路径缓存，放进按内容区分的目录，规则更新后不会读到旧模块。
  const tag = Buffer.from(FILES.map(file => texts[file]).join("\n")).toString("base64url").slice(0, 8) +
    String(FILES.reduce((h, file) => [...texts[file]].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, h), 7));
  const moduleDir = join(cacheDir(), "modules", tag);
  mkdirSync(moduleDir, { recursive: true });
  for (const file of FILES.filter(f => f.endsWith(".mjs"))) {
    const path = join(moduleDir, file);
    if (!existsSync(path) || readFileSync(path, "utf8") !== texts[file]) writeFileSync(path, texts[file]);
  }
  // search.json 也放一份，方便排查。
  return {
    texts,
    files: Object.fromEntries(FILES.map(file => [file, file.endsWith(".mjs") ? join(moduleDir, file) : join(cacheDir(), file)])),
    source: { type: from === "network" ? "cdn" : "cache", origin: ORIGIN, cacheDir: cacheDir() },
    cacheStale: stale
  };
}

async function loadRules(opts) {
  const data = await loadData(opts);
  const finder = await import(pathToFileURL(data.files["finder.mjs"]).href);
  const decision = await import(pathToFileURL(data.files["finder-decision.mjs"]).href);
  const posts = JSON.parse(data.texts["search.json"]);
  return { ...data, finder, decision, posts };
}

// ---------- 输出整理 ----------
const platforms = PLANS => {
  const seen = new Map();
  for (const plan of PLANS) if (!seen.has(plan.ai)) seen.set(plan.ai, plan.aiName);
  return [...seen].map(([id, name]) => ({ id, name }));
};

function guideIndex(posts) {
  const byNumber = new Map(posts.map(post => [String(post.n), post]));
  return numbers => [...new Set(numbers)].map(n => {
    const post = byNumber.get(n);
    return post ? { number: n, title: post.title, url: ORIGIN + post.path } : { number: n };
  });
}

function routeItem(item, guides, gapPosts) {
  const plan = item.plan;
  const refs = guides(String(plan.postLabel || "").match(/\d+/g) || []);
  const out = {
    ai: plan.ai,
    aiName: plan.aiName,
    title: plan.title,
    cost: plan.cost,
    matched: item.matched,
    guideLabel: plan.postLabel,
    guides: refs,
    guideUrl: refs[0]?.url || ORIGIN + "/" + plan.board + "/"
  };
  if (item.missing.length) {
    out.missingCount = item.missing.length;
    out.gaps = item.missing.map(need => {
      const gap = { need };
      const n = gapPosts[need];
      if (n) gap.guide = guides([n])[0];
      if (item.bridges?.[need]) gap.bridge = item.bridges[need];
      return gap;
    });
  } else {
    out.risk = plan.risk;
  }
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
function runList(opts, rules) {
  const ais = platforms(rules.finder.PLANS);
  const materials = Object.entries(rules.finder.LABELS).map(([id, label]) => ({ id, label }));
  if (opts.json) return print({ ais, materials, source: rules.source, cacheStale: rules.cacheStale });
  const lines = ["平台（--ai）：", ...ais.map(a => `  ${a.id.padEnd(16)}${a.name}`), "", "材料（--have）：", ...materials.map(m => `  ${m.id.padEnd(16)}${m.label}`)];
  console.log(lines.join("\n"));
}

function runFilter(opts, rules) {
  const { finder, decision, posts } = rules;
  const ais = unique(opts.ai), have = unique(opts.have);
  const validAis = platforms(finder.PLANS).map(a => a.id);
  const validHave = Object.keys(finder.LABELS);
  checkIds(ais, validAis, "--ai", "平台");
  checkIds(have, validHave, "--have", "材料");
  const url = webUrl(ais, have);
  if (opts.urlOnly) return console.log(url);
  if (!ais.length && !have.length) throw new CliError("请至少传 --ai 或 --have，例如 filter --ai claude --have apple_id,apple_gift --json");

  const groups = finder.matchPlans(ais, have, opts.selfChecked && ais.length === 1 ? ais[0] : "");
  const state = decision.finderDecision(ais, groups, opts.selfChecked);
  const guides = guideIndex(posts);
  const confirmed = groups.confirmed.map(item => routeItem(item, guides, finder.GAP_POSTS));
  const pending = groups.pending.map(item => routeItem(item, guides, finder.GAP_POSTS));
  const missing = groups.missing.map(item => routeItem(item, guides, finder.GAP_POSTS));
  const notes = groups.notes.map(item => cautionItem(item, guides));
  const risks = groups.risks.map(item => cautionItem(item, guides));
  const result = {
    decision: state,
    decisionText: DECISION_TEXT[state] || "",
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
    source: rules.source,
    cacheStale: rules.cacheStale
  };
  if (opts.json) return print(result);

  const label = id => finder.LABELS[id];
  const aiName = id => platforms(finder.PLANS).find(a => a.id === id)?.name || id;
  const lines = [];
  lines.push(`平台：${ais.length ? ais.map(aiName).join("、") : "全部平台"}｜材料：${have.length ? have.map(label).join("、") : "未选"}`);
  lines.push(`结论：${result.decisionText}`);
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
    });
  };
  section("材料匹配 · 资格已自行核对", confirmed);
  section("材料匹配 · 资格待核对", pending);
  section("仍缺材料", missing, true);
  const caution = (title, items) => {
    if (!items.length) return;
    lines.push("", `${title}（${items.length} 条）`);
    items.forEach((item, i) => {
      lines.push(`${i + 1}. ${item.title}`);
      if (item.risk) lines.push(`   ${item.risk}`);
      if (item.guides.length) lines.push(`   指南：${item.guides.map(g => `${g.number} ${g.url}`).join("；")}`);
    });
  };
  caution("补充说明", notes);
  caution("风险提示 · 不推荐", risks);
  lines.push("", `在官网查看：${url}`, "材料匹配只核对付款与账号条件，不含地区资格与实时风控，付款前请在官方结算页核对。");
  if (rules.cacheStale) lines.push("注意：线上规则暂时拉取失败或处于离线模式，本次使用的是本地旧缓存。");
  console.log(lines.join("\n"));
}

function runSearch(opts, rules) {
  const query = opts.positional.join(" ").trim();
  if (!query) throw new CliError("search 需要关键词，例如 search \"Apple Pay\" --json");
  let limit = 5;
  if (opts.limit !== undefined) {
    limit = Number(opts.limit);
    if (!Number.isInteger(limit) || limit < 1) throw new CliError(`--limit 需要正整数，收到：${opts.limit}`);
  }
  const all = rules.finder.searchArticles(rules.posts, query);
  const results = all.slice(0, limit).map(post => ({
    number: String(post.n),
    title: post.title,
    board: post.board,
    summary: summarize(post),
    url: ORIGIN + post.path
  }));
  if (opts.json) return print({ query, total: all.length, results, source: rules.source, cacheStale: rules.cacheStale });
  if (!results.length) return console.log(`没有找到与「${query}」相关的指南。`);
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
    const rules = await loadRules(opts);
    if (opts.command === "list") return runList(opts, rules);
    if (opts.command === "search") return runSearch(opts, rules);
    if (opts.positional.length) throw new CliError(`filter 不接受多余参数：${opts.positional.join(" ")}`);
    return runFilter(opts, rules);
  } catch (error) {
    const code = error instanceof CliError ? error.code : 2;
    const message = error instanceof CliError ? error.message : `加载或运行失败：${error.message}`;
    if (opts.json) print({ error: message, ...(error.details || {}) });
    else console.error(message);
    process.exitCode = code;
  }
}

await main();
