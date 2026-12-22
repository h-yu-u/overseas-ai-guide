// 生成分享卡片图（1200×630）：public/assets/og/site.png 给首页，每个主题一张给主题页和文章页。
// 同时生成网页图标 public/favicon.svg、favicon.png（192×192）和 favicon.ico（16、32、48），logo 取自 scripts/lib/brand.mjs。
// 主题图的说明取自 llms.txt 的主题列表（覆盖范围，不含日期，少变动），不用主题页里常更新的简介。
// 需要本机 Chrome，不进 CI。改了主题名称、llms.txt 的主题说明、配色或 logo 后运行本脚本，再运行 sync.mjs 更新图片地址里的哈希。
// 用法：node scripts/og-images.mjs（Chrome 不在默认位置时用 CHROME=/path/to/chrome 指定）
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseContent } from "./lib/content.mjs";
import { readSource } from "./lib/guide-files.mjs";
import { icoFile, logoSvg } from "./lib/brand.mjs";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const chrome = [process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path));
if (!chrome) throw new Error("找不到 Chrome，请用 CHROME=/path/to/chrome 指定");

const read = path => readFileSync(path, "utf8");
// 英文词组之间用不换行空格，换行只落在顿号等标点处，避免「API / Console」被拆开。
const escape = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll("\n", "<br>")
  .replace(/(?<=[\w/.])\s(?=[\w/])/g, "&nbsp;");
const css = read("public/assets/site.css"), source = readSource(), llms = read("public/llms.txt");
const color = name => css.match(new RegExp(`--${name}:(#[0-9a-f]{6})`))[1];
const {boards: topics} = parseContent(source, read("docs/claim-ledger.csv"));
const boards = topics.map(({key, path, name, title}) => {
  const row = llms.split("\n").find(line => line.includes(`](https://useoverseas.com${path}): `));
  if (!row) throw new Error(`llms.txt 缺少主题说明 ${path}`);
  return {key, name, title, color: color(key), sub: row.split("): ")[1]};
});

const mark = logoSvg(color("accent"));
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
mkdirSync("public/assets/og", {recursive: true});
// 无头 Chrome 的视口可能比窗口大，所以页面元素写死像素尺寸，截图从左上角取窗口大小。
const shoot = (name, html, width, height, transparent) => {
  const file = join(temp, `${name}.html`);
  writeFileSync(file, html);
  execFileSync(chrome, ["--headless=new", `--user-data-dir=${join(temp, "profile")}`, "--no-first-run", "--disable-gpu",
    "--hide-scrollbars", "--force-device-scale-factor=1", `--window-size=${width},${height}`,
    ...(transparent ? ["--default-background-color=00000000"] : []),
    `--screenshot=${join(temp, `${name}.png`)}`, `file://${file}`], {stdio: "ignore"});
  return readFileSync(join(temp, `${name}.png`));
};
const icon = size => shoot(`icon-${size}`, `<!DOCTYPE html><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${mark}`, size, size, true);
try {
  for (const item of cards) {
    writeFileSync(`public/assets/og/${item.file}.png`, shoot(item.file, card(item), 1200, 630));
    console.log(`public/assets/og/${item.file}.png`);
  }
  writeFileSync("public/favicon.svg", mark + "\n");
  writeFileSync("public/favicon.png", icon(192));
  writeFileSync("public/favicon.ico", icoFile([16, 32, 48].map(size => [size, icon(size)])));
  console.log("public/favicon.svg、favicon.png、favicon.ico");
} finally {
  rmSync(temp, {recursive: true, force: true});
}
