import { decimal, units } from "../tilecalculator/measurements";

const square = { m2: units.metric.roomScale ** 2, ft2: units.imperial.roomScale ** 2 };
const blank = value => value == null || String(value).trim() === "";
const validRate = value => blank(value) || decimal(value) <= 1_000_000;
const validPack = count => Number.isInteger(count) && count >= 1 && count <= 10_000;

export function validateQuote({ pack, price, quoted, by = "box", basis = "m2", laborBy = "net", ...fees }) {
  if (!validPack(decimal(pack))) return "badPack";
  if (!blank(quoted) && (!Number.isInteger(decimal(quoted)) || decimal(quoted) > 1_000_000)) return "badQuoted";
  if (!validRate(price) || !["box", "plank", "m2", "ft2"].includes(by)) return "badPrice";
  if (!["m2", "ft2"].includes(basis) || !["net", "bought"].includes(laborBy) ||
      ![fees.labor, fees.underlay, fees.trim, fees.extras].every(validRate)) return "badCosts";
  return null;
}

export function estimatePack(coverage, basis, length, width) {
  if (!(length > 0 && width > 0)) return null;
  const count = decimal(coverage) * square[basis] / (length * width);
  const pack = Math.round(count);
  // Printed coverage is often rounded. Reject ambiguity beyond 1% or a tenth of a plank.
  return validPack(pack) && Math.abs(count - pack) <= Math.min(0.1, pack / 100) + 1e-10 ? pack : null;
}

// Rates may have fractions of a cent. Multiply before rounding, once per invoice line.
function cents(rate, quantity = 1, scale = 1) {
  if (blank(rate)) return 0n;
  const [whole, fraction = ""] = String(rate).trim().split(".");
  const numerator = BigInt(whole + fraction) * 100n * BigInt(quantity);
  const denominator = (10n ** BigInt(fraction.length)) * BigInt(scale);
  return (numerator + denominator / 2n) / denominator;
}

// At 2^46 currency units, adjacent Numbers are 0.015625 apart, wider than one cent.
const centLimit = (2n ** 46n) * 100n;
const money = value => value == null ? null : Number(value) / 100;

function orderPlanks(used, usedA, usedB, percentage, pack, packing = "paired") {
  // Suppress float noise when a decimal percentage gives a whole plank.
  const spares = count => Math.ceil(Number((count * percentage / 100).toPrecision(15)));
  const handed = usedA !== undefined || usedB !== undefined;
  if (handed && (![usedA, usedB].every(n => Number.isSafeInteger(n) && n >= 0) || usedA + usedB !== used)) {
    return { error: "badPack" };
  }
  if (!handed || packing === "universal") {
    const reserve = spares(used);
    return { reserve, boxes: Math.ceil((used + reserve) / pack) };
  }

  // A left-hand spare cannot replace a right-hand plank, even in a mixed box.
  const reserveA = spares(usedA);
  const reserveB = spares(usedB);
  const needA = usedA + reserveA;
  const needB = usedB + reserveB;
  const stock = { reserveA, reserveB, reserve: reserveA + reserveB };
  if (packing === "paired") {
    if (pack % 2) return { error: "badPairPack" };
    const half = pack / 2;
    const boxes = Math.ceil(Math.max(needA, needB) / half);
    return { ...stock, boxes, boughtA: boxes * half, boughtB: boxes * half };
  }
  if (packing !== "separate") return { error: "badPack" };
  const boxesA = Math.ceil(needA / pack);
  const boxesB = Math.ceil(needB / pack);
  return { ...stock, boxesA, boxesB, boxes: boxesA + boxesB, boughtA: boxesA * pack, boughtB: boxesB * pack };
}

export function priceFloor({ used, usedA, usedB, area, length, width, spare, quote }) {
  const percentage = typeof spare === "number" ? spare : decimal(spare);
  if (!(percentage >= 0 && percentage <= 100)) return { error: "badSpare" };
  const error = validateQuote(quote);
  if (error) return { error };
  const { price, by = "box", quoted, basis = "m2", laborBy = "net" } = quote;
  const pack = decimal(quote.pack);
  const order = orderPlanks(used, usedA, usedB, percentage, pack, quote.packing);
  if (order.error) return order;
  const { reserve, boxes } = order;
  const bought = boxes * pack;
  const boxArea = BigInt(length) * BigInt(width) * BigInt(pack);
  const purchased = boxArea * BigInt(boxes);
  const scale = square[basis];
  const quotedBoxes = blank(quoted) ? null : decimal(quoted);

  function materials(count) {
    if (blank(price)) return null;
    if (by === "box") return cents(price, count);
    if (by === "plank") return cents(price, count * pack);
    return cents(price, boxArea * BigInt(count), square[by]);
  }

  // Integer-coordinate polygons can have a half square micrometre of area.
  const netCost = rate => cents(rate, Math.round(area * 2), scale * 2);
  const material = materials(boxes);
  const labor = laborBy === "bought" ? cents(quote.labor, purchased, scale) : netCost(quote.labor);
  const underlay = netCost(quote.underlay);
  const trim = cents(quote.trim);
  const extras = cents(quote.extras);
  const total = material === null ? null : material + labor + underlay + trim + extras;
  const deltaCost = quotedBoxes === null || material === null ? null : materials(quotedBoxes) - material;
  if ([material, labor, underlay, trim, extras, total, deltaCost].some(
    value => value !== null && (value >= centLimit || value <= -centLimit)
  )) return { error: "costOverflow" };
  return {
    ...order, bought, extra: bought - used - reserve,
    netArea: area / scale, boughtArea: Number(purchased) / scale,
    material: money(material), labor: money(labor), underlay: money(underlay), trim: money(trim), extras: money(extras),
    total: money(total),
    delta: quotedBoxes === null ? null : quotedBoxes - boxes,
    deltaCost: money(deltaCost),
  };
}
