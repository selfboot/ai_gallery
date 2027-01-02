import { useMemo, useState } from "react";
import { ArrowLeftRight, ArrowUpDown, ChevronLeft, ChevronRight, Download, Scissors, ZoomIn, ZoomOut } from "lucide-react";
import BandPieces from "./BandPieces";
import { rounded } from "../tilecalculator/measurements";
import { format, money, areaLabel, feeLabel } from "./floor";
import {
  deltaText, diagram, directionName, downloadCuts, downloadPlan, kind, legend, marked, palette,
  patternName, smallCut, stats, stockText, warnings,
} from "./diagram";

const panel = "min-w-0 rounded-xl border border-slate-200 bg-white";
const link = "inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline";
const icon = "rounded-md border border-slate-200 bg-white p-2 text-slate-700 hover:bg-blue-50 disabled:opacity-35";
const title = "flex items-center gap-2 font-semibold";
const priceRows = ["material", "labor", "underlay", "trim", "extras"];

function Diagram({ shape, layout, unit, tr, rowIndex, choose, piece }) {
  const [zoom, setZoom] = useState(false);
  const graph = useMemo(() => diagram(shape, layout), [shape, layout]);
  const fmt = format(unit);
  const selected = graph.rows[rowIndex];
  const marker = piece && graph.marker(piece);
  function inspect(event, index) {
    if (!layout.pattern) return choose(index === rowIndex ? -1 : index);
    const matrix = event.currentTarget.getScreenCTM?.();
    const point = matrix && new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    choose(index, point && graph.hit(index, point));
  }
  const description = [layout.pattern && patternName(layout, tr), directionName(layout, tr), stats(layout, tr)]
    .filter(Boolean).join(" · ");
  return <>
    <div className="relative border-y border-slate-200 bg-slate-50"
      style={{ backgroundImage: "radial-gradient(#d6e2f0 0.8px, transparent 0.8px)", backgroundSize: "16px 16px" }}>
      <div className="h-[265px] overflow-auto sm:h-[clamp(315px,41vh,435px)]">
        <svg viewBox="0 0 820 540" role="img" aria-label={description} className="block"
          style={{ width: zoom ? "200%" : "100%", height: zoom ? "200%" : "100%" }}>
          <path d={graph.outline} fill="#fff" fillRule="evenodd" />
          {graph.rows.map(({ groups, flagged }, i) => <g key={i}
            className="cursor-pointer hover:brightness-95" opacity={selected && rowIndex !== i ? 0.42 : 1}
            onClick={event => inspect(event, i)}>
            <title>{tr(layout.pattern ? "bandNumber" : "rowNumber", { n: i + 1 })}</title>
            {Object.entries(groups).map(([style, d]) => <path key={style} d={d} fillRule="evenodd"
              fill={palette[style][0]} stroke={rowIndex === i ? "#1d4ed8" : palette[flagged ? "flagged" : style][1]}
              strokeWidth={rowIndex === i || flagged ? 2 : 1} />)}
          </g>)}
          {piece && <path d={graph.trace(piece.paths)} fill="#2563eb" fillRule="evenodd" stroke="#1e40af"
            strokeWidth={2} pointerEvents="none" />}
          <path d={graph.outline} stroke="#475569" strokeWidth="1.3" fill="none" pointerEvents="none" />
          {marker && <circle cx={marker.x} cy={marker.y} r="10" stroke="#1d4ed8" strokeWidth="3"
            fill="#3b82f6" fillOpacity=".15" pointerEvents="none" />}
          <g fill="#334155" fontWeight="600" fontSize="23" textAnchor="middle">
            <text x="410" y={graph.top - 15}>{fmt.room(shape.width)}</text>
            <text transform={"translate(" + (graph.left - 16) + " 270) rotate(-90)"}>{fmt.room(shape.height)}</text>
          </g>
        </svg>
      </div>
      <button className={"absolute right-2 top-2 shadow-sm " + icon} aria-label={tr(zoom ? "zoomOut" : "zoomIn")}
        onClick={() => setZoom(!zoom)}>{zoom ? <ZoomOut size={17} /> : <ZoomIn size={17} />}</button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 text-sm">
      <span>{tr("area")} {fmt.area(shape.area)}</span>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-700">
        {legend(layout).map(k =>
          <span key={k} className="flex items-center gap-1">
            <span className="h-3 w-3 rounded-sm border" style={{ background: palette[k][0], borderColor: palette[k][1] }} />{tr(k)}
          </span>)}
      </div>
    </div>
  </>;
}

function RowInspector({ layout, piece, plan, unit, index, choose, tr, exportCsv }) {
  const fmt = format(unit);
  const { rows } = layout;
  const row = rows[index];
  const band = !!layout.pattern;
  const all = tr(band ? "allBands" : "allRows");
  return <section className="space-y-2 px-4 py-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className={title}><Scissors size={17} className="text-blue-600" />{tr(band ? "bandList" : "list")}</h3>
      <button className={link} onClick={exportCsv}><Download size={15} />{tr("csv")}</button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
      <span className="text-slate-600">{stats(layout, tr)}</span>
      <div className="flex items-center gap-1">
        <button className={icon} disabled={index <= 0} aria-label={tr(band ? "prevBand" : "prev")} onClick={() => choose(index - 1)}><ChevronLeft size={15} /></button>
        <select aria-label={tr(band ? "chooseBand" : "chooseRow")} value={index} onChange={event => choose(Number(event.target.value))}
          className="h-[33px] rounded-md border border-slate-200 bg-white px-2 font-medium">
          <option value={-1}>{all}</option>
          {rows.map((r, i) => <option key={i} value={i}>{tr(layout.pattern ? "bandNumber" : "rowNumber", { n: i + 1 })}{marked(r) ? " !" : ""}</option>)}
        </select>
        <button className={icon} disabled={index === rows.length - 1} aria-label={tr(band ? "nextBand" : "next")} onClick={() => choose(index + 1)}>
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
    {row ? <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
      <div className="flex flex-wrap justify-between gap-1">
        <span>{tr(layout.pattern ? "bandNumber" : "rowNumber", { n: index + 1 })} · {tr(band ? "bandWidth" : "rowWidth")} {fmt.board(row.width)}</span>
        <button className={link} onClick={() => choose(-1)}>{all}</button>
      </div>
      {band ? <BandPieces plan={plan} layout={layout} row={row} piece={piece} tr={tr} unit={unit}
        change={p => choose(index, p)} /> : <>
        <p className="text-xs text-slate-600">{tr(layout.direction === "horizontal" ? "leftRight" : "topBottom")} · {tr("sourceHint")}</p>
        <div className="flex max-h-44 flex-wrap gap-1.5 overflow-auto">
          {row.pieces.map((p, i) => <span key={i} className="flex items-center gap-1">
            {i > 0 && p.run !== row.pieces[i - 1].run && <span className="px-1 text-slate-500">{tr("break")}</span>}
            <span className="rounded-md border px-2 py-1 tabular-nums" style={{ background: palette[kind(p)][0], borderColor: palette[kind(p)][1] }}>
              #{p.source} · {fmt.board(p.length)}{p.reused && " ↺"}
            </span>
          </span>)}
        </div>
      </>}
      {marked(row) && <p className="text-red-700">{warnings(row, tr)}</p>}
    </div> : <p className="text-xs leading-5 text-slate-500">{tr(band ? "bandHint" : "pickHint")}</p>}
    {!!layout.flagged && <div className="rounded-lg bg-red-50 p-2.5 text-sm text-red-800">
      <span>{tr(band ? "bandFlagHint" : "flagHint", { n: layout.flagged })} </span>
      <button className="font-medium underline" onClick={() => {
        const next = rows.findIndex((r, i) => i > index && marked(r));
        choose(next === -1 ? rows.findIndex(marked) : next);
      }}>{tr(band ? "inspectBand" : "goIssue")}</button>
    </div>}
  </section>;
}

export function FloorPreview({ shape, result, unit, currency, quote, spare, tr, selected, changeDirection }) {
  const [selection, setSelection] = useState(null);
  const [failed, setFailed] = useState(false);
  const layout = result.options?.[selected];
  const rowIndex = selection?.rows === layout?.rows && layout ? selection.index : -1;
  const piece = rowIndex < 0 ? null : selection?.piece;
  function choose(index, clicked) {
    const pieces = layout.pattern && layout.rows[index]?.pieces;
    const picked = pieces && (clicked || pieces.find(p => smallCut(p, result)) || pieces.find(p => p.cut) || pieces[0]);
    setSelection({ rows: layout.rows, index, piece: picked });
  }
  const fmt = format(unit);
  async function save(csv) {
    try {
      if (csv) downloadCuts(layout, unit, tr);
      else await downloadPlan({ shape, plan: result, layout, unit, currency, quote, spare, tr });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return <section id="floor-plan" className={panel + " scroll-mt-16 overflow-hidden shadow-sm"}>
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
      <h2 className={title}>{layout?.pattern ? patternName(layout, tr) : tr("preview")}</h2>
      <button className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
        disabled={!layout} onClick={() => save(false)}><Download size={16} />{tr("png")}</button>
    </div>
    {failed && <p role="alert" className="mx-4 mb-3 text-red-700">{tr("failed")}</p>}
    {!layout ? <p role="alert" className="mx-4 mb-4 rounded-lg bg-red-50 p-4 text-red-800">{tr(result.error)}</p> : <>
      <div role="group" aria-label={tr("direction")} className="grid grid-cols-2 items-stretch gap-2 px-3 sm:px-4">
        {result.options.map((r, i) => {
          const Arrow = i ? ArrowUpDown : ArrowLeftRight;
          return <button key={r.direction} aria-pressed={i === selected} aria-label={directionName(r, tr)}
            onClick={() => changeDirection(i)}
            className="flex min-w-0 flex-col gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-left hover:border-blue-400 aria-pressed:border-blue-500 aria-pressed:bg-blue-50 sm:px-3">
            <span className="flex w-full flex-wrap items-center justify-between gap-x-1 text-sm font-semibold">
              <span className="flex items-center gap-1.5"><Arrow size={16} className="text-blue-600" />{directionName(r, tr)}</span>
              {!!r.flagged ? <span className="text-xs text-red-700">{tr("check")}</span> :
                !result.tied && result.preferred === i && <span className="text-xs text-emerald-700">{tr("suggest")}</span>}
            </span>
            <span className="flex w-full flex-wrap items-baseline justify-between gap-x-2 font-bold tabular-nums">
              <span className="text-xl tracking-tight">{tr("boxes", { n: r.boxes })}</span>
              {r.total !== null && <span className="break-all text-base text-blue-700">{money(r.total, currency)}</span>}
            </span>
            <span className="flex w-full flex-wrap justify-between gap-x-2 text-xs leading-5 text-slate-600">
              <span>{tr("usage", { n: r.used, cuts: r.cuts })}</span>
              <span>{tr("waste")} {r.wastePercent}%</span>
            </span>
          </button>;
        })}
      </div>
      <div className="space-y-2 px-4 py-3 text-sm text-slate-700" aria-live="polite">
        <p><strong>{directionName(layout, tr)}</strong> · {tr("equation", {
          used: layout.used, reserve: layout.reserve, extra: layout.extra, bought: layout.bought,
        })}</p>
        {layout.pattern && <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-slate-800">
          {stockText(layout, tr)}
        </p>}
        {layout.delta !== null && <p className="rounded-lg bg-slate-100 px-3 py-2 font-medium">
          {deltaText(layout, tr, currency)}
        </p>}
      </div>
      <Diagram shape={shape} layout={layout} unit={unit} tr={tr} rowIndex={rowIndex} piece={piece} choose={choose} />
      <RowInspector layout={layout} unit={unit} tr={tr} index={rowIndex} plan={result}
        piece={piece} choose={choose} exportCsv={() => save(true)} />
      <div className="space-y-2 border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-x-2 font-semibold">
          <h3>{tr(quote.sample ? "sampleTotal" : "total")}</h3>
          <span className="break-all text-lg text-blue-700">{money(layout.total, currency)}</span>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
          {priceRows.filter(k => k === "material" || layout[k]).map(k => <span key={k}>
            {tr(feeLabel(k))} {money(layout[k], currency)}
          </span>)}
        </div>
        <p className="text-xs leading-5 text-slate-600">{tr("installed")} {fmt.area(layout.area)} · {tr("waste")} {fmt.area(layout.waste)}
          {" · "}{tr("boughtArea")} {fmt.area(result.length * result.width * layout.bought)}
          {" · "}{tr("unused", { n: layout.bought - layout.used })}</p>
      </div>
    </>}
  </section>;
}

export function Comparison({ results, data, tr, active, edit }) {
  const valid = results.flatMap(r => r.options || []).filter(r => !r.flagged && r.total != null);
  const min = Math.min(...valid.map(r => r.total));
  const distinct = valid.length && valid.some(r => r.total !== min);
  const fmt = format(data.unit);
  return <section id="floor-compare" className="scroll-mt-16 space-y-3">
    <h2 className="text-lg font-semibold">{tr("compare")}</h2>
    <div className={"grid items-start gap-3 " + (results.length === 3 ? "lg:grid-cols-3" : "md:grid-cols-2")}>
      {results.map((r, i) => {
        const quote = data.plans[i].quote;
        return <article key={i} className={panel + " space-y-2 p-4 " + (i === active ? "border-blue-400" : "")}>
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="font-semibold">{tr("option", { id: "ABC"[i] })} · {patternName(data.plans[i].spec, tr)}</h3>
            <button className={link} onClick={() => edit(i)}>{tr("edit")}</button>
          </div>
          {r.error ? <p className="text-sm text-red-700">{tr(r.error)}</p> : <>
            <p className="text-sm">{fmt.size(r.length)} × {fmt.board(r.width)} · {tr("perBox", { n: quote.pack })}
              {r.options[0].material != null && " · " + data.currency + quote.price + " " + tr(quote.by)}</p>
            {r.options.map((o, dir) => <button key={dir} className="w-full space-y-1 rounded-lg bg-slate-50 p-2.5 text-left text-sm hover:bg-blue-50"
              onClick={() => edit(i, dir)}>
              <span className="flex flex-wrap items-center justify-between gap-1 font-semibold">
                {directionName(o, tr)} · {tr("boxes", { n: o.boxes })}
                <span className="break-all">{money(o.total, data.currency)}</span>
              </span>
              <span className="block text-xs leading-5 text-slate-600">
                {tr("material")} {money(o.material, data.currency)} · {tr("laborCost")} {money(o.labor, data.currency)}
                {" · "}{tr("sundries")} {money(rounded(o.underlay + o.trim + o.extras, 2), data.currency)}
              </span>
              {o.pattern && <span className="block text-xs text-slate-700">{stockText(o, tr)}</span>}
              {o.delta !== null && <span className="block text-xs">{deltaText(o, tr, data.currency)}</span>}
              {!!o.flagged ? <span className="text-xs text-red-700">{tr(o.pattern ? "bandCount" : "flagCount", { n: o.flagged })}</span> :
                !!distinct && o.total === min && <span className="text-xs font-semibold text-emerald-700">{tr("lowest")}</span>}
            </button>)}
            <p className="text-xs text-slate-600">{quote.sample && tr("sampleTotal") + " · "}
              {tr("laborBy")} {tr(quote.laborBy)} ({areaLabel(quote.basis)})</p>
          </>}
        </article>;
      })}
    </div>
  </section>;
}
