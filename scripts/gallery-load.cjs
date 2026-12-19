// Run against a production build. See gallery-load.md for examples.
const { chromium } = require("playwright");
const { setTimeout: sleep } = require("node:timers/promises");

const target = new URL(process.argv[2] || "http://127.0.0.1:3000/zh/algorithms/hanoitower");
const sources = {
  ads: "pagead2.googlesyndication.com/pagead/js/adsbygoogle.js",
  beacon: "static.cloudflareinsights.com/beacon.min.js",
  ga: "www.googletagmanager.com/gtag/js",
  stats: "analytics.selfboot.cn/stats.js",
  share: "static.addtoany.com/menu/page.js",
};
const cases = (process.env.CASES || "control,ads,beacon,ga,stats,share").split(",");
const delay = Number(process.env.DELAY_MS || 1500);
const gate = Number(process.env.GATE_MS || 0);
const runs = Number(process.env.RUNS || 3);
const widths = (process.env.WIDTHS || "1366,390").split(",").map(Number);
const key = url => Object.keys(sources).find(k => url.host + url.pathname === sources[k]);
const valid = ["control", "probe", ...Object.keys(sources)];
if (cases.some(c => !valid.includes(c))) throw Error("CASES must be a subset of " + valid);

async function measure(browser, width, scenario, run) {
  const context = await browser.newContext({
    viewport: { width, height: 844 }, serviceWorkers: "block",
  });
  const page = await context.newPage();
  const results = [];
  const blocked = new Set();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await context.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === "/__load_gate.gif") {
      await sleep(gate);
      return route.fulfill({ status: 204 });
    }
    const name = key(url);
    if (name && req.method() === "GET") {
      const result = { name };
      results.push(result);
      if (scenario === name) await sleep(delay);
      // Probe downloads only the entry files. Never run ads or emit analytics.
      if (scenario === "probe") {
        const start = Date.now();
        try {
          const res = await route.fetch({ maxRedirects: 0, timeout: 40000 });
          result.status = res.status();
          result.bytes = (await res.body()).length;
          await res.dispose();
        } catch (e) {
          result.error = e.message.split("\n")[0];
        }
        result.elapsed = Date.now() - start;
      }
      return route.fulfill({
        contentType: "application/javascript", headers: { "Access-Control-Allow-Origin": "*" },
        body: `window.__probe.done.${name} = Math.round(performance.now());` +
          (name === "share" ? "window.a2a = {init_all(){}}" : ""),
      });
    }
    if (url.origin === target.origin && req.method() === "GET" && !url.pathname.startsWith("/cdn-cgi/rum")) {
      return route.continue();
    }
    blocked.add(url.host);
    return route.abort();
  });
  await page.addInitScript(ms => {
    window.__probe = { done: {}, inserted: [], lcp: null };
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node.tagName === "SCRIPT" && node.src) {
          window.__probe.inserted.push({ url: node.src, at: Math.round(performance.now()) });
        }
      }
    }).observe(document, { subtree: true, childList: true });
    new PerformanceObserver(list => {
      const entry = list.getEntries().at(-1);
      window.__probe.lcp = Math.round(entry.startTime);
      window.__probe.element = entry.element?.tagName;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    // Optional independent subresource keeps load pending through hydration.
    if (ms) document.addEventListener("DOMContentLoaded", () => {
      window.__gate = new Image();
      window.__gate.src = "/__load_gate.gif";
    }, { once: true });
  }, gate);
  try {
    const res = await page.goto(target.href, { waitUntil: "load", timeout: 90000 + delay + gate });
    if (!res.ok()) throw Error("HTTP " + res.status());
    // Include late lazy scripts in the observation window, independently of load.
    await page.waitForFunction(desktop => {
      const done = window.__probe.done;
      const mobileSlot = document.querySelector("[data-mobile-ad] ins");
      return done.beacon && done.ga && done.stats && (!(desktop || mobileSlot) || done.ads) &&
        (!document.querySelector(".a2a_kit") || done.share);
    }, width >= 768, { timeout: scenario === "probe" ? 45000 : delay + 5000 });
    await sleep(300);
    const metrics = await page.evaluate(() => {
      const [nav] = performance.getEntriesByType("navigation");
      const round = Math.round;
      return {
        dcl: round(nav.domContentLoadedEventEnd), domComplete: round(nav.domComplete),
        processing: round(nav.domComplete - nav.domInteractive),
        loadStart: round(nav.loadEventStart), loadEnd: round(nav.loadEventEnd),
        fcp: round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime),
        ...window.__probe,
        scripts: [...document.scripts].filter(s => s.src).map(s => s.src),
        resources: performance.getEntriesByType("resource").map(r => ({
          url: r.name, via: r.initiatorType, start: round(r.startTime), end: round(r.responseEnd),
        })),
      };
    });
    metrics.scripts = metrics.scripts.map(src => key(new URL(src))).filter(Boolean);
    metrics.inserted = metrics.inserted.flatMap(({ url, at }) => {
      const name = key(new URL(url));
      return name ? [{ name, at }] : [];
    });
    metrics.resources = metrics.resources.flatMap(({ url, ...timing }) => {
      const name = key(new URL(url));
      return name ? [{ name, ...timing }] : [];
    });
    return { ...metrics, results, blocked: [...blocked], errors };
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({
    channel: process.env.CHANNEL || "chrome",
    proxy: process.env.PW_PROXY ? { server: process.env.PW_PROXY } : undefined,
  });
  try {
    for (const width of widths) {
      for (let run = 1; run <= runs; run++) {
        for (const scenario of cases) {
          const info = { url: target.origin + target.pathname, browser: browser.version(), width, run, scenario, gate, delay };
          try {
            console.log(JSON.stringify({ ...info, ...await measure(browser, width, scenario, run) }));
          } catch (e) {
            console.log(JSON.stringify({ ...info, error: e.message }));
            process.exitCode = 1;
          }
        }
      }
    }
  } finally {
    await browser.close();
  }
})();
