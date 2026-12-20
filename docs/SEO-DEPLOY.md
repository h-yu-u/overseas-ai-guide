# UseOverseas SEO / AI 检索与 Cloudflare 部署清单

当前域名为 `useoverseas.com`。部署步骤见 [DEPLOY.md](../DEPLOY.md)。

## 核心判断
首页和独立页面由同一份正文（`src/index.html`）同步生成。
- 首页 `/`：八板块要点与摘要 + 按已有材料筛选 + 站内搜索（全文在板块页和文章页）
- 板块页 `/claude/` `/gpt/` `/gemini/` `/grok/` `/muse/` `/u-card/` `/gift-card/` `/sim-card/`
- 帖子页 `/u-card/bybit-card-china-registration-subscription/` `/gift-card/claude-pro-apple-gift-card-in-app-purchase/` 等，一篇一个 URL、一个搜索意图
- 筛选结果不做索引页（参数页 canonical 回首页，避免重复页）

每个帖子页固定结构：醒目标题（结论先行）→ 一句话结论 → 适用条件/已有材料 → 步骤 → 费用 → 失败点与评论反馈 → 风险 → 核对日期 → 来源核对 → 接着读（同板块 2 篇 + 相关板块 1 篇）。

## Cloudflare 部署
1. 代码放 GitHub，Cloudflare Pages 连接仓库自动部署；不需要先买服务器，Pages 静态托管足够，流量大了再考虑 Workers/服务器。
2. 绑定自定义域名，开启 HTTPS、HTTP/3、Brotli；HTML 短缓存、静态资源长缓存（见 `_headers`）。
3. 不要开启会改写 HTML 的优化（Rocket Loader、自动压缩 JS）以免破坏筛选与锚点；上线后实测。
4. Bot 管理不要误拦 Googlebot、Bingbot、百度蜘蛛及 AI 检索爬虫（GPTBot、ClaudeBot、PerplexityBot 等按 robots 策略放行或限制）。

## 搜索引擎收录
1. Google Search Console：验证域名，提交 `sitemap.xml`，检查覆盖率与核心网页指标。
2. Bing Webmaster Tools：导入 GSC，提交 sitemap；Bing 索引对 ChatGPT 检索可见度重要。
3. IndexNow：每次更新帖子后推送变更 URL（Bing/Yandex 等支持）。
4. 百度站长平台：提交 sitemap 与主动推送；注意站点内容合规与备案问题，境外托管时百度收录通常较弱，不要把宝全压在百度。
5. 每篇帖子：独立 title（核心词+场景+年份）、meta description（结论+费用/风险）、canonical、OG 图、JSON-LD Article、dateModified。

## AI 检索（GEO）
1. 正文初始 HTML 可读，不靠 JS 渲染；结论句可独立摘引。
2. 实体名中英文并列：Claude Pro、ChatGPT Plus、Google AI Pro、Grok、Muse、Bybit Card、Bitget Wallet Card、giffgaff。
3. 价格、状态、日期、适用条件用列表/表格写清，并标核对日期与来源，方便 AI 判断时效。
4. 提供 `llms.txt`（站点地图式摘要）与 `sitemap.xml`；llms.txt 不是排名保证，只是降低机器理解成本。
5. 保持更新节奏与证据门槛：AI 检索偏爱新、具体、有出处的内容；旧帖及时降级或标注失效。

## 关键词分层（每页只打一个主意图）
- 板块词：Claude 注册、ChatGPT Plus 国内开通、Gemini 国内订阅、Grok 订阅、Muse 注册、U卡推荐、Apple 礼品卡购买、接码平台、giffgaff 保号
- 长尾词：Bybit 卡大陆能开吗、Bitget Wallet 卡大陆暂停、Claude 绑卡被拒、美区 Apple ID 礼品卡订阅、港号能注册 Claude 吗
- 失败词：报错原文 + 平台名，往往是最高转化入口，案例帖标题尽量带报错关键词

## 上线检查
- [ ] 核对 canonical / sitemap / robots / llms.txt 域名
- [ ] 每页 title/description 不重复，H1 唯一
- [ ] sitemap 只含可索引页，参数筛选页不进 sitemap
- [ ] 移动端 LCP、CLS 合格，筛选表单可用
- [ ] GSC + Bing 提交成功，IndexNow 推送通
