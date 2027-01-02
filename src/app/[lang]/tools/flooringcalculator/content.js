"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Boxes, CopyPlus, Layers, RotateCcw, Ruler, Trash2 } from "lucide-react";
import { useI18n } from "@/app/i18n/client";
import RoomEditor from "../tilecalculator/RoomEditor";
import { decimal, measure, units } from "../tilecalculator/measurements";
import { changeUnits, compareDirections, example, floorShape, maxOptions, planFloor, presets, patternPresets, switchPattern, isParquet, format, money, areaLabel } from "./floor";
import { estimatePack } from "./pricing";
import { Comparison, FloorPreview } from "./Preview";
import PatternPicker from "./PatternPicker";

const card = "scroll-mt-16 space-y-3 rounded-xl border border-slate-200 bg-white p-4";
const bar = "flex flex-wrap items-center justify-between gap-2";
const title = "inline-flex items-center gap-2 font-semibold text-slate-900";
const four = "grid grid-cols-2 items-end gap-2.5 sm:grid-cols-4";
const two = "grid grid-cols-2 items-end gap-2.5";
const link = "inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline disabled:opacity-40";
const control = "h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-base text-slate-900 focus-within:border-blue-600 focus-within:ring-1 focus-within:ring-blue-600 sm:text-sm";
const label = "block min-w-0 space-y-1 text-sm font-medium text-slate-700";
const hint = "text-xs leading-5 text-slate-600";
const errorStyle = "rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800";
const openings = ["cabinet", "island", "column", "pipe"];

function Field({ name, value, change, suffix, invalid, mode = "decimal", placeholder }) {
  return <label className={label}>
    <span>{name}</span>
    <span className={control + " flex items-center gap-1" + (invalid ? " !border-red-500 !bg-red-50" : "")}>
      <input type="text" aria-label={name} inputMode={mode} value={value} aria-invalid={!!invalid} maxLength={18}
        autoComplete="off" onChange={e => change(e.target.value)} placeholder={placeholder}
        className="h-full w-full min-w-0 bg-transparent tabular-nums outline-none" />
      {suffix && <span className="shrink-0 text-xs text-slate-500">{suffix}</span>}
    </span>
  </label>;
}

function Select({ name, value, change, items }) {
  return <label className={label}>
    <span>{name}</span>
    <select className={control} value={value} aria-label={name} onChange={e => change(e.target.value)}>
      {items.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  </label>;
}

function Tabs({ name, value, change, items, nowrap = false }) {
  return <div className="flex rounded-lg bg-slate-100 p-1" role="group" aria-label={name}>
    {items.map(([key, text]) => <button key={key} aria-pressed={value === key}
      className={"flex-1 rounded-md px-2 py-1.5 text-sm font-medium text-slate-600 hover:text-blue-700 aria-pressed:bg-white aria-pressed:text-blue-700 aria-pressed:shadow-sm sm:px-3 " +
        (nowrap ? "min-w-max whitespace-nowrap" : "min-w-0")}
      onClick={() => change(key)}>{text}</button>)}
  </div>;
}

function PackHelper({ unit, spec, apply, tr }) {
  const [area, setArea] = useState("");
  const [basis, setBasis] = useState(unit === "metric" ? "m2" : "ft2");
  const scale = units[unit].tileScale;
  const count = estimatePack(area, basis, measure(spec.length, scale), measure(spec.width, scale));
  return <details className="text-sm">
    <summary className="cursor-pointer font-medium text-blue-700">{tr("packHelp")}</summary>
    <div className="mt-2 flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-3">
      <div className="min-w-24 flex-1">
        <Field name={tr("coverage")} value={area} change={setArea} invalid={!!area && !count} />
      </div>
      <Select name={tr("areaUnit")} value={basis} change={setBasis} items={[["m2", "m²"], ["ft2", "ft²"]]} />
      <button disabled={!count} className={link + " h-10"} onClick={() => apply(String(count))}>
        {count ? tr("apply", { n: count }) : tr("usePack")}
      </button>
      {area && !count && <p className="w-full text-xs text-red-700">{tr("checkPack")}</p>}
    </div>
  </details>;
}

function Quote({ tr, quote, currency, patch, updateCurrency, error, unit, spec }) {
  const fees = useRef(null);
  useEffect(() => {
    if (error === "badCosts") fees.current.open = true;
  }, [error]);
  function field(key, invalid, mode) {
    return <Field name={tr(key)} value={quote[key]} mode={mode} placeholder={key === "pack" ? "" : tr("optional")}
      change={v => patch({ [key]: v, ...(key === "price" && { sample: false }) })}
      invalid={key === "pack" && error === "badPairPack" ||
        error === invalid && (invalid !== "badCosts" || (!!quote[key].trim() && !(decimal(quote[key]) <= 1000000)))} />;
  }
  const list = (key, keys) => <Select name={tr(key)} value={quote[key]} change={v => patch({ [key]: v })}
    items={keys.map(k => [k, tr(k)])} />;
  return <section className={card} id="floor-cost">
    <div className={bar}>
      <h2 className={title}><Boxes size={18} className="text-blue-600" />{tr("pricing")}</h2>
      <select aria-label={tr("currency")} title={tr("currency")} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
        value={currency} onChange={e => updateCurrency(e.target.value)}>
        {["¥", "$", "€", "£", "₹"].map(c => <option key={c}>{c}</option>)}
      </select>
    </div>
    {isParquet(spec) && <div className="space-y-1">
      {list("packing", ["paired", "separate", "universal"])}
      <p className={hint}>{tr(quote.packing + "Hint")}</p>
    </div>}
    <div className={four}>
      {field("pack", "badPack", "numeric")}
      {field("price", "badPrice")}
      {list("by", ["box", "plank", "m2", "ft2"])}
      {field("quoted", "badQuoted", "numeric")}
    </div>
    {["badPack", "badPairPack", "badPrice", "badQuoted", "costOverflow"].includes(error) && <p className={errorStyle}>{tr(error)}</p>}
    <p className={hint}>{quote.sample && tr("sampleHint") + " "}{tr("priceHint")}</p>
    <PackHelper spec={spec} unit={unit} apply={pack => patch({ pack })} tr={tr} />
    <details ref={fees} className="rounded-lg border border-slate-200 text-sm">
      <summary className="cursor-pointer px-3 py-2.5 font-semibold text-slate-800">
        {tr("fees")} {["labor", "underlay", "trim", "extras"].some(k => Number(quote[k])) && " · " + tr("included")}
      </summary>
      <div className="space-y-2 px-3 pb-3">
        <div className={two}>
          {list("laborBy", ["net", "bought"])}
          <Select name={tr("basis")} items={[["m2", "m²"], ["ft2", "ft²"]]} value={quote.basis}
            change={basis => patch({ basis })} />
          {field("labor", "badCosts")}
          {field("underlay", "badCosts")}
          {field("trim", "badCosts")}
          {field("extras", "badCosts")}
        </div>
        <p className={hint}>{tr("feeHint", { unit: areaLabel(quote.basis) })}</p>
        {error === "badCosts" && <p className={errorStyle}>{tr(error)}</p>}
      </div>
    </details>
  </section>;
}

// Re-quoting, changing reserve, or inspecting a row should not re-cut either floor.
function useEstimate(shape, plan, unit, spare) {
  const spec = plan?.spec;
  const geometry = useMemo(() => spec && planFloor(shape, spec, unit), [shape, spec, unit]);
  const quote = plan?.quote;
  return useMemo(() => geometry && compareDirections(geometry, quote, spare), [geometry, quote, spare]);
}

function jump(id) {
  document.getElementById(id)?.scrollIntoView?.({ block: "start" });
}

export default function FlooringCalculator({ lang = "en" }) {
  const { t, dictionary } = useI18n();
  // Shared room-editor labels come from the tile calculator's scoped dictionary.
  const tr = (key, args) => {
    if (key === "boxes" && lang === "en" && args.n === 1) return t("flooringcalculator_oneBox");
    if (dictionary["flooringcalculator_" + key]) return t("flooringcalculator_" + key, args);
    return t(`tilecalculator_${key}`, args);
  };
  const [data, setData] = useState(() => example(lang));
  const [active, setActive] = useState(0);
  const [previous, setPrevious] = useState(null);
  const [revision, setRevision] = useState(0);
  const { unit, plans, room, spare, currency } = data;
  const u = units[unit];
  const mode = unit === "imperial" ? "text" : "decimal";
  const multi = plans.length > 1;
  const shape = useMemo(() => floorShape(room, unit), [room, unit]);
  const results = [
    useEstimate(shape, plans[0], unit, spare),
    useEstimate(shape, plans[1], unit, spare),
    useEstimate(shape, plans[2], unit, spare),
  ].slice(0, plans.length);
  const current = results[active];
  const { spec, quote, direction } = plans[active];
  const parquet = isParquet(spec);
  const selected = direction ?? current.preferred;
  const layout = current.options?.[selected];
  function update(patch) {
    setPrevious(null);
    setData({ ...data, ...patch });
  }
  function replace(next, index) {
    setRevision(revision + 1);
    setData(next);
    setActive(index);
  }
  const patchPlan = (patch, index = active) => update({
    plans: plans.map((p, i) => i === index ? { ...p, ...patch } : p),
  });
  const patchSpec = patch => patchPlan({ spec: {
    ...spec, ...patch, ...(("length" in patch || "width" in patch) && { customSize: true }),
  } });
  const distance = (key, name) => <Field name={tr(name)} suffix={key === "margin" ? u.tile : u.room}
    mode={mode} value={room[key]} change={value => update({ room: { ...room, [key]: value } })}
    invalid={shape.invalid?.includes(key) || (key === "margin" && shape.error === "badMargin")} />;
  const boardField = (key, name = key) => <Field name={tr(name)} suffix={u.tile} value={spec[key]} mode={mode}
    invalid={current.invalid?.includes(key)} change={value => patchSpec({ [key]: value })} />;
  const option = index => tr("option", { id: "ABC"[index] });
  function remove() {
    setPrevious({ data, active });
    replace({ ...data, plans: plans.filter((_, i) => i !== active) }, Math.min(active, plans.length - 2));
  }

  return <section id="tool" className="scroll-mt-16 space-y-4 text-slate-900">
    <div className={bar}>
      <p className="leading-6 text-slate-600">{tr("intro")}</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {previous && <button className={link} onClick={() => {
          replace(previous.data, previous.active); setPrevious(null);
        }}>{tr("restore")}</button>}
        <button className={link} onClick={() => {
          setPrevious({ data, active }); replace(example(lang), 0);
        }}><RotateCcw size={15} />{tr("reset")}</button>
        <a href="#guide" className={link}><BookOpen size={16} />{tr("guide")}</a>
      </div>
    </div>
    <nav aria-label={tr("title")} className="sticky top-0 z-20 flex items-center gap-1 rounded-lg border border-blue-100 bg-blue-50 px-1 text-sm font-medium text-blue-800 shadow-sm lg:hidden">
      {[["room", "jumpRoom"], ["boards", "jumpBoards"], ["cost", "jumpCost"], ...(multi ? [["compare", "jumpCompare"]] : [])].map(([id, k]) =>
        <a key={id} href={"#floor-" + id} className="shrink-0 px-1.5 py-3">{tr(k)}</a>)}
      <a href="#floor-plan" className="ml-auto flex min-w-0 items-center gap-2 px-1.5 py-3 font-semibold">
        {layout && <span className={"truncate " + (multi ? "hidden min-[420px]:block" : "")}>
          {tr("boxes", { n: layout.boxes })}
          {layout.total !== null && !multi && <span className="hidden min-[410px]:inline"> · {money(layout.total, currency)}</span>}
        </span>}
        <span className="shrink-0">{tr("jumpPlan")} ↓</span>
      </a>
    </nav>
    <div className="grid items-start gap-4 lg:grid-cols-[47%_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        <section className={card} id="floor-room">
          <div className={bar}>
            <h2 className={title}><Ruler size={18} className="text-blue-600" />{tr("room")}</h2>
            <Tabs name={tr("units")} value={unit} items={["metric", "imperial"].map(k => [k, tr(k)])}
              change={next => update(changeUnits(data, next))} />
          </div>
          <div className={four}>
            {distance("width", "roomWidth")}{distance("height", "roomHeight")}{distance("margin", "gap")}
            <Field name={tr("spare")} value={spare} suffix="%" change={v => update({ spare: v })} invalid={current.error === "badSpare"} />
          </div>
          <RoomEditor room={room} unit={unit} tr={tr} openingTypes={openings}
            update={patch => update({ room: { ...room, ...patch } })} />
          {(shape.error || current.error === "badSpare") && <p className={errorStyle}>{tr(current.error)}</p>}
        </section>
        <section className={card} id="floor-boards">
          <div className={bar}>
            <h2 className={title}><Layers size={18} className="text-blue-600" />{tr("boards")}</h2>
            {multi && <a href="#floor-compare" className={link + " ml-auto"}>{tr("compare")} ↓</a>}
            {plans.length < maxOptions && <button className={link} disabled={!layout} onClick={() => {
              update({ plans: [...plans, { ...plans[active] }] }); setActive(plans.length);
            }}><CopyPlus size={16} />{tr("add")}</button>}
          </div>
          {multi && <>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <Tabs name={tr("boards")} items={plans.map((_, i) => [i, option(i)])} value={active} change={setActive} />
              </div>
              <button className="rounded-lg p-2 text-slate-600 hover:bg-red-50 hover:text-red-700"
                aria-label={tr("remove")} title={tr("remove")} onClick={remove}><Trash2 size={17} /></button>
            </div>
            <p className={hint}>{tr("shared")}</p>
          </>}
          <PatternPicker value={spec.pattern} tr={tr}
            change={pattern => patchPlan(switchPattern(plans[active], pattern, unit))} />
          {spec.pattern === "chevron" && <div className={bar}>
            <p className="text-sm font-medium text-slate-700">{tr("endAngle")}</p>
            <Tabs nowrap name={tr("endAngle")} value={spec.angle} change={angle => patchSpec({ angle })}
              items={[45, 60].map(a => [a, a + "° · V " + (a * 2) + "°"])} />
          </div>}
          {parquet && <p className={hint}>{tr(spec.pattern + "Hint", { apex: spec.angle * 2 })}</p>}
          <div className={four}>
            {boardField("length", spec.pattern === "chevron" ? "longEdge" : "plankLength")}
            {boardField("width", "plankWidth")}
            {boardField("minEnd", parquet ? "minCutLength" : "minEnd")}
            {parquet ? boardField("minWidth", "minCutWidth") : boardField("stagger")}
          </div>
          <div className="grid grid-cols-2 gap-1.5 min-[390px]:grid-cols-4">
            {(parquet ? patternPresets : presets)[unit].map(([length, width]) => <button key={length + "x" + width}
              aria-pressed={measure(spec.length, u.tileScale) === length * u.tileScale && measure(spec.width, u.tileScale) === width * u.tileScale}
              className="min-h-9 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:border-blue-400 aria-pressed:border-blue-400 aria-pressed:bg-blue-50 aria-pressed:text-blue-700"
              onClick={() => patchSpec({ length: String(length), width: String(width) })}>{length}×{width}</button>)}
          </div>
          {!parquet && <div className="grid grid-cols-2 items-end gap-2.5 sm:grid-cols-[1fr_1fr_1.25fr]">
            {boardField("minWidth")}{boardField("kerf")}
            <label className="col-span-2 flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium sm:col-span-1">
              <input type="checkbox" className="h-4 w-4 accent-blue-600" checked={spec.reuse}
                onChange={e => patchSpec({ reuse: e.target.checked })} />{tr("reuse")}
            </label>
          </div>}
          {(current.invalid || current.error === "largeGrid" || current.error === "badPattern") &&
            !shape.error && <p className={errorStyle}>{tr(current.error)}</p>}
          {parquet && <div className={two}>
            {["along", "across"].map(key => <Select key={key} name={tr(key)} value={spec[key]}
              change={v => patchSpec({ [key]: Number(v) })}
              items={[[0, tr("centered")], ...["¼", "½", "¾"].map((fraction, index) => {
                const pitch = key === "along" ? layout?.pitchAlong : layout?.pitchAcross;
                const step = (index + 1) / 4;
                return [step, fraction + (pitch ? " · " + format(unit).board(Math.round(step * pitch)) : "")];
              })]} />)}
          </div>}
          <p className={hint}>{tr(parquet ? "parquetRule" : "ruleHint")}</p>
        </section>
        <Quote key={revision + "-" + active + "-" + parquet} unit={unit} currency={currency} spec={spec} quote={quote} tr={tr} error={current.error}
          patch={patch => patchPlan({ quote: { ...quote, ...patch, ...("pack" in patch && { customPack: true }) } })} updateCurrency={value => update({ currency: value })} />
      </div>
      <div className="min-w-0 space-y-2 lg:sticky lg:top-2">
        <FloorPreview result={current} shape={shape} selected={selected} unit={unit} currency={currency} spare={spare}
          changeDirection={i => patchPlan({ direction: i })} tr={tr} quote={quote} />
        <p className="text-sm leading-5 text-slate-600">{tr(parquet ? "patternCheck" : "siteCheck")}</p>
      </div>
    </div>
    {multi && <Comparison results={results} tr={tr} active={active} data={data}
      edit={(i, dir) => {
        setActive(i);
        if (dir !== undefined) patchPlan({ direction: dir }, i);
        jump(dir !== undefined ? "floor-plan" : "floor-boards");
      }} />}
  </section>;
}
