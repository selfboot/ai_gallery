import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

jest.mock("@imgly/background-removal", () => ({
  preload: jest.fn(),
  segmentForeground: jest.fn(),
}));

const frame = { data: new Uint8ClampedArray(16), width: 2, height: 2 };
const mask = new Uint8ClampedArray(16).fill(255);
mask[3] = 0;

let inferMask, preload, segmentForeground;
beforeEach(() => {
  jest.resetModules();
  ({ inferMask } = require("../inference"));
  ({ preload, segmentForeground } = require("@imgly/background-removal"));
  segmentForeground.mockResolvedValue({ arrayBuffer: async () => mask.buffer.slice() });
});

test("requests versioned, content-hashed resources from the browser cache", async () => {
  const manifest = join(dirname(require.resolve("@imgly/background-removal")), "..", "package.json");
  const { version } = JSON.parse(readFileSync(manifest, "utf8"));
  await inferMask(frame);
  expect(preload).toHaveBeenCalledWith(expect.objectContaining({
    publicPath: "https://staticimgly.com/@imgly/background-removal-data/" + version + "/dist/",
    fetchArgs: { cache: "force-cache", signal: expect.any(AbortSignal) },
  }));
});

test("an interrupted transfer retries once with a fresh initialization and monotonic progress", async () => {
  const attempts = [];
  preload.mockImplementation(async ({ progress, loadAttempt }) => {
    attempts.push(loadAttempt);
    progress("fetch:/models/isnet_quint8", 1, 2);
    if (attempts.length === 1) throw new Error("interrupted");
    progress("fetch:/models/isnet_quint8", 2, 2);
  });
  const progress = jest.fn();
  await expect(inferMask(frame, progress)).resolves.toEqual(mask);
  expect(attempts).toEqual([0, 1]);
  expect(progress.mock.calls.flat()).toEqual([5, 35, 65, 85]);
  expect(segmentForeground).toHaveBeenCalledTimes(1);
});

test("a repeated transfer failure stops after a single automatic retry", async () => {
  preload.mockImplementation(async ({ progress }) => {
    progress("fetch:/models/isnet_quint8", 1, 2);
    throw new Error("interrupted");
  });
  await expect(inferMask(frame)).rejects.toThrow("interrupted");
  expect(preload).toHaveBeenCalledTimes(2);
  expect(segmentForeground).not.toHaveBeenCalled();
});

test("reselecting AI on a photo shares pending work and reuses a private mask copy", async () => {
  const image = { src: "blob:first" };
  const progress = jest.fn();
  const first = inferMask(frame, undefined, image);
  const second = inferMask(frame, progress, image);
  const result = await first;
  result.fill(42);
  expect(await second).toEqual(mask);
  expect(await inferMask(frame, undefined, image)).toEqual(mask);
  expect(progress.mock.calls.flat()).toEqual([5, 85]);
  expect(segmentForeground).toHaveBeenCalledTimes(1);
  await inferMask(frame, undefined, { src: image.src });
  image.src = "blob:second";
  await inferMask(frame, undefined, image);
  expect(segmentForeground).toHaveBeenCalledTimes(3);
});

test("a malformed mask or failed load evicts the result so the user can retry", async () => {
  const image = { src: "blob:photo" };
  preload.mockRejectedValueOnce(new Error("network"));
  segmentForeground.mockResolvedValueOnce({ arrayBuffer: async () => new Uint8Array(16).fill(255).buffer });
  await expect(inferMask(frame, undefined, image)).rejects.toThrow("network");
  await expect(inferMask(frame, undefined, image)).rejects.toThrow("invalid_mask");
  await expect(inferMask(frame, undefined, image)).resolves.toEqual(mask);
  expect(preload.mock.calls[0][0].loadAttempt).not.toBe(preload.mock.calls[1][0].loadAttempt);
  expect(preload.mock.calls[1][0].loadAttempt).toBe(preload.mock.calls[2][0].loadAttempt);
});
