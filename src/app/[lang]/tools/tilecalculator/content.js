"use client";

import { useMemo, useState } from "react";
import { BookOpen, Boxes, CopyPlus, Grid2X2, RotateCw, RotateCcw, Ruler, Trash2 } from "lucide-react";
import { useI18n } from "@/app/i18n/client";
import { calculate, changeUnits, example, presets, units } from "./tileLayout";
import { downloadPlan, money } from "./drawing";
import RoomEditor from "./RoomEditor";
import PatternPicker from "./PatternPicker";
import Examples from "./Examples";
import { measure } from "./measurements";
import { basketWidth, isPair, regular, rotatePlan } from "./patterns";
import { Comparison, Preview } from "./Preview";

const heading = "flex flex-wrap items-center justify-between gap-2";
const title = "flex items-center gap-2 font-semibold";
const card = "min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-4 scroll-mt-14";
const fields = "grid grid-cols-2 items-end gap-2.5 sm:grid-cols-4";
const link = "flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline";
const border = "rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus-within:border-blue-600 focus-within:ring-1 focus-within:ring-blue-600";
const select = border + " block h-10 w-full min-w-0 px-2 focus:outline-none";

function Input({ name, value, suffix, change, error, mode = "decimal", placeholder, readOnly }) {
  return <label className="block min-w-0 space-y-1 text-sm font-medium text-slate-700">
    <span>{name}</span>
    <span className={border + " flex h-10 items-center gap-1 px-2 " + (error ? "!border-red-500 bg-red-50" : readOnly ? "bg-slate-100" : "")}>
      <input type="text" readOnly={readOnly} inputMode={mode} autoComplete="off" maxLength={18} aria-label={name}
        aria-invalid={!!error} value={value} onChange={e => change(e.target.value)} placeholder={placeholder}
        className="h-full w-full min-w-0 bg-transparent text-base font-medium tabular-nums outline-none sm:text-sm" />
      {suffix && <span className="shrink-0 text-xs font-normal text-slate-500">{suffix}</span>}
    </span>
  </label>;
}

function Tabs({ label, items, selected, onSelect }) {
  return <div role="group" aria-label={label} className="flex rounded-lg bg-slate-100 p-1">
    {items.map(([key, text]) => <button key={key} aria-pressed={key === selected}
      className="min-w-0 flex-1 rounded-md px-1.5 py-1.5 sm:px-3 text-sm font-medium text-slate-600 hover:text-blue-700 aria-pressed:bg-white aria-pressed:text-blue-700 aria-pressed:shadow-sm"
      onClick={() => onSelect(key)}>{text}</button>)}
  </div>;
}

function Quote({ quote, patch, tr, error, secondary }) {
  return <div className="grid grid-cols-3 items-end gap-2">
    <Input name={tr(secondary ? "accentPack" : "pack")} mode="numeric" value={quote.pack}
      error={error === (secondary ? "badAccentPack" : "badPack")} change={pack => patch({ pack })} />
    <Input name={tr(secondary ? "accentPrice" : "quote")} value={quote.price} placeholder={tr("optional")}
      error={error === (secondary ? "badAccentPrice" : "badPrice")} change={price => patch({ price })} />
    <label className="min-w-0 space-y-1 text-sm font-medium text-slate-700">
      <span>{tr(secondary ? "accentBy" : "basis")}</span>
      <select className={select} value={quote.by} onChange={e => patch({ by: e.target.value })}>
        {["tile", "box", "m2", "ft2"].map(key => <option key={key} value={key}>{tr(key)}</option>)}
      </select>
    </label>
  </div>;
}

// Updating a quote should not re-clip the other two rooms.
function useResult(room, plan, unit) {
  return useMemo(() => plan && calculate(room, plan, unit), [room, plan, unit]);
}

function jump(id) {
  document.getElementById(id)?.scrollIntoView?.({ block: "start" });
}

export default function TileCalculator({ lang = "en" }) {
  const { t } = useI18n();
  const tr = (key, params) => {
    if (lang === "en" && key === "boxes" && params?.n === 1) return t("tilecalculator_oneBox");
    return t("tilecalculator_" + key, params);
  };
  const [data, setData] = useState(() => example(lang));
  const [active, setActive] = useState(0);
  const [previous, setPrevious] = useState(null);
  const [failed, setFailed] = useState(false);
  const { room, plans, unit, currency } = data;
  const plan = plans[active];
  const u = units[unit];
  const first = useResult(room, plans[0], unit);
  const second = useResult(room, plans[1], unit);
  const third = useResult(room, plans[2], unit);
  const results = [first, second, third].slice(0, plans.length);
  const { error, boxes, cost } = results[active];
  const pattern = plan.pattern || "straight";
  const paired = isPair(pattern);
  const special = pattern !== "straight";
  const basket = pattern === "basket";
  const pinwheel = pattern === "pinwheel";
  const multi = plans.length > 1;
  const measureMode = unit === "imperial" ? "text" : "decimal";

  function load(settings, index = 0, remember = true) {
    setPrevious(remember ? { data, active } : null);
    setFailed(false);
    setData(settings);
    setActive(index);
    jump("tool");
  }
  function update(patch) {
    setFailed(false);
    setData({ ...data, ...patch });
  }
  function patchPlan(patch) {
    const next = { ...plan, ...patch };
    if ("price" in patch) next.samplePrice = false;
    if (next.pattern === "basket") next.width = basketWidth(next.height, next.grout, unit);
    update({ plans: plans.map((p, i) => i === active ? next : p) });
  }
  function roomField(key, name, suffix, invalid) {
    const length = measure(room[key], u.roomScale);
    const badSize = !(length >= 10000 && length <= 100000000);
    return <Input name={tr(name)}
      value={room[key]} suffix={suffix}
      change={value => update({ room: { ...room, [key]: value } })}
      mode={key === "spare" ? "decimal" : measureMode} error={error === invalid && (invalid !== "badRoom" || badSize)} />;
  }
  function planField(key, name, invalid = "badTile") {
    const size = measure(plan[key], u.tileScale);
    const badSize = !(size >= 10000 && size <= 5000000);
    return <Input name={tr(name)} value={plan[key]} suffix={u.tile} mode={measureMode}
      readOnly={basket && key === "width"}
      change={value => patchPlan({ [key]: value })}
      error={(error === invalid && (invalid !== "badTile" || badSize)) || (error === "badPattern" && key !== "grout")} />;
  }
  function download() {
    try {
      downloadPlan(data, results, tr);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  const stock = regular.includes(pattern);
  const badRoom = ["badRoom", "badMargin", "badSpare"].includes(error);
  const errorText = error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{tr(error)}</p>;
  const badQuote = ["badPack", "badPrice", "badAccentPack", "badAccentPrice"].includes(error);
  const badTile = ["badTile", "badPattern", "badGrout", "largeGrid", "noTiles"].includes(error);
  return <section id="tool" className="scroll-mt-14 space-y-4 text-slate-900">
    <div className={heading}>
      <p className="leading-6 text-slate-600">{tr("intro")}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {previous && <button className={link} onClick={() => load(previous.data, previous.active, false)}>{tr("restore")}</button>}
        <a className={link} href="#tile-examples">{tr("samples")}</a>
        <button className={link} onClick={() => load(example(lang))}>
          <RotateCcw size={15} />{tr("reset")}
        </button>
        <a className={link} href="#guide"><BookOpen size={16} />{tr("guide")}</a>
      </div>
    </div>
    <nav aria-label={tr("title")} className="sticky top-0 z-20 flex items-center justify-between gap-x-1 rounded-lg border border-blue-100 bg-blue-50 px-1 text-sm font-medium text-blue-800 shadow-sm lg:hidden">
      {[["tile-room", "jumpRoom"], ["tile-options", "jumpOptions"], ["tile-pricing", "jumpPrice"],
        ...(multi ? [["tile-compare", "jumpCompare"]] : [])].map(([id, label]) =>
        <a key={id} className="shrink-0 px-1.5 py-3 hover:underline" href={"#" + id}>{tr(label)}</a>)}
      <a href="#tile-preview" className="ml-auto flex min-w-0 items-center gap-2 px-1.5 py-3 font-semibold">
        {!error && <span className={"truncate " + (multi ? "hidden min-[390px]:block" : "")}>
          {tr("boxes", { n: boxes })}
          {cost !== null && <span className={multi ? "hidden min-[510px]:inline" : "hidden min-[380px]:inline"}>
            {" · " + money(cost, currency)}
          </span>}
        </span>}
        <span className="shrink-0">{tr("jumpPreview")} ↓</span>
      </a>
    </nav>
    <div className="grid items-start gap-4 lg:grid-cols-[47%_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        <section id="tile-room" className={card}>
          <div className={heading}>
            <h2 className={title}><Ruler size={18} className="text-blue-600" />{tr("surface")}</h2>
            <Tabs label={tr("units")} items={["metric", "imperial"].map(k => [k, tr(k)])}
              selected={unit} onSelect={next => { if (unit !== next) update(changeUnits(data, next)); }} />
          </div>
          <div className={fields}>
            {roomField("width", "roomWidth", u.room, "badRoom")}
            {roomField("height", "roomHeight", u.room, "badRoom")}
            {roomField("margin", "margin", u.tile, "badMargin")}
            {roomField("spare", "spare", "%", "badSpare")}
          </div>
          {badRoom && errorText}
          <RoomEditor room={room} update={patch => update({ room: { ...room, ...patch } })} unit={unit} tr={tr} />
          {!badRoom && !badQuote && !badTile && errorText}
        </section>
        <section id="tile-options" className={card}>
          <div className={heading}>
            <h2 className={title}><Grid2X2 size={18} className="text-blue-600" />{tr("specs")}</h2>
            {multi && <a href="#tile-compare" className={link + " ml-auto"}>{tr("compare")} ↓</a>}
            {plans.length < 3 && <button className={link + " disabled:opacity-40"} disabled={!!error}
              onClick={() => { update({ plans: [...plans, { ...plan }] }); setActive(plans.length); }}>
              <CopyPlus size={16} />{tr("add")}
            </button>}
          </div>
          {multi && <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Tabs label={tr("specs")} items={plans.map((_, i) => [i, tr("option", { id: "ABC"[i] })])}
                selected={active} onSelect={setActive} />
            </div>
            <button aria-label={tr("remove")} title={tr("remove")} className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
              onClick={() => {
                update({ plans: plans.filter((_, i) => i !== active) });
                setActive(Math.min(active, plans.length - 2));
              }}><Trash2 size={17} /></button>
          </div>}
          {multi && <p className="text-xs text-slate-600">{tr("shared")}</p>}
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1.18fr)]">
            {planField("width", pinwheel ? "largeSide" : basket ? "autoWidth" : "tileWidth")}
            <button title={tr("rotate")} aria-label={tr("rotate")} disabled={!special && measure(plan.width, u.tileScale) === measure(plan.height, u.tileScale)} aria-pressed={special && !!plan.turned}
              className="rounded-lg bg-slate-100 p-2.5 text-blue-700 hover:bg-blue-50 disabled:text-slate-400 aria-pressed:bg-blue-200"
              onClick={() => patchPlan(rotatePlan(plan))}><RotateCw size={19} /></button>
            {planField("height", pinwheel ? "smallSide" : "tileHeight")}
            {planField("grout", "grout", "badGrout")}
            <label className="col-span-2 min-w-0 space-y-1 text-sm font-medium text-slate-700 sm:col-span-1">
              <span>{tr("start")}</span>
              <select className={select} value={plan.align} onChange={e => patchPlan({ align: e.target.value })}>
                <option value="center">{tr(special ? "centerPattern" : "center")}</option>
                <option value="corner">{tr("corner")}</option>
              </select>
            </label>
          </div>
          {stock ? <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {presets[unit].map(([w, h]) => <button key={w + "x" + h}
              aria-pressed={measure(plan.width, u.tileScale) === w * u.tileScale && measure(plan.height, u.tileScale) === h * u.tileScale}
              className="rounded-md border border-slate-200 min-h-9 px-0.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 aria-pressed:border-blue-300 aria-pressed:bg-blue-50 aria-pressed:text-blue-700"
              onClick={() => patchPlan({ width: String(w), height: String(h) })}>{w}×{h}</button>)}
          </div> : <p className="flex min-h-8 items-center text-xs leading-4 text-slate-600">{tr("help_" + pattern)}</p>}
          {badTile && errorText}
          <PatternPicker plan={plan} patchPlan={patchPlan} unit={unit} tr={tr} />
        </section>
        <section id="tile-pricing" className={card}>
          <div className={heading}>
            <h2 className={title}><Boxes size={18} className="text-blue-600" />{tr("pricing")}</h2>
            <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm" aria-label={tr("currency")}
              title={tr("currency")} value={currency} onChange={e => update({ currency: e.target.value })}>
              {["¥", "$", "€", "£", "₹"].map(symbol => <option key={symbol}>{symbol}</option>)}
            </select>
          </div>
          {paired && <h3 className="text-sm font-semibold">{tr("primary")}</h3>}
          <Quote quote={plan} patch={patchPlan} tr={tr} error={error} />
          {paired && <>
            <h3 className="text-sm font-semibold">{tr("secondary")}</h3>
            <Quote quote={plan.accent} patch={patch => patchPlan({ accent: { ...plan.accent, ...patch } })}
              tr={tr} error={error} secondary />
          </>}
          <p className="text-xs leading-5 text-slate-500">{tr("priceHint")}</p>
          {badQuote && errorText}
          {multi && <a href="#tile-compare" className={link}>{tr("compare")} ↓</a>}
        </section>
      </div>
      <div className="min-w-0 space-y-3 lg:sticky lg:top-2">
        <Preview data={data} active={active}
          results={results} tr={tr} download={download} patchPlan={patchPlan} />
        {failed && <p role="alert" className="text-sm text-red-700">{tr("failed")}</p>}
        <p className="text-sm leading-5 text-slate-600">{tr(results[active].pieces ? "patternEstimate" : "estimate")}</p>
      </div>
    </div>
    {multi && <Comparison data={data} results={results} tr={tr} active={active}
      edit={i => { setActive(i); jump("tile-options"); }} />}
    <Examples lang={lang} tr={tr} load={load} />
  </section>;
}
