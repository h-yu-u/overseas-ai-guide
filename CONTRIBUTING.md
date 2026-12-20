# 贡献与纠错标准

## 提 Issue 时请包含

- **哪个板块**：Claude / GPT / Gemini / Grok / Muse / U卡 / 礼品卡 / 手机卡
- **什么变了**：方案失效、价格变化、平台停服、新方案出现、外链打不开
- **证据**：官方链接、脱敏截图或带日期的实测结果。请勿公开验证码、账号、证件、订单号或带登录凭据的链接
- **利益相关**：如果你推荐的站点/渠道与你有关（代充、推广、邀请码），必须明说

## 收录标准

新方案或新攻略站进入本站前，要过三关：

1. **去重**：和现有方案本质相同的，不重复收录，只补差异点。
2. **可验证**：有明确步骤、价格口径和日期；只有广告文案、没有可核对信息的，不收。
3. **风险标注**：涉及虚拟卡、代充、礼品卡溢价、账号风控的，必须写清风险，不只写好处。

## 不收录

- 合租、共享号、成品号渠道
- 已停服平台的「复活」推广（无官方公告不收）
- 要求用户提供账号密码的代充服务
- 无日期、无来源的价格承诺（如「全网最低」）

## 维护节奏（建议）

- 每月：抽查八个板块的外链可用性与价格日期，见 `docs/维护清单.md`
- 平台大事件（涨价、停服、风控收紧）后：48 小时内更新对应板块并在相应文章标明核对日期

## 提交修改

页面由源文件生成，改完要重新生成。需要 Node.js 22，不用安装其他依赖。

| 要改什么 | 改哪里 |
| --- | --- |
| 板块要点、文章正文 | `src/index.html`。保留已有文章的 `id` 和 `data-post`，旧链接 `/#文章id`、`/#post-NN` 靠它们跳转 |
| 筛选规则、风险提示 | `finder.mjs` |
| 已核对的规则与来源 | [`docs/claim-ledger.csv`](docs/claim-ledger.csv)，按文章编号显示在文末「核对记录」 |
| 样式、明暗切换 | `assets/site.css`、`assets/site.js` |
| 浏览器标签和搜索结果里的标题 | 文章标签上的 `data-short-title`，约 25 个汉字以内。不写就取标题冒号前半句，过长时测试会报错 |
| RSS 订阅、站点地图日期、搜索引擎推送 | 不用手动改。`feed.xml` 和 `sitemap.xml` 由同步脚本生成，都按核对日期：新文章或核对日期变化会推送给 RSS 订阅者，合并后也会自动通知 Bing 重新抓取（见下方「搜索引擎推送」），所以只在真正重新核对后才改核对日期 |
| 分享卡片图 | 改了板块名称、`llms.txt` 的板块说明或配色后，运行 `node scripts/og-images.mjs`（需要本机 Chrome）重新生成 `assets/og/` |

改完后重新生成并检查：

```bash
node scripts/sync.mjs
node scripts/sync.mjs --check
node --test tests/guide.test.mjs tests/source-check.test.mjs tests/indexnow.test.mjs
```

首页、板块页、文章页、404、`search.json` 和 `sitemap.xml` 都由 `scripts/sync.mjs` 生成，和源文件一起提交，不要手改。本地预览：在仓库根目录运行 `python3 -m http.server 8000 --bind 127.0.0.1`，打开 http://127.0.0.1:8000/ 。PR 会由 GitHub Actions 运行同样的检查。

### 来源核对

改了价格、日期、天数这类数字，或者每月维护时，运行：

```bash
node scripts/check-sources.mjs            # 全站
node scripts/check-sources.mjs --post 06  # 只查一篇；--board gemini 只查一个板块
```

脚本会抓取每篇文章引用的来源，加上台账里关联到这篇的来源，检查正文、板块要点和「帮我选」里带单位的数字（价格、百分比、天数、容量、倍数、日期）能不能在来源里找到。来源里换一种写法也认，比如 `$19.99` 对 `US$19.99/month`、`90 天` 对 `90 days`、`约 ¥134` 对 `¥134.44`。新文章按现有结构写就会自动纳入，不用另外登记。

报告打印在终端，同时保存到 `.cache/source-report.md`；`.cache/source-report.json` 里还记录了每个数字是在哪个来源找到的。来源页缓存 24 小时，`--refresh` 全部重新抓取，`--offline` 只用缓存。`.cache/` 不提交也不部署。这个脚本要联网，不进 CI。

| 报告分类 | 怎么处理 |
| --- | --- |
| 找不到出处的数字 | 打开来源核对。来源换了说法就改正文；数字来自别处就补上那个来源；核实不了就删掉具体数字，改成「以结算页为准」这类说法。人工核对过、但脚本读不到的（截图、要登录的页面），写进 `docs/claim-ledger.csv`，状态为「有效」的台账记录脚本也认 |
| 读不了的来源 | 有人机验证（如 Linux.do）或靠脚本加载的页面，脚本不会绕过，请人工打开核对；失效的来源换掉或删掉 |
| 来源跳转到其他网站 | 原文可能已下线或被换成广告页，打开确认 |
| 超过 30 天未核对 | 安排重新核对，核对完再改核对日期（`--stale-days` 可改天数） |

「找到」只说明来源里出现了同样的数字和单位，不保证说的是同一件事。重要的价格请对照 JSON 里记录的来源点开确认。

### 搜索引擎推送（IndexNow）

`sitemap.xml` 里每个页面的日期取自核对日期：文章用自己的，板块页取板块内最新一篇，首页取全站最新。合并到 main 后，如果站点地图的日期有变化，GitHub Actions 会运行 `scripts/indexnow.mjs`：等 Cloudflare 部署完成，再把新增、日期变化或已删除的页面推给 IndexNow（Bing 等搜索引擎共用），请它们尽快重新抓取。Google 不参与 IndexNow，仍靠站点地图和 Search Console。

根目录的 `<一串十六进制>.txt` 是 IndexNow 的 key 文件，公开文件、不是密钥，不要删除或改名。本地可以先预览要推送的地址：

```bash
node scripts/indexnow.mjs --before origin/main --dry-run  # 和 main 相比哪些页面会被推送
```

首次接入或怀疑漏推时，在 GitHub 的 Actions 页面手动运行「通知搜索引擎重新抓取（IndexNow）」并勾选「推送全部地址」。平时不要全量推送，重复推送没变的页面没有用。

### 访问统计

访问统计用 Cloudflare Web Analytics 的自动设置：Cloudflare 在返回页面时注入统计脚本，仓库里没有这段脚本，数据在 Cloudflare 后台的 Web Analytics 里看。它不用 cookie，不上报网址里 `?` 和 `#` 后面的筛选选项和搜索词。不要给 HTML 加 `Cache-Control: no-transform`，否则 Cloudflare 不再注入，统计会悄悄中断。装了广告拦截器、或连不上 `static.cloudflareinsights.com` 的访问不会被统计，数字偏低是正常的。

请确认有权提交相关内容，代码按 MIT、原创文章按 CC BY 4.0 提供。第三方材料只引用必要信息并附来源。
