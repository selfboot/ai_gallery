// Open /en/algorithms/kruskal or /zh/algorithms/kruskal in playwright-cli with Chrome, then run:
// playwright-cli run-code --filename=scripts/kruskal-canvas-browser-check.js
async page => {
  const zh = new URL(page.url()).pathname.startsWith("/zh/");
  const label = (en, cn) => zh ? cn : en;
  const viewport = page.viewportSize();
  const cdp = await page.context().newCDPSession(page);
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  try {
    await page.setViewportSize({ width: 390, height: 800 });
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => {
      const svg = document.querySelector("article section svg[aria-label][viewBox]");
      return svg && Math.abs(svg.viewBox.baseVal.width - svg.getBoundingClientRect().width) < 2;
    });
    await page.getByRole("button", { name: label("Edit graph", "编辑图"), exact: true }).click();
    const editor = page.locator("#kruskal-editor");
    const canvas = editor.getByRole("group", { name: label("Graph canvas", "画布编辑") });
    const vertex = id => canvas.locator('[data-vertex="' + id + '"]');
    const touch = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    await canvas.scrollIntoViewIfNeeded();
    const a = await vertex("A").boundingBox();
    await touch("touchStart", [{ x: a.x + a.width / 2, y: a.y + a.height / 2 }]);
    await touch("touchEnd", []);
    const before = await vertex("B").boundingBox();
    const x = before.x + before.width / 2;
    const y = before.y + before.height / 2;
    const scroll = await page.evaluate(() => scrollY);

    // A real vertical touch gesture can be taken over by browser scrolling midway through the drag.
    await touch("touchStart", [{ x, y }]);
    for (let i = 1; i <= 8; i++) await touch("touchMove", [{ x: x + i * 2, y: y + i * 8 }]);
    await touch("touchEnd", []);
    const after = await vertex("B").boundingBox();
    check(Math.abs(after.x - before.x - 16) < 2 && Math.abs(after.y - before.y - 64) < 2, "Touch drag was interrupted");
    check(Math.abs(await page.evaluate(() => scrollY) - scroll) < 2, "Page scrolled during drag");
    check(await vertex("A").getAttribute("aria-pressed") === "true" && await editor.getByRole("dialog").count() === 0, "Drag selected a second endpoint");
    const attached = await canvas.evaluate(svg => {
      const b = svg.querySelector('[data-vertex="B"]').transform.baseVal.getItem(0).matrix;
      const edge = svg.querySelector('line[data-edge="A-B"]');
      return Math.abs(edge.x2.baseVal.value - b.e) < 0.01 && Math.abs(edge.y2.baseVal.value - b.f) < 0.01;
    });
    check(attached, "Edge detached from its vertex");
  } finally {
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await cdp.detach();
    if (viewport) await page.setViewportSize(viewport);
  }
}
