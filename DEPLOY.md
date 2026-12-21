# 部署静态站

仓库包含首页、八个板块目录、每篇文章的独立目录、`assets/` 下的共用样式与脚本、`search.json`、`finder-rules.json` 以及 `finder.mjs`。直接使用已提交的静态文件。内容改动后先按[贡献指南](CONTRIBUTING.md#提交修改)同步派生页面并验证。

## Cloudflare

- [wrangler.jsonc](wrangler.jsonc) 将仓库根目录设为静态资源目录，按目录返回对应的 `index.html`。部署使用仓库现有配置，不需要应用服务器。
- Cloudflare Workers Builds 在 PR 分支使用 `npx wrangler preview`。保留 [`previews` 配置块](https://developers.cloudflare.com/workers/previews/configuration/)，纯静态预览无需额外绑定。
- 若使用 Cloudflare Pages 的 Git 集成，发布目录指向仓库根目录。静态产物已入库，无需安装依赖。生产分支和自动部署触发条件以 Cloudflare 项目设置为准。
- 站点依赖根路径，独立页面的导航链接从 `/` 开始。若改用带仓库名前缀的子路径，需要一起修改生成脚本和站内链接。仓库未附带 GitHub Pages Actions 工作流。
- Workers 部署按根目录的 `.assetsignore` 排除 `.git`、`.github`、`docs`、`scripts`、`src`（正文来源）、`tests`、`wrangler.jsonc` 和 Markdown 文档，其余文件直接公开。`_headers` 给 `/assets/*` 设了一年缓存，页面引用地址带内容哈希，样式更新后地址随之变化。新增非公开文件时同步补进 `.assetsignore`。Cloudflare Pages 不读取该文件，若改用 Pages，需要另设发布目录。更换域名时同步检查 `scripts/sync.mjs`、首页、robots.txt、llms.txt 和 sitemap.xml。

## 上线检查

- [ ] 首页、`/gpt/`、`/gpt/chatgpt-plus-api-insufficient-quota/` 能直接打开，刷新后仍然是对应内容。
- [ ] `/finder.mjs` 返回正确的 JavaScript MIME 类型，`/search.json`、`/finder-rules.json` 可访问。搜索和筛选可用，旧深链（如 `/#post-40`）能跳到对应文章页。
- [ ] 外观切换为浅色或深色后换页、刷新仍保持，首屏不闪白。
- [ ] 手机首屏有筛选和浏览入口，八个板块可切换，清空后刷新不恢复旧材料。
- [ ] `/feed.xml` 可访问，最新几条与最近核对的文章一致。
- [ ] 核对记录与正文一致。文章纠错链接只带文章编号和标识，不带筛选项。
- [ ] 检查站点地图、规范链接与已部署域名，确认旧路由和不存在的路径返回 404 页，而不是首页或空白页；`/.git/config`、`/docs/RESEARCH.md` 等路径同样返回 404。

更多收录检查见 [SEO 部署清单](docs/SEO-DEPLOY.md)。
