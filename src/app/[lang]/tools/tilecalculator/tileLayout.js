// Integer micrometres keep exact fits stable across ft/in and m/mm conversions.
// A centred edge may contain a half micrometre.
export const units = {
  metric: { room: "m", tile: "mm", area: "m²", roomScale: 1000000, tileScale: 1000 },
  imperial: { room: "ft", tile: "in", area: "ft²", roomScale: 304800, tileScale: 25400 },
};

export const presets = {
  metric: [[600, 600], [800, 800], [300, 600], [600, 1200], [750, 1500]],
  imperial: [[12, 12], [12, 24], [24, 24], [24, 48], [3, 6]],
};

export function example(lang) {
  const us = lang === "en";
  return {
    unit: us ? "imperial" : "metric",
    currency: us ? "$" : "¥",
    room: { width: us ? "14" : "3.8", height: us ? "10" : "2.9", margin: us ? "1/4" : "6", spare: "5" },
    plans: [{
      width: us ? "24" : "600", height: us ? "12" : "600", grout: us ? "1/8" : "3",
      pack: us ? "8" : "4", price: us ? "2.49" : "12", by: us ? "ft2" : "tile", align: "center",
    }],
  };
}

export const rounded = (value, places = 3) => Number(value.toFixed(places));
const decimal = value => /^(?:\d+\.?\d*|\.\d+)$/.test(String(value).trim()) ? Number(value) : NaN;

function measure(value, scale) {
  const text = String(value).trim();
  // Accept e.g. 1/8 and 11 3/4 inches as well as decimal values.
  const fraction = text.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  const n = fraction ? Number(fraction[1] || 0) + Number(fraction[2]) / Number(fraction[3]) : decimal(text);
  return Math.round(n * scale);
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
    room: { ...dimensions(data.room, "roomScale"), margin: convert(data.room.margin) },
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
  // Reserve is for breakage only. Each cut piece already consumes a tile.
  const reserve = Math.ceil(rounded(used * spare / 100, 8));
  const boxes = Math.ceil((used + reserve) / pack);
  const bought = boxes * pack;
  const boxUnits = { tile: pack, box: 1, m2: pack * tw * th / 1e12, ft2: pack * tw * th / 304800 ** 2 };
  const cost = price === null ? null : Math.round(rounded(price * boxes * boxUnits[plan.by] * 100, 5)) / 100;
  const cuts = groups.filter(g => g.kind !== "full");
  const edge = Math.min(...cuts.flatMap(g => [g.w < tw ? g.w : Infinity, g.h < th ? g.h : Infinity]));
  return {
    x, y, blocks, cuts, full, used, cut: used - full, reserve, boxes, bought, cost, pack, price,
    width, height, grout, margin, area: width * height / roomScale ** 2, extra: bought - used - reserve,
    edge: Number.isFinite(edge) ? edge : null, narrow: cuts.some(g => g.kind === "narrow"),
  };
}

export function winners(results, key) {
  const values = results.map(r => r[key]).filter(Number.isFinite);
  return values.length > 1 && Math.max(...values) > Math.min(...values) ? Math.min(...values) : null;
}
