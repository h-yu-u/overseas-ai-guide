// 只决定当前页面先展示哪一步，不改变材料匹配或账号资格规则。
export function finderDecision(ais, groups, selfChecked) {
  if (!ais.length) return "choose";
  if (ais.length > 1) return "compare";
  if (!selfChecked) return "eligibility";
  if (groups.confirmed.length) return "checkout";
  if (groups.pending.length) return "verify-route";
  if (groups.missing.length) return "missing";
  return "no-route";
}


// 只按已写好的分句拆行，不改卡片里的风险原文与材料规则。
export function riskPoints(text) {
  return text.split(/[；;]+|(?<=。)(?![”’」』）)])/u).map(part => part.trim()).filter(Boolean);
}

// 拆出明确写为「指南 02 / 25」的编号；普通日期、价格和段落原文保持不变。
export function guideReferenceParts(text) {
  const parts = [];
  let cursor = 0;
  for (const match of text.matchAll(/指南[ \t]*(\d{2,}(?:[ \t]*[/／、][ \t]*\d{2,})*)/gu)) {
    if (match.index > cursor) parts.push({ text: text.slice(cursor, match.index) });
    let end = 0;
    for (const number of match[0].matchAll(/\d+/g)) {
      if (end && number.index > end) parts.push({ text: match[0].slice(end, number.index) });
      const next = number.index + number[0].length;
      parts.push({ text: match[0].slice(end ? number.index : 0, next), number: number[0] });
      end = next;
    }
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) });
  return parts;
}

// 结果分组的名称。网页的计数条、分组标题和命令行都用这一份，避免同一批内容叫两个名字（issue #55）。
export const GROUP_LABELS = { matched: "材料匹配", missing: "缺材料", notes: "注意", risks: "不推荐" };

// 计数条的内容。没有的项不列出来：写「风险 0」会让人以为没有风险，其实注意事项和资格都还没看。
export function resultSummary(ais, groups, selfChecked) {
  const sizes = { matched: groups.confirmed.length + groups.pending.length, missing: groups.missing.length, notes: groups.notes.length, risks: groups.risks.length };
  const counts = Object.entries(sizes).filter(([key, count]) => count || key === "matched")
    .map(([key, count]) => ({ key, label: GROUP_LABELS[key], count }));
  const eligibility = !ais.length ? "还没选平台" : ais.length === 1 && selfChecked ? "资格已自行核对" : "资格待核对";
  const [matched, ...rest] = counts.map(({ label, count }) => `${label} ${count} 条`);
  return { counts, eligibility, text: [matched, eligibility, ...rest].join(" · ") };
}

// 发给别人看的要点：只写路线和指南，不写勾了哪些材料、是否核对过资格，也不放带材料参数的网址。
// 注意事项的标题会透露材料（如「只有国内手机号」），所以也不放。platforms 是 [{id, name, official}]，guides 是 {编号: {title, url}}。
export function shareText(platforms, groups, guides, origin) {
  const matched = [...groups.confirmed, ...groups.pending];
  const routes = matched.length ? matched : groups.missing.slice(0, 2);
  if (!platforms.length || !routes.length) return "";
  return [
    `${platforms.map(item => item.name).join("、")} 开通要点（来自 UseOverseas）`,
    "付款前先核对所在地和账号资格，下面的路线不保证一定能开通。",
    ...platforms.map(item => `${item.name} 官方说明：${item.official}`),
    "",
    "可参考的路线：",
    ...routes.flatMap(({ plan, guides: numbers }, i) => [
      `${i + 1}. ${plan.aiName}：${plan.title}`,
      ...numbers.slice(0, 2).map(n => `   指南 ${n} ${guides[n].title}：${guides[n].url}`)
    ]),
    "",
    `按自己的材料查：${origin}/?ai=${platforms.map(item => item.id).join(",")}#finder`
  ].join("\n");
}
