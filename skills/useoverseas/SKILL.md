---
name: useoverseas
description: Use when the user asks how to sign up, pay for, or subscribe to overseas AI services (Claude, ChatGPT, Gemini, Grok, Muse) from mainland China, given the accounts, wallets, cards, phone numbers, or passport they already have, or asks for UseOverseas (useoverseas.com) guides. 用户询问在中国大陆如何注册、付款、订阅 Claude、ChatGPT、Gemini、Grok、Muse，或按已有材料找开通方案时使用。
---

# UseOverseas 开通方案筛选

本 Skill 附带一个零依赖的本地脚本 `scripts/cli.mjs`（需要 Node.js 18+）。匹配代码随 Skill 一起安装；脚本只从 https://useoverseas.com/ 下载两份 JSON 数据：筛选规则 `finder-rules.json` 和搜索索引 `search.json`，本地缓存 1 小时，结果和官网首页「按已有材料筛选」一致。脚本不下载、也不执行线上代码。完全免费，不需要 API key。

下文的 `<skill_dir>` 指本 `SKILL.md` 所在目录。

## 使用原则

- **不要凭记忆编造开通规则、付款组合或价格**，始终以脚本返回的结果为准。规则会随官网更新。
- 用户没说清目标平台或已有材料时，先用一句话问清楚，再运行脚本。
- 始终加 `--json`，按返回的结构化结果组织回答。
- 参数只能用 `list` 列出的 ID；传错时脚本会以退出码 1 返回可用 ID，按提示改正后重试。

## 命令

```bash
# 按已有材料筛选（核心）
node <skill_dir>/scripts/cli.mjs filter --ai claude --have apple_id,apple_gift,overseas_phone --json

# 用户已在官网自行核对地区与账号资格时，加 --self-checked
node <skill_dir>/scripts/cli.mjs filter --ai claude --have apple_id,apple_gift,overseas_phone --self-checked --json

# 检索站内指南
node <skill_dir>/scripts/cli.mjs search "Apple Pay" --limit 5 --json

# 查看当前可用的平台 ID 和材料 ID
node <skill_dir>/scripts/cli.mjs list --json

# 只要官网复现链接
node <skill_dir>/scripts/cli.mjs filter --ai claude --have apple_id --url-only
```

- `search` 可以直接传用户的原话。返回里 `loose: true` 表示没有完全对上的指南，结果是按关键词找到的相近内容，回答时要说明。
- `--ai` 可省略（比较全部平台）、可多选，逗号分隔或重复传入。
- `--have` 可多选，逗号分隔或重复传入。
- `--refresh` 强制重新拉取线上规则；`--offline` 只用本地缓存。返回里 `cacheStale: true` 表示线上暂时取不到、用的是旧缓存，回答时可以说明规则可能不是最新。
- 报错提示规则版本不支持时，说明本 Skill 需要更新：请用户重新运行 `npx skills add h-yu-u/overseas-ai-guide`，或先用官网筛选。不要自行改脚本绕过。
- 脚本放在 overseas-ai-guide 仓库里运行时会直接读仓库文件，不联网。

## 自然语言 → 参数

**平台（`--ai`）**

| 用户说法 | ID |
| --- | --- |
| Claude / Claude Pro / Claude Code | `claude` |
| ChatGPT / OpenAI / Plus | `gpt` |
| Gemini / Google AI Pro | `gemini` |
| Grok / xAI / X Premium | `grok` |
| Muse / Meta Muse | `muse` |

**已有材料（`--have`）**

| 用户说法 | ID |
| --- | --- |
| 美区 / 港区 / 日区等海外 Apple ID | `apple_id` |
| 海外 Google 账号 | `google_account` |
| Apple Pay | `apple_pay` |
| Google Pay | `google_pay` |
| PayPal | `paypal` |
| 海外 App Store 礼品卡（美区 Apple Gift Card、App Store 充值卡；只能在 Apple Store 买硬件的纯色充值卡不算） | `apple_gift` |
| 海外实体银行卡（汇丰、港卡、美国银行卡等） | `overseas_card` |
| U 卡（Bybit / Bitget / Gate 等加密卡） | `ucard` |
| 国内 Visa / Mastercard（招行、中行等双币卡） | `cn_card` |
| 海外手机号（giffgaff / Tello / Ultra 等） | `overseas_phone` |
| 国内手机号（+86） | `cn_phone` |
| 护照 | `passport` |

> 钱包（`apple_pay` / `google_pay` / `paypal`）本身不是资金来源。用户说「Apple Pay 绑了某张卡」时，要把对应的银行卡类型（`overseas_card` / `ucard` / `cn_card`）一并传进 `--have`；用户没说绑的是什么卡时，先问一句。

## 怎么读结果

`filter --json` 返回：

- `decision`：当前建议先做的一步。`choose` 先选平台；`compare` 多平台逐个核对；`eligibility` 先核对地区与账号资格；`checkout` 材料匹配且已自行核对资格，去看结算页；`verify-route` 材料匹配但路线待核实；`missing` 已核对资格但没有材料齐全的路线；`no-route` 暂无匹配路线。`decisionText` 是对应的中文说明。
- `summary`：一行汇总，和官网结果条一致，如「材料匹配 1 条 · 资格待核对 · 注意 2 条」。有「注意」或「不推荐」时，回答里要提到，不要说成没有风险。
- `regions`：所选平台的官方地区限制，如「Claude 官方支持地区不含中国大陆、香港和澳门」。回答时放在最前面，用户人在这些地区时要直说，不要只说「请自行核对」。
- `matched`：材料齐全的路线（`confirmed` 为已自行核对资格，`pending` 为资格待核对），每条含平台、路线名、费用、已匹配材料、风险说明和指南链接 `guideUrl` / `guides`（按用户勾的付款方式给，最相关的在前）。有 `guideNote` 时，说明站内没有专讲这种付款方式的指南，要照实告诉用户，不要把 `guides` 说成这种付款方式的教程。
- `missing`：仍缺材料的较接近路线，`gaps` 列出每项缺口、对应指南（`guide` 为空表示站内暂无），以及 `bridge`（已有材料可转换补齐的提示）；`risk` 和 `matched` 里的一样，第一句最影响付款决定，让用户去补材料之前先说。
- `notes`：注意事项，按所选材料给出，方案可用但有条件；`risks`：不推荐的做法。
- `webUrl`：官网复现链接，用户可打开核对。

## 怎么回答用户

1. 先说地区限制（`regions`），再给结论：现在能走的路线（`matched`）和它的第一条 `risk`，没有就说最接近的路线。
2. 再列还缺什么（`missing` 里的 `gaps`），附上对应指南链接。
3. 列出关键的 `notes` 和 `risks`，保留脚本原文的限定条件，不要淡化风险。
4. 附上相关指南链接和 `webUrl`。
5. 提醒：材料匹配只核对付款与账号条件，不含地区资格与实时风控，付款前仍需在官方结算页核对。

## 没有 Node 时的降级方案

- 检索指南：直接请求 https://useoverseas.com/search.json
- 让用户打开官网筛选：把参数拼成 `https://useoverseas.com/?ai=<平台>&have=<材料>#finder`，例如 `https://useoverseas.com/?ai=claude&have=apple_id,apple_gift#finder`
- 站点说明：https://useoverseas.com/llms.txt
