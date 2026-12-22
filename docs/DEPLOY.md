# 部署与收录

网站的全部文件都在 `public/`，直接使用已提交的静态文件，不需要应用服务器。内容改动后先按[贡献指南](../CONTRIBUTING.md#提交修改)重新生成并检查。

## Cloudflare 部署

- [wrangler.jsonc](../wrangler.jsonc) 将 `public/` 设为静态资源目录，按目录返回对应的 `index.html`。合并到 main 后由 Cloudflare Workers Builds 自动部署。
- PR 分支用 `npx wrangler preview` 生成预览地址。保留 [`previews` 配置块](https://developers.cloudflare.com/workers/previews/configuration/)，纯静态预览无需额外绑定。
- `public/` 里的文件全部公开，不要放文档、草稿或配置；其余目录不会发布。
- `public/_headers` 给 `/assets/*` 设了一年缓存。页面引用地址带内容哈希，样式更新后地址随之变化。网页不设规则，用 Cloudflare 默认的 `max-age=0, must-revalidate`：每次打开都会确认有没有新版本，更正内容后读者马上能看到。
- `_headers` 按访问地址匹配，不按文件名：网页的地址是 `/gpt/`，不是 `/gpt/index.html`，写 `/*.html` 不会生效。
- 站点必须放在域名根路径，站内链接都从 `/` 开始。更换域名时，同步检查 `scripts/sync.mjs`、`src/index.html`，以及 `public/` 里的 robots.txt 和 llms.txt。
- 不要在 Cloudflare 开启会改写 HTML 或脚本的优化（如 Rocket Loader），以免破坏筛选和页内跳转。
- Bot 管理不要拦截搜索引擎和 `public/robots.txt` 已放行的 AI 爬虫（GPTBot、ClaudeBot、PerplexityBot 等）。

## 搜索引擎收录

- **Google**：不参与 IndexNow，靠 `sitemap.xml` 和 Search Console。
- **Bing 等**：合并后自动推送有变化的页面，见贡献指南的「搜索引擎推送（IndexNow）」。
- **百度**：可在站长平台提交 `sitemap.xml`。站点托管在境外，收录通常较弱，不作为主要来源。

## 页面要求

- 一篇文章一个网址，只回答一个搜索意图。
- 标题和简介每页不同，标题保留读者会搜的说法，尤其是报错原文。写法见[写作规范](writing/README.md)。
- 正文直接写在 HTML 里，不靠脚本加载；结论、价格、日期和适用条件写清楚，方便搜索引擎和 AI 摘引。
- 筛选结果是带参数的首页，规范链接指回首页，不进站点地图。
- 主题范围有变化时，同步更新 `public/llms.txt`。

规范链接、分享卡片、结构化数据、站点地图和 RSS 都由 `scripts/sync.mjs` 生成，不用手写。

## 上线检查

- [ ] 首页、`/gpt/`、`/gpt/chatgpt-plus-api-insufficient-quota/` 能直接打开，刷新后仍然是对应内容。
- [ ] `/home.mjs`、`/finder.mjs` 返回正确的 JavaScript MIME 类型，`/search.json`、`/finder-rules.json` 可访问。搜索和筛选可用，旧深链（如 `/#post-40`）能跳到对应文章页。
- [ ] 外观切换为浅色或深色后换页、刷新仍保持，首屏不闪白。
- [ ] 手机首屏有筛选和浏览入口，八个主题可切换，清空后刷新不恢复旧材料。
- [ ] `/feed.xml` 可访问，最新几条与最近核对的文章一致。
- [ ] 核对记录与正文一致。文章纠错链接只带文章编号和标识，不带筛选项。
- [ ] 站点地图、规范链接、robots.txt 和 llms.txt 里的域名与已部署域名一致。
- [ ] 旧路由和不存在的路径返回 404 页，而不是首页或空白页；`/.git/config`、`/docs/RESEARCH.md` 等路径同样返回 404。
- [ ] `npx skills add https://useoverseas.com` 能找到并安装 Skill。
