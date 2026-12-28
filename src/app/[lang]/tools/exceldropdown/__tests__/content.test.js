import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { saveAs } from "file-saver";
import * as XLSX from "xlsx";
import { I18nProvider } from "@/app/i18n/client";
import en from "@/app/dictionaries/en.json";
import zh from "@/app/dictionaries/zh.json";
import ExcelDropdown from "../content";
import { inspectRange, writeDropdown } from "../workbook";

jest.mock("file-saver", () => ({ saveAs: jest.fn() }));

const button = name => screen.getByRole("button", { name });
const click = name => fireEvent.click(button(name));
const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
beforeEach(() => saveAs.mockClear());

function mount(dictionary = en) {
  const { container } = render(
    <I18nProvider initialDictionary={dictionary}>
      <ExcelDropdown />
    </I18nProvider>
  );
  return (bytes, name = "orders.xlsx") => {
    const file = { size: bytes.byteLength, name, arrayBuffer: async () => bytes };
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });
  };
}

function source() {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ["ID", "Status"], [1, "Pending"], [2, "A, B"], [3, "a, b"], [4, "Done"],
  ]), "Orders");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Title"]]), "Other");
  return XLSX.write(book, { type: "array", bookType: "xlsx" });
}

async function download(name) {
  await waitFor(() => expect(saveAs).toHaveBeenCalled());
  const [blob, filename] = saveAs.mock.calls[0];
  expect(filename).toBe(name);
  saveAs.mockClear();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
}

test("Chinese template validates inputs and writes the chosen heading, range and choices without the preview value", async () => {
  mount(zh);
  click(zh.exceldropdown_approval);
  expect(screen.getByLabelText(zh.exceldropdown_header)).toHaveValue("审批结果");
  change(zh.exceldropdown_start, "1");
  expect(screen.getByText(zh.exceldropdown_badRows)).toBeVisible();
  expect(button(zh.exceldropdown_downloadNew)).toBeDisabled();
  change(zh.exceldropdown_start, "2");
  change(zh.exceldropdown_end, "5");
  change(zh.exceldropdown_paste, "通过，退回,通过\n 待审批 ");
  fireEvent.click(screen.getByLabelText(zh.exceldropdown_commas));
  change(zh.exceldropdown_preview, "退回");
  click(zh.exceldropdown_downloadNew);
  const bytes = await download("Excel下拉选项模板.xlsx");
  const { Sheets } = XLSX.read(bytes, { type: "array" });
  expect(Sheets.填写表.B1.v).toBe("审批结果");
  expect(Sheets.填写表.B2).toBeUndefined();
  expect(XLSX.utils.sheet_to_json(Sheets.选项, { header: 1 }).slice(1)).toEqual([["通过"], ["退回"], ["待审批"]]);
  const matches = row => inspectRange(bytes, { sheetName: "填写表", column: "B", start: row, end: row }).conflict;
  expect([1, 2, 5, 6].map(matches)).toEqual([false, true, true, false]);
});

test("reports mismatches, builds choices from scratch and adds validation to a copy", async () => {
  const upload = mount();
  click(en.exceldropdown_existing);
  upload(source());
  await screen.findByText("orders.xlsx");
  expect(screen.getByText("B2:B101")).toBeVisible();
  click(/Download report/);
  const report = XLSX.read(await download("orders-review.xlsx"), { type: "array" }).Sheets["List review"];
  expect([report.B2.v, report.B3.v, report.B4.v]).toEqual(["B3", "B4", "B5"]);
  click(en.exceldropdown_clear);
  expect(button(en.exceldropdown_downloadCopy)).toBeDisabled();
  click(/Include existing values/);
  expect(screen.getByLabelText(en.exceldropdown_paste)).toHaveValue("Pending\nA, B\nDone");
  expect(screen.getByText(en.exceldropdown_ok)).toBeVisible();
  expect(screen.queryByText(/Include existing values/)).toBeNull();
  click(en.exceldropdown_downloadCopy);
  const bytes = await download("orders-dropdown.xlsx");
  expect(inspectRange(bytes, { sheetName: "Orders", column: "B", start: 2, end: 101 }).conflict).toBe(true);
  const { Sheets } = XLSX.read(bytes, { type: "array" });
  expect(Sheets.Orders.B4.v).toBe("a, b");
  expect(Sheets.Options.A3.v).toBe("A, B");
  expect(Sheets.Other.A1.v).toBe("Title");
});

test("requires fresh confirmation after changing the range, and switches sheets, columns and modes safely", async () => {
  const upload = mount();
  click(en.exceldropdown_existing);
  upload(writeDropdown(source(), { sheetName: "Orders", column: "B", start: 2, end: 12, options: ["Done"] }));
  await screen.findByText("orders.xlsx");
  const copy = button(en.exceldropdown_downloadCopy);
  expect(copy).toBeDisabled();
  fireEvent.click(screen.getByLabelText(/This range already/));
  expect(copy).toBeEnabled();
  change(en.exceldropdown_end, "3");
  expect(copy).toBeDisabled();
  change(en.exceldropdown_sheet, "1");
  expect(copy).toBeEnabled();
  change(en.exceldropdown_column, "");
  change(en.exceldropdown_letter, "xfe");
  expect(copy).toBeDisabled();
  change(en.exceldropdown_letter, "aa");
  expect(screen.getByText("AA2:AA101")).toBeVisible();
  click(en.exceldropdown_new);
  expect(screen.getByText("B2:B101")).toBeVisible();
  expect(screen.queryByText("orders.xlsx")).toBeNull();
  click(en.exceldropdown_existing);
  expect(button(en.exceldropdown_downloadCopy)).toBeDisabled();
  click(en.exceldropdown_remove);
  expect(screen.queryByText("orders.xlsx")).toBeNull();
});

test("rejects a corrupt workbook and recovers on the next selection", async () => {
  const upload = mount();
  click(en.exceldropdown_existing);
  upload(new Uint8Array([1, 2, 3]));
  expect(await screen.findByRole("alert")).toHaveTextContent(en.exceldropdown_badFile);
  expect(button(en.exceldropdown_downloadCopy)).toBeDisabled();
  upload(source());
  await screen.findByText("orders.xlsx");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(button(en.exceldropdown_downloadCopy)).toBeEnabled();
});
