import PizZip from "pizzip";

// ZIP member names will also become filenames on the user's filesystem.
export function uniqueName(name, used, extension = "", suffix = "") {
  let base = name.normalize("NFC").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").trim().replace(/[. ]+$/, "") || "_";
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(base)) base = "_" + base;
  const encoder = new TextEncoder();
  const bytes = encoder.encode(base);
  let candidate;
  for (let number = 1; ; number++) {
    const tail = suffix + (number === 1 ? "" : " (" + number + ")") + extension;
    const limit = 255 - encoder.encode(tail).length;
    // Streaming decode leaves a partial final UTF-8 sequence out of the name.
    const stem = bytes.length <= limit ? base :
      new TextDecoder().decode(bytes.subarray(0, limit), { stream: true }).replace(/[. ]+$/, "");
    candidate = (stem || "_") + tail;
    if (!used.has(candidate.toLowerCase())) break;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export function extractImages(buffer) {
  const zip = new PizZip(buffer);
  const manifest = zip.file("[Content_Types].xml");
  if (!manifest || !zip.file("word/document.xml")) throw new Error("Invalid DOCX package");
  const types = new DOMParser().parseFromString(manifest.asText(), "application/xml");
  if (types.documentElement.localName !== "Types") throw new Error("Invalid DOCX content types");

  const defaults = new Map();
  const overrides = new Map();
  for (const entry of types.documentElement.children) {
    const type = entry.getAttribute("ContentType")?.toLowerCase();
    if (entry.localName === "Default") defaults.set(entry.getAttribute("Extension")?.toLowerCase(), type);
    if (entry.localName === "Override") overrides.set(entry.getAttribute("PartName"), type);
  }

  const used = new Set();
  const images = [];
  for (const entry of Object.values(zip.files)) {
    if (entry.dir || !entry.name.startsWith("word/media/")) continue;
    const filename = entry.name.split("/").pop();
    const extension = filename.match(/\.[a-z0-9]+$/i)?.[0] || "";
    const type = overrides.get("/" + entry.name) || defaults.get(extension.slice(1).toLowerCase());
    if (!type?.startsWith("image/")) continue;
    const stem = filename.slice(0, filename.length - extension.length);
    images.push({ name: uniqueName(stem, used, extension), type, bytes: entry.asUint8Array() });
  }
  return images;
}

export function createImageZip(documents) {
  const archive = new PizZip();
  for (const { folder, images } of documents) {
    for (const image of images) archive.file(folder + "/" + image.name, image.bytes);
  }
  return archive.generate({ type: "uint8array" });
}
