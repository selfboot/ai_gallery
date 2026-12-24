import { renderPdf } from "./render";

let cachedFont;
self.onmessage = async ({ data: { drawing, page, fontUrl } }) => {
  try {
    if (drawing.chars && !cachedFont) {
      const response = await fetch(fontUrl).catch(() => { throw new Error("font"); });
      if (!response.ok) throw new Error("font");
      cachedFont = new Uint8Array(await response.arrayBuffer());
    }
    const result = await renderPdf(drawing, page, cachedFont);
    self.postMessage(result, [result.bytes.buffer]);
  } catch (error) {
    self.postMessage({ error: ["font", "badImage"].includes(error.message) ? error.message : "failed" });
  }
};
