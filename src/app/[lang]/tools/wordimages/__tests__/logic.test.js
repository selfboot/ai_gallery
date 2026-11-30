import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import PizZip from "pizzip";
import { createImageZip, extractImages, uniqueName } from "../logic";

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const contentTypes = `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="mp4" ContentType="video/mp4"/>
  <Override PartName="/word/media/drawing.emf" ContentType="image/x-emf"/>
</Types>`;

function makeDocument(entries = {}) {
  const zip = new PizZip();
  zip.file("[Content_Types].xml", contentTypes);
  zip.file("word/document.xml", "<w:document xmlns:w='http://schemas.openxmlformats.org/wordprocessingml/2006/main'/>");
  for (const [name, bytes] of Object.entries(entries)) zip.file(name, bytes);
  return zip.generate({ type: "uint8array", compression: "DEFLATE" });
}

test("exports each document's image1.png with its embedded SHA-256", () => {
  const documents = ["portrait", "landscape"].map((folder) => {
    const png = readFileSync(path.join(__dirname, "../../imagepdf/__fixtures__", folder + ".png"));
    const input = makeDocument({ "word/media/image1.png": png });
    const source = new PizZip(input).file("word/media/image1.png").asUint8Array();
    return { folder, images: extractImages(input), hash: sha256(source) };
  });
  const archive = new PizZip(createImageZip(documents));
  expect(Object.keys(archive.files).sort()).toEqual(["landscape/image1.png", "portrait/image1.png"]);
  expect(documents[0].hash).not.toBe(documents[1].hash);
  for (const { folder, hash } of documents) {
    expect(sha256(archive.file(folder + "/image1.png").asUint8Array())).toBe(hash);
  }
});

test("keeps non-previewable images but skips videos and package thumbnails", () => {
  const images = extractImages(makeDocument({
    "word/media/drawing.emf": "drawing bytes",
    "word/media/movie.mp4": "video",
    "docProps/thumbnail.png": "thumbnail",
  }));
  expect(images.map(({ name, type }) => ({ name, type }))).toEqual([{ name: "drawing.emf", type: "image/x-emf" }]);
});

test("allocates distinct portable names after sanitizing case and forbidden characters", () => {
  const used = new Set();
  expect(["a:b", "A_B", "a_b (2)", "CON", ".."].map((name) => uniqueName(name, used)))
    .toEqual(["a_b", "A_B (2)", "a_b (2) (2)", "_CON", "_"]);
});

test("distinguishes a document without pictures from a damaged or unrelated file", () => {
  expect(extractImages(makeDocument())).toEqual([]);
  expect(() => extractImages(new Uint8Array([0xff]))).toThrow();
  expect(() => extractImages(new PizZip().generate({ type: "uint8array" }))).toThrow();
});
