"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ArrowRight, FileText, ShieldCheck, X } from "lucide-react";
import { saveAs } from "file-saver";
import FileUploadBox from "@/app/components/FileUploadBox";
import { useI18n } from "@/app/i18n/client";
import { bundle, compressDocument, formatSize, inspectFile, outputName, targetBytes } from "./logic";

const action = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50";
const link = "text-sm font-medium text-blue-700 hover:underline";
const panel = "rounded-xl border border-slate-200 bg-white";
const presets = [1, 2, 5, 10];

function Picture({ blob, label }) {
  const preview = useRef(null);
  const anchor = useRef(null);
  useEffect(() => {
    const src = URL.createObjectURL(blob);
    preview.current.src = src;
    anchor.current.href = src;
    return () => URL.revokeObjectURL(src);
  }, [blob]);
  return (
    <a ref={anchor} target="_blank" rel="noopener noreferrer" className="block min-w-0 text-center text-xs text-slate-600">
      {/* Browser-local DOCX images cannot go through the Next.js optimizer. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={preview} alt={label} loading="lazy"
        className="mb-1 h-24 w-32 max-w-full rounded border bg-white object-contain hover:border-blue-500" />
      {label} · {formatSize(blob.size)}
    </a>
  );
}

function Pictures({ doc, toggle }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <details className="border-t border-slate-100 px-4 py-3" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className={link + " cursor-pointer"}>
        {t("wordcompress_review", { total: doc.images.length, kept: doc.keep.size })}
      </summary>
      {open && <>
        <p className="my-3 text-sm text-slate-600">{t("wordcompress_review_hint")}</p>
        <ul className="divide-y divide-slate-200 rounded-lg bg-slate-50 px-3">
          {doc.images.map(image => {
            const after = doc.result?.changed.get(image.path);
            return (
              <li key={image.path} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <Picture blob={image.blob} label={t("wordcompress_before")} />
                  {after && <>
                    <ArrowRight aria-hidden className="shrink-0 text-slate-400" size={16} />
                    <Picture blob={after} label={t("wordcompress_after")} />
                  </>}
                </div>
                <label className="flex min-w-0 cursor-pointer items-center gap-2 break-all text-sm">
                  <input type="checkbox" className="h-4 w-4 shrink-0 accent-blue-700"
                    checked={doc.keep.has(image.path)} onChange={() => toggle(image.path)} />
                  {t("wordcompress_keep")} {image.name}
                </label>
              </li>
            );
          })}
        </ul>
      </>}
    </details>
  );
}

function Result({ doc, target, download }) {
  const { t } = useI18n();
  const { blob, met, reason, changed, skipped } = doc.result;
  const saving = Math.round((1 - blob.size / doc.file.size) * 1000) / 10;
  return (
    <div className={"flex flex-wrap items-center justify-between gap-3 p-4 " + (met ? "bg-emerald-50" : "bg-amber-50")}>
      <div className="min-w-0 space-y-1 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="text-lg">{formatSize(blob.size)}</strong>
          {target > 0 && <span className={met ? "font-medium text-emerald-800" : "font-medium text-amber-900"}>
            {met ? t("wordcompress_met") : t("wordcompress_over", { size: formatSize(blob.size - target) })}
          </span>}
        </div>
        <p>{reason ? t("wordcompress_" + reason) : t(changed.size ? "wordcompress_saving" : "wordcompress_lossless",
          { count: changed.size, percent: saving })}</p>
        {!met && !reason && <p>{t("wordcompress_limit")}</p>}
        {skipped > 0 && <p>{t("wordcompress_skipped", { count: skipped })}</p>}
      </div>
      <button className={link + " inline-flex items-center gap-1"} onClick={download}>
        <ArrowDownToLine aria-hidden size={17} />{t(reason ? "wordcompress_original" : "wordcompress_download")}
      </button>
    </div>
  );
}

export default function WordCompress() {
  const { t } = useI18n();
  const [docs, setDocs] = useState([]);
  const [size, setSize] = useState({ auto: true, value: "", unit: "MB" });
  const [busy, setBusy] = useState("");
  const [queued, setQueued] = useState(0);
  const [error, setError] = useState("");
  const nextId = useRef(0);
  const job = useRef(null);
  const target = size.auto ? 0 : targetBytes(size.value, size.unit);
  const invalid = !size.auto && !target;
  const valid = docs.filter(doc => !doc.error);
  const ready = valid.filter(doc => doc.result);
  const update = (id, fields) => setDocs(list => list.map(doc => doc.id === id ? { ...doc, ...fields } : doc));

  useEffect(() => () => job.current?.controller.abort(), []);

  function changeSize(next) {
    setSize(next);
    setDocs(list => list.map(doc => ({ ...doc, result: null, failed: false })));
    setError("");
  }

  function toggle(doc, path) {
    const keep = new Set(doc.keep);
    if (keep.has(path)) keep.delete(path);
    else keep.add(path);
    update(doc.id, { keep, result: null, failed: false });
    setError("");
  }

  function addFiles(files) {
    const active = job.current;
    if (active) {
      active.pending.push(...files);
      setQueued(active.pending.length);
    } else {
      run({ files });
    }
  }

  async function download(doc) {
    setError("");
    try {
      if (doc) saveAs(doc.result.blob, doc.name);
      else saveAs(await bundle(ready), "word-compressed.zip");
    } catch {
      setError(t("wordcompress_export_error"));
    }
  }

  // All additions share the active batch's name registry. A drop during
  // compression joins that batch; a drop during ZIP export starts a new list
  // of pending documents after the download snapshot has been produced.
  async function run({ files = [], compress = false, pack = false }) {
    if (job.current || (compress && invalid)) return;
    const controller = new AbortController();
    const pending = [...files];
    job.current = { pending, controller };
    const used = new Set(docs.map(doc => doc.name.toLowerCase()));
    const work = compress ? valid.filter(doc => !doc.result) : [];
    let read = 0;
    let index = 0;
    setError("");
    try {
      if (pack) {
        setBusy(t("wordcompress_packing"));
        await download();
      }
      while (!controller.signal.aborted && (pending.length || index < work.length)) {
        if (pending.length) {
          const file = pending.shift();
          read++;
          setQueued(pending.length);
          setBusy(t("wordcompress_reading", { index: read, total: read + pending.length }));
          const info = await inspectFile(file);
          if (controller.signal.aborted) break;
          const doc = { ...info, file, keep: new Set(), id: nextId.current++, name: outputName(file.name, used) };
          setDocs(list => [...list, doc]);
          if (compress && !doc.error) work.push(doc);
          continue;
        }
        const doc = work[index++];
        setBusy(t("wordcompress_working", { index, total: work.length }));
        await new Promise(resolve => setTimeout(resolve, 0));
        if (controller.signal.aborted) break;
        try {
          const result = await compressDocument(doc, target, { signal: controller.signal });
          if (!controller.signal.aborted) update(doc.id, { result, failed: false });
        } catch {
          if (!controller.signal.aborted) update(doc.id, { result: null, failed: true });
        }
      }
    } finally {
      job.current = null;
      setQueued(0);
      setBusy("");
    }
  }

  return (
    <section id="tool" className="scroll-mt-20 min-w-0 space-y-4 text-slate-900">
      <p className="leading-7 text-slate-700">
        {t("wordcompress_intro")}{" "}
        <a className={link} href="#guide">{t("wordcompress_guide")}</a>
      </p>
      <div className={panel + " p-4 sm:p-5"}>
        <FileUploadBox accept=".docx" maxSize={100} multiple showFileNames={false}
          title={t("wordcompress_choose")} onChange={addFiles} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="inline-flex items-center gap-2 text-slate-600">
            <ShieldCheck aria-hidden size={17} className="shrink-0 text-green-700" />{t("wordcompress_private")}
          </span>
          <a className={link} download href="/files/wordcompress-demo.docx">{t("wordcompress_sample")}</a>
        </div>
        <fieldset disabled={!!busy} className="min-w-0">
          <div className="mt-4 border-t border-slate-100 pt-4">
            <h2 className="font-semibold">{t("wordcompress_target")}</h2>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {[null, ...presets].map(value => {
                const selected = value === null ? size.auto : !size.auto && size.unit === "MB" && Number(size.value) === value;
                return <button key={value || "auto"} aria-pressed={selected}
                  onClick={() => changeSize({ auto: value === null, value: value || "", unit: "MB" })}
                  className={"rounded-lg border px-3 py-2 text-sm font-medium " + (selected
                    ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-300 hover:bg-slate-50")}>
                  {value ? value + " MB" : t("wordcompress_auto")}</button>;
              })}
              <div className="flex rounded-lg border border-slate-300 focus-within:ring-2 focus-within:ring-blue-600">
                <input aria-label={t("wordcompress_custom")} aria-invalid={invalid} type="number" min="0" step="any"
                  value={size.value} placeholder={t("wordcompress_custom")} className="w-32 min-w-0 rounded-l-lg px-3 py-2 text-sm"
                  onChange={event => changeSize({ ...size, auto: false, value: event.target.value })} />
                <select aria-label={t("wordcompress_unit")} className="rounded-r-lg border-l border-slate-300 bg-slate-50 px-2 text-sm"
                  value={size.unit} onChange={event => changeSize({ ...size, unit: event.target.value })}>
                  <option>MB</option><option>KB</option>
                </select>
              </div>
            </div>
            <p className={"mt-2 text-sm leading-6 " + (invalid ? "text-red-700" : "text-slate-600")}>
              {invalid ? t("wordcompress_invalid_size") : t(size.auto ? "wordcompress_auto_hint" : "wordcompress_size_hint")}
            </p>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-slate-600">{t("wordcompress_summary", {
              count: valid.length, size: formatSize(valid.reduce((n, doc) => n + doc.file.size, 0)),
            })}</span>
            <button className={action} disabled={ready.length === valid.length || invalid}
              onClick={() => run({ compress: true })}>{t("wordcompress_start")}</button>
          </div>
        </fieldset>
      </div>

      {docs.length > 0 && <fieldset disabled={!!busy} className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-auto font-semibold" role="status">{t("wordcompress_results", { ready: ready.length, total: valid.length })}</h2>
          <button className={link} onClick={() => { setDocs([]); setError(""); }}>{t("wordcompress_clear")}</button>
          {ready.length > 1 && <button className={action} disabled={valid.some(doc => !doc.result && !doc.failed)}
            onClick={() => run({ pack: true })}>
            <ArrowDownToLine aria-hidden size={16} />{t("wordcompress_zip", { count: ready.length })}
          </button>}
        </div>
        {docs.map(doc => <article key={doc.id} className={panel + " overflow-hidden"}>
          <div className="flex items-start gap-3 p-4">
            <FileText aria-hidden className="mt-0.5 shrink-0 text-blue-700" size={21} />
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="break-all font-semibold">{doc.file.name}</h3>
              <p className="text-sm text-slate-600">
                {formatSize(doc.file.size)}
                {!doc.error && " · " + t("wordcompress_media", { size: formatSize(doc.mediaSize) })}
              </p>
              {doc.error && <p className="text-sm text-red-700">{t("wordcompress_" + doc.error)}</p>}
              {doc.failed && <p className="text-sm text-red-700">{t("wordcompress_failed")}</p>}
              {!doc.error && !doc.result && !doc.images.length && <p className="text-sm text-slate-600">{t("wordcompress_repack")}</p>}
              {doc.skipped > 0 && <p className="text-sm text-amber-800">{t("wordcompress_skipped", { count: doc.skipped })}</p>}
            </div>
            <button aria-label={t("wordcompress_remove") + " " + doc.file.name} className="shrink-0 p-1 text-slate-500 hover:text-red-700"
              onClick={() => { setDocs(list => list.filter(item => item.id !== doc.id)); setError(""); }}><X size={18} /></button>
          </div>
          {!!doc.images?.length && <Pictures doc={doc} toggle={path => toggle(doc, path)} />}
          {doc.result && <Result doc={doc} target={target} download={() => download(doc)} />}
        </article>)}
      </fieldset>}
      {busy && <div className="sticky bottom-3 z-10 flex items-center justify-center gap-4 rounded-lg border border-blue-200 bg-blue-50 p-3 shadow-sm">
        <span role="status" className="text-sm text-blue-900">{busy}
          {queued > 0 && " · " + t("wordcompress_queued", { count: queued })}</span>
        {busy !== t("wordcompress_packing") && <button className={link} onClick={() => job.current?.controller.abort()}>{t("wordcompress_cancel")}</button>}
      </div>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </section>
  );
}
