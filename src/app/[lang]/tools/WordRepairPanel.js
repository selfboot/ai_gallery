"use client";

import { useRef, useState } from "react";
import { saveAs } from "file-saver";
import FileUploadBox from "@/app/components/FileUploadBox";
import { useI18n } from "@/app/i18n/client";
const primary = "rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50";
const link = "text-sm font-medium text-blue-700 hover:underline";
const mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export default function WordRepairPanel({ lang, tool, Finding, inspectDocument, exportDocuments, children }) {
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
    <section id="tool" className="scroll-mt-20 space-y-5 text-slate-900">
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <p className="mb-4 leading-7 text-slate-700">
          {t(`${tool}_intro`)}{" "}
          <a className={link} href="#guide">{t(`${tool}_guide`)}</a>
        </p>
        {children}
        <FileUploadBox showFileNames={false} accept=".docx" multiple onChange={addFiles}
          title={t(`${tool}_select`)} className="bg-slate-50 focus-within:border-blue-600" />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-slate-600">{t(`${tool}_privacy`)}</span>
          <a className={link} href={`/files/${tool}-${lang}.docx`} download>{t(`${tool}_sample`)}</a>
        </div>
      </div>
      {!!documents.length && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 aria-live="polite" className="text-lg font-semibold">
              {t(`${tool}_summary`, { total: documents.length, chosen: ready.length })}
            </h2>
            <div className="flex items-center gap-4">
              <button className={link} disabled={busy} onClick={() => { setDocuments([]); setError(false); }}>
                {t(`${tool}_clear`)}
              </button>
              {documents.length > 1 && (
                <button className={primary} disabled={busy || reading || !ready.length} onClick={() => download(ready, true)}>
                  {t(`${tool}_zip`)}
                </button>
              )}
            </div>
          </div>
          {error && <p role="alert" className="text-red-700">{t(`${tool}_error`)}</p>}
          {documents.map(({ id, file, status, findings, selected }, i) => {
            const editable = findings.flatMap((item, index) => item.editable ? [index] : []);
            return (
              <article key={id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
                  <div className="min-w-0">
                    <h3 className="break-all font-semibold">{file.name}</h3>
                    <p role="status" className={`mt-1 text-sm ${["invalid", "format"].includes(status) ? "text-red-700" : "text-slate-600"}`}>
                      {t(`${tool}_${status}`)}
                    </p>
                  </div>
                  <button className={`${link} shrink-0`} disabled={busy} onClick={() => {
                    setDocuments((list) => list.filter((doc) => doc.id !== id));
                    setError(false);
                  }}>{t(`${tool}_remove`)}</button>
                </div>
                <div className="max-h-[28rem] divide-y divide-slate-200 overflow-auto">
                  {findings.map((item, index) => (
                    <Finding key={index} item={item} checked={selected.includes(index)} onToggle={() =>
                      update(id, { selected: selected.includes(index) ? selected.filter((n) => n !== index) : [...selected, index] })
                    } />
                  ))}
                </div>
                {editable.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:px-5">
                    <span className="text-sm text-slate-600">{t(`${tool}_selected`, { count: selected.length })}</span>
                    {editable.length > 1 && (
                      <button className={link} disabled={busy} onClick={() => update(id, {
                        selected: selected.length === editable.length
                          ? [] : editable,
                      })}>
                        {selected.length === editable.length ? t(`${tool}_none`) : t(`${tool}_all`)}
                      </button>
                    )}
                    <button className={primary} disabled={!selected.length || busy} onClick={() => download([documents[i]])}>
                      {t(`${tool}_download`)}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </>
      )}
    </section>
  );
}
