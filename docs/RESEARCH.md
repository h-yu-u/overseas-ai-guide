# 检索与维护手册

本站八个板块（Claude / GPT / Gemini / Grok / Muse / U卡 / 礼品卡 / 手机卡）的文章不是转载，
而是自己检索、去重、核对后写成的。这份手册说明怎么查、怎么判断、怎么更新：

- §1–§7：来源分层、检索、证据评分和台账
- §8：更新节奏和每月清单
- §9：每日更新的执行规则，自动化任务也按这里执行

核查已上线的文章、提核查 issue，按[每日核查标准](QA.md)执行。

---

## 1. 来源分层（信任度从高到低）

| 层 | 来源 | 只用来定什么 | 不能用来定什么 |
|---|---|---|---|
| L1 官方 | 各家官网、帮助中心、价格页、状态页、官方 X 账号 | 支持地区、价格、条款、功能开放 | 国内实际成功率 |
| L2 一手实测 | 有截图/报错原文/订单细节的帖子与视频 | 某条路线在某日期是否走通 | 长期结论（样本太小） |
| L3 社区反馈 | X、Reddit、V2EX、Linux.do、知乎、B站/YouTube 评论、掘金、小红书 | 成功/失败分布、封号与风控信号、最新变化 | 单条评论不能当结论 |
| L4 长文教程 | 博客、专栏、教程站 | 步骤骨架、渠道清单 | 时效性结论（常已过时） |
| L5 卖家页 | 代充、发卡、U卡推广页 | 在售状态、标价、档位变化 | 任何「推荐」结论（利益相关） |

原则：L5 只当价格探针；L4 只当骨架，必须用 L2/L3 的近期反馈校准后才能写进帖子。
来源核对脚本（§8）只判断数字在不在来源里，不区分层级：只在 L5 卖家页找到的价格，正文写成「某平台标价（日期）」，不写成市场价。

## 2. 查询矩阵（每板块 × 意图，中英文各查一轮）

意图词（与板块名交叉）：注册、手机号验证、KYC/身份验证、封号/申诉、绑卡被拒、充值、续费失败、
退款、停服/跑路、涨价/新档位、邀请码、地区开放。
英文对应：sign up, phone verification, banned, appeal, card declined, subscription failed,
refund, shutdown, price increase, invite code, supported countries。

每个板块至少保留一组「哨兵查询」，每月原样重跑，用来发现变化而不是重新发明搜索词：

- Claude：`Claude 封号 申诉` / `Claude subscription card declined` / `Claude KYC 验证`
- GPT：`ChatGPT Plus 绑卡被拒` / `ChatGPT 代充 暗改区` / `ChatGPT 续费失败`
- Gemini：`Google AI Pro 礼品卡 风控` / `Google Play 换区 订阅` / `Gemini 家庭组 封`
- Grok：`X Subscription Grok 绑卡` / `Grok 支付宝 订阅` / `xAI card declined`
- Muse：`Muse 邀请码 48小时` / `Muse 港台 注册` / `Muse invite code region`
- U卡：`U卡 关户 盗刷` / `虚拟卡 停服` / `prepaid card BIN blocked Stripe`
- 礼品卡：`Apple 礼品卡 黑卡 封号` / `礼品卡 跨区 兑换失败` / `Google Play gift card region lock`
- 手机卡：`giffgaff 漫游` / `Tello 保号` / `SMS verification not received`

产品改名后哨兵查询用现名；旧名（`Gemini Advanced`、`SuperGrok`）只用来找需要标注过期的旧教程。

平台限定语法（示例，按平台调整）：
`site:x.com`、`site:reddit.com`、`site:v2ex.com`、`site:linux.do`、`site:bilibili.com`、
`site:youtube.com`、`site:zhihu.com`、`site:juejin.cn`，再加年份或近 30/90 天时间过滤。

## 3. 评论挖掘协议（最耗时间、也最值钱的一步）

对每篇入选的 L2/L3/L4 内容，评论区单独过一遍，只记录四类信息：

1. **纠正**：评论指出原帖步骤已失效（附日期）。
2. **新案例**：带日期、设备、支付方式、报错原文的成功/失败记录。
3. **共识信号**：同一问题被多人独立重复（≥3 个独立来源才算信号）。
4. **利益相关**：作者/评论者在卖同类服务——标记后降权。

冲突处理：新的一手反馈 > 旧教程；但单条评论只写成「有反馈称」，不改帖子结论。
X / Reddit / 小红书等需登录才能看全的评论，只用公开索引可见部分，并在帖子文末如实标注覆盖范围，不假装全看过。

## 4. 按主张去重（不是按文章去重）

同一方案被转载 20 次也只是一条主张。每条主张在台账里只保留一行（见 §7），字段包括：
主张内容、最早出处、最新验证日期、支持/反对的独立来源数、当前状态（有效 / 存疑 / 已失效）。
写帖子时引用的是主张，不是文章；已失效主张（如已停服的虚拟卡平台）保留在帖子里作打假条目，
但明确标注失效日期，不悄悄删掉——读者搜到旧教程时需要看到「为什么这条路死了」。

## 5. 证据评分（决定一条主张能不能写成结论）

每项 0–2 分，总分决定写法：

| 维度 | 2 分 | 0 分 |
|---|---|---|
| 时效 | 近 30 天内验证 | 半年以上无新验证 |
| 一手程度 | 有截图/报错/订单细节 | 只有转述 |
| 独立互证 | ≥3 个跨平台独立来源 | 单一来源 |
| 利益无关 | 无带货/推广关系 | 卖家自述 |
| 可复现 | 步骤完整、条件写清 | 只有结果没有条件 |

- **8–10 分**：写成帖子结论，标题可以直接下判断。
- **5–7 分**：写进正文并标注「反馈不一 / 待验证」，列出冲突说法。
- **0–4 分**：只作风险提示一句话带过，或不写。

## 6. 帖子模板

写作规范拆在 [`docs/writing/`](writing/README.md)，按需读取：写或改一篇文章时，先读[写作基础](writing/README.md)，再读这篇所属类型的那一份——[开通流程](writing/howto.md)、[报错排查](writing/fix.md)、[价格档位](writing/price.md)、[方案对比](writing/compare.md)、[风险与应急](writing/alert.md)。写作基础里有类型判断表、全篇骨架、语气、数字与证据、用词表和日期说明格式。

## 7. 主张台账（claim ledger）

随附 `claim-ledger.csv` 记录已核对的部分规则，一行一条主张。维护时先更新台账、再改帖子，避免帖子和证据脱节。
关键列：`section, claim, status, first_seen, last_verified, support_count, oppose_count,
evidence_score, conflict_note, source_urls, source_label, post_ids, source_type`。

`source_type` 标明依据的类型，如官方说明、社区汇总、商家转述。类型与核对状态分开记录。遇到存疑的天数、价格或条件，在 `conflict_note` 中说明局限，标题、结论和筛选卡也要保留相同的限定。

每行一条规则，字段中使用中文逗号，不使用英文逗号、双引号或换行。`source_urls` 填主要依据的 HTTPS 地址，`source_label` 写明来源，`post_ids` 用空格分隔编号（例如 `06 14`）。`first_seen` 记录首次入账日期。未核实的样本数或未评分的字段留空。官方规则按原文核对，支持数只计算该条已核对来源，不能解释为成功案例数。社区经验按上文评分。

运行 `node scripts/sync.mjs` 将记录关联到对应的独立文章页。改动状态时同步检查正文和 `src/finder.mjs`，避免把有争议或已失效的方案列为推荐。

## 8. 更新节奏与触发器

- **每月**：重跑 §2 哨兵查询；运行 `node scripts/check-sources.mjs --refresh`，按报告复核价格、档位、停服状态和来源链接，再过一遍下面的每月清单。
  两个期限：帖子核对日期超过 30 天的重新核对；台账 `last_verified` 超过 90 天、复核不了的主张降级为「存疑」。两者都会列在核对报告里。
- **事件触发**（不等月度）：官方宣布地区开放/涨价/新档位、某支付平台停服或关户潮、
  社区出现集中封号反馈（48 小时内 ≥3 个独立来源）——当天核对并更新对应帖子。
- **每次更新**：改帖子正文 + 台账 `last_verified` + 帖子的核对日期（`<time datetime>`）。
  改错字不动核对日期：RSS、站点地图日期和搜索引擎推送（IndexNow）都按核对日期。不另设更新日志模块。

### 每月清单

八个板块逐个确认：

- [ ] 注册入口与地区支持仍成立（查官方帮助页，不查二手教程）
- [ ] 订阅档位与价格未变
- [ ] 推荐的付款路线仍可用（商店内购 / 海外卡 / 虚拟卡 / 代充 / 礼品卡），`src/finder.mjs` 的方案与正文一致
- [ ] 来源能打开、没有换成广告页，利益关系标注仍准确

变化最快的几处重点看：

- [ ] U卡平台：新停服、停开卡、跑路消息
- [ ] 礼品卡：支付宝等渠道的购买入口与溢价
- [ ] 风控：手机号验证、身份验证、封号口径
- [ ] 已标停服或失效的方案：确认仍失效，避免标注本身过时

---

## 9. 每日更新执行规则

维护者的自动化任务每天约 10:03（Asia/Shanghai）运行，按本节执行：

- **每天**：先运行 `node scripts/daily-plan.mjs` 看当天清单，再扫八个板块近 24 小时的变化，轮流深挖一个板块（含评论）。去重对账后，达到下面的更新门槛才准备更新；没有就不改、不通知。重大紧急变化加急通知，仍等维护者确认后合并。
- **每周一**：运行 `node scripts/check-sources.mjs --refresh` 全量核对价格与链接，核心实体按下面的清单人工对照。
- **每月首次运行**：执行 §8 的每月更新，重新核对两个期限已过的帖子和台账。

### 数据与代码边界
- 数据源：`src/guides/`（文章一篇一个文件，主题要点在各文件夹的 `topic.html`；保留文章 id / data-post / data-short-title，写法见[写作基础第 5 节](writing/README.md)）、`docs/claim-ledger.csv`、`src/finder.mjs` 方案映射数据。
- 禁止改 UI、构建与检查代码：`src/index.html`、`src/home.mjs`（首页界面）、`public/assets/`、`scripts/`（含 `sync.mjs`、`og-images.mjs`、`check-sources.mjs` 和 `lib/`）、`tests/`、`.github/`、`wrangler.jsonc`、`public/_headers`、`.gitignore`、`.gitattributes`。
- `public/` 里的首页、板块页、文章页、404、search.json、sitemap.xml、feed.xml 由 `node scripts/sync.mjs` 生成，不手改派生页。
- 新增/改标题文章必须写 `data-short-title`（只用原标题已有事实）；分享图按所属板块自动引用。
- 核对日期只在实质更新或重新核对时更新，改错字不更新日期，避免 RSS 重复推送。
- 已删的无出处 Gemini 价格（¥138/¥58/¥69）无新来源不得写回；所有价格必须有出处与日期。
- 核对报告列为「找不到出处」的数字，修正前不得复制到其他文章、板块要点或 `src/finder.mjs`：同一个数字常被抄到多处，¥138 就曾出现在 6 处。
- 有人机验证的来源（如 Linux.do）脚本不绕过，需人工打开核对。核对后，官方规则或证据评分 ≥5（§5）的主张写进台账，状态为「有效」的台账记录脚本会认；不足 5 分的只写「有反馈称」。

### 核心实体清单（每次检索先对照，停服/暂停保留状态，不得默默删除）
- Claude：支持地区、Free/Pro/Max/Ultra、Claude Code、API Console、Apple/Google 内购、Stripe 拒付、手机号/KYC、封号申诉。
- GPT：支持地区、Go/Plus/Pro、Codex、API、Apple/Google 内购、Stripe、手机号/WhatsApp 验证、代充暗改区。
- Gemini：Google AI Plus/Pro/Ultra、Google One、Play 区/礼品卡区、Workspace、NotebookLM、Veo/Flow、家庭组。
- Grok：X Premium、The X Subscription 各档、旧 SuperGrok、API、Apple/Google 内购、支付宝信号。
- Muse：开放地区（含港台）、年龄验证、邀请码 48 小时、用量/订阅、连接器差异。
- U卡：Bybit、Bitget Wallet、Bitget 交易所卡、Gate、OKX、Binance、RedotPay、PokePay、Plasma One、Kast、ether.fi、Avici、Infini，及 WildCard/OneKey/DuPay/NobePay 等已停服卡；发卡行 Fiat24/DCS/Rain。
- 礼品卡：Apple 美/港/日区、Google Play 各区、官方与支付宝第三方渠道、黑卡封号、区服与税。
- 手机卡：SMS-Activate/5sim/SMS-Man/Hero-SMS 等接码平台；giffgaff/Tello/Ultra/ClubSIM/hahaSIM/港卡/Google Voice。

### 更新门槛
- 当天准备更新：官方变更、核心实体遗漏/状态变化，或 ≥3 个独立一手反馈跨平台互证的重大变化。
- 批量准备更新：新方法 ≥2 个独立验证、价格/成功率明显变化、新常见报错与解法。
- 只进观察名单：单一案例、卖家宣传、无日期转载、评论冲突未决。

### PR 交叉验证流程（禁止直接推 main）
1. 同步最新 main，只改数据，跑 `node scripts/sync.mjs`、`--check`、`node --test tests/*.test.mjs`，
   再跑 `node scripts/check-sources.mjs --post <改动编号>`；改了板块要点或 `src/finder.mjs` 时改用 `--board <板块>`。
2. 推 `daily/YYYY-MM-DD` 分支开 PR，描述写清改动篇目、每条新主张的证据链接与核对日期，并贴核对报告的摘要。
   改动篇目不得新增「找不到出处」的数字；存量问题另外列出，不混进当天的数据改动。
3. 独立审查逐条核：来源支撑、日期、单一案例/卖家宣传误写、核心实体遗漏、生成页一致性、误改 UI、短标题与 feed 条目。
   脚本只检查「数字 + 单位」有没有出现在来源里，审查重点放在它查不到的地方：数字说的是不是同一件事、没有数字的结论、被拦截来源里的说法。
4. 站点维护者确认后才合并；合并后验证首页、改动文章页与 feed.xml。
