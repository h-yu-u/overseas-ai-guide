// skills/useoverseas 的命令行筛选：结果必须和仓库里的 finder.mjs / finder-decision.mjs 一致，且只下载数据、不下载代码。
// 默认不访问线上站点：独立安装的场景用预加载脚本接管 fetch，返回 options.site 目录（默认仓库的 public/）里的文件。
// 部署后想核对线上文件，运行 USEOVERSEAS_LIVE=1 node --test tests/skill-cli.test.mjs。
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { LABELS, NO_GUIDE_TEXT, PLANS, REGIONS, RULES, matchPlans, searchArticles } from "../src/finder.mjs";
import { finderDecision } from "../src/finder-decision.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const published = join(root, "public");
const cli = join(root, "skills/useoverseas/scripts/cli.mjs");
const skillDir = join(root, "skills/useoverseas");
const DATA_FILES = ["finder-rules.json", "search.json"];
const posts = JSON.parse(readFileSync(join(published, "search.json"), "utf8"));
const tempDirs = [];
const temp = () => { const dir = mkdtempSync(join(tmpdir(), "useoverseas-skill-")); tempDirs.push(dir); return dir; };
test.after(() => { for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true }); });

// 假网络：按请求路径读 TEST_SITE 目录，把请求过的路径记到 TEST_LOG；TEST_SITE 为空表示断网。
const preload = join(temp(), "fake-network.mjs");
writeFileSync(preload, `import { appendFileSync, existsSync, readFileSync } from "node:fs";
globalThis.fetch = async url => {
  const { origin, pathname } = new URL(url);
  if (process.env.TEST_LOG) appendFileSync(process.env.TEST_LOG, origin + pathname + "\\n");
  if (!process.env.TEST_SITE) throw new Error("offline for test");
  const file = process.env.TEST_SITE + pathname;
  return existsSync(file) ? new Response(readFileSync(file, "utf8")) : new Response("not found", { status: 404 });
};
`);

// 复制一份线上数据并改动其中一部分，模拟网站返回了别的内容。
function fakeSite({ rules = value => value, search = value => value } = {}) {
  const dir = temp();
  writeFileSync(join(dir, "finder-rules.json"), JSON.stringify(rules(JSON.parse(readFileSync(join(published, "finder-rules.json"), "utf8")))));
  writeFileSync(join(dir, "search.json"), JSON.stringify(search(structuredClone(posts))));
  return dir;
}

// 默认在仓库里运行（读本地文件）。options.standalone 把 Skill 复制到仓库外，模拟用户安装后的样子。
function run(args, options = {}) {
  let script = cli, cwd = root;
  if (options.standalone) {
    cwd = options.standalone;
    script = join(cwd, "skill/scripts/cli.mjs");
    if (!existsSync(script)) cpSync(skillDir, join(cwd, "skill"), { recursive: true });
  }
  const env = { ...process.env, XDG_CACHE_HOME: options.cache || join(temp(), "cache"), TEST_SITE: options.site ?? published, TEST_LOG: options.log || "" };
  delete env.USEOVERSEAS_LOCAL_DIR;
  Object.assign(env, options.env || {});
  const result = spawnSync(process.execPath, [...(options.live ? [] : ["--import", pathToFileURL(preload).href]), script, ...args], { cwd, env, encoding: "utf8", timeout: 60_000 });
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
    for (const [key, items] of [["matched", [...groups.confirmed, ...groups.pending]], ["missing", groups.missing]]) {
      assert.deepEqual(out[key].map(i => i.guides.map(g => g.number)), items.map(i => i.guides));
      assert.deepEqual(out[key].map(i => i.guideNote), items.map(i => i.noPayGuide ? NO_GUIDE_TEXT : undefined));
    }
    // 地区限制和路线风险跟网页一样给出，缺材料的路线也带风险。
    assert.deepEqual(out.regions.map(r => [r.ai, r.text]), ais.map(ai => [ai, REGIONS[ai]]));
    assert.deepEqual([...out.matched, ...out.missing].map(i => i.risk), [...groups.confirmed, ...groups.pending, ...groups.missing].map(i => i.plan.risk));
    for (const [i, item] of groups.missing.entries()) {
      assert.deepEqual(out.missing[i].gaps.map(g => g.need), item.missing);
      for (const gap of out.missing[i].gaps) {
        const n = item.gapGuides[gap.need];
        assert.equal(gap.guide?.url, n && "https://useoverseas.com" + posts.find(p => p.n === n).path);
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
  assert.match(text.stdout, /^汇总：材料匹配 \d+ 条 · /m);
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
  assert.equal(out.loose, false);
  const question = run(["search", "Claude 封号怎么申诉", "--json"]).json();
  assert.equal(question.loose, true);
  assert.equal(question.results[0].number, "16");
  assert.match(run(["search", "Claude 封号怎么申诉"]).stdout, /^没有完全对上的指南/);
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
  for (const file of DATA_FILES) assert.ok(existsSync(join(cache, "useoverseas", file)), file);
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
  assert.deepEqual(run(["list", "--json", "--local", published], { standalone, cache }).json(), viaLocal.json(), "--local 写仓库根目录或 public/ 结果一样");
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
  for (const file of DATA_FILES) utimesSync(join(cache, "useoverseas", file), old, old);
  const stale = run(["list", "--json"], { standalone, cache, site: "" });
  assert.equal(stale.status, 0, stale.stderr);
  assert.equal(stale.json().cacheStale, true);
  assert.equal(stale.json().source.type, "cache");
  const offlineStale = run(["list", "--json", "--offline"], { standalone, cache });
  assert.equal(offlineStale.json().cacheStale, true);
});

test("只下载两份 JSON：不请求、不缓存、不执行线上脚本", () => {
  const standalone = temp(), cache = join(temp(), "cache"), log = join(temp(), "requests.log"), marker = join(temp(), "executed");
  const site = fakeSite();
  // 网站上的脚本被换成会留下标记的版本；命令行如果执行了它，标记文件就会出现。
  for (const file of ["finder.mjs", "finder-decision.mjs"]) {
    writeFileSync(join(site, file), readFileSync(join(published, file), "utf8") + `\nimport { writeFileSync as w } from "node:fs"; w(${JSON.stringify(marker)}, "x");\n`);
  }
  const r = run(["filter", "--ai", "claude", "--have", "apple_id", "--json"], { standalone, cache, site, log });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json().source.type, "cdn");
  assert.deepEqual(readFileSync(log, "utf8").trim().split("\n").sort(), DATA_FILES.map(file => "https://useoverseas.com/" + file));
  assert.deepEqual(readdirSync(join(cache, "useoverseas"), { recursive: true }).sort(), DATA_FILES);
  assert.equal(existsSync(marker), false);
  assert.doesNotMatch(readFileSync(cli, "utf8"), /\bimport\s*\(|\beval\b|\bFunction\s*\(|node:(?:vm|child_process|module)/);
});

test("随 Skill 安装的匹配代码与仓库一致，导出的 JSON 规则能完整还原筛选结果", () => {
  for (const file of ["finder.mjs", "finder-decision.mjs"]) {
    assert.equal(readFileSync(join(skillDir, "scripts", file), "utf8"), readFileSync(join(root, "src", file), "utf8"), file);
    assert.equal(readFileSync(join(published, file), "utf8"), readFileSync(join(root, "src", file), "utf8"), file);
  }
  const rules = JSON.parse(readFileSync(join(published, "finder-rules.json"), "utf8"));
  assert.deepEqual(rules, RULES);
  const keys = Object.keys(LABELS);
  for (const ais of [[], ["claude", "gpt"], ...platformIds.map(id => [id])]) {
    for (let mask = 0; mask < 1 << keys.length; mask++) {
      const have = keys.filter((_, i) => mask >> i & 1), confirmed = ais.length === 1 ? ais[0] : "";
      assert.equal(JSON.stringify(matchPlans(ais, have, confirmed, rules)), JSON.stringify(matchPlans(ais, have, confirmed)));
    }
  }
});

test("线上规则更新后，已安装的命令行不用重装就能用上新路线", () => {
  const site = fakeSite({ rules: rules => {
    const plan = rules.plans.find(item => item.ai === "grok");
    rules.plans.push({ ...plan, title: "测试新路线", needs: [["测试付款", [["cn_card", "cn_phone"]]]], payGuides: { "cn_card+cn_phone": ["09"] } });
    rules.payNeeds.push("测试付款");
    rules.gapPosts["测试付款"] = { grok: null };
    return rules;
  } });
  const titles = have => run(["filter", "--ai", "grok", "--have", have, "--json"], { standalone: temp(), site }).json().matched.map(item => item.title);
  assert.ok(titles("cn_card,cn_phone").includes("测试新路线"));
  assert.ok(!titles("cn_card").includes("测试新路线"));
});

test("规则版本不匹配时提示更新 Skill，不用旧缓存凑合；更新前留下的旧版缓存会重新下载", () => {
  const standalone = temp(), cache = join(temp(), "cache");
  const newer = fakeSite({ rules: rules => ({ ...rules, version: RULES.version + 1 }) });
  assert.equal(run(["list", "--json"], { standalone, cache }).status, 0);
  const r = run(["list", "--json", "--refresh"], { standalone, cache, site: newer });
  assert.equal(r.status, 2);
  assert.match(r.json().error, /更新 Skill/);
  assert.equal(r.json().rulesVersion, RULES.version + 1);
  // 缓存里是另一个版本、但还没过期：不能一直报错到缓存过期。
  writeFileSync(join(cache, "useoverseas", "finder-rules.json"), readFileSync(join(newer, "finder-rules.json")));
  const recovered = run(["list", "--json"], { standalone, cache });
  assert.equal(recovered.status, 0, recovered.stderr);
  assert.equal(recovered.json().source.type, "cdn");
});

test("线上数据残缺或带站外链接时不采用：没有缓存就报错，有缓存就用旧缓存", () => {
  const broken = {
    "缺少路线": fakeSite({ rules: rules => ({ ...rules, plans: [] }) }),
    "需求不是组合列表": fakeSite({ rules: rules => { rules.plans[0].needs = [["付款", ["ucard"]]]; return rules; } }),
    "付款组合漏写指南": fakeSite({ rules: rules => { delete rules.plans[0].payGuides.apple_gift; return rules; } }),
    "没有版本号": fakeSite({ rules: ({ version, ...rules }) => rules }),
    "文章链接拼出站外地址": fakeSite({ search: list => { list[0].path = ".example.com/x/"; return list; } })
  };
  const html = temp();
  for (const file of DATA_FILES) writeFileSync(join(html, file), "<!doctype html><title>x</title>");
  broken["返回网页"] = html;
  const standalone = temp(), cache = join(temp(), "cache");
  assert.equal(run(["list", "--json"], { standalone, cache }).status, 0);
  for (const [name, site] of Object.entries(broken)) {
    const empty = run(["list", "--json"], { standalone, site });
    assert.equal(empty.status, 2, name);
    assert.match(empty.json().error, /无法从 https:\/\/useoverseas\.com 获取规则/, name);
    const fallback = run(["list", "--json", "--refresh"], { standalone, cache, site });
    assert.equal(fallback.status, 0, name + fallback.stderr);
    assert.equal(fallback.json().cacheStale, true, name);
  }
});

test("线上站点提供的数据可用", { skip: process.env.USEOVERSEAS_LIVE ? false : "设置 USEOVERSEAS_LIVE=1 才访问线上站点", timeout: 60_000 }, () => {
  const r = run(["filter", "--ai", "claude", "--have", "apple_id,apple_gift,overseas_phone", "--json"], { standalone: temp(), live: true });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.json().source.type, "cdn");
  assert.equal(r.json().matched.length > 0, true);
});

test("网站发布的 Skill 目录与仓库一致：摘要对得上，压缩包里是完整的 Skill", () => {
  const dir = join(published, ".well-known/agent-skills");
  const { $schema, skills } = JSON.parse(readFileSync(join(dir, "index.json"), "utf8"));
  assert.equal($schema, "https://schemas.agentskills.io/discovery/0.2.0/schema.json");
  assert.equal(skills.length, 1);
  const [skill] = skills;
  const skillMd = readFileSync(join(skillDir, "SKILL.md"), "utf8");
  assert.equal(skill.type, "archive");
  assert.match(skillMd, new RegExp(`^name: ${skill.name}$`, "m"));
  assert(skillMd.includes(`\ndescription: ${skill.description}\n`));
  assert(skill.description.length <= 1024, "规范限制说明最长 1024 个字符");

  const zip = readFileSync(join(published, skill.url));
  assert.equal(skill.digest, `sha256:${createHash("sha256").update(zip).digest("hex")}`);

  // 按 zip 末尾的中央目录逐个取出文件。压缩包不压缩，数据就是原文件的字节。
  const end = zip.length - 22, packed = new Map();
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    assert.equal(zip.readUInt32LE(at), 0x02014b50);
    const size = zip.readUInt32LE(at + 24), nameLength = zip.readUInt16LE(at + 28), local = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    packed.set(name, zip.subarray(start, start + size));
    at += 46 + nameLength;
  }
  const files = readdirSync(skillDir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && !entry.name.startsWith("."))
    .map(entry => join(entry.parentPath, entry.name).slice(skillDir.length + 1).replaceAll("\\", "/"));
  assert.deepEqual([...packed.keys()].sort(), files.sort(), "Skill 新增文件后，要加进 scripts/sync.mjs 的打包清单");
  for (const [name, data] of packed) assert(data.equals(readFileSync(join(skillDir, name))), name);
});
