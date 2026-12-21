import { readFileSync } from "node:fs";
import { join } from "node:path";
import PizZip from "pizzip";
import { exportDocuments, inspectDocument, repairDocument } from "../logic";

const w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const sample = (lang) => readFileSync(join(process.cwd(), "public/files", `wordblankpage-${lang}.docx`));
const br = '<w:br w:type="page"/>';
const wrap = (content) => `<w:p><w:r>${content}</w:r></w:p>`;
const a = wrap("<w:t>Chapter A</w:t>");
const b = wrap("<w:t>Chapter B</w:t>");
const blank = "<w:p/>";
const table = `<w:tbl><w:tr><w:tc>${a}</w:tc></w:tr></w:tbl>`;
const pageBefore = '<w:pPr><w:pageBreakBefore/></w:pPr>';

function fixture(body, lastSection = "<w:sectPr/>") {
  const zip = new PizZip(sample("en"));
  zip.file("word/document.xml", `<w:document xmlns:w="${w}"><w:body>${body}${lastSection}</w:body></w:document>`);
  zip.file("word/header1.xml", "<header/>");
  zip.file("word/media/picture.png", new Uint8Array([0, 128, 255]));
  return zip.generate({ type: "uint8array" });
}

function xml(bytes) {
  return new PizZip(bytes).file("word/document.xml").asText();
}

test.each(["zh", "en"])("the %s example keeps the chapter break and all text", (lang) => {
  const original = sample(lang);
  expect(inspectDocument(original)).toEqual([expect.objectContaining({ kind: "repeat", count: 1 })]);
  const output = repairDocument(original, [0]);
  expect(xml(output).match(/w:type="page"/g)).toHaveLength(1);
  expect(xml(output).match(/<w:t>.*?<\/w:t>/g)).toEqual(xml(original).match(/<w:t>.*?<\/w:t>/g));
  expect(inspectDocument(output)).toEqual([]);
});

test("reads UTF-16 Word XML when repairing a page break and preserves non-ASCII text", () => {
  const input = new PizZip(fixture(wrap("<w:t>第一章</w:t>") + blank.repeat(3) + b));
  const xml16 = '<?xml version="1.0" encoding="UTF-16"?>' + input.file("word/document.xml").asText();
  input.file("word/document.xml", Buffer.from("\uFEFF" + xml16, "utf16le"));
  const bytes = input.generate({ type: "uint8array" });
  expect(inspectDocument(bytes)).toHaveLength(1);
  const fixed = repairDocument(bytes, [0]);
  expect(xml(fixed)).toContain("第一章");
  expect(inspectDocument(fixed)).toEqual([]);
});

test("edits only the chosen gaps and preserves the original package and unrelated parts", () => {
  const input = fixture(wrap(br) + a + blank.repeat(3) + b + blank + wrap(br));
  expect(inspectDocument(input).map((item) => item.kind)).toEqual(["start", "space", "end"]);
  const output = repairDocument(input, [0, 2]);
  expect(inspectDocument(output)).toMatchObject([{ kind: "space", before: "Chapter A", after: "Chapter B" }]);
  expect(inspectDocument(input)).toHaveLength(3);
  const zip = new PizZip(output);
  expect(zip.file("word/header1.xml").asText()).toBe("<header/>");
  expect(Array.from(zip.file("word/media/picture.png").asUint8Array())).toEqual([0, 128, 255]);
});

test("ignores a normal page boundary and layout hints, never removes a text-bearing paragraph", () => {
  expect(inspectDocument(fixture(a + wrap(br) + b))).toEqual([]);
  expect(inspectDocument(fixture(a + blank + b))).toEqual([]);
  const paragraph = wrap(`${br}<w:t>First</w:t>${br}<w:lastRenderedPageBreak/>${br}<w:t>Last</w:t>${br}`);
  expect(inspectDocument(fixture(paragraph))[1]).toMatchObject({ before: "First", after: "Last" });
  const fixed = xml(repairDocument(fixture(paragraph), [0, 1, 2]));
  expect(fixed).toContain("<w:t>First</w:t>");
  expect(fixed).toContain("<w:t>Last</w:t>");
  expect(fixed).toContain("lastRenderedPageBreak");
  expect(fixed.match(/w:type="page"/g)).toHaveLength(1);
});

test("removes excess spacing beside a single page break without merging chapters", () => {
  const input = fixture(a + wrap(br) + blank.repeat(5) + b);
  expect(inspectDocument(input)).toMatchObject([{ kind: "space", count: 5 }]);
  expect(xml(repairDocument(input, [0]))).toContain(a + wrap(br) + b);
  expect(inspectDocument(fixture(a + wrap(br) + blank.repeat(2) + b))).toEqual([]);
});

test("retains page-break-before when it follows a redundant manual break", () => {
  const input = fixture(a + wrap(br) + b.replace("<w:p>", "<w:p>" + pageBefore));
  const output = xml(repairDocument(input, [0]));
  expect(output).toContain("pageBreakBefore");
  expect(output).not.toContain("w:br");
  expect(output).toContain("Chapter B");
});

test("compacts the required paragraph after a table only once", () => {
  const input = fixture(table + blank + '<w:p><w:pPr><w:spacing w:after="320"/><w:jc w:val="left"/></w:pPr></w:p>');
  expect(inspectDocument(input)).toMatchObject([{ kind: "table" }]);
  const fixed = repairDocument(input, [0]);
  expect(xml(fixed)).toContain('w:line="20"');
  expect(xml(fixed)).toContain('w:sz w:val="2"');
  expect(xml(fixed)).toContain(table);
  expect(xml(fixed)).not.toContain('w:after="320"');
  expect(inspectDocument(fixed)).toEqual([]);
});

test("uses the following section's start type for each boundary", () => {
  const start = (type) => `<w:sectPr><w:type w:val="${type}"/></w:sectPr>`;
  const end = (type) => `<w:p><w:pPr>${start(type)}</w:pPr></w:p>`;
  const body = a + end("nextPage") + b + end("continuous") + a;
  expect(inspectDocument(fixture(body, start("oddPage")))).toMatchObject([{ kind: "section", index: 3 }]);
  expect(inspectDocument(fixture(body, start("continuous")))).toEqual([]);
});

test("section breaks are advisory, even if passed as a selected index", () => {
  const section = '<w:p><w:pPr><w:sectPr><w:type w:val="oddPage"/></w:sectPr></w:pPr></w:p>';
  const input = fixture(a + section + b + blank);
  expect(inspectDocument(input)[0]).toMatchObject({ kind: "section", editable: false });
  expect(() => repairDocument(input, [0])).toThrow();
  expect(xml(repairDocument(input, [0, 1]))).toContain(section);
});

test.each([
  wrap('<w:rPr><w:u w:val="single"/></w:rPr><w:t xml:space="preserve">    </w:t>'),
  wrap("<w:rPr><w:rPrChange/></w:rPr>"), wrap("<w:t>&#160;</w:t>"),
  "<w:p><w:pPr><w:rPr><w:del/></w:rPr></w:pPr></w:p>",
  wrap("<w:drawing/>"), wrap("<w:fldChar/>"), wrap("<w:footnoteReference/>"),
  "<w:p><w:bookmarkStart/></w:p>", "<w:p><w:del/></w:p>", "<w:p><w:pPr><w:numPr/></w:pPr></w:p>",
  "<w:p><w:hyperlink/></w:p>", "<w:p><w:pPr><w:pStyle w:val='Heading1'/></w:pPr></w:p>",
])("preserves a paragraph with non-text content %s", (p) => {
  expect(inspectDocument(fixture(a + p))).toEqual([]);
});

test("rejects unrelated, unreadable and empty repairs", () => {
  expect(() => inspectDocument(new Uint8Array([1, 2]))).toThrow();
  expect(() => inspectDocument(new PizZip().generate({ type: "uint8array" }))).toThrow();
  expect(() => inspectDocument(fixture("<unclosed>"))).toThrow();
  expect(() => repairDocument(fixture(a + blank), [])).toThrow();
  expect(inspectDocument(fixture(blank.repeat(4)))).toEqual([]);
});

test("a ZIP can include both copies even when the source filenames match", async () => {
  const files = ["en", "zh"].map((lang) => ({
    file: { name: "draft.docx", arrayBuffer: async () => sample(lang) }, selected: [0],
  }));
  const archive = new PizZip((await exportDocuments(files, true)).bytes);
  expect(Object.keys(archive.files)).toEqual(["draft-cleaned.docx", "draft-cleaned (2).docx"]);
  expect(xml(archive.file("draft-cleaned (2).docx").asUint8Array())).toContain("交付清单");
});
