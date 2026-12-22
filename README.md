# UseOverseas · 海外 AI 开通指南

**[useoverseas.com](https://useoverseas.com/)** · [AI Agent Skill](#让-ai-agent-帮你查) · [RSS 订阅](https://useoverseas.com/feed.xml)

面向中文用户的海外 AI 注册、订阅与报错指南。付款前先核对平台的地区与账号要求，再判断手头材料能走哪条路，避免为不适用的方案提前花钱。可以在网站上查，也可以让 AI Agent 帮你查。

![UseOverseas 首页](docs/images/home.png)

## 让 AI Agent 帮你查

在 Claude Code、Codex 等工具里装上 UseOverseas Skill，就能直接用平常的话提问：

```bash
npx skills add https://useoverseas.com
```

| 你可以这样问 | Agent 会告诉你 |
| --- | --- |
| 「我有海外 Apple ID 和礼品卡，怎么开通 Claude？」 | 哪条路线材料够、还缺什么，附费用、风险和对应指南 |
| 「我有国内 Visa 卡和海外 Google 账号，能开通哪些 AI？」 | Claude、ChatGPT、Gemini、Grok、Muse 逐个比较 |
| 「ChatGPT 付款被拒怎么办？」 | 相关指南的结论摘要和链接 |

- **以本站规则为准**：Skill 要求 Agent 按本站的筛选规则和指南回答，不凭记忆编造价格和步骤。按材料筛选时会附上官网链接，方便你打开核对。
- **材料不发给本站**：筛选在你的电脑上运行，脚本只从本站下载规则和指南索引，不执行线上代码。
- **只查资料**：不会替你注册、登录或付款，也不需要你提供卡号、密码或验证码。
- **免费**：不需要 API key，需要 Node.js 18 或以上版本。

材料匹配不代表符合平台的地区与账号资格，付款前仍要在官方结算页核对。Skill 的说明和源码在 [`skills/useoverseas/`](skills/useoverseas)。不方便安装时，可以让能联网的 Agent 直接读 [llms.txt](https://useoverseas.com/llms.txt)。

## 在网站上查

- **按材料查缺口**：勾选已有的账号、支付方式和手机卡，查看每个平台还缺哪些材料、付款前要核对什么，注意事项和不推荐的做法单独列出。只勾选「有没有」，不需要填写账号信息。[比较 Claude 和 GPT →](https://useoverseas.com/?ai=claude%2Cgpt#finder)
- **搜索报错**：支持错误码和常见说法，例如 `insufficient_quota`、「验证码收不到」「Claude 付款失败」。
- **读指南**：每篇先给结论，再写关键步骤、避坑边界和评论反馈，文末附来源与核对日期。

## 指南目录

| 主题 | 覆盖内容 |
| --- | --- |
| [Claude](https://useoverseas.com/claude/) | Pro / Max、Claude Code、API Console、商店内购、KYC 与封号申诉 |
| [ChatGPT](https://useoverseas.com/gpt/) | ChatGPT Go / Plus / Pro、Codex、API、手机号验证、代充风险 |
| [Gemini](https://useoverseas.com/gemini/) | Google AI Plus / Pro / Ultra、Google One、Play 区与礼品卡、家庭组 |
| [Grok](https://useoverseas.com/grok/) | X Premium、The X Subscription、旧 SuperGrok 存量、API |
| [Muse](https://useoverseas.com/muse/) | Meta Muse 开放地区、年龄验证、邀请码兑换 |
| [U卡](https://useoverseas.com/u-card/) | Bybit、Bitget Wallet、Gate、OKX、Binance、RedotPay 等加密卡的大陆新户状态与订阅适用性 |
| [礼品卡](https://useoverseas.com/gift-card/) | Apple / Google Play 礼品卡各区购买、兑换与黑卡风险 |
| [手机卡](https://useoverseas.com/sim-card/) | 接码平台与海外手机卡（giffgaff、Tello、Ultra、港卡）注册验证 |

## 我们怎么核对

- 整理公开资料，未亲自下单实测。不卖代充，不索取任何登录凭据。
- 条款以官方页面为准，价格以结账页为准，每篇文章标注核对日期。
- 用户反馈只代表对应日期与条件，不据此推断成功率。失效案例和来源的利益关系照实保留。
- 已核对的规则记录在[核对台账](docs/claim-ledger.csv)，查证方法见[检索与维护手册](docs/RESEARCH.md)，写法见[写作规范](docs/writing/README.md)。

## 纠错与补充来源

价格变了、方案失效、链接打不开，或者你有更可靠的来源，欢迎提交：

- **[纠错 / 补充来源](https://github.com/h-yu-u/overseas-ai-guide/issues/new?template=correction.yml)**：指出哪篇文章、哪句话过时了
- **[推荐新方案](https://github.com/h-yu-u/overseas-ai-guide/issues/new?template=new-method.yml)**：本站还没收录的开通方式或攻略站

请附上官方链接、脱敏截图或带日期的实测结果；推荐的渠道和你有利益关系（代充、推广、邀请码）要说明。不要公开验证码、账号、证件或订单号。想直接改正文提 PR，见[贡献指南](CONTRIBUTING.md)；部署说明见[部署与收录](docs/DEPLOY.md)。

## 授权

站点代码采用 [MIT](LICENSE)，站内原创文章采用 [CC BY 4.0](LICENSE-CONTENT.txt)，第三方引用、商标、截图及外链内容归各自权利人所有。转载请署名并链接原文，例如：[UseOverseas](https://useoverseas.com/) · h-yu-u · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

© 2026 h-yu-u
