// 首页的交互：按主题浏览、站内搜索、按材料筛选。同步脚本复制到 public/home.mjs，首页用 <script type="module"> 加载。
import { matchPlans, selectionURL, findArticles, NO_GUIDE_TEXT, REGIONS } from "./finder.mjs";
import { GROUP_LABELS, finderDecision, resultSummary, shareText, riskPoints, guideReferenceParts } from "./finder-decision.mjs";

/* ---------- 按主题浏览 ---------- */
const tabs = [...document.querySelectorAll(".board-btn")];
const panels = Object.create(null);
for (const tab of tabs) panels[tab.dataset.board] = document.getElementById("panel-" + tab.dataset.board);
const BOARD_ALIAS = {"u-card":"ucard","chatgpt":"gpt","gift-card":"gift","phone-card":"sim","sim-card":"sim"};
const SITE_TITLE = document.title;

function selectBoard(name, focus) {
  if (!panels[name]) return;
  for (const tab of tabs) {
    const on = tab.dataset.board === name;
    tab.setAttribute("aria-selected", String(on));
    tab.tabIndex = on ? 0 : -1;
    panels[tab.dataset.board].hidden = !on;
    if (!on) continue;
    if (focus) tab.focus();
    document.title = tab.textContent.trim() + " 指南｜" + SITE_TITLE;
  }
  history.replaceState(null, "", location.pathname + location.search + "#" + name);
}
tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => selectBoard(tab.dataset.board, false));
  tab.addEventListener("keydown", event => {
    const last = tabs.length - 1;
    const index = {ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last}[event.key];
    if (index === undefined) return;
    event.preventDefault();
    selectBoard(tabs[index].dataset.board, true);
  });
});

/* ---------- 站内索引：搜索与旧锚点跳转共用，首次需要时才加载 ---------- */
let indexRequest = null, indexData = null;
function loadIndex() {
  indexRequest ||= fetch("/search.json").then(response => {
    if (!response.ok) throw new Error("search.json " + response.status);
    return response.json();
  }).then(data => (indexData = data)).catch(error => {
    indexRequest = null;
    throw error;
  });
  return indexRequest;
}

// 深链：#主题 选中对应标签；旧版首页的 #文章slug / #post-NN 跳到独立文章页。
async function resolveHash() {
  const hash = location.hash.slice(1);
  if (!hash) return;
  if (hash === "lookup") {
    // 跨页时等浏览器完成初始锚点定位，避免焦点又回到正文。
    requestAnimationFrame(() => {
      if (location.hash === "#lookup") query.focus({preventScroll:true});
    });
    return;
  }
  const board = panels[hash] ? hash : Object.hasOwn(BOARD_ALIAS, hash) ? BOARD_ALIAS[hash] : "";
  if (panels[board]) {
    selectBoard(board, false);
    document.getElementById("boards").scrollIntoView();
    return;
  }
  if (document.getElementById(hash) || !/^[\w-]+$/.test(hash)) return;
  try {
    const post = (await loadIndex()).find(item => item.id === hash || "post-" + item.n === hash);
    if (post && location.hash.slice(1) === hash) location.replace(post.path);
  } catch (error) {
    console.warn("站内索引加载失败，旧链接无法跳转", error);
  }
}
window.addEventListener("hashchange", resolveHash);

/* ---------- 按材料筛选 ---------- */
const finder = document.getElementById("finder");
const form = document.getElementById("finder-form");
const side = document.getElementById("finder-side");
const results = document.getElementById("finder-results");
const confirmBox = document.getElementById("confirmed");
const eligibility = document.getElementById("eligibility");
const byId = id => document.getElementById(id);
const nextCard = byId("finder-next");
const evidence = byId("next-evidence");
const primary = byId("next-primary");
let nextState = "";
const example = document.getElementById("finder-example");
const clear = document.getElementById("finder-clear");
const finderPosts = JSON.parse(document.getElementById("finder-posts").textContent);
const boxes = [...form.querySelectorAll("input[name]")];
// 计数条：勾选后出现，滚动时吸附，按钮在「查看结果」和「修改筛选」之间切换。
const strip = finder.querySelector(".result-strip");
const counters = [...strip.querySelectorAll("[data-count]")];
const action = strip.querySelector(".result-action");
const resetAction = strip.querySelector(".result-clear");
// 复制出去的网址固定用正式域名，在预览站上复制也一样。
const siteOrigin = new URL(document.querySelector('link[rel="canonical"]').href).origin;
const share = byId("finder-share"), shareBox = byId("share-text"), shareStatus = byId("share-status");
// 手机上材料按类别收起，每类一个展开按钮；更宽的窗口用 CSS 直接铺开全部选项。
const phone = matchMedia("(max-width: 680px)");
const toggles = [...form.querySelectorAll(".material-toggle")].map(button => ({
  button,
  hint: button.querySelector(".row-hint"),
  placeholder: button.querySelector(".row-hint").textContent,
  count: button.querySelector("b"),
  choices: [...button.nextElementSibling.querySelectorAll("input")]
}));
let lastEdited = boxes[0], reading = null;
const focusDialog = byId("finder-focus");
const focusScroller = byId("finder-focus-scroll");
const focusReturn = byId("finder-focus-return");
const supportsFocusedResults = typeof focusDialog.showModal === "function";
if (supportsFocusedResults) finder.classList.add("has-focus-view");
const resultSlot = byId("finder-result-slot");
let focusOrigin = null;

function openFocusedResults() {
  if (focusDialog.open) return;
  focusOrigin = { x: scrollX, y: scrollY };
  document.documentElement.classList.add("finder-focus-open");
  focusScroller.append(side);
  focusDialog.showModal();
  focusScroller.scrollTop = 0;
}

focusReturn.addEventListener("click", () => focusDialog.close());
focusDialog.addEventListener("close", () => {
  resultSlot.after(side);
  document.documentElement.classList.remove("finder-focus-open");
  if (focusOrigin && (scrollX !== focusOrigin.x || scrollY !== focusOrigin.y)) {
    scrollTo({left:focusOrigin.x, top:focusOrigin.y, behavior:"instant"});
  }
  focusOrigin = null;
  updateAction();
  if (!strip.hidden) action.focus({preventScroll:true});
});

function selected(name) {
  return boxes.filter(box => box.checked && box.name === name).map(box => box.value);
}

function appendGuideReferences(target, text) {
  for (const part of guideReferenceParts(text)) {
    const post = part.number && finderPosts[part.number];
    if (!post) { target.append(part.text); continue; }
    const link = document.createElement("a");
    link.className = "r-guide-reference";
    link.href = post.path;
    link.textContent = part.text;
    link.setAttribute("aria-label", "指南 " + part.number + " · " + post.title);
    target.append(link);
  }
}

// caution 为空时是路线卡；注意事项和不推荐的做法传各自的说明栏名称。
function card({ plan, matched, missing, bridges = {}, gapGuides = {}, guides, noPayGuide }, caution) {
  const el = document.createElement("div");
  el.className = "r-card";
  el.innerHTML = '<div class="r-tags"><span class="r-tag"></span><span class="r-tag cost"></span></div><h4></h4><dl></dl><div class="r-go"></div>';
  el.querySelector(".r-tag").textContent = plan.aiName;
  const cost = el.querySelector(".cost");
  if (caution) appendGuideReferences(cost, plan.cost);
  else cost.textContent = plan.cost;
  el.querySelector("h4").textContent = plan.title;
  function row(label, text) {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = text;
    el.querySelector("dl").append(dt, dd);
    return dd;
  }
  if (caution) {
    if (plan.why) appendGuideReferences(row("与所选材料的关系", ""), plan.why);
    const points = riskPoints(plan.risk);
    if (points.length === 1) appendGuideReferences(row(caution, ""), points[0]);
    else if (points.length > 1) {
      const list = document.createElement("ul");
      list.className = "r-risk-points";
      list.setAttribute("role", "list");
      for (const point of points) {
        const item = document.createElement("li");
        appendGuideReferences(item, point);
        list.append(item);
      }
      row(caution, "").append(list);
    }
  } else {
    if (matched.length) row("已匹配", matched.join("、"));
    if (missing.length) {
      // 每项缺口单独一行，有对应文章的附上链接，告诉用户去哪看怎么准备。
      const dd = row("还缺 " + missing.length + " 项", "");
      const linked = new Set();
      for (const label of missing) {
        const line = document.createElement("span");
        line.className = "gap";
        line.textContent = label;
        const n = gapGuides[label];
        // 同一篇只在第一处出现（美区 Apple ID 和 Apple 礼品卡余额都指向指南 13）。
        if (n && !linked.has(n)) {
          linked.add(n);
          const link = document.createElement("a");
          link.href = finderPosts[n].path;
          link.textContent = "见指南 " + n + " · " + finderPosts[n].title;
          line.append(" ", link);
        }
        // 可补齐：已勾材料能转换成这一项（如 Apple Pay 绑国内卡先买礼品卡），仍算缺口，只多一行提示。
        if (bridges[label]) {
          const bridge = document.createElement("span");
          bridge.className = "gap-bridge";
          appendGuideReferences(bridge, bridges[label]);
          line.append(bridge);
        }
        dd.append(line);
      }
    }
  }
  // 路线自带的风险：第一句直接显示，其余收起。缺材料的路线也显示，免得读者照着缺口先去买卡。
  if (!caution && plan.risk) {
    const [first, ...rest] = riskPoints(plan.risk);
    appendGuideReferences(row("要注意", ""), first);
    if (rest.length) {
      const more = document.createElement("details"), summary = document.createElement("summary"), list = document.createElement("ul");
      more.className = "r-more";
      summary.textContent = "还有 " + rest.length + " 条要注意的";
      list.className = "r-risk-points";
      list.setAttribute("role", "list");
      for (const point of rest) {
        const item = document.createElement("li");
        appendGuideReferences(item, point);
        list.append(item);
      }
      more.append(summary, list);
      el.querySelector("dl").after(more);
    }
  }
  // 付款前核对不在卡片里罗列，细节看指南；「仍缺材料」卡片只保留缺口旁的文章链接。
  if (!caution && missing.length) { el.querySelector(".r-go").remove(); return el; }
  if (noPayGuide) row("付款指南", NO_GUIDE_TEXT);
  for (const n of guides || plan.postLabel.match(/\d+/g)) {
    const post = finderPosts[n];
    const link = document.createElement("a");
    link.href = post.path;
    link.textContent = "指南 " + n + " · " + post.title;
    el.querySelector(".r-go").append(link);
  }
  return el;
}

// 搜索和材料缺口先显示前几项，完整列表保留键盘访问入口。
function limitList(container, rows, limit, label) {
  if (rows.length <= limit) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "show-more";
  function show(expanded) {
    for (const row of rows.slice(limit)) row.hidden = !expanded;
    button.textContent = expanded ? "收起列表 ↑" : "查看全部 " + rows.length + " " + label + " ↓";
    button.setAttribute("aria-expanded", String(expanded));
  }
  button.addEventListener("click", () => {
    const expand = button.getAttribute("aria-expanded") !== "true";
    show(expand);
    if (expand) {
      const first = rows[limit];
      first.tabIndex = first.matches("a") ? 0 : -1;
      first.focus({preventScroll:true});
      first.scrollIntoView({block:"nearest"});
    } else {
      container.scrollIntoView({block:"start"});
    }
  });
  show(false);
  container.append(button);
}

const expand = (row, open) => row.button.setAttribute("aria-expanded", String(open));

// 收起时在类别下方写出已选内容，不展开也能核对。
function describeChoices() {
  for (const row of toggles) {
    const picked = row.choices.filter(box => box.checked);
    row.count.hidden = !picked.length;
    row.count.textContent = picked.length || "";
    row.hint.textContent = picked.length ? picked.map(box => box.closest("label").textContent.trim()).join("、") : row.placeholder;
  }
}

// 打开带参数的链接、填入示例或清空后，只展开有已选项的类别。
function showChoices() {
  for (const row of toggles) expand(row, row.choices.some(box => box.checked));
}

// 结果区滚到计数条下方时算「正在看结果」。
function updateAction() {
  if (strip.hidden) return;
  const header = document.querySelector(".top").getBoundingClientRect().bottom;
  const next = !(phone.matches && supportsFocusedResults) && side.getBoundingClientRect().top <= header + strip.offsetHeight + 14;
  if (reading === next) return;
  reading = next;
  strip.classList.toggle("reading", reading);
  action.firstElementChild.textContent = reading ? "修改筛选" : "查看结果";
  action.setAttribute("aria-controls", reading ? "finder-form" : "finder-results");
  resetAction.hidden = !reading;
}

function renderNext(ais, groups) {
  const names = boxes.filter(box => ais.includes(box.value) && box.name === "ai").map(box => box.getAttribute("aria-label"));
  const platform = names[0];
  const matched = groups.confirmed.length + groups.pending.length;
  // 缺材料的方案先按生态排序，第一条不一定缺得最少，所以取最小值（issue #63）。
  const gapCount = groups.missing.length ? Math.min(...groups.missing.map(item => item.missing.length)) : null;
  const state = finderDecision(ais, groups, confirmBox.checked);
  const copy = {
    choose: ["待选平台", "先选你想开通的平台", "这些材料可以用于不同平台。先选一个，再看它的资格和路线。", "回到平台选择"],
    compare: ["逐个平台核对", "先对比，再核对各自的资格", "选了 " + names.join("、") + "。各平台要求不同；要标记已核对，请只保留一个平台。", "查看各路线"],
    eligibility: ["先别付款", "先核对 " + platform + " 的订阅资格", "把所在地和账号资格核对清楚，再决定是否准备材料或付款。", "打开核对清单"],
    checkout: ["材料匹配", "下一步：核对结算页", "你已自行核对资格。付款方式、价格和续费以自己账号的结算页为准。", "看匹配路线"],
    "verify-route": ["路线待核实", "先核实这条路线，再决定付款", "材料匹配不代表路线已验证。先看指南里的适用条件和来源。", "看待核实路线"],
    missing: ["仍缺材料", "先看最接近的路线还差什么", "你已自行核对资格，但现在没有材料齐全的路线。不确定是否适用时，先别购卡或充值。", "看缺口详情"],
    "no-route": ["无匹配路线", "暂无匹配路线", "试着调整所选材料，或查阅站内指南。", "修改选择"]
  }[state];
  if (state !== nextState && (state === "compare" || state === "choose")) evidence.open = false;
  nextState = state;
  nextCard.dataset.state = state;
  ["next-status", "next-title", "next-message", "next-primary"].forEach((id, i) => byId(id).textContent = copy[i]);
  // 地区限制先于材料：选了平台就写明，不等读者自己点开官方名单。
  const regions = byId("next-regions");
  regions.replaceChildren(...ais.filter(ai => REGIONS[ai]).map(ai => {
    const item = document.createElement("li"), name = document.createElement("b");
    name.textContent = boxes.find(box => box.value === ai).getAttribute("aria-label");
    item.append(name, " " + REGIONS[ai]);
    return item;
  }));
  regions.hidden = !regions.children.length;
  const line = byId("next-materials");
  line.hidden = state === "choose" || !matched && gapCount == null;
  line.textContent = matched ? "材料匹配 " + matched + " 条（不等于已通过资格）"
    : gapCount == null ? "" : "最接近的材料路线还缺 " + gapCount + " 项";
  evidence.hidden = state === "choose" || state === "no-route";
  byId("next-checkout").hidden = state !== "checkout";
  byId("next-eligibility").hidden = !ais.length;
  byId("confirmation").hidden = ais.length !== 1;
  eligibility.hidden = !ais.length;
  for (const link of eligibility.querySelectorAll("a")) link.hidden = !ais.includes(link.dataset.ai);
}

function focusFinder(element) {
  element.focus({preventScroll:true});
  element.scrollIntoView({block:"start", behavior:focusDialog.open ? "instant" : "auto"});
}

primary.addEventListener("click", () => {
  if (nextState === "eligibility") {
    evidence.open = true;
    evidence.querySelector("summary").focus({preventScroll:true});
    if (!focusDialog.open) evidence.scrollIntoView({block:"nearest"});
  } else if (nextState === "choose" || nextState === "no-route") {
    if (focusDialog.open) focusDialog.close();
    else focusFinder(boxes.find(box => box.name === "ai"));
  } else {
    focusFinder(results);
  }
});

confirmBox.addEventListener("change", () => renderFinder());

// 要点先显示在文本框里，看过、改过再复制；浏览器不给剪贴板权限时选中文字，让用户自己复制。
function renderShare(ais, groups) {
  const platforms = ais.map(id => ({
    id, name: boxes.find(box => box.value === id).getAttribute("aria-label"),
    official: eligibility.querySelector(`[data-ai="${id}"]`).href
  }));
  const guides = Object.fromEntries(Object.entries(finderPosts).map(([n, post]) => [n, {title: post.title, url: siteOrigin + post.path}]));
  shareBox.value = shareText(platforms, groups, guides, siteOrigin);
  share.hidden = !shareBox.value;
  shareStatus.textContent = "";
}
byId("share-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(shareBox.value);
    shareStatus.textContent = "已复制";
  } catch {
    shareBox.focus();
    shareBox.select();
    shareStatus.textContent = "没能自动复制，文字已选中，请手动复制";
  }
});

function renderFinder() {
  const ais = selected("ai"), have = selected("have");
  const active = Boolean(ais.length || have.length);
  for (const box of boxes) box.closest(".chip").classList.toggle("on", box.checked);
  describeChoices();
  // 没勾选时不显示结果区，避免留下大片空白。
  side.hidden = strip.hidden = clear.hidden = !active;
  example.hidden = active;
  document.getElementById("finder-count").textContent =
    (ais.length ? "已选 " + ais.length + " 个平台" : "全部平台") + " · " + have.length + " 项材料";
  const next = selectionURL(location.href, ais, have);
  if (next !== location.href) history.replaceState(null, "", next);
  results.replaceChildren();
  if (!active) return;
  const groups = matchPlans(ais, have, confirmBox.checked ? ais[0] : "");
  renderNext(ais, groups);
  const matched = groups.confirmed.length + groups.pending.length;
  // 没有的项不显示，写「0」会让人以为没有要注意的地方。
  const summary = resultSummary(ais, groups, confirmBox.checked);
  for (const counter of counters) {
    const item = summary.counts.find(({ key }) => key === counter.dataset.count);
    counter.hidden = !item;
    counter.querySelector("b").textContent = item ? item.count : "";
    counter.classList.toggle("positive", Boolean(item?.count));
  }
  // 资格状态在宽屏写进计数条，手机上写在「查看结果」按钮里。
  strip.querySelector(".result-state").textContent = action.querySelector("small").textContent = summary.eligibility;
  renderShare(ais, groups);
  let total = 0;
  const sections = [
    ["confirmed", GROUP_LABELS.matched + " · 资格已自行核对", "ok", "仅表示你自行确认了资格，仍须查看平台实际结账条件。"],
    ["pending", GROUP_LABELS.matched + " · 资格待核对", "mid", "请先查平台支持地区、账号验证要求和付款条件。来源存疑的方案会保留在这里。"],
    ["missing", GROUP_LABELS.missing + " · 较接近的方案", "mid", "仅列较接近的方案，具体缺口见卡片。先核对资格，避免提前买卡。"],
    ["notes", GROUP_LABELS.notes + " · 按所选材料", "mid", matched ? "方案可用，但有地区、卡种或号段的条件，付款前逐条看完。" : "以下是按所选材料要留意的条件。现在还没有材料齐全的方案，补齐缺口后再逐条核对。"],
    ["risks", GROUP_LABELS.risks + " · 风险较高的做法", "no", "以下内容仅作风险说明。不要向第三方提供密码、验证码或登录凭据。"]
  ];
  for (const [key, title, style, desc] of sections) {
    if (!groups[key].length) continue;
    total += groups[key].length;
    const section = document.createElement("div");
    section.className = "r-group";
    section.innerHTML = '<h3></h3><p></p><div class="r-grid"></div>';
    const pill = document.createElement("span");
    pill.className = "pill " + style;
    pill.textContent = groups[key].length + " 条";
    section.querySelector("h3").append(title, pill);
    section.querySelector("p").textContent = desc;
    const cards = groups[key].map(item => card(item, {notes: "要注意", risks: "风险"}[key]));
    section.lastElementChild.append(...cards);
    if (key === "missing") limitList(section, cards, 2, "条缺材料的方案");
    results.append(section);
  }
  if (!total) {
    results.textContent = "没有匹配结果，请调整所选材料或按主题浏览指南。";
  } else {
    const intro = document.createElement("p");
    intro.className = "f-summary";
    intro.textContent = matched ? "有 " + matched + " 条方案材料匹配，仍需核对" + (groups.confirmed.length ? "结账条件" : "资格和结账条件") : "暂无材料齐全的方案";
    results.prepend(intro);
  }
  updateAction();
}

form.addEventListener("change", event => {
  if (event.target.name === "ai") {
    confirmBox.checked = false;
    evidence.open = false;
  }
  lastEdited = event.target;
  renderFinder();
  // 计数条第一次出现时可能盖住刚点的选项，挪到看得见的位置。
  if (!strip.hidden && lastEdited.getBoundingClientRect().bottom > strip.getBoundingClientRect().top - 6) {
    lastEdited.closest("label").scrollIntoView({block: "nearest"});
  }
});
for (const row of toggles) {
  row.button.addEventListener("click", () => {
    const open = row.button.getAttribute("aria-expanded") !== "true";
    expand(row, open);
    if (!open) return;
    const bottom = row.button.parentElement.getBoundingClientRect().bottom;
    const limit = strip.hidden ? innerHeight : strip.getBoundingClientRect().top;
    if (bottom > limit - 8) row.button.scrollIntoView({block: "start"});
  });
}
// 从宽窗口缩到手机宽度时，展开有已选项或正在操作的类别。
phone.addEventListener("change", () => {
  if (!phone.matches) {
    if (focusDialog.open) focusDialog.close();
    updateAction();
    return;
  }
  updateAction();
  for (const row of toggles) {
    if (row.choices.some(box => box.checked || box === document.activeElement)) expand(row, true);
  }
});

function preset(values) {
  form.reset();
  confirmBox.checked = evidence.open = false;
  for (const box of boxes) box.checked = values.includes(box.value);
  lastEdited = boxes[0];
  showChoices();
  renderFinder();
  if (finder.getBoundingClientRect().top < 0) finder.scrollIntoView({block: "start"});
  (values.length ? clear : example).focus({preventScroll: true});
}
example.addEventListener("click", () => preset(["claude", "apple_id", "apple_gift", "overseas_phone"]));
clear.addEventListener("click", () => preset([]));
resetAction.addEventListener("click", () => preset([]));

// 看结果时点「修改筛选」，回到刚才改过的那一类。
action.addEventListener("click", () => {
  if (phone.matches && supportsFocusedResults) {
    openFocusedResults();
    return;
  }
  if (!reading) {
    side.scrollIntoView({block: "start"});
    byId("next-title").tabIndex = -1;
    byId("next-title").focus({preventScroll: true});
    return;
  }
  const row = toggles.find(item => item.choices.includes(lastEdited));
  if (row && phone.matches) expand(row, true);
  const target = row && phone.matches ? lastEdited.closest(".material-row") : finder;
  target.scrollIntoView({block: "start"});
  lastEdited.focus({preventScroll: true});
});
addEventListener("scroll", updateAction, {passive: true});
addEventListener("resize", updateAction);
new ResizeObserver(updateAction).observe(form);

// 资格确认仅在当前页面有效。
const params = new URLSearchParams(location.search);
for (const box of boxes) {
  box.checked = (params.get(box.name) || "").split(",").includes(box.value);
}
confirmBox.checked = false;
showChoices();
renderFinder();

/* ---------- 搜索文章和报错 ---------- */
const query = document.getElementById("query");
const hits = document.getElementById("hits");
document.querySelector('.search-link').addEventListener("click", event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  query.focus({preventScroll:true});
  document.getElementById("lookup").scrollIntoView({block:"start"});
  history.replaceState(null, "", location.pathname + location.search + "#lookup");
});
query.addEventListener("keydown", event => {
  if (event.key !== "Escape" || event.isComposing) return;
  query.value = "";
  hits.replaceChildren();
});
query.addEventListener("focus", () => loadIndex().catch(() => {}), {once: true});
query.addEventListener("input", async () => {
  const text = query.value.trim();
  if (!text) {
    hits.replaceChildren();
    return;
  }
  // 索引首次下载要几秒（网络慢时更久），期间给出提示，免得结果区空着像没反应。
  if (!indexData) hits.textContent = "正在加载搜索…";
  let index;
  try {
    index = await loadIndex();
  } catch (error) {
    if (query.value.trim() !== text) return;
    console.warn("站内索引加载失败", error);
    hits.textContent = "搜索暂时不可用，请刷新页面重试。";
    return;
  }
  if (query.value.trim() !== text) return;
  const {posts: matches, loose} = findArticles(index, text);
  hits.textContent = loose ? "没有完全对上的，先看这 " + matches.length + " 篇相近的"
    : matches.length ? "找到 " + matches.length + " 篇" : "没有找到，试试这些关键词";
  if (!matches.length) {
    for (const term of ["收不到码", "付款失败", "封号", "insufficient_quota"]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      button.textContent = term;
      button.addEventListener("click", () => {
        query.value = term;
        query.focus();
        query.dispatchEvent(new Event("input"));
      });
      hits.append(button);
    }
  }
  for (const post of matches) {
    const link = document.createElement("a");
    const meta = document.createElement("small");
    link.href = post.path;
    link.textContent = post.title;
    meta.textContent = post.board + " · 指南 " + post.n;
    link.append(meta);
    hits.append(link);
  }
  limitList(hits, [...hits.querySelectorAll("a")], 5, "篇指南");
});

resolveHash();
