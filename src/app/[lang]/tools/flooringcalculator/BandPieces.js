import { useEffect, useRef } from "react";
import { kind, palette, smallCut, smallMarker } from "./diagram";
import { format } from "./floor";

// The thumbnail uses exactly the local X/Y axes exported to CSV. The two
// hands are normalized to the same axes, with X following the long edge.
function StockOutline({ plan, piece, layout, tr }) {
  const { length, width } = plan;
  const shift = layout.pattern === "chevron" ? Math.round(width / Math.tan(layout.angle * Math.PI / 180)) : 0;
  const margin = length * 0.04;
  const marker = smallMarker(piece.localPaths, margin);
  const outline = piece.localPaths.map(points => "M" + points.map(p => p.X + " " + p.Y).join("L") + "Z").join("");
  return <svg viewBox={[-margin, -margin, length + shift + 2 * margin, width + 2 * margin].join(" ")}
    role="img" aria-label={tr("cutOutline") + " " + piece.hand + "#" + piece.source} className="h-16 w-full">
    <path d={"M0 0H" + length + "l" + shift + " " + width + "H" + shift + "Z"}
      fill="white" stroke="#64748b" strokeWidth={length / 160} strokeDasharray={length / 48} />
    <path d={outline} fillRule="evenodd" fill="#93c5fd" stroke="#2563eb" strokeWidth={length / 180} />
    {marker && <circle cx={marker.x} cy={marker.y} r={margin * 0.8} stroke="#1d4ed8"
      strokeWidth={length / 140} fill="#3b82f6" fillOpacity=".15" />}
  </svg>;
}

export default function BandPieces({ plan, layout, row, piece, change, tr, unit }) {
  const fmt = format(unit);
  const list = useRef(null);
  useEffect(() => {
    // Move only the chip list, keeping the room diagram in view on phones.
    const area = list.current;
    const chip = area.querySelector('[aria-pressed="true"]');
    if (!chip) return;
    const top = chip.offsetTop;
    if (top < area.scrollTop || top + chip.offsetHeight > area.scrollTop + area.clientHeight) {
      area.scrollTop = top - (area.clientHeight - chip.offsetHeight) / 2;
    }
  }, [piece]);
  return <>
    <div className="flex flex-wrap items-center justify-between gap-x-2 font-medium">
      <span>{piece.hand}#{piece.source} · {tr(kind(piece))}
        {smallCut(piece, plan) && <span className="text-red-700"> · {tr("check")}</span>}</span>
      <span className="tabular-nums">{fmt.size(piece.length)} × {fmt.board(piece.width)}</span>
    </div>
    <StockOutline plan={plan} layout={layout} piece={piece} tr={tr} />
    <p className="text-xs leading-5 text-slate-600">{tr("spanHint")}</p>
    <div ref={list} className="relative flex max-h-32 flex-wrap gap-1.5 overflow-auto p-0.5">
      {row.pieces.map(p => <button key={p.source} type="button" aria-pressed={piece.source === p.source}
        className="min-h-9 rounded-md border px-2 py-1 tabular-nums aria-pressed:ring-2 aria-pressed:ring-blue-600"
        style={{ background: palette[kind(p)][0], borderColor: smallCut(p, plan) ? "#dc2626" : palette[kind(p)][1] }}
        onClick={() => change(p)}>{p.hand}#{p.source}</button>)}
    </div>
  </>;
}
