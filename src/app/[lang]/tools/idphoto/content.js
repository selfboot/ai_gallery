"use client";

import { useEffect, useRef, useState } from "react";
import { Archive, BookOpen, Check, CircleAlert, CircleCheck, Download, Image as ImageIcon, Plus, ShieldCheck, Trash2, Upload } from "lucide-react";
import { saveAs } from "file-saver";
import PizZip from "pizzip";
import { useI18n } from "@/app/i18n/client";
import { centered, colors, hasPlainBackdrop, initialSpec, presets, readPhoto } from "./logic";
import { useCutout, useOutputs } from "./processing";
import Preview from "./preview";

const primary = "inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50";
const link = "inline-flex items-center justify-center gap-1.5 font-medium text-blue-700 hover:underline disabled:text-slate-500";
const field = "mt-1 block h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-base font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 sm:text-sm";
const panel = "min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm";
const selected = "border-blue-600 bg-blue-50 text-blue-800";
const idle = "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-slate-50";
const maxVersions = 6;

function Background({ spec, edit, tr }) {
  const custom = spec.color && !Object.values(colors).includes(spec.color);
  const choice = active => "relative flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg border py-2 text-xs font-medium xl:text-sm lg:[@media(min-height:830px)]:py-3 " +
    (active ? selected : idle);
  const circle = "grid h-7 w-7 place-items-center rounded-full ring-1 ring-inset ring-black/10 xl:h-8 xl:w-8 lg:[@media(min-height:830px)]:size-10";
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-base font-semibold lg:mb-3">{tr("background")}</legend>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 md:grid-cols-3 lg:grid-cols-6">
        {Object.entries(colors).map(([key, color]) => (
          <button key={key} type="button" aria-pressed={spec.color === color} onClick={() => edit({ color })}
            className={choice(spec.color === color)}>
            <span style={{ backgroundColor: color }} className={circle}>
              {color === spec.color && <Check size={17} strokeWidth={2.5} aria-hidden className={["blue", "red"].includes(key) ? "text-white" : ""} />}
            </span>
            {tr(key)}
          </button>
        ))}
        <label className={choice(custom) + " cursor-pointer focus-within:ring-2 focus-within:ring-blue-600"}>
          <span aria-hidden className={circle}
            style={{ background: custom ? spec.color : "conic-gradient(#f87171,#facc15,#4ade80,#38bdf8,#a78bfa,#f87171)" }}>
            {custom && <Check size={17} strokeWidth={2.5} className="rounded-full bg-white text-blue-700" />}
          </span>
          {custom ? spec.color.toUpperCase() : tr("custom")}
          <input type="color" aria-label={tr("custom")} value={spec.color || colors.white}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0" onChange={e => edit({ color: e.target.value })} />
        </label>
        <button type="button" aria-pressed={!spec.color} aria-label={tr("keep")} title={tr("keep")}
          onClick={() => edit({ color: "", ...centered })} className={choice(!spec.color)}>
          <span className={circle + " bg-slate-100 text-slate-600"}>
            {spec.color ? <ImageIcon size={16} aria-hidden /> : <Check size={17} strokeWidth={2.5} aria-hidden />}
          </span>
          {tr("keepShort")}
        </button>
      </div>
    </fieldset>
  );
}

function Cutout({ method, setMethod, tolerance, setTolerance, cutout, shared, tr }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2 lg:[@media(min-height:830px)]:grid lg:grid-cols-2 lg:gap-x-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 lg:[@media(min-height:830px)]:grid">
          <span className="font-semibold">{tr("method")}</span>
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {["ai", "solid"].map(key => <button type="button" key={key} aria-pressed={key === method}
              className={"flex-1 whitespace-nowrap rounded-md px-2.5 py-1.5 font-medium xl:px-4 " + (key === method ?
                "bg-white text-blue-700 shadow-sm ring-1 ring-slate-200" : "text-slate-600 hover:text-slate-950")}
              onClick={() => setMethod(key)}>{tr(key)}</button>)}
          </div>
        </div>
        {method === "solid" ? (
          <label className="flex min-w-0 flex-1 basis-44 grid-cols-[1fr_auto] items-center gap-2 text-slate-600 lg:[@media(min-height:830px)]:grid">
            <span className="font-medium text-slate-700">{tr("tolerance")}</span>
            <input type="range" min="0" max="100" value={tolerance} className="col-span-2 row-start-2 h-10 w-full min-w-0 flex-1 cursor-pointer accent-blue-700"
              onChange={e => setTolerance(Number(e.target.value))} />
            <span className="w-7 text-right font-medium tabular-nums text-slate-800">{tolerance}</span>
          </label>
        ) : <p className="min-w-0 flex-1 basis-48 self-center text-xs leading-5 text-slate-600">{tr("model")}</p>}
      </div>
      {shared && <p className="text-xs text-slate-600">{tr("shared")}</p>}
      {cutout.error && <button type="button" className={link} onClick={cutout.retry}>{tr("retry")}</button>}
    </div>
  );
}

function Options({ spec, edit, tr }) {
  function number(key, props) {
    return (
      <label className="min-w-0 font-medium text-slate-700">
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
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(4.75rem,30%)] items-end gap-3 border-t border-slate-200 pt-3 lg:grid-cols-2 lg:[@media(min-height:830px)]:pt-6">
        <label className="min-w-0 font-semibold">
          {tr("size")}
          <select className={field} value={spec.size} onChange={e => setSize(e.target.value)}>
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
        <div className="grid grid-cols-2 items-end gap-3">
          {["width", "height"].map(key => (
            <div className="relative min-w-0" key={key}>
              {number(key, { step: spec.size === "mm" ? "any" : 1, min: spec.size === "mm" ? 0.1 : 1 })}
              <span aria-hidden className="absolute right-0 top-0 text-xs text-slate-500">{spec.size}</span>
            </div>
          ))}
        </div>
      )}
      <fieldset className="min-w-0">
        <legend className="mb-1.5 w-full lg:[@media(min-height:830px)]:mb-3">
          <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="font-semibold">{tr("range")}</span>
            <span className="text-xs leading-4 text-slate-500">{tr("fixed")}</span>
          </span>
        </legend>
        <div className="grid grid-cols-2 items-end gap-3">
          {number("minKB", { step: "any", min: 0, placeholder: tr("unlimited") })}
          {number("maxKB", { step: "any", min: 0, placeholder: tr("unlimited") })}
        </div>
      </fieldset>
    </>
  );
}

function fileName({ spec, result }) {
  return "id-" + spec.id + "-" + (spec.color.slice(1) || "original") + "-" + result.width + "x" + result.height + ".jpg";
}

function DownloadRow({ row, cutout, tr }) {
  const { result, output, error } = row;
  const info = result?.blob ? result : output;
  const ok = result?.status === "ok";
  const cutting = row.spec.color && !cutout.canvas;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 xl:px-5">
      <div aria-live="polite" className="min-w-0 flex-1 basis-44 space-y-1">
        {info.width && <p className="font-semibold tabular-nums">{info.width} × {info.height} px · {info.dpi} DPI</p>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5">
          {result?.blob && <span className="tabular-nums text-slate-600">{(result.bytes / 1024).toFixed(2)} KB · {result.bytes} {tr("bytes")}</span>}
          {error ? <span role="alert" className="text-sm text-red-700">{tr(error)}</span> :
            cutting ? <span role="status" className="text-blue-800">{tr("cutting")} {cutout.progress ? cutout.progress + "%" : ""}</span> :
              <span className={"inline-flex items-center gap-1 " + (ok ? "text-emerald-800" : result ? "text-amber-800" : "text-slate-600")}>
                {ok && <CircleCheck size={15} aria-hidden />}{tr(result?.status || "working")}
              </span>}
        </div>
      </div>
      <button type="button" className={primary + " min-h-11 grow sm:grow-0 xl:min-w-44"} disabled={!result?.blob}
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
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 xl:px-5">
      <p>{tr("included", { count: valid.length, total: rows.length })}</p>
      <button type="button" className={link + " min-h-9 rounded-lg border border-blue-200 px-3 hover:bg-blue-50"} onClick={download} disabled={!valid.length || state === "saving"}>
        <Archive size={18} aria-hidden />{tr("zip")}
      </button>
      {state && <span role="status">{tr(state)}</span>}
    </div>
  );
}

function Editor({ image, plain, sample, tr }) {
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
    <>
      <div className={panel + " flex flex-wrap items-center gap-2 px-3 py-2.5"}>
        {rows.map(({ spec: item, output, result, error }) => (
          <button type="button" key={item.id} aria-pressed={item === spec}
            title={output.width ? output.width + " × " + output.height + " px" : undefined}
            className={"flex min-h-10 max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 font-medium " +
              (item === spec ? selected : idle)} onClick={() => setActive(item.id)}>
            {item.color ? <span className="h-3 w-3 rounded-full border border-black/15" style={{ background: item.color }} /> :
              <ImageIcon size={13} aria-hidden />}
            <span className={"flex flex-col items-start leading-4 " + (rows.length === 1 ? "min-[375px]:flex-row min-[375px]:gap-1.5" : "")}>
              {tr("version", { id: item.id })}
              {output.width && <span className="text-xs tabular-nums">{output.width}×{output.height}</span>}
            </span>
            <span className="grid h-4 w-4 place-items-center">
              {result?.status === "ok" ? <CircleCheck className="text-emerald-700" aria-label={tr("ok")} size={15} /> :
                (error || result) && <CircleAlert size={15} className="text-amber-700" aria-label={tr(error ? "check" : result.status)} />}
            </span>
          </button>
        ))}
        <div className="ml-auto flex max-w-full flex-wrap items-center gap-x-3">
          {specs.length < maxVersions && <button type="button" className={link + " py-2"} onClick={add}>
            <Plus size={16} aria-hidden />{tr("add")}
          </button>}
          {specs.length > 1 && <button type="button" className="inline-flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-700"
            title={tr("remove")} aria-label={tr("remove")} onClick={remove}>
            <Trash2 size={16} aria-hidden /><span className="lg:hidden xl:inline">{tr("remove")}</span>
          </button>}
        </div>
      </div>
      <Preview key={spec.id} image={image} row={current} tr={tr} edit={edit} sample={sample} />
      <div className={panel + " flex flex-col overflow-hidden"}>
        <div className="flex flex-1 flex-col justify-between gap-3 p-4 xl:px-5 lg:[@media(min-height:830px)]:pb-6">
          <Background spec={spec} edit={edit} tr={tr} />
          {spec.color ?
            <Cutout method={method} setMethod={setMethod} tolerance={tolerance} setTolerance={setTolerance}
              cutout={cutout} shared={specs.length > 1} tr={tr} /> :
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm leading-6 text-slate-600">{tr("keepHint")}</p>}
          <Options spec={spec} edit={edit} tr={tr} />
        </div>
        <DownloadRow row={current} cutout={cutout} tr={tr} />
        {specs.length > 1 && <Bundle rows={rows} tr={tr} />}
      </div>
    </>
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
    <section id="tool" className="mb-8 w-full min-w-0 scroll-mt-20 space-y-3 text-sm text-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <p className="leading-5 text-slate-600">{tr("description")}</p>
        <a href="#guide" className={link}><BookOpen size={16} aria-hidden />{tr("guide")}</a>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.18fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.14fr)] lg:gap-x-5 xl:grid-cols-2 xl:gap-x-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <div className={"flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-dashed px-3 py-2.5 " +
          (dragging ? "border-blue-600 bg-blue-100" : "border-blue-300 bg-blue-50/60")}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files[0]) choose(e.dataTransfer.files[0]);
          }}>
          <button type="button" className={primary} onClick={() => picker.current.click()}>
            <Upload size={17} aria-hidden />{tr("upload")}
          </button>
          <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp" aria-label={tr("upload")} hidden
            onChange={e => {
              if (e.target.files[0]) choose(e.target.files[0]);
              e.target.value = "";
            }} />
          <div className="min-w-0 flex-1 basis-32 space-y-1 text-xs text-slate-600">
            {request.file ? <p className="truncate" title={request.file.name}>{request.file.name}</p> : <p>{tr("accept")}</p>}
            <p className="flex items-center gap-1"><ShieldCheck size={14} className="shrink-0 text-emerald-700" aria-hidden />{tr("local")}</p>
          </div>
          {request.file && <button className={link + " ml-auto shrink-0 py-1"} type="button" onClick={() => choose()}>{tr("sample")}</button>}
        </div>
        {source?.request !== request ? <>
          <p className={panel + " flex min-h-[62px] items-center px-4"} role="status">{tr("loading")}</p>
          <div aria-hidden className={panel + " min-h-[26rem] md:min-h-[clamp(28rem,calc(100svh-17rem),38rem)]"} />
          <div aria-hidden className={panel + " min-h-[26rem]"} />
        </> :
          source.error ? <p role="alert" className="self-center text-red-700">{tr(source.error)}</p> :
          <Editor key={request.id} image={source.image} plain={source.plain} sample={!request.file} tr={tr} />}
      </div>
      <p className="text-xs leading-5 text-slate-600">{tr("notice")}</p>
    </section>
  );
}
