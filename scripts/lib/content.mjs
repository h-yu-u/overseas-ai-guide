// 解析主题与文章（由 guide-files.mjs 从 src/ 拼好），以及核对台账。同步脚本和来源核对脚本共用这一份解析：
// 新文章只要按现有结构写，两边都会自动纳入；结构不符直接报错，避免生成残缺页面或漏查。
import assert from "node:assert/strict";
import { BOARD_PATHS, boardPath, postPath } from "../../src/finder.mjs";

export const plain = html => html.replace(/<[^>]+>/g, "").replaceAll("&amp;", "&").replace(/\s+/g, " ").trim();
export const panelPattern = /<section class="guide-panel" id="panel-(\w+)"[^>]*>([\s\S]*?)<\/section>/g;
const postPattern = /<article class="mini" id="([\w-]+)" data-post="post-(\d+)"([^>]*)>([\s\S]*?)<\/article>/g;

// 文章类型与正文小标题，对应 docs/writing/ 里的五份类型文档。文章写 data-type 后按这里检查：
// 必需的小标题都要有，顺序一致，不能出现表外的小标题。每篇都必须写 data-type。
export const TEMPLATES = {
  howto:   {name: "开通流程", doc: "docs/writing/howto.md", sections: [["开始前确认", true], ["步骤", true], ["费用和退款", false], ["别做这些", true]]},
  fix:     {name: "报错排查", doc: "docs/writing/fix.md", sections: [["先看是哪种失败", true], ["按顺序排查", true], ["别做这些", true], ["还是不行", true]]},
  price:   {name: "价格档位", doc: "docs/writing/price.md", sections: [[/^.{1,8}对比$/, true], ["容易混的地方", true], ["价格以哪里为准", true]]},
  compare: {name: "方案对比", doc: "docs/writing/compare.md", sections: [["按什么假设算", false], [/^.{1,12}对比$/, true], ["怎么选", true], ["各自的坑", true]]},
  alert:   {name: "风险与应急", doc: "docs/writing/alert.md", sections: [["发生了什么", true], ["影响谁", true], ["现在该做什么", true], ["还没确定的", false]]}
};
// 结论下面的「依据」和文章的更新说明（issue #57、#58）。官方说明、社区反馈、社区汇总都要能对上台账里的来源，
// 本站自己的建议没有来源，单独标明；这样依据的标签不会比台账写得更高。
const SITE_ADVICE = "本站建议";
export const BASIS_KINDS = ["官方说明", "社区反馈", "社区汇总", SITE_ADVICE];
export const CHANGE_KINDS = ["新文章", "规则变化", "内容更正", "核对无变化"];
// 从这天起，改了核对日期就要写更新说明；更早的文章没有记录，不去猜当时改了什么。
export const CHANGES_SINCE = "2026-12-22";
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
      assert(match || optional, `指南 ${number} 缺少${name}`);
      return match;
    };
    const [, meta] = field(/<span class="post-meta">(.*?)<\/span>/, "核对日期");
    const [, titleHtml] = field(/<h3 class="post-title" id="[\w-]+-title"><a href="#[\w-]+">(.*?)<\/a><\/h3>/, "标题");
    const [, verdict] = field(/<p class="digest-verdict"><b>先说结论：<\/b>(.*?)<\/p>/, "结论");
    const type = attrs.match(/ data-type="(\w+)"/)?.[1];
    assert(type, `指南 ${number} 缺少 data-type（文章类型），见 docs/writing/README.md`);
    // 上线日期写进结构化数据，写一次就不再改；核对日期另记在 <time> 里。
    const published = attrs.match(/ data-published="(\d{4}-\d{2}-\d{2})"/)?.[1];
    assert(published, `指南 ${number} 缺少 data-published（上线日期，如 2026-12-22），见 docs/writing/README.md`);
    // 「写给」放在结论前，正文是若干 <div class="part"><h4>小标题</h4>内容</div>。
    // 不用 <section>：主题容器本身是 <section>，嵌套会让主题解析提前结束。
    const [, forWhom] = field(/<p class="digest-for"><b>写给：<\/b>(.*?)<\/p>/, "写给");
    const [, body] = field(/<div class="digest-body">([\s\S]*?)<\/div>\s*<p class="feedback">/, "正文");
    const sections = [...body.matchAll(/<div class="part"><h4>(.*?)<\/h4>([\s\S]*?)<\/div>/g)].map(match => [match[1], match[2].trim()]);
    assert.equal(body.replace(/<div class="part"><h4>.*?<\/h4>[\s\S]*?<\/div>/g, "").trim(), "", `指南 ${number} 正文里有小标题之外的内容`);
    const problem = checkSections(type, sections.map(([heading]) => heading));
    assert(!problem, `指南 ${number}（${TEMPLATES[type]?.name ?? type}）：${problem}，见 ${TEMPLATES[type]?.doc ?? "docs/writing/README.md"}`);
    assert(!html.includes("<section"), `指南 ${number} 正文分段用 <div class="part">，不要用 <section>`);
    const [, feedback] = field(/<p class="feedback"><b>评论反馈汇总：<\/b>(.*?)<\/p>/, "评论反馈");
    const interest = field(/<p class="interest"><b>来源提醒：<\/b>(.*?)<\/p>/, "来源提醒", true)?.[1];
    const [, sourceLabel, sourceLinks] = field(/<div class="source-row"><span class="src-label">(.*?)：?<\/span>(.*?)<\/div>/, "来源");
    const related = [...(field(/<div class="related">(.*?)<\/div>/, "接着读", true)?.[1] ?? "")
      .matchAll(/data-goto-post="([\w-]+)"/g)].map(match => match[1]);
    const date = meta.match(/<time datetime="([^"]+)"/)[1];
    const basis = [...(field(/<ul class="digest-basis">([\s\S]*?)<\/ul>/, "依据", true)?.[1] ?? "")
      .matchAll(/<li><b>(.*?)<\/b>(.*?)<\/li>/g)].map(([, kind, text]) => {
      assert(BASIS_KINDS.includes(kind), `指南 ${number} 的依据「${kind}」不在约定的几种里：${BASIS_KINDS.join("、")}`);
      const urls = [...text.matchAll(/ href="([^"]+)"/g)].map(match => match[1]);
      if (kind === SITE_ADVICE) assert(!urls.length, `指南 ${number} 的「${SITE_ADVICE}」不挂来源链接；有来源就写对应的依据`);
      else assert(urls.length === 1 && claims.some(record => record.ids.includes(number) && record.source_type === kind && record.source_urls === urls[0]),
        `指南 ${number} 的依据「${kind}」要带一个来源链接，并在台账里有同一篇、同一类型、同一链接的记录`);
      return {kind, text};
    });
    const update = field(/<p class="digest-change" data-date="([\d-]+)" data-kind="(.*?)">(.*?)<\/p>/, "更新说明", date < CHANGES_SINCE);
    const change = update && {kind: update[2], text: update[3]};
    if (change) {
      assert.equal(update[1], date, `指南 ${number} 的更新说明还是 ${update[1]} 的，核对日期已经是 ${date}，请改写这次改了什么`);
      assert(CHANGE_KINDS.includes(change.kind), `指南 ${number} 的更新类型「${change.kind}」不在约定的几种里：${CHANGE_KINDS.join("、")}`);
      assert(plain(change.text).length <= 60 && !change.text.includes("<"), `指南 ${number} 的更新说明写成一句纯文字，60 字以内`);
    }
    const title = plain(titleHtml);
    // 浏览器标签和搜索结果只显示约 30 个汉字：优先用 data-short-title，没写就取标题冒号前半句。
    const shortTitle = plain(attrs.match(/ data-short-title="([^"]+)"/)?.[1] ?? title.split("：")[0]);
    return {id, number, board, type, title, shortTitle, titleHtml, meta, date, published, verdict, basis, change, description: plain(verdict),
      sections, feedback, forWhom, interest, sourceLabel, sourceLinks,
      related, path: postPath(board.key, id), text: plain(html).toLowerCase()};
  }

  for (const [panel, key, body] of source.matchAll(panelPattern)) {
    const group = panel.match(/^[^>]* data-group="([^"]+)"/)?.[1];
    const name = body.match(/<h2 id="panel-\w+-heading">([^（<]+)/)?.[1].trim();
    assert(group && name && Object.hasOwn(BOARD_PATHS, key), `主题缺少分组、名称或路径 ${key}`);
    assert(!boards.some(board => board.key === key), `主题重复 ${key}`);
    const title = name + (key === "muse" ? " 注册" : group === "AI 平台" ? " 注册与订阅" : "");
    const [summary, articles] = body.split('<div class="g-sites">');
    assert(articles, `缺少指南容器 ${key}`);
    const head = summary.match(/<div class="g-head">[\s\S]*?<div class="g-facts">[\s\S]*?<\/div>\s*<\/div>/)?.[0];
    assert(head, `主题要点结构错误 ${key}`);
    const board = {key, group, name, title, path: boardPath(key), head, sub: plain(head.match(/<small>(.*?)<\/small>/)[1]),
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
