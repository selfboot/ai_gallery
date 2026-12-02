// With the gallery running locally:
// npx @playwright/cli open http://localhost:3000/en/algorithms/huffman
// npx @playwright/cli run-code --filename=scripts/huffman-browser-check.js
// The same checks run on the /zh/ page.
async page => {
  const response = await page.reload({ waitUntil: "load" });
  if (!response?.ok()) throw new Error("The Huffman page did not load: " + response?.status());
  const zh = new URL(page.url()).pathname.startsWith("/zh/");
  const label = (en, cn) => zh ? cn : en;
  const lab = page.locator('section[aria-labelledby="huffman-lab"]');
  const chart = lab.locator('svg[role="img"]');
  const button = name => lab.getByRole("button", { name, exact: true });
  const next = button(label("Next step", "下一步"));
  const finish = button(label("Jump to the end", "跳到结果"));
  const decode = button(label("Decode bit by bit", "逐位解码"));
  const output = lab.getByRole("textbox", { name: label("Decoded text", "已解码文本") });
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const guide = page.locator('picture:has(img[src*="/huffman/"])');
  const guideImages = await guide.evaluate(async picture => {
    const urls = [picture.querySelector("img").src, picture.querySelector("source").srcset];
    return Promise.all(urls.map(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image.naturalWidth;
    }));
  });
  check(guideImages.every(width => width > 0), "The guide poster or animation did not load");
  const build = async text => {
    await lab.getByLabel(label("Source text", "输入文本"), { exact: true }).fill(text);
    await button(label("Build tree", "构建树")).click();
  };
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  check(await lab.evaluate(el => Math.abs(el.previousElementSibling.getBoundingClientRect().width - el.clientWidth) <= 1),
    "The subtitle wraps before the edge of the visualizer");
  await build("A".repeat(9) + "BCDEFGHIJKLMNOP");
  await finish.click();
  await button(label("Trace A, code 0", "查看 A 的编码路径 0")).click();
  const covered = await chart.evaluate(svg => {
    // In this tree leaf A is node 0 and its parent is the root, node 30.
    const edge = svg.querySelector('[data-child-id="0"] path');
    const others = [...svg.querySelectorAll('[data-node-id]:not([data-node-id="0"]):not([data-node-id="30"]) rect')]
      .map(rect => ({ rect, inverse: rect.getScreenCTM().inverse() }));
    const matrix = edge.getScreenCTM();
    for (let distance = 0; distance <= edge.getTotalLength(); distance++) {
      const point = edge.getPointAtLength(distance).matrixTransform(matrix);
      if (others.some(({ rect, inverse }) => rect.isPointInFill(point.matrixTransform(inverse)))) return true;
    }
    return false;
  });
  check(!covered, "Another node covers the root-to-A branch");

  await build("BANANA");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await next.click();
  await chart.evaluate(svg => Promise.all(svg.getAnimations({ subtree: true }).map(animation => animation.finished)));
  const error = await next.evaluate(async control => {
    const svg = control.closest("section").querySelector('svg[role="img"]');
    control.click();
    let maxGap = 0;
    const start = performance.now();
    do {
      await new Promise(resolve => requestAnimationFrame(resolve));
      const edge = svg.querySelector('[data-child-id="0"] path');
      const parent = svg.querySelector('[data-node-id="3"] rect').getBoundingClientRect();
      const child = svg.querySelector('[data-node-id="0"] rect').getBoundingClientRect();
      const matrix = edge.getScreenCTM();
      const from = edge.getPointAtLength(0).matrixTransform(matrix);
      const to = edge.getPointAtLength(edge.getTotalLength()).matrixTransform(matrix);
      maxGap = Math.max(maxGap, Math.abs(from.y - parent.bottom), Math.abs(to.y - child.top));
    } while (performance.now() - start < 320);
    return maxGap;
  });
  check(error < 2, `An animated edge detached by ${error}px`);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await finish.click();
  await decode.click();
  for (let i = 0; i < 3; i++) await next.click();
  await button(label("Trace B, code 10", "查看 B 的编码路径 10")).click();
  const counter = lab.getByRole("status").locator("p").first();
  check((await counter.innerText()).endsWith("3 / 9") && await output.inputValue() === "BA", "Inspecting B reset the decoder");
  await next.click();
  check((await counter.innerText()).endsWith("4 / 9"), "Decoding did not resume at bit four");

  await page.setViewportSize({ width: 320, height: 740 });
  await build("ABCDEFGHIJKLMNOP");
  // Equal weights take consecutive pairs of node IDs throughout these 15 merges.
  for (let frame = 0; frame < 30; frame++) {
    if (frame) await next.click();
    const bothVisible = await chart.evaluate((svg, left) => {
      const viewport = svg.parentElement.getBoundingClientRect();
      return [left, left + 1].every(id => {
        const rect = svg.querySelector(`[data-node-id="${id}"] rect`).getBoundingClientRect();
        return rect.left >= viewport.left - 1 && rect.right <= viewport.right + 1;
      });
    }, 2 * Math.floor(frame / 2));
    check(bothVisible, `A merge operand is offscreen at step ${frame + 1}`);
  }
  await button(label("Show full tree", "查看整棵树")).click();
  check(await chart.locator("[data-node-id]").count() === 31, "Full tree is missing nodes");
  await button(label("Show current merge", "查看本轮合并")).click();
  check(await chart.locator("[data-node-id]").count() === 3, "Current merge should have three nodes");
  await page.setViewportSize({ width: 1440, height: 850 });
  await button(label("Show full tree", "查看整棵树")).waitFor({ state: "hidden" });
  check(await chart.locator("[data-node-id]").count() === 31, "The tree did not expand after resizing");
  await page.setViewportSize({ width: 320, height: 740 });
  await button(label("Show full tree", "查看整棵树")).waitFor();

  const text = Array(128).fill("A").join("\n");
  await build(text);
  await finish.click();
  await decode.click();
  const toolbar = lab.getByRole("group", { name: label("Animation controls", "动画控制") });
  const toolbarOffset = () => toolbar.evaluate(el => el.getBoundingClientRect().top - el.closest("section").getBoundingClientRect().top);
  const before = await toolbarOffset();
  await finish.click();
  check(await output.inputValue() === text, "Multiline output changed");
  check(await output.evaluate(el => el.scrollHeight > el.clientHeight && el.scrollHeight - el.clientHeight - el.scrollTop < 2), "Latest line is offscreen");
  check(Math.abs(await toolbarOffset() - before) <= 24, "Decoded lines displaced the toolbar");

  await build("BANANA");
  const encode = button(label("Encode text", "逐字编码"));
  await encode.click();
  const written = lab.getByRole("region", { name: label("Written bits", "已写入比特"), exact: true });
  await next.click();
  check(await written.textContent() === "10", "The first B must write 10");
  await next.click();
  check(await written.textContent() === "100", "The next A must append 0");
  await lab.getByRole("slider").press("End");
  check(await written.textContent() === "100110110", "Scrubbing to the end lost bits");
  const stats = lab.getByRole("region", { name: label("Whole-text compression", "全文压缩对比") });
  check((await stats.textContent()).includes("1.33:1"), "Incorrect fixed-width ratio");
  await button(label("UTF-8 text", "UTF-8 原文")).click();
  check((await stats.textContent()).includes("81.25%"), "Incorrect UTF-8 saving");

  const preset = lab.getByRole("combobox", { name: label("Example", "示例"), exact: true });
  await stats.locator("summary").click();
  const choices = stats.getByRole("group", { name: label("Compression ratios for equal-length passages", "等长段落的压缩比") }).getByRole("button");
  await choices.first().waitFor();
  check(await preset.inputValue() === "banana", "Opening the comparison replaced the current text");
  await button(label("Fixed width", "定长编码")).click();
  check((await choices.nth(1).innerText()).includes(zh ? "2.23:1" : "2.19:1"), "Wrong ratio for the repeated passage");
  await choices.nth(1).click();
  check(await preset.inputValue() === (zh ? "drumPulse" : "choirHum"), "The comparison button did not load its passage");
  check((await stats.textContent()).includes(zh ? "55.08%" : "54.36%"), "Wrong saving for the repeated passage");
  const viewportHeight = await chart.evaluate(svg => svg.parentElement.clientHeight);
  const passage = await lab.getByRole("textbox", { name: label("Source text", "输入文本") }).inputValue();
  const firstFrequent = Array.from(passage).indexOf(zh ? "咚" : "m");
  for (let i = 0; i < firstFrequent; i++) await next.click();
  check(await chart.locator("[data-node-id]").count() === 2, "A one-bit code must connect the root directly to its leaf");
  check(await chart.evaluate((svg, reserved) => {
    const el = svg.parentElement;
    return el.clientHeight === reserved && el.scrollHeight <= el.clientHeight + 1 && el.scrollTop === 0;
  }, viewportHeight), "The short path left an empty scrollable canvas or moved the controls");
  await button(label("UTF-8 text", "UTF-8 原文")).click();
  check((await choices.nth(1).innerText()).includes(zh ? "8.9:1" : "3.51:1"), "The comparison kept its previous baseline");
  for (const id of ["train", "garden", "radio", "ferry", "teahouse", "lanterns", "drumMix", "drumPulse", "choirScale", "choirHum"]) {
    await preset.selectOption(id);
    const source = await lab.getByRole("textbox", { name: label("Source text", "输入文本") }).inputValue();
    check(Array.from(source).length > 64, "Missing long example: " + id);
    await encode.click();
    await finish.click();
    const bits = await written.textContent();
    check(await written.evaluate(el => el.scrollWidth > el.clientWidth && el.scrollWidth - el.clientWidth - el.scrollLeft < 2),
      "The end of the bit stream is offscreen: " + id);
    const utf8 = await page.evaluate(value => new TextEncoder().encode(value).length * 8, source);
    check((await stats.textContent()).includes(String(utf8)), "Incorrect UTF-8 size: " + id);
    check((await stats.textContent()).includes(String(bits.length)), "Incorrect Huffman size: " + id);
    await decode.click();
    await finish.click();
    check(await output.inputValue() === source, "Long example did not round-trip: " + id);
  }
  return "Passed tree geometry, playback, long bilingual examples, encoding, compression and mobile checks";
}
