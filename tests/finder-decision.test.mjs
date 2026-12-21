import test from "node:test";
import assert from "node:assert/strict";
import { matchPlans } from "../src/finder.mjs";
import { finderDecision, riskPoints, guideReferenceParts } from "../src/finder-decision.mjs";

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
