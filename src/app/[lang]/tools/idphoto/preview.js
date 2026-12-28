import { useEffect, useRef, useState } from "react";
import { Columns2, Move, RotateCcw } from "lucide-react";
import { centered, initialSpec, placement, renderPhoto } from "./logic";

const original = { ...initialSpec, color: "" };

export default function Preview({ image, row, edit, tr, sample }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const [compared, setCompared] = useState(null);
  const compare = compared === row.spec;
  const { spec, output, input, result } = row;
  const { width, height } = output;
  const preview = Boolean(!compare && input && width && height);
  const jpeg = result?.blob;

  useEffect(() => {
    const canvas = ref.current;
    if (!preview) {
      renderPhoto(canvas, image, { width: image.naturalWidth, height: image.naturalHeight }, original, 1000);
      return;
    }
    renderPhoto(canvas, input, { width, height }, spec, 1000);
    if (!jpeg) return;
    // Replace the live crop with the actual compressed JPG for inspection.
    const photo = new Image();
    const url = URL.createObjectURL(jpeg);
    photo.onload = () => canvas.getContext("2d").drawImage(photo, 0, 0, canvas.width, canvas.height);
    photo.src = url;
    return () => {
      photo.onload = null;
      URL.revokeObjectURL(url);
    };
  }, [image, input, spec, width, height, jpeg, preview]);

  function move(x, y) {
    const pos = placement(input, output, { ...spec, x, y });
    if (spec.x !== pos.x || spec.y !== pos.y) edit({ x: pos.x, y: pos.y });
  }
  function start(event) {
    if (!preview || !event.isPrimary || event.button !== 0) return;
    const canvas = event.currentTarget;
    canvas.setPointerCapture(event.pointerId);
    const { x, y } = placement(input, output, spec);
    drag.current = { x, y, startX: event.clientX, startY: event.clientY, width: canvas.clientWidth, height: canvas.clientHeight };
  }
  function onDrag(event) {
    if (!preview || !event.isPrimary || !drag.current) return;
    const d = drag.current;
    move(d.x + (event.clientX - d.startX) / d.width, d.y + (event.clientY - d.startY) / d.height);
  }
  function onKey(event) {
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!preview || !delta) return;
    event.preventDefault();
    const { x, y } = placement(input, output, spec);
    move(x + delta[0] / 100, y + delta[1] / 100);
  }
  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:px-4 md:sticky md:top-4 md:max-h-[max(32rem,calc(100svh-2rem))] xl:px-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex flex-col items-start gap-1 min-[405px]:flex-row min-[405px]:items-center min-[405px]:gap-2">
          <strong className="text-base font-semibold">{tr(preview ? "preview" : "source")}</strong>
          {sample && <span className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600">{tr("demo")}</span>}
        </div>
        <button type="button" disabled={!input || !width} aria-pressed={compare}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 aria-pressed:border-blue-500 aria-pressed:bg-blue-50 aria-pressed:text-blue-800 disabled:opacity-50"
          onClick={() => setCompared(compare ? null : spec)}>
          <Columns2 size={15} aria-hidden />{tr(compare ? "showResult" : "compare")}
        </button>
      </div>
      <div className="relative min-h-[clamp(15rem,37svh,23rem)] flex-1 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 md:min-h-[clamp(17rem,calc(100svh-25rem),30rem)]"
        style={{ backgroundImage: "radial-gradient(#dbe3ed 0.85px, transparent 1px)", backgroundSize: "14px 14px" }}>
        <div className="absolute inset-3 flex items-center justify-center">
          <canvas ref={ref} aria-label={tr(preview ? "move" : "source")} tabIndex={preview ? 0 : -1}
            className={"block max-h-full max-w-full shadow-md ring-1 ring-black/5 focus-visible:outline-blue-600 " + (preview ? "touch-none cursor-move" : "")}
            onPointerDown={start} onPointerMove={onDrag} onLostPointerCapture={() => { drag.current = null; }}
            onKeyDown={onKey} />
        </div>
      </div>
      <div className="mt-1.5 flex min-h-5 items-center justify-center gap-1 text-center text-xs text-slate-500">
        {preview && <Move size={14} className="shrink-0" aria-hidden />}{tr(preview ? "move" : "source")}
        {!preview && " · " + image.naturalWidth + " × " + image.naturalHeight + " px"}
      </div>
      <div className="mt-1 flex items-center gap-3">
        <label className="flex min-w-0 flex-1 items-center gap-3 font-medium">
          {tr("zoom")}
          <input type="range" className="h-8 min-w-0 flex-1 cursor-pointer accent-blue-700 disabled:cursor-default" min={spec.color ? 60 : 100} max={240}
            disabled={!preview} value={spec.zoom} onChange={e => edit({ zoom: Number(e.target.value) })} />
        </label>
        <span className="w-11 text-right tabular-nums">{spec.zoom}%</span>
        <button className="flex min-h-8 items-center gap-1 font-medium text-blue-700 hover:underline disabled:opacity-50" type="button" disabled={!preview}
          onClick={() => edit(centered)}><RotateCcw size={14} aria-hidden />{tr("reset")}</button>
      </div>
    </div>
  );
}
