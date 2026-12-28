// Only the mask is computed on a thumbnail. Never upscale its RGB pixels.
function draw(image, maxSide = Infinity) {
  const { naturalWidth: w, naturalHeight: h } = image;
  if (!w || !h) throw new Error("invalid_image");
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas_unavailable");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return ctx;
}

function pixels(ctx) {
  return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function hasCutout(data) {
  let transparent = 0;
  let visible = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] <= 10) transparent++;
    else if (data[i] >= 100) visible++;
  }
  const minimum = data.length / 4 * 0.005;
  if (visible < minimum) throw new Error("empty_foreground");
  // A few isolated transparent pixels don't mean the background is gone.
  return transparent >= minimum;
}

function applyMask(image, mask, frame) {
  mask.putImageData(frame, 0, 0);
  const original = draw(image);
  original.globalCompositeOperation = "destination-in";
  original.drawImage(mask.canvas, 0, 0, original.canvas.width, original.canvas.height);
  original.globalCompositeOperation = "source-over";
  return original.canvas;
}

// IMG.LY memoizes initialization (including rejected promises) by serialized
// configuration. Change the cache key only on failed initialization.
let loadAttempt = 0;
const loading = new Set();

// The cached model keeps the first progress callback. A replacement photo
// can join the same download and must receive updates to its idle timer too.
function downloadProgress(key, current, total) {
  if (!total || !key.startsWith("fetch:")) return;
  for (const report of loading) {
    if (key.includes("/models/")) report(5 + 60 * current / total);
    else if (key.endsWith(".wasm")) report(65 + 15 * current / total);
  }
}

async function infer(frame, progress, signal) {
  const { preload, segmentForeground } = await import("@imgly/background-removal");
  if (signal.aborted) throw new Error("timeout");
  const config = {
    model: "isnet_quint8",
    output: { format: "image/x-rgba8" },
    fetchArgs: { signal },
    loadAttempt,
    progress: downloadProgress,
  };
  // Use the library's version-matched staticimgly.com model and WASM files.
  // The only input to inference is a local RGBA buffer, never a URL.
  await preload(config);
  if (signal.aborted) throw new Error("timeout");
  progress(85);
  const input = new Blob([frame.data], { type: `image/x-rgba8;width=${frame.width};height=${frame.height}` });
  const output = await segmentForeground(input, config);
  return new Uint8ClampedArray(await output.arrayBuffer());
}

export async function removePhotoBackground(image, onProgress) {
  const mask = draw(image, 1024);
  const frame = pixels(mask);
  if (hasCutout(frame.data)) {
    const original = draw(image);
    onProgress?.(100);
    return original.canvas;
  }

  const controller = new AbortController();
  let timeout;
  let rejectTimeout;
  let percent = 0;
  const deadline = new Promise((_, reject) => {
    rejectTimeout = reject;
  });
  const report = (value) => {
    if (Math.round(value) <= percent) return;
    percent = Math.round(value);
    // A slow but advancing first-time model download can take several minutes.
    clearTimeout(timeout);
    timeout = setTimeout(() => rejectTimeout(new Error("timeout")), 120000);
    onProgress?.(percent);
  };
  try {
    loading.add(report);
    report(5);
    const result = await Promise.race([infer(frame, report, controller.signal), deadline]);
    if (result.length !== frame.data.length || !hasCutout(result)) throw new Error("invalid_mask");
    frame.data.set(result);
    const canvas = applyMask(image, mask, frame);
    report(100);
    return canvas;
  } catch (error) {
    controller.abort();
    if (percent < 85) loadAttempt++;
    throw error;
  } finally {
    clearTimeout(timeout);
    loading.delete(report);
  }
}

// Sample both upper side edges to avoid hair in the middle and shoulders
// along the bottom. Median per channel ignores isolated JPEG artifacts.
function backdrop({ data, width, height }) {
  const offsets = [];
  for (let i = 0; i < 5; i++) {
    const start = Math.floor(height * i / 12) * width;
    offsets.push(4 * start, 4 * (start + width - 1));
  }
  return [0, 1, 2].map((channel) => offsets.map(i => data[i + channel]).sort((a, b) => a - b)[4]);
}

export function removeSolidBackground(image, tolerance = 28) {
  const mask = draw(image, 2048);
  const frame = pixels(mask);
  const { width, height, data } = frame;
  if (hasCutout(data)) return draw(image).canvas;

  const [r, g, b] = backdrop(frame);
  const threshold = Math.max(0, Math.min(100, tolerance)) * 1.7;
  const feather = Math.min(28, threshold * 0.6);
  const count = width * height;
  const queue = new Uint32Array(count);
  const visited = new Uint8Array(count);
  let end = 0;

  function visit(index) {
    if (visited[index]) return;
    visited[index] = 1;
    const i = index * 4;
    const distance = Math.sqrt((data[i] - r) ** 2 + (data[i + 1] - g) ** 2 + (data[i + 2] - b) ** 2);
    if (distance > threshold + feather) return;
    if (distance <= threshold) {
      data[i + 3] = 0;
      queue[end++] = index;
    } else {
      data[i + 3] *= (distance - threshold) / feather;
    }
  }

  // Flood from all four edges, preserving disconnected areas of the same color.
  for (let x = 0; x < width; x++) {
    visit(x);
    visit(count - width + x);
  }
  for (let y = 0; y < count; y += width) {
    visit(y);
    visit(y + width - 1);
  }
  for (let head = 0; head < end; head++) {
    const i = queue[head];
    if (i >= width) visit(i - width);
    if (i < count - width) visit(i + width);
    if (i % width) visit(i - 1);
    if (i % width < width - 1) visit(i + 1);
  }
  if (!hasCutout(data)) throw new Error("no_solid_background");
  return applyMask(image, mask, frame);
}
