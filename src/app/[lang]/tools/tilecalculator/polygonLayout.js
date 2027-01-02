import ClipperLib from "clipper-lib";
import { makePattern } from "./patterns";
import { roomGeometry } from "./roomGeometry";

const { Clipper, PolyType, ClipType } = ClipperLib;
const bounds = path => Clipper.GetBounds([path]);
const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

function crossesBox({ box, a, dx, dy }, tile, center) {
  if (!overlaps(box, tile)) return false;
  if (!dx || !dy) return true;
  // For a diagonal wall its bounding box alone can cover the whole room.
  // Project onto the wall normal to reject tiles wholly on either side.
  const distance = Math.abs(dx * (center.Y - a.Y) - dy * (center.X - a.X));
  const radius = (Math.abs(dx) * (tile.bottom - tile.top) + Math.abs(dy) * (tile.right - tile.left)) / 2;
  return distance <= radius;
}

// Most tiles lie entirely inside or outside. Only call the polygon clipper
// where an outline (including a hole) could actually intersect a tile.
export function cutter(surface) {
  const contours = surface.map(path => ({
    path, box: bounds(path),
    segments: path.map((a, i) => {
      const b = path[(i + 1) % path.length];
      return { box: bounds([a, b]), a, dx: b.X - a.X, dy: b.Y - a.Y };
    }),
  }));
  return (tile, box) => {
    const relevant = contours.filter(contour => overlaps(contour.box, box));
    const center = { X: (box.left + box.right) / 2, Y: (box.top + box.bottom) / 2 };
    const crosses = relevant.some(({ segments }) => segments.some(edge => crossesBox(edge, box, center)));
    if (!crosses) {
      let inside = false;
      for (const { path } of relevant) if (Clipper.PointInPolygon(center, path)) inside = !inside;
      return inside ? [tile] : [];
    }
    const clipper = new Clipper();
    const paths = [];
    clipper.AddPath(tile, PolyType.ptSubject, true);
    for (const { path } of relevant) clipper.AddPath(path, PolyType.ptClip, true);
    clipper.Execute(ClipType.ctIntersection, paths);
    return paths;
  };
}

const areaOf = paths => Math.abs(paths.reduce((sum, path) => sum + Clipper.Area(path), 0));

function classify(piece, paths, box, secondary) {
  const area = areaOf(paths);
  if (!area) return null;
  const fullArea = Math.abs(Clipper.Area(piece));
  if (Math.abs(fullArea - area) < 0.5) return { paths, area, secondary, kind: "full" };
  const { left, right, top, bottom } = Clipper.GetBounds(paths);
  const w = right - left;
  const h = bottom - top;
  const fullW = box.right - box.left;
  const fullH = box.bottom - box.top;
  const narrow = w * 3 < fullW || h * 3 < fullH || area * 3 < fullArea;
  const kind = narrow ? "narrow" : "cut";
  const edge = Math.min(w < fullW ? w : Infinity, h < fullH ? h : Infinity);
  const key = [secondary ? "B" : "A", w, h, kind].join("-");
  return { paths, area, secondary, kind, w, h, edge, key };
}

function rotate(x, y, cos, sin) {
  return { X: x * cos - y * sin, Y: x * sin + y * cos };
}

// Transform the room back into repeat coordinates, then bound the row/column
// range of each motif independently. This includes tiles crossing the origin.
function ranges(cell, surface, ox, oy, cos, sin) {
  const clip = Clipper.GetBounds(surface.map(path =>
    path.map(p => rotate(p.X - ox, p.Y - oy, cos, -sin))));
  return cell.tiles.map(({ points, secondary = false }) => {
    const vertices = points.map(([X, Y]) => ({ X, Y }));
    const box = bounds(vertices);
    return {
      secondary, stockArea: Math.abs(Clipper.Area(vertices)),
      x0: Math.floor((clip.left - box.right) / cell.dx) + 1,
      x1: Math.ceil((clip.right - box.left) / cell.dx) - 1,
      y0: Math.floor((clip.top - box.bottom) / cell.dy) + 1,
      y1: Math.ceil((clip.bottom - box.top) / cell.dy) - 1,
      vertices: points.map(([x, y]) => rotate(x, y, cos, sin)),
    };
  });
}

export function polygonLayout({ room, width, height, margin, roomScale, plan, tw, th, grout, grid }) {
  const geometry = roomGeometry(room, width, height, margin, roomScale);
  if (geometry.error) return geometry;
  const { boundary, surface, area } = geometry;
  const pattern = plan.pattern || "straight";
  const cell = makePattern(pattern, tw, th, grout);
  if (cell.error) return cell;
  const radians = ((cell.angle || 0) + (plan.turned ? 90 : 0)) * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const first = bounds(cell.tiles[0].points.map(([a, b]) => rotate(a, b, cos, sin)));
  const centered = plan.align === "center";
  const origin = (low, high, roomLength, axis, reverse = false) => {
    if (!centered) return margin - low;
    if (axis) {
      // Turning clockwise puts the first staggered row at the right edge.
      if (reverse) return roomLength - margin - axis.runs[0].size - low;
      return margin + axis.runs[0].size - axis.tile - low;
    }
    return (roomLength - low - high) / 2;
  };
  const ox = origin(first.left, first.right, width, grid?.x, plan.turned);
  const oy = origin(first.top, first.bottom, height, grid?.y);
  const repeats = ranges(cell, surface, ox, oy, cos, sin);
  const estimate = repeats.reduce((n, rep) => n + (rep.x1 - rep.x0 + 1) * (rep.y1 - rep.y0 + 1), 0);
  if (!Number.isFinite(estimate) || estimate > 50000) return { error: "largeGrid" };
  const cutToRoom = cutter(surface);
  const pieces = [];
  const groups = new Map();
  let full = 0;
  let edge = Infinity;
  const stock = [];
  for (const { vertices, secondary, stockArea, x0, x1, y0, y1 } of repeats) {
    const index = Number(secondary);
    const item = stock[index] ??= { used: 0, stockArea, secondary };
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        const shift = rotate(i * cell.dx, j * cell.dy, cos, sin);
        const tile = vertices.map(p => ({ X: Math.round(p.X + ox + shift.X), Y: Math.round(p.Y + oy + shift.Y) }));
        const box = bounds(tile);
        if (box.right <= margin || box.left >= width - margin || box.bottom <= margin || box.top >= height - margin) continue;
        const paths = cutToRoom(tile, box);
        if (!paths.length) continue;
        const piece = classify(tile, paths, box, secondary);
        if (!piece) continue;
        if (pieces.length >= 12000) return { error: "largeGrid" };
        item.used++;
        pieces.push(piece);
        if (piece.kind === "full") full++;
        else {
          const { key, kind, w, h } = piece;
          edge = Math.min(edge, piece.edge);
          if (!groups.has(key)) groups.set(key, { key, kind, w, h, secondary, count: 0 });
          groups.get(key).count++;
        }
      }
    }
  }
  if (!pieces.length) return { error: "noTiles" };
  const cuts = Array.from(groups.values()).sort((a, b) => b.count - a.count);
  return {
    pieces, boundary, surface, cuts, full, stock, used: pieces.length, cut: pieces.length - full,
    area: area / roomScale ** 2, edge: Number.isFinite(edge) ? edge : null,
    narrow: cuts.some(g => g.kind === "narrow"),
  };
}
