// 正文来源是 src/index.html。首页（只放摘要）、板块页、文章页、404、站点地图和搜索索引都由它生成。
// 先检查结构再写入；--check 只比对不写入，CI 用它发现忘记同步的改动。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { panelPattern, parseContent } from "./lib/content.mjs";
import { PLANS, CAUTIONS, GAP_POSTS } from "../finder.mjs";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const check = process.argv.includes("--check");
const read = path => readFileSync(path, "utf8");
const escape = s => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const json = value => JSON.stringify(value).replaceAll("<", "\\u003c");
const origin = "https://useoverseas.com";
const repo = "https://github.com/h-yu-u/overseas-ai-guide";
const SITE = "UseOverseas", TAGLINE = "海外 AI 开通指南";
const pages = new Map();
const source = read("src/index.html");
const footer = source.match(/<footer class="site-footer">.*?<\/footer>/)[0];
const icon = source.match(/<link rel="icon"[^>]*>/)[0];
const graph = JSON.parse(source.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const entity = id => graph["@graph"].find(item => item["@id"] === id);
const modified = entity("#webpage").dateModified;

// 样式和脚本放在 /assets/（_headers 设为长期缓存），地址带内容哈希，改了文件地址就变。
const version = path => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 10);
const themeColor = scheme => `<meta name="theme-color" media="(prefers-color-scheme: ${scheme})" content="${scheme === "dark" ? "#0d1215" : "#f3f5f6"}">`;
// 首屏绘制前应用用户选过的外观，避免深色用户先看到浅色页面闪一下。
const siteHead = `${themeColor("light")}
${themeColor("dark")}
<script>try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}</script>
<link rel="stylesheet" href="/assets/site.css?v=${version("assets/site.css")}">
<script src="/assets/site.js?v=${version("assets/site.js")}" defer></script>
<link rel="alternate" type="application/rss+xml" title="${SITE} 更新" href="/feed.xml">`;
// 分享卡片图由 scripts/og-images.mjs 生成：全站一张，每个板块一张，文章用所属板块的图。
const shareTags = (key, alt) => `<meta property="og:image" content="${origin}/assets/og/${key}.png?v=${version(`assets/og/${key}.png`)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${escape(alt)}">
<meta name="twitter:card" content="summary_large_image">`;

const {boards, posts, claims} = parseContent(source, read("docs/claim-ledger.csv"));
assert.equal(boards.length, 8);
const byNumber = new Map([...posts.values()].map(post => [post.number, post]));

// 只导出卡片实际引用的文章。筛选不依赖搜索索引，请求失败也能打开文章。
const finderPosts = {};
for (const plan of [...PLANS, ...CAUTIONS]) {
  const numbers = plan.postLabel.match(/\d+/g);
  assert.equal(byNumber.get(numbers[0])?.id, plan.post, plan.postLabel);
  for (const n of numbers) {
    const post = byNumber.get(n);
    assert(post, `筛选卡片引用未知文章 ${n}`);
    finderPosts[n] = {path:post.path, title:post.shortTitle};
  }
}
for (const n of Object.values(GAP_POSTS)) {
  const post = byNumber.get(n);
  assert(post, `「还缺」链接引用未知文章 ${n}`);
  finderPosts[n] = {path:post.path, title:post.shortTitle};
}

// 跳过已有链接及 HTML 标签，只改正文中的「帖 01」「整理帖 01/02」等引用。
function linkPostNumbers(html) {
  return html.replace(/<a\b[^>]*>[\s\S]*?<\/a>|<[^>]+>|((?:整理)?帖\s*)(\d{2,}(?:\s*[/、]\s*\d{2,})*)/g,
    (whole, prefix, numbers) => {
      if (!numbers) return whole;
      return prefix + numbers.replace(/\d+/g, n => {
        const post = byNumber.get(n);
        assert(post, `正文引用未知文章 ${n}`);
        return `<a href="${post.path}" aria-label="整理帖 ${n} · ${escape(post.shortTitle)}">${n}</a>`;
      });
    });
}

// U卡、礼品卡、手机卡板块的文章：短标题只提到一个平台时预选它（如整理帖 50 讲 Claude 被封后的礼品卡余额）。
// 用短标题不用完整标题：完整标题会顺带提平台（整理帖 25「港卡……过不了 Claude」），文章本身并不只讲它。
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
  assert.equal(links.join(""), post.sourceLinks, `整理帖 ${post.number} 的来源之间不能夹文字`);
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

// 正文里的 #文章 / #板块 锚点改成独立页面地址；首页自身的锚点（筛选、搜索）指回首页。
const BOARD_ALIAS = {"u-card":"ucard", "gift-card":"gift", "sim-card":"sim"};
const homeIds = new Set([...source.matchAll(/ id="([\w-]+)"/g)].map(match => match[1]));
function linkify(html, onHome) {
  return html.replace(/ data-goto-(?:board|post)="[\w-]+"/g, "").replace(/href="#([\w-]+)"/g, (whole, id) => {
    if (posts.has(id)) return `href="${posts.get(id).path}"`;
    const board = boards.find(b => b.key === (BOARD_ALIAS[id] || id));
    if (board) return onHome ? whole : `href="${board.path}"`;
    assert(homeIds.has(id), `未知锚点 #${id}`);
    return onHome ? whole : `href="/#${id}"`;
  });
}

const icons = {
  mark: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><circle cx="32" cy="32" r="16" stroke="currentColor" stroke-width="7"/><circle cx="32" cy="32" r="5" fill="currentColor"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  theme: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor"/></svg>`
};
// 顶栏：首页放站内锚点，其他页放八个板块入口并标出当前板块。
function siteHeader(current, inBoard) {
  const links = current === "home"
    ? `<a href="#finder">按材料筛选</a><a href="#boards">八大板块</a>`
    : boards.map(b => `<a href="${b.path}"${b.key === current ? ` aria-current="${inBoard ? "true" : "page"}"` : ""}>${b.name}</a>`).join("");
  const modes = [["system", "跟随系统"], ["light", "浅色"], ["dark", "深色"]]
    .map(([mode, label]) => `<button type="button" data-theme-set="${mode}" aria-pressed="${mode === "system"}">${label}</button>`).join("");
  return `<header class="top"><div class="top-inner">
<a class="brand" href="/"><span class="brand-mark">${icons.mark}</span><span class="brand-name">${SITE}<small>${TAGLINE}</small></span></a>
<nav class="nav" aria-label="${current === "home" ? "页内导航" : "板块"}">${links}</nav>
<div class="tools"><a class="search-link" href="${current === "home" ? "" : "/"}#lookup">${icons.search}<span>搜索</span></a><div class="theme" role="group" aria-label="外观">${modes}</div><button type="button" class="theme-cycle" data-theme-cycle aria-label="外观：跟随系统，点按切换为浅色">${icons.theme}<span>系统</span></button></div>
</div></header>`;
}

const postRow = (post, showBoard) => `<li><a href="${post.path}"><span class="pr-no">${post.number}</span><span><span class="pr-title">${escape(post.title)}</span><span class="pr-verdict">${escape(post.description)}</span>${showBoard ? `<span class="pr-board">${post.board.name} · 整理帖 ${post.number}</span>` : ""}</span><span class="pr-date">${post.date} 核对</span></a></li>`;

// 首页：每个板块只放要点和前 4 篇摘要，全文在板块页和文章页。
let home = source.replace(panelPattern, (section, key) => {
  const board = boards.find(b => b.key === key);
  const open = section.match(/^<section[^>]*>/)[0];
  return `${open}
    ${board.head}
    <ol class="post-rows">${board.posts.slice(0, 4).map(post => postRow(post)).join("")}</ol>
    <p class="panel-more"><a href="${board.path}">进入${board.name}板块：步骤、注意事项与全部 ${board.posts.length} 篇 →</a></p>
  </section>`;
});
assert(!home.includes("<article "), "首页仍含文章正文");

const list = entity("#posts-list");
const old = new Map(list.itemListElement.map(({item}) => [item["@id"].split("#").pop(), item]));
list.numberOfItems = posts.size;
list.name = `站内整理帖（${posts.size} 篇）`;
list.itemListElement = [...posts.values()].map((post, i) => {
  const item = { ...old.get(post.id), "@type":"Article", "@id":origin+post.path, headline:post.title,
    description:post.description, inLanguage:"zh-CN", articleSection:post.board.title,
    mainEntityOfPage:origin+post.path };
  if (post.date.length === 10) item.dateModified = post.date;
  else delete item.dateModified;
  return {"@type":"ListItem", position:i+1, url:origin+post.path, item};
});
for (const item of entity("#boards-list").itemListElement) {
  const key = item.url.replace(/^.*#/, "");
  const board = boards.find(b => b.key === (BOARD_ALIAS[key] || key));
  assert(board, `板块列表地址无效 ${item.url}`);
  item.url = origin + board.path;
}
home = linkify(home, true)
  .replace("<!--finder-posts-->", () => `<script type="application/json" id="finder-posts">${json(finderPosts)}</script>`)
  .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => `<script type="application/ld+json">\n${json(graph)}\n</script>`)
  .replace("<!--site-head-->", () => `${siteHead}\n${shareTags("site", `${SITE} · ${TAGLINE}`)}`)
  .replace("<!--site-header-->", () => siteHeader("home"))
  .replace(/\d+ 篇(站内)?整理帖/g, (_, suffix) => `${posts.size} 篇${suffix || ""}整理帖`);
pages.set("index.html", home);

// 只有目录页进入站点地图并带规范链接；404 页可能在任意路径下返回，标 noindex。
function page({title, shortTitle = title, description, path, date, board, current, inBoard, file = path.slice(1)+"index.html"}, body) {
  const url = origin + path;
  const schema = board && {"@context":"https://schema.org", "@type":"Article", headline:title,
    description, inLanguage:"zh-CN", mainEntityOfPage:url, articleSection:board.title,
    dateModified:date.length === 10 ? date : undefined};
  const meta = escape(description), label = escape(title);
  const indexing = file.endsWith("index.html")
    ? `<link rel="canonical" href="${url}"><meta property="og:title" content="${label}"><meta property="og:description" content="${meta}"><meta property="og:url" content="${url}"><meta property="og:type" content="${board ? "article" : "website"}">
${current ? shareTags(current, `${boards.find(b => b.key === current).title} · ${SITE}`) : shareTags("site", `${SITE} · ${TAGLINE}`)}`
    : `<meta name="robots" content="noindex">`;
  pages.set(file, `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="color-scheme" content="light dark">
<title>${escape(shortTitle)}｜${SITE}</title><meta name="description" content="${meta}">${icon}
${indexing}
${siteHead}${schema ? `\n<script type="application/ld+json">${json(schema)}</script>` : ""}</head><body>
${siteHeader(current, inBoard)}
<main class="read" id="main">
${body}
</main>
${footer}
</body></html>
`);
}

for (const board of boards) {
  const {title, key, posts:items} = board;
  const description = `${title}：注册、充值、费用、失败案例与评论反馈整理，共${items.length}篇。`;
  // 板块页单栏阅读：原小标题升为 h2，保留 A/B 序号（正文里有「按 A/B 两栏走」的说法）。
  const rest = linkPostNumbers(linkify(board.rest, false)).replace(/<(\/?)h3>/g, "<$1h2>");
  page({...board, description, current:key}, `<nav class="crumbs" aria-label="位置"><a href="/">首页</a><span aria-hidden="true">/</span><span>${board.name}</span></nav>
<h1>${title}</h1>
<p class="board-sub">${escape(board.sub)}</p>
<div class="g-facts">${board.facts}</div>
${finderLink(board)}
${rest}
<h2>本板块整理帖（${items.length} 篇）</h2>
<ol class="post-rows">${items.map(post => postRow(post)).join("")}</ol>`);

  items.forEach((post, i) => {
    const refs = claims.filter(record => record.ids.includes(post.number));
    const evidence = refs.length ? `<details><summary>核对记录 · ${refs.length} 条</summary><ul>${refs.map(r =>
      `<li><b>${escape(r.source_type)} · ${r.status}</b>　${escape(r.claim)}（${r.last_verified}）${r.conflict_note ? " · " + escape(r.conflict_note) : ""} · <a href="${escape(r.source_urls)}" target="_blank" rel="noopener">${escape(r.source_label)} ↗</a></li>`).join("")}</ul></details>` : "";
    const issue = `${repo}/issues/new?template=correction.yml&amp;title=${encodeURIComponent(`[纠错] 整理帖 ${post.number} · ${post.id}`)}`;
    // 接着读：优先用文章指定的相关帖，否则取本板块后面三篇。
    const next = post.related.length ? post.related.map(id => {
      assert(posts.has(id), `接着读引用未知文章 ${id}`);
      return posts.get(id);
    }) : [...items.slice(i + 1), ...items.slice(0, i)].slice(0, 3);
    const sections = post.sections.map(([heading, content]) => `<h2>${heading}</h2>\n${enhanceTables(content)}`).join("\n");
    page({...post, current:key, inBoard:true}, linkify(`<nav class="crumbs" aria-label="位置"><a href="/">首页</a><span aria-hidden="true">/</span><a href="${board.path}">${board.title}</a><span aria-hidden="true">/</span><span>整理帖 ${post.number}</span></nav>
<article class="post" id="${post.id}" aria-labelledby="${post.id}-title">
<h1 id="${post.id}-title">${post.titleHtml}</h1>
<p class="byline"><span>整理帖 ${post.number}</span><span>${post.meta}</span><span>公开资料整理，本站未下单实测</span></p>
${post.forWhom ? `<p class="for-whom"><b>写给：</b>${linkPostNumbers(post.forWhom)}</p>\n` : ""}<div class="verdict"><span class="verdict-label">先说结论</span>${linkPostNumbers(post.verdict)}</div>
${finderLink(board, post)}
${linkPostNumbers(sections)}
<h2>评论反馈</h2>
<p>${linkPostNumbers(post.feedback)}</p>
${post.fit ? `<h2>适合谁</h2>\n<p>${linkPostNumbers(post.fit)}</p>` : ""}
<section class="sources" aria-labelledby="${post.id}-sources">
<h2 id="${post.id}-sources">来源与核对</h2>
<p>付款前请核对平台支持地区与账号资格；用户反馈只代表对应日期与条件。</p>
${sourceList(post)}
${post.interest ? `<p><span class="k">来源提醒</span>${post.interest}</p>\n` : ""}${evidence}
<p><a href="${issue}" rel="noreferrer">纠错 / 补充来源 ↗</a></p>
</section>
</article>
<section class="more" aria-labelledby="${post.id}-more">
<h2 id="${post.id}-more">接着读</h2>
<ol class="post-rows">${next.map(item => postRow(item, item.board !== board)).join("")}</ol>
</section>`, false));
  });
}

page({title:"页面不存在", description:"没有找到这个页面，可从板块导航或首页的筛选与搜索重新进入。",
  path:"/404.html", file:"404.html"}, `<h1>没有找到这个页面</h1>
<p>链接可能已调整或输入有误。可以从上方板块进入，或回到首页<a href="/#finder">按材料筛选</a>、<a href="/#lookup">搜索报错</a>。</p>
<p>站内链接失效请<a href="${repo}/issues/new?template=correction.yml" rel="noreferrer">提交纠错 ↗</a>。</p>`);

// 搜索索引：首页搜索框和旧锚点跳转按需加载。
pages.set("search.json", JSON.stringify([...posts.values()].map(post => ({
  id:post.id, n:post.number, board:post.board.name, path:post.path, title:post.title, text:post.text
}))) + "\n");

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
<description>${xml(post.description)}</description>
</item>`).join("\n")}
</channel>
</rss>
`);

// 站点地图日期：文章用核对日期，板块页取板块内最新一篇，首页取全站最新。日期不准搜索引擎会整体忽略它，
// IndexNow 推送也靠它判断哪些页面变了。changefreq 搜索引擎不采用，不再输出。
const latest = dates => dates.reduce((a, b) => (a > b ? a : b));
const lastmod = new Map([["/", latest([modified, ...[...posts.values()].map(post => post.date)])]]);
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

for (const [path, html] of pages) {
  if (existsSync(path) && read(path) === html) continue;
  if (check) {
    console.error(`需要同步 ${path}`);
    process.exitCode = 1;
  } else {
    mkdirSync(dirname(path), {recursive:true});
    writeFileSync(path, html);
  }
}
console.log(`${boards.length} 个板块，${posts.size} 篇文章，${claims.length} 条核对记录`);
