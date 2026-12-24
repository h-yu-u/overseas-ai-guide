// 每日清单：按 docs/QA.md 第 5 节列出当天要查的文章，不联网、不改文件。
//
// 用法：node scripts/daily-plan.mjs [--date 2026-12-25]
//   --date   看某一天的清单，默认今天（北京时间）
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseContent } from "./lib/content.mjs";
import { addDays, dailyPlan, renderPlan } from "./lib/daily-plan.mjs";
import { readSource } from "./lib/guide-files.mjs";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));

const args = process.argv.slice(2);
const today = args.length ? args[1] : new Intl.DateTimeFormat("sv-SE", {timeZone: "Asia/Shanghai"}).format(new Date());
const valid = /^\d{4}-\d{2}-\d{2}$/.test(today) && !Number.isNaN(Date.parse(today)) && addDays(today, 0) === today;
if ((args.length && (args.length !== 2 || args[0] !== "--date")) || !valid) {
  console.error("用法：node scripts/daily-plan.mjs [--date 2026-12-25]");
  process.exit(2);
}

// 按合并进来的时间算，不按分支上写下的时间：昨天合并的旧提交也是昨天才上线。
const git = (...argv) => execFileSync("git", argv, {encoding: "utf8"});
if (git("rev-parse", "--is-shallow-repository").trim() === "true") console.error("提醒：这份仓库没有完整历史，「昨天以来改过的」可能不全。先运行 git fetch --unshallow。");
const files = git("log", "--first-parent", "-m", "--name-only", "--format=", `--since=${addDays(today, -1)}T00:00:00+08:00`,
  `--until=${today}T23:59:59+08:00`, "--", "src/guides").split("\n");
const changed = [...new Set(files.map(path => path.match(/\/(\d{2,})-[\w-]+\.html$/)?.[1]).filter(Boolean))];

const {posts, claims} = parseContent(readSource(), readFileSync("docs/claim-ledger.csv", "utf8"));
console.log(renderPlan(dailyPlan({posts: [...posts.values()], claims, changed, today})));
