import { useEffect, useMemo, useRef, useState } from "react";
import { Grid2X2, Download, TriangleAlert, Scissors, Check, ZoomIn, ZoomOut } from "lucide-react";
import { dimensions, drawPlan, money, palette, downloadCuts, planSize, planTitle } from "./drawing";
import { rotatePlan } from "./patterns";
import { calculate, winners } from "./tileLayout";

// Keep the default layout visible in the initial HTML until canvas has painted.
// The parent bounds this to small rectangular grids.
function FirstFrame({ result }) {
  const { width, height, blocks, grout, margin } = result;
  return <div aria-hidden="true" className="pointer-events-none absolute inset-12">
    <svg className="h-full w-full" viewBox={`0 0 ${width} ${height}`}>
      {blocks.map(({ col, row, kind }) => {
        let path = "";
        for (let i = 0; i < col.repeat; i++) {
          const x = margin + col.start + i * (col.size + grout);
          for (let j = 0; j < row.repeat; j++) {
            const y = margin + row.start + j * (row.size + grout);
            path += `M${x} ${y}h${col.size}v${row.size}h-${col.size}Z`;
          }
        }
        return <path key={col.start + "-" + row.start} d={path} vectorEffect="non-scaling-stroke" {...palette[kind]} />;
      })}
    </svg>
  </div>;
}

function Diagram({ result, unit, focus, mini, tr }) {
  const canvas = useRef(null);
  const [painted, setPainted] = useState(false);
  const [zoom, setZoom] = useState(1);
  const anchor = useRef(null);
  function resize(next) {
    const view = canvas.current.parentElement;
    anchor.current = {
      x: (view.scrollLeft + view.clientWidth / 2) / zoom,
      y: (view.scrollTop + view.clientHeight / 2) / zoom,
    };
    setZoom(next);
  }
  const denseLabel = tr("dense");
  useEffect(() => {
    const node = canvas.current;
    if (anchor.current) {
      const view = node.parentElement;
      view.scrollLeft = anchor.current.x * zoom - view.clientWidth / 2;
      view.scrollTop = anchor.current.y * zoom - view.clientHeight / 2;
      anchor.current = null;
    }
    const paint = () => {
      const { clientWidth: width, clientHeight: height } = node;
      if (!width || !height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 3, 4096 / Math.max(width, height));
      node.width = width * ratio;
      node.height = height * ratio;
      const ctx = node.getContext("2d");
      ctx.scale(ratio, ratio);
      drawPlan(ctx, width, height, result, unit, focus, mini, denseLabel);
      setPainted(true);
    };
    const observer = new ResizeObserver(paint);
    observer.observe(node);
    return () => observer.disconnect();
  }, [result, unit, focus, mini, denseLabel, zoom]);
  const label = result.pieces ? tr(result.pattern) : tr("grid", { x: result.x.count, y: result.y.count });
  const chart = <canvas ref={canvas} role="img"
    aria-label={label + " · " + tr("counts", { full: result.full, cut: result.cut })}
    className="block" style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }} />;
  if (mini) return <div className="h-32">{chart}</div>;
  return <div className="relative">
    <div className="h-[280px] overflow-auto sm:h-[clamp(320px,44vh,440px)]">{chart}</div>
    {!painted && result.blocks && result.used <= 100 && <FirstFrame result={result} />}
    <div className="absolute right-2 top-2 flex items-center rounded-lg border border-slate-200 bg-white/95 shadow-sm">
      {zoom > 1 && <button className="p-2 text-slate-600" aria-label={tr("zoomOut")} onClick={() => resize(zoom - 1)}>
        <ZoomOut size={16} />
      </button>}
      {zoom < 3 && <button className="p-2 text-slate-600" aria-label={tr("zoomIn")} onClick={() => resize(zoom + 1)}>
        <ZoomIn size={16} />
      </button>}
    </div>
  </div>;
}

function Swatch({ kind }) {
  return <span className="inline-block h-3 w-3 rounded-sm border"
    style={{ borderColor: palette[kind].stroke, background: palette[kind].fill }} />;
}

const panel = "min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm";
const heading = "flex items-center gap-2 font-semibold text-slate-900";

function CutList({ r, tr, fmt, focus, setFocus, unit }) {
  const [expanded, setExpanded] = useState(false);
  const limit = 6;
  return <div className="space-y-3 p-4 sm:px-5">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <h3 className={heading}><Scissors size={17} className="text-slate-500" />{tr("cutList")}</h3>
      {r.cut > 0 && <button className="text-sm font-medium text-blue-700 hover:underline"
        onClick={() => downloadCuts(r, unit, tr)}>{tr(r.pieces ? "csv" : "cutCsv")} ↓</button>}
      <p className="text-xs text-slate-500">{r.cut ? tr(r.pieces ? "cutHelp" : "highlight") : tr("noCut")}</p>
    </div>
    {r.cut > 0 && <div className="flex max-h-64 flex-wrap gap-2 overflow-auto">
      {r.cuts.slice(0, expanded ? undefined : limit).map(g => <button key={g.key} aria-pressed={focus === g.key}
        onClick={() => setFocus(focus === g.key ? "" : g.key)}
        className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums hover:bg-slate-50 aria-pressed:border-blue-600 aria-pressed:bg-blue-50">
        <Swatch kind={g.kind} />{g.secondary && tr("secondary") + " "}{fmt.size(g.w, g.h)}<span className="font-semibold">× {g.count}</span>
      </button>)}
    </div>}
    {r.cuts.length > limit && <button className="text-sm font-medium text-blue-700" onClick={() => setExpanded(!expanded)}>
      {expanded ? tr("collapse") : tr("moreCuts", { count: r.cuts.length - limit })}
    </button>}
    {r.narrow && <p className="flex gap-2 rounded-lg bg-red-50 p-2.5 text-sm text-red-800">
      <TriangleAlert size={17} className="mt-0.5 shrink-0" />{tr(r.pieces ? "patternRisk" : "risk")}
    </p>}
    {!r.pieces && (r.x.trailingGap > 0 || r.y.trailingGap > 0) && <p className="text-sm text-amber-800">
      {tr("trailing", { x: fmt.length(r.x.trailingGap), y: fmt.length(r.y.trailingGap) })}
    </p>}
  </div>;
}

function AlternateLayouts({ tr, data, active, patchPlan, fmt }) {
  const plan = data.plans[active];
  const { room, unit } = data;
  const alternatives = useMemo(() => {
    const changes = [{ align: plan.align === "center" ? "corner" : "center" }];
    if ((plan.pattern && plan.pattern !== "straight") || Number(plan.width) !== Number(plan.height)) {
      changes.push(rotatePlan(plan));
    }
    return changes.map(patch => {
      const { error, pattern, boxes, cut, edge, narrow } = calculate(room, { ...plan, ...patch }, unit);
      return { patch, result: { error, pattern, boxes, cut, edge, narrow } };
    });
  }, [plan, room, unit]);
  return <div className="space-y-2 border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm sm:px-5">
    {alternatives.map(({ patch, result }) => {
      if (result.error) return null;
      const name = patch.align === "center" && result.pattern !== "straight" ? "centerPattern" : patch.align || "rotate";
      return <div key={name} className="flex flex-wrap items-center justify-between gap-1">
        <button className="font-medium text-blue-700 hover:underline" onClick={() => patchPlan(patch)}>{tr("try", { name: tr(name) })}</button>
        <span className="text-slate-600">
          {tr("boxes", { n: result.boxes })} · {tr("cut")} {result.cut}
          {result.edge !== null && <span className={result.narrow ? "text-red-700" : ""}> · {tr("edge")} {fmt.length(result.edge)}</span>}
        </span>
      </div>;
    })}
  </div>;
}

function Orders({ result, data, tr, fmt }) {
  if (result.orders.length === 1) return null;
  return <div className="space-y-1.5 text-sm">
    {result.orders.map(o => <div key={String(o.secondary)} className="flex flex-wrap items-center justify-between gap-x-3 rounded-lg bg-slate-50 px-3 py-2">
      <span className="font-medium">{tr(o.secondary ? "secondary" : "primary")}
        {o.secondary && " · " + tr("sideLabel", { size: fmt.length(Math.sqrt(o.stockArea)) })}
      </span>
      <span>{tr("placed", { n: o.used })} · {tr("order", { boxes: o.boxes, tiles: o.bought })}</span>
      <span className="font-medium">{money(o.cost, data.currency)}</span>
    </div>)}
    {result.cost === null && <p className="text-slate-600">{tr("needPrice")}</p>}
  </div>;
}

export function Preview({ tr, data, results, active, download, patchPlan }) {
  const r = results[active];
  const [highlight, setHighlight] = useState(null);
  const focus = highlight?.result === r ? highlight.key : "";
  const fmt = dimensions(data.unit);
  const invalid = results.findIndex(item => item.error);
  const option = index => tr("option", { id: "ABC"[index] });
  const multi = results.length > 1;
  return <section className={panel + " scroll-mt-14 overflow-hidden"} id="tile-preview">
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
      <h2 className={heading}><Grid2X2 size={18} className="text-blue-600" />
        {tr("layout")}{multi && " · " + option(active)}
      </h2>
      <button onClick={download} disabled={invalid >= 0}
        className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40">
        <Download size={16} />{tr(multi ? "exportAll" : "download")}
      </button>
    </div>
    {invalid >= 0 && invalid !== active && <p className="px-5 pb-4 text-sm text-red-700">
      {option(invalid)} · {tr(results[invalid].error)}
    </p>}
    {r.error ? <p role="alert" className="m-4 rounded-lg bg-red-50 p-4 text-red-800">{tr(r.error)}</p> : <>
      <div className="space-y-2 px-4 pb-3 sm:px-5" aria-live="polite">
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["buy", tr("boxes", { n: r.boxes })],
            ["bought", tr("tiles", { n: r.bought })],
            ["edge", r.edge === null ? "—" : fmt.length(r.edge)],
            ["total", money(r.cost, data.currency)],
          ].map(([name, value]) => <div key={name}>
            <dt className="text-sm text-slate-600">{tr(name === "total" && r.cost !== null && data.plans[active].samplePrice ? "priceExample" : name)}</dt>
            <dd className={"mt-1 break-words text-lg font-bold tracking-tight xl:text-xl tabular-nums " +
              (name === "total" ? "text-blue-700" : "")}>{value}</dd>
          </div>)}
        </dl>
        <p className="text-sm leading-5 text-slate-600">{tr("equation", {
          used: r.used, reserve: r.reserve, extra: r.extra, bought: r.bought,
        })}</p>
        <Orders result={r} data={data} tr={tr} fmt={fmt} />
      </div>
      <div className="border-y border-slate-200 bg-slate-50"
        style={{ backgroundImage: "radial-gradient(#cbd5e1 0.8px, transparent 0.8px)", backgroundSize: "16px 16px" }}>
        <Diagram key={active} result={r} unit={data.unit} focus={focus} tr={tr} />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white/90 px-4 py-2.5 text-sm text-slate-700 sm:px-5">
          <span className="font-medium">{r.pieces ? tr("net") + " " : ""}{fmt.area(r.area)} · {r.pieces
              ? planTitle(r, data.plans[active], tr) : tr("grid", { x: r.x.count, y: r.y.count })}</span>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {r.orders.length > 1 && <span className="flex items-center gap-1.5"><Swatch kind="secondary" />{tr("secondary")}</span>}
            {["full", "cut", ...(r.narrow ? ["narrow"] : [])].map(kind =>
              <span key={kind} className="flex items-center gap-1.5">
                <Swatch kind={kind} />{tr(kind)} {kind !== "narrow" && r[kind]}
              </span>)}
          </div>
        </div>
      </div>
      <CutList key={active + "-" + r.pattern} unit={data.unit} r={r} tr={tr} fmt={fmt} focus={focus} setFocus={key => setHighlight({ result: r, key })} />
      {r.used < 3000 && <AlternateLayouts tr={tr} data={data} active={active} patchPlan={patchPlan} fmt={fmt} />}
    </>}
  </section>;
}

export function Comparison({ tr, data, results, active, edit }) {
  const fmt = dimensions(data.unit);
  const bestCost = winners(results, "cost");
  const fewestCuts = winners(results, "cut");
  return <section className="space-y-3 scroll-mt-14" id="tile-compare">
    <h2 className="text-lg font-semibold">{tr("compare")}</h2>
    <div className={"grid gap-4 " + (results.length === 3 ? "md:grid-cols-3" : "sm:grid-cols-2")}>
      {results.map((r, i) => <article key={i} className={panel + " space-y-3 p-4 " + (i === active ? "border-blue-400" : "")}>
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">{tr("option", { id: "ABC"[i] })}</h3>
          <button className="text-sm font-medium text-blue-700 hover:underline" onClick={() => edit(i)}>{tr("edit")}</button>
        </div>
        {r.error ? <p className="text-sm text-red-800">{tr(r.error)}</p> : <>
          <div className="rounded-lg bg-slate-50"><Diagram result={r} unit={data.unit} mini tr={tr} /></div>
          <div className="space-y-1 text-sm leading-5 text-slate-600">
            <p className="font-semibold text-slate-900">{planSize(r, fmt)} · {planTitle(r, data.plans[i], tr)}</p>
            <p>{tr("counts", { full: r.full, cut: r.cut })} · {tr("edge")} {r.edge ? fmt.length(r.edge) : "—"}</p>
            <p>{tr("order", { boxes: r.boxes, tiles: r.bought })} · {tr("leftover", { n: r.bought - r.used })}</p>
            {r.orders.length === 1 ? <p>{r.price !== null && data.currency + r.price + " " + tr(data.plans[i].by) + " · "}{tr("perBox", { n: r.pack })}</p>
              : <Orders result={r} data={data} tr={tr} fmt={fmt} />}
          </div>
          <p className="break-words text-xl font-bold tabular-nums">{money(r.cost, data.currency)}</p>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            {bestCost !== null && r.cost === bestCost && <span className="flex items-center gap-1 text-emerald-700"><Check size={14} />{tr("cheapest")}</span>}
            {r.cut === fewestCuts && <span className="flex items-center gap-1 text-blue-700"><Check size={14} />{tr("fewest")}</span>}
            {r.narrow && <span className="text-red-700">{tr("narrow")}</span>}
          </div>
        </>}
      </article>)}
    </div>
  </section>;
}
