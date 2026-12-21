// IndexNow：把新增、日期变化或已删除的页面通知 Bing 等搜索引擎，请它们尽快重新抓取。
// 合并到 main 后由 .github/workflows/indexnow.yml 自动运行。Google 不参与 IndexNow，靠站点地图和 Search Console。
//
// 用法：node scripts/indexnow.mjs (--before <提交> | --all) [--wait] [--dry-run]
//   --before <提交>  对比该提交和当前的 sitemap.xml，只推送有变化的地址
//   --all            推送站点地图里的全部地址，只在首次接入时用一次；平时重复推送没变的地址没有用
//   --wait           先等线上部署完成（站点地图已更新、key 文件能访问）再推送，最多等 15 分钟
//   --dry-run        只列出要推送的地址，不发请求
//
// 哪些页面「变了」看站点地图的 lastmod，也就是文章的核对日期：改错字不动日期，就不会推送。
// key 是 public/<key>.txt，发布后在网站根目录，公开文件，不是密钥：搜索引擎靠它确认推送者能控制这个网站。
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ENDPOINT, KEY_PATTERN, changedUrls, describeStatus, isDeployed, parseSitemap, requestBody } from "./lib/indexnow.mjs";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));

const usage = "用法：node scripts/indexnow.mjs (--before <提交> | --all) [--wait] [--dry-run]";
const args = process.argv.slice(2), options = {};
for (let i = 0; i < args.length; i++) {
  const name = args[i].replace(/^--/, "");
  if (["all", "wait", "dry-run"].includes(name)) options[name] = true;
  else if (name === "before" && args[i + 1] && !args[i + 1].startsWith("--")) options.before = args[++i];
  else { console.error(`无法识别的参数：${args[i]}\n${usage}`); process.exit(2); }
}
if (!options.all === !options.before) { console.error(`--before 和 --all 必须二选一\n${usage}`); process.exit(2); }

const git = (...argv) => execFileSync("git", argv, {encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]});
function sitemapAt(revision) {
  try {
    git("rev-parse", "--verify", `${revision}^{commit}`);
  } catch {
    console.error(`找不到提交 ${revision}（CI 里要用 fetch-depth: 0 拉全历史）`);
    process.exit(2);
  }
  // 站点文件搬进 public/ 之前的提交，站点地图在仓库根目录。
  for (const path of ["public/sitemap.xml", "sitemap.xml"]) {
    try {
      return git("show", `${revision}:${path}`);
    } catch { /* 这个位置没有，看下一个 */ }
  }
  return ""; // 那次提交还没有站点地图，全部算新增。
}

const keys = readdirSync("public").filter(name => name.endsWith(".txt") && KEY_PATTERN.test(name.slice(0, -4))
  && readFileSync(`public/${name}`, "utf8").trim() === name.slice(0, -4)).map(name => name.slice(0, -4));
if (keys.length !== 1) { console.error(`public/ 里应有且只有一个 IndexNow key 文件（<key>.txt，内容为 key），找到 ${keys.length} 个`); process.exit(1); }
const [key] = keys;

const after = parseSitemap(readFileSync("public/sitemap.xml", "utf8"));
const before = options.all ? new Map() : parseSitemap(sitemapAt(options.before));
const {changed, removed, urls} = changedUrls(before, after);
const origin = new URL([...after.keys()][0]).origin;
if (!urls.length) { console.log("站点地图没有变化，不推送。"); process.exit(0); }
console.log(`要推送 ${urls.length} 个地址（新增或日期变化 ${changed.length}，已删除 ${removed.length}）：`);
for (const url of urls) console.log(`  ${url}${after.has(url) ? `  ${after.get(url)}` : "  （已删除）"}`);
const body = requestBody(origin, key, urls);
if (options["dry-run"]) process.exit(0);

async function text(url) {
  const response = await fetch(`${url}?indexnow=${Date.now()}`, {headers: {"cache-control": "no-cache"}, signal: AbortSignal.timeout(30000)});
  return response.ok ? response.text() : "";
}
if (options.wait) {
  const deadline = Date.now() + 15 * 60 * 1000;
  for (;;) {
    const [sitemap, keyFile] = await Promise.all([text(`${origin}/sitemap.xml`), text(`${origin}/${key}.txt`)]).catch(() => ["", ""]);
    if (keyFile.trim() === key && isDeployed(sitemap, before, after)) break;
    if (Date.now() > deadline) { console.error("等了 15 分钟线上仍未更新，未推送。部署完成后可手动运行本脚本。"); process.exit(1); }
    console.log("线上还没部署完，20 秒后再查……");
    await new Promise(resolve => setTimeout(resolve, 20000));
  }
}

const response = await fetch(ENDPOINT, {method: "POST", headers: {"content-type": "application/json; charset=utf-8"},
  body: JSON.stringify(body), signal: AbortSignal.timeout(30000)});
console.log(`IndexNow 返回 ${response.status}：${describeStatus(response.status)}`);
if (![200, 202].includes(response.status)) {
  const detail = (await response.text().catch(() => "")).slice(0, 500);
  if (detail) console.error(detail);
  process.exit(1);
}
