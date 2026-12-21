import { readFileSync } from "node:fs";
import PizZip from "pizzip";
import { jpegExif, restoreOrientation, settings, supportedImage, withCanvas } from "../image";
import { bundle, compressDocument, inspectFile, outputName, targetBytes } from "../logic";

const sample = readFileSync("public/files/wordcompress-demo.docx");
const fileOf = (bytes, name = "report.docx") => ({ name, size: bytes.length, arrayBuffer: async () => bytes });
const bytesOf = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(new Uint8Array(reader.result));
  reader.onerror = reject;
  reader.readAsArrayBuffer(blob);
});
const docOf = async (bytes = sample) => {
  const file = fileOf(bytes);
  return { file, ...await inspectFile(file), keep: new Set() };
};
// Simulate a monotonic encoder. The document package and its size are real.
const processImage = (image, action) => action(async level =>
  new Uint8Array(2000 + Math.round((level ?? 0.6) * image.packed)));

test("interprets decimal limits in binary units without rounding up or accepting invalid targets", () => {
  expect(targetBytes(" .5 ", "MB")).toBe(524288);
  expect(targetBytes("1.1", "KB")).toBe(1126);
  for (const value of ["", "0", "-1", "abc", "1e6", "0.0001", "9".repeat(20)]) {
    expect(targetBytes(value, "KB")).toBe(0);
  }
  expect(targetBytes(1, "GB")).toBe(0);
});

test("validates Word parts and skips signed documents and oversized packages", async () => {
  expect(await inspectFile(fileOf(sample, "old.doc"))).toEqual({ error: "format" });
  expect(await inspectFile(fileOf([1, 2]))).toEqual({ error: "invalid" });
  for (const [path, error] of [["_xmlsignatures/sig1.xml", "signed"], ["word/document.xml", "invalid"]]) {
    const zip = new PizZip(sample);
    zip.file(path, "<x/>");
    expect(await inspectFile(fileOf(zip.generate({ type: "uint8array" })))).toEqual({ error });
  }
  const huge = Buffer.from(sample);
  // Only change the declared uncompressed length in the first central directory entry.
  huge.writeUInt32LE(301 * 1024 * 1024, huge.indexOf(Buffer.from([80, 75, 1, 2])) + 24);
  expect(await inspectFile(fileOf(huge))).toEqual({ error: "large" });
});

test("recognizes a digital signature outside the usual signatures folder", async () => {
  const zip = new PizZip(sample);
  zip.file("[Content_Types].xml", zip.file("[Content_Types].xml").asText().replace("</Types>",
    '<Override PartName="/alt/sig.xml" ContentType="application/vnd.openxmlformats-package.digital-signature-xmlsignature+xml"/></Types>'));
  expect((await docOf(zip.generate({ type: "uint8array" }))).error).toBe("signed");
});

test("checks actual PNG/JPEG signatures, skips animation and honors content type overrides", async () => {
  const zip = new PizZip(sample);
  const png = zip.file("word/media/image1.png").asUint8Array();
  expect(supportedImage(png, "image/png")).toBe(true);
  expect(supportedImage(png, "image/jpeg")).toBe(false);
  const animated = png.slice();
  animated.set([97, 99, 84, 76], 37); // acTL following IHDR
  expect(supportedImage(animated, "image/png")).toBe(false);
  zip.file("word/media/animation.png", animated);
  zip.file("word/media/vector.emf", "vector");
  zip.file("word/media/photo.bin", new Uint8Array([255, 216, 255]));
  zip.file("[Content_Types].xml", zip.file("[Content_Types].xml").asText().replace("</Types>",
    '<Override PartName="/word/media/photo.bin" ContentType="image/jpeg"/></Types>'));
  const doc = await docOf(zip.generate({ type: "uint8array" }));
  expect(doc.skipped).toBe(2);
  expect(doc.images.map(image => image.name)).toEqual(["image1.png", "image2.png", "photo.bin"]);
});

test("measures final DOCX bytes and gives more space to pictures with a larger budget", async () => {
  const doc = await docOf();
  const small = await compressDocument(doc, 140000, { processImage });
  const big = await compressDocument(doc, 260000, { processImage });
  expect(small.met && big.met).toBe(true);
  expect(small.blob.size).toBeLessThanOrEqual(140000);
  expect(big.blob.size).toBeLessThanOrEqual(260000);
  expect(big.blob.size).toBeGreaterThan(240000);
  const largest = doc.images[0].path;
  expect([...small.changed.keys()]).toEqual([largest]);
  expect([...big.changed.keys()]).toEqual([largest]);
  expect(big.changed.get(largest).size).toBeGreaterThan(small.changed.get(largest).size);
});

test("a five-byte overrun changes only the largest image and leaves other bytes intact", async () => {
  const doc = await docOf();
  const encoder = jest.fn(processImage);
  const target = sample.length - 5;
  const result = await compressDocument(doc, target, { processImage: encoder });
  expect(result.blob.size).toBeLessThanOrEqual(target);
  expect(encoder.mock.calls.every(([image]) => image === doc.images[0])).toBe(true);
  expect([...result.changed.keys()]).toEqual([doc.images[0].path]);
  const original = new PizZip(sample);
  const after = new PizZip(await bytesOf(result.blob));
  const path = doc.images[1].path;
  expect(Buffer.compare(after.file(path).asUint8Array(), original.file(path).asUint8Array())).toBe(0);
  const jpeg = { type: "image/jpeg" };
  expect(settings(930, 660, 0.65, jpeg)).toMatchObject({ width: 930, height: 660 });
  expect(settings(930, 660, 0.65, jpeg).quality).toBeLessThan(settings(930, 660, 1, jpeg).quality);
});

test.each(["text", "pictures", "protected"])("repacks stored parts losslessly before encoding %s", async kind => {
  const source = new PizZip(kind === "text" ? readFileSync("public/files/markdowntoword-zh.docx") : sample);
  const stored = source.generate({ type: "uint8array", compression: "STORE" });
  const doc = await docOf(stored);
  if (kind === "protected") doc.images.forEach(image => doc.keep.add(image.path));
  const encoder = jest.fn();
  const limit = kind === "text" ? 0 : stored.length - 1;
  const result = await compressDocument(doc, limit, { processImage: encoder });
  expect(result.met).toBe(true);
  expect(result.blob.size).toBeLessThan(stored.length);
  expect(result.changed.size).toBe(0);
  expect(encoder).not.toHaveBeenCalled();
  const after = new PizZip(await bytesOf(result.blob));
  for (const path of Object.keys(source.files)) {
    expect(Buffer.compare(after.file(path).asUint8Array(), source.file(path).asUint8Array())).toBe(0);
  }
});

test.each(["le", "be"])("reads UTF-16%s document and manifest and preserves both byte for byte", async endian => {
  const zip = new PizZip(sample);
  const parts = ["[Content_Types].xml", "word/document.xml"];
  for (const path of parts) {
    const xml = zip.file(path).asText().replace(/UTF-8/i, "UTF-16");
    const bytes = Buffer.from("\uFEFF" + xml, "utf16le");
    zip.file(path, endian === "le" ? bytes : bytes.swap16());
  }
  const doc = await docOf(zip.generate({ type: "uint8array", compression: "DEFLATE" }));
  expect(doc.images).toHaveLength(2);
  const result = await compressDocument(doc, 200000, { processImage });
  const after = new PizZip(await bytesOf(result.blob));
  for (const path of parts) {
    expect(Buffer.compare(after.file(path).asUint8Array(), zip.file(path).asUint8Array())).toBe(0);
  }
});

test("reads little-endian EXIF and replaces any encoder-provided orientation", () => {
  const bytes = new Uint8Array([255, 216, 255, 224, 0, 2, 255, 225, 0, 34, 69, 120, 105, 102, 0, 0,
    73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 18, 1, 3, 0, 1, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0, 255, 217]);
  expect(jpegExif(bytes).orientation).toBe(8);
  const output = restoreOrientation(bytes, 6);
  expect(jpegExif(output).orientation).toBe(6);
  expect(output.length).toBe(bytes.length);
  expect(() => jpegExif(bytes.subarray(0, 28))).toThrow();
});

test("EXIF rotations and mirror tags survive JPEG encoding without rotating the raw pixels", async () => {
  const pixels = new Uint8Array([255, 216, 255, 218, 0, 2, 255, 217]);
  for (let orientation = 2; orientation <= 8; orientation++) {
    expect(jpegExif(restoreOrientation(pixels, orientation)).orientation).toBe(orientation);
  }
  const input = restoreOrientation(pixels, 6);
  const exif = jpegExif(input);
  const previous = global.createImageBitmap;
  const source = document.createElement("canvas");
  source.width = 900;
  source.height = 600;
  global.createImageBitmap = jest.fn(async () => source);
  const encode = jest.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done, type) => {
    done({ type, size: pixels.length, arrayBuffer: async () => pixels.buffer });
  });
  try {
    const blob = new Blob([input], { type: "image/jpeg" });
    const output = await withCanvas({ blob, exif }, encode => encode(1));
    expect(await bytesOf(global.createImageBitmap.mock.calls[0][0])).toEqual(pixels);
    expect(output).toEqual(input);
  } finally {
    global.createImageBitmap = previous;
    encode.mockRestore();
  }
});

test("reserves space for suffixes and collisions without splitting UTF-8 characters", async () => {
  const used = new Set();
  const names = ["a".repeat(244), "文😀".repeat(35), "文😀".repeat(35)].map(n => outputName(n + ".docx", used));
  expect(new Set(names).size).toBe(3);
  expect(names[2]).toMatch(/-compressed \(2\)\.docx$/);
  const docs = names.map(name => ({ name, result: { blob: fileOf(sample) } }));
  const archive = new PizZip(await bytesOf(await bundle(docs)));
  expect(Object.keys(archive.files)).toEqual(names);
  for (const name of names) {
    expect(Buffer.byteLength(name)).toBeLessThanOrEqual(255);
    expect(name).not.toContain("\uFFFD");
  }
});

test("protects original images, relationships and all other parts even when the target is impossible", async () => {
  const doc = await docOf();
  doc.keep.add(doc.images[0].path);
  const result = await compressDocument(doc, 1024, { processImage });
  expect(result.met).toBe(false);
  expect([...result.changed.keys()]).toEqual([doc.images[1].path]);
  const before = new PizZip(sample);
  const after = new PizZip(await bytesOf(result.blob));
  expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort());
  for (const path of Object.keys(after.files)) {
    if (result.changed.has(path)) continue;
    expect(Buffer.from(after.file(path).asUint8Array()).equals(Buffer.from(before.file(path).asUint8Array()))).toBe(true);
  }
});

test("skips encoding for originals already within the limit, protected and text-only files", async () => {
  const doc = await docOf();
  const encoder = jest.fn();
  const run = (input, limit) => compressDocument(input, limit, { processImage: encoder });
  expect((await run(doc, sample.length)).reason).toBe("already");
  doc.images.forEach(image => doc.keep.add(image.path));
  expect(await run(doc, 100)).toMatchObject({ reason: "protected", met: false, blob: doc.file });
  const text = await docOf(readFileSync("public/files/markdowntoword-zh.docx"));
  expect((await run(text, 0)).reason).toBe("no_images");
  expect(encoder).not.toHaveBeenCalled();
});

test("isolates decode failures in automatic mode and never increases the file size", async () => {
  const doc = await docOf();
  const encoder = jest.fn(processImage).mockRejectedValueOnce(new Error("decode"));
  const result = await compressDocument(doc, 0, { processImage: encoder });
  expect(result.skipped).toBe(1);
  expect(result.changed.size).toBe(1);
  expect(result.blob.size).toBeLessThan(sample.length);
  const larger = await compressDocument(doc, 0, { processImage: async image => new Uint8Array(image.packed + 1) });
  expect(larger.blob).toBe(doc.file);
});

test("cancellation during encoding stops the remaining images", async () => {
  const controller = new AbortController();
  const encoder = jest.fn(() => { controller.abort(); return new Uint8Array(32); });
  await expect(compressDocument(await docOf(), 0, { signal: controller.signal, processImage: encoder })).rejects.toThrow("Cancelled");
  expect(encoder).toHaveBeenCalledTimes(1);
});

test("preserves proportions, limits canvas area and never enlarges small images", () => {
  expect(settings(4000, 2000, null)).toMatchObject({ width: 1800, height: 900 });
  expect(settings(100, 200, 0)).toMatchObject({ width: 100, height: 200 });
  expect(settings(1000, 500, null, { type: "image/png", size: 300000 })).toMatchObject({ width: 850, height: 425 });
  const large = settings(12000, 12000, 1);
  expect(large.width * large.height).toBeLessThan(24010000);
  expect(settings(4000, 2000, 0).quality).toBeLessThan(settings(4000, 2000, 1).quality);
});

test("packages completed documents, preserving duplicate and non-ASCII names without overwrites", async () => {
  const used = new Set();
  const docs = ["合同.docx", "合同.DOCX"].map((name, i) => ({
    name: outputName(name, used), result: { blob: fileOf(new Uint8Array([i])) },
  }));
  const zip = new PizZip(await bytesOf(await bundle([...docs, { name: "invalid.docx" }])));
  expect(Object.keys(zip.files)).toEqual(["合同-compressed.docx", "合同-compressed (2).docx"]);
  docs.forEach((doc, i) => expect(zip.file(doc.name).asUint8Array()[0]).toBe(i));
});
