import { rounded, units } from "./tileLayout";

export const palette = {
  full: { fill: "#dbeafe", stroke: "#6394d9" },
  cut: { fill: "#fef0cb", stroke: "#d4952e" },
  narrow: { fill: "#ffe1df", stroke: "#db5353" },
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
  for (const run of axis.runs) {
    if (run.size === axis.tile) continue;
    const middle = run.start + run.size / 2;
    const center = (margin + (reverse ? axis.length - middle : middle)) * scale;
    // When only two slim pieces fit, one label suffices for equal cuts.
    if (run.start > 0 && axis.length * scale < 140 && run.size === axis.runs[0].size) continue;
    const ink = run.size * 3 < axis.tile ? "#b91c1c" : "#92400e";
    ctx.fillStyle = ink;
    ctx.fillRect(center - 0.5, 2, 1, 8);
    label(ctx, fmt.length(run.size), center, 21, 12, ink, "center", 78);
  }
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

export function downloadPlan(data, results, tr) {
  const { currency, unit, plans, room } = data;
  const fmt = dimensions(unit);
  const width = results.length === 1 ? 820 : 530 * results.length + 30;
  const height = 1000;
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
  label(ctx, tr("title"), 32, 40, 28, dark, "left");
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
    ctx.fillRect(0, 0, card, 790);
    const left = (text, y, size = 17, color = muted) => label(ctx, text, 24, y, size, color, "left", card - 48);
    const pair = (name, value, y, color = dark) => {
      label(ctx, name, 24, y, 16, muted, "left", card * 0.39);
      label(ctx, value, card - 24, y, 18, color, "right", card * 0.5);
    };
    left(tr("option", { id: "ABC"[i] }) + "   ·   " + fmt.size(r.x.tile, r.y.tile), 34, 22, dark);
    left(tr(plan.align) + "    ·    " + tr("grout") + " " + fmt.length(r.grout), 68);
    ctx.save();
    ctx.translate(0, 94);
    drawPlan(ctx, card, 312, r, unit, "", false, tr("dense"));
    ctx.restore();
    left(tr("grid", { x: r.x.count, y: r.y.count }) + "    ·    " + tr("counts", { full: r.full, cut: r.cut }), 424);
    pair(tr("pack"), r.pack, 467);
    pair(tr("quote"), r.price === null ? "—" : currency + r.price + " " + tr(plan.by), 500);
    pair(tr("buy"), tr("order", { boxes: r.boxes, tiles: r.bought }), 533, blue);
    pair(tr("total"), money(r.cost, currency), 566, blue);
    left(tr("cutList"), 620, 18, dark);
    if (!r.cuts.length) left(tr("noCut"), 659);
    r.cuts.forEach((g, index) => {
      const text = fmt.size(g.w, g.h) + "   ×   " + g.count;
      left(text + (g.kind === "narrow" ? "   ·   " + tr("narrow") : ""), 659 + index * 35, 17,
        g.kind === "narrow" ? "#b91c1c" : "#92400e");
    });
    ctx.restore();
  });
  label(ctx, tr("estimate"), 30, 940, 16, muted, "left", width - 60);
  label(ctx, "gallery.selfboot.cn", 30, 973, 15, blue, "left");
  const link = document.createElement("a");
  link.download = "tile-layout.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}
