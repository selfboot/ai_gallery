import { bondPattern } from "./bondPatterns";
import { shapePattern } from "./shapePatterns";
import { units, measure, rounded } from "./measurements";

export const shapes = ["hexagon", "triangle", "diamond", "octagon", "scale", "picket", "interlock"];
export const bonds = ["straight", "half", "third", "diagonal", "herringbone", "chevron", "pinwheel", "basket"];

export const isPair = id => id === "pinwheel" || id === "octagon";
export const makePattern = (id, w, h, gap) => shapes.includes(id)
  ? shapePattern(id, w, h, gap) : bondPattern(id, w, h, gap);

const sizes = {
  straight: [600, 600, 24, 24], half: [600, 300, 12, 6], third: [600, 300, 12, 6],
  diagonal: [400, 400, 16, 16], herringbone: [600, 150, 24, 6], chevron: [600, 150, 24, 6],
  pinwheel: [600, 200, 24, 8], basket: [303, 150, 12.125, 6],
  hexagon: [230, 200, 9.24, 8], triangle: [200, 173.2, 8, 6.928], diamond: [180, 300, 6, 10],
  octagon: [300, 300, 12, 12], scale: [150, 150, 6, 6], picket: [300, 75, 12, 3],
  interlock: [200, 120, 8, 4.8],
};

export function basketWidth(height, grout, unit) {
  const scale = units[unit].tileScale;
  const width = (2 * measure(height, scale) + measure(grout, scale)) / scale;
  return Number.isFinite(width) ? String(rounded(width, 7)) : "";
}

export const regular = ["straight", "half", "third", "diagonal"];

function stockKey(pattern) {
  if (regular.includes(pattern)) return "straight";
  if (["chevron", "herringbone"].includes(pattern)) return "planks";
  return pattern;
}

export function selectPattern(plan, pattern, unit) {
  const offset = unit === "metric" ? 0 : 2;
  const [width, height] = sizes[pattern].slice(offset);
  const patch = { pattern, turned: false };
  const old = plan.pattern || "straight";
  const family = stockKey(pattern);
  if (stockKey(old) === family) return patch;

  // A plan remembers its last custom size for each type of stock, even
  // when the display unit is changed while viewing another pattern.
  const saved = plan.sizes?.[family];
  patch.sizes = { ...plan.sizes, [stockKey(old)]: { width: plan.width, height: plan.height, unit } };
  patch[shapes.includes(old) ? "lastShape" : "lastBond"] = old;
  const restore = (key, fallback) => {
    if (!saved) return String(fallback);
    const value = measure(saved[key], units[saved.unit].tileScale);
    if (unit === saved.unit || !Number.isFinite(value)) return saved[key];
    return String(rounded(value / units[unit].tileScale, 7));
  };
  if (isPair(pattern)) {
    patch.accent = plan.inserts?.[pattern] ?? { pack: "12", price: "", by: "tile" };
  }
  if (isPair(old)) patch.inserts = { ...plan.inserts, [old]: plan.accent };
  patch.width = restore("width", width);
  patch.height = restore("height", height);
  if (pattern === "basket") patch.width = basketWidth(patch.height, plan.grout, unit);
  return patch;
}

export function rotatePlan(plan) {
  return !plan.pattern || plan.pattern === "straight"
    ? { width: plan.height, height: plan.width }
    : { turned: !plan.turned };
}

// Tiny diagrams use the exact same repeat as the full-size layout.
export function iconTiles(id) {
  const [w, h] = sizes[id];
  const { dx, dy, tiles, angle = 0 } = makePattern(id, w, h, 3);
  const factor = 22 / Math.max(w, h);
  const boundX = (angle ? 30 : 26) / factor;
  const boundY = (angle ? 30 : 15) / factor;
  const paths = [];
  for (const { points, secondary } of tiles) {
    const xs = points.map(p => p[0]);
    const ys = points.map(p => p[1]);
    for (let x = Math.ceil((-boundX - Math.max(...xs)) / dx); x <= (boundX - Math.min(...xs)) / dx; x++) {
      for (let y = Math.ceil((-boundY - Math.max(...ys)) / dy); y <= (boundY - Math.min(...ys)) / dy; y++) {
        const path = points.map(([a, b]) => rounded((a + x * dx) * factor, 2) + "," + rounded((b + y * dy) * factor, 2));
        paths.push({ secondary, path: "M" + path.join("L") + "Z" });
      }
    }
  }
  return { paths, angle: rounded(angle, 5) };
}
