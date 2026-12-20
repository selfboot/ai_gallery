// Run against a production build. See gallery-load.md. Never pass requests through.
const assert = require("node:assert/strict");
const path = require("node:path");
const { setTimeout: sleep } = require("node:timers/promises");
const { chromium } = require("playwright");

const build = path.resolve(process.argv[2] || ".next");
const origin = "https://gallery.invalid";
const sdk = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js";

async function measure(browser, route, width) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: "block" });
  const page = await context.newPage();
  const errors = [];
  const result = { route, width, errors };
  const scripts = Promise.withResolvers();
  let ads = 0;
  page.setDefaultTimeout(6000);
  page.on("pageerror", error => errors.push(error.message));
  await context.route("**/*", async handler => {
    const req = handler.request();
    const url = new URL(req.url());
    if (req.method() !== "GET") return handler.abort();
    if (url.origin === origin && url.pathname === route && req.resourceType() === "document") {
      return handler.fulfill({ path: path.join(build, "server/app", route + ".html") });
    }
    if (url.origin === origin && url.pathname.startsWith("/_next/static/")) {
      const file = decodeURIComponent(url.pathname.slice("/_next/".length));
      if (file.includes("..")) return handler.abort();
      if (req.resourceType() === "script") await scripts.promise;
      return handler.fulfill({ path: path.join(build, file) });
    }
    if (url.origin + url.pathname === sdk) {
      ads++;
      return handler.fulfill({
        contentType: "application/javascript",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: "window.mockAdReady = true;",
      });
    }
    return handler.abort();
  });

  await page.addInitScript(() => {
    window.adsbygoogle = [];
    window.shifts = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.shifts.push({ time: entry.startTime, value: entry.value });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });

  const positions = () => page.evaluate(() => {
    const top = selector => document.querySelector(selector)?.getBoundingClientRect().top ?? null;
    return {
      article: top(".markdown-body"),
      controls: top('[data-testid="find-path-button"], textarea'),
      gridHeight: document.querySelector('[data-testid="grid"]')?.getBoundingClientRect().height,
    };
  });

  try {
    await page.goto(origin + route, { waitUntil: "commit" });
    if (route.endsWith("hanoitower")) {
      scripts.resolve();
      await page.waitForSelector("#check-device-and-load-ads", { state: "attached" });
      await page.waitForLoadState("load");
      assert.equal(ads, 0);
      assert.equal(await page.evaluate(() => window.adsbygoogle.length), 0);
      for (const size of [767, 768, 1366, 390, 1366]) {
        await page.setViewportSize({ width: size, height: 844 });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        if (size === 767) assert.equal(ads, 0);
        if (size === 768) result.atBreakpoint = ads;
      }
      await page.waitForFunction(() => window.adsbygoogle.length > 0);
      await sleep(200);
      result.ads = ads;
      result.pushes = await page.evaluate(() => window.adsbygoogle.length);
      assert.equal(result.atBreakpoint, 1, "SDK missing at desktop breakpoint");
      assert.equal(ads, 1);
      assert.equal(result.pushes, 1);
      assert.equal(await page.evaluate(() => window.mockAdReady), true);
    } else {
      await page.waitForSelector(".markdown-body");
      await page.waitForFunction(() => performance.getEntriesByName("first-contentful-paint").length > 0);
      result.before = await positions();
      scripts.resolve();
      await page.waitForLoadState("load");
      const astar = route.endsWith("astar");
      await page.waitForSelector(astar ? '[data-testid="cell-0-0"]' : "textarea");
      await sleep(600);
      result.after = await positions();
      result.cls = await page.evaluate(() => {
        let max = 0, sum = 0, start = 0, last = 0;
        for (const { time, value } of window.shifts) {
          if (!sum || time - last >= 1000 || time - start >= 5000) {
            start = time;
            sum = 0;
          }
          last = time;
          sum += value;
          max = Math.max(max, sum);
        }
        return max;
      });
      assert.ok(result.cls <= 0.01, "Unexpected layout shift during hydration");
      const anchors = astar ? ["article", "controls", "gridHeight"] : ["article", "controls"];
      for (const key of anchors) {
        assert.ok(Number.isFinite(result.before[key]) && Math.abs(result.before[key] - result.after[key]) <= 1,
          key + " missing or moved during hydration");
      }
      if (astar) {
        await page.getByTestId("reset-grid-button").click();
        await page.getByTestId("cell-0-0").click();
        assert.match(await page.getByTestId("cell-0-0").getAttribute("class"), /bg-gray-200/);
      } else {
        await page.getByRole("button", { name: /Load Example|加载示例/ }).click();
        await page.getByRole("button", { name: /Convert SVG|转换 SVG/ }).click();
        await page.waitForFunction(() => document.querySelector('img[alt="Converted result"]')?.naturalWidth === 1200);
      }
    }
  } catch (error) {
    errors.push(error.message);
  } finally {
    scripts.resolve();
    await context.close();
  }
  console.log(JSON.stringify(result));
  if (errors.length) process.exitCode = 1;
}

(async () => {
  const browser = await chromium.launch({
    channel: process.env.CHANNEL || "chrome",
    proxy: { server: "http://127.0.0.1:1" },
    args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--disable-background-networking"],
  });
  try {
    await measure(browser, "/zh/algorithms/hanoitower", 390);
    for (const lang of ["zh", "en"]) {
      for (const width of [390, 767, 768, 1024, 1366, 1920]) {
        await measure(browser, "/" + lang + "/algorithms/astar", width);
        await measure(browser, "/" + lang + "/tools/svgpng", width);
      }
    }
  } finally {
    await browser.close();
  }
})();
