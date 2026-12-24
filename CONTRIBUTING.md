# 贡献与纠错标准

## 提 Issue 时请包含

- **哪个主题**：Claude / ChatGPT / Gemini / Grok / Muse / U卡 / 礼品卡 / 手机卡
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

## 维护节奏

- 每月：重新核对价格、来源和停服状态，见[检索与维护手册 §8](docs/RESEARCH.md#8-更新节奏与触发器)
- 平台大事件（涨价、停服、风控收紧）后：48 小时内更新对应主题并在相应文章标明核对日期

## 提交修改

页面由源文件生成，改完要重新生成。需要 Node.js 22，不用安装其他依赖。

```text
src/       首页（index.html、home.mjs）、主题与文章（guides/）、筛选规则（finder.mjs、finder-decision.mjs）
public/    发布到网站的全部文件。网页和数据由脚本生成；样式、图标、robots.txt、llms.txt、_headers 直接改
scripts/   生成页面、来源核对、搜索引擎推送、分享图
tests/     测试
skills/    命令行 Skill
docs/      研究、写作和部署文档，核对台账
```

| 要改什么 | 改哪里 |
| --- | --- |
| 文章正文 | `src/guides/<主题>/<编号>-<标识>.html`，一篇一个文件，`<主题>` 和网址里的目录名一致。文件名要和文章的 `id`、`data-post` 对应；已有文章的这两个值不要改，旧链接 `/#文章id`、`/#post-NN` 靠它们跳转 |
| 主题要点 | `src/guides/<主题>/topic.html`。`<!--articles-->` 是放文章的位置，保留这一行 |
| 首页的文字和版面 | `src/index.html` |
| 首页的交互：主题切换、搜索、筛选结果卡片 | `src/home.mjs`，改完要跑浏览器测试（见下文） |
| 筛选规则、风险提示 | `src/finder.mjs`。规则只写数据、不写函数，同步脚本会导出成 `public/finder-rules.json`，并把 `src/` 里的 `finder.mjs`、`finder-decision.mjs` 复制到 `public/` 和 `skills/useoverseas/scripts/`，这些副本不要手改 |
| 筛选结果链到哪篇指南 | `src/finder.mjs`。路线的 `guides` 是讲这条路线的指南，`payGuides` 按付款组合写指南，`GAP_POSTS` 按平台写缺材料时看哪篇。站内没有合适的就写 `[]` 或 `null`，不拿别的平台的文章顶替。新增付款类指南后，把编号补进对应的组合 |
| 筛选的匹配逻辑、规则的数据结构 | `src/finder.mjs`，同时把 `RULES.version` 加一。命令行 Skill 的匹配代码装在用户电脑上，版本不同时它会提示更新 Skill |
| 命令行 Skill 的说明和脚本 | `skills/useoverseas/SKILL.md`、`skills/useoverseas/scripts/cli.mjs`。同步脚本会把整个 Skill 打包到 `public/.well-known/agent-skills/`，供 `npx skills add https://useoverseas.com` 发现和安装，这个目录不要手改。Skill 新增文件时，同时加进 `scripts/sync.mjs` 的打包清单 |
| 已核对的规则与来源 | [`docs/claim-ledger.csv`](docs/claim-ledger.csv)，按文章编号显示在文末「核对记录」 |
| 样式、明暗切换 | `public/assets/site.css`、`public/assets/site.js` |
| 浏览器标签和搜索结果里的标题 | 文章标签上的 `data-short-title`，约 25 个汉字以内。不写就取标题冒号前半句，过长时测试会报错 |
| RSS 订阅、站点地图日期、搜索引擎推送 | 不用手动改。`feed.xml` 和 `sitemap.xml` 由同步脚本生成，都按核对日期：新文章或核对日期变化会推送给 RSS 订阅者，合并后也会自动通知 Bing 重新抓取（见下方「搜索引擎推送」），所以只在真正重新核对后才改核对日期 |
| 分享卡片图 | 改了主题名称、`public/llms.txt` 的主题说明或配色后，运行 `node scripts/og-images.mjs`（需要本机 Chrome）重新生成 `public/assets/og/` |

材料筛选只让读者勾选「有没有」，不收集卡号、密码或验证码，也不做多步判断向导。

### 维护指南目录

首页的「按主题浏览」和各页的「指南目录」共用 `src/guides/<主题>/topic.html` 中的 `guide-panel`。每个主题的 `data-group` 指定分组，例如「AI 平台」或「支付与验证」。显示名取自面板标题里第一个中文左括号之前的文字。同一分组的主题按 `src/index.html` 里 `<!--topic:…-->` 的顺序排列。主题内的指南列表按编号从新到旧排列，首页每个主题只显示最新 4 篇；新文章用下一个编号就会排在最前面。指南篇数和更新月份由同步脚本生成。

增删主题时，增删 `src/guides/` 下的文件夹和 `src/index.html` 里对应的 `<!--topic:…-->`，并同步维护 `src/finder.mjs` 的 `BOARD_PATHS`、主题配色、`public/llms.txt` 说明和相关链接，重新生成分享图。仅改显示名时保留主题键、网址和已有指南编号。

### 重新生成与检查

```bash
node scripts/sync.mjs
node scripts/sync.mjs --check
node --test tests/*.test.mjs
```

`public/` 里的网页、`search.json`、`finder-rules.json`、`home.mjs`、`finder*.mjs`、`feed.xml`、`sitemap.xml` 和 `.well-known/agent-skills/` 都由 `scripts/sync.mjs` 生成，和源文件一起提交，不要手改。它们在 `.gitattributes` 里标为生成文件，PR 里默认折叠。本地预览：在仓库根目录运行 `python3 -m http.server 8000 --bind 127.0.0.1 --directory public`，打开 http://127.0.0.1:8000/ 。PR 会由 GitHub Actions 运行同样的检查。

改了首页（`src/index.html`、`src/home.mjs`）、筛选规则或首页样式，还要跑浏览器测试。它用生成后的首页，不访问线上站点。CI 每次都会跑；Playwright 装在临时目录，仓库本身仍然没有依赖：

```bash
pw_dir=$(mktemp -d)
npm install --prefix "$pw_dir" playwright@1.61.1   # 版本和 .github/workflows/check.yml 一致
"$pw_dir/node_modules/.bin/playwright" install chromium
NODE_PATH="$pw_dir/node_modules" node --test tests/*.browser.cjs
```

### 每日清单

```bash
node scripts/daily-plan.mjs                    # 今天该查哪些文章
node scripts/daily-plan.mjs --date 2027-01-01  # 看某一天的
```

按[每日核查标准](docs/QA.md#5-每天查哪些)的顺序列出文章，不联网、不改文件。周一和每月 1 号会多提示一项全量核对。

### 来源核对

改了价格、日期、天数这类数字，或者每月维护时，运行：

```bash
node scripts/check-sources.mjs            # 全站
node scripts/check-sources.mjs --post 06  # 只查一篇；--board gemini 只查一个主题
```

脚本会抓取每篇文章引用的来源，加上台账里关联到这篇的来源，检查正文、主题要点和「帮我选」里带单位的数字（价格、百分比、天数、容量、倍数、日期）能不能在来源里找到。来源里换一种写法也认，比如 `$19.99` 对 `US$19.99/month`、`90 天` 对 `90 days`、`约 ¥134` 对 `¥134.44`。新文章按现有结构写就会自动纳入，不用另外登记。

报告打印在终端，同时保存到 `.cache/source-report.md`；`.cache/source-report.json` 里还记录了每个数字是在哪个来源找到的。来源页缓存 24 小时，`--refresh` 全部重新抓取，`--offline` 只用缓存。`.cache/` 不提交也不部署。这个脚本要联网，不进 CI。

| 报告分类 | 怎么处理 |
| --- | --- |
| 找不到出处的数字 | 分两组：来源都读到了的先查；还有来源没读到的，数字可能就在那里，先人工打开。打开来源核对。来源换了说法就改正文；数字来自别处就补上那个来源；核实不了就删掉具体数字，改成「以结算页为准」这类说法。人工核对过、但脚本读不到的（截图、要登录的页面），写进 `docs/claim-ledger.csv`，状态为「有效」的台账记录脚本也认 |
| 读不了的来源 | 有人机验证（如 Linux.do）或靠脚本加载的页面，脚本不会绕过，请人工打开核对；失效的来源换掉或删掉 |
| 来源跳转到其他网站 | 原文可能已下线或被换成广告页，打开确认 |
| 超过 30 天未核对 | 安排重新核对，核对完再改核对日期（`--stale-days` 可改天数） |

「找到」只说明来源里出现了同样的数字和单位，不保证说的是同一件事。重要的价格请对照 JSON 里记录的来源点开确认。

### 写作规范

写或改文章前读 [`docs/writing/`](docs/writing/README.md)：先读写作基础，再读文章所属类型的那一份（开通流程、报错排查、价格档位、方案对比、风险与应急）。日期说明格式和用词表在写作基础第 4 节，测试会检查。

### 搜索引擎推送（IndexNow）

`sitemap.xml` 里每个页面的日期取自核对日期：文章用自己的，主题页取主题内最新一篇，首页取全站最新。合并到 main 后，如果站点地图的日期有变化，GitHub Actions 会运行 `scripts/indexnow.mjs`：等 Cloudflare 部署完成，再把新增、日期变化或已删除的页面推给 IndexNow（Bing 等搜索引擎共用），请它们尽快重新抓取。Google 不参与 IndexNow，仍靠站点地图和 Search Console。

`public/<一串十六进制>.txt` 是 IndexNow 的 key 文件，公开文件、不是密钥，不要删除或改名。本地可以先预览要推送的地址：

```bash
node scripts/indexnow.mjs --before origin/main --dry-run  # 和 main 相比哪些页面会被推送
```

首次接入或怀疑漏推时，在 GitHub 的 Actions 页面手动运行「通知搜索引擎重新抓取（IndexNow）」并勾选「推送全部地址」。平时不要全量推送，重复推送没变的页面没有用。

### 访问统计

访问统计用 Cloudflare Web Analytics 的自动设置：Cloudflare 在返回页面时注入统计脚本，仓库里没有这段脚本，数据在 Cloudflare 后台的 Web Analytics 里看。它不用 cookie，不上报网址里 `?` 和 `#` 后面的筛选选项和搜索词。不要给 HTML 加 `Cache-Control: no-transform`，否则 Cloudflare 不再注入，统计会悄悄中断。装了广告拦截器、或连不上 `static.cloudflareinsights.com` 的访问不会被统计，数字偏低是正常的。

请确认有权提交相关内容，代码按 MIT、原创文章按 CC BY 4.0 提供。第三方材料只引用必要信息并附来源。
