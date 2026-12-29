import ClipperLib from "clipper-lib";
import { measure } from "./measurements";

const { Clipper, ClipperOffset, ClipType, PolyType, PolyFillType, JoinType, EndType } = ClipperLib;

export function convertRoomExtras(room, convert) {
  const patch = {};
  for (const key of ["notchWidth", "notchDepth", "notchOffset"]) {
    if (room[key] !== undefined) patch[key] = convert(room[key]);
  }
  if (room.points) patch.points = room.points.map(p => ({ x: convert(p.x), y: convert(p.y) }));
  if (room.openings) {
    patch.openings = room.openings.map(o => ({
      ...o, x: convert(o.x), y: convert(o.y), width: convert(o.width), height: convert(o.height),
    }));
  }
  return patch;
}

const path = pairs => pairs.map(([X, Y]) => ({ X, Y }));
const cross = (a, b, c) => (b.X - a.X) * (c.Y - a.Y) - (b.Y - a.Y) * (c.X - a.X);

function segmentsMeet(a, b, c, d) {
  for (const axis of ["X", "Y"]) {
    if (Math.max(a[axis], b[axis]) < Math.min(c[axis], d[axis]) ||
        Math.max(c[axis], d[axis]) < Math.min(a[axis], b[axis])) return false;
  }
  return cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0;
}

// A touching edge would split the floor or invert a section of the winding.
function simplePolygon(points) {
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const c = points[(i + 2) % n];
    if (cross(a, b, c) === 0 && (b.X - a.X) * (c.X - b.X) + (b.Y - a.Y) * (c.Y - b.Y) <= 0) return false;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsMeet(a, b, points[j], points[(j + 1) % n])) return false;
    }
  }
  return Clipper.Area(points) !== 0;
}

function outline(room, w, h, scale) {
  if (room.shape === "custom") {
    if (!room.closed || room.points?.length < 3 || !room.points) return { error: "openPolygon" };
    const points = room.points.map(p => ({ X: measure(p.x, scale), Y: measure(p.y, scale) }));
    if (!points.every(p => p.X >= 0 && p.X <= w && p.Y >= 0 && p.Y <= h) || !simplePolygon(points)) {
      return { error: "badPolygon" };
    }
    return Clipper.Orientation(points) ? points : points.reverse();
  }
  if (room.shape !== "l" && room.shape !== "u") return path([[0, 0], [w, 0], [w, h], [0, h]]);
  const a = measure(room.notchWidth, scale);
  const b = measure(room.notchDepth, scale);
  if (!(a > 0 && b > 0 && a < w && b < h)) return { error: "badNotch" };
  if (room.shape === "l") {
    const corner = room.corner || "tr";
    const vertices = [[0, 0], [w - a, 0], [w - a, b], [w, b], [w, h], [0, h]];
    const result = path(vertices.map(([x, y]) => [corner.endsWith("l") ? w - x : x, corner.startsWith("b") ? h - y : y]));
    return Clipper.Orientation(result) ? result : result.reverse();
  }
  const x = measure(room.notchOffset, scale);
  if (!(x > 0 && x + a < w)) return { error: "badNotch" };
  const vertices = [[0, 0], [x, 0], [x, b], [x + a, b], [x + a, 0], [w, 0], [w, h], [0, h]];
  return room.side === "bottom" ? path(vertices.map(([px, py]) => [px, h - py])).reverse() : path(vertices);
}

function openingPath(o, width, height, scale) {
  const x = measure(o.x, scale);
  const y = measure(o.y, scale);
  const w = measure(o.width, scale);
  const h = o.shape === "circle" ? w : measure(o.height, scale);
  if (!(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= height)) return null;
  if (o.shape !== "circle") return path([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  // 96 sides keep the relative area error below 0.08% before integer rounding.
  return Array.from({ length: 96 }, (_, i) => {
    const angle = i * Math.PI / 48;
    return { X: x + Math.round(w * (1 + Math.cos(angle)) / 2), Y: y + Math.round(w * (1 + Math.sin(angle)) / 2) };
  });
}

// All coordinates are integer µm from the upper left of the drawing.
// The signed hole contours must be retained when intersecting individual tiles.
export function roomGeometry(room, width, height, margin, roomScale) {
  const outer = outline(room, width, height, roomScale);
  if (outer.error) return outer;
  const openings = (room.openings || []).map(o => openingPath(o, width, height, roomScale));
  if (openings.some(o => !o)) return { error: "badOpening" };

  let boundary = [outer];
  if (openings.length) {
    const clipper = new Clipper();
    clipper.AddPath(outer, PolyType.ptSubject, true);
    clipper.AddPaths(openings, PolyType.ptClip, true);
    boundary = [];
    // Shared cuts must be removed once, even when two exclusions overlap.
    clipper.Execute(ClipType.ctDifference, boundary, PolyFillType.pftNonZero, PolyFillType.pftNonZero);
  }
  const area = boundary.reduce((total, part) => total + Clipper.Area(part), 0);
  if (area <= 0) return { error: "emptyRoom" };
  if (!margin) return { boundary, surface: boundary, area };

  const offset = new ClipperOffset();
  offset.AddPaths(boundary, JoinType.jtMiter, EndType.etClosedPolygon);
  const surface = [];
  offset.Execute(surface, -margin);
  return surface.length ? { boundary, surface, area } : { error: "badMargin" };
}
