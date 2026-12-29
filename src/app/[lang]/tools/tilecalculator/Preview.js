import { useEffect, useRef, useState } from "react";
import { Grid2X2, Download, TriangleAlert, Scissors, Check } from "lucide-react";
import { dimensions, drawPlan, money, palette } from "./drawing";
import { calculate, winners } from "./tileLayout";

function Diagram({ result, unit, focus, mini, tr }) {
  const canvas = useRef(null);
  const denseLabel = tr("dense");
  useEffect(() => {
    const node = canvas.current;
    const paint = () => {
      const { clientWidth: width, clientHeight: height } = node;
      const ratio = Math.min(window.devicePixelRatio || 1, 3);
      node.width = width * ratio;
      node.height = height * ratio;
      const ctx = node.getContext("2d");
      ctx.scale(ratio, ratio);
      drawPlan(ctx, width, height, result, unit, focus, mini, denseLabel);
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(node);
    return () => observer.disconnect();
  }, [result, unit, focus, mini, denseLabel]);
  return <canvas ref={canvas} role="img"
    aria-label={tr("grid", { x: result.x.count, y: result.y.count }) + " · " + tr("counts", result)}
    className={mini ? "h-32 w-full" : "block h-[290px] w-full sm:h-[350px] xl:h-[370px]"} />;
}

function Swatch({ kind }) {
  return <span className="inline-block h-3 w-3 rounded-sm border"
    style={{ borderColor: palette[kind].stroke, background: palette[kind].fill }} />;
}

const panel = "min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm";
const heading = "flex items-center gap-2 font-semibold text-slate-900";

function CutList({ r, tr, fmt, focus, setFocus }) {
  return <div className="space-y-3 p-4 sm:px-5">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <h3 className={heading}><Scissors size={17} className="text-slate-500" />{tr("cutList")}</h3>
      <p className="text-xs text-slate-500">{r.cut ? tr("highlight") : tr("noCut")}</p>
    </div>
    {r.cut > 0 && <div className="flex flex-wrap gap-2">
      {r.cuts.map(g => <button key={g.key} aria-pressed={focus === g.key}
        onClick={() => setFocus(focus === g.key ? "" : g.key)}
        className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums hover:bg-slate-50 aria-pressed:border-blue-600 aria-pressed:bg-blue-50">
        <Swatch kind={g.kind} />{fmt.size(g.w, g.h)}<span className="font-semibold">× {g.count}</span>
      </button>)}
    </div>}
    {r.narrow && <p className="flex gap-2 rounded-lg bg-red-50 p-2.5 text-sm text-red-800">
      <TriangleAlert size={17} className="mt-0.5 shrink-0" />{tr("risk")}
    </p>}
    {(r.x.trailingGap > 0 || r.y.trailingGap > 0) && <p className="text-sm text-amber-800">
      {tr("trailing", { x: fmt.length(r.x.trailingGap), y: fmt.length(r.y.trailingGap) })}
    </p>}
  </div>;
}

function AlternateLayouts({ tr, data, active, patchPlan, fmt }) {
  const plan = data.plans[active];
  const alternatives = [{ align: plan.align === "center" ? "corner" : "center" }];
  if (Number(plan.width) !== Number(plan.height)) alternatives.push({ width: plan.height, height: plan.width });
  return <div className="space-y-2 border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm sm:px-5">
    {alternatives.map(patch => {
      const result = calculate(data.room, { ...plan, ...patch }, data.unit);
      const name = patch.align || "rotate";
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

export function Preview({ tr, data, results, active, download, patchPlan }) {
  const r = results[active];
  const [highlight, setHighlight] = useState(null);
  const focus = highlight?.result === r ? highlight.key : "";
  const fmt = dimensions(data.unit);
  const invalid = results.findIndex(item => item.error);
  const option = index => tr("option", { id: "ABC"[index] });
  const multi = results.length > 1;
  return <section className={panel + " overflow-hidden"} id="tile-preview">
    <div className="flex flex-wrap items-center justify-between gap-2 p-4 sm:px-5">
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
      <div className="space-y-2 px-4 pb-4 sm:px-5" aria-live="polite">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["buy", tr("boxes", { n: r.boxes })],
            ["bought", tr("tiles", { n: r.bought })],
            ["edge", r.edge === null ? "—" : fmt.length(r.edge)],
            ["total", money(r.cost, data.currency)],
          ].map(([name, value]) => <div key={name}>
            <dt className="text-sm text-slate-600">{tr(name)}</dt>
            <dd className={"mt-1 break-words text-lg font-bold tracking-tight xl:text-xl tabular-nums " +
              (name === "total" ? "text-blue-700" : "")}>{value}</dd>
          </div>)}
        </dl>
        <p className="text-sm leading-5 text-slate-600">{tr("equation", r)}</p>
      </div>
      <div className="border-y border-slate-200 bg-slate-50"
        style={{ backgroundImage: "radial-gradient(#cbd5e1 0.8px, transparent 0.8px)", backgroundSize: "16px 16px" }}>
        <Diagram result={r} unit={data.unit} focus={focus} tr={tr} />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white/90 px-4 py-3 text-sm text-slate-700 sm:px-5">
          <span className="font-medium">{fmt.area(r.area)} · {tr("grid", { x: r.x.count, y: r.y.count })}</span>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {["full", "cut", ...(r.narrow ? ["narrow"] : [])].map(kind =>
              <span key={kind} className="flex items-center gap-1.5">
                <Swatch kind={kind} />{tr(kind)} {kind !== "narrow" && r[kind]}
              </span>)}
          </div>
        </div>
      </div>
      <CutList r={r} tr={tr} fmt={fmt} focus={focus} setFocus={key => setHighlight({ result: r, key })} />
      <AlternateLayouts tr={tr} data={data} active={active} patchPlan={patchPlan} fmt={fmt} />
    </>}
  </section>;
}

export function Comparison({ tr, data, results, active, edit }) {
  const fmt = dimensions(data.unit);
  const bestCost = winners(results, "cost");
  const fewestCuts = winners(results, "cut");
  return <section className="space-y-3 scroll-mt-20" id="tile-compare">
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
            <p className="font-semibold text-slate-900">{fmt.size(r.x.tile, r.y.tile)} · {tr(data.plans[i].align)}</p>
            <p>{tr("counts", r)} · {tr("edge")} {r.edge ? fmt.length(r.edge) : "—"}</p>
            <p>{tr("order", { boxes: r.boxes, tiles: r.bought })} · {tr("leftover", { n: r.bought - r.used })}</p>
            <p>{r.price !== null && data.currency + r.price + " " + tr(data.plans[i].by) + " · "}{tr("perBox", { n: r.pack })}</p>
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
