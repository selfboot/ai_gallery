import { rounded, units } from "./measurements";

export const palette = {
  full: { fill: "#dbeafe", stroke: "#6394d9" },
  cut: { fill: "#fef0cb", stroke: "#d4952e" },
  narrow: { fill: "#ffe1df", stroke: "#db5353" },
  secondary: { fill: "#b7eee1", stroke: "#168775" },
};

export function dimensions(unit) {
  const u = units[unit];
  const show = n => rounded(n / u.tileScale, unit === "metric" ? 4 : 5);
  return {
    room: n => rounded(n / u.roomScale, 5) + " " + u.room,
    length: n => show(n) + " " + u.tile,
    size: (w, h) => show(w) + " × " + show(h) + " " + u.tile,
    area: n => rounded(n, 4) + " " + u.area,
  };
}

export const money = (n, symbol) => n === null ? "—" : symbol + n.toLocaleString("en-US", {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});

function label(ctx, text, x, y, fontSize, ink, align = "center", maxWidth = 2000) {
  ctx.fillStyle = ink;
  ctx.font = "600 " + fontSize + "px system-ui, sans-serif";
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y, maxWidth);
}

function dimensionLine(ctx, size, caption) {
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size, 0);
  for (const end of [0, size]) {
    ctx.moveTo(end, -5);
    ctx.lineTo(end, 8);
    ctx.moveTo(end - 3, 3);
    ctx.lineTo(end + 3, -3);
  }
  ctx.stroke();
  label(ctx, caption, size / 2, -13, 13, "#334155");
}

function markEdges(ctx, axis, scale, margin, fmt, reverse = false) {
  const span = (axis.length + 2 * margin) * scale;
  const labelWidth = 78;
  // Leave space for the perpendicular label at a shared corner. The tick
  // stays at the actual cut even when its caption has to move inward.
  const inset = Math.min(span / 2, labelWidth / 2);
  for (const run of axis.runs) {
    if (run.size === axis.tile) continue;
    const middle = run.start + run.size / 2;
    const center = (margin + (reverse ? axis.length - middle : middle)) * scale;
    // When only two slim pieces fit, one label suffices for equal cuts.
    if (run.start > 0 && axis.length * scale < 2 * labelWidth + 8 && run.size === axis.runs[0].size) continue;
    const ink = run.size * 3 < axis.tile ? "#b91c1c" : "#92400e";
    ctx.fillStyle = ink;
    ctx.fillRect(center - 0.5, 2, 1, 8);
    const labelX = Math.max(inset, Math.min(span - inset, center));
    label(ctx, fmt.length(run.size), labelX, 21, 12, ink, "center", labelWidth);
  }
}

function outline(ctx, paths, scale) {
  ctx.beginPath();
  for (const path of paths) {
    ctx.moveTo(path[0].X * scale, path[0].Y * scale);
    for (let i = 1; i < path.length; i++) ctx.lineTo(path[i].X * scale, path[i].Y * scale);
    ctx.closePath();
  }
}

function drawPieces(ctx, result, scale, focus, mini) {
  outline(ctx, result.boundary, scale);
  ctx.fillStyle = "white";
  ctx.fill("evenodd");
  const line = Math.min(mini ? 0.7 : 1, Math.max(0.25, Math.min(result.x.tile, result.y.tile) * scale / 9));
  for (const piece of result.pieces) {
    const selected = focus === piece.key;
    const ink = palette[piece.secondary && piece.kind === "full" ? "secondary" : piece.kind];
    ctx.globalAlpha = focus && !selected ? 0.3 : 1;
    outline(ctx, piece.paths, scale);
    ctx.fillStyle = selected ? "#fbbf24" : ink.fill;
    ctx.fill("evenodd");
    ctx.strokeStyle = selected ? "#9a3412" : ink.stroke;
    ctx.lineWidth = selected ? 1.6 : line;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  outline(ctx, result.boundary, scale);
  ctx.lineWidth = mini ? 0.7 : 1.3;
  ctx.strokeStyle = "#475569";
  ctx.stroke();
}

// The same drawing routine renders the interactive plan, comparison and PNG.
// Draw whole runs first, then joints. Very dense mosaics never require a
// draw call per tile. Only joints that can be resolved on screen are drawn.
export function drawPlan(ctx, width, height, result, unit, focus = "", mini = false, denseLabel = "") {
  const { width: w, height: h, margin, grout, blocks } = result;
  const pad = mini ? 8 : 48;
  const scale = Math.min((width - pad * 2) / w, (height - pad * 2) / h);
  if (scale <= 0) return;
  const planW = w * scale;
  const planH = h * scale;
  let simplified = false;
  ctx.save();
  ctx.translate((width - planW) / 2, (height - planH) / 2);
  if (!mini) {
    const fmt = dimensions(unit);
    ctx.save();
    ctx.translate(0, -12);
    dimensionLine(ctx, planW, fmt.room(w));
    ctx.restore();
    ctx.save();
    ctx.translate(-12, planH);
    ctx.rotate(-Math.PI / 2);
    dimensionLine(ctx, planH, fmt.room(h));
    ctx.restore();
    if (!result.pieces) {
      ctx.save();
      ctx.translate(0, planH);
      markEdges(ctx, result.x, scale, margin, fmt);
      ctx.restore();
      ctx.save();
      ctx.translate(planW, planH);
      ctx.rotate(-Math.PI / 2);
      markEdges(ctx, result.y, scale, margin, fmt, true);
      ctx.restore();
    }
  }
  if (result.pieces) {
    drawPieces(ctx, result, scale, focus, mini);
    ctx.restore();
    return;
  }
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, planW, planH);
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, planW, planH);
  ctx.translate(margin * scale, margin * scale);
  const inset = mini ? 0.35 : 0.75;
  for (const { col, row, key, kind } of blocks) {
    const x = col.start * scale;
    const y = row.start * scale;
    const bw = (col.repeat * (col.size + grout) - grout) * scale;
    const bh = (row.repeat * (row.size + grout) - grout) * scale;
    const selected = focus === key;
    ctx.save();
    if (focus && !selected) ctx.globalAlpha = 0.35;
    const { fill, stroke } = palette[kind];
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = selected ? "#92400e" : stroke;
    ctx.lineWidth = selected ? 2 : mini ? 0.7 : 1;
    ctx.strokeRect(x + inset, y + inset, Math.max(0, bw - 2 * inset), Math.max(0, bh - 2 * inset));
    if (kind === "narrow") {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, bw, bh);
      ctx.clip();
      ctx.globalAlpha *= 0.48;
      ctx.beginPath();
      for (let d = -bh; d < bw; d += 8) {
        ctx.moveTo(x + d, y + bh);
        ctx.lineTo(x + d + bh, y);
      }
      ctx.stroke();
      ctx.restore();
    }
    for (const axis of [col, row]) {
      const pitch = (axis.size + grout) * scale;
      if (axis.repeat === 1) continue;
      if (pitch < 3) {
        simplified = true;
        continue;
      }
      ctx.save();
      ctx.translate(x, y);
      if (axis === row) ctx.transform(0, 1, 1, 0, 0, 0);
      ctx.beginPath();
      for (let i = 1; i < axis.repeat; i++) {
        const pos = i * pitch - grout * scale / 2;
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, axis === row ? bw : bh);
      }
      ctx.lineWidth = Math.max(mini ? 1 : 2, grout * scale + 1);
      ctx.stroke();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = Math.max(mini ? 0.6 : 1, grout * scale);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
  if (simplified && !mini && denseLabel) {
    label(ctx, denseLabel, width / 2, height - 8, 11, "#475569", "center", width - 16);
  }
}

export function planSize(result, fmt) {
  const { x, y } = result;
  return result.pattern === "pinwheel"
    ? fmt.length(x.tile) + " + " + fmt.length(y.tile)
    : fmt.size(x.tile, y.tile);
}

export function planTitle(result, plan, tr) {
  const align = plan.align === "center" && result.pattern !== "straight" ? "centerPattern" : plan.align;
  return [tr(result.pattern), ...(plan.turned ? [tr("turnLabel")] : []), tr(align)].join(" · ");
}

export function cutCsv(result, unit, tr) {
  const { tile, tileScale } = units[unit];
  const value = n => rounded(n / tileScale, 6);
  const dimension = key => tr(key) + " (" + tile + ")";
  const rows = [];
  if (!result.pieces) {
    // The rectangular fast path already groups equal cuts, even for huge mosaics.
    rows.push([dimension("cutWidth"), dimension("cutHeight"), tr("quantity"), tr("narrow")]);
    for (const cut of result.cuts) {
      rows.push([value(cut.w), value(cut.h), cut.count, tr(cut.kind === "narrow" ? "yes" : "no")]);
    }
  } else {
    rows.push([tr("piece"), tr("material"), tr("path"), dimension("boundingWidth"), dimension("boundingHeight"), dimension("coords")]);
    result.pieces.forEach((piece, i) => {
      if (piece.kind === "full") return;
      piece.paths.forEach((path, index) => {
        const points = path.map(({ X, Y }) => value(X) + " " + value(Y)).join(" | ");
        rows.push([i + 1, tr(piece.secondary ? "secondary" : "primary"), index + 1, value(piece.w), value(piece.h), points]);
      });
    });
  }
  return rows.map(row => row.map(cell => '"' + String(cell).replaceAll('"', '""') + '"').join(",")).join("\r\n");
}

export function downloadCuts(result, unit, tr) {
  const url = URL.createObjectURL(new Blob(["\uFEFF", cutCsv(result, unit, tr)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.download = "tile-cuts-" + result.pattern + ".csv";
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadPlan(data, results, tr) {
  const { currency, unit, plans, room } = data;
  const fmt = dimensions(unit);
  const width = results.length === 1 ? 820 : 530 * results.length + 30;
  const detailed = results.some(r => r.pieces);
  const height = detailed ? 1160 : 1000;
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(0, 0, width, height);
  const dark = "#0f172a";
  const muted = "#475569";
  const blue = "#1d4ed8";
  label(ctx, tr("title"), 32, 40, 28, dark, "left", width - 64);
  const first = results[0];
  const details = [fmt.room(first.width) + " × " + fmt.room(first.height), fmt.area(first.area),
    tr("margin") + " " + fmt.length(first.margin), tr("spare") + " " + Number(room.spare) + "%"];
  label(ctx, details.join("    ·    "), 32, 83, 17, muted, "left", width - 64);

  const card = (width - 30) / results.length - 20;
  results.forEach((r, i) => {
    const plan = plans[i];
    ctx.save();
    ctx.translate(25 + (card + 20) * i, 118);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, card, height - 210);
    const left = (text, y, size = 17, color = muted) => label(ctx, text, 24, y, size, color, "left", card - 48);
    const pair = (name, value, y, color = dark) => {
      label(ctx, name, 24, y, 16, muted, "left", card * 0.39);
      label(ctx, value, card - 24, y, 18, color, "right", card * 0.5);
    };
    left(tr("option", { id: "ABC"[i] }) + "   ·   " + planSize(r, fmt), 34, 22, dark);
    left(planTitle(r, plan, tr) + "    ·    " + tr("grout") + " " + fmt.length(r.grout), 68);
    ctx.save();
    ctx.translate(0, 94);
    drawPlan(ctx, card, 312, r, unit, "", false, tr("dense"));
    ctx.restore();
    const caption = r.pieces ? tr("placed", { n: r.used }) : tr("grid", { x: r.x.count, y: r.y.count });
    left(caption + "    ·    " + tr("counts", { full: r.full, cut: r.cut }), 424);
    if (r.orders.length === 2) {
      r.orders.forEach((o, j) => {
        const name = tr(o.secondary ? "secondary" : "primary");
        const size = o.secondary ? "  " + fmt.length(Math.sqrt(o.stockArea)) : "";
        pair(name + size, tr("order", { boxes: o.boxes, tiles: o.bought }), 466 + j * 55);
        const rate = o.price === null ? "—" : currency + o.price + " " + tr(o.by);
        left(tr("perBox", { n: o.pack }) + "    ·    " + rate + "    ·    " + money(o.cost, currency), 490 + j * 55, 15);
      });
    } else {
      pair(tr("pack"), r.pack, 467);
      pair(tr("quote"), r.price === null ? "—" : currency + r.price + " " + tr(plan.by), 500);
      pair(tr("buy"), tr("order", { boxes: r.boxes, tiles: r.bought }), 533, blue);
    }
    pair(tr(plan.samplePrice && r.cost !== null ? "priceExample" : "total"), money(r.cost, currency), 580, blue);
    left(r.pieces ? tr("cutExport", { count: r.cuts.length }) : tr("cutList"), 621, 18, dark);
    if (!r.cuts.length) left(tr("noCut"), 659);
    const limit = detailed ? 8 : 3;
    r.cuts.slice(0, limit).forEach((g, index) => {
      const prefix = g.secondary ? tr("secondary") + "  " : "";
      const text = prefix + fmt.size(g.w, g.h) + "   ×   " + g.count;
      left(text + (g.kind === "narrow" ? "   ·   " + tr("narrow") : ""), 659 + index * 32, 17,
        g.kind === "narrow" ? "#b91c1c" : "#92400e");
    });
    if (r.cuts.length > limit) left(tr("otherCuts", { n: r.cuts.length - limit }), 915, 15);
    ctx.restore();
  });
  label(ctx, tr(detailed ? "patternEstimate" : "estimate"), 30, height - 60, 16, muted, "left", width - 60);
  label(ctx, "gallery.selfboot.cn", 30, height - 27, 15, blue, "left");
  const link = document.createElement("a");
  link.download = results.length > 1 ? "tile-comparison.png" : "tile-layout.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}
