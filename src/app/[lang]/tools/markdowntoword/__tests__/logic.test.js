import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import PizZip from "pizzip";
import en from "@/app/dictionaries/en.json";
import zh from "@/app/dictionaries/zh.json";
import { parse } from "../../wordRepair";
import { bundle, generateBatch, toDocx } from "../docx";
import { localImage } from "../images";
import { documentStyles, readTemplate } from "../wordStyles";

const inputs = {
  en: en.markdowntoword_example,
  zh: zh.markdowntoword_example,
  rich: "# A & B\n\n**Strong** *italics* ~~gone~~ [site][1] [bad](javascript:alert)\n\n[1]: https://example.org/?a=1&b=2\n\n<script>alert(1)</script>\n\n~~~js\nx < 3 && y\n\tfoo()\n~~~",
  list: "5. A\n   - child\n6. B\n\nend\n\n1. C\n\n- [x] yes\n- [ ] no",
  picture: "![a](images/my%20image.png) ![b][ref] ![c](https://example.org/my%20image.png)\n\n[ref]: ./images/my%20image.png",
  prices: "原价 $20，现价 $15。\n\nPrice $5 and $10\n\nUS$1,200.50 - US$1,500.00\n\nCost $42 plus $x^2$ and $2+3=5$.",
  literals: "~~~txt\n$5 and $10\n~~~\n\n\\$3 and \\$4\n\n$$\n5+10\n$$",
  mixed: "价格$25，面积$x^2$。 $ 5 and $ 10\n\n$ 2 + 2 $ and $5$",
  nested: "[site][ID] ![logo][img]\n\n> [id]: https://first.example/\n> [img]: company-A/logo.png\n\n[id]: https://last.example/",
  other: "![new](company-B/logo.png)",
  conflict: "![one](company-A/logo.png) ![two](company-B/logo.png)",
  same: "![same](./company-A/logo.png?version=2)",
  tasks: "1. first\n2. [x] checked\n3. third\n4. [ ] open",
  blocks: "1. # Title\n2. > Quote\n3. **end**",
  code: "~~~js\nconst message = 42;\n~~~",
  math: "$x_i^2$ and $\\frac{a}{b}$\n\n$$\n\\sqrt{x^2+y^2}\n$$\n\n$\\nosuchcommand{x}$",
  empty: "[a]: https://example.org",
};

let trees;
beforeAll(() => {
  // remark and its plugins are ESM-only. Run the real parser once in Node
  // outside Next's CommonJS Jest transform, passing the fixtures via stdin.
  trees = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", [
    'import { parseMarkdown } from "./parser.mjs";',
    'import { readFileSync } from "node:fs";',
    'const inputs = JSON.parse(readFileSync(0, "utf8"));',
    'for (const key of Object.keys(inputs)) inputs[key] = parseMarkdown(inputs[key]);',
    'process.stdout.write(JSON.stringify(inputs));',
  ].join("\n")], { cwd: join(__dirname, ".."), input: JSON.stringify(inputs), encoding: "utf8" }));
});

function open(bytes) {
  const zip = new PizZip(bytes);
  for (const file of zip.file(/\.(xml|rels)$/)) parse(file.asText());
  return { zip, xml: zip.file("word/document.xml").asText(), rels: zip.file("word/_rels/document.xml.rels").asText() };
}

test("preserves amounts next to other prices and actual numeric or symbolic math", () => {
  const result = toDocx(trees.prices, documentStyles());
  const { xml } = open(result.bytes);
  const text = parse(xml).documentElement.textContent;
  for (const s of ["原价 $20，现价 $15。", "Price $5 and $10", "US$1,200.50 - US$1,500.00", "Cost $42 plus "]) {
    expect(text).toContain(s);
  }
  expect(xml.match(/<m:oMath>/g)).toHaveLength(2);
  expect(xml).toContain("<m:sSup>");
  expect(result.warnings).toEqual([]);
});

test("separates prices from immediately adjacent formulas and retains padded math", () => {
  const { xml } = open(toDocx(trees.mixed, documentStyles()).bytes);
  expect(xml).toContain("价格$25，面积");
  expect(xml).toContain("$ 5 and $ 10");
  expect(xml.match(/<m:oMath>/g)).toHaveLength(3);
});

test("keeps literal and escaped dollars intact and supports display math", () => {
  const { xml } = open(toDocx(trees.literals, documentStyles()).bytes);
  expect(xml).toContain("$5 and $10");
  expect(xml).toContain("$3 and $4");
  expect(xml.match(/<m:oMath>/g)).toHaveLength(1);
});

test("uses the first definition in document order, including nested definitions", () => {
  const { xml, rels } = open(toDocx(trees.nested, documentStyles()).bytes);
  expect(rels).toContain('Target="https://first.example/"');
  expect(rels).not.toContain("last.example");
  expect(xml).toContain("![logo](company-A/logo.png)");
});

const logo = { name: "logo.png" };
const media = new Map([[logo, { width: 20, height: 20, ext: "png", bytes: new Uint8Array([42]) }]]);
test("does not substitute the same file for different local paths in one document", () => {
  const result = toDocx(trees.conflict, documentStyles(), [logo], media);
  expect(result.warnings).toContain("images");
  const { xml } = open(result.bytes);
  expect(xml).not.toContain("<w:drawing>");
  expect(xml).toContain("company-A/logo.png");
  expect(xml).toContain("company-B/logo.png");
});

test("checks all documents for conflicting image paths including reference images", async () => {
  const convert = (names) => generateBatch(names.map(name => ({ name })), documentStyles(), [logo], media, doc => trees[doc.name]);
  for (const result of await convert(["nested", "other"])) {
    expect(result.warnings).toContain("images");
    expect(open(result.bytes).xml).not.toContain("<w:drawing>");
  }
  for (const result of await convert(["nested", "same"])) {
    expect(result.warnings).toEqual([]);
    expect(open(result.bytes).xml).toContain("<w:drawing>");
  }
});

test("ordered tasks count towards the same sequence as regular items", () => {
  const { xml } = open(toDocx(trees.tasks, documentStyles()).bytes);
  expect(xml.match(/<w:numId w:val="1"/g)).toHaveLength(4);
  expect(xml).toContain("☑");
  expect(xml).toContain("☐");
});

test("places list markers on headings and quotes without empty numbered paragraphs", () => {
  const { xml } = open(toDocx(trees.blocks, documentStyles()).bytes);
  const paragraphs = Array.from(parse(xml).getElementsByTagName("w:p"));
  expect(paragraphs.map(p => p.textContent)).toEqual(["Title", "Quote", "end"]);
  expect(paragraphs.every(p => p.getElementsByTagName("w:numPr").length === 1)).toBe(true);
  expect(xml).toContain("MDquote");
  expect(xml).toContain("MDheading1");
});

test("uses built-in borders for a template with only Normal Table unless selected explicitly", () => {
  const template = readTemplate(readFileSync("public/files/template.docx"));
  const defaults = open(toDocx(trees.zh, documentStyles(template)).bytes);
  expect(defaults.xml).toContain("<w:tblBorders>");
  expect(defaults.xml).toContain('w:fill="DBEAFE"');
  const { styleId } = template.tables.find(style => style.name === "Normal Table");
  const manual = open(toDocx(trees.zh, documentStyles(template, { table: styleId })).bytes);
  expect(manual.xml).toContain('<w:tblStyle w:val="' + styleId + '"');
  expect(manual.xml).not.toContain("<w:tblBorders>");
});

test("reuses a customized Markdown code style on successive template imports", () => {
  const { zip } = open(toDocx(trees.code, documentStyles()).bytes);
  zip.file("word/styles.xml", zip.file("word/styles.xml").asText().replaceAll("Consolas", "Courier New"));
  let bytes = zip.generate({ type: "uint8array" });
  for (let i = 0; i < 2; i++) {
    const layout = documentStyles(readTemplate(bytes));
    expect(layout.mapping.code).toBe("MDcode");
    expect(layout.styles).toContain("Courier New");
    expect(layout.styles).not.toContain("Markdown Markdown code");
    bytes = toDocx(trees.code, layout).bytes;
    expect(open(bytes).xml).toContain('w:val="MDcode"');
  }
});

test.each(["en", "zh"])("the %s sample downloads match the editor and both exported layouts", (lang) => {
  const base = "public/files/markdowntoword-" + lang;
  expect(readFileSync(base + ".md", "utf8").trim()).toBe(inputs[lang]);
  const template = readTemplate(readFileSync("public/files/wordformat-company-template.docx"));
  for (const [suffix, layout] of [[".docx", documentStyles()], ["-template.docx", documentStyles(template)]]) {
    const sample = open(readFileSync(base + suffix));
    const exported = open(toDocx(trees[lang], layout).bytes);
    expect(sample.xml).toBe(exported.xml);
    expect(sample.zip.file("word/styles.xml").asText()).toBe(layout.styles);
  }
});

test.each(["en", "zh"])("converts the %s example into editable tables, headings, numbering and a fraction", (lang) => {
  const result = toDocx(trees[lang], documentStyles());
  expect(result.warnings).toEqual([]);
  const { xml, zip } = open(result.bytes);
  expect(xml).toContain(inputs[lang].split("\n")[0].slice(2));
  expect(xml).toContain('w:val="MDheading1"');
  expect(xml).toContain('w:val="MDquote"');
  expect(xml.match(/<w:tc>/g)).toHaveLength(12);
  expect(xml).toContain('<w:jc w:val="right"/>');
  expect(xml).toContain("<m:f>");
  expect(xml).toContain("<w:numPr>");
  expect(zip.file("word/numbering.xml")).toBeTruthy();
});

test("escapes text, preserves code and only creates safe external link relationships", () => {
  const { xml, rels } = open(toDocx(trees.rich, documentStyles()).bytes);
  for (const fragment of ["A &amp; B", "<w:b/>", "<w:i/>", "<w:strike/>", "&lt;script&gt;", "MDcode", "<w:tab/>", "<w:br/>"]) {
    expect(xml).toContain(fragment);
  }
  expect(rels).toContain("https://example.org/?a=1&amp;b=2");
  expect(rels).not.toContain("javascript:");
});

test("distinguishes nested and restarted lists, custom starts and tasks", () => {
  const { xml, zip } = open(toDocx(trees.list, documentStyles()).bytes);
  expect([...xml.matchAll(/<w:numId w:val="(\d+)"/g)].map(m => m[1])).toEqual(["1", "2", "1", "3"]);
  const numbering = zip.file("word/numbering.xml").asText();
  expect(numbering).toContain('<w:start w:val="5"/>');
  expect(numbering).toContain('w:left="960"');
  expect(xml).toContain("☑");
  expect(xml).toContain("☐");
});

test("emits Office equations and keeps unsupported expressions as source", () => {
  const { bytes, warnings } = toDocx(trees.math, documentStyles());
  const { xml } = open(bytes);
  expect(xml.match(/<m:oMath>/g)).toHaveLength(3);
  for (const tag of ["sSubSup", "f", "rad", "sSup"]) expect(xml).toContain("<m:" + tag + ">");
  expect(xml).toContain("$\\nosuchcommand{x}$");
  expect(warnings).toEqual(["math"]);
});

test("reuses a local image, bounds its size and never resolves ambiguous or remote paths", () => {
  const file = { name: "my image.png" };
  const files = [file];
  expect(localImage("images/my%20image.png", [file, { ...file }])).toBeNull();
  expect(localImage("//server/my%20image.png", files)).toBeNull();
  const images = new Map([[file, { width: 2000, height: 1000, ext: "png", bytes: new Uint8Array([1]) }]]);
  const layout = documentStyles();
  const { bytes, warnings } = toDocx(trees.picture, layout, files, images);
  const { xml, zip, rels } = open(bytes);
  expect(zip.file(/^word\/media\//)).toHaveLength(1);
  expect(xml.match(/<w:drawing>/g)).toHaveLength(2);
  expect(xml).toContain('cx="' + layout.width * 635 + '"');
  expect(xml).toContain("![c](https://example.org/my%20image.png)");
  expect(rels).not.toContain("example.org");
  expect(warnings).toEqual(["images"]);
});

test("imports template styles and margins, honors overrides and omits unrelated parts", () => {
  const zip = new PizZip(readFileSync("public/files/wordformat-company-template.docx"));
  zip.file("word/header1.xml", "PRIVATE");
  zip.file("word/document.xml", zip.file("word/document.xml").asText()
    .replace(/<w:body>/, "<w:body><w:p><w:r><w:t>PRIVATE</w:t></w:r></w:p>").replace(/(<w:pgMar[^>]*w:left=")\d+"/, '$1' + '1699"'));
  const template = readTemplate(zip.generate({ type: "uint8array" }));
  expect(template.mapping).toMatchObject({ normal: "Normal", heading1: "Heading1", quote: "Quote" });
  const layout = documentStyles(template, { heading1: "Title", heading2: "" });
  expect(layout.styles).not.toContain("<w:numPr");
  expect(layout.styles).toContain("Markdown heading 2");
  const out = open(toDocx(trees.zh, layout).bytes);
  expect(out.xml).toContain('w:left="1699"');
  expect(out.xml).toContain('w:val="Title"');
  expect(out.xml).toContain('w:val="MDheading2"');
  expect(out.xml).toContain('<w:tblStyle w:val="' + template.mapping.table + '"');
  expect(out.xml).not.toContain("PRIVATE");
  expect(out.zip.file("word/header1.xml")).toBeNull();
  expect(template.mapping.heading1).toBe("Heading1");
});

test("rejects malformed archives and documents missing a styles part", () => {
  expect(() => readTemplate(new Uint8Array([0]))).toThrow();
  const zip = new PizZip(readFileSync("public/files/wordformat-company-template.docx"));
  zip.remove("word/styles.xml");
  expect(() => readTemplate(zip.generate({ type: "uint8array" }))).toThrow();
});

test("isolates failed conversions and packs valid results with distinct, portable names", async () => {
  const docs = ["报告.md", "empty.txt", "bad.md", "报告.markdown", "CON.MD"].map(name => ({ name }));
  const results = await generateBatch(docs, documentStyles(), [], new Map(), ({ name }) => {
    if (name === "bad.md") throw new Error("invalid");
    return name === "empty.txt" ? trees.empty : trees.zh;
  });
  expect(results.map(r => !!r.error)).toEqual([false, true, true, false, false]);
  const blob = bundle(results);
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
  const archive = new PizZip(data);
  expect(Object.keys(archive.files)).toEqual(["报告.docx", "报告 (2).docx", "_CON.docx"]);
  open(archive.file("报告 (2).docx").asUint8Array());
});
