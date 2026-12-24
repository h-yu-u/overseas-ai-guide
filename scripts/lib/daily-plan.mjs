// 每日清单的计算部分：按 docs/QA.md 第 5 节的顺序，算出某一天该查哪些文章。
// 这里全是纯函数；读仓库、查 git 记录和输出在 scripts/daily-plan.mjs。
import { extractFacts, foldText, htmlToClauses, staleClaims, staleItems } from "./source-check.mjs";

// 行情变得快的：U卡、礼品卡两个主题，加上讲 Gemini 代充和车位的文章。新增这类 Gemini 文章时把编号补进来。
export const FAST_BOARDS = ["ucard", "gift"];
export const FAST_POSTS = ["07", "41", "42"];
export const ROTATE_SIZE = 10;
export const WINDOW_DAYS = 7;

const DAY = 86400000;
const dayNumber = date => Math.floor(Date.parse(date) / DAY);
export const addDays = (date, days) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

// 没写年份的日期取离 today 最近的那一年：12 月底看到「1-04」是明年，1 月初看到「12-25」是去年。
function resolveDate({y, m, d}, today) {
  const year = Number(today.slice(0, 4));
  return (y ? [y] : [year - 1, year, year + 1])
    .map(value => `${value}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`)
    .sort((a, b) => Math.abs(dayNumber(a) - dayNumber(today)) - Math.abs(dayNumber(b) - dayNumber(today)))[0];
}

// 日期后面写着「截止、结束、前」，或前面写着「至、截止」的，才算期限。「截至 12-24」是资料日期，不算。
const AFTER = /^\s?(?:\d{1,2}:\d{2}\s?)?(?:之?前|截止|结束|到期|作废|失效|过期|为止|止)/;
const BEFORE = /(?:(?<!截)至|截止到?|有效期到|持续到|延长到|-)\s?$/;

// 一句正文里，期限落在 today 前后 days 天内的日期。
export function deadlinesIn(clause, today, days = WINDOW_DAYS) {
  const text = foldText(clause);
  return extractFacts(clause).filter(fact => fact.kind === "date" && fact.d).filter(({at, raw}) =>
    AFTER.test(text.slice(at + raw.length)) || BEFORE.test(text.slice(0, at)))
    .map(fact => resolveDate(fact, today))
    .filter(date => Math.abs(dayNumber(date) - dayNumber(today)) <= days);
}

// 轮查：按编号排好，每天取接着的一段，轮完从头再来。只由日期决定，谁来跑结果都一样。
export function rotation(posts, today, size = ROTATE_SIZE) {
  if (posts.length <= size) return [...posts];
  const rounds = Math.ceil(posts.length / size), start = dayNumber(today) % rounds * size;
  return posts.slice(start, start + size);
}

// changed 是昨天以来改过的文章编号。一篇只归到最靠前的一组；期限组按说法列，可以和第一组重复。
export function dailyPlan({posts, claims, changed, today}) {
  const all = [...posts].sort((a, b) => a.number - b.number);
  const taken = new Set();
  const pick = list => list.filter(post => !taken.has(post.number) && taken.add(post.number));
  const isFast = post => FAST_BOARDS.includes(post.board.key) || FAST_POSTS.includes(post.number);
  const deadlines = all.flatMap(post => {
    const seen = new Set();
    return [post.titleHtml, post.verdict, ...post.sections.map(([, html]) => html), post.feedback].flatMap(htmlToClauses)
      .flatMap(clause => deadlinesIn(clause, today).map(date => ({post, date, clause})))
      .filter(({date}) => !seen.has(date) && seen.add(date));
  }).sort((a, b) => a.date.localeCompare(b.date));
  const recent = pick(all.filter(post => changed.includes(post.number)));
  pick(deadlines.map(item => item.post));
  return {
    today, recent, deadlines,
    fast: pick(all.filter(isFast)),
    rotate: pick(rotation(all.filter(post => !isFast(post)), today)),
    // 文章 30 天、台账 90 天是 docs/RESEARCH.md 第 8 节的期限，提前一周提醒。
    stale: staleItems(all, addDays(today, WINDOW_DAYS), 30),
    staleLedger: staleClaims(claims, addDays(today, WINDOW_DAYS), 90),
    weekly: new Date(today).getUTCDay() === 1,
    monthly: today.endsWith("-01"),
    total: taken.size
  };
}

export function renderPlan(plan) {
  const {today} = plan;
  const lines = [`# 每日清单 ${today}`, "", `今天要查 ${plan.total} 篇，按下面的顺序。怎么判断、怎么写 issue 见 docs/QA.md。`, ""];
  const section = (title, rows) => rows.length && lines.push(`## ${title}（${rows.length}）`, "", ...rows, "");
  const row = post => `- 指南 ${post.number} · ${post.shortTitle} · ${post.date} 核对`;
  const cut = text => text.length > 90 ? text.slice(0, 90) + "…" : text;
  if (plan.monthly) lines.push("- 今天是 1 号：执行 docs/RESEARCH.md 第 8 节的每月清单，并汇总 docs/QA.md 第 2 节记下的问题", "");
  if (plan.weekly) lines.push("- 今天是周一：运行 `node scripts/check-sources.mjs --refresh`，全量核对价格和链接", "");
  section("1. 昨天以来改过的", plan.recent.map(row));
  section("2. 期限在前后 7 天内的说法", plan.deadlines.map(({post, date, clause}) =>
    `- ${date}${date < today ? "（已过）" : date === today ? "（今天）" : ""} · 指南 ${post.number} — 「${cut(clause)}」`));
  section("3. 行情变得快的", plan.fast.map(row));
  section("4. 今天轮到的", plan.rotate.map(row));
  section("一周内到 30 天期限的文章", plan.stale.map(row));
  section("一周内到 90 天期限的台账", plan.staleLedger.map(record => `- ${record.last_verified} · ${record.claim}（指南 ${record.post_ids}）`));
  return lines.join("\n").trimEnd();
}
