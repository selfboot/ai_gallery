import { units, rounded, decimal, measure } from "./measurements";
import { convertRoomExtras } from "./roomGeometry";
import { polygonLayout } from "./polygonLayout";
export { units, rounded } from "./measurements";

export const presets = {
  metric: [[300, 300], [600, 600], [800, 800], [300, 600], [600, 1200], [750, 1500]],
  imperial: [[6, 6], [12, 12], [24, 24], [3, 6], [12, 24], [24, 48]],
};

export function example(lang) {
  const us = lang === "en";
  return {
    unit: us ? "imperial" : "metric",
    currency: us ? "$" : "¥",
    room: { width: us ? "14" : "3.8", height: us ? "10" : "2.9", margin: us ? "1/4" : "6", spare: "5" },
    plans: [{
      width: us ? "24" : "600", height: us ? "12" : "600", grout: us ? "1/8" : "3",
      pack: us ? "8" : "4", price: us ? "2.49" : "12", by: us ? "ft2" : "tile", align: "center", samplePrice: true,
    }],
  };
}

export function changeUnits(data, unit) {
  const from = units[data.unit];
  const to = units[unit];
  const convert = (value, key = "tileScale") => {
    const size = measure(value, from[key]);
    return Number.isFinite(size) ? String(rounded(size / to[key], 7)) : value;
  };
  const dimensions = (obj, scale) => ({ ...obj, width: convert(obj.width, scale), height: convert(obj.height, scale) });
  return {
    ...data, unit,
    room: {
      ...dimensions(data.room, "roomScale"), margin: convert(data.room.margin),
      ...convertRoomExtras(data.room, value => convert(value, "roomScale")),
    },
    plans: data.plans.map(plan => ({ ...dimensions(plan), grout: convert(plan.grout) })),
  };
}

// Represent repeated full tiles as one run. The number of runs never exceeds
// three per axis, even on a wall with a million mosaic pieces.
function axis(length, tile, gap, center) {
  const pitch = tile + gap;
  const count = Math.ceil((length + (center ? gap : 0)) / pitch);
  const span = length - (count - 1) * pitch;
  const trailingGap = Math.max(0, span - tile);
  const runs = [];
  let start = 0;
  function add(size, repeat) {
    if (!repeat) return;
    runs.push({ start, size, repeat });
    start += (size + gap) * repeat;
  }
  if (span >= tile) {
    add(tile, count);
  } else if (center && count > 1) {
    const side = (span + tile) / 2;
    add(side, 1);
    add(tile, count - 2);
    add(side, 1);
  } else {
    add(tile, count - 1);
    add(span, 1);
  }
  return { length, tile, count, runs, trailingGap };
}

export function calculate(room, plan, unit) {
  const { roomScale, tileScale } = units[unit];
  const width = measure(room.width, roomScale);
  const height = measure(room.height, roomScale);
  const margin = measure(room.margin, tileScale);
  const spare = decimal(room.spare);
  const tw = measure(plan.width, tileScale);
  const th = measure(plan.height, tileScale);
  const grout = measure(plan.grout, tileScale);
  const pack = decimal(plan.pack);
  const price = plan.price === "" ? null : decimal(plan.price);
  const within = (n, min, max) => n >= min && n <= max;
  if (![width, height].every(n => within(n, 10000, 100000000))) return { error: "badRoom" };
  if (!within(margin, 0, 100000) || 2 * margin >= Math.min(width, height)) return { error: "badMargin" };
  if (!within(spare, 0, 100)) return { error: "badSpare" };
  if (![tw, th].every(n => within(n, 10000, 5000000))) return { error: "badTile" };
  if (!within(grout, 0, 25000) || grout >= Math.min(tw, th)) return { error: "badGrout" };
  if (!Number.isInteger(pack) || !within(pack, 1, 10000)) return { error: "badPack" };
  if (price !== null && !within(price, 0, 1000000)) return { error: "badPrice" };

  const x = axis(width - 2 * margin, tw, grout, plan.align === "center");
  const y = axis(height - 2 * margin, th, grout, plan.align === "center");
  const base = { x, y, width, height, margin, grout, pack, price, pattern: plan.pattern || "straight" };
  const simple = base.pattern === "straight" && (!room.shape || room.shape === "rect") && !room.openings?.length;
  const layout = simple
    ? rectangleLayout(x, y, tw, th, width * height / roomScale ** 2)
    : polygonLayout({ ...base, room, roomScale, plan, tw, th, grid: centeredGrid(base, plan) });
  if (layout.error) return layout;
  const orders = [];
  for (const stock of layout.stock) {
    const quote = stock.secondary ? plan.accent ?? { pack: "1", price: "", by: "tile" } : plan;
    const size = decimal(quote.pack);
    const rate = quote.price === "" ? null : decimal(quote.price);
    if (!Number.isInteger(size) || !within(size, 1, 10000)) return { error: "badAccentPack" };
    if (rate !== null && !within(rate, 0, 1000000)) return { error: "badAccentPrice" };
    orders.push(order(stock, spare, size, rate, quote.by));
  }
  const total = key => orders.reduce((sum, o) => sum + o[key], 0);
  return {
    ...base, ...layout, orders, boxes: total("boxes"), bought: total("bought"), reserve: total("reserve"),
    extra: total("extra"), cost: orders.some(o => o.cost === null) ? null : rounded(total("cost"), 2),
  };
}

// Center straight and staggered rows on the same wide edge cuts, even
// in rooms with a notch. Keep quoted stock dimensions in the original axes.
function centeredGrid({ x, y, pattern, grout }, plan) {
  if (plan.align !== "center" || !["straight", "half", "third"].includes(pattern)) return null;
  if (!plan.turned) return { x, y };
  return { x: axis(x.length, y.tile, grout, true), y: axis(y.length, x.tile, grout, true) };
}

function order({ used, stockArea, secondary }, spare, pack, price, by) {
  // Broken-tile allowance and carton rounding both apply per stock, never to a mixed order.
  const reserve = Math.ceil(rounded(used * spare / 100, 8));
  const boxes = Math.ceil((used + reserve) / pack);
  const bought = boxes * pack;
  const boxUnits = { tile: pack, box: 1, m2: pack * stockArea / 1e12, ft2: pack * stockArea / 304800 ** 2 };
  const cost = price === null && used ? null : Math.round(rounded(price * boxes * boxUnits[by] * 100, 5)) / 100;
  return { used, stockArea, secondary, price, pack, by, boxes, bought, reserve, extra: bought - used - reserve, cost };
}

function rectangleLayout(x, y, tw, th, area) {
  const groups = [];
  const blocks = [];
  let full = 0;
  for (const row of y.runs) {
    for (const col of x.runs) {
      const w = col.size;
      const h = row.size;
      const pieces = col.repeat * row.repeat;
      const cut = w < tw || h < th;
      const narrow = w * 3 < tw || h * 3 < th;
      if (!cut) full += pieces;
      const key = w + "x" + h;
      const kind = narrow ? "narrow" : cut ? "cut" : "full";
      blocks.push({ col, row, key, kind });
      const group = groups.find(item => item.key === key);
      if (group) group.count += pieces;
      else groups.push({ key, kind, w, h, count: pieces });
    }
  }
  const used = x.count * y.count;
  const cuts = groups.filter(g => g.kind !== "full");
  const edge = Math.min(...cuts.flatMap(g => [g.w < tw ? g.w : Infinity, g.h < th ? g.h : Infinity]));
  return {
    blocks, cuts, full, used, cut: used - full, area, stock: [{ used, stockArea: tw * th, secondary: false }],
    edge: Number.isFinite(edge) ? edge : null, narrow: cuts.some(g => g.kind === "narrow"),
  };
}

export function winners(results, key) {
  const values = results.map(r => r[key]).filter(Number.isFinite);
  return values.length > 1 && Math.max(...values) > Math.min(...values) ? Math.min(...values) : null;
}
