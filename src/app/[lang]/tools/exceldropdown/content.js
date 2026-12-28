"use client";

import { useMemo, useState } from "react";
import { ArrowDownToLine, CheckCircle2, FileSpreadsheet, ListPlus, ShieldCheck, X } from "lucide-react";
import { saveAs } from "file-saver";
import { useI18n } from "@/app/i18n/client";
import FileUploadBox from "@/app/components/FileUploadBox";
import { LAST_ROW, MAX_OPTIONS, parseOptions, reviewColumn, validColumn, validRows, validText } from "./logic";
import { inspectRange, writeDropdown } from "./workbook";

const panel = "min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";
const control = "block w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2.5 text-sm font-normal text-slate-900 focus:border-blue-600 focus:outline-blue-600";
const note = "text-sm leading-5 text-slate-600";
const link = "text-sm font-medium text-blue-700 hover:underline disabled:text-slate-400";
const check = "h-4 w-4 shrink-0 accent-blue-700";
const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const errorCodes = ["large", "protected", "unsupported", "merged", "badFile", "conflict"];
const problem = (e, fallback) => errorCodes.includes(e.message) ? e.message : fallback;

function Field({ label, children }) {
  return <label className="block min-w-0 space-y-1.5 text-sm font-medium">
    <span>{label}</span>
    {children}
  </label>;
}

function Preview({ t, options, column, start, title }) {
  const [selection, setSelection] = useState("");
  return <div>
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold">{t("exceldropdown_preview")}</h3>
      <span className="text-xs text-slate-500">{t("exceldropdown_previewOnly")}</span>
    </div>
    <div className="overflow-hidden rounded-lg border border-slate-200 text-sm">
      <div className="grid grid-cols-[3rem_minmax(0,1fr)] divide-x divide-slate-200 bg-slate-100 text-center text-xs font-medium text-slate-600">
        <span /><span className="bg-blue-100 py-1.5 text-blue-800">{column}</span>
      </div>
      {title && start > 1 && <div className="flex border-t border-slate-200">
        <span className="w-12 shrink-0 border-r border-slate-200 bg-slate-50 py-2 text-center text-slate-500">{start - 1}</span>
        <span className="truncate px-3 py-2 font-semibold">{title}</span>
      </div>}
      <div className="flex items-stretch border-t border-slate-200">
        <span className="flex w-12 shrink-0 items-center justify-center bg-slate-50 text-xs text-slate-500">{start}</span>
        <select aria-label={t("exceldropdown_preview")} disabled={!options.length}
          value={options.includes(selection) ? selection : ""} onChange={e => setSelection(e.target.value)}
          className="min-w-0 flex-1 border-2 border-blue-600 bg-blue-50 px-2 py-2.5 font-medium text-blue-900">
          <option value="">{t("exceldropdown_try")}</option>
          {options.map(option => <option key={option} value={option}>{option}</option>)}
        </select>
      </div>
    </div>
  </div>;
}

function Review({ t, review, column, onAdd, onReport, canAdd }) {
  const { issues, checked, unknown, additions } = review;
  return <div className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">{t("exceldropdown_review", { count: checked })}</h3>
      {canAdd && <button className={link + " inline-flex items-center gap-1"} onClick={onAdd}>
        <ListPlus size={16} />{t("exceldropdown_add", { count: additions.length })}
      </button>}
    </div>
    {additions.length > 0 && !canAdd && <p className={note}>{t("exceldropdown_cannotAdd")}</p>}
    {!issues.length ? <div className="flex items-center gap-2 text-emerald-800">
      <CheckCircle2 size={16} />{t(checked ? "exceldropdown_ok" : "exceldropdown_noData")}
    </div> : <>
      <p className="leading-5 text-amber-900">
        {t("exceldropdown_invalid", { count: issues.length - unknown })}
        {unknown > 0 && " " + t("exceldropdown_unknown", { count: unknown })}
      </p>
      <ul className="max-h-36 divide-y divide-amber-100 overflow-auto rounded-md bg-amber-50 px-3">
        {issues.slice(0, 50).map(({ row, value, unknown }) => <li key={row} className="flex gap-3 py-1.5">
          <span className="font-mono text-amber-900">{column}{row}</span>
          <span className="whitespace-pre-wrap break-all">{unknown ? t("exceldropdown_noCache") : JSON.stringify(value)}</span>
        </li>)}
      </ul>
      <div className="flex flex-wrap justify-between gap-2">
        <p className={note}>{t("exceldropdown_keep")}</p>
        <button className={link} onClick={onReport}>{t("exceldropdown_report", { count: issues.length })}</button>
      </div>
    </>}
  </div>;
}

function suggestRange(sheet, header) {
  const match = sheet.labels.find(label => label.title.trim().toLowerCase() === header.trim().toLowerCase());
  const start = Math.min(sheet.header + 1, LAST_ROW);
  return { column: match?.column || sheet.labels[0]?.column || "A", start, end: Math.max(sheet.lastRow, Math.min(start + 99, LAST_ROW)) };
}

const newRange = { column: "B", start: 2, end: 101 };

export default function ExcelDropdown() {
  const { t } = useI18n();
  const [template, setTemplate] = useState(true);
  const [source, setSource] = useState(null);
  const [target, setTarget] = useState(newRange);
  const [replace, setReplace] = useState(false);
  const [text, setText] = useState(t("exceldropdown_statusItems"));
  const [header, setHeader] = useState(t("exceldropdown_status"));
  const [commas, setCommas] = useState(false);
  const [strict, setStrict] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState("");
  const { column } = target;
  const start = Number(target.start);
  const end = Number(target.end);
  const sheet = template ? null : source?.sheets[target.index];
  const sheetName = sheet?.name || t("exceldropdown_sheetName");
  const { options, duplicates, error: listError } = useMemo(() => parseOptions(text, commas), [text, commas]);
  const rangeError = !validColumn(column) ? "badColumn" : !validRows(start, end, template) ? "badRows" : "";
  const range = !rangeError && (start === end ? column + start : column + start + ":" + column + end);
  const status = useMemo(() => {
    if (!sheet || rangeError) return {};
    try {
      return inspectRange(source.bytes, { sheetName, column, start, end });
    } catch (e) {
      return { error: problem(e, "badFile") };
    }
  }, [sheet, source, rangeError, sheetName, column, start, end]);
  const review = useMemo(() => reviewColumn(sheet?.columns.get(column), start, end, options),
    [sheet, column, start, end, options]);
  const { additions } = review;
  const canAdd = additions.length > 0 && options.length + additions.length <= MAX_OPTIONS && additions.every(validText);
  const targetError = rangeError || (template && !validText(header) ? "badHeader" : status.error);
  const ready = (template || sheet) && !targetError && !listError && (!status.conflict || replace);
  // On narrow screens, choose the workbook and range before editing the list.
  const rangeFirst = " order-first lg:order-none";
  const label = sheet?.columns.get(column)?.find(cell => cell.row === start - 1)?.value;

  function resetFeedback() {
    setError("");
    setDone("");
  }

  function changeRange(next) {
    setReplace(false);
    setTarget(next);
    resetFeedback();
  }

  function preset(id) {
    setText(t("exceldropdown_" + id + "Items"));
    setCommas(false);
    if (template) setHeader(t("exceldropdown_" + id));
    resetFeedback();
  }

  async function load(file) {
    if (busy) return;
    resetFeedback();
    if (!/\.xlsx$/i.test(file.name)) return setError("badFile");
    setBusy("reading");
    try {
      const { readWorkbook } = await import("./files");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const sheets = readWorkbook(bytes);
      setSource({ bytes, sheets, name: file.name });
      changeRange({ index: 0, ...suggestRange(sheets[0], header) });
    } catch (e) {
      setError(problem(e, "badFile"));
    } finally {
      setBusy("");
    }
  }

  async function download(report = false) {
    if (busy || (!report && !ready)) return;
    resetFeedback();
    setBusy("writing");
    try {
      const base = sheet ? source.name.replace(/\.xlsx$/i, "") : t("exceldropdown_fileName");
      let bytes;
      if (report) {
        const { issueReport } = await import("./files");
        bytes = issueReport(sheetName, column, review.issues, {
          title: t("exceldropdown_reviewTitle"), unknown: t("exceldropdown_noCache"), invalid: t("exceldropdown_outside"),
          header: ["sheet", "cell", "value", "reason"].map(key => t("exceldropdown_" + key)),
        });
      } else {
        let input = source?.bytes;
        if (template) {
          const { createTemplate } = await import("./createTemplate");
          input = await createTemplate(sheetName, [t("exceldropdown_item"), header.trim(), t("exceldropdown_notes")], column);
        }
        bytes = writeDropdown(input, {
          sheetName, column, start, end, options, listName: t("exceldropdown_listName"), replace, strict,
        });
      }
      const filename = base + (report ? "-review" : sheet ? "-dropdown" : "") + ".xlsx";
      saveAs(new Blob([bytes], { type: mime }), filename);
      setDone(filename);
    } catch (e) {
      setError(problem(e, "failed"));
    } finally {
      setBusy("");
    }
  }

  return <section id="tool" className="scroll-mt-20 space-y-4 text-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="leading-6 text-slate-700">{t("exceldropdown_intro")}</p>
      <a className={link} href="#guide">{t("exceldropdown_guide")}</a>
    </div>
    <fieldset disabled={!!busy} className="min-w-0 space-y-4" onChange={e => { if (e.target.type !== "file") resetFeedback(); }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-100 p-1">
          {[true, false].map(mode => <button key={String(mode)} aria-pressed={template === mode}
            className={"rounded-md px-3 py-2 text-sm font-semibold sm:px-5 " + (template === mode
              ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-blue-700")}
            onClick={() => {
              if (template === mode) return;
              setTemplate(mode);
              changeRange(mode ? newRange : { index: 0, ...(source ? suggestRange(source.sheets[0], header) : newRange) });
            }}>
            {t(mode ? "exceldropdown_new" : "exceldropdown_existing")}
          </button>)}
        </div>
        <span className={note + " inline-flex items-center gap-1.5"}><ShieldCheck size={17} className="text-emerald-700" />
          {t("exceldropdown_local")}
        </span>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <div className={panel + " space-y-4" + (sheet ? " lg:row-span-2" : "")}>
          <h2 className="font-semibold">{t("exceldropdown_list")}</h2>
          <div className="flex flex-wrap gap-2">
            {["status", "priority", "approval", "yesNo"].map(id => <button key={id}
              onClick={() => preset(id)} aria-pressed={text === t("exceldropdown_" + id + "Items")}
              className="rounded-full border border-slate-200 px-3 py-1.5 text-sm hover:border-blue-400 aria-pressed:border-blue-300 aria-pressed:bg-blue-50 aria-pressed:text-blue-800">
              {t("exceldropdown_" + id)}
            </button>)}
          </div>
          <div className="space-y-2">
            <Field label={t("exceldropdown_paste")}>
              <textarea className={control + " min-h-36 resize-y leading-6"} spellCheck={false}
                rows={6} value={text} onChange={e => setText(e.target.value)} />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={note} aria-live="polite">
                {t("exceldropdown_total", { count: options.length })}
                {duplicates > 0 && " · " + t("exceldropdown_duplicates", { count: duplicates })}
              </span>
              <button className={link} onClick={() => { setText(""); resetFeedback(); }}>{t("exceldropdown_clear")}</button>
            </div>
            {listError && <p className="text-sm text-red-700" role="alert">{t("exceldropdown_" + listError)}</p>}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className={check} checked={commas} onChange={e => setCommas(e.target.checked)} />
            {t("exceldropdown_commas")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className={check} checked={strict} onChange={e => setStrict(e.target.checked)} />
            {t("exceldropdown_strict")}
          </label>
          <p className={note}>{t("exceldropdown_hint")}</p>
        </div>
        <div className={sheet ? "contents" : panel + " space-y-4" + (template ? "" : rangeFirst)}>
          <div className={sheet ? panel + " space-y-4" + rangeFirst : "space-y-4"}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">{t("exceldropdown_target")}</h2>
              {range && (template || sheet) && <span className="rounded bg-blue-50 px-2 py-1 font-mono text-sm font-semibold text-blue-800">{range}</span>}
            </div>
            {!template && !source && <FileUploadBox accept=".xlsx" maxSize={20} showFileNames={false}
              title={t("exceldropdown_upload")} onChange={load} />}
            {template && <Field label={t("exceldropdown_header")}>
              <input className={control} value={header} onChange={e => setHeader(e.target.value)} />
            </Field>}
            {sheet && <>
              <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                <FileSpreadsheet size={18} className="shrink-0 text-emerald-700" />
                <span className="min-w-0 flex-1 break-all">{source.name}</span>
                <button className="p-1" aria-label={t("exceldropdown_remove")} onClick={() => {
                  setSource(null);
                  changeRange(newRange);
                }}><X size={18} /></button>
              </div>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <Field label={t("exceldropdown_sheet")}>
                  <select className={control} value={target.index} onChange={e => {
                    const index = Number(e.target.value);
                    changeRange({ index, ...suggestRange(source.sheets[index], header) });
                  }}>
                    {source.sheets.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}
                  </select>
                </Field>
                <Field label={t("exceldropdown_column")}>
                  <select className={control} value={target.custom || !sheet.labels.length ? "" : column}
                    onChange={e => changeRange({ ...target, custom: !e.target.value, column: e.target.value })}>
                    {sheet.labels.map(item => <option key={item.column} value={item.column}>
                      {item.column}{item.title && " · " + item.title}
                    </option>)}
                    <option value="">{t("exceldropdown_custom")}</option>
                  </select>
                </Field>
              </div>
              {(target.custom || !sheet.labels.length) && <Field label={t("exceldropdown_letter")}>
                <input className={control} maxLength={3} value={column}
                  onChange={e => changeRange({ ...target, column: e.target.value.trim().toUpperCase() })} />
              </Field>}
            </>}
            {(template || sheet) && <>
              <div className="grid grid-cols-2 gap-3">
                {["start", "end"].map(key => <Field key={key} label={t("exceldropdown_" + key)}>
                  <input className={control} type="number" min={template ? 2 : 1} max={LAST_ROW}
                    value={target[key]} onChange={e => changeRange({ ...target, [key]: e.target.value })} />
                </Field>)}
              </div>
              {targetError && <p className="text-sm text-red-700" role="alert">{t("exceldropdown_" + targetError)}</p>}
            </>}
          </div>
          <div className={sheet ? panel + " space-y-4" : "space-y-4"}>
            {(template || sheet) && <>
              {range && <Preview t={t} options={listError ? [] : options} column={column} start={start}
                title={template ? (start === 2 ? header : "") : label} />}
              {template && <p className={note}>{t("exceldropdown_templateHint")}</p>}
              {sheet && range && (!listError || listError === "empty") && <Review t={t} review={review} column={column} canAdd={canAdd}
                onAdd={() => {
                  setText([...options, ...additions].join("\n"));
                  setCommas(false);
                  resetFeedback();
                }} onReport={() => download(true)} />}
              {status.conflict && <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                <input type="checkbox" className={check + " mt-0.5"} checked={replace} onChange={e => setReplace(e.target.checked)} />
                {t("exceldropdown_replace", { range })}
              </label>}
            </>}
            <button disabled={!ready} onClick={() => download()}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600">
              <ArrowDownToLine size={19} />{t(template ? "exceldropdown_downloadNew" : "exceldropdown_downloadCopy")}
            </button>
            {busy && <p className={note} role="status">{t("exceldropdown_" + busy)}</p>}
            {error && <p className="text-sm text-red-700" role="alert">{t("exceldropdown_" + error)}</p>}
            {done && <p className="break-all text-sm text-emerald-800" role="status">{t("exceldropdown_done")} {done}</p>}
          </div>
        </div>
      </div>
    </fieldset>
  </section>;
}
