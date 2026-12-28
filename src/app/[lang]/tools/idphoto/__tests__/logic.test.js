import { hasPlainBackdrop, initialSpec, placement, readPhoto, renderPhoto, settings, withinLimit } from "../logic";

const photo = { naturalWidth: 1200, naturalHeight: 1600 };
const compute = changes => settings({ ...initialSpec, ...changes }, photo);

describe("physical and pixel sizes", () => {
  test.each([
    ["one", 295, 413], ["two", 413, 579], ["smallOne", 260, 378], ["smallTwo", 413, 531],
  ])("%s portrait at 300 DPI", (size, width, height) => {
    expect(compute({ size })).toEqual({ width, height, dpi: 300, minKB: 0, maxKB: 0 });
  });

  test("only mm and preset dimensions depend on DPI", () => {
    expect(compute({ dpi: "72" })).toMatchObject({ width: 1200, height: 1600, dpi: 72 });
    expect(compute({ size: "px", dpi: "96" })).toMatchObject({ width: 295, height: 413 });
    expect(compute({ size: "mm", width: "25.4", height: "50.8", dpi: "600" })).toMatchObject({ width: 600, height: 1200 });
    expect(compute({ size: "one", dpi: "600" })).toMatchObject({ width: 591, height: 827 });
  });

  test.each([
    { dpi: "" }, { dpi: 0 }, { dpi: "300.4" }, { dpi: "1201" },
    { size: "px", height: "" }, { size: "px", width: 21.5 }, { size: "mm", width: -1 },
    { size: "mm", height: 0.001 }, { size: "px", height: 8193 }, { size: "px", width: 5000, height: 4000 },
    { minKB: "34", maxKB: "33" }, { minKB: -1 }, { maxKB: "0" }, { minKB: Infinity },
  ])("rejects invalid parameters %o", spec => {
    expect(compute(spec).error).toBeTruthy();
  });

  test("blank one-sided bounds stay unlimited and invalid ranges do not hide the preview", () => {
    expect(compute({ minKB: "12.5" })).toMatchObject({ minKB: 12.5, maxKB: 0 });
    expect(compute({ maxKB: "50" })).toMatchObject({ minKB: 0, maxKB: 50 });
    expect(compute({ minKB: "20", maxKB: "15" })).toMatchObject({ width: 1200, height: 1600, error: "invalidKB" });
    expect(withinLimit(4000, 4000)).toBe(true);
  });
});

describe("crop", () => {
  const target = { width: 400, height: 400 };
  test("keeps aspect ratio and avoids blank margins when dragging an uncut photo", () => {
    const result = placement(photo, target, { ...initialSpec, color: "", x: 1, y: -1 });
    expect(result.left).toBeCloseTo(0);
    expect(result.top + result.height).toBeCloseTo(400);
    expect(result.width / result.height).toBeCloseTo(0.75);
  });

  test("a zoomed-out portrait starts flush with the bottom and can move within the frame", () => {
    const result = placement(photo, target, { ...initialSpec, zoom: 60, x: 0.1 });
    expect(result).toMatchObject({ width: 240, height: 320, left: 120, top: 80 });
  });

  test("the preview and full export share the same crop and background", () => {
    const ctx = { save: jest.fn(), restore: jest.fn(), scale: jest.fn(), drawImage: jest.fn(), fillRect: jest.fn() };
    const canvas = { getContext: () => ctx };
    const spec = { ...initialSpec, color: "#fe0000", zoom: 130, x: 0.2 };
    renderPhoto(canvas, photo, target, spec, 200);
    expect(canvas.width).toBe(200);
    expect(ctx.scale).toHaveBeenCalledWith(0.5, 0.5);
    expect(ctx.fillStyle).toBe(spec.color);
    renderPhoto(canvas, photo, target, spec);
    expect(canvas.width).toBe(400);
    expect(ctx.drawImage.mock.calls[0]).toEqual(ctx.drawImage.mock.calls[1]);
  });

  test("large photos leave an identity transform for the final JPEG preview", () => {
    const preview = document.createElement("canvas");
    const input = document.createElement("canvas");
    input.width = 1086;
    input.height = 1448;
    renderPhoto(preview, input, input, initialSpec, 1000);
    expect(preview.width).toBe(750);
    expect(preview.height).toBe(1000);
    expect(preview.getContext("2d").getTransform()).toMatchObject({ a: 1, d: 1, e: 0, f: 0 });
  });
});

test("rejects a disguised non-photo or oversized file before allocating an object URL", async () => {
  const fake = { size: 100, slice: () => ({ arrayBuffer: async () => new TextEncoder().encode("<svg/>").buffer }) };
  await expect(readPhoto(fake)).rejects.toThrow("fileType");
  await expect(readPhoto({ size: 21 * 1024 * 1024 })).rejects.toThrow("fileSize");
});

test("picks local solid removal for plain upper corners, and AI when they differ", () => {
  const data = new Uint8ClampedArray(32 * 12 * 4).fill(255);
  const mock = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: jest.fn(), getImageData: () => ({ data }),
  });
  try {
    data[16 * 4] = 10;
    expect(hasPlainBackdrop(photo)).toBe(true);
    data[31 * 4] = 120;
    expect(hasPlainBackdrop(photo)).toBe(false);
  } finally {
    mock.mockRestore();
  }
});
