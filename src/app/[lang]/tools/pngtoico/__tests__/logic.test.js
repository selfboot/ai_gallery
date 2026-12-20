import PizZip from "pizzip";
import { drawFaviconCanvas, pngBlobToIcoBlob } from "../../favicon/logic";
import { convertIcon, iconArchive, svgSource, toggleSize, WEB, WINDOWS } from "../logic";

function read(blob, method = "readAsArrayBuffer") {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader[method](blob);
  });
}

test("keeps one or more unique sizes in ascending order", () => {
  expect(toggleSize([16], 16)).toEqual([16]);
  expect(toggleSize(WEB, 24)).toEqual([16, 24, 32, 48]);
  expect(toggleSize(WEB, 48)).toEqual([16, 32]);
  expect(toggleSize(WINDOWS, 512)).toEqual(WINDOWS);
});

test.each([
  ['<svg width="72pt" height="6pc"/>', "512", "512", "0 0 96 96"],
  ['<svg width="1in" height="36pt"/>', "512", "256", "0 0 96 48"],
  ['<svg viewBox="0 0 8 4"><path d="M0 0"/></svg>', "512", "256", "0 0 8 4"],
  ['<svg width="24" height="48"><rect/></svg>', "256", "512", "0 0 24 48"],
  ['<svg width="100%" height="100%" viewBox="-5 -5 4 8"/>', "256", "512", "-5 -5 4 8"],
])("normalizes a vector viewport for %s", async (source, width, height, box) => {
  const root = new DOMParser().parseFromString(await read(svgSource(source), "readAsText"), "image/svg+xml").documentElement;
  expect(root.getAttribute("width")).toBe(width);
  expect(root.getAttribute("height")).toBe(height);
  expect(root.getAttribute("viewBox")).toBe(box);
});

test("physical lengths resolve to CSS pixels without rounding fractional viewports", async () => {
  const source = await read(svgSource('<svg width="25.4mm" height="1.27cm"/>'), "readAsText");
  const box = new DOMParser().parseFromString(source, "image/svg+xml").documentElement.getAttribute("viewBox");
  const [, , width, height] = box.split(" ").map(Number);
  expect(width).toBeCloseTo(96);
  expect(height).toBeCloseTo(48);
});

test("preserves local SVG use links, including legacy xlink, but never external or missing targets", async () => {
  const source = `<svg xmlns:xlink="http://www.w3.org/1999/xlink" xml:base="https://example.org/a.svg">
    <defs><circle id="dot" r="4"/></defs>
    <use href="#dot" x="7" onload="bad()"/><use xlink:href="#dot" transform="scale(2)"/>
    <use href="https://example.org/b.svg#dot"/><use xlink:href="other.svg#dot"/>
    <use href="#missing"/><use href="data:image/svg+xml,bad"/>
  </svg>`;
  const text = await read(svgSource(source), "readAsText");
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const refs = Array.from(doc.querySelectorAll("use"));
  expect(refs.map((el) => el.getAttribute("href"))).toEqual(["#dot", "#dot"]);
  expect(refs[0].getAttribute("x")).toBe("7");
  expect(refs[1].getAttribute("transform")).toBe("scale(2)");
  expect(text).not.toMatch(/xml:base|example\.org|onload|other\.svg|data:image/);
});

test.each([[100, 1], [1, 100]])("fits %i by %i artwork into every size with at least one pixel", (width, height) => {
  const image = new Image(width, height);
  for (const size of WINDOWS) {
    const canvas = drawFaviconCanvas(image, size, { fitMode: "contain", paddingRatio: 0.3 });
    const [, , , , , x, y, w, h] = canvas.getContext("2d").drawImage.mock.calls[0];
    expect(Math.min(w, h)).toBeGreaterThanOrEqual(1);
    expect(Math.abs(x + w / 2 - size / 2)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(y + h / 2 - size / 2)).toBeLessThanOrEqual(0.5);
  }
});

test("a transparent small frame prevents a misleading successful ICO export", async () => {
  const { createObjectURL, revokeObjectURL } = URL;
  const originalDecode = Image.prototype.decode;
  try {
    URL.createObjectURL = jest.fn(() => "blob:test");
    URL.revokeObjectURL = jest.fn();
    Image.prototype.decode = jest.fn(async function () {
      this.width = this.height = 64;
    });
    const file = { name: "invisible.svg", text: async () => '<svg viewBox="0 0 64 64"/>' };
    await expect(convertIcon(file, { sizes: [16, 256] })).rejects.toMatchObject({ frameSize: 16 });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test");
  } finally {
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    Image.prototype.decode = originalDecode;
  }
});

test("cleans SVG before rasterizing", async () => {
  const svg = '<svg onload="alert(1)"><script>bad()</script><rect width="20" height="20"/></svg>';
  const source = await read(svgSource(svg), "readAsText");
  expect(source).not.toMatch(/onload|script|bad\(/);
  expect(source).toContain("<rect");
});

test.each(["", "not an SVG", "<svg><path/>", "<html/>", "<svg/><svg/>"])("rejects invalid SVG %s", (text) => {
  expect(() => svgSource(text)).toThrow();
});

test("rejects a renamed or unsupported input before decoding it", async () => {
  await expect(convertIcon({ name: "fake.PNG", slice: () => ({ arrayBuffer: async () => new ArrayBuffer(24) }) }, {})).rejects.toThrow("format");
  await expect(convertIcon({ name: "other.jpg" }, {})).rejects.toThrow("format");
});

test("the ICO directory stores correct little-endian offsets and encodes 256 as zero", async () => {
  const entries = WINDOWS.map((size, i) => ({ size, blob: { arrayBuffer: async () => Uint8Array.of(137, 80, i).buffer } }));
  const icon = await pngBlobToIcoBlob(entries);
  expect(icon.type).toBe("image/x-icon");
  const view = new DataView(await read(icon));
  expect(view.getUint16(2, true)).toBe(1);
  expect(view.getUint16(4, true)).toBe(WINDOWS.length);
  WINDOWS.forEach((size, i) => {
    const pos = 6 + 16 * i;
    expect(view.getUint8(pos)).toBe(size % 256);
    expect(view.getUint8(pos + 1)).toBe(size % 256);
    expect(view.getUint16(pos + 6, true)).toBe(32);
    expect(view.getUint32(pos + 8, true)).toBe(3);
    const offset = view.getUint32(pos + 12, true);
    expect(offset).toBe(6 + 16 * WINDOWS.length + 3 * i);
    expect(view.getUint8(offset + 2)).toBe(i);
  });
});

test("ZIP keeps both files with identical base names", async () => {
  const files = ["logo.png", "logo.svg"].map((name, i) => ({
    file: { name }, icon: { arrayBuffer: async () => Uint8Array.of(i).buffer },
  }));
  const result = new PizZip(await read(await iconArchive(files)));
  expect(Object.keys(result.files)).toEqual(["logo.ico", "logo (2).ico"]);
  expect(result.file("logo (2).ico").asUint8Array()[0]).toBe(1);
});
