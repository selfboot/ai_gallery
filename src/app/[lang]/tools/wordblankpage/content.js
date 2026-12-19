"use client";

import { useRef, useState } from "react";
import { saveAs } from "file-saver";
import FileUploadBox from "@/app/components/FileUploadBox";
import { useI18n } from "@/app/i18n/client";
import { exportDocuments, inspectDocument } from "./logic";

const primary = "rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50";
const link = "text-sm font-medium text-blue-700 hover:underline";
const mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function Finding({ item, checked, onToggle }) {
  const { t } = useI18n();
  const Row = item.editable ? "label" : "div";
  return (
    <Row className={`flex gap-3 px-4 py-4 sm:px-5 ${checked ? "bg-blue-50" : ""} ${item.editable ? "cursor-pointer hover:bg-slate-50" : "bg-amber-50"}`}>
      {item.editable ? (
        <input type="checkbox" checked={checked} onChange={onToggle} className="mt-1 h-4 w-4 shrink-0 accent-blue-700" />
      ) : <span className="text-amber-800" aria-hidden="true">ⓘ</span>}
      <span className="min-w-0 space-y-1 text-sm leading-6">
        <span className="flex flex-wrap items-baseline gap-x-3">
          <strong className="text-base">{t(`wordblankpage_${item.kind}`)}</strong>
          <span className="text-xs text-slate-500">{t("wordblankpage_location", { number: item.index + 1 })}</span>
        </span>
        <span className="block text-slate-700">{t(`wordblankpage_action_${item.kind}`, { count: item.count })}</span>
        {(item.before || item.after) && (
          <span className="block break-words text-slate-500">
            {item.before && <span className="block">{t("wordblankpage_before")} <bdi>{item.before}</bdi></span>}
            {item.after && <span className="block">{t("wordblankpage_after")} <bdi>{item.after}</bdi></span>}
          </span>
        )}
      </span>
    </Row>
  );
}

export default function WordBlankPage({ lang }) {
  const { t } = useI18n();
  const [documents, setDocuments] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const nextId = useRef(0);
  const ready = documents.filter((doc) => doc.selected.length);
  const reading = documents.some((doc) => doc.status === "reading");

  function update(id, change) {
    setDocuments((list) => list.map((doc) => doc.id === id ? { ...doc, ...change } : doc));
  }

  async function addFiles(files) {
    setError(false);
    const batch = files.map((file) => ({ file, id: nextId.current++, status: "reading", findings: [], selected: [] }));
    setDocuments((list) => [...list, ...batch]);
    for (const { file, id } of batch) {
      if (!/\.docx$/i.test(file.name)) {
        update(id, { status: "format" });
        continue;
      }
      try {
        const findings = inspectDocument(await file.arrayBuffer());
        update(id, { findings, status: findings.some((item) => item.editable) ? "review" : "empty" });
      } catch {
        update(id, { status: "invalid" });
      }
    }
  }

  async function download(list, bundle = false) {
    setBusy(true);
    setError(false);
    try {
      const { bytes, name } = await exportDocuments(list, bundle);
      saveAs(new Blob([bytes], { type: bundle ? "application/zip" : mime }), name);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5 text-slate-900">
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <p className="mb-4 leading-7 text-slate-700">{t("wordblankpage_intro")}</p>
        <FileUploadBox showFileNames={false} accept=".docx" multiple onChange={addFiles}
          title={t("wordblankpage_select")} className="bg-slate-50 focus-within:border-blue-600" />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-slate-600">{t("wordblankpage_privacy")}</span>
          <a className={link} href={`/files/wordblankpage-${lang}.docx`} download>{t("wordblankpage_sample")}</a>
        </div>
      </div>
      {!!documents.length && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 aria-live="polite" className="text-lg font-semibold">
              {t("wordblankpage_summary", { total: documents.length, chosen: ready.length })}
            </h2>
            <div className="flex items-center gap-4">
              <button className={link} disabled={busy} onClick={() => { setDocuments([]); setError(false); }}>
                {t("wordblankpage_clear")}
              </button>
              {documents.length > 1 && (
                <button className={primary} disabled={busy || reading || !ready.length} onClick={() => download(ready, true)}>
                  {t("wordblankpage_zip")}
                </button>
              )}
            </div>
          </div>
          {error && <p role="alert" className="text-red-700">{t("wordblankpage_error")}</p>}
          {documents.map(({ id, file, status, findings, selected }, i) => (
            <article key={id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
                <div className="min-w-0">
                  <h3 className="break-all font-semibold">{file.name}</h3>
                  <p role="status" className={`mt-1 text-sm ${["invalid", "format"].includes(status) ? "text-red-700" : "text-slate-600"}`}>
                    {t(`wordblankpage_${status}`)}
                  </p>
                </div>
                <button className={`${link} shrink-0`} disabled={busy} onClick={() => {
                  setDocuments((list) => list.filter((doc) => doc.id !== id));
                  setError(false);
                }}>{t("wordblankpage_remove")}</button>
              </div>
              <div className="max-h-[28rem] divide-y divide-slate-200 overflow-auto">
                {findings.map((item, index) => (
                  <Finding key={index} item={item} checked={selected.includes(index)} onToggle={() =>
                    update(id, { selected: selected.includes(index) ? selected.filter((n) => n !== index) : [...selected, index] })
                  } />
                ))}
              </div>
              {findings.some((item) => item.editable) && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:px-5">
                  <span className="text-sm text-slate-600">{t("wordblankpage_selected", { count: selected.length })}</span>
                  <button className={primary} disabled={!selected.length || busy} onClick={() => download([documents[i]])}>
                    {t("wordblankpage_download")}
                  </button>
                </div>
              )}
            </article>
          ))}
        </>
      )}
    </section>
  );
}
