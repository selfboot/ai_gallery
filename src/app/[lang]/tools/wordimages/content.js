"use client";

import { useEffect, useRef, useState } from "react";
import { saveAs } from "file-saver";
import FileUploadBox from "@/app/components/FileUploadBox";
import { useI18n } from "@/app/i18n/client";
import { createImageZip, extractImages, uniqueName } from "./logic";

const PREVIEW_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp", "image/bmp", "image/avif", "image/svg+xml"]);

function ImagePreview({ image, fallback }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!PREVIEW_TYPES.has(image.type)) return;
    const objectUrl = URL.createObjectURL(new Blob([image.bytes], { type: image.type }));
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [image]);

  return (
    <figure className="min-w-0 overflow-hidden rounded-lg border border-slate-200">
      <div className="flex h-32 items-center justify-center bg-slate-50">
        {url && !failed ? (
          <img src={url} alt={image.name} loading="lazy" className="h-full w-full object-contain" onError={() => setFailed(true)} />
        ) : (
          <span className="px-2 text-center text-xs text-slate-600">{fallback}</span>
        )}
      </div>
      <figcaption className="break-all px-3 py-2 text-sm">{image.name}</figcaption>
    </figure>
  );
}

export default function WordImagesContent() {
  const { t } = useI18n();
  const [documents, setDocuments] = useState([]);
  const [exportError, setExportError] = useState(false);
  const [inputVersion, setInputVersion] = useState(0);
  const nextId = useRef(0);
  const reading = documents.some((doc) => doc.status === "reading");
  const count = documents.reduce((sum, doc) => sum + doc.images.length, 0);

  async function addFiles(files) {
    const batch = files.map((file) => ({ file, id: nextId.current++ }));
    setExportError(false);
    setDocuments((current) => {
      const used = new Set(current.map((doc) => doc.folder.toLowerCase()));
      return [...current, ...batch.map(({ id, file }) => ({
        id, name: file.name, folder: uniqueName(file.name.replace(/\.docx$/i, ""), used),
        status: "reading", images: [],
      }))];
    });

    for (const { id, file } of batch) {
      let status = "format";
      let images = [];
      if (/\.docx$/i.test(file.name)) {
        try {
          images = extractImages(await file.arrayBuffer());
          status = images.length ? "ready" : "empty";
        } catch {
          status = "invalid";
        }
      }
      setDocuments((current) => current.map((doc) => doc.id === id ? { ...doc, images, status } : doc));
    }
  }

  function removeDocument(id) {
    setDocuments((current) => current.filter((item) => item.id !== id));
    setInputVersion((version) => version + 1);
    setExportError(false);
  }

  function download() {
    setExportError(false);
    try {
      const bytes = createImageZip(documents);
      saveAs(new Blob([bytes], { type: "application/zip" }), "word-images.zip");
    } catch {
      setExportError(true);
    }
  }

  return (
    <section className="space-y-5 text-slate-900">
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <p className="mb-4 text-sm text-slate-600">{t("wordimages_intro")}</p>
        <FileUploadBox key={inputVersion} accept=".docx" multiple onChange={addFiles} title={t("wordimages_select")} />
      </div>
      {documents.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 aria-live="polite" className="text-lg font-semibold">
              {t("wordimages_summary", { files: documents.length, count })}
            </h2>
            <button type="button" disabled={reading || !count} onClick={download}
              className="rounded-lg bg-blue-700 px-5 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-50">
              {t("wordimages_download")}
            </button>
          </div>
          {exportError && <p role="alert" className="text-red-700">{t("wordimages_export_error")}</p>}
          {documents.map((doc) => (
            <article key={doc.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="break-all font-semibold">{doc.name}</h3>
                  {doc.status === "ready" ? (
                    <p className="break-all text-sm text-slate-600">{doc.folder}/ · {t("wordimages_count", { count: doc.images.length })}</p>
                  ) : <p role="status" className="text-sm text-slate-600">{t(`wordimages_${doc.status}`)}</p>}
                </div>
                <button type="button" onClick={() => removeDocument(doc.id)}
                  className="text-sm text-blue-700 hover:underline">{t("wordimages_remove")}</button>
              </div>
              {doc.images.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {doc.images.map((image) => <ImagePreview key={image.name} image={image} fallback={t("wordimages_preview_unavailable")} />)}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
