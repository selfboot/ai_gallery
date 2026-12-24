import { useEffect, useRef, useState } from "react";
import { hasOverflow } from "./logic";

async function draw(bytes, canvas, task) {
  const pdf = await import("pdfjs-dist");
  if (task.disposed) return;
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  task.loading = pdf.getDocument({ data: bytes.slice(), isEvalSupported: false });
  const doc = await task.loading.promise;
  const page = await doc.getPage(1);
  if (task.disposed) return;
  const { width, height } = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: 1600 / Math.max(width, height) });
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
  if (task.disposed) return;
  const { items } = await page.getTextContent();
  return hasOverflow(items, width, height);
}

export default function Preview({ item, t }) {
  const canvas = useRef(null);
  const original = useRef(null);
  const [status, setStatus] = useState("loading");
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const task = {};
    const url = URL.createObjectURL(new Blob([item.result.source], { type: "image/svg+xml" }));
    original.current.src = url;
    draw(item.result.bytes, canvas.current, task)
      .then(outside => {
        if (!task.disposed) {
          setOverflow(outside);
          setStatus("");
        }
      })
      .catch(() => { if (!task.disposed) setStatus("previewError"); });
    return () => {
      task.disposed = true;
      task.loading?.destroy();
      URL.revokeObjectURL(url);
    };
  }, [item]);
  const frame = "flex h-56 items-center justify-center overflow-auto rounded-lg border border-slate-200 bg-white p-2 sm:h-72";
  return <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-2">
    <div>
      <p className="mb-1 text-sm font-medium">{t("svgtopdf_source")}</p>
      <div className={frame}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={original} alt={t("svgtopdf_source")} className="h-full w-full object-contain" />
      </div>
    </div>
    <div>
      <p className="mb-1 text-sm font-medium">{t("svgtopdf_actual")}</p>
      {overflow && <p role="alert" className="mb-2 text-sm text-amber-800">{t("svgtopdf_overflow")}</p>}
      <div className={frame}>
        {status && <span className="text-sm text-slate-600">{t("svgtopdf_" + status)}</span>}
        <canvas ref={canvas} aria-label={t("svgtopdf_actual")} className={status ? "hidden" : "h-full w-full object-contain"} />
      </div>
    </div>
  </div>;
}
