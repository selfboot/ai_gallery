import { readFileSync } from "node:fs";
import PizZip from "pizzip";
import { inspectDocument, repairDocument, exportDocuments } from "../logic";

const sample = (lang = "en") => readFileSync(`public/files/wordimagefix-${lang}.docx`);
const main = "word/document.xml";
const xml = (bytes) => new PizZip(bytes).file(main).asText();
function fixture(edit, styles) {
  const zip = new PizZip(sample());
  zip.file(main, edit(zip.file(main).asText()));
  if (styles) zip.file("word/styles.xml", styles);
  return zip.generate({ type: "uint8array" });
}

test.each(["en", "zh"])("fixes only the selected constraints in the %s example", (lang) => {
  const bytes = sample(lang);
  expect(inspectDocument(bytes)).toMatchObject([
    { kind: "line", size: 18, height: 72, count: 1, thumbnail: expect.any(Blob) },
    { kind: "row", size: 24, height: 96, count: 1, thumbnail: expect.any(Blob) },
  ]);
  expect(inspectDocument(repairDocument(bytes, [0]))).toMatchObject([{ kind: "row" }]);
  expect(inspectDocument(repairDocument(bytes, [1]))).toMatchObject([{ kind: "line" }]);
  const fixed = repairDocument(bytes, [0, 1]);
  expect(inspectDocument(fixed)).toEqual([]);
  expect(xml(fixed).match(/<w:t[ >].*?<\/w:t>/g)).toEqual(xml(bytes).match(/<w:t[ >].*?<\/w:t>/g));
  const original = new PizZip(bytes);
  const result = new PizZip(fixed);
  for (const name of Object.keys(original.files).filter((key) => key !== main)) {
    expect(result.file(name).asNodeBuffer().equals(original.file(name).asNodeBuffer())).toBe(true);
  }
});

test("overrides inherited spacing without changing styles or other paragraphs", () => {
  const styles = `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:style w:type="paragraph" w:styleId="Picture"><w:basedOn w:val="Base"/></w:style>
    <w:style w:type="paragraph" w:styleId="Base"><w:basedOn w:val="Picture"/>
      <w:pPr><w:spacing w:line="400" w:lineRule="exact"/></w:pPr></w:style></w:styles>`;
  const bytes = fixture((doc) => doc.replace(/<w:spacing [^>]+\/>/, '<w:pStyle w:val="Picture"/><w:jc w:val="center"/>'), styles);
  expect(inspectDocument(bytes)[0]).toMatchObject({ size: 20, kind: "line" });
  const fixed = repairDocument(bytes, [0]);
  expect(xml(fixed)).toContain('<w:spacing w:line="400" w:lineRule="atLeast"/><w:jc');
  expect(new PizZip(fixed).file("word/styles.xml").asText()).toBe(styles);
  expect(inspectDocument(fixed)).toHaveLength(1);
});

function mergedFixture(rule, heights, line = false) {
  // The sample's 96 pt image starts in column 2 of a 24 pt row.
  // Subsequent rows omit column 1, so matching by cell index would be wrong.
  const rows = heights.map((pt, index) =>
    `<w:tr><w:trPr><w:gridBefore w:val="1"/><w:trHeight w:val="${pt * 20}" w:hRule="${rule}"/></w:trPr>
      <w:tc><w:tcPr>${index ? '<w:vMerge w:val="continue"/>' : '<w:vMerge/>'}</w:tcPr><w:p/></w:tc></w:tr>`
  ).join("");
  return fixture((doc) => doc
    .replace('</w:tcPr><w:p><w:r><w:drawing>', '<w:vMerge w:val="restart"/></w:tcPr><w:p>' +
      (line ? '<w:pPr><w:spacing w:line="360" w:lineRule="exact"/></w:pPr>' : "") + '<w:r><w:drawing>')
    .replace("</w:tbl>", rows + "</w:tbl>"));
}

test.each([["exact", [36, 36]], ["exact", [90]], ["atLeast", [12]]])(
  "merged cell with %s continuation rows %j does not cause a false row fix",
  (rule, heights) => {
    const input = mergedFixture(rule, heights);
    expect(inspectDocument(input)).toMatchObject([{ kind: "line" }]);
    const table = xml(input).match(/<w:tbl>[^]*?<\/w:tbl>/)[0];
    expect(xml(repairDocument(input, [0]))).toContain(table);
  }
);

test("reports a truly short merge without editing its rows, and can fix the paragraph inside", () => {
  const bytes = mergedFixture("exact", [20, 30], true);
  expect(inspectDocument(bytes)).toMatchObject([
    { kind: "line" }, { kind: "line" }, { kind: "merged", size: 74, editable: false },
  ]);
  expect(() => repairDocument(bytes, [2])).toThrow("No changes selected");
  const fixed = repairDocument(bytes, [0, 1, 2]);
  expect(inspectDocument(fixed)).toMatchObject([{ kind: "merged", size: 74 }]);
  expect(xml(fixed).match(/w:hRule="exact"/g)).toHaveLength(3);
});

test("ignores floating pictures and sufficient row heights", () => {
  const bytes = fixture((doc) => doc.replace(/wp:inline/g, "wp:anchor"));
  expect(inspectDocument(bytes)).toEqual([]);
  expect(inspectDocument(fixture((doc) => doc.replace('w:val="480"', 'w:val="2400"')
    .replace('w:line="360"', 'w:line="1440"')))).toEqual([]);
});

test("groups pictures per paragraph and distinguishes a second row constraint", () => {
  const bytes = fixture((doc) => doc.replace(/<w:drawing>.*?<\/w:drawing>/, "$&$&")
    .replace(/(<w:tc>[^]*?<\/w:tc><w:tc>.*?<w:p>)/, '$1<w:pPr><w:spacing w:line="240" w:lineRule="exact"/></w:pPr>'));
  expect(inspectDocument(bytes)).toMatchObject([{ count: 2 }, { kind: "line" }, { kind: "row" }]);
  expect(inspectDocument(repairDocument(bytes, [0, 1, 2]))).toEqual([]);
});

test("does not fetch external previews or accept corrupt documents", () => {
  const zip = new PizZip(sample());
  const rels = "word/_rels/document.xml.rels";
  zip.file(rels, zip.file(rels).asText().replace('Target="media/image1.png"', 'TargetMode="External" Target="https://example.org/test.png"'));
  expect(inspectDocument(zip.generate({ type: "uint8array" }))[0].thumbnail).toBeUndefined();
  expect(() => inspectDocument(fixture(() => "<broken>"))).toThrow();
  expect(() => repairDocument(sample(), [])).toThrow();
});

test("bundles duplicate filenames separately", async () => {
  const file = { name: "draft.docx", arrayBuffer: async () => sample() };
  const batch = [[0], [1]].map((selected) => ({ file, selected }));
  const zip = new PizZip((await exportDocuments(batch, true)).bytes);
  expect(Object.keys(zip.files)).toEqual(["draft-pictures-fixed.docx", "draft-pictures-fixed (2).docx"]);
});
