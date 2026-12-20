# Gallery 脚本加载对照

针对生产构建的硬导航。使用 Node.js、Playwright 和本机 Chrome。以下操作在仓库根目录执行，测试依赖装在临时目录，项目依赖和锁文件保持原样。

```sh
# 终端一，已有当前版本的生产构建时跳过 build
npm run build
node_modules/.bin/next start -H 127.0.0.1 -p 3000

# 终端二
pw_dir=$(mktemp -d)
npm install --prefix "$pw_dir" playwright
export NODE_PATH="$pw_dir/node_modules"
mkdir -p output/playwright
url=http://127.0.0.1:3000/zh/algorithms/hanoitower

# 真实页面自身的时序，逐个延迟入口文件
WIDTHS=1366 CASES=control,ads,beacon,ga,stats,share node scripts/gallery-load.cjs "$url" > output/playwright/natural-run.jsonl
# 模拟水合期间仍有图片等待完成。对照组也会等待这一资源
GATE_MS=350 WIDTHS=1366,390 node scripts/gallery-load.cjs "$url" > output/playwright/overlap-run.jsonl
# 长延迟。每组默认三轮
GATE_MS=350 DELAY_MS=25000 WIDTHS=1366 CASES=ads node scripts/gallery-load.cjs "$url" > output/playwright/long-run.jsonl
# 目录页的移动广告可进入视口
GATE_MS=350 WIDTHS=767,768 CASES=control,ads node scripts/gallery-load.cjs http://127.0.0.1:3000/zh/games
# 可选，真实下载公开脚本入口。需要联网
RUNS=1 WIDTHS=1366 CASES=probe node scripts/gallery-load.cjs "$url"
```

两个版本分别构建，使用相同的页面、视口、延迟和轮数，输出到不同文件。每次导航创建独立上下文。默认使用 Chrome，也可设置 `CHANNEL=chromium` 选择已安装的 Playwright Chromium。可用 `PW_PROXY` 指定浏览器代理。宽度变化只验证 CSS 断点，不模拟移动设备或 Cloudflare 的浏览器分类。

- `control` 对五个外部脚本返回立即完成的标记代码。其余单项只推迟指定脚本的响应，默认 1,500 ms。只有出现对应请求才能算作一次有效的延迟实验。窄屏广告未进入视口时可以没有广告请求。
- `probe` 通过 Playwright 的 `route.fetch` 下载入口，再返回标记代码。检查 `results` 中的状态、字节数、耗时及错误。失败也会返回标记，标记执行不代表真实下载成功。所有模式均阻止其他跨域请求及统计提交，无法评估广告竞价、子帧、第三方执行开销或真实上报率。
- 每行是一轮结果，单位为毫秒。`inserted` 是 DOM 观察时间，`resources` 给出请求起止及发起类型，`done` 记录标记执行时间。预加载可能早于脚本插入。`loadEnd` 取 Navigation Timing 的 loadEventEnd，`processing` 为 domComplete 减 domInteractive。看 `loadStart` 和 `loadEnd` 可区分等待资源与处理事件。
- `lcp` 是等待所需脚本完成后再观察 300 ms 时的最后一个 LCP 候选，缺失值保留为 null。各组观察窗口长度可能不同。按同一视口和场景汇总中位数，保留超时与失败记录。真实 RUM 的 P75 需另查。不要以 networkidle 代替 load。

## 离线检查广告断点与首屏布局

使用上文的 Playwright 依赖和 Chrome。只需生成 Next.js 生产构建，不需要启动服务器。脚本默认从 .next 加载静态 HTML 和构建资源，可将其他构建目录作为第一个参数传入。每个场景使用独立浏览器上下文，禁用 Service Worker，通过不可用代理阻断联网。AdSense 入口只返回本地标记，其他第三方请求和统计提交全部拦截。

```sh
mkdir -p output/playwright
node scripts/gallery-layout.cjs .next > output/playwright/gallery-layout.jsonl
```

- 汉诺塔在 390px 加载并等待延迟加载器执行，不滚到移动广告位。先扩到 767px，再跨过 768px 并反复切换宽窄，检查只请求一次 SDK 替身、只入队一次。
- 中英文 A* 和 SVG 转 PNG 分别检查 390、767、768、1024、1366、1920px。先暂停本地 JS，首屏绘制后记录控件、正文及网格尺寸，再放行 JS。加载和控件就绪后继续观察 600ms，要求各锚点变化不超过 1px，首屏 CLS 不超过 0.01。之后验证网格编辑与示例转换。
- 每行一项检查，errors 非空时退出码为 1。CLS 按无近期输入的最大位移会话窗口计算。测试仅覆盖本地初始化，不覆盖真实广告填充、用户完整停留期间的 CLS 或移动硬件。
