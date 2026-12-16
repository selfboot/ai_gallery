# Gallery 索引和 403 排查

从仓库根目录运行。两个脚本均只读。请将含有路径、时间和 Ray ID 的报告保存在仓库外。

## 区分线上响应与 Google 实际抓取

```sh
# 本地构建后，检查站点地图、规范网址、初始正文和站内链接
npm run build
node scripts/seo/check-indexing.mjs --built
node scripts/seo/audit.mjs --html-dir .next/server/app --strict

# 线上 GET。省略路径时串行检查全部 sitemap 页面
node scripts/seo/check-indexing.mjs
node scripts/seo/check-indexing.mjs /zh/blog/mazegame /en/blog/minesweeper2 /algorithms/skiplist
node scripts/seo/check-indexing.mjs --bot-ua /zh/blog/mazegame /en/blog/minesweeper2 /algorithms/skiplist

# 不访问网络的回归测试
node --test scripts/seo/*.test.mjs
```

本地模式还会检查标题重复、缺少主标题或正文，以及无法从英文或中文入口沿 HTML 链接找到的页面。入口取 /en/games 和 /zh/games，繁体页面从中文入口查找。检查会忽略脚本、隐藏元素、语言切换备用链接和 nofollow 链接，不执行浏览器脚本，也不评估正文质量。某组页面即使互相链接，也必须能从入口到达。

统计收录率时，先在 Search Console 的「网页索引」中选择「所有已提交网页」。以同一天同一筛选下的已收录与未收录之和为分母，另记报告更新日期。对照「已发现」和「已抓取」的示例，按语言和目录分组，单独复查软 404、403 和 Google 选择的规范网址。切勿用当前构建的页面数替代历史报告分母。

线上检查读取 robots.txt 声明和全站禁抓指令、两个语言子地图、HTTP 状态、跳转、页面主体、canonical 以及 noindex。解析针对本项目生成的格式。跟随站内跳转，sitemap 里的跳转地址会报错。传入路径时输出每一跳的状态、Cloudflare Ray ID、挑战标头、CDN 和 OpenNext 缓存信息。仅修改 User-Agent 无法模拟 Google 的来源 IP。Google 的实时检查也可能与日常 Googlebot 抓取结果不同。

## 对照 Cloudflare 与 Search Console

```sh
# 已登录且有查询权限的 Wrangler，默认最近 24 小时
node scripts/seo/googlebot.mjs --wrangler

# 改策略前记录时间。等有新抓取后，用同一时间复查受影响的具体页面
changed_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)
node scripts/seo/googlebot.mjs --wrangler --since "$changed_at" --path /zh/blog/mazegame
```

也可使用有 Zone Read 和分析数据读取权限的 CLOUDFLARE_API_TOKEN 环境变量并省略 `--wrangler`。不要把凭据写在命令、脚本或提交中。使用环境代理的 Node 24 可在 `node` 后加 `--use-env-proxy`。

脚本只查 gallery.selfboot.cn，最多回看七天。按 Googlebot User-Agent 筛选后，用 [Google 公布的爬虫 IP 范围](https://developers.google.com/crawling/docs/crawlers-fetchers/verify-google-requests)复核来源。历史查询使用当前网段。Cloudflare 的请求统计和[安全事件](https://developers.cloudflare.com/waf/analytics/security-events/)可能被采样。两组数值独立，不能相加。

- `statuses` 汇总 HTTP 状态。`blocks` 列出安全事件中的 403、时间、路径、来源、规则和 Ray ID。
- 退出码 1 表示有异常。退出码 2 表示查询、输入或数据有问题，包括没有观察到 Googlebot 200。查询退出码 0 仅表示该范围内有成功抓取且未观察到 403。
- 在 Search Console 的「网页索引」中查看 403 示例。打开「网址检查」的 Google 索引结果，按最后抓取时间和路径对照事件。Cloudflare 使用 UTC，北京时间需加 8 小时。记录来源为 `firewallManaged`、动作为 `block`、边缘状态 403 且源站状态 0 时，优先处理命中的边缘规则。
- 仅有 Cloudflare 响应头不能证明是 WAF 拦截。[挑战响应](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/detect-response/)有 `cf-mitigated: challenge`。源站返回 403 时再查 Worker、Next.js 代理和路由权限。腾讯 COS 图片和 Gallery HTML 是独立请求，分开核对。

## 修复训练爬虫策略误拦截

事件名为 `Block AI training crawlers on ad pages` 时，Cloudflare 的 Training 策略会覆盖同时承担搜索和训练用途的爬虫。即使 Search 允许，页面仍可能在进入应用前被拦截。

1. 在 Cloudflare 选择 selfboot.cn，打开「安全性 → 设置 → AI 爬网程序和代理访问策略」。记录 Search、Training、Agent 和偏好同步的原值。这是区域级设置，会影响其他子域。
2. 确认区域影响可接受后，将 Training 从「在有广告的页面上阻止」改成「禁止」（Disallow），保留其余设置，保存并重新打开确认。注意区分「禁止」与「阻止」（Block）。不要按 User-Agent 放行或关闭整个 WAF。
3. 按 [Cloudflare 策略说明](https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/)，开启 Bot Preference Sync 时，Disallow 会排除搜索和训练混用爬虫，并在边缘阻止纯训练爬虫。同步关闭时，不要假定 Cloudflare 会自动写入 robots.txt 或继续拦截纯训练爬虫。同步会影响整个区域的 [robots.txt](https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/)，需单独评估。
4. 对照修改前后的 robots.txt、真实 Googlebot 记录和受影响网址的实时测试。确认原有 403 页面已出现新的正常抓取后，再到 [Search Console](https://search.google.com/search-console/index?resource_id=sc-domain%3Agallery.selfboot.cn) 对该原因启动「验证修复」。如影响其他子域，恢复记录的 Training 原值并复查。

部署应用时，sitemap 和 RSS 由构建脚本再生成。不要手改 public 下生成的 XML，或从 sitemap 移除正常页面来隐藏 403。
