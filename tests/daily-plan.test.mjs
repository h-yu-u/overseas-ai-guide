import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, existsSync, cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { addDays, dailyPlan, deadlinesIn, renderPlan, rotation } from "../scripts/lib/daily-plan.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const post = (number, key = "gpt", html = "") => ({number, board: {key}, shortTitle: `标题${number}`, titleHtml: "", verdict: "",
  sections: [["步骤", html]], feedback: "", date: "2026-12-22"});

test("只认写明期限的日期，资料日期和核对日期不算，跨年取最近的一年", () => {
  const today = "2026-12-28";
  assert.deepEqual(deadlinesIn("北京时间 2026-12-22 03:00 至 2027-01-04 08:00 用量减半", today), ["2027-01-04"]);
  assert.deepEqual(deadlinesIn("北京时间 12-25 15:59 截止，没用就作废", today), ["2026-12-25"]);
  assert.deepEqual(deadlinesIn("1 月 2 日前领取", today), ["2027-01-02"]);
  assert.deepEqual(deadlinesIn("用户反馈截至 12-27；12-26 有人成功；2026-12-28 核对", today), []);
  assert.deepEqual(deadlinesIn("2027-02-01 截止", today), [], "七天以外不提醒");
});

test("轮查每天 10 篇，一轮之内每篇都轮到一次", () => {
  const posts = Array.from({length: 47}, (_, i) => post(String(i + 1).padStart(2, "0")));
  const seen = Array.from({length: 5}, (_, i) => rotation(posts, addDays("2026-12-30", i))).flat();
  assert.equal(seen.length, 47);
  assert.equal(new Set(seen).size, 47);
});

test("按改过的、期限、行情快的、轮到的分组，同一篇不重复安排", () => {
  const posts = [post("01"), post("02", "gpt", "<ul><li>活动 12-30 截止</li></ul>"), post("03", "ucard"), post("41", "gemini"), post("05", "gift")];
  const plan = dailyPlan({posts, claims: [], changed: ["03"], today: "2026-12-28"});
  assert.deepEqual([plan.recent, plan.fast, plan.rotate].map(list => list.map(item => item.number)), [["03"], ["05", "41"], ["01"]]);
  assert.deepEqual(plan.deadlines.map(({post, date}) => [post.number, date]), [["02", "2026-12-30"]]);
  assert.equal(plan.total, 5);
  assert(plan.weekly && !plan.monthly);
  assert.match(renderPlan(plan), /今天是周一/);
  assert.equal(dailyPlan({posts, claims: [], changed: [], today: "2027-01-01"}).monthly, true);
});

test("脚本能对现有文章生成清单，日期写错时报用法", () => {
  const run = (...args) => spawnSync(process.execPath, [join(root, "scripts/daily-plan.mjs"), ...args], {encoding: "utf8"});
  assert.match(run("--date", "2026-12-28").stdout, /^# 每日清单 2026-12-28/);
  assert.equal(run("--date", "2026-02-30").status, 2);
});

test("文章删掉或改名后，--check 会报旧网页，重新生成时删掉", t => {
  const dir = mkdtempSync(join(tmpdir(), "sync-"));
  t.after(() => rmSync(dir, {recursive: true}));
  for (const path of ["src", "scripts", "public", "skills", "docs"]) cpSync(join(root, path), join(dir, path), {recursive: true});
  const old = join(dir, "public/gpt/old-guide/index.html");
  mkdirSync(join(old, ".."), {recursive: true});
  writeFileSync(old, "旧网页");
  const sync = join(dir, "scripts/sync.mjs");
  const checked = spawnSync(process.execPath, [sync, "--check"], {encoding: "utf8"});
  assert.equal(checked.status, 1);
  assert.match(checked.stderr, /多余的旧网页 public\/gpt\/old-guide\/index\.html/);
  assert(existsSync(old), "--check 不改文件");
  execFileSync(process.execPath, [sync]);
  assert(!existsSync(old));
  assert.equal(spawnSync(process.execPath, [sync, "--check"]).status, 0);
});
