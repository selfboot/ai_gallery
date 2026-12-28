import { saveAs } from "file-saver";

const types = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
};

export async function downloadPages(pages, format, signal) {
  const worker = new Worker(new URL("./export.worker.js", import.meta.url));
  let timer;
  try {
    const bytes = await new Promise((resolve, reject) => {
      const fail = () => reject(new Error("failed"));
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.bytes);
      worker.onerror = fail;
      signal.addEventListener("abort", fail, { once: true });
      timer = setTimeout(fail, 90000);
      worker.postMessage({ pages, format });
    });
    const name = pages[0].title.replace(/[\\/:*?"<>|]/g, "_").replace(/[. ]+$/, "") || "Sign-in";
    const filename = name + "." + format;
    saveAs(new Blob([bytes], { type: types[format] }), filename);
    return filename;
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}
