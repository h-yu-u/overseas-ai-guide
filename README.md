<div align="center">

<img src="public/favicon.svg" width="72" height="72" alt="UseOverseas 标志">

# UseOverseas

海外 AI 开通指南：付款前，先查清地区、账号和付款条件

[![测试状态](https://img.shields.io/github/actions/workflow/status/h-yu-u/overseas-ai-guide/check.yml?branch=main&label=tests)](https://github.com/h-yu-u/overseas-ai-guide/actions/workflows/check.yml)
[![网站状态](https://img.shields.io/website?url=https%3A%2F%2Fuseoverseas.com&label=website)](https://useoverseas.com/)
[![代码授权 MIT](https://img.shields.io/badge/code-MIT-0b6e63)](LICENSE)
[![内容授权 CC BY 4.0](https://img.shields.io/badge/content-CC%20BY%204.0-0b6e63)](LICENSE-CONTENT.txt)

[网站](https://useoverseas.com/) · [快速开始](#快速开始) · [指南目录](#指南目录) · [本地开发](#本地开发) · [贡献指南](CONTRIBUTING.md) · [RSS](https://useoverseas.com/feed.xml)

</div>

面向中文用户，整理 Claude、ChatGPT、Gemini、Grok 和 Muse 的注册、付款与报错处理，也覆盖 U卡、礼品卡和手机卡。

**English:** UseOverseas is a Chinese-language guide to signing up and paying for Claude, ChatGPT, Gemini, Grok and Muse. Every guide lists its sources and the date it was last checked. AI agents can query it through the [bundled skill](#让-ai-agent-帮你查) or [llms.txt](https://useoverseas.com/llms.txt).

![UseOverseas 首页：搜索框、最近更新和按已有材料筛选](docs/images/home.png)

## 特点

- **按材料查缺口**：勾选已有的账号、支付方式和手机号，就能看到每个平台还缺什么、付款前要核对什么。
- **来源可查**：每篇指南都标注来源和核对日期，已核对的规则记在公开的[核对台账](docs/claim-ledger.csv)里，有争议的说法也写明。
- **AI Agent 可用**：装上 Skill，就能在 Claude Code、Codex 等工具里用平常的话提问。
- **不用填隐私信息**：只勾选「有没有」，不需要卡号、密码或验证码；筛选在你的浏览器或电脑上完成。

## 快速开始

### 在网站上查

打开 [useoverseas.com](https://useoverseas.com/)，勾选想用的平台和已有材料，或者直接搜报错，例如 `insufficient_quota`、「验证码收不到」。可以先看一个例子：[比较 Claude 和 ChatGPT](https://useoverseas.com/?ai=claude%2Cgpt#finder)。

### 让 AI Agent 帮你查

```bash
npx skills add https://useoverseas.com
```

| 你可以这样问 | Agent 会告诉你 |
| --- | --- |
| 「我有海外 Apple ID 和礼品卡，怎么开通 Claude？」 | 哪条路线材料够、还缺什么，附费用、风险和对应指南 |
| 「我有国内 Visa 卡和海外 Google 账号，能开通哪些 AI？」 | Claude、ChatGPT、Gemini、Grok、Muse 逐个比较 |
| 「ChatGPT 付款被拒怎么办？」 | 相关指南的结论摘要和链接 |

Skill 免费，不需要 API key，需要 Node.js 18 或以上版本。它按本站的规则和指南回答，只查资料，不会替你注册、登录或付款；脚本只从本站下载数据，不执行线上代码。说明和源码在 [`skills/useoverseas/`](skills/useoverseas)。不方便安装时，让能联网的 Agent 直接读 [llms.txt](https://useoverseas.com/llms.txt)。

> [!IMPORTANT]
> 材料够用，不等于符合平台的地区和账号要求。本站整理公开资料，未亲自下单实测，付款前请在官方结算页核对。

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

## 本地开发

纯静态网站，需要 Node.js 22，不用安装其他依赖。

```bash
git clone https://github.com/h-yu-u/overseas-ai-guide.git
cd overseas-ai-guide
node scripts/sync.mjs          # 由 src/ 重新生成 public/
node --test tests/*.test.mjs   # 运行测试
```

本地预览需要 Python 3，启动后打开 http://127.0.0.1:8000/ ：

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

| 目录 | 内容 |
| --- | --- |
| [`src/`](src) | 首页、指南正文和筛选规则，改内容从这里开始 |
| [`public/`](public) | 发布到网站的文件，网页和数据由脚本生成 |
| [`scripts/`](scripts) | 生成页面、核对来源、通知搜索引擎 |
| [`skills/`](skills/useoverseas) | AI Agent Skill |
| [`tests/`](tests) | 单元测试和浏览器测试 |
| [`docs/`](docs) | 核对台账、[检索与维护手册](docs/RESEARCH.md)、[每日核查标准](docs/QA.md)、[写作规范](docs/writing/README.md)、[部署说明](docs/DEPLOY.md) |

合并到 `main` 后由 Cloudflare 自动部署。浏览器测试和来源核对的用法见[贡献指南](CONTRIBUTING.md#重新生成与检查)。

## 核对方法

- 条款以官方页面为准，价格以结账页为准，每篇标注核对日期。
- 用户反馈只代表当时的日期和条件，不据此推断成功率。
- 失效案例和来源的利益关系照实保留。
- 不卖代充，不索取任何登录凭据。

## 参与贡献

价格变了、方案失效、链接打不开，或者你有更可靠的来源，都欢迎告诉我们：

- [纠错或补充来源](https://github.com/h-yu-u/overseas-ai-guide/issues/new?template=correction.yml)
- [推荐新方案](https://github.com/h-yu-u/overseas-ai-guide/issues/new?template=new-method.yml)
- 直接改正文：先看[贡献指南](CONTRIBUTING.md)，再提 PR

请附上官方链接、脱敏截图或带日期的实测结果，并说明你和所推荐渠道的利益关系。不要公开验证码、账号、证件或订单号。

## 授权

代码采用 [MIT](LICENSE)，原创文章采用 [CC BY 4.0](LICENSE-CONTENT.txt)，转载请署名 h-yu-u 并链接原文。第三方引用、商标、截图和外链内容归各自权利人所有。
