// 生成分享卡片图（1200×630）：assets/og/site.png 给首页，每个板块一张给板块页和文章页。
// 板块图的说明取自 llms.txt 的板块列表（覆盖范围，不含日期，少变动），不用板块页里常更新的简介。
// 需要本机 Chrome，不进 CI。改了板块名称、llms.txt 的板块说明或配色后运行本脚本，再运行 sync.mjs 更新图片地址里的哈希。
// 用法：node scripts/og-images.mjs（Chrome 不在默认位置时用 CHROME=/path/to/chrome 指定）
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BOARD_PATHS } from "../finder.mjs";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const chrome = [process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path));
if (!chrome) throw new Error("找不到 Chrome，请用 CHROME=/path/to/chrome 指定");

const read = path => readFileSync(path, "utf8");
// 英文词组之间用不换行空格，换行只落在顿号等标点处，避免「API / Console」被拆开。
const escape = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll("\n", "<br>")
  .replace(/(?<=[\w/.])\s(?=[\w/])/g, "&nbsp;");
const plain = html => html.replace(/<[^>]+>/g, "").replaceAll("&amp;", "&").trim();
const css = read("assets/site.css"), source = read("src/index.html"), llms = read("llms.txt");
const color = name => css.match(new RegExp(`--${name}:(#[0-9a-f]{6})`))[1];
const boards = Object.entries(BOARD_PATHS).map(([key, dir]) => {
  const page = read(`${dir}/index.html`);
  return {key, color: color(key), title: plain(page.match(/<h1>(.*?)<\/h1>/)[1]),
    sub: llms.match(new RegExp(`^- \\[[^\\]]+\\]\\(https://useoverseas\\.com/${dir}/\\): (.+)$`, "m"))[1],
    name: source.match(new RegExp(`data-board="${key}"[^>]*>\\s*<span[^>]*></span><span class="b-name">([^<]+)`))[1]};
});

const mark = `<svg viewBox="0 0 64 64" fill="none"><rect width="64" height="64" rx="14" fill="${color("accent")}"/><circle cx="32" cy="32" r="15" stroke="#fff" stroke-width="5"/><circle cx="32" cy="32" r="4" fill="#fff"/></svg>`;
const card = ({title, sub, accent, current}) => `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}
html,body{width:1200px;height:630px;overflow:hidden}
body{display:flex;background:#f3f5f6;color:#172026;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC",sans-serif}
.bar{width:20px;background:${accent}}
.main{flex:1;display:flex;flex-direction:column;padding:64px 80px 60px 76px}
.top{display:flex;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:18px}
.brand svg{width:60px;height:60px}
.name{font-size:32px;font-weight:700;line-height:1.15}
.name small{display:block;font-size:21px;font-weight:500;color:#5c6b75}
.url{font-size:24px;font-weight:600;color:#5c6b75}
.mid{margin:auto 0}
h1{font-size:72px;line-height:1.15;font-weight:700;letter-spacing:-.01em}
p{margin-top:22px;font-size:32px;line-height:1.45;color:#4b5a64;max-width:1000px;word-break:keep-all;text-wrap:balance}
.chips{display:flex;flex-wrap:wrap;gap:12px}
.chip{padding:8px 20px;border-radius:999px;background:#fff;border:2px solid #dce2e5;font-size:24px;line-height:1.3}
.chip.on{background:${accent};border-color:${accent};color:#fff;font-weight:600}
</style></head><body><div class="bar"></div><div class="main">
<div class="top"><div class="brand">${mark}<div class="name">UseOverseas<small>海外 AI 开通指南</small></div></div><span class="url">useoverseas.com</span></div>
<div class="mid"><h1>${escape(title)}</h1><p>${escape(sub)}</p></div>
<div class="chips">${boards.map(b => `<span class="chip${b.key === current ? " on" : ""}">${escape(b.name)}</span>`).join("")}</div>
</div></body></html>`;

const cards = [
  {file: "site", title: "海外 AI 开通指南", sub: "Claude、ChatGPT、Gemini、Grok、Muse 注册、订阅与报错\n按已有材料查缺口，付款前先核对", accent: color("accent")},
  ...boards.map(b => ({file: b.key, title: b.title, sub: b.sub, accent: b.color, current: b.key})),
];
const temp = mkdtempSync(join(tmpdir(), "og-"));
mkdirSync("assets/og", {recursive: true});
try {
  for (const item of cards) {
    const html = join(temp, `${item.file}.html`);
    writeFileSync(html, card(item));
    execFileSync(chrome, ["--headless=new", `--user-data-dir=${join(temp, "profile")}`, "--no-first-run", "--disable-gpu",
      "--hide-scrollbars", "--force-device-scale-factor=1", "--window-size=1200,630",
      `--screenshot=${resolve(`assets/og/${item.file}.png`)}`, `file://${html}`], {stdio: "ignore"});
    console.log(`assets/og/${item.file}.png`);
  }
} finally {
  rmSync(temp, {recursive: true, force: true});
}
