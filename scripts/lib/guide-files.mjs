// 正文分散在 src/ 的多个文件里，这里拼成一份完整的首页源码，交给 parseContent 解析：
//   src/index.html                        首页本身，<!--topic:u-card--> 处放主题
//   src/guides/<主题>/topic.html           主题要点，<!--articles--> 处放文章
//   src/guides/<主题>/<编号>-<标识>.html    一篇文章一个文件，按编号排列
// <主题> 是网址里的目录名（如 u-card）。文件放错位置、文件名和内容对不上都直接报错，避免漏掉文章。
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { BOARD_PATHS } from "../../src/finder.mjs";

const TOPIC_MARKER = /^( *)<!--topic:([\w-]+)-->$/gm;
const ARTICLES_MARKER = /^( *)<!--articles-->$/gm;
const ARTICLE_FILE = /^(\d{2,})-([\w-]+)\.html$/;
const indent = (html, spaces) => html.trimEnd().replace(/^(?=.)/gm, spaces);
const count = (html, text) => html.split(text).length - 1;

function assembleTopic(folder, files) {
  const path = name => `src/guides/${folder}/${name}`;
  const topic = files["topic.html"];
  assert(topic, `缺少 ${path("topic.html")}`);
  const key = topic.match(/<section class="guide-panel" id="panel-(\w+)"/)?.[1];
  assert(key && BOARD_PATHS[key] === folder, `${path("topic.html")} 的 panel 标识和文件夹对不上`);
  assert.equal([...topic.matchAll(ARTICLES_MARKER)].length, 1, `${path("topic.html")} 里要有且只有一行 <!--articles-->`);
  assert(!topic.includes("<article "), `${path("topic.html")} 只放主题要点，文章请单独写成 ${path("<编号>-<标识>.html")}`);

  const articles = Object.keys(files).filter(name => name !== "topic.html").map(name => {
    const [, number, id] = name.match(ARTICLE_FILE) ?? [];
    assert(number, `${path(name)} 的文件名要写成 <编号>-<标识>.html，如 63-claude-example.html`);
    const html = files[name].trim();
    assert(html.startsWith("<article ") && html.endsWith("</article>") && count(html, "<article ") === 1, `${path(name)} 里要有且只有一篇文章`);
    assert(html.startsWith(`<article class="mini" id="${id}" data-post="post-${number}"`), `${path(name)} 的文件名和文章的 id、data-post 对不上`);
    return {number: Number(number), html};
  }).sort((a, b) => a.number - b.number);
  return topic.replace(ARTICLES_MARKER, (_, spaces) => articles.map(({html}) => indent(html, spaces)).join("\n"));
}

// home 是 src/index.html 的内容，topics 是 {主题文件夹: {文件名: 内容}}。
export function assembleSource(home, topics) {
  assert(!home.includes("<article ") && !home.includes('class="guide-panel"'),
    "src/index.html 只放首页本身；主题要点和文章请写在 src/guides/<主题>/ 里，见 docs/writing/README.md 第 5 节");
  const placed = [...home.matchAll(TOPIC_MARKER)].map(match => match[2]);
  assert.deepEqual([...placed].sort(), Object.keys(topics).sort(), "src/index.html 里的 <!--topic:…--> 和 src/guides/ 的文件夹要一一对应");
  return home.replace(TOPIC_MARKER, (_, spaces, folder) => indent(assembleTopic(folder, topics[folder]), spaces));
}

export function readSource(src = new URL("../../src/", import.meta.url)) {
  const guides = new URL("guides/", src);
  const list = dir => readdirSync(dir).filter(name => !name.startsWith(".")); // 跳过 .DS_Store 这类系统文件
  const topics = Object.fromEntries(list(guides).map(folder => {
    const dir = new URL(`${folder}/`, guides);
    return [folder, Object.fromEntries(list(dir).map(name => [name, readFileSync(new URL(name, dir), "utf8")]))];
  }));
  return assembleSource(readFileSync(new URL("index.html", src), "utf8"), topics);
}
