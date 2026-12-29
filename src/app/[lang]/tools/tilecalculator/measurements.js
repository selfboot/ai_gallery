// Integer micrometres keep exact fits stable across ft/in and m/mm conversions.
// A centred edge may contain a half micrometre.
export const units = {
  metric: { room: "m", tile: "mm", area: "m²", roomScale: 1000000, tileScale: 1000 },
  imperial: { room: "ft", tile: "in", area: "ft²", roomScale: 304800, tileScale: 25400 },
};

export const rounded = (value, places = 3) => Number(value.toFixed(places));
export const decimal = value => /^(?:\d+\.?\d*|\.\d+)$/.test(String(value).trim()) ? Number(value) : NaN;

export function measure(value, scale) {
  const text = String(value).trim();
  // Accept e.g. 1/8 and 11 3/4 inches as well as decimal values.
  const fraction = text.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  const n = fraction ? Number(fraction[1] || 0) + Number(fraction[2]) / Number(fraction[3]) : decimal(text);
  return Math.round(n * scale);
}
