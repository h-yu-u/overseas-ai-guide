// 外观三态：跟随系统 / 浅色 / 深色。手动选择存 localStorage，
// 每页 <head> 的内联脚本在首屏绘制前应用，这里只负责切换按钮和浏览器顶栏颜色。
(function () {
  "use strict";
  var root = document.documentElement;
  var KEY = "theme";
  var LABELS = { system: "跟随系统", light: "浅色", dark: "深色" };
  var SHORT = { system: "系统", light: "浅色", dark: "深色" };
  var NEXT = { system: "light", light: "dark", dark: "system" };
  var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function current() {
    var mode = root.getAttribute("data-theme");
    return mode === "light" || mode === "dark" ? mode : "system";
  }

  function apply(mode) {
    if (mode === "system") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", mode);
  }

  function render() {
    var mode = current();
    document.querySelectorAll("[data-theme-set]").forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.getAttribute("data-theme-set") === mode));
    });
    document.querySelectorAll("[data-theme-cycle]").forEach(function (button) {
      button.querySelector("span").textContent = SHORT[mode];
      button.setAttribute("aria-label", "外观：" + LABELS[mode] + "，点按切换为" + LABELS[NEXT[mode]]);
    });
    var bg = getComputedStyle(root).getPropertyValue("--bg").trim();
    if (bg) document.querySelectorAll('meta[name="theme-color"]').forEach(function (meta) { meta.content = bg; });
  }

  function choose(mode) {
    apply(mode);
    try {
      if (mode === "system") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, mode);
    } catch (error) {
      // 隐私模式等情况下无法保存，仅本页生效。
    }
    render();
  }

  document.addEventListener("click", function (event) {
    var button = event.target.closest("[data-theme-set],[data-theme-cycle]");
    if (!button) return;
    choose(button.hasAttribute("data-theme-cycle") ? NEXT[current()] : button.getAttribute("data-theme-set"));
  });
  // 其他标签页改了外观、或系统深浅色变化时同步。
  window.addEventListener("storage", function (event) {
    if (event.key !== KEY) return;
    apply(event.newValue === "light" || event.newValue === "dark" ? event.newValue : "system");
    render();
  });
  if (media && media.addEventListener) media.addEventListener("change", render);
  render();
})();
