import { memo } from "react";
import { bonds, shapes, iconTiles, selectPattern } from "./patterns";

const Icon = memo(function Icon({ id }) {
  const { angle, paths } = iconTiles(id);
  return <svg viewBox="-25 -14 50 28" className="h-7 w-12 max-w-full" aria-hidden="true">
    <g transform={"rotate(" + angle + ")"} stroke="currentColor" strokeWidth="0.85" strokeLinejoin="round">
      <path fill="currentColor" fillOpacity={0.09} d={paths.filter(p => !p.secondary).map(p => p.path).join("")} />
      <path fill="#fcd34d" d={paths.filter(p => p.secondary).map(p => p.path).join("")} />
    </g>
  </svg>;
});

export default function PatternPicker({ plan, patchPlan, unit, tr }) {
  const pattern = plan.pattern || "straight";
  const rect = !shapes.includes(pattern);
  function choose(next) {
    if (next !== pattern) patchPlan(selectPattern(plan, next, unit));
  }
  return <div className="space-y-2">
    <div role="group" aria-label={tr("tileShape")} className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
      {[[true, "rect", plan.lastBond || "straight", bonds.length], [false, "irregular", plan.lastShape || shapes[0], shapes.length]]
        .map(([regular, name, next, count]) => <button type="button" key={name} aria-pressed={rect === regular} aria-label={tr(name)}
          className="rounded-md px-1 py-1.5 text-sm font-medium text-slate-600 hover:text-blue-700 aria-pressed:bg-white aria-pressed:text-blue-700 aria-pressed:shadow-sm"
          onClick={() => { if (rect !== regular) choose(next); }}>
          {tr(name)} <span className="ml-1 text-xs tabular-nums opacity-80">{count}</span>
        </button>)}
    </div>
    <div role="group" aria-label={tr(rect ? "bond" : "irregular")} className="grid grid-cols-3 gap-1.5 min-[390px]:grid-cols-4">
      {(rect ? bonds : shapes).map(id => <button key={id} aria-pressed={id === pattern} type="button"
        className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-slate-200 px-0.5 py-1.5 text-xs font-medium text-slate-600 hover:border-blue-400 aria-pressed:border-blue-500 aria-pressed:bg-blue-50 aria-pressed:text-blue-700"
        onClick={() => choose(id)}>
        <Icon id={id} />
        <span className="max-w-full break-words">{tr(id)}</span>
      </button>)}
    </div>
    {["half", "third", "diagonal"].includes(pattern) && <p className="text-xs leading-5 text-slate-600">{tr("help_" + pattern)}</p>}
  </div>;
}
