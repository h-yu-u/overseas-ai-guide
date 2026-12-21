import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleSource, readSource } from "../scripts/lib/guide-files.mjs";

const article = (number, id, body = "正文") => `<article class="mini" id="${id}" data-post="post-${number}">\n  <p>${body}</p>\n</article>\n`;
const topic = (key, inner = "      <!--articles-->") => `<section class="guide-panel" id="panel-${key}">\n${inner}\n</section>\n`;
const home = "<main>\n  <!--topic:claude-->\n\n  <!--topic:u-card-->\n</main>\n";
const topics = (claude = {}, ucard = {}) => ({
  claude: {"topic.html": topic("claude"), "01-first.html": article("01", "first"), ...claude},
  "u-card": {"topic.html": topic("ucard"), "03-third.html": article("03", "third"), ...ucard}
});

test("按标记的位置和缩进拼回主题与文章，文章按编号排列", () => {
  // 文件顺序打乱、编号到三位数、内容里有 $& 这类替换符号和空行，都不影响结果。
  const extra = {"100-hundred.html": article("100", "hundred"), "02-second.html": article("02", "second", "$20 与 $& $1\n\n  下一行")};
  assert.equal(assembleSource(home, topics(extra)), `<main>
  <section class="guide-panel" id="panel-claude">
        <article class="mini" id="first" data-post="post-01">
          <p>正文</p>
        </article>
        <article class="mini" id="second" data-post="post-02">
          <p>$20 与 $& $1

          下一行</p>
        </article>
        <article class="mini" id="hundred" data-post="post-100">
          <p>正文</p>
        </article>
  </section>

  <section class="guide-panel" id="panel-ucard">
        <article class="mini" id="third" data-post="post-03">
          <p>正文</p>
        </article>
  </section>
</main>
`);
});

test("文件放错位置或文件名和内容对不上时，报错并指出是哪个文件", () => {
  const fails = (claude, message) => assert.throws(() => assembleSource(home, topics(claude)), message);
  fails({"second.html": article("02", "second")}, /src\/guides\/claude\/second\.html 的文件名要写成/);
  fails({"02-second.md": article("02", "second")}, /02-second\.md 的文件名要写成/);
  fails({"02-second.html": article("03", "second")}, /02-second\.html 的文件名和文章的 id、data-post 对不上/);
  fails({"02-second.html": article("02", "other")}, /02-second\.html 的文件名和文章的 id、data-post 对不上/);
  fails({"02-second.html": article("02", "second") + article("03", "third")}, /02-second\.html 里要有且只有一篇文章/);
  fails({"02-second.html": "<p>没有文章</p>"}, /02-second\.html 里要有且只有一篇文章/);
  fails({"topic.html": ""}, /缺少 src\/guides\/claude\/topic\.html/);
  fails({"topic.html": topic("gpt")}, /claude\/topic\.html 的 panel 标识和文件夹对不上/);
  fails({"topic.html": topic("claude", "")}, /claude\/topic\.html 里要有且只有一行 <!--articles-->/);
  fails({"topic.html": topic("claude", "      <!--articles-->\n" + article("02", "second"))}, /claude\/topic\.html 只放主题要点/);
});

test("文章直接写进 src/index.html，或主题文件夹没有对应标记时报错", () => {
  const written = home.replace("</main>", article("02", "second") + "</main>");
  assert.throws(() => assembleSource(written, topics()), /文章请写在 src\/guides\/<主题>\/ 里/);
  assert.throws(() => assembleSource(home.replace("<!--topic:u-card-->", ""), topics()), /一一对应/);
  assert.throws(() => assembleSource(home, {claude: topics().claude}), /一一对应/);
});

test("仓库里的正文能拼好，占位标记全部换成内容", () => {
  const source = readSource();
  assert.doesNotMatch(source, /<!--(topic:|articles)/);
  assert.equal([...readFileSync(new URL("../src/index.html", import.meta.url), "utf8").matchAll(/<!--topic:/g)].length,
    [...source.matchAll(/<section class="guide-panel"/g)].length);
});
