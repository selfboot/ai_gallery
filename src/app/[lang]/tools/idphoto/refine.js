// All operations use the source RGB. The model output is a confidence map,
// not a replacement for the original portrait or its fine detail.
const HEAD_FRACTION = 0.55;
const clamp = n => Math.max(0, Math.min(1, n));

function backdrop({ data, width, height }) {
  const samples = [];
  for (let i = 0; i < 24; i++) {
    const start = Math.floor(height * i / 48) * width;
    samples.push(4 * start, 4 * (start + width - 1));
  }
  const [r, g, b] = [0, 1, 2].map(c => {
    const values = samples.map(i => data[i + c]).sort((a, b) => a - b);
    return (values[23] + values[24]) / 2;
  });
  const mean = (r + g + b) / 3;
  const norm = (r - mean) ** 2 + (g - mean) ** 2 + (b - mean) ** 2;
  const spill = i => norm ? ((r - mean) * data[i] + (g - mean) * data[i + 1] + (b - mean) * data[i + 2]) / norm : 0;
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  const distances = new Uint8Array(width * height);
  for (let i = 0; i < data.length; i += 4) {
    const d = (data[i] - r) ** 2 + (data[i + 1] - g) ** 2 + (data[i + 2] - b) ** 2;
    distances[i / 4] = Math.min(255, Math.round(Math.sqrt(d)));
  }
  // A soft shadow in the middle can miss both side strips. Include the
  // top edge only if most of it agrees with the backdrop, excluding hair.
  const top = Array.from({ length: 24 }, (_, x) => distances[Math.floor(x * width / 24)]).sort((a, b) => a - b);
  const sides = samples.map(i => distances[i / 4]).sort((a, b) => a - b);
  const variation = Math.max(sides[38], top[18] <= 32 ? top[18] : 0);
  return { r, g, b, chroma, distances, variation, spill };
}

function isStudio(distances, ai) {
  // Require agreement across the model's background, not just two corners.
  let bg = 0, matches = 0, contrasting = 0;
  for (let p = 0; p < distances.length; p += 3) {
    if (ai[p * 4 + 3] >= 200 && distances[p] >= 60) contrasting++;
    if (ai[p * 4 + 3] > 32) continue;
    bg++;
    if (distances[p] < 26) matches++;
  }
  return bg > distances.length * 0.02 && matches > bg * 0.95 && contrasting > distances.length * 0.02;
}

// Grow only from known exterior pixels. Do not seed the bottom of the
// frame: an otherwise enclosed shirt there may match a white backdrop.
function outside({ width, height }, bg, threshold, ai, queue) {
  const { distances } = bg;
  const depth = new Uint8Array(distances.length);
  let end = 0;
  function visit(p) {
    if (depth[p]) return;
    const limit = ai && ai[4 * p + 3] <= 32 ? Math.max(26, threshold) : threshold;
    if (distances[p] > limit) return;
    if (ai && ai[4 * p + 3] > 220 && (bg.chroma < 45 || distances[p] > 12)) return;
    depth[p] = 1;
    queue[end++] = p;
  }
  for (let x = 0; x < width; x++) visit(x);
  for (let y = 0; y < height * 0.6; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  // A loop of hair can enclose real background. Seed it only when both
  // the model and color agree, keeping this exception away from clothing.
  if (ai) {
    for (let p = 0; p < depth.length * HEAD_FRACTION; p++) {
      if (ai[4 * p + 3] <= 10 && distances[p] <= 12) visit(p);
    }
  }
  for (let i = 0; i < end; i++) {
    const p = queue[i];
    if (p >= width) visit(p - width);
    if (p + width < depth.length) visit(p + width);
    if (p % width) visit(p - 1);
    if (p % width < width - 1) visit(p + 1);
  }
  // A short distance transform confines color recovery to the silhouette.
  const outer = end;
  const radius = Math.max(2, Math.min(40, Math.round(width / 28)));
  function mark(p, d) {
    if (depth[p]) return;
    depth[p] = d;
    queue[end++] = p;
  }
  for (let i = 0; i < end; i++) {
    const p = queue[i];
    const d = depth[p] + 1;
    if (d > radius + 1) break;
    if (p >= width) mark(p - width, d);
    if (p + width < depth.length) mark(p + width, d);
    if (p % width) mark(p - 1, d);
    if (p % width < width - 1) mark(p + 1, d);
  }
  return { depth, outer, end };
}

// A navy jacket against blue, for example, can have the same chroma as a
// translucent dark hair. A patch of consistent color on the interior side
// is evidence of opaque material. A narrow wisp lacks that support.
function solidPatch(data, width, height, x, y) {
  const i = (y * width + x) * 4;
  let neighbors = 0, similar = 0;
  for (let row = Math.max(0, y - 2); row <= Math.min(y + 2, height - 1); row++) {
    for (let col = Math.max(0, x - 2); col <= Math.min(x + 2, width - 1); col++) {
      const j = (row * width + col) * 4;
      const diff = (data[i] - data[j]) ** 2 + (data[i + 1] - data[j + 1]) ** 2 + (data[i + 2] - data[j + 2]) ** 2;
      if (diff < 225) similar++;
      neighbors++;
    }
  }
  return similar >= neighbors * 0.42;
}

// A mixed pixel C contains both the old background B and the foreground F.
// Fit C = aF + (1-a)B to nearby opaque colors, and remove B before applying
// the new color. Just changing alpha leaves a colored fringe around hair.
function recoverEdges({ width, height, data }, bg, band, queue, threshold, ai) {
  const { r, g, b, distances, chroma, spill } = bg;
  const { depth, outer, end } = band;
  const radius = Math.max(3, Math.min(14, Math.round(width / 80)));
  const minDistance = Math.max(55, threshold + 26);
  for (let k = end - 1; k >= outer; k--) {
    const p = queue[k];
    const i = p * 4;
    const d = distances[p];
    if (ai && chroma < 45 && ai[i + 3] > 220 && d < minDistance) continue;
    if (d <= threshold && (depth[p] <= 4 || chroma > 50)) {
      data[i + 3] = 0;
      continue;
    }
    if (d <= threshold || (depth[p] > 4 && d > 190)) continue;
    const x = p % width, y = Math.floor(p / width);
    if (d >= minDistance && solidPatch(data, width, height, x, y)) continue;
    const dr = data[i] - r, dg = data[i + 1] - g, db = data[i + 2] - b;
    // Fine dark strands can be surrounded by mixed pixels on both sides.
    // For a colored screen, the projection onto its chroma axis estimates
    // the amount of screen left in each pixel independently of brightness.
    const cast = chroma > 45 ? spill(i) : 0;
    const detached = chroma < 40 && r + g + b > 465 && depth[p] === 2 &&
      ((x && x + 1 < width && depth[p - 1] === 1 && depth[p + 1] === 1) ||
       (y && y + 1 < height && depth[p - width] === 1 && depth[p + width] === 1));
    if (detached || (cast > 0.09 && d < 215)) {
      const shade = 28;
      const a = clamp((dr * (shade - r) + dg * (shade - g) + db * (shade - b)) /
        ((shade - r) ** 2 + (shade - g) ** 2 + (shade - b) ** 2));
      const error = (dr - a * (shade - r)) ** 2 + (dg - a * (shade - g)) ** 2 + (db - a * (shade - b)) ** 2;
      if (error < 1400 && (depth[p] <= 4 || cast >= 0.2)) {
        data[i] = data[i + 1] = data[i + 2] = shade;
        data[i + 3] = 255 * a;
        continue;
      }
    }
    // Reflected blue light and a previously replaced background can leave
    // a cyan cast on dark hair. Limit recovery to fine, cool-tinted detail
    // against a cool screen, so warm skin and solid fabrics stay opaque.
    if (y < height * HEAD_FRACTION && Math.min(g, b) - r > 40 &&
        Math.min(data[i + 1], data[i + 2]) - data[i] > 25 && depth[p] <= Math.max(4, radius)) {
      const coverage = clamp((Math.max(g, b) - Math.max(data[i + 1], data[i + 2])) / (Math.max(g, b) - 28));
      data[i] = data[i + 1] = data[i + 2] = 28;
      data[i + 3] = 255 * coverage;
      continue;
    }
    if (depth[p] > 4) continue;
    let best = Infinity, alpha = 1, fg = -1;
    // Prefer a nearby foreground sample that explains all three channels.
    for (let step = 1; step <= radius; step *= 2) {
      const top = y >= step ? -step : 0, bottom = y + step < height ? step : 0;
      const left = x >= step ? -step : 0, right = x + step < width ? step : 0;
      for (let dy = top; dy <= bottom; dy += step) {
        for (let dx = left; dx <= right; dx += step) {
          const q = p + dy * width + dx;
          if (q === p || (depth[q] && depth[q] < 4) || distances[q] < minDistance) continue;
          const j = q * 4;
          if (chroma > 45 && spill(j) > 0.35) continue;
          const fr = data[j] - r, fgreen = data[j + 1] - g, fb = data[j + 2] - b;
          const t = clamp((dr * fr + dg * fgreen + db * fb) / (fr * fr + fgreen * fgreen + fb * fb));
          const error = (dr - t * fr) ** 2 + (dg - t * fgreen) ** 2 + (db - t * fb) ** 2;
          const score = error + step * 2;
          if (score < best) {
            alpha = t;
            fg = j;
            best = score;
          }
        }
      }
    }
    if (fg >= 0 && best < 1100 && alpha < 0.985) {
      // Inverting the blend is ill-conditioned at low coverage, especially
      // with JPEG color subsampling. Use the fitted foreground there.
      for (let c = 0; c < 3; c++) data[i + c] = data[fg + c];
      data[i + 3] = 255 * alpha;
    } else if (depth[p] <= 3 && d < minDistance + 32) {
      // A fine detached strand may have no fully opaque neighbour.
      const shade = Math.min(48, data[i], data[i + 1], data[i + 2]);
      const dark = (r + g + b) / 3 > 65;
      const neutral = dark ? shade : 212;
      const norm = (neutral - r) ** 2 + (neutral - g) ** 2 + (neutral - b) ** 2;
      const t = clamp((dr * (neutral - r) + dg * (neutral - g) + db * (neutral - b)) / norm);
      if (chroma > 35 && t > 0 && t < 0.9) {
        data[i] = data[i + 1] = data[i + 2] = neutral;
        data[i + 3] = 255 * t;
      } else {
        data[i + 3] *= clamp((d - threshold) / (minDistance + 32 - threshold));
      }
    }
  }
}

// On a busy scene the wall visible through curls can be locally uniform
// even when the whole background is not. Use only high-confidence samples
// on both sides of a high-contrast edge. Leave other regions to the model.
function localBackdrop({ data, width, height }, ai, x, y, size) {
  const step = Math.max(1, Math.floor(size / 6));
  const nearby = [], surroundings = [];
  let dark = 0, solid = 0;
  for (let row = Math.max(0, y - 2 * size); row < Math.min(height, y + 3 * size); row += step) {
    for (let col = Math.max(0, x - 2 * size); col < Math.min(width, x + 3 * size); col += step) {
      const i = 4 * (row * width + col);
      if (ai[i + 3] > 224) {
        solid++;
        if (data[i] + data[i + 1] + data[i + 2] < 210) dark++;
      } else if (ai[i + 3] <= 10) {
        surroundings.push(i);
        if (row >= y - size && row < y + 2 * size && col >= x - size && col < x + 2 * size) {
          nearby.push(i);
        }
      }
    }
  }
  // A nearby bookshelf or plant can spoil the wall estimate. Widen the
  // sample only for deep gaps where the nearer ring has too few pixels.
  const samples = nearby.length >= 12 ? nearby : surroundings;
  if (samples.length < 12 || dark < 8 || dark < solid * 0.3) return null;
  const [r, g, b] = [0, 1, 2].map(c => {
    const channel = samples.map(i => data[i + c]).sort((a, b) => a - b);
    return channel[Math.floor(samples.length / 2)];
  });
  if (r + g + b < 450) return null;
  const similar = samples.filter(i => (r - data[i]) ** 2 + (g - data[i + 1]) ** 2 + (b - data[i + 2]) ** 2 < 400);
  if (similar.length < samples.length * 0.8) return null;
  return [r, g, b];
}

function refineLocalHair(frame, ai) {
  const { data, width, height } = frame;
  const size = Math.max(4, Math.round(width / 40));
  // Restrict to the head region so a light collar touching a dark jacket
  // can't be mistaken for a gap between curls.
  for (let y = 0; y < height * HEAD_FRACTION; y += size) {
    for (let x = 0; x < width; x += size) {
      const color = localBackdrop(frame, ai, x, y, size);
      if (!color) continue;
      const [r, g, b] = color;
      for (let row = y; row < Math.min(height, y + size); row++) {
        for (let col = x; col < Math.min(width, x + size); col++) {
          const i = 4 * (row * width + col);
          if (!data[i + 3]) continue;
          const dr = r - data[i], dg = g - data[i + 1], db = b - data[i + 2];
          // Estimate dark hair coverage against the local wall color.
          const shade = 35;
          const coverage = (dr + dg + db) / (r + g + b - 3 * shade);
          if (coverage > 0.92 || coverage < -0.18) continue;
          // A solid patch of grey hair or a pale accessory is opaque even
          // when the color would also fit a partially covered background.
          if (ai[i + 3] > 220 && solidPatch(data, width, height, col, row)) continue;
          const error = (dr - coverage * (r - shade)) ** 2 + (dg - coverage * (g - shade)) ** 2 + (db - coverage * (b - shade)) ** 2;
          if (error > 650) continue;
          const a = clamp((coverage - 0.035) / 0.885);
          data[i + 3] = 255 * a;
          if (a > 0 && a < 1) {
            data[i] = r - dr / a;
            data[i + 1] = g - dg / a;
            data[i + 2] = b - db / a;
          }
        }
      }
    }
  }
}

// Remove detached predictions and fill small enclosed holes on the subject.
// Large gaps and the background between the head and shoulders stay open.
function cleanPrediction({ data, width, height }, ai, queue) {
  const count = width * height;
  const visited = new Uint8Array(count);
  for (let p = 0; p < count; p++) {
    data[p * 4 + 3] = 255 * clamp((ai[p * 4 + 3] - 24) / 200);
  }
  let end, foreground;
  function visit(p) {
    if (visited[p] || (data[p * 4 + 3] >= 128) !== foreground) return;
    visited[p] = 1;
    queue[end++] = p;
  }
  for (let p = 0; p < count; p++) {
    if (visited[p]) continue;
    foreground = data[p * 4 + 3] >= 128;
    let exterior = false;
    end = 0;
    visit(p);
    for (let j = 0; j < end; j++) {
      const q = queue[j];
      if (q < width || q + width >= count || !(q % width) || q % width === width - 1) exterior = true;
      if (q >= width) visit(q - width);
      if (q + width < count) visit(q + width);
      if (q % width) visit(q - 1);
      if (q % width < width - 1) visit(q + 1);
    }
    if (foreground ? end < count * 0.001 : !exterior && end < count * 0.005) {
      for (let j = 0; j < end; j++) data[queue[j] * 4 + 3] = foreground ? 0 : 255;
    }
  }
  // Smooth confidence is useful only at the silhouette. Away from the
  // contour, even a small residual shows up as spots on dark suit fabric.
  const radius = Math.max(2, Math.round(width / 300));
  for (let p = 0; p < count; p++) {
    const a = data[p * 4 + 3];
    if (!a || a === 255) continue;
    const x = p % width, y = Math.floor(p / width);
    const opaque = a >= 128;
    let edge = false;
    for (let row = Math.max(0, y - radius); row <= Math.min(height - 1, y + radius) && !edge; row++) {
      for (let col = Math.max(0, x - radius); col <= Math.min(width - 1, x + radius); col++) {
        if ((data[(row * width + col) * 4 + 3] >= 128) !== opaque) { edge = true; break; }
      }
    }
    if (!edge) data[p * 4 + 3] = opaque ? 255 : 0;
  }
}

export function refinePortrait(frame, { tolerance = 28, ai = null } = {}) {
  const { data, width, height } = frame;
  const bg = backdrop(frame);
  const queue = new Uint32Array(width * height);
  if (ai && !isStudio(bg.distances, ai)) {
    cleanPrediction(frame, ai, queue);
    refineLocalHair(frame, ai);
    return;
  }
  const threshold = Math.min(100, Math.max(0, tolerance)) * (0.35 + Math.min(0.24, bg.chroma / 400)) +
    Math.min(bg.variation, 22) * clamp(tolerance / 28);
  const band = outside(frame, bg, threshold, ai, queue);
  for (let j = 0; j < band.outer; j++) data[queue[j] * 4 + 3] = 0;
  if (threshold > 0) recoverEdges(frame, bg, band, queue, threshold, ai);
  if (ai && bg.chroma < 45) refineLocalHair(frame, ai);
}
