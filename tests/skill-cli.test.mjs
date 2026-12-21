// skills/useoverseas 的命令行筛选：结果必须和仓库里的 finder.mjs / finder-decision.mjs 一致。
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { LABELS, PLANS, matchPlans, searchArticles, GAP_POSTS } from "../finder.mjs";
import { finderDecision } from "../finder-decision.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const cli = join(root, "skills/useoverseas/scripts/cli.mjs");
const skillDir = join(root, "skills/useoverseas");
const posts = JSON.parse(readFileSync(join(root, "search.json"), "utf8"));
const tempDirs = [];
const temp = () => { const dir = mkdtempSync(join(tmpdir(), "useoverseas-skill-")); tempDirs.push(dir); return dir; };
test.after(() => { for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true }); });

// 默认在仓库里运行（读本地文件）。options.standalone 把 Skill 复制到仓库外，模拟用户安装后的样子。
function run(args, options = {}) {
  let script = cli, cwd = root;
  if (options.standalone) {
    cwd = options.standalone;
    script = join(cwd, "skill/scripts/cli.mjs");
    if (!existsSync(script)) cpSync(skillDir, join(cwd, "skill"), { recursive: true });
  }
  const env = { ...process.env, XDG_CACHE_HOME: options.cache || join(temp(), "cache") };
  delete env.USEOVERSEAS_LOCAL_DIR;
  Object.assign(env, options.env || {});
  const result = spawnSync(process.execPath, [...(options.nodeArgs || []), script, ...args], { cwd, env, encoding: "utf8", timeout: 60_000 });
  return { ...result, json: () => JSON.parse(result.stdout) };
}

const platformIds = [...new Set(PLANS.map(plan => plan.ai))];

test("list --json 列出 finder.mjs 里的全部平台和 12 项材料", () => {
  const r = run(["list", "--json"]);
  assert.equal(r.status, 0, r.stderr);
  const out = r.json();
  assert.deepEqual(out.ais.map(a => a.id), platformIds);
  assert.deepEqual(out.materials.map(m => [m.id, m.label]), Object.entries(LABELS));
  assert.equal(out.materials.length, 12);
  assert.equal(out.source.type, "local");
});

test("filter 的分组、decision 和链接与首页逻辑一致", () => {
  const cases = [
    { ais: ["claude"], have: ["apple_id", "apple_gift", "overseas_phone"], self: false },
    { ais: ["claude"], have: ["apple_id", "apple_gift", "overseas_phone"], self: true },
    { ais: ["claude", "gpt"], have: ["google_account", "cn_card"], self: false },
    { ais: ["gemini"], have: ["cn_phone"], self: true },
    { ais: [], have: ["ucard", "passport"], self: false },
    { ais: ["claude"], have: ["apple_pay", "cn_card"], self: false }
  ];
  for (const { ais, have, self } of cases) {
    const args = ["filter", ...(ais.length ? ["--ai", ais.join(",")] : []), "--have", have.join(","), ...(self ? ["--self-checked"] : []), "--json"];
    const r = run(args);
    assert.equal(r.status, 0, r.stderr);
    const out = r.json();
    const groups = matchPlans(ais, have, self && ais.length === 1 ? ais[0] : "");
    assert.equal(out.decision, finderDecision(ais, groups, self), args.join(" "));
    assert.deepEqual(out.ais, ais);
    assert.deepEqual(out.have, have);
    assert.deepEqual(out.confirmed.map(i => i.title), groups.confirmed.map(i => i.plan.title));
    assert.deepEqual(out.pending.map(i => i.title), groups.pending.map(i => i.plan.title));
    assert.deepEqual(out.matched.map(i => i.title), [...groups.confirmed, ...groups.pending].map(i => i.plan.title));
    assert.deepEqual(out.missing.map(i => i.title), groups.missing.map(i => i.plan.title));
    assert.deepEqual(out.notes.map(i => i.title), groups.notes.map(i => i.plan.title));
    assert.deepEqual(out.risks.map(i => i.title), groups.risks.map(i => i.plan.title));
    for (const [i, item] of groups.missing.entries()) {
      assert.deepEqual(out.missing[i].gaps.map(g => g.need), item.missing);
      for (const gap of out.missing[i].gaps) {
        if (GAP_POSTS[gap.need]) assert.equal(gap.guide.url, "https://useoverseas.com" + posts.find(p => p.n === GAP_POSTS[gap.need]).path);
      }
    }
    for (const item of [...out.matched, ...out.missing, ...out.notes, ...out.risks]) {
      assert.match(item.guideUrl, /^https:\/\/useoverseas\.com\/.+\/$/);
    }
    const url = new URL(out.webUrl);
    assert.equal(url.origin + url.pathname, "https://useoverseas.com/");
    assert.equal(url.hash, "#finder");
    assert.deepEqual((url.searchParams.get("ai") || "").split(",").filter(Boolean), ais);
    assert.deepEqual((url.searchParams.get("have") || "").split(",").filter(Boolean), have);
    assert.equal(out.cacheStale, false);
  }
});

test("filter：--self-checked 进入已核对分组，--url-only 只输出链接，参数可重复传入", () => {
  const checked = run(["--ai", "claude", "--have", "apple_id", "--have", "apple_gift,overseas_phone", "--self-checked", "--json"]).json();
  assert.equal(checked.decision, "checkout");
  assert.equal(checked.confirmed.length, 1);
  assert.equal(checked.pending.length, 0);
  const only = run(["filter", "--ai", "claude", "--ai", "gpt", "--have", "apple_id", "--url-only"]);
  assert.equal(only.status, 0);
  assert.equal(only.stdout.trim(), "https://useoverseas.com/?ai=claude%2Cgpt&have=apple_id#finder");
  const text = run(["filter", "--ai", "claude", "--have", "apple_id"]);
  assert.equal(text.status, 0);
  assert.match(text.stdout, /在官网查看：https:\/\/useoverseas\.com\//);
});

test("filter：无效的 --ai / --have 退出码 1，并列出可用 ID", () => {
  const bad = run(["filter", "--ai", "claude", "--have", "visa", "--json"]);
  assert.equal(bad.status, 1);
  assert.deepEqual(bad.json().invalid, ["visa"]);
  assert.deepEqual(bad.json().validHave, Object.keys(LABELS));
  const badAi = run(["filter", "--ai", "copilot", "--json"]);
  assert.equal(badAi.status, 1);
  assert.deepEqual(badAi.json().validAis, platformIds);
  const plain = run(["filter", "--ai", "copilot"]);
  assert.equal(plain.status, 1);
  assert.match(plain.stderr, /可用平台：claude、gpt、gemini、grok、muse/);
  assert.equal(run(["filter", "--json"]).status, 1);
  assert.equal(run(["unknown"]).status, 1);
  assert.equal(run(["--help"]).status, 0);
});

test("search 复用站内搜索，返回编号、标题、摘要和链接", () => {
  const r = run(["search", "Apple Pay", "--limit", "5", "--json"]);
  assert.equal(r.status, 0, r.stderr);
  const out = r.json();
  const expected = searchArticles(posts, "Apple Pay");
  assert.equal(out.total, expected.length);
  assert.deepEqual(out.results.map(x => x.number), expected.slice(0, 5).map(p => String(p.n)));
  for (const [i, item] of out.results.entries()) {
    assert.equal(item.title, expected[i].title);
    assert.equal(item.url, "https://useoverseas.com" + expected[i].path);
    assert.ok(item.summary.length > 0);
  }
  assert.equal(run(["search", "Apple Pay", "--limit", "2", "--json"]).json().results.length, Math.min(2, expected.length));
  const none = run(["search", "zzzzqqq", "--json"]);
  assert.equal(none.status, 0);
  assert.deepEqual(none.json().results, []);
  assert.equal(run(["search", "--json"]).status, 1);
  assert.equal(run(["search", "claude", "--limit", "0"]).status, 1);
});

test("独立安装的 Skill 从线上拉取规则并写入缓存，之后命中缓存，--offline 只用缓存", () => {
  const standalone = temp(), cache = join(temp(), "cache");
  const first = run(["list", "--json"], { standalone, cache });
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.json().source.type, "cdn");
  for (const file of ["finder.mjs", "finder-decision.mjs", "search.json"]) assert.ok(existsSync(join(cache, "useoverseas", file)), file);
  const second = run(["filter", "--ai", "claude", "--have", "apple_id", "--json"], { standalone, cache });
  assert.equal(second.json().source.type, "cache");
  const local = run(["filter", "--ai", "claude", "--have", "apple_id", "--json"]).json();
  const remote = second.json();
  for (const key of ["decision", "webUrl", "matched", "missing", "notes", "risks"]) assert.deepEqual(remote[key], local[key], key);
  const offline = run(["list", "--json", "--offline"], { standalone, cache });
  assert.equal(offline.status, 0, offline.stderr);
  assert.equal(offline.json().cacheStale, false);
  const refreshed = run(["list", "--json", "--refresh"], { standalone, cache });
  assert.equal(refreshed.json().source.type, "cdn");
  const viaLocal = run(["list", "--json", "--local", root], { standalone, cache });
  assert.equal(viaLocal.json().source.type, "local");
  const viaEnv = run(["list", "--json"], { standalone, cache, env: { USEOVERSEAS_LOCAL_DIR: root } });
  assert.equal(viaEnv.json().source.type, "local");
});

test("--offline 没有缓存时报错；缓存过期且联网失败时回退旧缓存并标记 cacheStale", () => {
  const standalone = temp(), cache = join(temp(), "cache");
  const empty = run(["list", "--json", "--offline"], { standalone, cache });
  assert.equal(empty.status, 2);
  assert.match(empty.json().error, /缓存/);
  assert.equal(run(["list", "--json"], { standalone, cache }).status, 0);
  const old = new Date(Date.now() - 2 * 3600_000);
  for (const file of ["finder.mjs", "finder-decision.mjs", "search.json"]) utimesSync(join(cache, "useoverseas", file), old, old);
  // 预加载脚本让 fetch 直接失败，模拟断网。
  const preload = join(temp(), "no-network.mjs");
  writeFileSync(preload, "globalThis.fetch = async () => { throw new Error('offline for test'); };\n");
  const stale = run(["list", "--json"], { standalone, cache, nodeArgs: ["--import", preload] });
  assert.equal(stale.status, 0, stale.stderr);
  assert.equal(stale.json().cacheStale, true);
  assert.equal(stale.json().source.type, "cache");
  const offlineStale = run(["list", "--json", "--offline"], { standalone, cache });
  assert.equal(offlineStale.json().cacheStale, true);
});

test("线上 CDN 提供的规则与仓库一致，独立运行可用", { timeout: 60_000 }, async t => {
  let live;
  try {
    const responses = await Promise.all(["finder.mjs", "finder-decision.mjs", "search.json"].map(f => fetch("https://useoverseas.com/" + f)));
    live = await Promise.all(responses.map(r => { assert.equal(r.status, 200); return r.text(); }));
  } catch (error) {
    t.skip("无法访问 useoverseas.com：" + error.message);
    return;
  }
  const standalone = temp();
  const r = run(["filter", "--ai", "claude", "--have", "apple_id,apple_gift,overseas_phone", "--json"], { standalone });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json().source.type, "cdn");
  assert.equal(r.json().matched.length > 0, true);
  if (live[0] === readFileSync(join(root, "finder.mjs"), "utf8")) {
    assert.deepEqual(r.json().matched, run(["filter", "--ai", "claude", "--have", "apple_id,apple_gift,overseas_phone", "--json"]).json().matched);
  }
});
