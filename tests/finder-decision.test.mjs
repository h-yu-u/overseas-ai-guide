import test from "node:test";
import assert from "node:assert/strict";
import { matchPlans } from "../src/finder.mjs";
import { finderDecision, resultSummary, riskPoints, guideReferenceParts, shareText } from "../src/finder-decision.mjs";

test("只匹配材料不会跳过账号资格", () => {
  const ais = ["claude"], have = ["apple_id", "apple_gift", "overseas_phone"];
  assert.equal(finderDecision(ais, matchPlans(ais, have), false), "eligibility");
  assert.equal(finderDecision(ais, matchPlans(ais, have, "claude"), true), "checkout");
  assert.equal(finderDecision(ais, matchPlans(ais, ["apple_id"], "claude"), true), "missing");
});

test("多平台不共享资格；只选材料时先选平台", () => {
  const ais = ["claude", "gpt"];
  assert.equal(finderDecision(ais, matchPlans(ais, ["apple_id"], "claude"), true), "compare");
  assert.equal(finderDecision([], matchPlans([], ["apple_id"]), false), "choose");
});

test("来源待核实的路线即使材料齐全也不建议付款", () => {
  const ais = ["claude"], groups = { confirmed: [], pending: [{}], missing: [] };
  assert.equal(finderDecision(ais, groups, true), "verify-route");
});

test("风险说明按分号和完整句子拆行，不拆逗号", () => {
  assert.deepEqual(riskPoints("先核对地区、账号；再看结算页。显示异常，先停止。"), [
    "先核对地区、账号", "再看结算页。", "显示异常，先停止。"
  ]);
  assert.deepEqual(riskPoints("单条说明"), ["单条说明"]);
  assert.deepEqual(riskPoints("；  "), []);
});

test("指南引用保留字面文字，复合编号逐个解析，其他数字不受影响", () => {
  const text = "成本 ¥120，见指南 02 / 25、38；再看指南13。";
  const parts = guideReferenceParts(text);
  assert.equal(parts.map(x => x.text).join(""), text);
  assert.deepEqual(parts.filter(x => x.number).map(x => x.number), ["02", "25", "38", "13"]);
  assert.deepEqual(guideReferenceParts("约 20 分钟"), [{text:"约 20 分钟"}]);
});

test("汇总写出资格状态，没有的项不写成 0（issue #55）", () => {
  const sum = (ais, have, ok = false) => resultSummary(ais, matchPlans(ais, have, ok ? ais[0] : ""), ok).text;
  const example = ["apple_id", "apple_gift", "overseas_phone"];
  assert.equal(sum(["claude"], example), "材料匹配 1 条 · 资格待核对 · 缺材料 1 条 · 注意 2 条");
  assert.equal(sum(["claude"], example, true), "材料匹配 1 条 · 资格已自行核对 · 缺材料 1 条 · 注意 2 条");
  assert.match(sum(["claude"], ["cn_phone"]), /^材料匹配 0 条 · 资格待核对 · .*不推荐 1 条$/);
  assert.match(sum(["claude", "gpt"], example, true), /资格待核对/, "多个平台不能算已核对");
  assert.match(sum([], ["apple_id"]), /还没选平台/);
  for (const ais of [["claude"], ["grok"], ["muse"], ["claude", "gemini"]]) {
    for (const have of [example, ["ucard", "apple_pay"], ["cn_card", "cn_phone"]]) assert.doesNotMatch(sum(ais, have), /(缺材料|注意|不推荐) 0/);
  }
});

test("复制的要点不带材料组合和资格状态（issue #58）", () => {
  const platforms = [{id: "claude", name: "Claude", official: "https://example.com/regions"}];
  const guides = new Proxy({}, {get: (_, n) => ({title: "标题" + String(n), url: "https://useoverseas.com/x/" + String(n) + "/"})});
  const text = (have, ok) => shareText(platforms, matchPlans(["claude"], have, ok ? "claude" : ""), guides, "https://useoverseas.com");
  const example = ["apple_id", "apple_gift", "overseas_phone"];
  assert.match(text(example), /付款前先核对所在地和账号资格/);
  assert.match(text(example), /https:\/\/example\.com\/regions/);
  assert.match(text(example), /指南 01 标题01：https:\/\/useoverseas\.com\/x\/01\//);
  assert(text(example).endsWith("https://useoverseas.com/?ai=claude#finder"));
  assert.equal(text(example, true), text(example), "核对过资格也不写进去");
  for (const have of [example, ["cn_phone", "cn_card"], ["ucard", "overseas_phone"]]) assert.doesNotMatch(text(have), /have=|已匹配|还缺|只有国内|已自行核对/);
  assert.equal(shareText([], matchPlans([], example), guides, "https://useoverseas.com"), "", "没选平台时不给");
});
