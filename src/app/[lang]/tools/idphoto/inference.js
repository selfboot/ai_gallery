// Match the versioned resource directory of @imgly/background-removal.
const publicPath = "https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/";
const masks = new WeakMap();
const loading = new Set();
let loadAttempt = 0;

export function hasCutout(data) {
  let transparent = 0;
  let visible = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] <= 10) transparent++;
    else if (data[i] >= 100) visible++;
  }
  const minimum = data.length / 4 * 0.005;
  if (visible < minimum) throw new Error("empty_foreground");
  // A few isolated transparent pixels don't mean the background is gone.
  return transparent >= minimum;
}

// The cached model keeps the first progress callback. A replacement photo
// can join the same download and must receive updates to its idle timer too.
function downloadProgress(key, current, total) {
  if (!total || !key.startsWith("fetch:")) return;
  for (const report of loading) {
    if (key.includes("/models/")) report(5 + 60 * current / total);
    else if (key.endsWith(".wasm")) report(65 + 15 * current / total);
  }
}

async function infer(frame, progress, signal, job) {
  const { preload, segmentForeground } = await import("@imgly/background-removal");
  if (signal.aborted) throw new Error("timeout");
  const config = {
    publicPath,
    model: "isnet_quint8",
    output: { format: "image/x-rgba8" },
    // The versioned chunks have content hashes for filenames.
    fetchArgs: { signal, cache: "force-cache" },
    // IMG.LY also memoizes rejected initialization promises by serialized config.
    loadAttempt,
    progress: downloadProgress,
  };
  try {
    await preload(config);
  } catch (error) {
    // Retry an interrupted transfer once. Reuse completed chunks from
    // the HTTP cache. An offline start should fail immediately instead.
    if (signal.aborted || job.percent <= 5) throw error;
    if (loadAttempt === config.loadAttempt) loadAttempt++;
    config.loadAttempt = loadAttempt;
    await preload(config);
  }
  if (signal.aborted) throw new Error("timeout");
  progress(85);
  const input = new Blob([frame.data], { type: `image/x-rgba8;width=${frame.width};height=${frame.height}` });
  const output = await segmentForeground(input, config);
  const rgba = new Uint8ClampedArray(await output.arrayBuffer());
  if (rgba.length !== frame.data.length || !hasCutout(rgba)) throw new Error("invalid_mask");
  return rgba;
}

async function compute(frame, job) {
  const controller = new AbortController();
  let timeout;
  let rejectTimeout;
  const deadline = new Promise((_, reject) => {
    rejectTimeout = reject;
  });
  const report = (value) => {
    if (Math.round(value) <= job.percent) return;
    job.percent = Math.round(value);
    // A slow but advancing first-time download can take several minutes.
    clearTimeout(timeout);
    timeout = setTimeout(() => rejectTimeout(new Error("timeout")), 120000);
    for (const listener of job.listeners) listener(job.percent);
  };
  try {
    loading.add(report);
    report(5);
    return await Promise.race([infer(frame, report, controller.signal, job), deadline]);
  } catch (error) {
    controller.abort();
    if (job.percent < 85) loadAttempt++;
    throw error;
  } finally {
    clearTimeout(timeout);
    loading.delete(report);
  }
}

// Only keep a successful mask for the lifetime of its decoded photo. Switching
// to solid and back to AI also joins an inference that's still in progress.
export async function inferMask(frame, onProgress, image) {
  const src = image?.currentSrc || image?.src;
  const { width, height } = frame;
  let job = src && masks.get(image);
  if (!job || job.src !== src || job.width !== width || job.height !== height) {
    job = { src, width, height, listeners: new Set(), percent: 0 };
    job.result = compute(frame, job);
    if (src) masks.set(image, job);
  }
  if (onProgress) job.listeners.add(onProgress);
  try {
    onProgress?.(job.percent);
    return (await job.result).slice();
  } catch (error) {
    if (src && masks.get(image) === job) masks.delete(image);
    throw error;
  } finally {
    job.listeners.delete(onProgress);
  }
}
