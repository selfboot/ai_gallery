import { ChevronLeft, ChevronRight, FileSpreadsheet, FileText, Sheet } from "lucide-react";
import { useI18n } from "@/app/i18n/client";
import { textUnits } from "./sheetLayout";

const formats = [
  ["docx", "Word", FileText, "bg-blue-700 text-white hover:bg-blue-800"],
  ["xlsx", "Excel", FileSpreadsheet, "border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"],
  ["pdf", "PDF", FileText, "border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100"],
];

function Paper({ page }) {
  const { title, meta, subheading, columns, rows, capacity, footer } = page;
  const line = "border border-slate-500 px-[0.4cqw] leading-tight text-center";
  return <div className="mx-auto w-full max-w-[475px] shadow-md [container-type:inline-size]">
    <div className="aspect-[210/297] bg-white px-[5.88cqw] pt-[4cqw] text-center text-slate-900">
      <h3 className="flex h-[5.88cqw] items-center justify-center font-bold leading-tight"
        style={{ fontSize: Math.min(3.5, 86 / textUnits(title)) + "cqw" }}>{title}</h3>
      <p className="h-[4.5cqw] whitespace-pre"
        style={{ fontSize: Math.min(2, 85 / textUnits(meta)) + "cqw" }}>{meta}</p>
      {subheading && <p className="h-[3.2cqw] whitespace-pre text-[1.8cqw] font-semibold">{subheading}</p>}
      <table className="w-full table-fixed border-collapse text-[1.95cqw]">
        <thead><tr className="h-[4.7cqw] bg-slate-100">
          {columns.map(c => <th key={c.key} className={line} style={{ width: c.width + "%" }}>{c.label}</th>)}
        </tr></thead>
        <tbody>{rows.map((row, i) => <tr key={i} style={{ height: 107.56 / capacity + "cqw" }}>
          {row.map((text, j) => <td key={j} className={line + " break-all"}
            style={{ fontSize: textUnits(text) > columns[j].width * 0.4 ? "1.4cqw" : undefined }}>{text}</td>)}
        </tr>)}</tbody>
      </table>
      <p className="mt-[1.6cqw] whitespace-pre text-[1.7cqw]">{footer}</p>
    </div>
  </div>;
}

export default function Preview({ pages, index, onIndex, summary, onDownload, busy, error, done, empty }) {
  const { t } = useI18n();
  const current = Math.min(index, pages.length - 1);
  const page = pages[current];
  const arrow = "rounded-md border border-slate-200 bg-white p-1.5 hover:border-blue-500 disabled:opacity-35";
  return <div className="min-w-0 self-start overflow-hidden rounded-xl border border-slate-200 bg-white">
    <div className="space-y-2.5 p-4 sm:p-5">
      <div className="grid grid-cols-3 gap-2">
        {formats.map(([format, label, Icon, colors]) => <button key={format} type="button"
          disabled={!page || !!busy} onClick={() => onDownload(format, label)}
          className={"flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-1 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45 " + colors}>
          <Icon className="hidden h-4 w-4 sm:block" />{t("signinsheet_download", { format: label })}
        </button>)}
      </div>
      <p className="text-sm leading-5 text-slate-600">{t("signinsheet_downloadHint")}</p>
      {busy && <p className="text-sm text-blue-700" role="status">
        {busy === "reading" ? t("signinsheet_reading") : t("signinsheet_writing", { format: busy })}
      </p>}
      {error && <p className="text-sm text-red-700" role="alert">{t("signinsheet_" + error)}</p>}
      {done && <p className="break-all text-sm text-emerald-800" role="status">{t("signinsheet_downloaded").replace("{{file}}", () => done)}</p>}
    </div>
    <section aria-label={t("signinsheet_preview")} className="border-t border-slate-200 bg-slate-100 p-3 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{t("signinsheet_preview")} · A4</h2>
        {page && <span aria-live="polite" className="text-sm text-slate-600">{summary}</span>}
      </div>
      {pages.length > 1 && <div className="mb-3 flex items-center gap-2">
        <button aria-label={t("signinsheet_previous")} className={arrow} disabled={!current} onClick={() => onIndex(current - 1)}>
          <ChevronLeft size={18} />
        </button>
        <select className="min-w-0 flex-1 truncate rounded-md border border-slate-200 bg-white p-1.5 text-sm"
          aria-label={t("signinsheet_jump")} value={current} onChange={e => onIndex(Number(e.target.value))}>
          {pages.map((item, i) => <option key={i} value={i}>{i + 1} / {pages.length}　{item.subheading || item.title}</option>)}
        </select>
        <button aria-label={t("signinsheet_next")} className={arrow} disabled={current === pages.length - 1}
          onClick={() => onIndex(current + 1)}><ChevronRight size={18} /></button>
      </div>}
      {page ? <Paper page={page} /> : <div className="flex min-h-52 flex-col items-center justify-center gap-4 rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
        <Sheet size={40} className="text-slate-400" />
        {t(empty ? "signinsheet_previewEmpty" : "signinsheet_previewInvalid")}
      </div>}
    </section>
  </div>;
}
