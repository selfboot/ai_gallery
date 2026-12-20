"use client";

import { useI18n } from "@/app/i18n/client";
import WordRepairPanel from "../WordRepairPanel";
import { exportDocuments, inspectDocument } from "./logic";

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
  return <WordRepairPanel lang={lang} tool="wordblankpage" Finding={Finding}
    inspectDocument={inspectDocument} exportDocuments={exportDocuments} />;
}
