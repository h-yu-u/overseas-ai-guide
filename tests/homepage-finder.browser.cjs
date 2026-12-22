// 首页筛选的计数条、结果分组和复制要点（issue #55、#58）。运行方法见 tests/homepage-races.browser.cjs，需要 playwright 和浏览器。
const test = require("node:test");
const assert = require("node:assert/strict");
const { join, extname } = require("node:path");
const { existsSync } = require("node:fs");
const { chromium } = require("playwright");

const root = join(__dirname, "../public");
const origin = "https://homepage.test";
const TYPES = { ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".html": "text/html" };
const EXAMPLE = "?ai=claude&have=apple_id,apple_gift,overseas_phone";
const ALL = "?ai=claude&have=apple_id,apple_pay,cn_card,cn_phone,passport";

test("首页筛选汇总", { timeout: 60_000 }, async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  t.after(() => browser.close());
  async function open(t, query, width = 1280) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    t.after(() => page.close());
    page.setDefaultTimeout(5_000);
    await page.route("**/*", route => {
      const { origin: from, pathname } = new URL(route.request().url());
      const file = join(root, pathname === "/" ? "index.html" : pathname);
      if (from !== origin || !existsSync(file)) return route.abort();
      return route.fulfill({ path: file, ...(TYPES[extname(file)] ? { contentType: TYPES[extname(file)] } : {}) });
    });
    await page.goto(origin + "/" + query);
    return page;
  }
  // 屏幕阅读器读到的计数条，和分组标题里的条数。
  const spoken = page => page.locator(".result-stats").evaluate(el =>
    [...el.children].filter(item => getComputedStyle(item).display !== "none").map(item => item.textContent.trim()).join(" "));
  const groups = page => page.locator(".r-group > h3").allTextContents();

  await t.test("示例写出资格待核对和注意 2 条，不写风险 0", async t => {
    const page = await open(t, "");
    await page.click("#finder-example");
    assert.equal(await spoken(page), "材料匹配1 资格待核对 缺材料1 注意2");
    assert.deepEqual(await groups(page), ["材料匹配 · 资格待核对1 条", "缺材料 · 较接近的方案1 条", "注意 · 按所选材料2 条"]);
    await page.click("#next-evidence-label");
    await page.check("#confirmed");
    assert.match(await spoken(page), /资格已自行核对/);
    assert.match(await page.locator(".f-summary").textContent(), /仍需核对结账条件/);
  });

  await t.test("不推荐的组合、切换平台和清空后，汇总跟着变", async t => {
    const page = await open(t, ALL);
    assert.match(await spoken(page), /不推荐2$/);
    await page.uncheck('input[value="claude"]', { force: true });
    await page.check('input[value="muse"]', { force: true });
    assert.match(await spoken(page), /资格待核对/);
    assert.equal(await page.locator('[data-count="risks"] b').textContent(), String((await groups(page)).at(-1).match(/(\d+) 条/)[1]));
    await page.click("#finder-clear");
    assert.equal(await page.locator(".result-strip").isVisible(), false);
    assert.equal(await page.locator("#finder-share").isVisible(), false);
  });

  await t.test("选了平台就写明地区限制，路线卡片直接显示最要紧的风险", async t => {
    const page = await open(t, EXAMPLE);
    assert.deepEqual(await page.locator("#next-regions li").allTextContents(), ["Claude 官方支持地区不含中国大陆、香港和澳门。"]);
    // 不用展开就看得到首次订阅的提醒；其余几条收起，点开后指南编号能跳转。
    const card = page.locator(".r-card").first();
    assert.match(await card.locator("dl").innerText(), /要注意\s*首次订阅别只靠礼品卡余额/);
    assert.equal(await card.locator(".r-risk-points").isVisible(), false);
    await card.locator(".r-more summary").click();
    assert.equal(await card.locator('.r-risk-points a[href="/sim-card/overseas-sim-giffgaff-tello-hong-kong-card/"]').isVisible(), true);
    await page.check('input[value="gemini"]', { force: true });
    assert.equal(await page.locator("#next-regions li").count(), 2);
    await page.click("#finder-clear");
    await page.check('input[value="passport"]', { force: true });
    assert.equal(await page.locator("#next-regions").isVisible(), false);
  });

  await t.test("Claude + U 卡不算材料匹配，写进不推荐", async t => {
    const page = await open(t, "?ai=claude&have=ucard,overseas_phone");
    assert.match(await spoken(page), /^材料匹配0 /);
    assert.match(await page.locator(".r-group").last().innerText(), /不推荐[\s\S]*用 U 卡付 Claude 官网订阅/);
  });

  await t.test("最接近的路线取最小缺口；没有匹配方案时不写「方案可用」", async t => {
    for (const have of ["apple_pay,overseas_card", "google_pay,overseas_card", "apple_pay,cn_card", "paypal,overseas_card"]) {
      const page = await open(t, "?ai=claude&have=" + have);
      const gaps = (await page.locator(".r-group", { hasText: "缺材料 ·" }).locator(".r-card").allTextContents()).map(text => Number(text.match(/还缺\s*(\d+)/)?.[1])).filter(Boolean);
      const least = Number((await page.locator("#next-materials").textContent()).match(/还缺 (\d+) 项/)[1]);
      assert(gaps.length, have + " 没有读到缺口卡片");
      assert.equal(least, Math.min(...gaps), have);
      const notes = page.locator(".r-group", { hasText: "注意 ·" }).locator("> p");
      if (await notes.count()) assert.doesNotMatch(await notes.textContent(), /方案可用/, have);
    }
    const ready = await open(t, EXAMPLE);
    assert.match(await ready.locator(".r-group", { hasText: "注意 ·" }).locator("> p").textContent(), /方案可用/);
  });

  await t.test("各种宽度下计数条不溢出、不重叠", async t => {
    await Promise.all([320, 360, 390, 555, 700, 820, 1280].flatMap(width => [EXAMPLE, ALL].map(async query => {
      const page = await open(t, query, width);
      const boxes = await page.locator(".result-strip").evaluate(strip => {
        const outer = strip.getBoundingClientRect();
        const items = [...strip.querySelectorAll(".result-stats > span:not([hidden]):not(.result-state), .result-action, .result-stats > .result-state")]
          .map(el => { const range = document.createRange(); range.selectNodeContents(el); const r = range.getBoundingClientRect(); return { text: el.textContent, left: r.left, right: r.right, shown: el.getBoundingClientRect().width > 2 }; })
          .filter(item => item.shown).sort((a, b) => a.left - b.left);
        return { left: outer.left, right: outer.right, items, page: document.documentElement.scrollWidth - innerWidth };
      });
      assert(boxes.page <= 0, `${width} 宽时页面横向溢出 ${boxes.page}`);
      boxes.items.forEach((item, i) => {
        assert(item.left >= boxes.left && item.right <= boxes.right + 0.5, `${width} 宽时「${item.text}」超出计数条`);
        if (i) assert(item.left >= boxes.items[i - 1].right - 0.5, `${width} 宽时「${boxes.items[i - 1].text}」和「${item.text}」重叠`);
      });
      assert.match(await page.locator(width > 680 ? ".result-state" : ".result-action small").textContent(), /资格待核对/);
    })));
  });

  await t.test("手机弹窗里的分组和计数条一致；剪贴板不可用时选中文字", async t => {
    const page = await open(t, EXAMPLE, 390);
    await page.click(".result-action");
    assert.equal((await page.locator("#finder-focus .r-group > h3").allTextContents()).at(-1), "注意 · 按所选材料2 条");
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("denied")) } }));
    await page.click("#finder-share summary");
    const text = await page.locator("#share-text").inputValue();
    assert.match(text, /https:\/\/useoverseas\.com\/\?ai=claude#finder$/);
    assert.doesNotMatch(text, /have=|homepage\.test/);
    await page.click("#share-copy");
    await page.getByText("没能自动复制，文字已选中，请手动复制").waitFor();
    assert.deepEqual(await page.locator("#share-text").evaluate(el => [el.selectionStart, el.selectionEnd]), [0, text.length]);
  });
});
