import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as XLSX from "xlsx";
import { I18nProvider } from "@/app/i18n/client";
import en from "@/app/dictionaries/en.json";
import zh from "@/app/dictionaries/zh.json";
import SignInSheet from "../content";
import { downloadPages } from "../downloads";

jest.mock("../downloads", () => ({ downloadPages: jest.fn() }));

const button = name => screen.getByRole("button", { name });
const click = name => fireEvent.click(button(name));
const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const table = () => screen.getByRole("table");
beforeEach(() => downloadPages.mockReset());

function mount(dictionary = en) {
  const { container } = render(
    <I18nProvider initialDictionary={dictionary}><SignInSheet /></I18nProvider>
  );
  return bytes => {
    const file = { name: "名单.xlsx", size: bytes.byteLength, arrayBuffer: async () => bytes };
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });
  };
}

test("edits a blank event, validates row count and downloads all pages from the last preview", async () => {
  mount();
  click(/^Event/);
  expect(table()).toHaveTextContent("Arrival time");
  change("Sheet title", "Open day");
  change("Rows per page", "12");
  change("Blank rows", "201");
  expect(button("Download PDF")).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent(en.signinsheet_badRows);
  change("Blank rows", "13");
  click("Next page");
  expect(table().rows).toHaveLength(2);
  expect(table().rows[1].cells[0]).toHaveTextContent("13");
  downloadPages.mockResolvedValue("Open day.pdf");
  click("Download PDF");
  expect(await screen.findByText("Created Open day.pdf")).toBeInTheDocument();
  const [pages, format] = downloadPages.mock.calls[0];
  expect(format).toBe("pdf");
  expect(pages.map(p => p.title)).toEqual(["Open day", "Open day"]);
  expect(pages.map(p => p.rows.length)).toEqual([12, 1]);
});

test("only removes exact repeats on request, keeping namesakes and other sessions", () => {
  mount(zh);
  click("按名单预填");
  expect(button("下载 Word")).toBeDisabled();
  click("试用示例名单");
  expect(screen.getByText("5 人次 · 2 组 · 共 2 页")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText(zh.signinsheet_dedup));
  expect(table().rows).toHaveLength(4);
  expect(table()).toHaveTextContent("002");
  click("下一页");
  expect(table()).toHaveTextContent("001");
  change("分表方式", "department");
  expect(table()).toHaveTextContent("上午");
  expect(table()).toHaveTextContent("下午");
  change("分表方式", "none");
  change("每组预留空行", "2");
  expect(table().rows).toHaveLength(7);
  expect(table().rows[5].cells[1].textContent).toBe("");
});

test("preserves manual mapping during corrections but requires a fresh decision on missing names", () => {
  mount();
  click("Use a roster");
  const input = "Dept,Person,Session\nLab,Ada,AM\nSales,,PM";
  change("Paste your roster", input);
  expect(button("Download Excel")).toBeDisabled();
  change("Name", "1");
  change("Group by", "department");
  fireEvent.click(screen.getByLabelText(/Skip 1/));
  expect(table()).toHaveTextContent("Ada");
  change("Paste your roster", input.replace("Ada", "Eve"));
  expect(button("Download Excel")).toBeDisabled();
  expect(screen.getByLabelText("Group by")).toHaveValue("department");
  change("Paste your roster", input.replace("Sales,,", "Sales,Bob,"));
  expect(button("Download Excel")).toBeEnabled();
  click("Next page");
  expect(table()).toHaveTextContent("Bob");
  change("ID", "1");
  expect(screen.getByRole("alert")).toHaveTextContent(en.signinsheet_matchError);
});

test("reads leading blanks and formatted IDs, blocking formula errors only in mapped columns", async () => {
  const upload = mount();
  click("Use a roster");
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    [], ["ID", "Name", "Other"], [{ t: "n", v: 7, z: "000" }, "Ada", { t: "e", v: 7 }],
  ]), "Good");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ["Name"], ["Alex"], [{ t: "s", f: '"Test"' }],
  ]), "Recalculate");
  upload(XLSX.write(book, { type: "array", bookType: "xlsx" }));
  await screen.findByLabelText("Worksheet");
  expect(table()).toHaveTextContent("007");
  expect(table().rows).toHaveLength(2);
  change("Worksheet", "1");
  expect(screen.getByRole("alert")).toHaveTextContent("Row 3");
  expect(button("Download Word")).toBeDisabled();
  change("Worksheet", "0");
  expect(button("Download Word")).toBeEnabled();
  click("Remove workbook");
  expect(button("Download Word")).toBeDisabled();
});

test("a failed file import cannot inadvertently export the old list", async () => {
  const upload = mount();
  click("Use a roster");
  change("Paste your roster", "Amy");
  upload(new Uint8Array(3));
  expect(await screen.findByRole("alert")).toHaveTextContent(en.signinsheet_badFile);
  expect(button("Download Word")).toBeDisabled();
  click(en.signinsheet_keepPaste);
  expect(table()).toHaveTextContent("Amy");
  downloadPages.mockRejectedValue(new Error("missingGlyph"));
  click("Download PDF");
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(en.signinsheet_missingGlyph));
  expect(button("Download Excel")).toBeEnabled();
});
