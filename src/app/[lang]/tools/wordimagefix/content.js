"use client";

import { useEffect, useRef } from "react";
import { useI18n } from "@/app/i18n/client";
import WordRepairPanel from "../WordRepairPanel";
import { exportDocuments, inspectDocument } from "./logic";

function Finding({ item, checked, onToggle }) {
  const { t } = useI18n();
  const Row = item.editable ? "label" : "div";
  const image = useRef(null);
  useEffect(() => {
    if (!item.thumbnail) return;
    const src = URL.createObjectURL(item.thumbnail);
    image.current.src = src;
    return () => URL.revokeObjectURL(src);
  }, [item.thumbnail]);

  return (
    <Row className={`flex items-center gap-3 p-4 sm:gap-5 ${!item.editable ? "bg-amber-50" : checked ? "cursor-pointer bg-blue-50" : "cursor-pointer hover:bg-slate-50"}`}>
      {item.editable ? (
        <input type="checkbox" checked={checked} onChange={onToggle} className="h-4 w-4 shrink-0 accent-blue-700" />
      ) : <span className="text-amber-800" aria-hidden="true">ⓘ</span>}
      {/* Local DOCX blobs cannot go through the Next.js image optimizer. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {item.thumbnail && <img ref={image} alt="" loading="lazy" className="h-16 w-16 rounded-md border bg-white object-contain sm:h-24 sm:w-28" />}
      <span className="min-w-0 text-sm leading-6">
        <strong className="block text-base">{t(`wordimagefix_${item.kind}`, { size: +item.size.toFixed(2) })}</strong>
        <span className="block text-slate-600">{t("wordimagefix_location", {
          number: item.index + 1, count: item.count, height: +item.height.toFixed(2),
        })}</span>
        <span className="block text-blue-800">{t(`wordimagefix_action_${item.kind}`)}</span>
      </span>
    </Row>
  );
}

export default function WordImageFix({ lang }) {
  const { t } = useI18n();
  return (
    <WordRepairPanel lang={lang} tool="wordimagefix" Finding={Finding}
      inspectDocument={inspectDocument} exportDocuments={exportDocuments}>
      <details className="mb-4 rounded-lg bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-950">
        <summary className="cursor-pointer font-medium">{t("wordimagefix_quick")}</summary>
        <p className="mt-2">{t("wordimagefix_steps")}</p>
      </details>
    </WordRepairPanel>
  );
}
