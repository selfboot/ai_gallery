import { useMemo } from "react";
import { ArrowUpRight, LayoutGrid } from "lucide-react";
import { calculate, example } from "./tileLayout";
import { dimensions, money } from "./drawing";

// These are editable versions of the calculations in each language's guide.
function examples(lang) {
  const us = lang === "en";
  const data = example(lang);
  const { room, plans: [plan] } = data;
  const quote = us ? { pack: "12", price: "2.39" } : { width: "800", height: "800", pack: "3", price: "" };
  const window = us
    ? { width: "1", height: "2", x: "2", y: "3" }
    : { width: "1.2", height: "1", x: "0.3", y: "0.3" };
  const wall = { ...room, width: us ? "5" : "3", height: us ? "8" : "2.4" };
  const kitchen = { ...room, width: us ? "8" : "2.4", height: us ? "1.5" : "0.6" };
  return [
    ["floorSample", { ...data, plans: [{ ...plan, price: us ? plan.price : "", samplePrice: us }, { ...plan, ...quote, samplePrice: us }] }],
    ["wallSample", { ...data, room: { ...wall, openings: [{ ...window, type: "window", shape: "rect" }] } }],
    ["kitchenSample", { ...data, room: kitchen, plans: [{ ...plan, width: us ? "6" : "150", height: us ? "3" : "75",
      pattern: "half", pack: "40", price: "", samplePrice: false }] }],
  ].map(([key, settings]) => ({
    key, settings, results: settings.plans.map(item => calculate(settings.room, item, data.unit)),
  }));
}

export default function Examples({ lang, tr, load }) {
  const samples = useMemo(() => examples(lang), [lang]);
  return <section id="tile-examples" className="scroll-mt-14 space-y-3 pt-3">
    <h2 className="flex items-center gap-2 text-lg font-semibold">
      <LayoutGrid className="text-blue-600" size={18} />{tr("sampleTitle")}
    </h2>
    <div className="grid gap-3 md:grid-cols-3">
      {samples.map(({ key, settings, results }) => {
        const fmt = dimensions(settings.unit);
        return <button key={key} type="button" onClick={() => load(settings)}
          className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 text-left text-sm text-slate-700 hover:border-blue-400 hover:bg-blue-50/50">
          <span className="font-semibold text-slate-900">{tr(key)}</span>
          <span>{tr(key + "Size")} · {fmt.area(results[0].area)}</span>
          <span className="space-y-1">{results.map((r, i) => <span key={i} className="block tabular-nums">
            {results.length === 1 ? tr("counts", { full: r.full, cut: r.cut })
              : r.cost === null ? fmt.size(r.x.tile, r.y.tile) : money(r.cost, settings.currency)}
            {" · "}{tr("boxes", { n: r.boxes })}
          </span>)}</span>
          <span className="mt-auto inline-flex items-center gap-1 pt-1 font-medium text-blue-700">
            {tr("openSample")}<ArrowUpRight size={15} />
          </span>
        </button>;
      })}
    </div>
  </section>;
}
