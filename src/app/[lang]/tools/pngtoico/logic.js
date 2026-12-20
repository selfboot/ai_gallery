import PizZip from "pizzip";
import { canvasToBlob, drawFaviconCanvas, pngBlobToIcoBlob } from "../favicon/logic";
import { parseSafeSvg, parseSvgLength } from "../svgpng/logic";
import { uniqueName } from "../wordimages/logic";

export const SIZES = [16, 24, 32, 48, 64, 96, 128, 256];
export const WINDOWS = [16, 32, 48, 64, 128, 256];
export const WEB = [16, 32, 48];
export const EXAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect x="2" y="2" width="60" height="60" rx="14" fill="#2563eb"/>
  <path d="M32 10 39 25 54 32 39 39 32 54 25 39 10 32 25 25Z" fill="white"/>
</svg>`;

export function toggleSize(sizes, size) {
  if (!SIZES.includes(size)) return sizes;
  if (sizes.includes(size)) return sizes.length === 1 ? sizes : sizes.filter((s) => s !== size);
  return [...sizes, size].sort((a, b) => a - b);
}

export function svgSource(text) {
  // The sanitizer accepts incomplete HTML fragments. Require a complete
  // XML document too, and only render the sanitized tree below.
  if (/<!ENTITY/i.test(text)) throw new Error("invalid_svg");
  const xml = new DOMParser().parseFromString(text.trim(), "image/svg+xml");
  if (xml.documentElement.localName !== "svg" || xml.getElementsByTagNameNS("*", "parsererror").length) {
    throw new Error("invalid_svg");
  }
  const svg = parseSafeSvg(text);
  const box = svg.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number);
  const validBox = box?.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0;
  let width = parseSvgLength(svg.getAttribute("width"));
  let height = parseSvgLength(svg.getAttribute("height"));
  if (!width || !height) {
    width = validBox ? box[2] : width || 256;
    height = validBox ? box[3] : height || 256;
  }
  if (!validBox) svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  // Give viewBox-only SVGs a definite pixel size and rasterize small icons
  // from the vector source rather than upscaling a 16px bitmap.
  const scale = 512 / Math.max(width, height);
  svg.setAttribute("width", String(Math.max(1, Math.round(width * scale))));
  svg.setAttribute("height", String(Math.max(1, Math.round(height * scale))));
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
}

async function source(file) {
  if (/\.svg$/i.test(file.name)) return svgSource(await file.text());
  if (!/\.png$/i.test(file.name)) throw new Error("format");
  const header = new DataView(await file.slice(0, 24).arrayBuffer());
  if (header.byteLength !== 24 || header.getUint32(0) !== 0x89504e47 || header.getUint32(4) !== 0x0d0a1a0a) {
    throw new Error("format");
  }
  return file;
}

export async function convertIcon(file, settings) {
  const blob = await source(file);
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const frames = [];
    for (const size of settings.sizes) {
      const canvas = drawFaviconCanvas(image, size, settings);
      const { data } = canvas.getContext("2d").getImageData(0, 0, size, size);
      if (!data.some((channel, i) => i % 4 === 3 && channel)) {
        const error = new Error("empty_image");
        error.frameSize = size;
        throw error;
      }
      frames.push({ size, blob: await canvasToBlob(canvas) });
    }
    return {
      frames,
      icon: await pngBlobToIcoBlob(frames),
      enlarged: blob === file && Math.max(image.width, image.height) < Math.max(...settings.sizes),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function iconName(name, used = new Set()) {
  return uniqueName(name.replace(/\.(png|svg)$/i, ""), used, ".ico");
}

export async function iconArchive(results) {
  const zip = new PizZip();
  const used = new Set();
  for (const { file, icon } of results) {
    zip.file(iconName(file.name, used), await icon.arrayBuffer());
  }
  return zip.generate({ type: "blob" });
}
