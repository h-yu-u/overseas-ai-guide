// 首页为正文来源。只替换派生标记，先检查结构，再写入静态页面。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const check = process.argv.includes("--check");
const read = path => readFileSync(path, "utf8");
const escape = s => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const plain = html => html.replace(/<[^>]+>/g, "").replaceAll("&amp;", "&").trim();
const json = value => JSON.stringify(value).replaceAll("<", "\\u003c");
const origin = "https://useoverseas.com";
const repo = "https://github.com/h-yu-u/overseas-ai-guide";
const paths = {ucard:"u-card", gift:"gift-card", sim:"sim-card"};
const pages = new Map();
let home = read("index.html");
const style = home.match(/<style>[\s\S]*?<\/style>/)[0];
const footer = home.match(/<footer .*?<\/footer>/)[0];
const icon = home.match(/<link rel="icon"[^>]*>/)[0];
const graph = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const entity = id => graph["@graph"].find(item => item["@id"] === id);
const modified = entity("#webpage").dateModified;
const posts = new Map(), numbers = new Set(), boards = [];
const panelPattern = /<section class="guide-panel" id="panel-(\w+)"[^>]*>([\s\S]*?)<\/section>/g;
const postPattern = /<article class="mini" id="([\w-]+)" data-post="post-(\d+)"[\s\S]*?<\/article>/g;

// 台账约定单行、无英文逗号和双引号的字段，避免误读错列的数据。
const [header, ...rows] = read("docs/claim-ledger.csv").trim().split(/\r?\n/);
const columns = header.split(",");
const claims = rows.map((row, i) => {
  const values = row.split(",");
  assert(!row.includes('"') && values.length === columns.length, `台账第 ${i+2} 行格式错误`);
  const record = Object.fromEntries(columns.map((key, j) => [key, values[j]]));
  assert(/^https:\/\//.test(record.source_urls) && /^\d{4}-\d{2}-\d{2}$/.test(record.last_verified));
  assert(["有效", "存疑", "已失效"].includes(record.status));
  return {...record, ids: record.post_ids.split(" ")};
});

function withSources(html, id, number) {
  const refs = claims.filter(record => record.ids.includes(number));
  const title = encodeURIComponent(`[纠错] 整理帖 ${number} · ${id}`);
  const rows = refs.map(r => `<li>${escape(r.claim)}（${r.status} · ${r.last_verified}） · <a href="${escape(r.source_urls)}" target="_blank" rel="noopener">${escape(r.source_label)} ↗</a></li>`);
  const evidence = rows.length ? `<details><summary>核对记录 · ${rows.length} 条</summary><ul>${rows.join("")}</ul></details>` : "";
  const correction = `<a href="${repo}/issues/new?template=correction.yml&amp;title=${title}" rel="noreferrer">纠错 / 补充来源 ↗</a>`;
  return html.replace(/<div class="source-row" data-generated>.*?<\/div>/g, "")
    .replace("</article>", `<div class="source-row" data-generated>${evidence}${correction}</div></article>`);
}

home = home.replace(panelPattern, (section, key, body) => {
  const name = home.match(new RegExp(`data-board="${key}"[^>]*>\\s*<span[^>]*></span><span class="b-name">([^<]+)`))[1];
  const title = name + (key === "muse" ? " 注册" : paths[key] ? "" : " 注册与订阅");
  const path = `/${paths[key] || key}/`;
  const [summary, articles] = body.split('<div class="g-sites">');
  assert(articles, `缺少整理帖容器 ${key}`);
  const board = {key, name, title, path, summary:summary.trimEnd(), posts:[]};
  boards.push(board);
  const updated = articles.replace(postPattern, (html, id, number) => {
    assert(!posts.has(id) && !numbers.has(number), `文章锚点或编号重复 ${id}`);
    numbers.add(number);
    const title = plain(html.match(/<h3 class="post-title".*?<\/h3>/)[0]);
    const description = plain(html.match(/<p class="digest-verdict">.*?<\/p>/)[0]).replace(/^先说结论：/, "");
    const date = html.match(/<time datetime="([^"]+)"/)[1];
    const content = withSources(html, id, number);
    const post = {id, number, title, description, date, path:`${path}${id}/`, content, board};
    posts.set(id, post);
    board.posts.push(post);
    return content;
  });
  assert(board.posts.length && board.posts.length === articles.split("<article ").length - 1, `未识别的文章结构 ${key}`);
  return section.replace(articles, () => updated);
});
assert.equal(boards.length, 8);
for (const record of claims) for (const n of record.ids) assert(numbers.has(n), `台账引用未知编号 ${n}`);

const list = entity("#posts-list");
const old = new Map(list.itemListElement.map(({item}) => [item["@id"].split("#").pop(), item]));
list.numberOfItems = posts.size;
list.name = `站内整理帖（${posts.size} 篇）`;
list.itemListElement = [...posts.values()].map((post, i) => {
  const item = { ...old.get(post.id), "@type":"Article", "@id":"#"+post.id, headline:post.title,
    description:post.description, inLanguage:"zh-CN", articleSection:post.board.title,
    mainEntityOfPage:origin+post.path };
  if (post.date.length === 10) item.dateModified = post.date;
  else delete item.dateModified;
  return {"@type":"ListItem", position:i+1, url:origin+post.path, item};
});
home = home.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/,
  () => `<script type="application/ld+json">\n${json(graph)}\n</script>`)
  .replace(/\d+ 篇(站内)?整理帖/g, (_, suffix) => `${posts.size} 篇${suffix || ""}整理帖`);
pages.set("index.html", home);

const nav = boards.map(b => `<a href="${b.path}">${b.name}</a>`).join(" · ");
// 只有目录页进入站点地图并带规范链接；404 页可能在任意路径下返回，标 noindex。
function page({title, description, path, date, board, file = path.slice(1)+"index.html"}, body) {
  const url = origin + path;
  const schema = board && {"@context":"https://schema.org", "@type":"Article", headline:title,
    description, inLanguage:"zh-CN", mainEntityOfPage:url, articleSection:board.title,
    dateModified:date.length === 10 ? date : undefined};
  const meta = escape(description), label = escape(title);
  const indexing = file.endsWith("index.html")
    ? `<link rel="canonical" href="${url}"><meta property="og:title" content="${label}"><meta property="og:description" content="${meta}"><meta property="og:url" content="${url}"><meta property="og:type" content="${board ? "article" : "website"}">`
    : `<meta name="robots" content="noindex">`;
  pages.set(file, `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${label}｜海外AI注册攻略</title><meta name="description" content="${meta}">${icon}
${indexing}
${style}${schema ? `<script type="application/ld+json">${json(schema)}</script>` : ""}</head><body><main class="wrap" style="max-width:880px;margin:0 auto;padding:24px 16px 64px;overflow-wrap:anywhere">
<nav style="margin-bottom:20px"><a href="/">海外AI注册攻略</a> · ${nav}</nav>
${body}
${footer}</main></body></html>
`);
}
const links = items => items.map(p => `<li><a href="${p.path}">${escape(p.title)}</a></li>`).join("");
for (const board of boards) {
  const {title, key, summary, posts:items} = board;
  const description = `${title}：注册、充值、费用、失败案例与评论反馈整理，共${items.length}篇。`;
  page({...board, description}, `<h1>${title}</h1><section class="guide-panel" id="panel-${key}" aria-labelledby="panel-${key}-heading">${summary}
  </section>
  <h2>本板块整理帖</h2><ul>${links(items)}</ul>`);
  for (const post of items) {
    const article = post.content.replace(/<h3 class="post-title".*?<\/h3>/, "")
      .replace(/href="#([\w-]+)"/g, (_, id) => `href="${posts.get(id).path}"`);
    const more = article.includes('class="related"') ? "" :
      `<h2>接着读</h2><ul>${links(items.filter(p => p !== post).slice(0, 3))}</ul>`;
    page(post, `<p><a href="${board.path}">← ${title}</a></p><h1 id="${post.id}-title">${escape(post.title)}</h1>
<p class="post-meta">公开资料整理，本站未下单实测。付款前请核对平台地区与账号资格。</p>
${article}${more}`);
  }
}
page({title:"页面不存在", description:"没有找到这个页面，可从板块导航或首页的筛选与搜索重新进入。",
  path:"/404.html", file:"404.html"}, `<h1>没有找到这个页面</h1>
<p>链接可能已调整或输入有误。可以从上方板块进入，或回到首页<a href="/#finder">按材料筛选</a>、<a href="/#lookup">搜索报错</a>。</p>
<p>站内链接失效请<a href="${repo}/issues/new?template=correction.yml" rel="noreferrer">提交纠错 ↗</a>。</p>`);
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
