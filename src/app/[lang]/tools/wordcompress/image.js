// Read only IFD0. Thumbnail orientation may differ from the main picture.
function tiffOrientation(data) {
  const order = data.getUint16(0);
  const le = order === 0x4949;
  if ((!le && order !== 0x4d4d) || data.getUint16(2, le) !== 42) return null;
  const offset = data.getUint32(4, le);
  const count = data.getUint16(offset, le);
  for (let i = 0; i < count; i++) {
    const tag = offset + 2 + i * 12;
    if (data.getUint16(tag, le) !== 0x0112) continue;
    if (data.getUint16(tag + 2, le) !== 3 || data.getUint32(tag + 4, le) !== 1) return null;
    const value = data.getUint16(tag + 8, le);
    return value >= 1 && value <= 8 ? value : null;
  }
  return 1;
}

// Find the EXIF APP1 segment before the JPEG scan. Keep uncertain files
// untouched instead of guessing how the browser will orient their pixels.
export function jpegExif(bytes) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let exif;
  for (let i = 2; i + 3 < bytes.length && bytes[i] === 0xff;) {
    if (bytes[i + 1] === 0xff) { i++; continue; }
    const marker = bytes[i + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const end = i + 2 + data.getUint16(i + 2);
    if (end <= i + 3 || end > bytes.length) throw new Error("Invalid JPEG segment");
    if (marker === 0xe1 && end >= i + 10 && data.getUint32(i + 4) === 0x45786966) {
      const orientation = tiffOrientation(new DataView(bytes.buffer, bytes.byteOffset + i + 10, end - i - 10));
      if (!orientation || exif) throw new Error("Ambiguous EXIF");
      exif = { start: i, end, orientation };
    }
    i = end;
  }
  return exif;
}

export function restoreOrientation(bytes, orientation) {
  if (!orientation || orientation === 1) return bytes;
  // Some canvas encoders include their own EXIF. Replace it instead of
  // writing conflicting orientation tags into the same JPEG.
  const existing = jpegExif(bytes);
  // A minimal big-endian EXIF directory with one SHORT (orientation).
  // Don't copy stale thumbnail, pixel dimensions or location metadata.
  const app1 = [255, 225, 0, 34, 69, 120, 105, 102, 0, 0,
    77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1,
    0, orientation, 0, 0, 0, 0, 0, 0];
  const removed = existing ? existing.end - existing.start : 0;
  const output = new Uint8Array(bytes.length + app1.length - removed);
  output.set(bytes.subarray(0, 2));
  output.set(app1, 2);
  const start = existing?.start ?? bytes.length;
  output.set(bytes.subarray(2, start), 2 + app1.length);
  if (existing) output.set(bytes.subarray(existing.end), start + app1.length);
  return output;
}

// Keep each picture in its original format. In particular, flattening PNGs
// to JPEG would lose transparency and require changing DOCX relationships.
export function supportedImage(bytes, mime) {
  if (mime === "image/jpeg" || mime === "image/jpg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime !== "image/png" || bytes.length < 24 ||
      ![137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => v === bytes[i])) return false;
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 8; i + 12 <= bytes.length; i += data.getUint32(i) + 12) {
    const type = data.getUint32(i + 4);
    if (type === 0x6163544c) return false; // APNG animation control
    if (type === 0x65584966) { // eXIf
      const tiff = new DataView(bytes.buffer, bytes.byteOffset + i + 8, data.getUint32(i));
      if (tiffOrientation(tiff) !== 1) return false;
    }
    if (type === 0x49444154) return true; // IDAT
  }
  return false;
}

export function settings(width, height, level, blob) {
  const longest = Math.max(width, height);
  // PNG quality cannot be adjusted by toBlob. For large PNGs below
  // the normal cap, reduce dimensions gently while sparing small icons.
  const largePng = blob?.type === "image/png" && blob.size >= 256 * 1024;
  const auto = largePng ? Math.min(1800, Math.max(384, longest * 0.85)) : 1800;
  // Reserve the upper part of the JPEG range for full-resolution quality
  // adjustments before reducing pixel dimensions. PNG has no quality knob.
  const resolution = blob?.type === "image/jpeg" ? Math.min(1, level / 0.55) : level;
  const max = level === null ? auto : 256 * (Math.max(256, Math.min(longest, 8192)) / 256) ** resolution;
  const scale = Math.min(1, max / longest, Math.sqrt(24000000 / (width * height)));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    quality: level === null ? 0.8 : 0.46 + level * 0.49,
  };
}

async function decode(blob) {
  if (typeof createImageBitmap === "function") return createImageBitmap(blob);
  const image = new Image();
  const url = URL.createObjectURL(blob);
  try {
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// A single decode is shared across all quality trials for this image.
export async function withCanvas(image, action) {
  const { blob, exif } = image;
  // Both createImageBitmap and HTMLImageElement may auto-rotate. Decode
  // unrotated pixels, then put the same orientation on the new JPEG.
  const raw = exif?.orientation > 1
    ? new Blob([blob.slice(0, exif.start), blob.slice(exif.end)], { type: blob.type })
    : blob;
  const source = await decode(raw);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  try {
    if (!ctx || !source.width || !source.height) throw new Error("Image unavailable");
    const encode = async (level) => {
      const { width, height, quality } = settings(source.width, source.height, level, image.blob);
      canvas.width = width;
      canvas.height = height;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(source, 0, 0, width, height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, image.blob.type, quality));
      if (!blob?.size || blob.type !== image.blob.type) throw new Error("Image encoding failed");
      return restoreOrientation(new Uint8Array(await blob.arrayBuffer()), exif?.orientation);
    };
    return await action(encode);
  } finally {
    source.close?.();
    canvas.width = canvas.height = 0;
  }
}
