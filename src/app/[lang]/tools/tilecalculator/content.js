"use client";

import { useMemo, useState } from "react";
import { BookOpen, Boxes, CopyPlus, Grid2X2, RotateCw, RotateCcw, Ruler, Trash2 } from "lucide-react";
import { useI18n } from "@/app/i18n/client";
import { calculate, changeUnits, example, presets, units } from "./tileLayout";
import { downloadPlan, money } from "./drawing";
import { Comparison, Preview } from "./Preview";

const heading = "flex flex-wrap items-center justify-between gap-2";
const title = "flex items-center gap-2 font-semibold";
const pair = "grid grid-cols-2 gap-3";
const link = "flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline";
const border = "rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus-within:border-blue-600 focus-within:ring-1 focus-within:ring-blue-600";
const select = border + " block h-10 w-full min-w-0 px-2 focus:outline-none";

function Input({ name, value, suffix, change, error, mode = "decimal", placeholder }) {
  return <label className="block min-w-0 space-y-1 text-sm font-medium text-slate-700">
    <span>{name}</span>
    <span className={border + " flex h-10 items-center gap-1 px-2.5 " + (error ? "border-red-500" : "")}>
      <input type="text" inputMode={mode} autoComplete="off" maxLength={18} aria-label={name}
        aria-invalid={!!error} value={value} onChange={e => change(e.target.value)} placeholder={placeholder}
        className="h-full w-full min-w-0 bg-transparent text-base font-medium tabular-nums outline-none sm:text-sm" />
      {suffix && <span className="shrink-0 text-xs font-normal text-slate-500">{suffix}</span>}
    </span>
  </label>;
}

function Tabs({ label, items, selected, onSelect }) {
  return <div role="group" aria-label={label} className="flex rounded-lg bg-slate-100 p-1">
    {items.map(([key, text]) => <button key={key} aria-pressed={key === selected}
      className="flex-1 rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-blue-700 aria-pressed:bg-white aria-pressed:text-blue-700 aria-pressed:shadow-sm"
      onClick={() => onSelect(key)}>{text}</button>)}
  </div>;
}

export default function TileCalculator({ lang = "en" }) {
  const { t } = useI18n();
  const tr = (key, params) => {
    if (lang === "en" && key === "boxes" && params.n === 1) return t("tilecalculator_oneBox");
    return t("tilecalculator_" + key, params);
  };
  const [data, setData] = useState(() => example(lang));
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState(false);
  const { room, plans, unit, currency } = data;
  const plan = plans[active];
  const u = units[unit];
  const results = useMemo(() => plans.map(p => calculate(room, p, unit)), [room, plans, unit]);
  const { error, boxes, cost } = results[active];
  const multi = plans.length > 1;
  const measureMode = unit === "imperial" ? "text" : "decimal";

  function update(patch) {
    setFailed(false);
    setData({ ...data, ...patch });
  }
  function patchPlan(patch) {
    update({ plans: plans.map((p, i) => i === active ? { ...p, ...patch } : p) });
  }
  function roomField(key, name, suffix, invalid) {
    return <Input name={tr(name)} value={room[key]} suffix={suffix}
      change={value => update({ room: { ...room, [key]: value } })}
      mode={key === "spare" ? "decimal" : measureMode} error={error === invalid} />;
  }
  function planField(key, name, invalid = "badTile") {
    return <Input name={tr(name)} value={plan[key]} suffix={u.tile} mode={measureMode}
      change={value => patchPlan({ [key]: value })} error={error === invalid} />;
  }
  function download() {
    try {
      downloadPlan(data, results, tr);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return <section id="tool" className="scroll-mt-20 space-y-4 text-slate-900">
    <div className={heading}>
      <p className="leading-6 text-slate-600">{tr("intro")}</p>
      <div className="flex gap-4">
        <button className={link} onClick={() => { update(example(lang)); setActive(0); }}>
          <RotateCcw size={15} />{tr("reset")}
        </button>
        <a className={link} href="#guide"><BookOpen size={16} />{tr("guide")}</a>
      </div>
    </div>
    {!error && <a href="#tile-preview" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800 lg:hidden">
      {tr("boxes", { n: boxes })} · {money(cost, currency)}
      <span>{tr("layout")} ↓</span>
    </a>}
    <div className="grid items-start gap-4 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
      <div className="min-w-0 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white shadow-sm">
        <section className="space-y-3 p-4 sm:p-5">
          <div className={heading}>
            <h2 className={title}><Ruler size={18} className="text-blue-600" />{tr("surface")}</h2>
            <Tabs label={tr("units")} items={["metric", "imperial"].map(k => [k, tr(k)])}
              selected={unit} onSelect={next => { if (unit !== next) update(changeUnits(data, next)); }} />
          </div>
          <div className={pair}>
            {roomField("width", "roomWidth", u.room, "badRoom")}
            {roomField("height", "roomHeight", u.room, "badRoom")}
            {roomField("margin", "margin", u.tile, "badMargin")}
            {roomField("spare", "spare", "%", "badSpare")}
          </div>
        </section>
        <section id="tile-options" className="scroll-mt-20 space-y-3 p-4 sm:p-5">
          <div className={heading}>
            <h2 className={title}><Grid2X2 size={18} className="text-blue-600" />{tr("specs")}</h2>
            {plans.length < 3 && <button className={link + " disabled:opacity-40"} disabled={!!error}
              onClick={() => { update({ plans: [...plans, { ...plan }] }); setActive(plans.length); }}>
              <CopyPlus size={16} />{tr("add")}
            </button>}
          </div>
          {multi && <div className="flex items-center gap-2">
            <div className="flex-1">
              <Tabs label={tr("specs")} items={plans.map((_, i) => [i, tr("option", { id: "ABC"[i] })])}
                selected={active} onSelect={setActive} />
            </div>
            <button aria-label={tr("remove")} title={tr("remove")} className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
              onClick={() => {
                update({ plans: plans.filter((_, i) => i !== active) });
                setActive(Math.min(active, plans.length - 2));
              }}><Trash2 size={17} /></button>
          </div>}
          <div className="flex flex-wrap items-center gap-1">
            {presets[unit].map(([w, h]) => <button key={w + "x" + h}
              aria-pressed={Number(plan.width) === w && Number(plan.height) === h}
              className="rounded-md border border-slate-200 px-1 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 aria-pressed:border-blue-300 aria-pressed:bg-blue-50 aria-pressed:text-blue-700"
              onClick={() => patchPlan({ width: String(w), height: String(h) })}>{w}×{h}</button>)}
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            {planField("width", "tileWidth")}
            <button title={tr("rotate")} aria-label={tr("rotate")} disabled={plan.width === plan.height}
              className="rounded-lg bg-slate-100 p-2.5 text-blue-700 hover:bg-blue-50 disabled:text-slate-400"
              onClick={() => patchPlan({ width: plan.height, height: plan.width })}><RotateCw size={19} /></button>
            {planField("height", "tileHeight")}
          </div>
          <div className={pair}>
            {planField("grout", "grout", "badGrout")}
            <label className="min-w-0 space-y-1 text-sm font-medium text-slate-700">
              <span>{tr("start")}</span>
              <select className={select} value={plan.align} onChange={e => patchPlan({ align: e.target.value })}>
                <option value="center">{tr("center")}</option>
                <option value="corner">{tr("corner")}</option>
              </select>
            </label>
          </div>
        </section>
        <section className="space-y-3 p-4 sm:p-5">
          <div className={heading}>
            <h2 className={title}><Boxes size={18} className="text-blue-600" />{tr("pricing")}</h2>
            <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm" aria-label={tr("currency")}
              title={tr("currency")} value={currency} onChange={e => update({ currency: e.target.value })}>
              {["¥", "$", "€", "£", "₹"].map(symbol => <option key={symbol}>{symbol}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Input name={tr("pack")} mode="numeric" value={plan.pack} error={error === "badPack"} change={pack => patchPlan({ pack })} />
            <Input name={tr("quote")} value={plan.price} placeholder={tr("optional")} error={error === "badPrice"}
              change={price => patchPlan({ price })} />
            <label className="min-w-0 space-y-1 text-sm font-medium text-slate-700">
              <span>{tr("basis")}</span>
              <select className={select} value={plan.by} onChange={e => patchPlan({ by: e.target.value })}>
                {["tile", "box", "m2", "ft2"].map(key => <option key={key} value={key}>{tr(key)}</option>)}
              </select>
            </label>
          </div>
          <p className="text-xs leading-5 text-slate-500">{tr("priceHint")}</p>
          {error && <p className="text-sm text-red-700 lg:hidden">{tr(error)}</p>}
          {multi && <a href="#tile-compare" className={link}>{tr("compare")} ↓</a>}
        </section>
      </div>
      <div className="min-w-0 space-y-3 lg:sticky lg:top-3">
        <Preview data={data} active={active}
          results={results} tr={tr} download={download} patchPlan={patchPlan} />
        {failed && <p role="alert" className="text-sm text-red-700">{tr("failed")}</p>}
        <p className="text-sm leading-5 text-slate-600">{tr("estimate")}</p>
      </div>
    </div>
    {multi && <Comparison data={data} results={results} tr={tr} active={active}
      edit={i => { setActive(i); document.getElementById("tile-options").scrollIntoView({ block: "start" }); }} />}
  </section>;
}
