import { preload, segmentForeground } from "@imgly/background-removal";
import { removePhotoBackground, removeSolidBackground } from "../matting";

jest.mock("@imgly/background-removal", () => ({
  preload: jest.fn(),
  segmentForeground: jest.fn(),
}));

const sample = { naturalWidth: 5, naturalHeight: 5 };
let source;
let draws;

// Track compositing independently from the mask so a lower-resolution photo
// accidentally drawn over the original would be observable in this test.
beforeEach(() => {
  source = new Uint8ClampedArray(5 * 5 * 4).fill(255);
  draws = [];
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function () {
    return {
      canvas: this,
      drawImage(...args) { draws.push([this.globalCompositeOperation, ...args]); },
      getImageData(x, y, width, height) {
        if (width === 5) return { width, height, data: source };
        const data = new Uint8ClampedArray(width * height * 4).fill(255);
        // The mock AI mask is opaque in its bottom half. Model its 2x
        // enlargement independently of the original RGB readback.
        if (this.globalCompositeOperation === "source-over") data.fill(0, 0, data.length / 2);
        return { width, height, data };
      },
      putImageData: jest.fn(),
    };
  });
  preload.mockResolvedValue(undefined);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.resetAllMocks();
});

function maskOutput(alpha) {
  const data = new Uint8ClampedArray(alpha.length * 4).fill(255);
  alpha.forEach((value, i) => { data[i * 4 + 3] = value; });
  segmentForeground.mockResolvedValue({ arrayBuffer: async () => data.buffer });
}

test("AI runs at 1024px, refines at 2048px and preserves the full-size source underneath", async () => {
  const photo = { naturalWidth: 1200, naturalHeight: 2400 };
  const n = 512 * 1024;
  preload.mockImplementation(({ progress }) => {
    progress("fetch:/models/isnet_quint8", 1, 2);
    progress("fetch:/models/isnet_quint8", 2, 2);
    progress("fetch:/onnxruntime-web/ort-wasm-simd-threaded.wasm", 1, 1);
  });
  maskOutput(new Uint8Array(n).fill(255, n / 2));
  const progress = jest.fn();
  const result = await removePhotoBackground(photo, progress);
  expect(result).toMatchObject({ width: 1200, height: 2400 });
  expect(segmentForeground).toHaveBeenCalledWith(
    expect.objectContaining({ size: n * 4, type: "image/x-rgba8;width=512;height=1024" }),
    expect.objectContaining({ model: "isnet_quint8", output: { format: "image/x-rgba8" } })
  );
  expect(draws[1]).toEqual([undefined, photo, 0, 0, 1024, 2048]);
  expect(draws[2]).toEqual(["copy", expect.objectContaining({ width: 512, height: 1024 }), 0, 0, 1024, 2048]);
  expect(draws[3]).toEqual([undefined, photo, 0, 0, 1200, 2400]);
  expect(draws[4]).toEqual(["destination-in", expect.objectContaining({ width: 1024, height: 2048 }), 0, 0, 1200, 2400]);
  expect(draws[5]).toEqual(["source-atop", draws[4][1], 0, 0, 1200, 2400]);
  expect(progress.mock.calls.flat()).toEqual([5, 35, 65, 80, 85, 100]);
});

test("existing transparency is preserved without loading the model", async () => {
  source[3] = 0;
  source[7] = 115;
  const done = jest.fn();
  await removePhotoBackground(sample, done);
  removeSolidBackground(sample);
  expect(source[7]).toBe(115);
  expect(preload).not.toHaveBeenCalled();
  expect(done).toHaveBeenCalledWith(100);
  expect(draws.every(([, image]) => image === sample)).toBe(true);
});

test("rejects empty inputs, empty or unchanged masks and truncated model output", async () => {
  source.fill(0);
  await expect(removePhotoBackground(sample)).rejects.toThrow("empty_foreground");
  expect(preload).not.toHaveBeenCalled();
  source.fill(255);
  for (const values of [new Uint8Array(25), new Uint8Array(25).fill(255), new Uint8Array(3)]) {
    maskOutput(values);
    await expect(removePhotoBackground(sample)).rejects.toThrow();
  }
});

test("an initialization timeout aborts downloads, ignores late progress and allows retry", async () => {
  jest.useFakeTimers();
  preload.mockImplementationOnce(() => new Promise(() => {}));
  const report = jest.fn();
  const pending = expect(removePhotoBackground(sample, report)).rejects.toThrow("timeout");
  await jest.advanceTimersByTimeAsync(120000);
  await pending;
  const config = preload.mock.calls[0][0];
  expect(config.fetchArgs.signal.aborted).toBe(true);
  config.progress("fetch:/models/isnet_quint8", 1, 2);
  expect(report).toHaveBeenCalledTimes(1);
  maskOutput(new Uint8Array(25).fill(255, 10));
  await removePhotoBackground(sample);
  expect(JSON.stringify(preload.mock.calls[1][0])).not.toEqual(JSON.stringify(config));
});

test("a replacement photo gets progress and a fresh idle timer during a shared slow download", async () => {
  jest.useFakeTimers();
  let shared;
  preload.mockImplementation(({ progress }) => {
    shared ??= new Promise((resolve) => {
      setTimeout(() => progress("fetch:/models/isnet_quint8", 1, 2), 90000);
      setTimeout(resolve, 180000);
    });
    return shared;
  });
  maskOutput(new Uint8Array(25).fill(255, 10));
  const first = removePhotoBackground(sample);
  await jest.advanceTimersByTimeAsync(10000);
  const report = jest.fn();
  const second = removePhotoBackground(sample, report);
  await jest.advanceTimersByTimeAsync(170000);
  await Promise.all([first, second]);
  expect(report.mock.calls.flat()).toEqual([5, 35, 85, 100]);
  expect(jest.getTimerCount()).toBe(0);
});

test("solid mode clears only matching pixels connected to an edge and preserves enclosed white", () => {
  for (const i of [6, 7, 8, 11, 13, 16, 17, 18]) source[i * 4] = 0;
  const result = removeSolidBackground(sample, 0);
  expect(result).toMatchObject({ width: 5, height: 5 });
  const alpha = source.filter((_, i) => i % 4 === 3);
  expect(Array.from(alpha)).toEqual([
    0, 0, 0, 0, 0,
    0, 255, 255, 255, 0,
    0, 255, 255, 255, 0,
    0, 255, 255, 255, 0,
    0, 0, 0, 0, 0,
  ]);
});

test("solid mode softens nearby edge shades and refuses to erase a completely uniform photo", () => {
  source[4 * 12] = 0;
  source[4 * 7] = 190;
  removeSolidBackground(sample);
  expect(source[4 * 7 + 3]).toBeGreaterThan(0);
  expect(source[4 * 7 + 3]).toBeLessThan(255);
  source.fill(255);
  expect(() => removeSolidBackground(sample)).toThrow("empty_foreground");
});
