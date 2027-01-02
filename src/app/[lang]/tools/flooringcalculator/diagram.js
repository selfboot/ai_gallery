import { format, money, feeLabel } from "./floor";
import { units, rounded } from "../tilecalculator/measurements";

export const palette = {
  whole: ["#dbeafe", "#6596d7"],
  cut: ["#ffedca", "#d59942"],
  reused: ["#b8ebdf", "#269783"],
  flagged: ["#ffe2df", "#d85b51"],
};
export const marked = row => row.short || row.clash || row.narrow;
export const kind = piece => piece.reused ? "reused" : piece.cut ? "cut" : "whole";
export const warnings = (row, tr) => ["short", "clash", "narrow"].filter(k => row[k]).map(k => tr(k)).join(" · ");

// Screen and image export share a coordinate system. Group by row and fill
// so that the interactive SVG stays small even for thousands of planks.
export function diagram(shape, layout) {
  const scale = Math.min(720 / shape.width, 438 / shape.height);
  const w = shape.width * scale;
  const h = shape.height * scale;
  const left = (820 - w) / 2;
  const top = (540 - h) / 2;
  const x = n => rounded(left + n * scale, 3);
  const y = n => rounded(top + n * scale, 3);
  const trace = paths => paths.map(path =>
    "M" + path.map(p => x(p.X) + " " + y(p.Y)).join("L") + "Z").join("");
  const rows = layout.rows.map(row => {
    const groups = {};
    for (const piece of row.pieces) {
      const style = kind(piece);
      groups[style] = (groups[style] || "") + trace(piece.paths);
    }
    return { groups, flagged: marked(row) };
  });
  return { w, h, left, top, rows, outline: trace(shape.boundary) };
}

export function cutCsv(layout, unit, tr) {
  const fmt = format(unit);
  const suffix = " (" + units[unit].tile + ")";
  const rows = [[tr("direction"), tr("row"), tr("run"), tr("piece"), tr("source"), tr("type"),
    tr("pieceLength") + suffix, tr("pieceWidth") + suffix, tr("offset") + suffix, tr("check"), tr("coords") + suffix]];
  layout.rows.forEach((row, i) => {
    row.pieces.forEach((p, j) => {
      const coords = p.paths.map(path => path.map(({ X, Y }) => fmt.size(X) + " " + fmt.size(Y)).join(" | ")).join(" / ");
      rows.push([tr(layout.direction), i + 1, p.run, j + 1, p.source, tr(kind(p)),
        fmt.size(p.length), fmt.size(p.width), fmt.size(p.offset), warnings(row, tr), coords]);
    });
  });
  return rows.map(row => row.map(v => '"' + String(v).replaceAll('"', '""') + '"').join(",")).join("\r\n");
}

function save(blob, name) {
  if (!blob) throw new Error("Missing file");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

export function downloadCuts(layout, unit, tr) {
  save(new Blob(["\uFEFF", cutCsv(layout, unit, tr)], { type: "text/csv;charset=utf-8" }),
    "floor-cuts-" + layout.direction + ".csv");
}

export function deltaText(r, tr, currency) {
  if (r.delta === null) return "";
  if (r.delta === 0) return tr("match");
  return tr(r.delta > 0 ? "over" : "under", { count: tr("boxes", { n: Math.abs(r.delta) }) }) +
    (r.deltaCost === null ? "" : " · " + tr("difference", { value: money(Math.abs(r.deltaCost), currency) }));
}

export function downloadPlan({ shape, plan, layout, unit, currency, quote, spare, tr }) {
  const canvas = document.createElement("canvas");
  canvas.width = 1840;
  canvas.height = 2600;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  const fmt = format(unit);
  const ink = "#0f172a", muted = "#475569", blue = "#1d4ed8";
  function text(value, x, y, size = 18, color = ink, max = 820, align = "left") {
    ctx.font = "600 " + size + "px system-ui, sans-serif";
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, max);
  }
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 920, 1300);
  text(tr("title") + "  ·  " + tr(layout.direction), 50, 64, 30);
  text([fmt.room(shape.width) + " × " + fmt.room(shape.height), tr("area") + " " + fmt.area(shape.area),
    fmt.board(plan.length) + " × " + fmt.board(plan.width), tr("gap") + " " + fmt.board(shape.margin)].join("    ·    "), 50, 104, 18, muted);
  const graph = diagram(shape, layout);
  ctx.save();
  ctx.translate(50, 118);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, 820, 540);
  for (const row of graph.rows) {
    for (const [key, path] of Object.entries(row.groups)) {
      const outline = new Path2D(path);
      ctx.fillStyle = palette[key][0];
      ctx.strokeStyle = palette[row.flagged ? "flagged" : key][1];
      ctx.lineWidth = row.flagged ? 2 : 1;
      ctx.fill(outline, "evenodd");
      ctx.stroke(outline);
    }
  }
  ctx.strokeStyle = muted;
  ctx.lineWidth = 1.2;
  ctx.stroke(new Path2D(graph.outline));
  text(fmt.room(shape.width), 410, graph.top - 14, 17, muted, 550, "center");
  ctx.translate(graph.left - 16, 270);
  ctx.rotate(-Math.PI / 2);
  text(fmt.room(shape.height), 0, 0, 17, muted, 400, "center");
  ctx.restore();
  Object.entries(palette).forEach(([key, colors], i) => {
    ctx.fillStyle = colors[0];
    ctx.fillRect(52 + i * 207, 683, 16, 16);
    ctx.strokeStyle = colors[1];
    ctx.strokeRect(52 + i * 207, 683, 16, 16);
    text(tr(key), 76 + i * 207, 698, 16, muted, 167);
  });
  text(tr("order", { boxes: layout.boxes, bought: layout.bought }) + "    ·    " +
    tr(quote.sample ? "sampleTotal" : "total") + " " + money(layout.total, currency), 50, 757, 27, blue);
  text(tr("equation", { used: layout.used, reserve: layout.reserve, extra: layout.extra, bought: layout.bought }), 50, 797);
  text([tr("perBox", { n: quote.pack }), tr("spare") + " " + spare + "%", tr("price") + " " +
    (layout.material === null ? "—" : currency + quote.price + " " + tr(quote.by))].join("   ·   "), 50, 834, 17, muted);
  text(tr("stats", { rows: layout.rows.length, cuts: layout.cuts, reused: layout.reused }) +
    "   ·   " + tr("flagCount", { n: layout.flagged }), 50, 870, 17, layout.flagged ? "#b91c1c" : muted);
  text(["minEnd", "stagger", "minWidth", "kerf"].map(k => tr(k) + " " + fmt.board(plan[k])).join("   ·   "), 50, 906, 17, muted);
  text([tr("installed") + " " + fmt.area(layout.area),
    tr("waste") + " " + fmt.area(layout.waste) + " (" + layout.wastePercent + "%)", tr("boughtArea") + " " +
    fmt.area(plan.length * plan.width * layout.bought)].join("   ·   "), 50, 942, 17, muted);
  ["material", "labor", "underlay", "trim", "extras"].forEach((k, i) => {
    const x = 50 + (i % 2) * 420, y = 990 + Math.floor(i / 2) * 38;
    text(tr(feeLabel(k)), x, y, 17, muted, 185);
    text(money(layout[k], currency), x + 380, y, 18, ink, 175, "right");
  });
  text(deltaText(layout, tr, currency), 50, 1120, 19, blue);
  text(tr("siteCheck"), 50, 1180, 16, muted);
  text("gallery.selfboot.cn", 50, 1240, 17, blue);
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    try {
      save(blob, "floor-plan-" + layout.direction + ".png");
      resolve();
    } catch (error) {
      reject(error);
    }
  }, "image/png"));
}
