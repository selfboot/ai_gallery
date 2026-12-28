const JPEG = "image/jpeg";
// APP0, JFIF 1.01, dots per inch, no embedded thumbnail.
const JFIF = new Uint8Array([0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0]);

// Inspect the browser's JPEG markers up to the first scan. A canvas encoder
// can fall back to PNG or omit APP0, even when JPEG was requested.
function jpegHeader(bytes) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 4 || data.getUint16(0) !== 0xffd8 || data.getUint16(bytes.length - 2) !== 0xffd9) {
    throw new Error("Invalid JPEG");
  }
  let width, height, density, dpi;
  for (let i = 2; i + 4 <= bytes.length && bytes[i] === 0xff;) {
    const marker = bytes[i + 1];
    if (marker === 0xff) { i++; continue; }
    const length = data.getUint16(i + 2);
    const end = i + 2 + length;
    if (length < 2 || end > bytes.length - 2) throw new Error("Invalid JPEG segment");
    if (marker === 0xe0 && length >= 7 && data.getUint32(i + 4) === 0x4a464946 && bytes[i + 8] === 0) {
      if (density || length < 16) throw new Error("Invalid JFIF header");
      density = i + 11;
      const x = data.getUint16(density + 1);
      const y = data.getUint16(density + 3);
      if (bytes[density] === 1 && x === y) dpi = x;
    } else if (marker >= 0xc0 && marker <= 0xc2 && length >= 8) {
      height = data.getUint16(i + 5);
      width = data.getUint16(i + 7);
    } else if (marker === 0xda && width && height && end < bytes.length - 2) {
      return { width, height, density, dpi };
    }
    i = end;
  }
  throw new Error("Missing JPEG frame or scan");
}

async function encode(canvas, quality, dpi) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, JPEG, quality / 100));
  if (!blob || blob.type !== JPEG) throw new Error("JPEG encoding failed");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const { density } = jpegHeader(bytes);
  const header = density ? bytes : JFIF.slice();
  const view = new DataView(header.buffer);
  const offset = density ?? 11;
  view.setUint8(offset, 1);
  view.setUint16(offset + 1, dpi);
  view.setUint16(offset + 3, dpi);
  // Measure after adding the header, which can change whether a file fits.
  const parts = density ? [bytes] : [bytes.subarray(0, 2), header, bytes.subarray(2)];
  return new Blob(parts, { type: JPEG });
}

export async function exportPhoto(canvas, { minKB = 0, maxKB = 0, dpi = 300 } = {}) {
  if (!Number.isInteger(dpi) || dpi < 1 || dpi > 65535 ||
      !Number.isFinite(minKB) || !Number.isFinite(maxKB) || minKB < 0 || maxKB < 0 ||
      (maxKB > 0 && maxKB < minKB)) {
    throw new Error("Invalid photo size or DPI");
  }

  const min = minKB * 1024;
  const max = maxKB ? maxKB * 1024 : Infinity;
  let best;
  // JPEG quality is discrete. A step may skip the entire interval. Keep
  // the nearest result on either side without padding or resizing the image.
  let low = 0, high = 100;
  while (low <= high) {
    const quality = best ? Math.floor((low + high) / 2) : 100;
    const blob = await encode(canvas, quality, dpi);
    const distance = Math.max(0, min - blob.size, blob.size - max);
    if (!best || distance < best.distance || (distance === best.distance && quality > best.quality)) {
      best = { blob, quality, distance };
    }
    if (blob.size > max) high = quality - 1;
    else low = quality + 1;
  }

  const { blob } = best;
  const output = new Uint8Array(await blob.arrayBuffer());
  const info = jpegHeader(output);
  if (info.width !== canvas.width || info.height !== canvas.height || info.dpi !== dpi || output.length !== blob.size) {
    throw new Error("JPEG output verification failed");
  }
  const status = output.length < min ? "small" : output.length > max ? "large" : "ok";
  return { blob, width: info.width, height: info.height, dpi: info.dpi, bytes: output.length, format: "JPEG", status };
}
