# 部署到 GitHub Pages

本站是单文件静态页面（`index.html`），无需构建、无需后端。

## 一次性准备

1. 在 GitHub 新建仓库（例如 `overseas-ai-guide`），设为 Public。
2. 把本目录全部文件推到仓库根目录，并把站点导出的 `index.html` 也放在根目录。
   - 根目录应至少有：`index.html`、`README.md`、`.nojekyll`、`.github/workflows/pages.yml`
3. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
4. 推一次代码（或在 Actions 页手动运行 `Deploy to GitHub Pages`），等 workflow 跑完。
5. 访问 `https://<你的用户名>.github.io/<仓库名>/`。

## 上线前检查清单

- [ ] `index.html` 里纠错入口已换成真实仓库 Issues 链接（搜索 `github.com` 占位处）
- [ ] 页面标题、描述、分享图（OG meta）已确认，分享到微信/社群时预览正常
- [ ] 七个板块（Claude / GPT / Gemini / Grok / Muse / U卡 / 礼品卡）逐个点开，面板切换正常
- [ ] 手机端打开无横向溢出，板块网格可点
- [ ] 外链逐个抽查可打开；带推广/代充的已标注利益相关
- [ ] 每条价格旁有核对日期；已停服平台已明确标注
- [ ] README 里的仓库名、站点链接已替换为实际地址

## 日常更新

改 `index.html` 后 push 到 `main`，GitHub Actions 会自动重新部署。内容更新时同步：

1. 更新页面内的「更新日志 / 核对日期」
2. 按 `docs/维护清单.md` 复查受影响板块的外链与价格
3. 失效方案不要直接删，标注「已失效 + 日期 + 原因」，方便老用户对照
