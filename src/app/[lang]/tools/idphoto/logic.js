export const presets = { one: [25, 35], two: [35, 49], smallOne: [22, 32], smallTwo: [35, 45] };
export const colors = { white: "#ffffff", blue: "#438edb", red: "#d9001b", lightBlue: "#cce8ff" };
export const centered = { zoom: 100, x: 0, y: 0 };
export const initialSpec = {
  id: 1, color: colors.blue, size: "original", width: "295", height: "413",
  dpi: "300", minKB: "", maxKB: "", ...centered,
};

export function withinLimit(width, height) {
  return [width, height].every(n => Number.isInteger(n) && n > 0 && n <= 8192) && width * height <= 16000000;
}

export function settings(spec, image) {
  const dpi = Number(spec.dpi);
  if (!Number.isInteger(dpi) || dpi < 1 || dpi > 1200) return { error: "invalidDpi" };

  let width, height;
  if (spec.size === "original") {
    width = image.naturalWidth;
    height = image.naturalHeight;
  } else if (spec.size === "px") {
    width = Number(spec.width);
    height = Number(spec.height);
  } else {
    const mm = presets[spec.size] || [spec.width, spec.height];
    [width, height] = mm.map(n => Math.round(Number(n) * dpi / 25.4));
  }
  if (!withinLimit(width, height)) return { error: "invalidDimensions" };

  const minKB = Number(spec.minKB);
  const maxKB = Number(spec.maxKB);
  if ([spec.minKB, spec.maxKB].some(n => n !== "" && (!Number.isFinite(n * 1024) || Number(n) <= 0)) ||
      (maxKB && minKB > maxKB)) {
    return { width, height, dpi, error: "invalidKB" };
  }
  return { width, height, dpi, minKB, maxKB };
}

const clamp = (value, max) => Math.min(max, Math.max(-max, value));

// Offsets are fractions of the output frame so dragging and keyboard movement
// have the same effect at preview resolution and at full resolution.
export function placement(image, output, spec) {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const scale = Math.max(output.width / width, output.height / height) * spec.zoom / 100;
  const w = scale * width;
  const h = scale * height;
  const limitX = spec.color ? 0.45 : Math.max(0, (w / output.width - 1) / 2);
  const limitY = spec.color ? 0.45 : Math.max(0, (h / output.height - 1) / 2);
  const x = clamp(spec.x, limitX);
  const y = clamp(spec.y, limitY);
  return {
    left: (output.width - w) / 2 + x * output.width,
    top: Math.max(output.height - h, (output.height - h) / 2) + y * output.height,
    width: w, height: h, x, y,
  };
}

export function renderPhoto(canvas, image, output, spec, maxSide = Infinity) {
  const scale = Math.min(1, maxSide / Math.max(output.width, output.height));
  canvas.width = Math.max(1, Math.round(output.width * scale));
  canvas.height = Math.max(1, Math.round(output.height * scale));
  const ctx = canvas.getContext("2d");
  const rect = placement(image, output, spec);
  // The encoded JPEG will be drawn over this preview in canvas coordinates.
  ctx.save();
  ctx.scale(canvas.width / output.width, canvas.height / output.height);
  ctx.fillStyle = spec.color || colors.white;
  ctx.fillRect(0, 0, output.width, output.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, rect.left, rect.top, rect.width, rect.height);
  ctx.restore();
}

export async function readPhoto(file) {
  if (file) {
    if (file.size > 20 * 1024 * 1024) throw new Error("fileSize");
    const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const magic = String.fromCharCode(...head);
    if (!magic.startsWith("\xff\xd8\xff") && !magic.startsWith("\x89PNG\r\n\x1a\n") &&
        !(magic.startsWith("RIFF") && magic.slice(8) === "WEBP")) throw new Error("fileType");
  }
  const image = new Image();
  const url = file ? URL.createObjectURL(file) : "/files/idphoto-sample.jpg";
  try {
    image.src = url;
    await image.decode();
    if (!withinLimit(image.naturalWidth, image.naturalHeight)) throw new Error("invalidDimensions");
    return image;
  } finally {
    if (file) URL.revokeObjectURL(url);
  }
}

// The upper corners of a studio portrait are usually clear of hair and
// shoulders. Avoid a large model download when these patches already match.
export function hasPlainBackdrop(image) {
  const thumb = document.createElement("canvas");
  thumb.width = thumb.height = 32;
  const ctx = thumb.getContext("2d");
  if (!ctx) return false;
  ctx.drawImage(image, 0, 0, 32, 32);
  const { data } = ctx.getImageData(0, 0, 32, 12);
  for (let y = 0; y < 12; y++) {
    for (const x of [0, 1, 30, 31]) {
      const i = (y * 32 + x) * 4;
      for (let c = 0; c < 4; c++) {
        if (Math.abs(data[i + c] - data[c]) > 30) return false;
      }
    }
  }
  return true;
}
