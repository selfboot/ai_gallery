import { units, decimal, measure, rounded } from "../tilecalculator/measurements";
import { convertRoomExtras, roomGeometry } from "../tilecalculator/roomGeometry";
import { layoutPlanks } from "./plankLayout";
import { layoutPattern, patternPitch } from "./patternLayout";
import { priceFloor, validateQuote } from "./pricing";

export const presets = {
  metric: [[1215, 165], [1285, 192], [1380, 193], [1800, 220]],
  imperial: [[48, 6], [48, 7.5], [48, 8], [60, 9]],
};
export const patternPresets = {
  metric: [[450, 90], [600, 120], [750, 125], [900, 150]],
  imperial: [[18, 3], [24, 5], [30, 5], [36, 6]],
};
export const isParquet = spec => spec.pattern === "herringbone" || spec.pattern === "chevron";
export const directions = ["horizontal", "vertical"];
export const maxOptions = 3;
const dimensions = ["length", "width", "minEnd", "stagger", "minWidth", "kerf"];

export function example(lang) {
  const us = lang === "en";
  return {
    unit: us ? "imperial" : "metric", currency: us ? "$" : "¥", spare: "5",
    room: { width: us ? "14" : "4", height: us ? "10" : "3", margin: us ? "3/8" : "10" },
    plans: [{
      spec: {
        pattern: "straight", angle: 45,
        length: us ? "48" : "1285", width: us ? "8" : "192", minEnd: us ? "12" : "300",
        stagger: us ? "12" : "300", minWidth: us ? "2" : "60", kerf: "0", reuse: true,
      },
      quote: {
        packing: "paired", pack: us ? "8" : "9", price: us ? "2.49" : "180", by: us ? "ft2" : "box",
        quoted: "", labor: "", laborBy: "net", underlay: "", trim: "", extras: "",
        basis: us ? "ft2" : "m2", sample: true,
      },
    }],
  };
}

// Straight and patterned products usually have different stock sizes. Keep
// both editable sets, including user-entered limits, when switching back.
export function switchPattern(plan, pattern, unit) {
  const { spec, quote, alternate } = plan;
  if (spec.pattern === pattern) return {};
  if (isParquet(spec) && pattern !== "straight") return { spec: { ...spec, pattern } };
  const [length, width] = patternPresets[unit][1];
  const next = alternate?.spec || {
    ...spec, minEnd: unit === "metric" ? "10" : "3/8", minWidth: unit === "metric" ? "10" : "3/8",
    along: 0, across: 0,
    ...(!spec.customSize && { length: String(length), width: String(width) }),
  };
  const pack = alternate?.pack ?? (quote.customPack ? quote.pack : "12");
  return {
    spec: { ...next, pattern }, quote: { ...quote, pack },
    alternate: { spec, pack: quote.pack },
  };
}

// Only physical dimensions change. A quote per ft² remains a quote per ft².
export function changeUnits(data, unit) {
  if (unit === data.unit) return data;
  function convert(value, scale = "tileScale") {
    const distance = measure(value, units[data.unit][scale]);
    if (!Number.isFinite(distance)) return value;
    return String(rounded(distance / units[unit][scale], 7));
  }
  const convertSpec = spec => ({
    ...spec, ...Object.fromEntries(dimensions.map(k => [k, convert(spec[k])])),
  });
  const roomDistance = n => convert(n, "roomScale");
  const { room } = data;
  return {
    ...data, unit,
    room: {
      ...room, width: roomDistance(room.width), height: roomDistance(room.height),
      margin: convert(room.margin), ...convertRoomExtras(room, roomDistance),
    },
    plans: data.plans.map(plan => ({
      ...plan, spec: convertSpec(plan.spec),
      ...(plan.alternate && { alternate: { ...plan.alternate, spec: convertSpec(plan.alternate.spec) } }),
    })),
  };
}

const between = (v, min, max) => v >= min && v <= max;

export function floorShape(room, unit) {
  const { roomScale, tileScale } = units[unit];
  const width = measure(room.width, roomScale);
  const height = measure(room.height, roomScale);
  const margin = measure(room.margin, tileScale);
  const invalid = ["width", "height"].filter(k => !between(measure(room[k], roomScale), 10000, 100000000));
  if (invalid.length) return { error: "badRoom", invalid };
  if (!between(margin, 0, 100000) || 2 * margin >= Math.min(width, height)) return { error: "badMargin", invalid: ["margin"] };
  const shape = roomGeometry(room, width, height, margin, roomScale);
  return { width, height, margin, ...shape };
}

export function planFloor(shape, spec, unit) {
  if (!spec || shape.error) return { error: shape.error };
  const sizes = Object.fromEntries(dimensions.map(k => [k, measure(spec[k], units[unit].tileScale)]));
  const { length, width, minEnd, stagger, minWidth, kerf } = sizes;
  if (!between(length, 100000, 10000000)) return { error: "badLength", invalid: ["length"] };
  if (!between(width, 20000, 2000000) || width > length) return { error: "badWidth", invalid: ["width"] };
  const parquet = isParquet(spec);
  if (parquet && width >= length) return { error: "badPattern", invalid: ["length", "width"] };
  if (!between(minEnd, 0, length)) return { error: parquet ? "badCutLength" : "badEnd", invalid: ["minEnd"] };
  if (!parquet && !between(stagger, 0, length / 2)) return { error: "badStagger", invalid: ["stagger"] };
  if (!between(minWidth, 0, width)) return { error: parquet ? "badCutWidth" : "badMinWidth", invalid: ["minWidth"] };
  if (!parquet && !between(kerf, 0, 20000)) return { error: "badKerf", invalid: ["kerf"] };

  const options = { ...sizes, surface: shape.surface };
  if (parquet) {
    options.pattern = spec.pattern;
    options.angle = spec.pattern === "chevron" ? spec.angle : 45;
    const pitch = patternPitch(options);
    options.along = Math.round((spec.along || 0) * pitch.pitchAlong);
    options.across = Math.round((spec.across || 0) * pitch.pitchAcross);
  }
  const layouts = directions.map(direction => parquet
    ? { ...layoutPattern({ ...options, direction }), along: options.along, across: options.across }
    : layoutPlanks({ ...options, reuse: spec.reuse, direction }));
  const failed = layouts.find(r => r.error);
  if (failed) return { error: failed.error };
  return {
    ...sizes, area: shape.area,
    layouts: layouts.map(layout => {
      // Unopened spare stock and carton overage are still usable whole planks.
      const stock = layout.used * length * width;
      const waste = Math.max(0, stock - layout.area);
      return {
        ...layout, waste, wastePercent: rounded(100 * waste / stock, 1),
        flagged: layout.rows.filter(row => row.short || row.clash || row.narrow).length,
      };
    }),
  };
}

export function compareDirections(plan, quote, spare) {
  if (plan.error || !quote) return plan;
  const percent = decimal(spare);
  if (!between(percent, 0, 100)) return { error: "badSpare" };
  const error = validateQuote(quote);
  if (error) return { error };
  const { length, width, area } = plan;
  const options = plan.layouts.map(layout => ({
    ...layout, ...priceFloor({
      used: layout.used, usedA: layout.usedA, usedB: layout.usedB, length, width, area, spare: percent, quote,
    }),
  }));
  const failed = options.find(option => option.error);
  if (failed) return { error: failed.error };
  const [a, b] = options;
  // Favor runnable layouts before saving cartons. Ties retain the user's choice.
  const difference = Number(!!a.flagged) - Number(!!b.flagged) || a.flagged - b.flagged ||
    a.boxes - b.boxes || a.used - b.used || a.cuts - b.cuts;
  return { ...plan, options, preferred: difference > 0 ? 1 : 0, tied: !difference };
}

export const areaLabel = basis => basis === "m2" ? "m²" : "ft²";
export const money = (value, currency) => value == null ? "—" : currency + value.toLocaleString("en-US", {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});

export function format(unit) {
  const u = units[unit];
  const size = n => rounded(n / u.tileScale, unit === "metric" ? 3 : 5);
  return {
    size,
    board: n => size(n) + " " + u.tile,
    room: n => rounded(n / u.roomScale, 5) + " " + u.room,
    area: n => rounded(n / u.roomScale ** 2, 3) + " " + u.area,
  };
}

export const feeLabel = key => key === "labor" || key === "underlay" ? key + "Cost" : key;
