"use client";

import { useDeferredValue, useMemo, useRef, useState } from "react";
import { saveAs } from "file-saver";
import { ArrowDownToLine, FileText, ShieldCheck, X } from "lucide-react";
import FileUploadBox from "@/app/components/FileUploadBox";
import { useI18n } from "@/app/i18n/client";
import { parseMarkdown } from "./parser.mjs";
import { documentStyles, readTemplate, roles } from "./wordStyles";
import { readImages, unambiguousFiles } from "./images";
import { bundle, generateBatch } from "./docx";
import Preview from "./Preview";

const mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50";
const link = "text-sm font-medium text-blue-700 hover:underline";
const secondary = "inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-blue-600";
const tab = (on) => "rounded-md px-3 py-2 text-sm font-medium " + (on ? "bg-white text-blue-800 shadow-sm" : "text-slate-600 hover:text-blue-700");

function FileButton({ label, onFiles, accept, multiple }) {
  return (
    <label className={secondary}>
      {label}
      <input type="file" accept={accept} multiple={multiple} className="sr-only" onChange={(event) => {
        const list = Array.from(event.target.files);
        event.target.value = "";
        if (list.length) onFiles(list);
      }} />
    </label>
  );
}

function parseInput(text) {
  if (!text.trim()) return null;
  try {
    return parseMarkdown(text);
  } catch {
    return null;
  }
}

export default function MarkdownToWord({ lang }) {
  const { t } = useI18n();
  const [batch, setBatch] = useState(false);
  const [text, setText] = useState("");
  const [docs, setDocs] = useState([]);
  const [active, setActive] = useState(null);
  const [pictures, setPictures] = useState([]);
  const [template, setTemplate] = useState(null);
  const [mapping, setMapping] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState([]);
  const nextId = useRef(1);
  const output = useRef(null);
  const current = docs.find((doc) => doc.id === active) || docs[0];
  const source = batch ? current?.text || "" : text;
  const deferred = useDeferredValue(source);
  const tree = useMemo(() => parseInput(deferred), [deferred]);
  const matchingPictures = useMemo(() => unambiguousFiles(pictures, batch ? docs : [tree]),
    [pictures, batch, docs, tree]);
  const previewStyles = {};
  if (template) {
    for (const role of roles) {
      previewStyles[role] = template.paragraphs.find((item) => item.styleId === mapping[role])?.preview;
    }
  }
  const valid = results.filter((item) => item.bytes);
  const clearResults = () => { setResults([]); setError(""); };

  async function addFiles(files) {
    if (busy) return;
    setBusy(true);
    clearResults();
    try {
      const added = [];
      for (const file of files) {
        const doc = { name: file.name, id: nextId.current++, text: "" };
        if (/\.(md|markdown|txt)$/i.test(file.name)) {
          try {
            doc.text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
          } catch {
            doc.text = "";
          }
        }
        // Keep only image references for inactive files, not the complete syntax trees.
        doc.imagePaths = doc.text.includes("!") ? parseInput(doc.text)?.imagePaths || [] : [];
        added.push(doc);
      }
      setDocs((list) => [...list, ...added]);
      setActive(added.find((item) => item.text.trim())?.id || added[0].id);
    } finally {
      setBusy(false);
    }
  }

  async function selectTemplate([file]) {
    clearResults();
    setBusy(true);
    try {
      const profile = readTemplate(await file.arrayBuffer());
      setTemplate({ ...profile, name: file.name });
      setMapping(profile.mapping);
    } catch {
      setError("bad_template");
    } finally {
      setBusy(false);
    }
  }

  async function convert() {
    clearResults();
    setBusy(true);
    try {
      const layout = documentStyles(template, mapping);
      const images = await readImages(batch ? matchingPictures : pictures);
      const inputs = batch ? docs : [{ name: lang === "zh" ? "文档.md" : "document.md", text }];
      const next = await generateBatch(inputs, layout, pictures, images,
        (doc) => doc.text === deferred ? tree : parseInput(doc.text));
      setResults(next);
      requestAnimationFrame(() => output.current?.scrollIntoView?.({ block: "nearest" }));
    } catch {
      setError("failed");
    } finally {
      setBusy(false);
    }
  }

  function download(item) {
    try {
      if (item) saveAs(new Blob([item.bytes], { type: mime }), item.name);
      else saveAs(bundle(valid), "markdown-word.zip");
    } catch {
      setError("failed");
    }
  }

  return (
    <section id="converter" className="min-w-0 scroll-mt-20 space-y-4 text-slate-900">
      <p className="text-base leading-7 text-slate-700">
        {t("markdowntoword_intro")}{" "}
        <a className={link} href="#examples">{t("markdowntoword_samples")}</a>{" · "}
        <a className={link} href="#guide">{t("markdowntoword_guide")}</a>
      </p>
      <fieldset className="min-w-0 space-y-4" disabled={busy}>
        <div className="grid min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-2">
          <div className="min-w-0">
            <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2">
              <div className="flex rounded-lg bg-slate-200/70 p-1">
                {["paste", "batch"].map((mode, i) => (
                  <button key={mode} className={tab(batch === !!i)} aria-pressed={batch === !!i}
                    onClick={() => { clearResults(); setBatch(!!i); }}>{t(`markdowntoword_${mode}`)}</button>
                ))}
              </div>
              {!batch && !text.trim() && <button className={link} onClick={() => {
                setText(t("markdowntoword_example")); clearResults();
              }}>{t("markdowntoword_try")}</button>}
              {(batch ? docs.length > 0 : !!text) && <button className={link} onClick={() => {
                if (batch) setDocs([]); else setText("");
                clearResults();
              }}>{t("markdowntoword_clear")}</button>}
            </div>
            {batch ? (
              <div className="h-80 space-y-3 overflow-auto p-4">
                <FileUploadBox accept=".md,.markdown,.txt" multiple maxSize={5} showFileNames={false}
                  title={t("markdowntoword_files")} onChange={addFiles} />
                {docs.map((doc) => (
                  <div key={doc.id} className={`flex items-center rounded-md px-3 py-2 text-sm ${current === doc ? "bg-blue-50 text-blue-800" : "bg-slate-50"}`}>
                    <button className="min-w-0 flex-1 break-all text-left" aria-pressed={current === doc}
                      onClick={() => setActive(doc.id)}>{doc.name}</button>
                    {!doc.text.trim() && <span className="text-red-700">{t("markdowntoword_unreadable")}</span>}
                    <button className="ml-2 p-1" aria-label={t("markdowntoword_remove") + " " + doc.name} onClick={() => {
                      setDocs(docs.filter((item) => item !== doc)); clearResults();
                    }}><X size={16} /></button>
                  </div>
                ))}
              </div>
            ) : (
              <textarea value={text} onChange={(event) => { setText(event.target.value); clearResults(); }}
                aria-label={t("markdowntoword_source")} placeholder={t("markdowntoword_placeholder")} spellCheck={false}
                className="block h-80 w-full resize-none p-5 font-mono text-sm leading-6 text-slate-800 outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500" />
            )}
          </div>
          <div className="min-w-0 border-t border-slate-200 lg:border-l lg:border-t-0">
            <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold"><FileText size={18} className="text-blue-700" />{t("markdowntoword_preview")}</h2>
              <span className="text-xs text-slate-500">{t("markdowntoword_preview_note")}</span>
            </div>
            <div className="h-64 overflow-auto p-5 lg:h-80" key={batch ? current?.id : "editor"}>
              {tree ? <Preview tree={tree} files={matchingPictures} styles={previewStyles} /> : (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-sm text-slate-500">
                  <FileText size={36} strokeWidth={1.4} className="text-slate-400" />
                  {source.trim() ? t("markdowntoword_unreadable") : t("markdowntoword_empty")}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="mr-auto min-w-0 break-all font-semibold">{t("markdowntoword_template")}
              <span className="ml-3 text-sm font-normal text-slate-600">{template?.name || t("markdowntoword_default")}</span>
            </h2>
            {template ? <button className={link} onClick={() => { setTemplate(null); setMapping({}); clearResults(); }}>{t("markdowntoword_reset")}</button>
              : <a className={link} download href="/files/wordformat-company-template.docx">{t("markdowntoword_sample")}</a>}
            <FileButton label={t("markdowntoword_upload")} accept=".docx" onFiles={selectTemplate} />
          </div>
          <p className="text-sm leading-6 text-slate-600">{t("markdowntoword_style_note")}</p>
          {template && (
            <details className="rounded-lg bg-blue-50 p-3">
              <summary className="cursor-pointer text-sm font-medium text-blue-900">{t("markdowntoword_map")}</summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[...roles, "table"].map((role) => (
                  <label key={role} className="flex min-w-0 flex-col gap-1 text-sm">
                    {role.startsWith("heading") ? t("markdowntoword_heading", { level: role.slice(-1) }) : t(`markdowntoword_${role}`)}
                    <select className="min-w-0 rounded-md border border-slate-300 bg-white p-2" value={mapping[role] || ""}
                      onChange={(event) => { setMapping({ ...mapping, [role]: event.target.value }); clearResults(); }}>
                      <option value="">{t("markdowntoword_builtin")}</option>
                      {(role === "table" ? template.tables : template.paragraphs).map((s) =>
                        <option key={s.styleId} value={s.styleId}>{s.name}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            </details>
          )}
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
            <FileButton label={t("markdowntoword_images")} multiple accept=".png,.jpg,.jpeg" onFiles={(list) => {
              setPictures([...pictures, ...list]); clearResults();
            }} />
            <span className="text-sm text-slate-600">{t("markdowntoword_image_note")}</span>
          </div>
          {pictures.length > 0 && <div className="flex flex-wrap gap-2">
            {pictures.map((file, index) => <button key={index} className="inline-flex items-center gap-2 break-all rounded-md bg-slate-100 px-2 py-1 text-sm"
              aria-label={t("markdowntoword_remove") + " " + file.name}
              onClick={() => { setPictures(pictures.filter((_, i) => i !== index)); clearResults(); }}>
              {file.name}<X size={14} className="shrink-0" /></button>)}
          </div>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm text-slate-600"><ShieldCheck className="shrink-0 text-green-700" size={18} />{t("markdowntoword_privacy")}</span>
          <button className={primary} disabled={batch ? !docs.some((doc) => doc.text.trim()) : !text.trim()} onClick={convert}>
            {busy ? t("markdowntoword_busy") : batch && docs.length > 1
              ? t("markdowntoword_convert_batch", { count: docs.length }) : t("markdowntoword_convert")}
          </button>
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{t(`markdowntoword_${error}`)}</p>}
      {!!results.length && (
        <div ref={output} className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <h2 role="status" className="font-semibold">{t("markdowntoword_ready", { count: valid.length, total: results.length })}</h2>
            {batch && valid.length > 0 && <button className={primary} onClick={() => download()}>{t("markdowntoword_zip")}</button>}
          </div>
          {results.map((item) => (
            <div key={item.name} className="flex flex-wrap items-center justify-between gap-2 p-4">
              <div className="min-w-0 flex-1 break-all text-sm">
                <strong>{item.name}</strong>
                {item.error && <p className="text-red-700">{t("markdowntoword_unreadable")}</p>}
                {item.warnings?.map((warning) => <p key={warning} className="mt-1 text-amber-800">{t(`markdowntoword_warn_${warning}`)}</p>)}
              </div>
              {item.bytes && <button className={link + " flex items-center gap-2"} onClick={() => download(item)}>
                <ArrowDownToLine size={16} />{t("markdowntoword_download")}</button>}
            </div>
          ))}
        </div>
      )}
      <section id="examples" className="scroll-mt-20 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
        <h2 className="font-semibold">{t("markdowntoword_samples")}</h2>
        <p className="mt-1 text-sm leading-6 text-slate-700">{t("markdowntoword_compare")}</p>
        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
          {[
            [".md", t("markdowntoword_sample_source")],
            [".docx", t("markdowntoword_sample_default")],
            ["-template.docx", t("markdowntoword_sample_styled")],
          ].map(([suffix, label]) => (
            <li key={suffix}>
              <a className={link + " inline-flex items-center gap-1.5"} download
                href={`/files/markdowntoword-${lang}${suffix}`}>
                <ArrowDownToLine aria-hidden size={16} />{label}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
