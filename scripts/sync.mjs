// 正文来源是 src/index.html（首页）和 src/guides/（主题要点、文章）。首页（只放摘要）、主题页、文章页、404、站点地图和搜索索引都由它生成。
// 发布到网站的文件都写进 public/，Skill 用的匹配代码写进 skills/。
// 先检查结构再写入；--check 只比对不写入，CI 用它发现忘记同步的改动。
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { panelPattern, parseContent } from "./lib/content.mjs";
import { readSource } from "./lib/guide-files.mjs";
import { storedZip } from "./lib/zip.mjs";
import { LOGO_GLYPH } from "./lib/brand.mjs";
import { PLANS, CAUTIONS, GAP_POSTS, BRIDGE_TEXTS, RULES, materialTags, planGuides } from "../src/finder.mjs";
import { guideReferenceParts } from "../src/finder-decision.mjs";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const check = process.argv.includes("--check");
const read = path => readFileSync(path, "utf8");
const escape = s => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const json = value => JSON.stringify(value).replaceAll("<", "\\u003c");
const origin = "https://useoverseas.com";
const repo = "https://github.com/h-yu-u/overseas-ai-guide";
const SITE = "UseOverseas", TAGLINE = "海外 AI 开通指南";
const pages = new Map(); // 网站路径（相对 public/）→ 内容
const source = readSource();
const icon = source.match(/<link rel="icon"[^>]*>/)[0];
const graph = JSON.parse(source.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const entity = id => graph["@graph"].find(item => item["@id"] === id);
const modified = entity("#webpage").dateModified;

// 样式和脚本放在 /assets/（_headers 设为长期缓存），地址带内容哈希，改了文件地址就变。
const version = path => createHash("sha256").update(readFileSync(`public/${path}`)).digest("hex").slice(0, 10);
const themeColor = scheme => `<meta name="theme-color" media="(prefers-color-scheme: ${scheme})" content="${scheme === "dark" ? "#0d1215" : "#f3f5f6"}">`;
// 首屏绘制前应用用户选过的外观，避免深色用户先看到浅色页面闪一下。
const siteHead = `${themeColor("light")}
${themeColor("dark")}
<script>try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}</script>
<link rel="stylesheet" href="/assets/site.css?v=${version("assets/site.css")}">
<script src="/assets/site.js?v=${version("assets/site.js")}" defer></script>
<link rel="alternate" type="application/rss+xml" title="${SITE} 更新" href="/feed.xml">`;
// 分享卡片图由 scripts/og-images.mjs 生成：全站一张，每个主题一张，文章用所属主题的图。
const shareImage = key => `${origin}/assets/og/${key}.png?v=${version(`assets/og/${key}.png`)}`;
const shareTags = (key, alt) => `<meta property="og:image" content="${shareImage(key)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${escape(alt)}">
<meta name="twitter:card" content="summary_large_image">`;

const {boards, posts, claims} = parseContent(source, read("docs/claim-ledger.csv"));
assert(boards.length, "指南目录不能为空");
const latest = dates => dates.reduce((a, b) => (a > b ? a : b));
const lastUpdate = latest([modified, ...[...posts.values()].map(post => post.date)]);
const byNumber = new Map([...posts.values()].map(post => [post.number, post]));

// 只导出卡片实际引用的文章。筛选不依赖搜索索引，请求失败也能打开文章。
const finderPosts = {};
for (const plan of [...PLANS, ...CAUTIONS]) {
  const numbers = plan.guides ? planGuides(plan) : plan.postLabel.match(/\d+/g);
  if (!plan.guides) assert.equal(byNumber.get(numbers[0])?.id, plan.post, plan.postLabel);
  for (const n of numbers) {
    const post = byNumber.get(n);
    assert(post, `筛选卡片引用未知文章 ${n}`);
    finderPosts[n] = {path:post.path, title:post.shortTitle};
  }
}
for (const caution of CAUTIONS) {
  for (const field of [caution.cost, caution.why, caution.risk]) {
    for (const {number} of guideReferenceParts(field || "")) {
      if (!number) continue;
      const post = byNumber.get(number);
      assert(post, `风险说明引用未知文章 ${number}`);
      finderPosts[number] = {path:post.path, title:post.shortTitle};
    }
  }
}
// 「可补齐」提示和路线风险里写的「指南 NN」也要能点开。
for (const text of [...BRIDGE_TEXTS, ...PLANS.map(plan => plan.risk)]) {
  for (const {number} of guideReferenceParts(text)) {
    if (!number) continue;
    const post = byNumber.get(number);
    assert(post, `「可补齐」或路线风险引用未知文章 ${number}`);
    finderPosts[number] = {path:post.path, title:post.shortTitle};
  }
}
for (const n of Object.values(GAP_POSTS).flatMap(byAi => Object.values(byAi)).filter(Boolean)) {
  const post = byNumber.get(n);
  assert(post, `「还缺」链接引用未知文章 ${n}`);
  finderPosts[n] = {path:post.path, title:post.shortTitle};
}

// 跳过已有链接及 HTML 标签，只改正文中的「指南 01」「指南 01/02」等引用。
function linkPostNumbers(html) {
  return html.replace(/<a\b[^>]*>[\s\S]*?<\/a>|<[^>]+>|(指南\s+)(\d{2,}(?:\s*[/、]\s*\d{2,})*)/g,
    (whole, prefix, numbers) => {
      if (!numbers) return whole;
      return prefix + numbers.replace(/\d+/g, n => {
        const post = byNumber.get(n);
        assert(post, `正文引用未知文章 ${n}`);
        return `<a href="${post.path}" aria-label="指南 ${n} · ${escape(post.shortTitle)}">${n}</a>`;
      });
    });
}

// U卡、礼品卡、手机卡主题的文章：短标题只提到一个平台时预选它（如指南 50 讲 Claude 被封后的礼品卡余额）。
// 用短标题不用完整标题：完整标题会顺带提平台（指南 25「港卡……过不了 Claude」），文章本身并不只讲它。
const PLATFORM_NAMES = {claude:/claude/i, gpt:/chatgpt|gpt|codex/i, gemini:/gemini/i, grok:/grok/i, muse:/muse/i};
// 正文表格：外面包一层可横向滚动的容器，单元格带上所在列的表头，窄屏时 CSS 把每行排成一张小卡片。
// 作者只写普通的 <table><thead>…</thead><tbody>…</tbody></table>。
function enhanceTables(html) {
  return html.replace(/<table>([\s\S]*?)<\/table>/g, (whole, inner) => {
    const head = inner.match(/<thead>\s*<tr>([\s\S]*?)<\/tr>\s*<\/thead>/);
    assert(head, "正文表格需要 <thead> 表头");
    const labels = [...head[1].matchAll(/<th>([\s\S]*?)<\/th>/g)].map(match => plainText(match[1]));
    const body = inner.replace(/<tr>([\s\S]*?)<\/tr>/g, (row, cells) => {
      if (cells.includes("<th>")) return row;
      let i = 0;
      const out = cells.replace(/<td>/g, () => `<td data-label="${escape(labels[i++] ?? "")}">`);
      assert.equal(i, labels.length, `表格「${labels.join(" / ")}」有一行的列数和表头不一致`);
      return `<tr>${out}</tr>`;
    });
    return `<div class="tbl"><table>${body}</table></div>`;
  });
}
const plainText = html => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

// 多个来源逐条列出；原来几个链接首尾相连，看起来像一条长链接。
function sourceList(post) {
  const links = post.sourceLinks.match(/<a\b[^>]*>.*?<\/a>/g) || [];
  assert.equal(links.join(""), post.sourceLinks, `指南 ${post.number} 的来源之间不能夹文字`);
  return links.length === 1
    ? `<p><span class="k">${post.sourceLabel}</span>${links[0]}</p>`
    : `<p class="src-head"><span class="k">${post.sourceLabel} · ${links.length} 个</span></p>\n<ul class="src-list">${links.map(link => `<li>${link}</li>`).join("")}</ul>`;
}

function finderLink(board, post) {
  const platforms = new Set(PLANS.map(plan => plan.ai));
  const mentioned = post ? Object.keys(PLATFORM_NAMES).filter(ai => PLATFORM_NAMES[ai].test(post.shortTitle)) : [];
  const ai = platforms.has(board.key) ? board.key : mentioned.length === 1 ? mentioned[0] : "";
  assert(!ai || platforms.has(ai), `筛选没有平台 ${ai}`);
  const name = ai === "gpt" ? "ChatGPT" : PLANS.find(plan => plan.ai === ai)?.aiName;
  const label = ai ? `按我的材料查 ${name} 开通条件` : "按已有材料比较开通方案";
  return `<a href="/${ai ? `?ai=${ai}` : ""}#finder" class="finder-link">${label} →</a>`;
}

// 正文里的 #文章 / #主题 锚点改成独立页面地址；首页自身的锚点（筛选、搜索）指回首页。
const BOARD_ALIAS = Object.fromEntries(boards.map(board => [board.path.slice(1, -1), board.key]));
const homeIds = new Set([...source.matchAll(/ id="([\w-]+)"/g)].map(match => match[1]));
function linkify(html, onHome) {
  return html.replace(/ data-goto-(?:board|post)="[\w-]+"/g, "").replace(/href="#([\w-]+)"/g, (whole, id) => {
    if (!onHome && html.includes(` id="${id}"`)) return whole;
    if (posts.has(id)) return `href="${posts.get(id).path}"`;
    const board = boards.find(b => b.key === (BOARD_ALIAS[id] || id));
    if (board) return onHome ? whole : `href="${board.path}"`;
    assert(homeIds.has(id), `未知锚点 #${id}`);
    return onHome ? whole : `href="/#${id}"`;
  });
}

// 首页「最近更新」：取各篇的更新说明，和 RSS、文章页是同一份记录。核对无变化的不占首页位置。
function recentChanges() {
  return [...posts.values()].filter(post => post.change && post.change.kind !== "核对无变化")
    .sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number).slice(0, 3)
    .map(post => `<a href="${post.path}"><small><time datetime="${post.date}">${post.date.slice(5)}</time> · ${escape(post.board.name)} · ${post.change.kind}</small>${escape(post.change.text)}</a>`).join("\n  ");
}

const icons = {
  // logo 图形，底色由外面的 .brand-mark 按浅色 / 深色外观给。
  mark: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" aria-hidden="true">${LOGO_GLYPH}</svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  theme: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor"/></svg>`,
  // 手机端切换按钮按当前外观显示三种图标：半圆 = 跟随系统，太阳 = 浅色，月亮 = 深色。
  light: `<svg class="ico-light" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
  dark: `<svg class="ico-dark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>`
};
// 外观按钮（桌面下拉和手机切换）共用同一组图标，CSS 按 data-theme 只显示当前那一个。
const modeIcons = {system: icons.theme.replace("<svg ", '<svg class="ico-system" '), light: icons.light, dark: icons.dark};
const themeIcons = modeIcons.system + modeIcons.light + modeIcons.dark;
// 两处目录都按源文件的主题分组，新增主题时无需另写导航链接。
const groups = Object.entries(Object.groupBy(boards, board => board.group));
function topicTabs() {
  const rows = groups.map(([label, items]) => {
    const tabs = items.map(board => {
      const selected = board === boards[0];
      return `<button type="button" class="board-btn" role="tab" id="tab-${board.key}" data-board="${board.key}" aria-selected="${selected}" aria-controls="panel-${board.key}"${selected ? "" : ' tabindex="-1"'}>
        <span class="b-dot" aria-hidden="true" style="background:var(--${board.key})"></span>${escape(board.name)}
      </button>`;
    }).join("\n      ");
    return `<div class="topic-row" role="presentation"><span class="topic-label" aria-hidden="true">${escape(label)}</span>
      <div class="topic-options" role="presentation">${tabs}</div>
    </div>`;
  }).join("\n    ");
  return `<div class="boards" role="tablist" aria-labelledby="boards-heading">
    ${rows}
  </div>`;
}

function siteHeader(current, inBoard) {
  const home = current === "home" ? "" : "/";
  const directory = groups.map(([label, items]) => {
    const links = items.map(b => `<a href="${b.path}"${b.key === current ? ` aria-current="${inBoard ? "true" : "page"}"` : ""}>${escape(b.name)}</a>`).join("");
    return `<p>${escape(label)}</p><div>${links}</div>`;
  }).join("\n");
  const modes = [["system", "跟随系统"], ["light", "浅色"], ["dark", "深色"]]
    .map(([mode, label]) => `<button type="button" data-theme-set="${mode}" aria-pressed="${mode === "system"}">${modeIcons[mode]}${label}</button>`).join("");
  return `<header class="top"><div class="top-inner">
<a class="brand" href="/"><span class="brand-mark">${icons.mark}</span>${SITE}</a>
<nav class="nav" aria-label="主导航">
<a class="finder-shortcut" href="${home}#finder">查材料</a>
<details class="directory"><summary>指南目录</summary>
<div class="directory-menu"><a class="finder-shortcut" href="${home}#finder">查材料</a>
${directory}
<a class="browse-all" href="${home}#boards">按主题浏览 →</a></div>
</details>
</nav>
<div class="tools">
<a class="search-link" href="${home}#lookup" aria-label="搜索">${icons.search}<span>搜索</span></a>
<details class="appearance"><summary aria-label="选择外观" title="选择外观">${themeIcons}</summary><div class="theme" role="group" aria-label="外观">${modes}</div></details>
<button type="button" class="theme-cycle" data-theme-cycle aria-label="外观：跟随系统，点按切换为浅色">${themeIcons}<span>跟随系统</span></button>
</div>
</div></header>`;
}

function siteFooter(onHome, feedback) {
  const home = onHome ? "" : "/";
  const report = feedback || `${repo}/issues/new?template=correction.yml`;
  const info = `<dl>
<dt>内容授权</dt>
<dd>原创指南采用 <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> 许可。转载时请署名并附上原文链接。第三方材料的权利归原作者所有。</dd>
<dt>代码许可</dt>
<dd>网站源代码采用 <a href="${repo}/blob/main/LICENSE">MIT 许可</a>。</dd>
<dt>隐私与统计</dt>
<dd>访问统计用 Cloudflare Web Analytics，不用 cookie，不记录筛选和搜索内容。</dd>
<dd>筛选和搜索在你的浏览器中完成。分享网址前，请留意链接中包含所选的平台和材料。</dd>
</dl>`;
  return `<footer class="site-footer"><div class="footer-inner">
<span class="footer-brand"><span class="brand-mark">${icons.mark}</span>© 2026 h-yu-u</span>
<nav aria-label="页尾导航"><a class="footer-finder" href="${home}#finder">查材料</a><a href="${home}#agent">Agent Skill</a><a href="${repo}">GitHub</a><a href="/feed.xml">RSS 订阅</a>
<button type="button" aria-haspopup="dialog" aria-controls="site-info" hidden>授权与隐私</button></nav>
<a class="footer-feedback" href="${report}" rel="noreferrer">纠错反馈 <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12l8-8M4 4h8v8"/></svg></a>
</div>
<dialog id="site-info" aria-labelledby="site-info-title">
<form method="dialog">
<div class="info-heading"><h2 id="site-info-title">授权与隐私</h2>
<button aria-label="关闭" autofocus><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4l12 12M4 16L16 4"/></svg></button></div>
${info}
</form>
</dialog>
<noscript>${info}</noscript></footer>`;
}

const postRow = (post, showBoard) => `<li><a href="${post.path}"><span class="pr-no">${post.number}</span><span><span class="pr-title">${escape(post.title)}</span><span class="pr-verdict">${escape(post.description)}</span>${showBoard ? `<span class="pr-board">${post.board.name} · 指南 ${post.number}</span>` : ""}</span><span class="pr-date">${post.date} 核对</span></a></li>`;

// 列表里新写的指南排前面。编号按写作先后递增，所以按编号倒序；重新核对旧文章只改日期，不会把它顶上来。
const newestFirst = items => [...items].sort((a, b) => b.number - a.number);

// 首页：每个主题只放要点和最新 4 篇摘要，全文在主题页和文章页。
let home = source.replace(panelPattern, (section, key) => {
  const board = boards.find(b => b.key === key);
  const open = `<section class="guide-panel" id="panel-${key}" role="tabpanel" aria-labelledby="tab-${key}"${board === boards[0] ? "" : " hidden"}>`;
  return `${open}
    ${board.head}
    <ol class="post-rows">${newestFirst(board.posts).slice(0, 4).map(post => postRow(post)).join("")}</ol>
    <p class="panel-more"><a href="${board.path}">查看全部 ${board.name} 指南 →</a></p>
  </section>`;
});
assert(!home.includes("<article "), "首页仍含文章正文");

// 首页的结构化数据只列主题。每个主题的文章清单在主题页，文章的作者和日期在文章页，不在首页重复。
entity("#webpage").dateModified = lastUpdate;
const topics = entity("#boards-list");
const details = new Map(topics.itemListElement.map(item => [item.url.split("#").pop(), item]));
topics.numberOfItems = boards.length;
topics.itemListElement = boards.map((board, i) => ({
  "@type":"ListItem", ...details.get(board.key), position:i+1, name:board.title, url:origin+board.path
}));
home = linkify(home, true)
  .replace("<!--finder-posts-->", () => `<script type="application/json" id="finder-posts">${json(finderPosts)}</script>`)
  .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => `<script type="application/ld+json">\n${json(graph)}\n</script>`)
  .replace("<!--finder-decision-style-->", () => `<link rel="stylesheet" href="/assets/finder-decision.css?v=${version("assets/finder-decision.css")}">`)
  .replace("<!--site-head-->", () => `${siteHead}\n${shareTags("site", `${SITE} · ${TAGLINE}`)}`)
  .replace("<!--site-header-->", () => siteHeader("home"))
  .replace("<!--site-footer-->", () => siteFooter(true))
  .replace("<!--topic-tabs-->", topicTabs)
  .replace("<!--changes-->", recentChanges)
  .replace("<!--edition-->", `${lastUpdate.slice(0, 7).replace("-", ".")} 更新 · ${posts.size} 篇指南`);
pages.set("index.html", home);

// 从搜索进来的读者和 AI 多半直接打开文章页，所以主题页和文章页末尾都写明 Skill 怎么装，不只留页脚链接。
const agentHint = `<p class="agent-hint">用 AI Agent 查：<code>npx skills add ${origin}</code>，装好后可以按你已有的材料筛选方案。<a href="/#agent">查看用法</a></p>`;

// 只有目录页进入站点地图并带规范链接；404 页可能在任意路径下返回，标 noindex。
function page({title, shortTitle = title, description, path, current, inBoard, feedback, schema, file = path.slice(1)+"index.html"}, body) {
  const url = origin + path;
  const meta = escape(description), label = escape(title);
  const indexing = file.endsWith("index.html")
    ? `<link rel="canonical" href="${url}"><meta property="og:title" content="${label}"><meta property="og:description" content="${meta}"><meta property="og:url" content="${url}"><meta property="og:type" content="${inBoard ? "article" : "website"}">
${current ? shareTags(current, `${boards.find(b => b.key === current).title} · ${SITE}`) : shareTags("site", `${SITE} · ${TAGLINE}`)}`
    : `<meta name="robots" content="noindex">`;
  pages.set(file, `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="color-scheme" content="light dark">
<title>${escape(shortTitle)}｜${SITE}</title><meta name="description" content="${meta}">${icon}
${indexing}
${siteHead}${schema ? `\n<script type="application/ld+json">${json(schema)}</script>` : ""}</head><body id="top">
${siteHeader(current, inBoard)}
<main class="read${current ? " read-guide" : ""}" id="main">
${body}${current ? `\n${agentHint}` : ""}
</main>
${siteFooter(false, feedback)}
</body></html>
`);
}

const siteEntity = {"@type":"Organization", name:SITE, url:`${origin}/`};
// 核对日期可能早于上线日期（资料先核对、后上线），修改日期取较晚的一个。只写到月份的核对日期不算。
const articleSchema = post => ({"@context":"https://schema.org", "@type":"Article", headline:post.title,
  description:post.description, inLanguage:"zh-CN", mainEntityOfPage:origin+post.path, articleSection:post.board.title,
  image:shareImage(post.board.key), author:siteEntity, publisher:siteEntity,
  datePublished:post.published, dateModified:latest([post.published, post.date.length === 10 ? post.date : ""])});
const boardSchema = (board, description) => ({"@context":"https://schema.org", "@type":"CollectionPage", name:board.title,
  description, inLanguage:"zh-CN", url:origin+board.path,
  mainEntity:{"@type":"ItemList", numberOfItems:board.posts.length, itemListElement:newestFirst(board.posts).map((post, i) =>
    ({"@type":"ListItem", position:i+1, name:post.title, url:origin+post.path}))}});

for (const board of boards) {
  const {title, key, posts:items} = board;
  const description = `${title}：注册、充值、费用、失败案例与评论反馈整理，共${items.length}篇。`;
  // 主题页单栏阅读：原小标题升为 h2，保留 A/B 序号（正文里有「按 A/B 两栏走」的说法）。
  const rest = linkPostNumbers(linkify(board.rest, false)).replace(/<(\/?)h3>/g, "<$1h2>");
  page({...board, description, current:key, schema:boardSchema(board, description)}, `<nav class="crumbs" aria-label="位置"><a href="/">首页</a><span aria-hidden="true">/</span><span>${board.name}</span></nav>
<h1>${title}</h1>
<p class="board-sub">${escape(board.sub)}</p>
<div class="g-facts">${board.facts}</div>
${finderLink(board)}
${rest}
<h2>${board.name} 指南（${items.length} 篇）</h2>
<ol class="post-rows">${newestFirst(items).map(post => postRow(post)).join("")}</ol>`);

  items.forEach((post, i) => {
    const refs = claims.filter(record => record.ids.includes(post.number));
    const evidence = refs.length ? `<details><summary>核对记录 · ${refs.length} 条</summary><ul>${refs.map(r =>
      `<li><b>${escape(r.source_type)} · ${r.status}</b>　${escape(r.claim)}（${r.last_verified}）${r.conflict_note ? " · " + escape(r.conflict_note) : ""} · <a href="${escape(r.source_urls)}" target="_blank" rel="noopener">${escape(r.source_label)} ↗</a></li>`).join("")}</ul></details>` : "";
    const issue = `${repo}/issues/new?template=correction.yml&amp;title=${encodeURIComponent(`[纠错] 指南 ${post.number} · ${post.id}`)}`;
    // 保留作者指定的相关指南。没有指定时，优先推荐同主题、同类型的两篇。
    const next = post.related.length ? post.related.map(id => {
      assert(posts.has(id), `接着读引用未知文章 ${id}`);
      return posts.get(id);
    }) : [...items.slice(i + 1), ...items.slice(0, i)]
      .sort((a, b) => Number(b.type === post.type) - Number(a.type === post.type)).slice(0, 2);
    const action = {
      fix:["按顺序排查", "跳到排查步骤"], alert:["现在该做什么", "查看应对步骤"],
      price:[post.sections[0][0], "查看价格对比"], compare:["怎么选", "查看选择建议"]
    }[post.type];
    const sections = post.sections.map(([heading, content]) => {
      const anchor = heading === action?.[0] ? ' id="next-step"' : "";
      return `<h2${anchor}>${heading}</h2>\n${enhanceTables(content)}`;
    }).join("\n");
    const finder = finderLink(board, post);
    page({...post, current:key, inBoard:true, feedback:issue, schema:articleSchema(post)}, linkify(`<nav class="crumbs" aria-label="位置"><a href="/">首页</a><span aria-hidden="true">/</span><a href="${board.path}">${board.title}</a><span aria-hidden="true">/</span><span>指南 ${post.number}</span></nav>
<article class="post" id="${post.id}" aria-labelledby="${post.id}-title">
<h1 id="${post.id}-title">${post.titleHtml}</h1>
<p class="byline"><span>指南 ${post.number}</span><span>${post.meta}</span><span>公开资料整理，本站未下单实测</span></p>
${post.change ? `<p class="change"><b>${post.date} ${post.change.kind}：</b>${escape(post.change.text)}</p>\n` : ""}${post.forWhom ? `<p class="for-whom"><b>写给：</b>${linkPostNumbers(post.forWhom)}</p>\n` : ""}<div class="verdict"><span class="verdict-label">先说结论</span>${linkPostNumbers(post.verdict)}${post.basis.length ? `
<ul class="basis" aria-label="结论的依据">${post.basis.map(({kind, text}) => `<li><b>${kind}</b><span>${text}</span></li>`).join("")}</ul>` : ""}</div>
${action ? `<a href="#next-step" class="finder-link">${action[1]} ↓</a>` : finder}
${linkPostNumbers(sections)}
<h2>评论反馈</h2>
<p>${linkPostNumbers(post.feedback)}</p>
${action ? finder : ""}
<section class="sources" aria-labelledby="${post.id}-sources">
<h2 id="${post.id}-sources">来源与核对</h2>
<p>付款前请核对平台支持地区与账号资格；用户反馈只代表对应日期与条件。</p>
${sourceList(post)}
${post.interest ? `<p><span class="k">来源提醒</span>${post.interest}</p>\n` : ""}${evidence}
</section>
</article>
<section class="more" aria-labelledby="${post.id}-more">
<h2 id="${post.id}-more">接着读</h2>
<ol class="post-rows">${next.map(item => postRow(item, item.board !== board)).join("")}</ol>
</section>`, false));
  });
}

page({title:"页面不存在", description:"没有找到这个页面，可从指南目录或首页的筛选与搜索重新进入。",
  path:"/404.html", file:"404.html"}, `<h1>没有找到这个页面</h1>
<p>链接可能已调整或输入有误。可以从上方指南目录进入，或回到首页<a href="/#finder">查材料</a>、<a href="/#lookup">搜索报错</a>。</p>
<p>站内链接失效请<a href="${repo}/issues/new?template=correction.yml" rel="noreferrer">提交纠错 ↗</a>。</p>`);

// 搜索索引：首页搜索框和旧锚点跳转按需加载。
pages.set("search.json", JSON.stringify([...posts.values()].map(post => ({
  id:post.id, n:post.number, board:post.board.name, path:post.path, title:post.title, text:post.text,
  tags:materialTags(post.title + " " + post.text, post.id)
}))) + "\n");

// 命令行 Skill：匹配代码随 Skill 一起安装，线上只提供规则数据，命令行不下载也不执行线上脚本。
pages.set("finder-rules.json", JSON.stringify(RULES) + "\n");
// 首页加载 /home.mjs，它再引用 /finder.mjs 和 /finder-decision.mjs；后两个 Skill 里也带一份，都从 src/ 复制。
pages.set("home.mjs", read("src/home.mjs"));
const skillCopies = new Map();
for (const file of ["finder.mjs", "finder-decision.mjs"]) {
  pages.set(file, read(`src/${file}`));
  skillCopies.set(`skills/useoverseas/scripts/${file}`, read(`src/${file}`));
}

// Skill 目录：安装工具和 Agent 按约定读 /.well-known/agent-skills/index.json，发现并下载 Skill。
// 规范：https://github.com/cloudflare/agent-skills-discovery-rfc （0.2.0）。digest 是压缩包的 SHA-256。
const skillFile = path => skillCopies.get(`skills/useoverseas/${path}`) ?? read(`skills/useoverseas/${path}`);
const skillField = key => skillFile("SKILL.md").match(new RegExp(`^${key}: (.+)$`, "m"))[1];
const skillZip = storedZip(["SKILL.md", "scripts/cli.mjs", "scripts/finder-decision.mjs", "scripts/finder.mjs"]
  .map(path => [path, skillFile(path)]));
pages.set(".well-known/agent-skills/useoverseas.zip", skillZip);
pages.set(".well-known/agent-skills/index.json", JSON.stringify({
  $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
  skills: [{
    name: skillField("name"), type: "archive", description: skillField("description"),
    url: "/.well-known/agent-skills/useoverseas.zip",
    digest: `sha256:${createHash("sha256").update(skillZip).digest("hex")}`
  }]
}, null, 2) + "\n");

// RSS：新文章和重新核对都算一条更新。guid 带核对日期，日期变了才会再推一次，只改错字不会重复推送。
// 列出全部文章：一次集中复核几十篇时也不会有文章被挤出订阅。日期只到月份的按当月 1 日计；
// 时间统一取北京时间零点，保证每次生成结果一致。
const feedDate = date => date.length === 10 ? date : `${date}-01`;
const rfc822 = date => new Date(`${feedDate(date)}T00:00:00+08:00`).toUTCString();
const xml = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const feed = [...posts.values()].sort((a, b) => feedDate(b.date).localeCompare(feedDate(a.date)) || b.number - a.number);
pages.set("feed.xml", `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${SITE} · ${TAGLINE}</title>
<link>${origin}/</link>
<atom:link href="${origin}/feed.xml" rel="self" type="application/rss+xml"/>
<description>海外 AI 注册、订阅与报错整理：新文章与重新核对，按核对日期排列。</description>
<language>zh-CN</language>
<lastBuildDate>${rfc822(feed[0].date)}</lastBuildDate>
${feed.map(post => `<item>
<title>${xml(post.title)}</title>
<link>${origin}${post.path}</link>
<guid isPermaLink="false">${origin}${post.path}#${feedDate(post.date)}</guid>
<pubDate>${rfc822(post.date)}</pubDate>
<category>${xml(post.board.title)}</category>
<description>${xml((post.change ? `${post.change.kind}：${post.change.text} ` : "") + post.description)}</description>
</item>`).join("\n")}
</channel>
</rss>
`);

// 站点地图日期：文章用核对日期，主题页取主题内最新一篇，首页取全站最新。日期不准搜索引擎会整体忽略它，
// IndexNow 推送也靠它判断哪些页面变了。changefreq 搜索引擎不采用，不再输出。
const lastmod = new Map([["/", lastUpdate]]);
for (const board of boards) lastmod.set(board.path, latest(board.posts.map(post => post.date)));
for (const post of posts.values()) lastmod.set(post.path, post.date);
const urls = [...pages.keys()].filter(file => file.endsWith("index.html")).map(file => {
  const path = "/" + file.slice(0, -10);
  assert(/^\d{4}-\d{2}-\d{2}$/.test(lastmod.get(path)), `站点地图缺少日期 ${path}`);
  return `  <url><loc>${origin}${path}</loc><lastmod>${lastmod.get(path)}</lastmod></url>`;
});
pages.set("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`);

const outputs = [...[...pages].map(([path, content]) => [`public/${path}`, content]), ...skillCopies];
for (const [path, content] of outputs) {
  if (existsSync(path) && readFileSync(path).equals(Buffer.from(content))) continue;
  if (check) {
    console.error(`需要同步 ${path}`);
    process.exitCode = 1;
  } else {
    mkdirSync(dirname(path), {recursive:true});
    writeFileSync(path, content);
  }
}
// 文章删除、改名或换主题后，旧网页不会自己消失，会一直留在线上。public/ 里的 index.html 都由这里生成，多出来的就是旧网页。
for (const file of readdirSync("public", {recursive:true}).map(path => path.replaceAll("\\", "/"))) {
  if (!/(^|\/)index\.html$/.test(file) || pages.has(file)) continue;
  if (check) {
    console.error(`多余的旧网页 public/${file}`);
    process.exitCode = 1;
  } else {
    rmSync(`public/${file}`);
    console.log(`已删除旧网页 public/${file}`);
  }
}
console.log(`${boards.length} 个主题，${posts.size} 篇文章，${claims.length} 条核对记录`);
