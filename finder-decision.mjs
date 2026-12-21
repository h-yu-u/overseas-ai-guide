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
