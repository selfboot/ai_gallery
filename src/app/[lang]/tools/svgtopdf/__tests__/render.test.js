/** @jest-environment node */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, PDFName, decodePDFRawStream } from "pdf-lib";
import PizZip from "pizzip";
import { renderPdf } from "../render";
import { bundle } from "../bundle";

// Use PDFKit's self-contained browser build in Jest. Its Node entry pulls in
// ESM-only fontkit modules that Jest's CommonJS runner cannot load.
jest.mock("pdfkit", () => {
  const path = require("node:path");
  return require(path.join(path.dirname(require.resolve("pdfkit")), "pdfkit.standalone.js"));
});

const font = new Uint8Array(readFileSync("public/files/svgtopdf/NotoSansSC-Regular.woff"));
const page = { size: [360, 90], scale: 1, x: 0, y: 0 };
const sample = name => ({ source: readFileSync(join(__dirname, name + ".svg"), "utf8"),
  chars: "提交订单 A01审核通过后归档", width: 480, height: 120, warnings: [] });

async function operators(bytes) {
  const doc = await PDFDocument.load(bytes);
  const sheet = doc.getPage(0);
  expect(sheet.getSize()).toEqual({ width: 360, height: 90 });
  const data = doc.context.lookup(sheet.node.get(PDFName.of("Contents")));
  return Buffer.from(decodePDFRawStream(data).decode()).toString();
}

test("the two equivalent Chinese fixtures produce identical vector paths and text placement", async () => {
  const streams = [];
  for (const name of ["group", "labels"]) {
    const result = await renderPdf(sample(name), page, font);
    expect(result.warnings).toEqual([]);
    const raw = Buffer.from(result.bytes).toString("latin1");
    expect(raw).toContain("/FontFile2");
    expect(raw).toContain("/ToUnicode");
    expect(raw).not.toContain("/Subtype /Image");
    const ops = await operators(result.bytes);
    expect(ops).toContain(" Tj");
    expect(ops).toContain(" c\n");
    streams.push(ops);
  }
  expect(streams[1]).toEqual(streams[0]);
});

test("reports missing glyphs and rejects an unreadable custom font", async () => {
  const source = sample("flow");
  expect((await renderPdf({ ...source, chars: "审🦖" }, page, font)).missing).toBe("🦖");
  await expect(renderPdf(source, page, new Uint8Array(4))).rejects.toThrow("font");
});

test("broken embedded images fail the file instead of returning a blank PDF", async () => {
  const source = '<svg width="120" height="50"><image width="100" height="40" href="data:image/png;base64,aaa="/></svg>';
  await expect(renderPdf({ source, width: 120, height: 50, chars: "", warnings: [] }, page)).rejects.toThrow("badImage");
});

test("merges the actual converted pages in order and packages independent PDFs", async () => {
  const drawings = await Promise.all(["flow", "labels"].map(async (name, i) => ({
    name: name + ".pdf",
    result: await renderPdf(sample(name), { ...page, size: [360, 90 + i] }, font),
  })));
  const combined = await PDFDocument.load(await (await bundle(drawings, "merge")).arrayBuffer());
  expect(combined.getPages().map(p => p.getHeight())).toEqual([90, 91]);
  const zip = new PizZip(await (await bundle(drawings, "zip")).arrayBuffer());
  expect(Object.keys(zip.files)).toEqual(["flow.pdf", "labels.pdf"]);
  expect(zip.file("labels.pdf").asUint8Array()).toEqual(drawings[1].result.bytes);
});
