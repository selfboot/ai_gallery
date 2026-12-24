import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FONT_URL, hasOverflow, layout, pdfName, prepareSvg } from "../logic";

const svg = (content, attrs = 'viewBox="0 0 480 120"') =>
  '<svg xmlns="http://www.w3.org/2000/svg" ' + attrs + '>' + content + '</svg>';

test("default font exists under the site's public files route", () => {
  expect(FONT_URL.startsWith("/files/")).toBe(true);
  expect(readFileSync(join("public", FONT_URL)).toString("ascii", 0, 4)).toBe("wOFF");
});

test.each(["group", "labels", "flow"])("keeps alignment, text, paths and corners in %s", name => {
  const result = prepareSvg(readFileSync(join(__dirname, name + ".svg"), "utf8"));
  expect(result.source).toContain('text-anchor="middle"');
  expect(result.source).toContain('rx="10"');
  expect(result.source).toContain("<path");
  expect(result.chars).toContain("审核通过");
  expect(result.warnings).toEqual([]);
  expect(layout(result)).toEqual({ size: [360, 90], x: 0, y: 0, scale: 1 });
});

test("uses physical units, viewBox fallback and fractional lengths", () => {
  const item = prepareSvg(svg("<rect/>", 'width="25.4mm" height="36pt"'));
  expect(item.width).toBeCloseTo(96);
  expect(layout(item).size[1]).toBeCloseTo(36);
  const second = prepareSvg(svg("<rect/>", 'width="80.5" viewBox="0 0 2 1"'));
  expect(second.height).toBeCloseTo(40.25);
  expect(prepareSvg(svg("<circle/>")).width).toBe(480);
});

test("fits landscape and portrait pages proportionally, respecting padding", () => {
  const wide = layout({ width: 480, height: 120 }, "a4", 10);
  expect(wide.size[0]).toBeCloseTo(841.89);
  expect(wide.x).toBeCloseTo(10 * 72 / 25.4);
  expect(wide.y * 2 + wide.scale * 90).toBeCloseTo(wide.size[1]);
  expect(layout({ width: 100, height: 240 }, "letter").size).toEqual([612, 792]);
});

test("inline canvas dimensions take precedence and nested positions still apply", () => {
  const drawing = prepareSvg(svg('<svg x="10" y="5"><path d="M0 0H20"/></svg>',
    'width="160" height="70" style="width:320px;height:140px;color:red" x="100" y="15" viewBox="0 0 160 70"'));
  expect(layout(drawing).size).toEqual([240, 105]);
  expect(drawing.source).toContain('x="10"');
  expect(drawing.source).not.toContain('x="100"');
  expect(drawing.source).toContain("color");
  expect(prepareSvg(svg('<path d="M0 0H20"/>', 'width="100%" viewBox="0 0 44 22"')).width).toBe(44);
});

test("removing font imports preserves the local styling of chart labels", () => {
  const drawing = prepareSvg(svg('<style>@import url(font.css); @font-face{font-family:X;src:url(font.ttf)}' +
    '.label{fill:red;text-anchor:middle}</style><text class="label">订单审核</text>'));
  expect(drawing.source).not.toMatch(/font\.css|font\.ttf/);
  expect(drawing.source).toContain(".label{fill:red;text-anchor:middle}");
  expect(drawing.warnings).toContain("removed");
});

test("keeps local use references and removes active content and linked styles", () => {
  const result = prepareSvg(svg('<defs><path id="p" d="M0 0H10"/></defs><use href="#p"/><script>alert(1)</script>' +
    '<style>@import "https://example.com";</style><rect onclick="doIt()" fill="url(https://example.com)"/>'));
  expect(result.source).toContain('href="#p"');
  expect(result.source).not.toMatch(/script|onclick|example\.com/);
  expect(result.warnings).toContain("removed");
});

test.each([
  ["<svg><rect></svg>", "invalid"],
  [svg("<rect/>", ""), "size"],
  [svg("<circle/>", 'viewBox="0 0 160 70" width="0" height="20"'), "size"],
  [svg("<circle/>", 'viewBox="0 0 -160 70" width="160" height="70"'), "size"],
  [svg('<path d=" "/>'), "invalid"],
  [svg('<image href="https://example.com/photo.png"/>'), "external"],
  [svg("<foreignObject/>"), "foreign"],
  [svg("<title>empty</title>"), "invalid"],
  [svg("<defs><path id='p'/></defs><text>  </text>"), "invalid"],
])("rejects unusable drawings %s", (source, reason) => {
  expect(() => prepareSvg(source)).toThrow(reason);
});

test("disambiguates names in a batch before ZIP export", () => {
  const used = new Set();
  expect(["a.svg", "a (2).SVG", "A.svg"].map(n => pdfName(n, used))).toEqual(["a.pdf", "a (2).pdf", "A (3).pdf"]);
});

test("warns about text running off the right edge, including inherited alignment regressions", () => {
  const run = { str: "审核通过后归档", width: 126, transform: [18, 0, 0, 18, 218, 40] };
  expect(hasOverflow([run], 360, 90)).toBe(false);
  expect(hasOverflow([{ ...run, transform: [18, 0, 0, 18, 281, 40] }], 360, 90)).toBe(true);
});
