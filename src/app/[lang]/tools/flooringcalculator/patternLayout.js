import ClipperLib from "clipper-lib";
import { cutter } from "../tilecalculator/polygonLayout";

const { Clipper } = ClipperLib;
const areaOf = paths => Math.abs(paths.reduce((total, path) => total + Clipper.Area(path), 0));
const LIMIT = 12000;

// In this frame the V points down. A is the left arm, B the right.
// Vertices 0 → 1 follow the long edge from the outer end to the apex.
// Vertices 0 → 3 follow the end, square for herringbone, mitered for chevron.
function herringbone(length, width, x, y) {
  // Rotate the two orthogonal board axes by 45°. Round a station on each
  // axis once, before summing them. Rounding the finished corners instead
  // can shift a T-junction off its neighbour's edge by a micrometre.
  const project = t => Math.round(t * Math.SQRT1_2);
  const ox = Math.round(x - (length + width / 2) * Math.SQRT1_2);
  const oy = Math.round(y - length * Math.SQRT1_2);
  const point = (a, b) => ({ X: ox + project(a) + project(b), Y: oy + project(a) - project(b) });
  return {
    dx: length * Math.SQRT2, dy: width * Math.SQRT2,
    half: (length + width / 2) * Math.SQRT1_2,
    above: (length + width) * Math.SQRT1_2, below: width * Math.SQRT1_2,
    skew: 0,
    pair(i, j) {
      const a = i * length + j * width;
      const b = i * length - j * width;
      const joint = point(a + length, b);
      return [
        [point(a, b), joint, point(a + length, b + width), point(a, b + width)],
        [point(a + length, b + length), joint, point(a + length + width, b), point(a + length + width, b + length)],
      ];
    },
  };
}

function chevron(length, width, angle, x, y) {
  // The specified angle is between the long edge and the miter (V axis).
  // Thus 60° stock makes a 120° V. Width is measured normal to the long edge.
  const radians = angle * Math.PI / 180;
  const half = length * Math.sin(radians);
  const rise = length * Math.cos(radians);
  const dy = width / Math.sin(radians);
  return {
    dx: 2 * half, dy, half, above: rise + dy / 2, below: dy / 2, skew: 1 / Math.tan(radians),
    pair(i, j) {
      const point = (side, end) => ({
        X: Math.round(x + (2 * i + side) * half),
        Y: Math.round(y + (j + end - 0.5) * dy - (side ? rise : 0)),
      });
      return [-1, 1].map(side => [point(side, 0), point(0, 0), point(0, 1), point(side, 1)]);
    },
  };
}

// Invert the rounded stock parallelogram. In local coordinates X runs down
// the long edge, Y runs perpendicularly into the plank. For chevron both
// hands start at their outer acute corner. At Y = width the long edge
// spans [width * cot(angle), length + width * cot(angle)].
function stockCoordinates([a, b, , d], paths, length, width, skew) {
  const ux = b.X - a.X, uy = b.Y - a.Y;
  const vx = d.X - a.X, vy = d.Y - a.Y;
  const det = ux * vy - uy * vx;
  const clamp = n => Math.max(0, Math.min(1, n));
  return paths.map(path => path.map(p => {
    const x = p.X - a.X, y = p.Y - a.Y;
    const along = clamp((x * vy - y * vx) / det);
    const across = clamp((ux * y - uy * x) / det);
    const Y = Math.round(across * width);
    return { X: Math.round(along * length + skew * Y), Y };
  }));
}

function repeat({ length, width, pattern, angle = 45 }) {
  const sin = pattern === "herringbone" ? Math.SQRT1_2 : Math.sin(angle * Math.PI / 180);
  return { dy: width / sin, dx: 2 * length * sin };
}

// The UI uses whole micrometres, including for steps of an irrational pitch.
const roundedPitch = ({ dx, dy }) => ({ pitchAlong: Math.round(dy), pitchAcross: Math.round(dx) });
export const patternPitch = options => roundedPitch(repeat(options));

function phase(shift, step) {
  const pitch = Math.round(step);
  const n = ((shift % pitch) + pitch) % pitch;
  // Restore the exact fraction of a preset step before rounding vertices.
  // Rounding half a pitch twice can create an extra 1 µm column at a wall.
  const quarter = Math.round(4 * n / pitch);
  if (Math.abs(n - quarter * pitch / 4) <= 0.5) {
    return (quarter > 2 ? quarter - 4 : quarter) * step / 4;
  }
  return n > pitch / 2 ? n - pitch : n;
}

export function layoutPattern({
  surface, length, width, pattern, angle = 45, direction, minEnd = 0, minWidth = 0, along = 0, across = 0,
}) {
  const area = areaOf(surface);
  if (!area) return { error: "emptyRoom" };
  if (pattern === "herringbone") angle = 45;
  if (!["herringbone", "chevron"].includes(pattern) || ![45, 60].includes(angle) ||
      !Number.isFinite(along) || !Number.isFinite(across) || !(length > width && width > 0)) return { error: "badPattern" };
  if (area > length * width * LIMIT) return { error: "largeGrid" };
  const turn = direction === "horizontal";
  const box = Clipper.GetBounds(surface);
  const x = (box.left + box.right) / 2, y = (box.top + box.bottom) / 2;
  const step = repeat({ length, width, pattern, angle });
  const pitch = roundedPitch(step);
  const dx = phase(across, step.dx);
  const dy = phase(along, step.dy);
  const cx = (turn ? y : x) + dx, cy = (turn ? x : y) + dy;
  const cell = pattern === "herringbone" ? herringbone(length, width, cx, cy) : chevron(length, width, angle, cx, cy);
  const halfW = turn ? y - box.top : x - box.left;
  const halfH = turn ? x - box.left : y - box.top;
  // Allow for independently rounded stations at either side of the room.
  const range = (size, step) => Math.floor((size + 2) / step);
  // Moving the motif changes the candidate limits on both sides. Leave the
  // room and its openings fixed and clip the shifted stock against them.
  const leftBand = -range(halfW + dx + cell.half, cell.dx);
  const rightBand = range(halfW - dx + cell.half, cell.dx);
  const first = -range(halfH + dy + cell.below, cell.dy);
  const last = range(halfH - dy + cell.above, cell.dy);
  const trials = 2 * (rightBand - leftBand + 1) * (last - first + 1);
  if (!Number.isFinite(trials) || trials > 50000) return { error: "largeGrid" };

  const clip = cutter(surface);
  const rows = [];
  let used = 0, usedA = 0, cuts = 0;
  for (let i = leftBand; i <= rightBand; i++) {
    const row = { width: pitch.pitchAcross, short: false, narrow: false, clash: false, pieces: [] };
    for (let j = first; j <= last; j++) {
      const pair = cell.pair(i, j);
      for (const [index, arm] of pair.entries()) {
        const stock = turn ? arm.map(({ X, Y }) => ({ X: Y, Y: X })) : arm;
        const outline = Clipper.Orientation(stock) ? stock : [...stock].reverse();
        const paths = clip(outline, Clipper.GetBounds([outline]));
        const laid = areaOf(paths);
        // Do not buy a board for a point contact at an integer-rounded corner.
        if (laid <= 2) continue;
        const localPaths = stockCoordinates(stock, paths, length, width, cell.skew);
        const { left, right, top, bottom } = Clipper.GetBounds(localPaths);
        if (right <= left || bottom <= top) continue;
        if (++used > LIMIT) return { error: "largeGrid" };
        if (index === 0) usedA++;
        const cut = Math.abs(Clipper.Area(outline) - laid) > 2;
        if (cut) cuts++;
        row.short ||= right - left < minEnd;
        row.narrow ||= bottom - top < minWidth;
        row.pieces.push({
          source: used, run: 1, hand: index === 0 ? "A" : "B", cut, reused: false,
          length: right - left, width: bottom - top, offset: left, paths, localPaths,
        });
      }
    }
    if (row.pieces.length) rows.push(row);
  }
  if (!used) return { error: "emptyRoom" };
  return { direction, pattern, angle, ...pitch, rows, area, used, usedA, usedB: used - usedA, cuts, reused: 0 };
}
