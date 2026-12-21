import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { KEY_PATTERN, changedUrls, isDeployed, parseSitemap, requestBody } from "../scripts/lib/indexnow.mjs";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const sitemap = entries => `<?xml version="1.0"?><urlset>${entries.map(([loc, date]) =>
  `<url><loc>https://useoverseas.com${loc}</loc>${date ? `<lastmod>${date}</lastmod>` : ""}</url>`).join("\n")}</urlset>`;
const u = path => "https://useoverseas.com" + path;

test("读出站点地图的地址和日期", () => {
  const map = parseSitemap(sitemap([["/", "2026-12-20"], ["/gpt/a/", "2026-12-03"], ["/gpt/b/", ""]]));
  assert.deepEqual([...map], [[u("/"), "2026-12-20"], [u("/gpt/a/"), "2026-12-03"], [u("/gpt/b/"), ""]]);
  assert.equal(parseSitemap("").size, 0);
});

test("只推新增、日期变化和已删除的地址", () => {
  const before = parseSitemap(sitemap([["/", "2026-12-19"], ["/gpt/a/", "2026-12-03"], ["/gpt/old/", "2026-11-01"], ["/sim/c/", "2026-11-13"]]));
  const after = parseSitemap(sitemap([["/", "2026-12-20"], ["/gpt/a/", "2026-12-20"], ["/gpt/new/", "2026-12-20"], ["/sim/c/", "2026-11-13"]]));
  const result = changedUrls(before, after);
  assert.deepEqual(result.changed, [u("/"), u("/gpt/a/"), u("/gpt/new/")]);
  assert.deepEqual(result.removed, [u("/gpt/old/")]);
  assert.deepEqual(result.urls, [...result.changed, ...result.removed]);
  assert.deepEqual(changedUrls(after, after).urls, [], "没有变化就不推送");
  assert.equal(changedUrls(new Map(), after).urls.length, after.size, "首次接入全部推送");
});

test("线上站点地图更新后才算部署完成", () => {
  const before = parseSitemap(sitemap([["/gpt/a/", "2026-12-03"], ["/gpt/old/", "2026-11-01"]]));
  const after = parseSitemap(sitemap([["/gpt/a/", "2026-12-20"], ["/gpt/new/", "2026-12-20"]]));
  assert(!isDeployed(sitemap([["/gpt/a/", "2026-12-03"], ["/gpt/old/", "2026-11-01"]]), before, after), "还是旧版");
  assert(!isDeployed(sitemap([["/gpt/a/", "2026-12-20"], ["/gpt/new/", "2026-12-20"], ["/gpt/old/", "2026-11-01"]]), before, after), "删掉的页还在");
  assert(isDeployed(sitemap([["/gpt/a/", "2026-12-20"], ["/gpt/new/", "2026-12-20"]]), before, after));
  assert(isDeployed(sitemap([["/gpt/a/", "2026-12-21"], ["/gpt/new/", "2026-12-21"]]), before, after), "线上已是更新的版本");
  assert(!isDeployed("", before, after), "线上读不到站点地图");
  const earlier = parseSitemap(sitemap([["/gpt/a/", "2026-11-30"]]));
  assert(isDeployed(sitemap([["/gpt/a/", "2026-11-30"]]), parseSitemap(sitemap([["/gpt/a/", "2026-12-03"]])), earlier), "日期改早也能判断");
});

test("推送请求带 host、key 和 key 文件地址，拒绝别的域名", () => {
  const key = "0123456789abcdef0123456789abcdef";
  assert.deepEqual(requestBody("https://useoverseas.com", key, [u("/")]),
    {host: "useoverseas.com", key, keyLocation: `https://useoverseas.com/${key}.txt`, urlList: [u("/")]});
  assert.throws(() => requestBody("https://useoverseas.com", key, ["https://example.com/"]), /不属于/);
  assert.throws(() => requestBody("https://useoverseas.com", "short", [u("/")]), /格式/);
});

test("根目录有且只有一个 key 文件，内容就是 key，并且会部署", () => {
  const keys = readdirSync(root).filter(name => name.endsWith(".txt") && KEY_PATTERN.test(name.slice(0, -4))
    && read(name).trim() === name.slice(0, -4));
  assert.equal(keys.length, 1);
  const ignored = read(".assetsignore").split("\n").map(line => line.trim()).filter(line => line && !line.startsWith("#"));
  assert(!ignored.some(rule => rule === keys[0] || rule === "*.txt"), "key 文件不能被 .assetsignore 排除");
});

test("站点地图日期：文章用核对日期，主题页和首页取其中最新", () => {
  const source = read("src/index.html");
  const dates = parseSitemap(read("sitemap.xml"));
  const boardLatest = new Map();
  for (const [, html] of source.matchAll(/<article class="mini"(.*?)<\/article>/gs)) {
    const date = html.match(/<time datetime="([^"]+)"/)[1];
    const id = html.match(/^ id="([^"]+)"/)[1];
    const article = [...dates.keys()].find(loc => loc.endsWith(`/${id}/`));
    assert(article, id);
    assert.equal(dates.get(article), date, id);
    const board = article.replace(/[^/]+\/$/, "");
    if (!(boardLatest.get(board) >= date)) boardLatest.set(board, date);
  }
  assert.equal(boardLatest.size, [...source.matchAll(/<section class="guide-panel"/g)].length);
  for (const [board, date] of boardLatest) assert.equal(dates.get(board), date, board);
  assert.equal(dates.get("https://useoverseas.com/"), [...dates.values()].sort().at(-1));
  assert.doesNotMatch(read("sitemap.xml"), /changefreq/);
});
