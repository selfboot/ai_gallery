import { refinePortrait } from "../refine";

const width = 120;
const height = 160;
const offset = (x, y) => 4 * (y * width + x);
const turquoise = [94, 205, 199]; // Median backdrop of idphoto-sample.jpg
const white = [248, 248, 248];
const red = [217, 0, 27];
const blue = [67, 142, 219];
const hair = [28, 25, 24];
const skin = [216, 181, 156];
const jacket = [34, 41, 57];
const shirt = [238, 237, 233];
const blend = (fg, bg, a) => fg.map((v, c) => Math.round(a * v + (1 - a) * bg[c]));

// Construct a portrait and its known alpha independently of the cutout algorithm.
// The neck and ears touch the backdrop. The white shirt touches the bottom edge.
function portrait(backdrop, { busy = false, complexion = skin, coat = jacket } = {}) {
  const data = new Uint8ClampedArray(width * height * 4);
  const ai = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = offset(x, y);
      const dx = Math.abs(x - 60);
      const bg = busy && (Math.floor(x / 17) + Math.floor(y / 19)) % 2 ? [184, 108, 72] : backdrop;
      let fg;
      if ((dx / 33.5) ** 2 + ((y - 51) / 37) ** 2 <= 1) fg = hair;
      if ((dx / 27) ** 2 + ((y - 65) / 33) ** 2 <= 1) fg = complexion;
      if (dx <= 34 && y >= 60 && y <= 73) fg = complexion;
      if (dx < 14 && y >= 90 && y < 120) fg = complexion;
      if (y >= 106 + dx * 0.36) fg = dx < 12 && y >= 120 ? shirt : coat;
      // One partly transparent strand, first against the temple and then
      // separated from the ear by several pixels of visible backdrop.
      const strand = y >= 48 && y <= 68 && x === 26 - Math.min(5, Math.max(0, y - 54));
      data.set(strand ? blend(hair, bg, 0.5) : fg || bg, i);
      data[i + 3] = 255;
      ai[i + 3] = strand ? 128 : fg ? 255 : 0;
    }
  }
  return { frame: { width, height, data }, ai };
}

function expectOpaque(frame, x, y, color) {
  const i = offset(x, y);
  expect([...frame.data.slice(i, i + 3)]).toEqual(color);
  expect(frame.data[i + 3]).toBeGreaterThanOrEqual(250);
}

test.each([0, 28, 60, 80, 100])("tolerance %i never floods into the face or clothing", tolerance => {
  const { frame } = portrait(turquoise);
  refinePortrait(frame, { tolerance });
  expect(frame.data[offset(10, 10) + 3]).toBe(0);
  expectOpaque(frame, 60, 64, skin);
  expectOpaque(frame, 29, 66, skin);
  expectOpaque(frame, 60, 103, skin);
  expectOpaque(frame, 60, 150, shirt);
  expectOpaque(frame, 15, 141, jacket);
});

test("a near-white shirt reaching the bottom of a white backdrop stays intact", () => {
  const { frame } = portrait(white);
  refinePortrait(frame);
  expect(frame.data[offset(8, 105) + 3]).toBe(0);
  expectOpaque(frame, 60, 144, shirt);
});

test("AI keeps light shoulders even when the wall has the exact same RGB", () => {
  const { frame, ai } = portrait(white, { coat: white });
  refinePortrait(frame, { ai });
  expectOpaque(frame, 20, 121, white);
  expectOpaque(frame, 15, 141, white);
  expect(frame.data[offset(20, 110) + 3]).toBe(0);
});

test.each([["blue", blue], ["white", white]])("AI keeps enclosed gaps in hair open on %s", (_, color) => {
  const { frame, ai } = portrait(color);
  for (let y = 20; y < 25; y++) {
    for (let x = 58; x <= 62; x++) {
      frame.data.set(color, offset(x, y));
      ai[offset(x, y) + 3] = 0;
    }
  }
  refinePortrait(frame, { ai });
  expect(frame.data[offset(60, 22) + 3]).toBe(0);
  expectOpaque(frame, 56, 22, hair);
});

test("AI clears pale wall between dark curls without cutting out a light collar", () => {
  const wall = [230, 224, 210];
  const { frame, ai } = portrait(wall);
  // A dark shelf just beyond the light wall should not bias its local color.
  for (let y = 0; y < 100; y++) {
    for (let x = 0; x < (y < 12 ? width : 17); x++) frame.data.set([110, 74, 40], offset(x, y));
  }
  // The model assigns full confidence to a loop of hair and the wall inside it.
  for (let y = 16; y < 19; y++) {
    for (let x = 59; x <= 61; x++) frame.data.set(wall, offset(x, y));
  }
  frame.data.set(blend(hair, wall, 0.5), offset(58, 17));
  frame.data.set(wall, offset(45, 117));
  refinePortrait(frame, { ai });
  expect(frame.data[offset(60, 17) + 3]).toBeLessThan(20);
  const strand = offset(58, 17);
  expect(frame.data[strand + 3]).toBeGreaterThan(95);
  expect(frame.data[strand + 3]).toBeLessThan(165);
  expect(frame.data[strand]).toBeLessThan(65);
  expectOpaque(frame, 60, 15, hair);
  expectOpaque(frame, 45, 117, wall);
  expectOpaque(frame, 60, 145, shirt);
});

test("slightly uneven studio lighting leaves no solid background strip on either side", () => {
  const { frame, ai } = portrait(blue);
  for (let x = 0; x < width; x++) {
    const shade = blue.map(c => c + Math.round(16 * x / (width - 1) - 8));
    for (let y = 0; y < height; y++) {
      const i = offset(x, y);
      if (!ai[i + 3]) frame.data.set(shade, i);
    }
  }
  refinePortrait(frame);
  for (const x of [4, 60, 115]) expect(frame.data[offset(x, 5) + 3]).toBeLessThan(20);
  expectOpaque(frame, 60, 64, skin);
});

test.each([false, true])("a darker center between matching edges is still background (AI: %s)", useAI => {
  for (const color of [white, blue]) {
    const { frame, ai } = portrait(color);
    for (let x = 0; x < width; x++) {
      const shade = color.map(c => c - Math.round(13 * Math.sin(Math.PI * x / (width - 1))));
      for (let y = 0; y < height; y++) {
        const i = offset(x, y);
        if (!ai[i + 3]) frame.data.set(shade, i);
      }
    }
    refinePortrait(frame, useAI ? { ai } : {});
    for (let x = 0; x < width; x++) expect(frame.data[offset(x, 4) + 3]).toBe(0);
    expectOpaque(frame, 60, 65, skin);
  }
});

test.each([false, true])("AI preserves opaque gray hair and light headwear (busy backdrop: %s)", busy => {
  for (const color of [[147, 145, 143], [228, 218, 197]]) {
    const { frame, ai } = portrait(white);
    for (let y = 0; y < 100; y++) {
      if (busy) for (let x = 0; x < 17; x++) frame.data.set(turquoise, offset(x, y));
      if (y >= 16 && y < 26) {
        for (let x = 44; x < 76; x++) {
          if (ai[offset(x, y) + 3] === 255) frame.data.set(color, offset(x, y));
        }
      }
    }
    refinePortrait(frame, { ai });
    expectOpaque(frame, 60, 18, color);
    expectOpaque(frame, 48, 22, color);
  }
});

test.each([
  ["temple on blue", blue, red, 26, 51],
  ["temple on red", red, white, 26, 51],
  ["temple on white", white, blue, 26, 51],
  ["single wisp on blue", blue, white, 21, 65],
  ["single wisp on red", red, white, 21, 65],
  ["single wisp on white", white, blue, 21, 65],
])("%s keeps the strand without carrying the old tint into the new photo", (_, from, to, x, y) => {
  const { frame } = portrait(from);
  refinePortrait(frame);
  const i = offset(x, y);
  const result = blend([...frame.data.slice(i, i + 3)], to, frame.data[i + 3] / 255);
  const expected = blend(hair, to, 0.5);
  // Both deleting the strand entirely and keeping an opaque mixed pixel fail here.
  expect(Math.max(...result.map((v, c) => Math.abs(v - expected[c])))).toBeLessThan(48);
  // The gap between the loose strand and ear is still background.
  expect(frame.data[offset(24, 65) + 3]).toBeLessThan(20);
});

test("a blue JPG with a cyan fringe from an earlier edit retains its wisps without the tint", () => {
  const { frame } = portrait(blue);
  const i = offset(21, 65);
  frame.data.set(blend(hair, turquoise, 0.5), i);
  refinePortrait(frame);
  const output = blend([...frame.data.slice(i, i + 3)], white, frame.data[i + 3] / 255);
  expect(Math.max(...output) - Math.min(...output)).toBeLessThan(10);
  expect(frame.data[i + 3]).toBeGreaterThan(90);
  expect(frame.data[i + 3]).toBeLessThan(175);
});

test.each([false, true])("removing the old tint preserves similarly colored skin and clothes (AI: %s)", useAI => {
  const coat = [35, 70, 100];
  const suit = portrait(blue, { coat });
  refinePortrait(suit.frame, useAI ? { ai: suit.ai } : {});
  expectOpaque(suit.frame, 20, 124, coat);

  const complexion = [89, 51, 36];
  const head = portrait(red, { complexion });
  refinePortrait(head.frame, useAI ? { ai: head.ai } : {});
  expectOpaque(head.frame, 29, 66, complexion);
  expectOpaque(head.frame, 48, 102, complexion);
});

test.each([false, true])("AI removes isolated noise and closes jacket leaks (busy backdrop: %s)", busy => {
  const { frame, ai } = portrait(turquoise, { busy });
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 3; x++) {
      ai[offset(14 + x, 140 + y) + 3] = 118;
      ai[offset(6 + x, 26 + y) + 3] = 128;
    }
  }
  refinePortrait(frame, { ai });
  expectOpaque(frame, 15, 141, jacket);
  expectOpaque(frame, 60, 64, skin);
  expectOpaque(frame, 60, 144, shirt);
  expect(frame.data[offset(7, 27) + 3]).toBeLessThan(20);
  expect(frame.data[offset(20, 28) + 3]).toBeLessThan(20);
});
