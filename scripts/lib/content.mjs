// 解析 src/index.html 的板块与文章，以及核对台账。同步脚本和来源核对脚本共用这一份解析：
// 新文章只要按现有结构写，两边都会自动纳入；结构不符直接报错，避免生成残缺页面或漏查。
import assert from "node:assert/strict";
import { boardPath, postPath } from "../../finder.mjs";

export const plain = html => html.replace(/<[^>]+>/g, "").replaceAll("&amp;", "&").replace(/\s+/g, " ").trim();
export const panelPattern = /<section class="guide-panel" id="panel-(\w+)"[^>]*>([\s\S]*?)<\/section>/g;
const postPattern = /<article class="mini" id="([\w-]+)" data-post="post-(\d+)"([^>]*)>([\s\S]*?)<\/article>/g;

// 文章类型与正文小标题，对应 docs/writing/ 里的五份类型文档。文章写 data-type 后按这里检查：
// 必需的小标题都要有，顺序一致，不能出现表外的小标题。没写 data-type 的旧文章仍按两组要点 + 适合谁解析。
export const TEMPLATES = {
  howto:   {name: "开通流程", doc: "docs/writing/howto.md", sections: [["开始前确认", true], ["步骤", true], ["费用和退款", false], ["别做这些", true]]},
  fix:     {name: "报错排查", doc: "docs/writing/fix.md", sections: [["先看是哪种失败", true], ["按顺序排查", true], ["别做这些", true], ["还是不行", true]]},
  price:   {name: "价格档位", doc: "docs/writing/price.md", sections: [[/^.{1,8}对比$/, true], ["容易混的地方", true], ["价格以哪里为准", true]]},
  compare: {name: "方案对比", doc: "docs/writing/compare.md", sections: [["按什么假设算", false], [/^.{1,12}对比$/, true], ["怎么选", true], ["各自的坑", true]]},
  alert:   {name: "风险与应急", doc: "docs/writing/alert.md", sections: [["发生了什么", true], ["影响谁", true], ["现在该做什么", true], ["还没确定的", false]]}
};
const matches = (spec, heading) => typeof spec === "string" ? spec === heading : spec.test(heading);

// 按模板逐个对齐小标题：返回问题描述，没有问题返回 ""。
export function checkSections(type, headings) {
  const spec = TEMPLATES[type]?.sections;
  if (!spec) return `未知文章类型 ${type}`;
  let i = 0;
  for (const heading of headings) {
    while (i < spec.length && !matches(spec[i][0], heading)) {
      if (spec[i][1]) return `缺少小标题「${spec[i][0]}」或顺序不对（遇到「${heading}」）`;
      i++;
    }
    if (i === spec.length) return `小标题「${heading}」不在${TEMPLATES[type].name}模板里`;
    i++;
  }
  const rest = spec.slice(i).find(([, required]) => required);
  return rest ? `缺少小标题「${rest[0]}」` : "";
}

export function parseContent(source, ledgerCsv) {
  const posts = new Map(), boards = [];
  // 台账约定单行、无英文逗号和双引号的字段，避免误读错列的数据。
  const [header, ...rows] = ledgerCsv.trim().split(/\r?\n/);
  const columns = header.split(",");
  const claims = rows.map((row, i) => {
    const values = row.split(",");
    assert(!row.includes('"') && values.length === columns.length, `台账第 ${i+2} 行格式错误`);
    const record = Object.fromEntries(columns.map((key, j) => [key, values[j]]));
    assert(/^https:\/\/\S+$/.test(record.source_urls) && /^\d{4}-\d{2}-\d{2}$/.test(record.last_verified));
    assert(["有效", "存疑", "已失效"].includes(record.status));
    assert(record.source_type?.trim(), `台账第 ${i+2} 行缺少来源类型`);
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
    const type = attrs.match(/ data-type="(\w+)"/)?.[1];
    let sections, fit, forWhom;
    if (type) {
      // 按类型写的文章：「写给」放在结论前，正文是若干 <div class="part"><h4>小标题</h4>内容</div>。
      // 不用 <section>：板块容器本身是 <section>，嵌套会让板块解析提前结束。
      [, forWhom] = field(/<p class="digest-for"><b>写给：<\/b>(.*?)<\/p>/, "写给");
      const [, body] = field(/<div class="digest-body">([\s\S]*?)<\/div>\s*<p class="feedback">/, "正文");
      sections = [...body.matchAll(/<div class="part"><h4>(.*?)<\/h4>([\s\S]*?)<\/div>/g)].map(match => [match[1], match[2].trim()]);
      assert.equal(body.replace(/<div class="part"><h4>.*?<\/h4>[\s\S]*?<\/div>/g, "").trim(), "", `整理帖 ${number} 正文里有小标题之外的内容`);
      const problem = checkSections(type, sections.map(([heading]) => heading));
      assert(!problem, `整理帖 ${number}（${TEMPLATES[type]?.name ?? type}）：${problem}，见 ${TEMPLATES[type]?.doc ?? "docs/writing/README.md"}`);
      assert(!html.includes("<section") && !html.includes('class="digest-fit"'), `整理帖 ${number} 按类型写时用「写给」，不再写「适合谁」`);
    } else {
      const grid = field(/<div class="digest-grid">\s*<div><h4>(.*?)<\/h4>(<ul>[\s\S]*?<\/ul>)<\/div>\s*<div><h4>(.*?)<\/h4>(<ul>[\s\S]*?<\/ul>)<\/div>\s*<\/div>/, "要点");
      sections = [[grid[1], grid[2]], [grid[3], grid[4]]];
      [, fit] = field(/<p class="digest-fit"><b>适合谁：<\/b>(.*?)<\/p>/, "适合谁");
    }
    const [, feedback] = field(/<p class="feedback"><b>评论反馈汇总：<\/b>(.*?)<\/p>/, "评论反馈");
    const interest = field(/<p class="interest"><b>来源提醒：<\/b>(.*?)<\/p>/, "来源提醒", true)?.[1];
    const [, sourceLabel, sourceLinks] = field(/<div class="source-row"><span class="src-label">(.*?)：?<\/span>(.*?)<\/div>/, "来源");
    const related = [...(field(/<div class="related">(.*?)<\/div>/, "接着读", true)?.[1] ?? "")
      .matchAll(/data-goto-post="([\w-]+)"/g)].map(match => match[1]);
    const date = meta.match(/<time datetime="([^"]+)"/)[1];
    const title = plain(titleHtml);
    // 浏览器标签和搜索结果只显示约 30 个汉字：优先用 data-short-title，没写就取标题冒号前半句。
    const shortTitle = plain(attrs.match(/ data-short-title="([^"]+)"/)?.[1] ?? title.split("：")[0]);
    return {id, number, board, type, title, shortTitle, titleHtml, meta, date, verdict, description: plain(verdict),
      sections, feedback, fit, forWhom, interest, sourceLabel, sourceLinks,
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
  const numbers = new Set([...posts.values()].map(post => post.number));
  for (const record of claims) for (const n of record.ids) assert(numbers.has(n), `台账引用未知编号 ${n}`);
  return {boards, posts, claims};
}
