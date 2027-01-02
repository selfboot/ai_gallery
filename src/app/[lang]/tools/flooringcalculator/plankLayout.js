import ClipperLib from "clipper-lib";

const { Clipper, ClipType, PolyType, PolyTree } = ClipperLib;
const LIMIT = 12000;
const areaOf = paths => Math.abs(paths.reduce((sum, path) => sum + Clipper.Area(path), 0));
const transpose = paths => paths.map(path => path.map(({ X, Y }) => ({ X: Y, Y: X })).reverse());

function rectangle(left, top, right, bottom) {
  return [{ X: left, Y: top }, { X: right, Y: top }, { X: right, Y: bottom }, { X: left, Y: bottom }];
}

function intersect(paths, rect, output) {
  const clip = new Clipper();
  clip.AddPaths(paths, PolyType.ptSubject, true);
  clip.AddPath(rect, PolyType.ptClip, true);
  clip.Execute(ClipType.ctIntersection, output);
  return output;
}

function runOf(paths) {
  const box = Clipper.GetBounds(paths);
  const span = box.right - box.left;
  const height = box.bottom - box.top;
  const rectangular = paths.length === 1 && paths[0].length === 4 && areaOf(paths) === span * height;
  return { ...box, paths, span, height, rectangular };
}

// Each connected part of a strip is laid separately. A hole within a strip
// stays with its outer polygon so it doesn't become another run or consume stock.
function splitRows(surface, { length, width, minWidth }) {
  const floor = runOf(surface);
  const count = Math.ceil(floor.height / width);
  if (count > LIMIT || floor.span > length * LIMIT) return null;
  const last = floor.height - (count - 1) * width;
  const first = count > 1 && last < minWidth ? Math.floor((width + last) / 2) : width;
  const rows = [];
  let minimum = 0;
  for (let y = floor.top; y < floor.bottom;) {
    const bottom = Math.min(floor.bottom, y + (y === floor.top ? first : width));
    const strip = rectangle(floor.left, y, floor.right, bottom);
    const runs = floor.rectangular ? [runOf([strip])] :
      ClipperLib.JS.PolyTreeToExPolygons(intersect(surface, strip, new PolyTree()))
        .map(({ outer, holes }) => runOf([outer, ...holes])).sort((a, b) => a.left - b.left);
    for (const run of runs) minimum += Math.ceil(run.span / length);
    if (minimum > LIMIT) return null;
    if (runs.length) rows.push({ top: y, bottom, runs });
    y = bottom;
  }
  return rows;
}

function lowerBound(pool, length) {
  let lo = 0;
  let hi = pool.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (pool[mid].length < length) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// Crosscut before ripping. Every retained offcut is full width and has one
// factory end. A starter needs the right end, a finisher the left. The strip
// left over from ripping a board narrower never goes into either pool.
function selectCuts(first, last, pool, { length, kerf, reuse }) {
  const start = pool.starts[lowerBound(pool.starts, first)];
  const end = pool.ends[lowerBound(pool.ends, last || first)];
  if (!last) {
    // A run with no joints accepts either factory end.
    const head = end && (!start || end.length <= start.length) ? end : start;
    return { start: head, saved: Number(!!head), trim: head ? head.length - first : 0 };
  }
  const split = reuse && !start && length - first - kerf >= last && (!end || length - first - kerf <= end.length);
  const trim = (start ? start.length - first : 0) +
    (split ? length - first - kerf - last : end ? end.length - last : 0);
  return { start, end: split ? null : end, split, saved: Number(!!start) + Number(!!end || split), trim };
}

function better(rank, best) {
  if (!best) return true;
  for (let i = 0; i < rank.length; i++) {
    if (rank[i] !== best[i]) return rank[i] < best[i];
  }
  return false;
}

// A wall or opening spanning the row boundary can prevent a joint from
// reaching the next strip. Only compare seams where both rows actually meet.
function touches(run, x, y) {
  if (x <= run.left || x >= run.right || (y !== run.top && y !== run.bottom)) return false;
  if (run.rectangular) return true;
  const outer = run.paths[0];
  return outer.some((a, i) => {
    const b = outer[(i + 1) % outer.length];
    return a.Y === y && b.Y === y && x > Math.min(a.X, b.X) && x < Math.max(a.X, b.X);
  });
}

function choose(run, prev, pool, options, strategy) {
  const { length, minEnd, stagger } = options;
  const { span, left } = run;
  const remainder = span % length || length;
  const candidates = new Set([Math.min(length, span)]);
  if (span > length) {
    const add = x => {
      const p = Math.round(x);
      if (p > 0 && p <= length) candidates.add(p);
    };
    const phase = x => ((x % length) + length) % length || length;
    // Include the limiting positions of both end-length constraints and
    // every forbidden interval created by joints in the preceding row.
    add(remainder);
    add(minEnd);
    add(phase(span - minEnd));
    add((length + remainder) / 2);
    add(length / 2);
    add(length / 3);
    add(2 * length / 3);
    for (const x of prev) {
      add(phase(x - left - stagger));
      add(phase(x - left + stagger));
    }
    if (strategy !== "full") {
      for (const stock of [pool.starts, pool.ends]) {
        // Prefer exact fits. Bound the number of trial phases for large floors.
        for (const rem of stock.length <= 12 ? stock : [...stock.slice(0, 6), ...stock.slice(-6)]) {
          add(stock === pool.starts ? rem.length : phase(span - rem.length));
        }
      }
    }
  }
  let best;
  for (const first of candidates) {
    const count = 1 + Math.ceil((span - first) / length);
    const last = count > 1 ? span - first - (count - 2) * length : 0;
    const shortfall = Math.max(0, minEnd - Math.min(first, last || first));
    let clash = 0;
    // Nearest joint on the new row's regular lattice, clamped to actual
    // internal seams (the boundaries against a wall are not seams).
    if (count > 1 && stagger) {
      for (const x of prev) {
        const n = Math.min(count - 2, Math.max(0, Math.round((x - left - first) / length)));
        const joint = left + first + n * length;
        const deficit = stagger - Math.abs(x - joint);
        if (deficit > clash && touches(run, joint, run.top)) clash = deficit;
      }
    }
    const cuts = selectCuts(first, last, pool, options);
    const fresh = count - cuts.saved;
    const trimEnds = Number(first < length) + Number(last > 0 && last < length);
    const score = strategy === "full" ? [count, trimEnds, -first] : strategy === "reuse"
      ? [fresh, cuts.trim, count, trimEnds, -first] : [fresh, -cuts.saved, cuts.trim, trimEnds, -first];
    const rank = [Number(!!shortfall) + Number(!!clash), shortfall + clash, ...score];
    if (better(rank, best?.rank)) best = { rank, first, last, count, shortfall, clash, ...cuts };
  }
  return best;
}

function simulate(strips, options, strategy) {
  const { length, kerf, minEnd, reuse } = options;
  const pool = { starts: [], ends: [] };
  let used = 0;
  let placed = 0;
  let issues = 0;
  let previous = [];
  let previousBottom;
  const plan = [];
  for (const strip of strips) {
    if (previousBottom !== strip.top) previous = [];
    const joints = [];
    const segments = [];
    for (const run of strip.runs) {
      const prev = previous.filter(x => touches(run, x, strip.top));
      const selected = choose(run, prev, pool, options, strategy);
      const { first, last, count, start, end, split, shortfall, clash } = selected;
      if (shortfall || clash) issues++;
      placed += count;
      if (placed > LIMIT) return null;
      const pieces = [];
      let x = run.left;
      for (let i = 0; i < count; i++) {
        const size = i === 0 ? first : i === count - 1 ? last : length;
        const from = i === 0 ? start : i === count - 1 && end;
        const head = from ? from.head : i !== 0 || count === 1;
        const shared = split && i === count - 1;
        const source = from ? from.source : shared ? pieces[0].source : ++used;
        if (from) {
          const stock = from.head ? pool.ends : pool.starts;
          stock.splice(stock.indexOf(from), 1);
        } else if (reuse && !(split && (i === 0 || shared))) {
          const left = length - size - kerf;
          if (left > 0 && left >= minEnd) {
            const stock = head ? pool.starts : pool.ends;
            stock.splice(lowerBound(stock, left), 0, { source, head: !head, length: left });
          }
        }
        pieces.push({ x, length: size, source, offset: head ? 0 : length - size, reused: !!from || !!shared });
        x += size;
        if (i < count - 1 && touches(run, x, strip.bottom)) joints.push(x);
      }
      segments.push({ run, pieces, short: !!shortfall, clash: !!clash });
    }
    plan.push({ strip, segments });
    previous = joints;
    previousBottom = strip.bottom;
  }
  return { plan, used, reused: placed - used, rank: [issues, used, placed] };
}

function finish({ plan, used, reused }, { direction, length, width, minWidth }, area) {
  let cuts = 0;
  const rows = plan.map(({ strip, segments }) => {
    const row = { width: strip.bottom - strip.top, pieces: [], short: false, clash: false, narrow: false };
    segments.forEach(({ run, pieces, short, clash }, index) => {
      row.short ||= short;
      row.clash ||= clash;
      for (const { x, ...piece } of pieces) {
        const plank = rectangle(x, run.top, x + piece.length, run.bottom);
        const paths = run.rectangular ? [plank] : intersect(run.paths, plank, []);
        const edge = Clipper.GetBounds(paths);
        piece.width = edge.bottom - edge.top;
        piece.cut = piece.length !== length || piece.width !== width || areaOf(paths) !== length * width;
        piece.paths = direction === "vertical" ? transpose(paths) : paths;
        piece.run = index + 1;
        if (piece.cut) cuts++;
        if (piece.width < minWidth) row.narrow = true;
        row.pieces.push(piece);
      }
    });
    return row;
  });
  return { direction, used, reused, cuts, rows, area };
}

// Inputs are integer micrometres. Search several deterministic stock policies,
// preferring fewer invalid runs, then fewer boards, then fewer installed pieces.
export function layoutPlanks(options) {
  const { surface, length, width, direction, reuse } = options;
  if (!surface.length) return { error: "emptyRoom" };
  const area = areaOf(surface);
  if (!area) return { error: "emptyRoom" };
  if (!(length > 0 && width > 0) || area > length * width * LIMIT) return { error: "largeGrid" };
  const strips = splitRows(direction === "vertical" ? transpose(surface) : surface, options);
  if (!strips) return { error: "largeGrid" };
  if (!strips.length) return { error: "emptyRoom" };
  let best;
  for (const strategy of reuse ? ["full", "reuse", "steps"] : ["full"]) {
    const plan = simulate(strips, options, strategy);
    if (plan && better(plan.rank, best?.rank)) best = plan;
  }
  return best ? finish(best, options, area) : { error: "largeGrid" };
}
