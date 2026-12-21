import PizZip from "pizzip";
import { readWordPackage } from "../wordRepair";
import { uniqueName } from "../wordimages/logic";
import { jpegExif, supportedImage, withCanvas } from "./image";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const MB = 1024 * 1024;
const generate = zip => zip.generate({ type: "uint8array", compression: "DEFLATE" });

export function targetBytes(input, unit) {
  const value = String(input).trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) || !["KB", "MB"].includes(unit)) return 0;
  const bytes = Math.floor(Number(value) * (unit === "MB" ? MB : 1024));
  return Number.isSafeInteger(bytes) && bytes > 0 ? bytes : 0;
}

export function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  const unit = bytes >= MB ? MB : 1024;
  return +(bytes / unit).toFixed(2) + (unit === MB ? " MB" : " KB");
}

export async function inspectFile(file) {
  if (!/\.docx$/i.test(file.name)) return { error: "format" };
  try {
    const zip = new PizZip(await file.arrayBuffer());
    const entries = Object.values(zip.files).filter(entry => !entry.dir);
    if (entries.some(entry => /^_xmlsignatures\//i.test(entry.name))) return { error: "signed" };
    // Check ZIP metadata before inflating XML or media in the browser.
    if (entries.reduce((n, entry) => n + entry._data.uncompressedSize, 0) > 300 * MB) return { error: "large" };
    const { types } = readWordPackage(zip);
    const defaults = new Map();
    const overrides = new Map();
    for (const item of types.documentElement.children) {
      const mime = item.getAttribute("ContentType")?.toLowerCase();
      if (mime?.startsWith("application/vnd.openxmlformats-package.digital-signature-")) return { error: "signed" };
      if (item.localName === "Default") defaults.set(item.getAttribute("Extension")?.toLowerCase(), mime);
      if (item.localName === "Override") overrides.set(item.getAttribute("PartName"), mime);
    }
    const images = [];
    let mediaSize = 0;
    let skipped = 0;
    for (const entry of entries) {
      if (!entry.name.startsWith("word/media/")) continue;
      const path = entry.name;
      const packed = entry._data.compressedSize;
      mediaSize += packed;
      const mime = overrides.get("/" + path) || defaults.get(path.split(".").pop().toLowerCase());
      if (!["image/png", "image/jpeg", "image/jpg"].includes(mime)) {
        skipped++;
        continue;
      }
      try {
        const bytes = entry.asUint8Array();
        if (!supportedImage(bytes, mime)) {
          skipped++;
          continue;
        }
        const exif = mime === "image/png" ? undefined : jpegExif(bytes);
        const blob = new Blob([bytes], { type: mime === "image/jpg" ? "image/jpeg" : mime });
        images.push({ path, name: path.slice("word/media/".length), packed, blob, exif });
      } catch {
        skipped++;
      }
    }
    images.sort((a, b) => b.packed - a.packed);
    return { images, mediaSize, skipped };
  } catch {
    return { error: "invalid" };
  }
}

function checkCancel(signal) {
  if (signal?.aborted) throw new Error("Cancelled");
}

async function refine(encode, smallest, budget, signal) {
  let best = smallest;
  let lo = 0;
  let hi = 1;
  // Prefer the highest resolution/quality that actually fits. PNG byte
  // counts can be non-monotonic, so keep a known fitting fallback.
  for (let trial = 0; trial < 8; trial++) {
    checkCancel(signal);
    const level = trial === 0 ? 1 : (lo + hi) / 2;
    const candidate = await encode(level);
    if (candidate.length <= budget) {
      best = candidate;
      lo = level;
      if (level === 1 || candidate.length >= budget * 0.98) break;
    } else {
      hi = level;
    }
  }
  return best;
}

export async function compressDocument(doc, target, { signal, processImage = withCanvas } = {}) {
  const { file, images, keep } = doc;
  checkCancel(signal);
  const selected = images.filter(image => !keep.has(image.path));
  const unchanged = reason => ({
    blob: file, reason, changed: new Map(), skipped: 0, met: !target || file.size <= target,
  });
  if (target && file.size <= target) return unchanged("already");
  const result = (bytes, changed = new Map(), skipped = 0) => ({
    blob: new Blob([bytes], { type: DOCX }), changed, skipped, met: !target || bytes.length <= target,
  });
  const source = new PizZip(await file.arrayBuffer());
  checkCancel(signal);
  // DEFLATE stored parts first, even for text-only files and protected pictures.
  // Measure again after repacking: the old compressed sizes may have changed.
  const lossless = generate(source);
  if (target && lossless.length <= target) return result(lossless);
  const fallback = (reason, skipped = 0) => lossless.length < file.size
    ? result(lossless, new Map(), skipped) : { ...unchanged(reason), skipped };
  if (!selected.length) return fallback(images.length ? "protected" : "no_images");

  const zip = new PizZip(lossless);
  const packedSize = image => zip.files[image.path]._data.compressedSize;
  selected.sort((a, b) => packedSize(b) - packedSize(a));
  let estimated = lossless.length;
  const choices = [];
  let skipped = 0;
  for (const image of selected) {
    checkCancel(signal);
    try {
      const bytes = await processImage(image, encode => encode(target ? 0 : null));
      const saving = packedSize(image) - bytes.length;
      if (saving <= 0) continue;
      // STORE makes the incremental cost of the already-encoded picture exact.
      // Paths and media types stay fixed, so all existing references still work.
      zip.file(image.path, bytes, { compression: "STORE" });
      choices.push({ image, bytes, saving });
      estimated -= saving;
      // Don't touch the next picture if this subset can meet the limit.
      if (target && estimated <= target) break;
    } catch {
      checkCancel(signal);
      skipped++;
    }
  }
  checkCancel(signal);
  if (!choices.length) return fallback("unchanged", skipped);

  let output = generate(zip);
  if (target && output.length < target) {
    // Measure the entire package first. Headers, fonts, protected images and
    // other parts are already accounted for. Distribute spare bytes according
    // to the savings of each image, passing unused space to the next one.
    let spare = target - output.length;
    let weight = choices.reduce((n, choice) => n + choice.saving, 0);
    for (const choice of choices) {
      checkCancel(signal);
      const { image, bytes, saving } = choice;
      const budget = bytes.length + Math.min(saving - 1, Math.floor(spare * (saving / weight)));
      weight -= saving;
      if (budget <= bytes.length) continue;
      try {
        const better = await processImage(image, encode => refine(encode, bytes, budget, signal));
        spare -= better.length - bytes.length;
        choice.bytes = better;
        zip.file(image.path, better, { compression: "STORE" });
      } catch {
        checkCancel(signal);
        // The smaller version is still usable if a larger canvas fails.
      }
    }
    output = generate(zip);
  }

  checkCancel(signal);
  if (output.length >= Math.min(file.size, lossless.length)) return fallback("unchanged", skipped);
  const changed = new Map(choices.map(({ image, bytes }) =>
    [image.path, new Blob([bytes], { type: image.blob.type })]));
  return result(output, changed, skipped);
}

export function outputName(filename, used) {
  return uniqueName(filename.replace(/\.docx$/i, ""), used, ".docx", "-compressed");
}

export async function bundle(documents) {
  const zip = new PizZip();
  for (const doc of documents) {
    if (doc.result) zip.file(doc.name, await doc.result.blob.arrayBuffer());
  }
  return zip.generate({ type: "blob" });
}
