const test = require("node:test");
const assert = require("node:assert/strict");
const { join } = require("node:path");
const { chromium } = require("playwright");

const root = join(__dirname, "../public");
const origin = "https://homepage.test";
const index = require("../public/search.json");
const article = index.find(post => String(post.n) === "13");
const legacy = "/#post-13";
const error = "搜索暂时不可用，请刷新页面重试。";

test("首页不让迟到的索引响应覆盖最新操作", { timeout: 30_000 }, async t => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  t.after(() => browser.close());

  async function home(t, url) {
    const page = await browser.newPage();
    t.after(() => page.close());
    page.setDefaultTimeout(5_000);
    const { promise: requested, resolve: onRequest } = Promise.withResolvers();
    const { promise: release, resolve: reply } = Promise.withResolvers();
    const files = new Map([
      ["/", "index.html"],
      ["/home.mjs", "home.mjs"],
      ["/finder.mjs", "finder.mjs"],
      ["/finder-decision.mjs", "finder-decision.mjs"],
      ["/assets/finder-decision.css", "assets/finder-decision.css"],
      ["/assets/site.css", "assets/site.css"],
      ["/assets/site.js", "assets/site.js"],
      [article.path, join(article.path.slice(1), "index.html")],
    ]);
    await page.route("**/*", async route => {
      const request = new URL(route.request().url());
      if (request.origin !== origin) return route.abort();
      if (request.pathname === "/search.json") {
        onRequest();
        return route.fulfill(await release);
      }
      const path = files.get(request.pathname);
      if (path) return route.fulfill({
        path: join(root, path),
        ...(path.endsWith(".mjs") ? { contentType: "text/javascript" } : {}),
      });
      return route.fulfill({ status: 404 });
    });
    await page.goto(origin + url);
    return { page, requested, reply };
  }

  await t.test("先点查材料，旧链接收到索引也不能改走", async t => {
    const { page, requested, reply } = await home(t, legacy);
    await requested;
    await page.getByRole("link", { name: "查材料" }).click();
    assert.equal(new URL(page.url()).hash, "#finder");
    reply({ json: index });
    await page.waitForLoadState("networkidle");
    assert.equal(page.url(), origin + "/#finder");
  });

  await t.test("按 Esc 清空后，不显示迟到的搜索错误", async t => {
    const { page, requested, reply } = await home(t, "/");
    const query = page.locator("#query");
    await query.fill("insufficient_quota");
    await requested;
    await query.press("Escape");
    reply({ status: 503 });
    await page.waitForLoadState("networkidle");
    assert.equal(await query.inputValue(), "");
    assert.equal(await page.locator("#hits").textContent(), "");
  });

  await t.test("未离开旧链接时仍跳到原文章", async t => {
    const { page, requested, reply } = await home(t, legacy);
    await requested;
    reply({ json: index });
    await page.waitForURL(origin + article.path);
  });

  await t.test("搜索仍有效时展示加载错误", async t => {
    const { page, requested, reply } = await home(t, "/");
    await page.locator("#query").fill("insufficient_quota");
    await requested;
    reply({ status: 503 });
    await page.getByText(error, { exact: true }).waitFor();
  });
});
