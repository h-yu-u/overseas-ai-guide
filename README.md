# 海外 AI 注册攻略

[打开 useoverseas.com](https://useoverseas.com/) · [按材料筛选](https://useoverseas.com/#finder) · [搜索报错](https://useoverseas.com/#lookup) · [提交纠错](https://github.com/h-yu-u/overseas-ai-guide/issues/new?template=correction.yml)

面向中文用户的海外 AI 注册、订阅与报错指南。先核对平台的地区和账号要求，再判断手头材料是否匹配，避免为不适用的方案提前付款。

- **按材料查缺口**　例如[只选 Claude](https://useoverseas.com/?ai=claude#finder)查看各方案缺什么。资格由读者自行核对，风险项单独展示。
- **按报错查原因**　在首页搜索 `insufficient_quota` 或“收不到码”，可跨板块查找相关文章。
- **按板块浏览**　[Claude](https://useoverseas.com/claude/) · [GPT](https://useoverseas.com/gpt/) · [Gemini](https://useoverseas.com/gemini/) · [Grok](https://useoverseas.com/grok/) · [Muse](https://useoverseas.com/muse/) · [U卡](https://useoverseas.com/u-card/) · [礼品卡](https://useoverseas.com/gift-card/) · [手机卡](https://useoverseas.com/sim-card/)

筛选和搜索在浏览器内完成。选中的平台和材料类型会写入地址，分享前可点“清空重选”。搜索词和资格确认不写入网址。请勿在搜索框或公开 Issue 中输入密码、验证码、证件或完整账号信息。

## 如何核对

本站整理公开信息，未亲自下单实测，不提供代充。产品条款以官方页面为准，价格以结账页为准。保留失效案例和来源利益关系，社区反馈不能用来推断普遍成功率。已整理的部分规则见[核对台账](docs/claim-ledger.csv)，查证方法见[研究手册](docs/RESEARCH.md)。

## 本地预览与更新

静态文件已提交，预览无需安装项目依赖。在仓库根目录运行以下命令，访问 http://127.0.0.1:8000/ 。

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

- 首页 `index.html` 是板块及文章正文的编辑入口。保留已有文章的 `id` 和 `data-post`，确保旧链接有效。
- `finder.mjs` 保存匹配规则、风险项和搜索逻辑。`docs/claim-ledger.csv` 中的规则按帖子编号显示在核对记录里。
- 修改文章或台账后，使用 Node.js 22 运行同步脚本，连同生成的板块页、文章页、404 页和站点地图一起提交。推送和 PR 会由 GitHub Actions 运行同步检查与测试。不要直接修改派生页面或 `data-generated` 区块。

```bash
node scripts/sync.mjs
node scripts/sync.mjs --check
node --test tests/guide.test.mjs
```

详情见[贡献指南](CONTRIBUTING.md)、[维护清单](docs/维护清单.md)与[部署说明](DEPLOY.md)。

## 授权

© 2026 h-yu-u。站点代码（含 HTML 模板、CSS、JavaScript、同步脚本和测试）采用 [MIT](LICENSE)。站内原创文章及板块原创文字采用 [CC BY 4.0](LICENSE-CONTENT.txt)，包括嵌入 HTML 的原文。转载请署名、链接原文和许可，并注明所作修改。

署名示例：[海外 AI 注册攻略](https://useoverseas.com/) · h-yu-u · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。转载具体文章时请链接该文章。第三方引用、商标、截图及外链内容依各自权利人的授权使用。
