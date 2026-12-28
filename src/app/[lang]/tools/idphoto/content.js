"use client";

import { useEffect, useRef, useState } from "react";
import { Archive, Check, CircleCheck, Download, Plus, ShieldCheck, Trash2, Upload } from "lucide-react";
import { saveAs } from "file-saver";
import PizZip from "pizzip";
import { useI18n } from "@/app/i18n/client";
import { centered, colors, hasPlainBackdrop, initialSpec, presets, readPhoto } from "./logic";
import { useCutout, useOutputs } from "./processing";
import Preview from "./preview";

const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50";
const link = "inline-flex items-center justify-center gap-1 font-medium text-blue-700 hover:underline disabled:text-slate-500";
const field = "mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-base text-slate-900 focus:border-blue-600";
const chip = selected => "rounded-lg border px-3 py-2 font-medium " +
  (selected ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-200 bg-white hover:bg-slate-50");
const maxVersions = 6;

function Options({ spec, edit, tr }) {
  function number(key, props) {
    return (
      <label className="min-w-0 flex-1 text-sm text-slate-600">
        {tr(key)}
        <input className={field} value={spec[key]} type="number" min="1" {...props}
          onChange={e => edit({ [key]: e.target.value })} />
      </label>
    );
  }
  function setSize(size) {
    const patch = { size, ...centered };
    if (size === "px" || size === "mm") {
      const dpi = Number(spec.dpi) || 300;
      const mm = presets[spec.size] || presets.one;
      if (spec.size === "px" || spec.size === "mm") {
        const convert = n => size === "mm" ? Number((n * 25.4 / dpi).toFixed(3)) : Math.round(n * dpi / 25.4);
        const [width, height] = [spec.width, spec.height].map(n => n ? String(convert(n)) : "");
        edit({ size, width, height });
        return;
      }
      [patch.width, patch.height] = mm.map(n => String(size === "mm" ? n : Math.round(n * dpi / 25.4)));
    }
    edit(patch);
  }
  const custom = spec.color && !Object.values(colors).includes(spec.color);
  return <>
    <fieldset>
      <legend className="mb-2 font-semibold">{tr("background")}</legend>
      <div className="flex flex-wrap gap-2">
        {Object.entries(colors).map(([key, color]) => (
          <button key={key} type="button" aria-pressed={spec.color === color} onClick={() => edit({ color })}
            className={chip(spec.color === color) + " flex items-center gap-1.5"}>
            <span style={{ backgroundColor: color }} className="grid h-5 w-5 place-items-center rounded-full ring-1 ring-black/15">
              {color === spec.color && <Check size={14} aria-hidden className={["blue", "red"].includes(key) ? "text-white" : ""} />}
            </span>
            {tr(key)}
          </button>
        ))}
        <label className={chip(custom) + " relative flex cursor-pointer items-center gap-1.5 focus-within:ring-2"}>
          <span aria-hidden className="h-5 w-5 rounded-full ring-1 ring-black/10"
            style={{ background: custom ? spec.color : "conic-gradient(#ef4444,#fde047,#4ade80,#60a5fa,#c084fc,#ef4444)" }} />
          {custom ? spec.color.toUpperCase() : tr("custom")}
          <input type="color" aria-label={tr("custom")} value={spec.color || colors.white}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0" onChange={e => edit({ color: e.target.value })} />
        </label>
        <button type="button" aria-pressed={!spec.color} onClick={() => edit({ color: "", ...centered })}
          className={chip(!spec.color)}>{tr("keep")}</button>
      </div>
    </fieldset>
    <div className="flex gap-3">
      <label className="min-w-0 flex-[2] font-semibold">
        {tr("size")}
        <select className={field + " font-normal"} value={spec.size} onChange={e => setSize(e.target.value)}>
          <option value="original">{tr("original")}</option>
          {Object.entries(presets).map(([size, mm]) => (
            <option key={size} value={size}>{tr(size)} · {mm.join(" × ")} mm</option>
          ))}
          <option value="px">{tr("px")}</option>
          <option value="mm">{tr("mm")}</option>
        </select>
      </label>
      {number("dpi", { max: 1200 })}
    </div>
    {["px", "mm"].includes(spec.size) && (
      <div className="flex items-end gap-3">
        {number("width", { step: spec.size === "mm" ? "any" : 1, min: spec.size === "mm" ? 0.1 : 1 })}
        {number("height", { step: spec.size === "mm" ? "any" : 1, min: spec.size === "mm" ? 0.1 : 1 })}
        <span className="pb-3">{spec.size}</span>
      </div>
    )}
    <fieldset>
      <legend className="mb-2 font-semibold">{tr("range")}</legend>
      <div className="flex gap-3">
        {["minKB", "maxKB"].map(key => <div className="min-w-0 flex-1" key={key}>
          {number(key, { step: "any", min: 0, placeholder: tr("unlimited") })}
        </div>)}
      </div>
      <p className="mt-1.5 text-xs text-slate-500">{tr("fixed")}</p>
    </fieldset>
  </>;
}

function fileName({ spec, result }) {
  return "id-" + spec.id + "-" + (spec.color.slice(1) || "original") + "-" + result.width + "x" + result.height + ".jpg";
}

function DownloadRow({ row, tr }) {
  const { result, output, error } = row;
  const info = result?.blob ? result : output;
  const ok = result?.status === "ok";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
      <div aria-live="polite" className="min-w-0 flex-1 basis-48 space-y-1">
        {info.width && <p className="font-medium tabular-nums">{info.width} × {info.height} px · {info.dpi} DPI</p>}
        {result?.blob && <p className="text-xs tabular-nums">{(result.bytes / 1024).toFixed(2)} KB · {result.bytes} {tr("bytes")}</p>}
        {error ? <p role="alert" className="text-red-700">{tr(error)}</p> : (
          <p className={"flex items-center gap-1 " + (ok ? "text-emerald-800" : result ? "text-amber-800" : "text-slate-600")}>
            {ok && <CircleCheck size={15} aria-hidden />}{tr(result?.status || "working")}
          </p>
        )}
      </div>
      <button type="button" className={primary} disabled={!result?.blob}
        onClick={() => saveAs(result.blob, fileName(row))}>
        <Download size={17} aria-hidden />{tr(ok || !result?.blob ? "download" : "anyway")}
      </button>
    </div>
  );
}

function Bundle({ rows, tr }) {
  const [state, setState] = useState("");
  const valid = rows.filter(row => row.result?.status === "ok");
  async function download() {
    setState("saving");
    try {
      const zip = new PizZip();
      for (const row of valid) zip.file(fileName(row), new Uint8Array(await row.result.blob.arrayBuffer()));
      saveAs(zip.generate({ type: "blob" }), "id-photos.zip");
      setState("");
    } catch {
      setState("zipError");
    }
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
      <p>{tr("included", { count: valid.length, total: rows.length })}</p>
      <button type="button" className={link} onClick={download} disabled={!valid.length || state === "saving"}>
        <Archive size={18} aria-hidden />{tr("zip")}
      </button>
      {state && <span role="status">{tr(state)}</span>}
    </div>
  );
}

function Editor({ image, plain, tr }) {
  const [specs, setSpecs] = useState([initialSpec]);
  const [active, setActive] = useState(1);
  const [method, setMethod] = useState(plain ? "solid" : "ai");
  const [tolerance, setTolerance] = useState(28);
  const needsMask = specs.some(spec => spec.color);
  const cutout = useCutout(image, needsMask && method, method === "solid" ? tolerance : null);
  const rows = useOutputs(image, cutout, specs);
  const current = rows.find(row => row.spec.id === active);
  const { spec } = current;
  function edit(patch) {
    setSpecs(prev => prev.map(item => item.id === active ? { ...item, ...patch } : item));
  }
  function add() {
    const id = Array.from({ length: maxVersions }, (_, i) => i + 1).find(n => !specs.some(item => item.id === n));
    setSpecs([...specs, { ...spec, id }]);
    setActive(id);
  }
  function remove() {
    const rest = specs.filter(item => item.id !== active);
    setSpecs(rest);
    setActive(rest[0].id);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {rows.map(({ spec: item, output, result, error }) => (
          <button type="button" key={item.id} aria-pressed={item === spec}
            className={chip(item === spec) + " flex items-center gap-2"} onClick={() => setActive(item.id)}>
            <span className="h-3 w-3 rounded-full border border-black/15" style={{ background: item.color || "transparent" }} />
            {tr("version", { id: item.id })}
            {output.width && <span className="text-xs">{output.width}×{output.height}</span>}
            {result?.status === "ok" ? <CircleCheck className="text-emerald-700" aria-label={tr("ok")} size={15} /> :
              (error || result) && <span className="text-amber-700">{tr(error ? "check" : result.status)}</span>}
          </button>
        ))}
        {specs.length < maxVersions && <button type="button" className={link + " px-2 py-2"} onClick={add}>
          <Plus size={16} aria-hidden />{tr("add")}
        </button>}
        {specs.length > 1 && <button type="button" className={link + " ml-auto py-2"} onClick={remove}>
          <Trash2 size={15} aria-hidden />{tr("remove")}
        </button>}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Preview key={spec.id} image={image} row={current} tr={tr} edit={edit} />
        <div className="min-w-0 space-y-4">
          <Options spec={spec} edit={edit} tr={tr} />
          {spec.color && <div className="space-y-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 font-semibold">{tr("method")}</span>
              {["ai", "solid"].map(key => <button type="button" key={key} aria-pressed={key === method}
                className={chip(key === method)} onClick={() => setMethod(key)}>{tr(key)}</button>)}
            </div>
            {method === "solid" ? (
              <label className="flex items-center gap-3 text-slate-600">
                {tr("tolerance")}
                <input type="range" min="0" max="100" value={tolerance} className="min-w-0 flex-1 accent-blue-700"
                  onChange={e => setTolerance(Number(e.target.value))} />{tolerance}
              </label>
            ) : <p className="text-xs text-slate-600">{tr("model")}</p>}
            {specs.length > 1 && <p className="text-xs text-slate-600">{tr("shared")}</p>}
            {cutout.error && <button type="button" className={link} onClick={cutout.retry}>{tr("retry")}</button>}
            {!cutout.canvas && !cutout.error && <p role="status" className="text-blue-800">
              {tr("cutting")} {cutout.progress ? cutout.progress + "%" : ""}
            </p>}
          </div>}
          <DownloadRow row={current} tr={tr} />
        </div>
      </div>
      {specs.length > 1 && <Bundle rows={rows} tr={tr} />}
    </div>
  );
}

export default function IdPhoto() {
  const { t } = useI18n();
  const tr = (key, args) => t("idphoto_" + key, args);
  const [request, setRequest] = useState({ id: 0 });
  const [source, setSource] = useState(null);
  const [dragging, setDragging] = useState(false);
  const picker = useRef(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const image = await readPhoto(request.file);
        if (active) setSource({ request, image, plain: !request.file || hasPlainBackdrop(image) });
      } catch (error) {
        if (!active) return;
        const known = ["fileSize", "fileType", "invalidDimensions"];
        setSource({ request, error: known.includes(error.message) ? error.message : "readError" });
      }
    }
    load();
    return () => { active = false; };
  }, [request]);

  function choose(file) {
    setRequest(prev => ({ file, id: prev.id + 1 }));
  }

  return (
    <section id="tool" className="mx-auto mb-8 max-w-6xl scroll-mt-20 space-y-4 px-3 text-sm text-slate-800 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-base text-slate-700">{tr("description")}</p>
        <a href="#guide" className={link}>{tr("guide")}</a>
      </div>
      <div className={"flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed p-4 " +
        (dragging ? "border-blue-600 bg-blue-100" : "border-blue-200 bg-blue-50/50")}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files[0]) choose(e.dataTransfer.files[0]);
        }}>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={primary} onClick={() => picker.current.click()}>
            <Upload size={17} aria-hidden />{tr("upload")}
          </button>
          <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp" aria-label={tr("upload")} hidden
            onChange={e => {
              if (e.target.files[0]) choose(e.target.files[0]);
              e.target.value = "";
            }} />
          <div className="space-y-1 text-xs text-slate-600">
            <p>{tr("accept")}</p>
            <p className="flex items-center gap-1"><ShieldCheck size={14} className="text-emerald-700" aria-hidden />{tr("local")}</p>
          </div>
        </div>
        {request.file ? <div className="flex min-w-0 items-center gap-3">
          <span className="truncate">{request.file.name}</span>
          <button className={link + " shrink-0"} type="button" onClick={() => choose()}>{tr("sample")}</button>
        </div> : <span className="rounded-full bg-white px-3 py-1 text-xs text-slate-600">{tr("demo")}</span>}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        {source?.request !== request ? <p role="status">{tr("loading")}</p> :
          source.error ? <p role="alert" className="text-red-700">{tr(source.error)}</p> :
          <Editor key={request.id} image={source.image} plain={source.plain} tr={tr} />}
      </div>
      <p className="text-xs leading-5 text-slate-600">{tr("notice")}</p>
    </section>
  );
}
