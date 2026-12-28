import { useEffect, useRef, useState } from "react";
import { Move, RotateCcw } from "lucide-react";
import { centered, initialSpec, placement, renderPhoto } from "./logic";

const original = { ...initialSpec, color: "" };

export default function Preview({ image, row, edit, tr }) {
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
    <div className="flex min-w-0 flex-col">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <strong>{tr(preview ? "preview" : "source")}</strong>
        <button type="button" disabled={!input || !width} aria-pressed={compare}
          className="rounded-lg border border-slate-300 px-3 py-1 text-blue-700 hover:bg-blue-50 disabled:opacity-50"
          onClick={() => setCompared(compare ? null : spec)}>{tr(compare ? "showResult" : "compare")}</button>
      </div>
      <div className="flex h-80 grow items-center justify-center overflow-hidden rounded-xl bg-slate-100 p-4 sm:h-96">
        <canvas ref={ref} aria-label={tr(preview ? "move" : "source")} tabIndex={preview ? 0 : -1}
          className={"block max-h-full max-w-full shadow-md " + (preview ? "touch-none cursor-move" : "")}
          onPointerDown={start} onPointerMove={onDrag} onLostPointerCapture={() => { drag.current = null; }}
          onKeyDown={onKey} />
      </div>
      <div className="my-3 flex min-h-5 items-center justify-center gap-1 text-xs text-slate-600">
        {preview && <Move size={14} aria-hidden />}{tr(preview ? "move" : "source")}
        {!preview && " · " + image.naturalWidth + " × " + image.naturalHeight + " px"}
      </div>
      <div className="flex items-center gap-3">
        <label className="flex min-w-0 flex-1 items-center gap-2">
          {tr("zoom")}
          <input type="range" className="min-w-0 flex-1 accent-blue-700" min={spec.color ? 60 : 100} max={240}
            disabled={!preview} value={spec.zoom} onChange={event => edit({ zoom: Number(event.target.value) })} />
        </label>
        <span className="tabular-nums">{spec.zoom}%</span>
        <button className="flex items-center gap-1 text-blue-700 disabled:opacity-50" type="button" disabled={!preview}
          onClick={() => edit(centered)}><RotateCcw size={14} aria-hidden />{tr("reset")}</button>
      </div>
    </div>
  );
}
