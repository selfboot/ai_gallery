/** @jest-environment node */
import { readFileSync } from "node:fs";
import { PDFDocument, PDFName, decodePDFRawStream } from "pdf-lib";
import { createPdf } from "../pdf";

jest.mock("pdfkit", () => {
  const path = require("node:path");
  return require(path.join(path.dirname(require.resolve("pdfkit")), "pdfkit.standalone.js"));
});

const font = new Uint8Array(readFileSync("public/files/svgtopdf/NotoSansSC-Regular.woff"));
const page = {
  title: "培训签到表 Workshop", meta: "地点 B01", subheading: "上午场", footer: "应到 20 人",
  columns: [{ label: "姓名", width: 50 }, { label: "签名", width: 50 }], capacity: 20,
  rows: Array.from({ length: 20 }, (_, i) => ["张晨 Lee " + (i + 1), ""]),
};

test("renders A4 pages with vector grids, selectable text and an embedded font", async () => {
  const bytes = await createPdf([page, page], font);
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBe(2);
  for (const sheet of pdf.getPages()) {
    expect(sheet.getSize()).toEqual({ width: 595.28, height: 841.89 });
    const data = pdf.context.lookup(sheet.node.get(PDFName.of("Contents")));
    const ops = Buffer.from(decodePDFRawStream(data).decode()).toString();
    expect(ops).toContain(" re");
    expect(ops).toContain(" TJ");
    expect(ops).not.toContain(" Do");
  }
  expect(Buffer.from(bytes).toString("latin1")).toContain("/FontFile");
});

test("reports missing glyphs instead of silently printing a box", async () => {
  await expect(createPdf([{ ...page, title: "🦖" }], font)).rejects.toThrow("missingGlyph");
});
