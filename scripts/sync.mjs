// 正文来源是 src/index.html。首页（只放摘要）、板块页、文章页、404、站点地图和搜索索引都由它生成。
// 先检查结构再写入；--check 只比对不写入，CI 用它发现忘记同步的改动。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { boardPath, postPath } from "../finder.mjs";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const check = process.argv.includes("--check");
const read = path => readFileSync(path, "utf8");
const escape = s => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const plain = html => html.replace(/<[^>]+>/g, "").replaceAll("&amp;", "&").replace(/\s+/g, " ").trim();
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
const posts = new Map(), boards = [];
const panelPattern = /<section class="guide-panel" id="panel-(\w+)"[^>]*>([\s\S]*?)<\/section>/g;
const postPattern = /<article class="mini" id="([\w-]+)" data-post="post-(\d+)"([^>]*)>([\s\S]*?)<\/article>/g;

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

// 台账约定单行、无英文逗号和双引号的字段，避免误读错列的数据。
const [header, ...rows] = read("docs/claim-ledger.csv").trim().split(/\r?\n/);
const columns = header.split(",");
const claims = rows.map((row, i) => {
  const values = row.split(",");
  assert(!row.includes('"') && values.length === columns.length, `台账第 ${i+2} 行格式错误`);
  const record = Object.fromEntries(columns.map((key, j) => [key, values[j]]));
  assert(/^https:\/\/\S+$/.test(record.source_urls) && /^\d{4}-\d{2}-\d{2}$/.test(record.last_verified));
  assert(["有效", "存疑", "已失效"].includes(record.status));
  return {...record, ids: record.post_ids.split(" ")};
});

// 文章源码按固定结构拆成字段；结构不符直接报错，避免生成残缺页面。
function parsePost(id, number, html, board, attrs) {
  const field = (pattern, name, optional) => {
    const match = html.match(pattern);
    assert(match || optional, `整理帖 ${number} 缺少${name}`);
    return match;
  };
  const [, meta] = field(/<span class="post-meta">(.*?)<\/span>/, "核对日期");
  const [, titleHtml] = field(/<h3 class="post-title" id="[\w-]+-title"><a href="#[\w-]+">(.*?)<\/a><\/h3>/, "标题");
  const [, verdict] = field(/<p class="digest-verdict"><b>先说结论：<\/b>(.*?)<\/p>/, "结论");
  const grid = field(/<div class="digest-grid">\s*<div><h4>(.*?)<\/h4>(<ul>[\s\S]*?<\/ul>)<\/div>\s*<div><h4>(.*?)<\/h4>(<ul>[\s\S]*?<\/ul>)<\/div>\s*<\/div>/, "要点");
  const [, feedback] = field(/<p class="feedback"><b>评论反馈汇总：<\/b>(.*?)<\/p>/, "评论反馈");
  const [, fit] = field(/<p class="digest-fit"><b>适合谁：<\/b>(.*?)<\/p>/, "适合谁");
  const interest = field(/<p class="interest"><b>来源提醒：<\/b>(.*?)<\/p>/, "来源提醒", true)?.[1];
  const [, sourceLabel, sourceLinks] = field(/<div class="source-row"><span class="src-label">(.*?)：?<\/span>(.*?)<\/div>/, "来源");
  const related = [...(field(/<div class="related">(.*?)<\/div>/, "接着读", true)?.[1] ?? "")
    .matchAll(/data-goto-post="([\w-]+)"/g)].map(match => match[1]);
  const date = meta.match(/<time datetime="([^"]+)"/)[1];
  const title = plain(titleHtml);
  // 浏览器标签和搜索结果只显示约 30 个汉字：优先用 data-short-title，没写就取标题冒号前半句。
  const shortTitle = plain(attrs.match(/ data-short-title="([^"]+)"/)?.[1] ?? title.split("：")[0]);
  return {id, number, board, title, shortTitle, titleHtml, meta, date, verdict, description: plain(verdict),
    sections: [[grid[1], grid[2]], [grid[3], grid[4]]], feedback, fit, interest, sourceLabel, sourceLinks,
    related, path: postPath(board.key, id), text: plain(html).toLowerCase()};
}

for (const [, key, body] of source.matchAll(panelPattern)) {
  const name = source.match(new RegExp(`data-board="${key}"[^>]*>\\s*<span[^>]*></span><span class="b-name">([^<]+)`))[1];
  const title = name + (key === "muse" ? " 注册" : ["ucard", "gift", "sim"].includes(key) ? "" : " 注册与订阅");
  const [summary, articles] = body.split('<div class="g-sites">');
  assert(articles, `缺少整理帖容器 ${key}`);
  const head = summary.match(/<div class="g-head">[\s\S]*?<div class="g-facts">[\s\S]*?<\/div>\s*<\/div>/)?.[0];
  assert(head, `板块要点结构错误 ${key}`);
  const board = {key, name, title, path: boardPath(key), head, sub: plain(head.match(/<small>(.*?)<\/small>/)[1]),
    facts: head.match(/<div class="g-facts">([\s\S]*?)<\/div>/)[1], rest: summary.split(head)[1].trim(), posts: []};
  boards.push(board);
  for (const [, id, number, attrs, html] of articles.matchAll(postPattern)) {
    assert(!posts.has(id) && ![...posts.values()].some(post => post.number === number), `文章锚点或编号重复 ${id}`);
    const post = parsePost(id, number, html, board, attrs);
    posts.set(id, post);
    board.posts.push(post);
  }
  assert(board.posts.length && board.posts.length === articles.split("<article ").length - 1, `未识别的文章结构 ${key}`);
}
assert.equal(boards.length, 8);
const numbers = new Set([...posts.values()].map(post => post.number));
for (const record of claims) for (const n of record.ids) assert(numbers.has(n), `台账引用未知编号 ${n}`);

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
  const rest = linkify(board.rest, false).replace(/<(\/?)h3>/g, "<$1h2>");
  page({...board, description, current:key}, `<nav class="crumbs" aria-label="位置"><a href="/">首页</a><span aria-hidden="true">/</span><span>${board.name}</span></nav>
<h1>${title}</h1>
<p class="board-sub">${escape(board.sub)}</p>
<div class="g-facts">${board.facts}</div>
${rest}
<h2>本板块整理帖（${items.length} 篇）</h2>
<ol class="post-rows">${items.map(post => postRow(post)).join("")}</ol>`);

  items.forEach((post, i) => {
    const refs = claims.filter(record => record.ids.includes(post.number));
    const evidence = refs.length ? `<details><summary>核对记录 · ${refs.length} 条</summary><ul>${refs.map(r =>
      `<li>${escape(r.claim)}（${r.status} · ${r.last_verified}） · <a href="${escape(r.source_urls)}" target="_blank" rel="noopener">${escape(r.source_label)} ↗</a></li>`).join("")}</ul></details>` : "";
    const issue = `${repo}/issues/new?template=correction.yml&amp;title=${encodeURIComponent(`[纠错] 整理帖 ${post.number} · ${post.id}`)}`;
    // 接着读：优先用文章指定的相关帖，否则取本板块后面三篇。
    const next = post.related.length ? post.related.map(id => {
      assert(posts.has(id), `接着读引用未知文章 ${id}`);
      return posts.get(id);
    }) : [...items.slice(i + 1), ...items.slice(0, i)].slice(0, 3);
    const sections = post.sections.map(([heading, list]) => `<h2>${heading}</h2>\n${list}`).join("\n");
    page({...post, current:key, inBoard:true}, linkify(`<nav class="crumbs" aria-label="位置"><a href="/">首页</a><span aria-hidden="true">/</span><a href="${board.path}">${board.title}</a><span aria-hidden="true">/</span><span>整理帖 ${post.number}</span></nav>
<article class="post" id="${post.id}" aria-labelledby="${post.id}-title">
<h1 id="${post.id}-title">${post.titleHtml}</h1>
<p class="byline"><span>整理帖 ${post.number}</span><span>${post.meta}</span><span>公开资料整理，本站未下单实测</span></p>
<div class="verdict"><span class="verdict-label">先说结论</span>${post.verdict}</div>
${sections}
<h2>评论反馈</h2>
<p>${post.feedback}</p>
<h2>适合谁</h2>
<p>${post.fit}</p>
<section class="sources" aria-labelledby="${post.id}-sources">
<h2 id="${post.id}-sources">来源与核对</h2>
<p>付款前请核对平台支持地区与账号资格；用户反馈只代表对应日期与条件。</p>
<p><span class="k">${post.sourceLabel}</span>${post.sourceLinks}</p>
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

const urls = [...pages.keys()].filter(file => file.endsWith("index.html")).map(file => `  <url><loc>${origin}/${file.slice(0, -10)}</loc><lastmod>${modified}</lastmod><changefreq>daily</changefreq></url>`);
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
