// 外观三态：跟随系统 / 浅色 / 深色。手动选择存 localStorage，
// 每页 <head> 的内联脚本在首屏绘制前应用。这里处理全站交互和浏览器顶栏颜色。
(function () {
  "use strict";
  var root = document.documentElement;
  var KEY = "theme";
  var LABELS = { system: "跟随系统", light: "浅色", dark: "深色" };
  var SHORT = { system: "跟随系统", light: "浅色", dark: "深色" };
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

  var menus = document.querySelectorAll(".top details");
  function closeOutside(event) {
    menus.forEach(function (menu) {
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    });
  }
  document.addEventListener("focusin", closeOutside);
  document.addEventListener("keydown", function (event) {
    var menu = document.querySelector(".top details[open]");
    if (event.key === "Escape" && menu) {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
  });
  document.addEventListener("click", function (event) {
    closeOutside(event);
    var link = event.target.closest(".directory a");
    if (link) link.closest("details").open = false;
    var button = event.target.closest("[data-theme-set],[data-theme-cycle]");
    if (!button) return;
    choose(button.hasAttribute("data-theme-cycle") ? NEXT[current()] : button.getAttribute("data-theme-set"));
    // 手机端点按后短暂显示当前外观名称：「跟随系统」与系统同色时页面不变，靠这里给出反馈。
    if (button.hasAttribute("data-theme-cycle")) {
      button.classList.add("flash");
      clearTimeout(button.flashTimer);
      button.flashTimer = setTimeout(function () { button.classList.remove("flash"); }, 1500);
    }
    var menu = button.closest("details");
    if (menu) {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
  });
  // 其他标签页改了外观、或系统深浅色变化时同步。
  window.addEventListener("storage", function (event) {
    if (event.key !== KEY) return;
    apply(event.newValue === "light" || event.newValue === "dark" ? event.newValue : "system");
    render();
  });
  if (media && media.addEventListener) media.addEventListener("change", render);
  render();

  // 复制安装命令。浏览器不允许写剪贴板时选中命令，让用户自己复制。
  document.querySelectorAll("[data-copy]").forEach(function (button) {
    var target = document.getElementById(button.getAttribute("data-copy"));
    var timer;
    function show(text) {
      button.textContent = text;
      clearTimeout(timer);
      timer = setTimeout(function () { button.textContent = "复制"; }, 1800);
    }
    function select() {
      getSelection().selectAllChildren(target);
      show("已选中");
    }
    button.hidden = false;
    button.addEventListener("click", function () {
      if (!navigator.clipboard) return select();
      navigator.clipboard.writeText(target.textContent).then(function () { show("已复制"); }, select);
    });
  });

  // 原生对话框管理焦点、Esc 和关闭后的焦点恢复。内容区由 form 完整包裹。
  var info = document.getElementById("site-info");
  var trigger = document.querySelector('[aria-controls="site-info"]');
  if (info && trigger) {
    if (typeof info.showModal === "function") {
      trigger.hidden = false;
      trigger.addEventListener("click", function () { info.showModal(); });
      info.addEventListener("click", function (event) {
        if (event.target === info) info.close();
      });
    } else {
      info.replaceWith(info.querySelector("dl"));
    }
  }
})();
