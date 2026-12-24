import { FONT_URL, layout, prepareSvg } from "./logic";

export function createBatch(settings) {
  let worker;
  let cancel;
  let stopped = false;
  const fontUrl = settings.font ? URL.createObjectURL(settings.font) : FONT_URL;

  function stop() {
    stopped = true;
    cancel?.();
    worker?.terminate();
    if (settings.font) URL.revokeObjectURL(fontUrl);
  }

  async function convert(file) {
    if (!/\.svg$/i.test(file.name)) throw new Error("invalid");
    const drawing = file.drawing ?? prepareSvg(await file.text());
    if (stopped) throw new Error("cancelled");
    const page = layout(drawing, settings.paper, settings.margin);
    worker ??= new Worker(new URL("./convert.worker.js", import.meta.url));
    return new Promise((resolve, reject) => {
      const fail = () => {
        clearTimeout(timer);
        worker.terminate();
        worker = null;
        reject(new Error("failed"));
      };
      const timer = setTimeout(fail, 60000);
      cancel = () => {
        clearTimeout(timer);
        reject(new Error("cancelled"));
      };
      worker.onerror = fail;
      worker.onmessage = ({ data }) => {
        clearTimeout(timer);
        if (data.error) reject(new Error(data.error));
        else resolve({ ...data, source: drawing.source });
      };
      try {
        worker.postMessage({ drawing, page, fontUrl });
      } catch {
        fail();
      }
    }).finally(() => { cancel = null; });
  }
  return { convert, stop };
}
