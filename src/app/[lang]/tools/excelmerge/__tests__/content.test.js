import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { saveAs } from "file-saver";
import * as XLSX from "xlsx";
import { I18nProvider } from "@/app/i18n/client";
import en from "@/app/dictionaries/en.json";
import zh from "@/app/dictionaries/zh.json";
import ExcelMerge from "../content";

jest.mock("file-saver", () => ({ saveAs: jest.fn() }));

function readBlob(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
}
function mount(lang = "en") {
  const { container } = render(
    <I18nProvider initialDictionary={lang === "zh" ? zh : en}>
      <ExcelMerge lang={lang} />
    </I18nProvider>
  );
  return container.querySelector('input[type="file"]');
}

const csv = (name, data) => ({ name, size: data.length, arrayBuffer: async () => new TextEncoder().encode(data).buffer });
const change = (input, value) => fireEvent.change(input, { target: { value } });
const upload = (input, ...files) => fireEvent.change(input, { target: { files } });
const click = text => fireEvent.click(screen.getByText(text));
beforeEach(() => saveAs.mockClear());

test("Chinese demo maps Paid, skips the two flagged rows and exports 5 records plus a verified row report", async () => {
  const input = mount("zh");
  click(zh.excelmerge_example);
  await screen.findByText("月报-C.xlsx");
  const field = await screen.findByRole("combobox", { name: /B 实收/ });
  expect(field).toBeEnabled();
  expect(screen.getByRole("spinbutton")).toHaveValue(3);
  change(field, "金额");
  click("跳过重复表头（1 行）");
  click("跳过疑似合计行（1 行）");
  click(zh.excelmerge_start);
  fireEvent.click(await screen.findByText(zh.excelmerge_download));
  const [blob, name] = saveAs.mock.calls[0];
  expect(name).toBe("merged.xlsx");
  const book = XLSX.read(await readBlob(blob), { type: "array" });
  const rows = XLSX.utils.sheet_to_json(book.Sheets["汇总数据"]);
  expect(rows).toHaveLength(5);
  expect(rows.reduce((n, row) => n + row["金额"], 0)).toBe(395);
  expect(book.Sheets["行数核对"].G3.v).toBe(1);
  upload(input, csv("真实表.csv", "ID,Name\n1,A"));
  await screen.findByText("真实表.csv");
  expect(screen.queryByText("月报-A.xlsx")).toBeNull();
  expect(screen.queryByText(zh.excelmerge_download)).toBeNull();
});

test("mapping conflicts block export, and settings, additions and removal invalidate previous downloads", async () => {
  const input = mount();
  upload(input, csv("one.csv", "ID,Name\n1,Sam"), csv("one.csv", "Name,Key\nJo,2"));
  await screen.findByText("one (2).csv");
  change(screen.getByLabelText(en.excelmerge_choose), "2.1");
  const key = screen.getByRole("combobox", { name: /B Key/ });
  change(key, "Name");
  expect(screen.getByText(en.excelmerge_start)).toBeDisabled();
  expect(key).toHaveAttribute("aria-invalid", "true");
  change(key, "ID");
  click(en.excelmerge_start);
  await screen.findByText(en.excelmerge_download);
  click(en.excelmerge_trace);
  expect(screen.queryByText(en.excelmerge_download)).toBeNull();
  click(en.excelmerge_start);
  await screen.findByText(en.excelmerge_download);
  upload(input, csv("third.csv", "ID,Name\n3,May"));
  await screen.findByText("third.csv");
  expect(screen.queryByText(en.excelmerge_download)).toBeNull();
  fireEvent.click(screen.getByLabelText("Remove one (2).csv"));
  expect(screen.queryByText("one (2).csv")).toBeNull();
  click(en.excelmerge_clear);
  expect(screen.queryByText(en.excelmerge_start)).toBeNull();
});

test("isolates invalid files and queues drops during an ongoing read", async () => {
  const input = mount();
  let finish;
  const first = csv("first.csv", "ID\n001");
  const suspended = new Promise(resolve => { finish = resolve; });
  upload(input, { ...first, arrayBuffer: () => suspended });
  fireEvent.drop(input.parentElement, { dataTransfer: { files: [csv("bad.xlsx", "broken"), csv("next.csv", "ID\n002")] } });
  finish(await first.arrayBuffer());
  await screen.findByText("next.csv");
  expect(screen.getByText(en.excelmerge_invalid)).toBeInTheDocument();
  expect(screen.getByText(en.excelmerge_start)).toBeEnabled();
  change(screen.getByRole("spinbutton"), 9);
  expect(screen.getByText(en.excelmerge_start)).toBeDisabled();
  change(screen.getByRole("spinbutton"), 1);
  expect(screen.getByText(en.excelmerge_start)).toBeEnabled();
  click(en.excelmerge_start);
  await waitFor(() => expect(screen.getByText("Verified export · Row count 2")).toBeInTheDocument());
});

test("a possible title is only skipped when the user chooses the suggested row", async () => {
  const input = mount();
  upload(input, csv("names.csv", "Name\n\nAlice,Paris\nBob,London"));
  const suggestion = await screen.findByRole("button", { name: /Use row 3 as header.*Alice \/ Paris/ });
  expect(screen.getByRole("spinbutton")).toHaveValue(1);
  click(en.excelmerge_start);
  expect(await screen.findByText("Verified export · Row count 2")).toBeInTheDocument();
  fireEvent.click(suggestion);
  expect(screen.queryByText(en.excelmerge_download)).toBeNull();
  expect(screen.getByRole("spinbutton")).toHaveValue(3);
  click(en.excelmerge_start);
  expect(await screen.findByText("Verified export · Row count 1")).toBeInTheDocument();
});

test("wide sheets paginate and keep the full schema when filtering mappings", async () => {
  const input = mount();
  const names = Array.from({ length: 25 }, (_, i) => "Field" + i).join(",");
  upload(input, csv("wide.csv", names + "\n1,2"));
  await screen.findByText("wide.csv");
  expect(screen.getAllByRole("combobox")).toHaveLength(13);
  click(en.excelmerge_next);
  click(en.excelmerge_next);
  expect(screen.getByRole("combobox", { name: /Y Field24/ })).toBeInTheDocument();
  change(screen.getByRole("searchbox"), "Field20");
  expect(screen.getByRole("combobox", { name: /U Field20/ })).toBeInTheDocument();
  expect(screen.getByText(/Data columns \(25\)/)).toBeInTheDocument();
  change(screen.getByRole("spinbutton"), 2);
  expect(screen.getByRole("combobox", { name: /A 1/ })).toBeInTheDocument();
});

test("dropping real files immediately after starting the demo never mixes sample and user rows", async () => {
  const input = mount();
  click(en.excelmerge_example);
  fireEvent.drop(input.parentElement, { dataTransfer: { files: [csv("real.csv", "Name\nAna")] } });
  await screen.findByText("real.csv");
  expect(screen.queryByText("Sales-A.xlsx")).toBeNull();
  click(en.excelmerge_start);
  expect(await screen.findByText("Verified export · Row count 1")).toBeInTheDocument();
});
