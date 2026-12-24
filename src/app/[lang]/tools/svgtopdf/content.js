"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, CheckCircle2, ShieldCheck, X } from "lucide-react";
import { saveAs } from "file-saver";
import { useI18n } from "@/app/i18n/client";
import FileUploadBox from "@/app/components/FileUploadBox";
import { MAX_FILES, MAX_BYTES, pdfName, prepareSvg } from "./logic";
import { bundle } from "./bundle";
import { createBatch } from "./batch";
import Preview from "./Preview";

const example = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="120" viewBox="0 0 480 120">
<rect x="8" y="18" width="190" height="84" rx="10" fill="#dbeafe"/>
<path d="M212 60H266M255 51L266 60L255 69" fill="none" stroke="#2563eb" stroke-width="4"/>
<rect x="280" y="18" width="190" height="84" rx="10" fill="#dcfce7"/>
<g font-family="sans-serif" font-size="24" fill="#142743" text-anchor="middle">
<text x="103" y="69">提交订单 A01</text><text x="375" y="69">审核通过后归档</text></g>
</svg>`;
const panel = "min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";
const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50";
const secondary = "inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-medium text-blue-800 hover:bg-blue-50 disabled:opacity-50";
const link = "text-sm font-medium text-blue-700 hover:underline disabled:opacity-50";
const control = "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal";
const note = "text-sm leading-6 text-slate-600";
const errorKeys = ["invalid", "size", "large", "font", "foreign", "external", "badImage"];

function download({ name, result }) {
  saveAs(new Blob([result.bytes], { type: "application/pdf" }), name);
}

export default function SvgToPdf() {
  const { t } = useI18n();
  const [items, setItems] = useState([]);
  const [code, setCode] = useState("");
  const [pasting, setPasting] = useState(false);
  const [paper, setPaper] = useState("original");
  const [margin, setMargin] = useState(10);
  const [font, setFont] = useState(null);
  const [busy, setBusy] = useState("");
  const [packing, setPacking] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const batch = useRef(null);
  const next = useRef(1);
  const done = items.filter(item => item.result);
  const active = done.find(item => item.id === selected) || done[0];
  const pending = items.length - done.length;
  const hasCode = pasting && !!code.trim();
  const canBundle = done.length > 1 && !hasCode && items.every(item => item.result || item.error);
  useEffect(() => () => batch.current?.stop(), []);

  function invalidate() {
    setItems(list => list.map(({ file, id, name }) => ({ file, id, name })));
    setError("");
  }

  function append(files) {
    if (busy || packing || batch.current) return;
    if (files.length + items.length > MAX_FILES) {
      setError("limit");
      return;
    }
    if (files.some(file => file.size > MAX_BYTES)) {
      setError("large");
      return;
    }
    const used = new Set(items.map(item => item.name.toLowerCase()));
    const list = [...items, ...files.map(file => ({
      file, id: next.current++, name: pdfName(file.name, used),
    }))];
    setItems(list);
    setError("");
    return list;
  }

  function addCode() {
    // Keep malformed markup editable and avoid queueing a broken copy on
    // each retry. prepareSvg enforces the same byte limit as uploaded files.
    try {
      const list = append([{ name: "drawing.svg", drawing: prepareSvg(code) }]);
      if (list) setCode("");
      return list;
    } catch (e) {
      setError(errorKeys.includes(e.message) ? e.message : "invalid");
    }
  }

  async function convert() {
    const list = hasCode ? addCode() : items;
    if (!list || busy || batch.current) return;
    const job = createBatch({ paper, margin, font });
    batch.current = job;
    setError("");
    let first = true;
    try {
      for (const [index, item] of list.entries()) {
        if (item.result) continue;
        setBusy(t("svgtopdf_progress", { index: index + 1, total: list.length }));
        const updated = { ...item, error: "" };
        try {
          updated.result = await job.convert(item.file);
          if (first) setSelected(item.id);
          first = false;
        } catch (e) {
          updated.error = errorKeys.includes(e.message) ? e.message : "failed";
        }
        if (batch.current !== job) break;
        setItems(current => current.map(row => row.id === item.id ? updated : row));
      }
    } finally {
      if (batch.current === job) {
        job.stop();
        batch.current = null;
        setBusy("");
      }
    }
  }

  async function saveBatch(mode) {
    setPacking(true);
    setError("");
    try {
      saveAs(await bundle(done, mode), mode === "zip" ? "drawings.zip" : "drawings.pdf");
    } catch {
      setError("packError");
    } finally {
      setPacking(false);
    }
  }

  return <section className="min-w-0 space-y-4 text-slate-900">
    <p className="leading-7 text-slate-700">{t("svgtopdf_intro")}</p>
    <fieldset disabled={!!busy || packing} className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-lg bg-slate-100 p-1">
          {["files", "code"].map((mode, index) => <button key={mode} aria-pressed={pasting === !!index}
            className={"rounded-md px-3 py-1.5 text-sm font-medium " + (pasting === !!index ? "bg-white text-blue-800 shadow-sm" : "text-slate-600")}
            onClick={() => setPasting(!!index)}>{t("svgtopdf_" + mode)}</button>)}
        </div>
        <button className={link} disabled={!!code.trim()} onClick={() => { setPasting(true); setCode(example); }}>
          {t("svgtopdf_example")}
        </button>
      </div>
      {pasting ? <div className="space-y-2">
        <textarea aria-label={t("svgtopdf_code")} spellCheck={false} className={control + " h-44 font-mono text-sm"}
          placeholder={'<svg viewBox="0 0 480 120">…</svg>'} value={code} onChange={e => { setCode(e.target.value); setError(""); }} />
        <button className={link} disabled={!hasCode} onClick={addCode}>{t("svgtopdf_add")}</button>
      </div> : <FileUploadBox accept=".svg" multiple maxSize={5} showFileNames={false}
        title={t("svgtopdf_upload")} onChange={append} />}
      <p className={note + " flex items-start gap-2"}><ShieldCheck className="mt-1 shrink-0 text-emerald-700" size={17} />{t("svgtopdf_private")}</p>
      <div className="grid gap-4 border-t border-slate-100 pt-4 text-sm font-medium sm:grid-cols-2">
        <label>{t("svgtopdf_paper")}
          <select className={control} value={paper} onChange={e => { setPaper(e.target.value); invalidate(); }}>
            <option value="original">{t("svgtopdf_original")}</option>
            <option value="a4">A4</option><option value="letter">US Letter</option>
          </select>
        </label>
        {paper !== "original" && <label>{t("svgtopdf_margin")}
          <select className={control} value={margin} onChange={e => { setMargin(Number(e.target.value)); invalidate(); }}>
            {[0, 5, 10, 15, 20].map(n => <option key={n} value={n}>{n} mm</option>)}
          </select>
        </label>}
        <div className="min-w-0">
          {t("svgtopdf_typeface")}
          <div className="mt-1 flex items-center gap-3">
            <span className="truncate">{font?.name || "Noto Sans SC"}</span>
            {font ? <button className={link} onClick={() => { setFont(null); invalidate(); }}>{t("svgtopdf_default")}</button> :
              <label className={secondary + " cursor-pointer focus-within:ring-2"}>{t("svgtopdf_custom")}
                <input type="file" className="sr-only" accept=".ttf,.otf" onChange={e => {
                  const file = e.target.files[0];
                  e.target.value = "";
                  if (!file) return;
                  if (file.size > 20 * 1024 * 1024) return setError("font");
                  setFont(file);
                  invalidate();
                }} />
              </label>}
          </div>
        </div>
      </div>
      <p className={note}>{t("svgtopdf_fontHint")}</p>
      {!!items.length && <div className="space-y-2">
        <div className="flex items-center justify-between">
          <strong className="text-sm">{t("svgtopdf_queue", { count: items.length })}</strong>
          <button className={link} onClick={() => { setItems([]); setError(""); }}>{t("svgtopdf_clear")}</button>
        </div>
        <ol className="max-h-80 divide-y overflow-y-auto rounded-lg border border-slate-200">
          {items.map(item => <li key={item.id} className="flex items-center gap-2 px-3 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <div className="break-all font-medium">{item.name}</div>
              {item.error && <p role="alert" className="text-red-700">{t("svgtopdf_" + item.error)}</p>}
              {item.result && <>
                <p className={note}>{item.result.size.map(n => +(n * 25.4 / 72).toFixed(2)).join(" × ")} mm · {Math.ceil(item.result.bytes.length / 1024)} KB</p>
                {item.result.warnings.map(key => <p key={key} className="break-words text-amber-800">
                  {t("svgtopdf_" + key, { chars: item.result.missing })}
                </p>)}
              </>}
            </div>
            {item.result && <>
              <button className={link} onClick={() => setSelected(item.id)}>{t("svgtopdf_preview")}</button>
              <button className={link} aria-label={t("svgtopdf_download") + " " + item.name} onClick={() => download(item)}><ArrowDownToLine size={20} /></button>
            </>}
            <button className="text-slate-500" aria-label={t("svgtopdf_remove") + " " + item.name}
              onClick={() => { setItems(items.filter(row => row !== item)); setError(""); }}><X size={18} /></button>
          </li>)}
        </ol>
      </div>}
      {(!!pending || hasCode || !items.length) && <button className={primary + " w-full sm:w-auto"} disabled={!pending && !hasCode}
        onClick={convert}>{t("svgtopdf_start")}</button>}
      {error && <p role="alert" className="text-sm text-red-700">{t("svgtopdf_" + error)}</p>}
    </fieldset>
    {busy && <div className="flex items-center gap-4" role="status">
      {busy}
      <button className={link} onClick={() => {
        batch.current.stop();
        batch.current = null;
        setBusy("");
      }}>{t("svgtopdf_stop")}</button>
    </div>}
    {active && !busy && <div className={panel}>
      <h2 className="flex items-center gap-2 font-semibold text-emerald-800"><CheckCircle2 size={20} />
        {t("svgtopdf_ready", { count: done.length, total: items.length })}
      </h2>
      <fieldset disabled={packing} className="flex flex-wrap gap-2">
        <button className={primary} onClick={() => download(active)}><ArrowDownToLine size={16} />{t("svgtopdf_download")}</button>
        {canBundle && <>
          <button className={secondary} onClick={() => saveBatch("merge")}>{t("svgtopdf_merge")}</button>
          <button className={secondary} onClick={() => saveBatch("zip")}>{t("svgtopdf_zip")}</button>
        </>}
        {packing && <span role="status">{t("svgtopdf_packing")}</span>}
      </fieldset>
      <p className={note + " break-all"}>{active.name} · {t("svgtopdf_compare")}</p>
      <Preview key={active.id} item={active} t={t} />
    </div>}
  </section>;
}
