/** @jest-environment node */
import { exportPhoto } from "../export";

// Simulate the markers emitted by canvas, with predictable scan lengths so
// we can exercise size boundaries independently of the browser's codec.
const jfif = [0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 2, 0, 96, 0, 72, 0, 0];
function jpeg(size, app = jfif, frame = 0xc0) {
  const header = [
    0xff, 0xd8, ...app,
    0xff, frame, 0, 11, 8, 1, 157, 1, 39, 1, 1, 17, 0, // 295 x 413
    0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0,
  ];
  const bytes = new Uint8Array(size);
  bytes.set(header);
  bytes.set([0xff, 0xd9], size - 2);
  return new Blob([bytes], { type: "image/jpeg" });
}

function source(makeBlob) {
  return {
    width: 295, height: 413,
    toBlob: jest.fn((callback, type, quality) => {
      expect(type).toBe("image/jpeg");
      callback(makeBlob(Math.round(quality * 100)));
    }),
  };
}

test("writes both DPI fields and keeps original pixels and byte length when APP0 exists", async () => {
  const canvas = source(() => jpeg(1024));
  const result = await exportPhoto(canvas, { minKB: 1, maxKB: 1, dpi: 300 });
  expect(result).toMatchObject({ width: 295, height: 413, dpi: 300, bytes: 1024, format: "JPEG", status: "ok" });
  const bytes = new Uint8Array(await result.blob.arrayBuffer());
  expect([...bytes.slice(13, 18)]).toEqual([1, 1, 44, 1, 44]);
  expect(canvas.toBlob).toHaveBeenCalledTimes(1);
});

test("includes the inserted JFIF segment in the budget and preserves a progressive frame", async () => {
  const other = [0xff, 0xe0, 0, 7, 74, 70, 88, 88, 0];
  const canvas = source(q => jpeg(926 + q, other, 0xc2));
  const result = await exportPhoto(canvas, { maxKB: 1, dpi: 600 });
  expect(result).toMatchObject({ bytes: 1024, dpi: 600, status: "ok" });
  const bytes = new Uint8Array(await result.blob.arrayBuffer());
  expect([...bytes.slice(6, 11)]).toEqual([74, 70, 73, 70, 0]);
  expect([...bytes.slice(13, 18)]).toEqual([1, 2, 88, 2, 88]);
  expect([...bytes.slice(20, 20 + other.length)]).toEqual(other);
  expect(canvas.toBlob.mock.calls.length).toBeLessThanOrEqual(8);
});

test.each([
  [0, 0, 1100, "ok"],      // no limit
  [2, 0, 1100, "small"],   // even maximum quality falls short
  [0, 0.05, 100, "large"], // cannot shrink without changing the pixels
  [0.5, 1, 1020, "ok"],    // highest quality at or below 1 KB
  [1, 1, 1020, "small"],   // 1020 bytes is closer than 1030
  [0.75, 0.75, 770, "large"], // 770 bytes is closer than 760
])("searches the interval %s to %s KB without padding", async (minKB, maxKB, bytes, status) => {
  const canvas = source(q => jpeg(100 + 10 * q));
  const result = await exportPhoto(canvas, { minKB, maxKB, dpi: 96 });
  expect(result).toMatchObject({ bytes, status, width: 295, height: 413 });
  expect(result.blob.size).toBe(bytes);
  expect(canvas.toBlob.mock.calls.length).toBeLessThanOrEqual(8);
});

test("rejects failed encodes, format fallback, invalid segments and unexpected pixel dimensions", async () => {
  for (const blob of [null, new Blob(["bad"], { type: "image/png" }),
    new Blob(["bad"], { type: "image/jpeg" }), jpeg(300, [0xff, 0xe1, 0xff, 0xff])]) {
    await expect(exportPhoto(source(() => blob))).rejects.toThrow();
  }
  const wrongWidth = { ...source(() => jpeg(300)), width: 296 };
  await expect(exportPhoto(wrongWidth)).rejects.toThrow("verification");
});

test.each([{ minKB: -1 }, { maxKB: NaN }, { minKB: 5, maxKB: 4 }, { dpi: 0 }, { dpi: 72.5 }, { dpi: 65536 }])(
  "rejects invalid limits or density %j before encoding", async options => {
    const canvas = source(() => jpeg(512));
    await expect(exportPhoto(canvas, options)).rejects.toThrow();
    expect(canvas.toBlob).not.toHaveBeenCalled();
  }
);
