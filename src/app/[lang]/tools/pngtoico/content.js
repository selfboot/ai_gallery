"use client";

import { useEffect, useRef, useState } from "react";
import { saveAs } from "file-saver";
import FileUploadBox from "@/app/components/FileUploadBox";
import { useI18n } from "@/app/i18n/client";
import { formatFileSize } from "../favicon/logic";
import { convertIcon, EXAMPLE, iconArchive, iconName, SIZES, toggleSize, WEB, WINDOWS } from "./logic";

const primary = "rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50";
const link = "text-sm font-medium text-blue-700 hover:underline";
const card = "min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";
const chip = (active) => `rounded-md border px-3 py-1.5 text-sm font-medium ${active
  ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-300 text-slate-600 hover:bg-slate-50"}`;

function Frame({ frame }) {
  const image = useRef(null);
  useEffect(() => {
    const url = URL.createObjectURL(frame.blob);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [frame]);
  return (
    <figure className="shrink-0 text-center">
      <div className="inline-flex rounded border border-slate-200 p-2 align-bottom"
        style={{ background: "repeating-conic-gradient(#e2e8f0 0 25%, white 0 50%) 0 / 12px 12px" }}>
        {/* Local frames are shown at their native dimensions. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={image} alt="" width={frame.size} height={frame.size} className="max-w-none" />
      </div>
      <figcaption className="mt-1 text-xs text-slate-600">{frame.size} px</figcaption>
    </figure>
  );
}

export default function PngToIco() {
  const { t } = useI18n();
  const [files, setFiles] = useState([]);
  const [code, setCode] = useState("");
  const [paste, setPaste] = useState(false);
  const [settings, setSettings] = useState({ sizes: WINDOWS, fitMode: "contain", paddingRatio: 0 });
  const [batch, setBatch] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const nextId = useRef(0);
  const pendingPaste = useRef(null);
  const change = (patch) => setSettings((prev) => ({ ...prev, ...patch }));
  const add = (inputs) => {
    const added = inputs.map((file) => ({ file, id: nextId.current++ }));
    setFiles((prev) => [...prev, ...added]);
    setError(false);
  };

  function submitCode() {
    const previous = pendingPaste.current?.id;
    const id = nextId.current++;
    const file = new File([code], "icon.svg", { type: "image/svg+xml" });
    pendingPaste.current = { id, code };
    setFiles((list) => [...list.filter((item) => item.id !== previous), { id, file }]);
    setError(false);
  }

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const results = [];
      for (const item of files) {
        try {
          results.push({ ...item, ...await convertIcon(item.file, settings) });
        } catch (reason) {
          results.push({ ...item, emptySize: reason?.frameSize });
        }
        if (cancelled) return;
      }
      const submitted = pendingPaste.current;
      if (submitted && results.some((item) => item.id === submitted.id && item.icon)) {
        // Never clear edits made while the submitted code was being converted.
        setCode((text) => text === submitted.code ? "" : text);
        pendingPaste.current = null;
      }
      setBatch({ files, settings, results });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [files, settings]);

  const current = batch?.files === files && batch?.settings === settings;
  const results = current ? batch.results : [];
  const ready = results.filter((result) => result.icon);
  async function bundle() {
    setSaving(true);
    setError(false);
    try {
      saveAs(await iconArchive(ready), "icons.zip");
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section id="converter" className="scroll-mt-20 space-y-4 text-slate-900">
      <p className="leading-7 text-slate-700">
        {t("pngtoico_intro")}{" "}
        <a className={link} href="#guide">{t("pngtoico_guide")}</a>
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={card}>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <button className={chip(!paste)} aria-pressed={!paste} onClick={() => setPaste(false)}>{t("pngtoico_files")}</button>
            <button className={chip(paste)} aria-pressed={paste} onClick={() => setPaste(true)}>{t("pngtoico_paste")}</button>
            <button className={link + " ml-auto"} onClick={() => add([new File([EXAMPLE], "spark.svg")])}>{t("pngtoico_example")}</button>
          </div>
          {paste ? (
            <>
              <textarea className="block h-36 w-full rounded-lg border border-slate-300 p-3 font-mono text-sm"
                aria-label={t("pngtoico_paste")} spellCheck={false} placeholder={'<svg viewBox="0 0 64 64">…</svg>'}
                value={code} onChange={(event) => setCode(event.target.value)} />
              <button className={primary + " mt-3"} disabled={!code.trim()} onClick={submitCode}>{t("pngtoico_add")}</button>
            </>
          ) : (
            <FileUploadBox multiple accept=".png,.svg" showFileNames={false} title={t("pngtoico_choose")}
              onChange={add} className="bg-slate-50 focus-within:border-blue-600" />
          )}
          <p className="mt-3 text-sm text-slate-600">{t("pngtoico_privacy")}</p>
        </div>
        <div className={card + " space-y-4"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{t("pngtoico_sizes")}</h2>
            <div className="flex gap-4">
              <button className={link} onClick={() => change({ sizes: WEB })}>{t("pngtoico_web")}</button>
              <button className={link} onClick={() => change({ sizes: WINDOWS })}>Windows</button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {SIZES.map((size) => (
              <button key={size} className={chip(settings.sizes.includes(size))}
                aria-pressed={settings.sizes.includes(size)} aria-label={`${size} px`}
                disabled={settings.sizes.length === 1 && settings.sizes.includes(size)}
                onClick={() => change({ sizes: toggleSize(settings.sizes, size) })}>{size}</button>
            ))}
          </div>
          <p className="text-sm text-slate-600">{t("pngtoico_hint")}</p>
          <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
            {["contain", "cover"].map((mode) => (
              <button key={mode} className={chip(settings.fitMode === mode)} aria-pressed={settings.fitMode === mode}
                onClick={() => change({ fitMode: mode })}>{t(`pngtoico_${mode}`)}</button>
            ))}
          </div>
          <label className="flex items-center gap-4 text-sm font-medium">
            {t("pngtoico_padding")}
            <input type="range" min="0" max="30" step="1" value={Math.round(settings.paddingRatio * 100)}
              onChange={(event) => change({ paddingRatio: Number(event.target.value) / 100 })}
              className="min-w-0 flex-1 accent-blue-700" />
            <span className="w-10 text-right tabular-nums">{Math.round(settings.paddingRatio * 100)}%</span>
          </label>
        </div>
      </div>
      {files.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <h2 role="status" className="mr-auto font-semibold">{current
              ? t("pngtoico_ready", { count: ready.length, total: files.length }) : t("pngtoico_busy")}</h2>
            <button className={link} onClick={() => { setFiles([]); setError(false); }}>{t("pngtoico_clear")}</button>
            {files.length > 1 && <button className={primary} disabled={!ready.length || saving} onClick={bundle}>{t("pngtoico_zip")}</button>}
          </div>
          {error && <p role="alert" className="text-red-700">{t("pngtoico_error")}</p>}
          {results.map(({ id, file, icon, frames, enlarged, emptySize }) => (
            <article className={card} key={id}>
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="mr-auto break-all font-medium">{file.name}</h3>
                {icon && <span className="text-sm text-slate-500">{formatFileSize(icon.size)}</span>}
                <button className={link} onClick={() => setFiles((list) => list.filter((item) => item.id !== id))}>{t("pngtoico_remove")}</button>
                {icon && <button className={primary} onClick={() => saveAs(icon, iconName(file.name))}>{t("pngtoico_download")}</button>}
              </div>
              {icon ? (
                <>
                  {enlarged && <p className="mt-2 text-sm text-amber-800">{t("pngtoico_enlarged")}</p>}
                  <p className="mt-3 text-sm text-slate-600">{t("pngtoico_preview")}</p>
                  <div className="mt-3 flex flex-wrap items-end gap-4 overflow-auto pb-1">
                    {frames.map((frame) => <Frame key={frame.size} frame={frame} />)}
                  </div>
                </>
              ) : (
                <p role="alert" className="mt-2 text-sm text-red-700">
                  {emptySize ? t("pngtoico_empty_frame", { size: emptySize }) : t("pngtoico_invalid")}
                </p>
              )}
            </article>
          ))}
        </>
      )}
    </section>
  );
}
