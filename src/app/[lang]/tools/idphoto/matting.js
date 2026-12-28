import { hasCutout, inferMask } from "./inference";
import { refinePortrait } from "./refine";

const DETAIL_SIDE = 2048;
const MODEL_SIDE = 1024;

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

function finish(image, ctx, frame, options) {
  refinePortrait(frame, options);
  const { data, width, height } = frame;
  if (!hasCutout(data)) throw new Error("no_background");
  ctx.putImageData(frame, 0, 0);
  if (width === image.naturalWidth && height === image.naturalHeight) return ctx.canvas;

  // For large originals resize the matte, never the interior of the portrait.
  // Apply corrected RGB only to the partially transparent edge pixels.
  const original = draw(image);
  original.globalCompositeOperation = "destination-in";
  original.drawImage(ctx.canvas, 0, 0, image.naturalWidth, image.naturalHeight);
  for (let i = 3; i < data.length; i += 4) data[i] = data[i] && data[i] < 255 ? 255 : 0;
  ctx.putImageData(frame, 0, 0);
  original.globalCompositeOperation = "source-atop";
  original.drawImage(ctx.canvas, 0, 0, image.naturalWidth, image.naturalHeight);
  original.globalCompositeOperation = "source-over";
  return original.canvas;
}

export async function removePhotoBackground(image, onProgress) {
  const input = draw(image, MODEL_SIDE);
  const small = pixels(input);
  if (hasCutout(small.data)) {
    onProgress?.(100);
    return draw(image).canvas;
  }

  let ai = await inferMask(small, onProgress, image);
  let ctx = input, frame = small;
  if (image.naturalWidth > MODEL_SIDE || image.naturalHeight > MODEL_SIDE) {
    // Align model confidence with the sharper source for edge color recovery.
    small.data.set(ai);
    input.putImageData(small, 0, 0);
    ctx = draw(image, DETAIL_SIDE);
    frame = pixels(ctx);
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(input.canvas, 0, 0, frame.width, frame.height);
    ctx.globalCompositeOperation = "source-over";
    ai = pixels(ctx).data;
  }
  const canvas = finish(image, ctx, frame, { ai });
  onProgress?.(100);
  return canvas;
}

export function removeSolidBackground(image, tolerance = 28) {
  const ctx = draw(image, DETAIL_SIDE);
  const frame = pixels(ctx);
  if (hasCutout(frame.data)) return draw(image).canvas;
  return finish(image, ctx, frame, { tolerance });
}
