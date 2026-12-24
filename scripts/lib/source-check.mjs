// 来源核对的计算部分：从正文里找出「数字 + 单位」，再到来源页文本里找对得上的写法。
// 只查带单位的数字（价格、百分比、天数、容量、倍数、日期）。裸数字在来源页里几乎总能碰巧出现，查了也没有意义。
// 这里全是纯函数；抓取、缓存和读写文件在 scripts/check-sources.mjs。

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const NUM = String.raw`\d+(?:\.\d+)?`;
const RANGE = String.raw`\s?(?:-|至|到)\s?`;
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const latin = s => /[a-z]$/.test(s);

// 货币写法 → 币种。¥ 可能是人民币也可能是日元，两边都认。
const PREFIXES = {"us$": ["usd"], "hk$": ["hkd"], "$": ["usd"], "¥": ["cny", "jpy"], "€": ["eur"], "£": ["gbp"], "₹": ["inr"], "₺": ["try"]};
const SUFFIXES = {"美元": ["usd"], "美金": ["usd"], "刀": ["usd"], "usd": ["usd"], "港币": ["hkd"], "港元": ["hkd"], "hkd": ["hkd"],
  "日元": ["jpy"], "円": ["jpy"], "jpy": ["jpy"], "欧元": ["eur"], "eur": ["eur"], "英镑": ["gbp"], "gbp": ["gbp"],
  "里拉": ["try"], "卢比": ["inr"], "人民币": ["cny"], "元": ["cny"], "块": ["cny"], "rmb": ["cny"], "cny": ["cny"],
  "usdt": ["usdt", "usd"], "usdc": ["usdc", "usd"], "usds": ["usd"], "u": ["usd"]};
const alternation = words => Object.keys(words).sort((a, b) => b.length - a.length)
  .map(w => escapeRe(w) + (latin(w) ? "(?![a-z])" : "")).join("|");
const PREFIX_ALT = alternation(PREFIXES), SUFFIX_ALT = alternation(SUFFIXES);

// 单位同义写法：正文用左边的写法，来源里中英文写法都认。
const UNITS = {
  day: ["天", "日", "工作日", "days", "day"],
  week: ["周", "星期", "weeks", "week"],
  month: ["个月", "月", "months", "month"],
  year: ["年", "years", "year"],
  hour: ["小时", "hours", "hour", "hrs", "hr", "h"],
  minute: ["分钟", "minutes", "minute", "mins", "min"],
  gb: ["gb"], tb: ["tb"], mb: ["mb"],
  times: ["倍", "x", "×", "times"],
  people: ["人", "位", "名", "成员", "people", "persons", "members", "member", "users"],
  count: ["次", "times"],
  credits: ["credits", "credit", "积分"],
  card: ["张", "cards", "card"],
  device: ["台", "设备", "devices", "device"],
};
// 正文里能识别的单位 → 单位组。不收「日」「月」：它们在正文里多半是日期。
const ARTICLE_UNITS = {"个小时": "hour", "小时": "hour", "个月": "month", "分钟": "minute", "天": "day", "周": "week", "星期": "week",
  "年": "year", "倍": "times", "x": "times", "×": "times", "gb": "gb", "tb": "tb", "mb": "mb", "人": "people", "位": "people",
  "次": "count", "张": "card", "台": "device", "credits": "credits", "credit": "credits", "积分": "credits"};
const UNIT_ALT = alternation(ARTICLE_UNITS);
const UNIT_AFTER = Object.fromEntries(Object.entries(UNITS).map(([group, words]) => [group, words.map(w => latin(w) || w === "×"
  ? new RegExp(`^[\\s-]?(?:[a-z]+[\\s-]){0,2}${escapeRe(w)}(?![a-z])`)
  : new RegExp(`^\\s?(?:个|多|余)?\\s?${escapeRe(w)}`))]));

const ENTITIES = {amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", yen: "¥", euro: "€", pound: "£", ndash: "–", mdash: "—", hellip: "…", middot: "·", times: "×"};
export const decodeEntities = s => s.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, code) => {
  if (code[0] === "#") {
    const point = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole;
  }
  return ENTITIES[code.toLowerCase()] ?? whole;
});

// 统一写法后再比：全角转半角、去千分位逗号、破折号和波浪号都当连接号。normalize 另外转小写。
export const foldText = text => text.normalize("NFKC")
  .replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
  .replace(/[–—~]/g, "-")
  .replace(/\s+/g, " ");
export const normalize = text => foldText(text).toLowerCase();

// 来源网页 → 纯文本。保留 <time datetime> 和描述类 meta，去掉脚本、样式和图形。
export function htmlToText(html) {
  const metas = [...html.matchAll(/<meta[^>]+(?:name|property)=["'](?:description|og:description|og:title)["'][^>]*>/gi)]
    .map(([tag]) => tag.match(/content=["']([^"']*)["']/i)?.[1] ?? "");
  const body = html.replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|svg|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<time[^>]*datetime=["']([^"']+)["'][^>]*>/gi, " $1 ")
    .replace(/<(?:br|\/?(?:p|div|li|tr|td|th|h\d|section|article|header|footer|ul|ol|table|blockquote|pre))\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return normalize(decodeEntities([...metas, body].join("\n")));
}

export const pageTitle = html => decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();

// 正文片段 → 一句一条，报告里引用原句方便定位。
export const htmlToClauses = html => decodeEntities(html
  .replace(/<(?:br|\/li|\/p|\/h\d|\/span|\/div|\/ol|\/ul|\/small|\/t[dhr]|\/table)\b[^>]*>/gi, "\n")
  .replace(/<[^>]+>/g, ""))
  .split(/[\n。；;！？!?]+/).map(s => s.replace(/\s+/g, " ").trim()).filter(Boolean);

// 从一句正文里找出可核对的数字。返回 {kind, key, raw, ...}：key 相同视为同一个说法。
// 紧跟在字母后的数字是型号或等级（GPT-5、Tier3、VIP5），不算。区间（¥134–136）拆成两个说法，range 标记它们同属一处。
export function extractFacts(clause) {
  const text = foldText(clause);
  const taken = [];
  const free = (start, end) => !taken.some(([a, b]) => start < b && end > a);
  const facts = [];
  const take = (match, fact) => {
    const start = match.index, end = start + match[0].length;
    if (!free(start, end)) return;
    taken.push([start, end]);
    if (fact) facts.push({...fact, raw: match[0].trim(), at: start});
  };
  const stamp = match => /^\s?(?:核对|核实|更新)/.test(text.slice(match.index + match[0].length));
  const date = (y, m, d) => {
    [m, d] = [Number(m), d && Number(d)];
    if (m < 1 || m > 12 || (d && (d < 1 || d > 31))) return null;
    return {kind: "date", y: y ? Number(y) : undefined, m, d: d || undefined, key: `date:${y ?? ""}-${m}-${d ?? ""}`};
  };
  const money = (value, families) => ({kind: "money", value, families, key: `money:${families.join("/")}:${Number(value)}`});
  const moneyRange = (match, first, second, families) => {
    take(match);
    const raw = match[0].trim();
    facts.push({...money(first, families), raw, range: Boolean(second), at: match.index});
    if (second) facts.push({...money(second, families), raw, range: true, at: match.index});
  };

  for (const match of text.matchAll(new RegExp(`(${PREFIX_ALT})\\s?(${NUM})(?:${RANGE}(${NUM}))?`, "gi")))
    moneyRange(match, match[2], match[3], PREFIXES[match[1].toLowerCase()]);
  for (const match of text.matchAll(new RegExp(`(?<![\\d.a-z])(${NUM})(?:${RANGE}(${NUM}))?\\s?(${SUFFIX_ALT})`, "gi")))
    if (free(match.index, match.index + match[0].length)) moneyRange(match, match[1], match[2], SUFFIXES[match[3].toLowerCase()]);
  for (const match of text.matchAll(new RegExp(`(?<![\\d.a-z])(${NUM})\\s?%`, "gi")))
    take(match, {kind: "percent", value: match[1], key: `percent:${Number(match[1])}`});

  const datePatterns = [
    [/(?<![a-z\d])(20\d\d)\s?年\s?(\d{1,2})\s?月(?:\s?(\d{1,2})\s?[日号])?/gi, m => date(m[1], m[2], m[3])],
    [/(?<![a-z\d])(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/gi, m => date(m[1], m[2], m[3])],
    [/(?<![a-z\d])(20\d\d)-(\d{1,2})(?![\d-])/gi, m => date(m[1], m[2])],
    [/(?<![a-z\d.])(\d{1,2})\s?月\s?(\d{1,2})\s?[日号]/gi, m => date(null, m[1], m[2])],
    [/(?<![a-z\d./-])(1[0-2]|[1-9])\s?-\s?(1[0-2]|[1-9])\s?月(?!\s?\d)/gi, m => [date(null, m[1]), date(null, m[2])]],
    [/(?<![a-z\d.$¥/-])(1[0-2]|0?[1-9])-(\d{2})(?![\d-]|\s?(?:天|个月|月|小时|分钟|%|人|次|元|美元|倍))/gi, m => date(null, m[1], m[2])],
    [/(?<![a-z\d./-])(1[0-2]|[1-9])\s?月(?!\s?\d)/gi, m => date(null, m[1])],
  ];
  for (const [pattern, build] of datePatterns) for (const match of text.matchAll(pattern)) {
    if (!free(match.index, match.index + match[0].length)) continue;
    take(match);
    if (!stamp(match)) for (const fact of [build(match)].flat().filter(Boolean)) facts.push({...fact, raw: match[0].trim(), at: match.index});
  }

  for (const match of text.matchAll(new RegExp(`(?<![\\d.a-z])(${NUM})\\s?(${UNIT_ALT})`, "gi"))) {
    const unit = ARTICLE_UNITS[match[2].toLowerCase()];
    if (unit === "year" && Number(match[1]) >= 1900) continue;
    take(match, {kind: "unit", value: match[1], unit, key: `unit:${unit}:${Number(match[1])}`});
  }
  return facts.sort((a, b) => a.at - b.at);
}

// 来源文本里某个数值出现的位置（20 与 20.00 视为同一个数）。
// round 为真时整数也认四舍五入的写法：正文「约 ¥134–136」对上来源的 ¥134.44 和 ¥135.98。
function* numberAt(text, value, round) {
  const [int, dec = ""] = value.split(".");
  const fraction = dec.replace(/0+$/, "");
  const body = fraction ? `${int}\\.${fraction}0*` : round && Number(int) > 0 ? `(?:${int}|${Number(int) - 1})(?:\\.\\d+)?` : `${int}(?:\\.0+)?`;
  for (const match of text.matchAll(new RegExp(`(?<![\\d.])${body}(?!\\d|\\.\\d)`, "g")))
    if (fraction || !round || Math.round(Number(match[0])) === Number(int)) yield [match.index, match.index + match[0].length];
}

const PREFIX_BEFORE = new RegExp(`(${PREFIX_ALT})\\s?(?:${NUM}${RANGE})?$`);
const SUFFIX_AFTER = new RegExp(`^(?:${RANGE}${NUM})?\\s?(${SUFFIX_ALT})`);

function dateRegexes({y, m, d}) {
  const mm = `0?${m}`, short = MONTHS[m - 1].slice(0, 3);
  if (d) {
    const dd = `0?${d}`;
    return [
      ...(y ? [`${y}[-/.]${mm}[-/.]${dd}(?!\\d)`, `${y}\\s?年\\s?${mm}\\s?月\\s?${dd}(?!\\d)`] : []),
      `(?<!\\d)${mm}\\s?月\\s?${dd}\\s?[日号]`, `(?<![\\d.])${mm}[-/]${dd}(?!\\d)`,
      `\\b${short}[a-z]*\\.?\\s${dd}(?!\\d)`, `(?<!\\d)${dd}(?:st|nd|rd|th)?\\s${short}`,
    ];
  }
  if (y) return [`${y}[-/.]${mm}(?!\\d)`, `${y}\\s?年\\s?${mm}\\s?月`, `\\b${short}[a-z]*\\.?,?\\s${y}`];
  return [`(?<![\\d.])${mm}\\s?月`, `\\b${short}[a-z]*\\b`];
}

// 某个说法在来源文本（已经 normalize）里有没有对得上的写法。
export function findFact(fact, text) {
  if (fact.kind === "date") return dateRegexes(fact).some(pattern => new RegExp(pattern).test(text));
  for (const [start, end] of numberAt(text, fact.value, fact.kind === "money")) {
    if (fact.kind === "percent" && /^\s?(?:%|percent|个百分点)/.test(text.slice(end, end + 10))) return true;
    if (fact.kind === "unit" && UNIT_AFTER[fact.unit].some(pattern => pattern.test(text.slice(end, end + 30)))) return true;
    if (fact.kind === "money") {
      const before = text.slice(Math.max(0, start - 16), start).match(PREFIX_BEFORE)?.[1];
      const after = text.slice(end, end + 24).match(SUFFIX_AFTER)?.[1];
      const families = [...(PREFIXES[before] ?? []), ...(SUFFIXES[after] ?? [])];
      if (families.some(family => fact.families.includes(family))) return true;
    }
  }
  return false;
}

// 判断抓到的页面能不能拿来核对。返回 state：ok 可读、dead 失效、blocked 被拦截、thin 内容过少、error 出错。
export function classifyPage({url, status, finalUrl, contentType = "", html = "", error}) {
  if (error) return {state: "error", note: error};
  const head = html.slice(0, 30000).toLowerCase();
  const title = pageTitle(html);
  const text = /html|xml|text\/plain/i.test(contentType) || !contentType ? htmlToText(html) : "";
  const moved = finalUrl && host(finalUrl) !== host(url) ? `跳转到 ${host(finalUrl)}` : "";
  const challenge = /just a moment|attention required|cf-chl|challenge-platform|verify you are human|enable javascript and cookies|请完成安全验证|访问验证/.test(head);
  if ([404, 410].includes(status)) return {state: "dead", note: `HTTP ${status}`, title};
  if ([401, 403, 429, 503].includes(status) || (challenge && text.length < 3000)) return {state: "blocked", note: `HTTP ${status}${challenge ? "，人机验证" : ""}`, title};
  if (status >= 400) return {state: "error", note: `HTTP ${status}`, title};
  if (/\b404\b|page not found|not found|页面不存在|找不到(?:该|此)?页面|内容已删除|doesn['’]t exist/i.test(title)) return {state: "dead", note: `页面显示不存在（${title}）`, title};
  if (!text) return {state: "thin", note: `不是网页（${contentType.split(";")[0]}）`, title};
  if (text.length < 400) return {state: "thin", note: `正文只有 ${text.length} 字，可能靠脚本加载`, title, text};
  return {state: "ok", note: moved, title, text};
}
const host = url => new URL(url).hostname.replace(/^www\./, "");

// 逐条核对一项内容（文章、主题要点或「帮我选」条目）。
// item: {clauses, urls, ledger}；pages: 网址 → classifyPage 的结果；ledger 是关联台账记录的说法原文。
// status：found 来源里找到、ledger 台账已记录、missing 来源可读但找不到、unverifiable 来源都读不了。
// missing 另带 unread：这一项还有几个来源没读到，数字可能就在那里，报告里和真缺出处的分开列。
export function checkItem(item, pages) {
  const readable = item.urls.filter(url => pages.get(url)?.text);
  const anyOk = item.urls.some(url => pages.get(url)?.state === "ok");
  const unread = item.urls.filter(url => !["ok", "dead"].includes(pages.get(url)?.state)).length;
  const ledger = item.ledger.map(normalize);
  const seen = new Set(), facts = [];
  for (const clause of item.clauses) for (const fact of extractFacts(clause)) {
    if (seen.has(fact.key)) continue;
    seen.add(fact.key);
    const url = readable.find(source => findFact(fact, pages.get(source).text));
    const status = url ? "found" : ledger.some(text => findFact(fact, text)) ? "ledger" : anyOk ? "missing" : "unverifiable";
    facts.push({...fact, clause, status, url, ...(status === "missing" && {unread})});
  }
  return facts;
}

// 核对日期早于 today 往前 days 天的文章。日期只到月份的按当月 1 日计。
export function staleItems(posts, today, days) {
  const limit = Date.parse(today) - days * 86400000;
  return posts.filter(post => Date.parse(post.date.length === 7 ? `${post.date}-01` : post.date) < limit)
    .sort((a, b) => a.date.localeCompare(b.date));
}

// 台账里 last_verified 早于 today 往前 days 天、状态仍是「有效」的记录。docs/RESEARCH.md 规定超过 90 天降为「存疑」。
export function staleClaims(claims, today, days) {
  const limit = Date.parse(today) - days * 86400000;
  return claims.filter(record => record.status === "有效" && Date.parse(record.last_verified) < limit)
    .sort((a, b) => a.last_verified.localeCompare(b.last_verified));
}

const STATE_LABEL = {dead: "失效", blocked: "被拦截", thin: "内容过少", error: "出错"};

// 生成 Markdown 报告。results: [{item, facts}]；pages 同上；refs: 网址 → 引用它的内容标签。
export function renderReport({date, scope, results, pages, refs, stale, staleDays, staleLedger = [], ledgerDays = 90}) {
  const count = state => [...pages.values()].filter(page => page.state === state).length;
  const all = results.flatMap(({facts}) => facts);
  const by = status => all.filter(fact => fact.status === status);
  const label = ({item}) => `${item.label}${item.path ? `（${item.path}）` : ""}`;
  const quote = fact => `**${fact.raw}** — 「${fact.clause.length > 90 ? fact.clause.slice(0, 90) + "…" : fact.clause}」`;
  const grouped = (facts, status) => {
    const groups = new Map();
    for (const fact of facts.filter(fact => fact.status === status)) {
      const key = `${fact.raw}|${fact.clause}`;
      groups.set(key, [...(groups.get(key) ?? []), fact]);
    }
    return [...groups.values()].map(group => ({...group[0], partial: group[0].range && group.length < 2}));
  };
  const lines = [`# 来源核对报告`, ``, `生成于 ${date} · 范围：${scope}`, ``,
    `- 来源 ${pages.size} 个：可读 ${count("ok")}，失效 ${count("dead")}，被拦截 ${count("blocked")}，内容过少 ${count("thin")}，出错 ${count("error")}`,
    `- 数字 ${all.length} 处：来源里找到 ${by("found").length}，台账已记录 ${by("ledger").length}，**找不到出处 ${by("missing").length}**（其中 ${by("missing").filter(fact => fact.unread).length} 处还有来源没读到），来源读不了 ${by("unverifiable").length}`,
    `- 超过 ${staleDays} 天未核对：${stale.length} 篇；台账超过 ${ledgerDays} 天未复核：${staleLedger.length} 条`, ``];

  const section = (title, rows) => rows.length && lines.push(`## ${title}`, ``, ...rows, ``);
  const readable = count("ok");
  if (pages.size && readable < pages.size / 2) lines.push(`> **这次只读到 ${readable}/${pages.size} 个来源，结果不能当核对结论。** 先检查网络，或换一台能打开这些网站的机器重跑。`, ``);
  const missingIn = test => results.filter(({facts}) => facts.some(fact => fact.status === "missing" && test(fact)));
  section(`找不到出处的数字：来源都读到了`, missingIn(fact => !fact.unread).flatMap(result => [
    `### ${label(result)}`, ...grouped(result.facts, "missing").map(fact => `- ${quote(fact)}${fact.partial ? `（其中 ${fact.value} 找不到）` : ""}`), ``]));
  section(`找不到出处的数字：还有来源没读到，先人工打开`, missingIn(fact => fact.unread).flatMap(result => [
    `### ${label(result)}（${result.facts.find(fact => fact.unread).unread} 个来源没读到）`, ...grouped(result.facts, "missing").map(fact => `- ${quote(fact)}${fact.partial ? `（其中 ${fact.value} 找不到）` : ""}`), ``]));
  const bad = [...pages].filter(([, page]) => page.state !== "ok");
  section(`读不了的来源（需人工打开核对）`, bad.sort(([, a], [, b]) => a.state.localeCompare(b.state)).map(([url, page]) =>
    `- ${STATE_LABEL[page.state]}：${url}（${page.note}）— 引用：${[...refs.get(url)].join("、")}`));
  section(`只有这些来源、无法自动核对的数字`, results.filter(({facts}) => facts.some(fact => fact.status === "unverifiable")).map(result =>
    `- ${label(result)}：${grouped(result.facts, "unverifiable").map(fact => fact.raw).join("、")}`));
  section(`来源跳转到其他网站`, [...pages].filter(([, page]) => page.state === "ok" && page.note).map(([url, page]) =>
    `- ${url}（${page.note}）— 引用：${[...refs.get(url)].join("、")}`));
  section(`超过 ${staleDays} 天未核对`, stale.map(post => `- 指南 ${post.number} · ${post.date} · ${post.title}`));
  section(`台账超过 ${ledgerDays} 天未复核（复核后更新 last_verified，核实不了就改为「存疑」）`, staleLedger.map(record =>
    `- ${record.last_verified} · ${record.claim}（指南 ${record.post_ids}）`));
  const clean = results.filter(({facts}) => facts.length && facts.every(fact => ["found", "ledger"].includes(fact.status)));
  section(`数字全部对上`, clean.length ? [clean.map(({item}) => item.short ?? item.label).join("、")] : []);
  return lines.join("\n");
}
