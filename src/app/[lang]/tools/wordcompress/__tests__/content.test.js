import { readFileSync } from "node:fs";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { saveAs } from "file-saver";
import { I18nProvider } from "@/app/i18n/client";
import en from "@/app/dictionaries/en.json";
import zh from "@/app/dictionaries/zh.json";
import WordCompress from "../content";

jest.mock("file-saver", () => ({ saveAs: jest.fn() }));

const sample = readFileSync("public/files/wordcompress-demo.docx");
const file = (name, bytes = sample) => ({ name, size: bytes.length, arrayBuffer: async () => bytes });
function mount(dictionary, ...files) {
  const { container } = render(<I18nProvider initialDictionary={dictionary}><WordCompress /></I18nProvider>);
  fireEvent.change(container.querySelector('input[type="file"]'), { target: { files } });
  return container.querySelector('input[type="file"]').parentElement;
}

test("handles a mixed batch, downloads completed documents and clears stale ZIP results", async () => {
  mount(en, file("a.docx"), file("a.docx"), file("bad.docx", [0]), file("old.doc"));
  await screen.findByText(en.wordcompress_format);
  expect(screen.getByText(en.wordcompress_invalid)).toBeInTheDocument();
  expect(screen.getByText(en.wordcompress_sample)).toHaveAttribute("href", "/files/wordcompress-demo.docx");
  fireEvent.click(screen.getByText("1 MB"));
  fireEvent.click(screen.getByText(en.wordcompress_start));
  fireEvent.click(await screen.findByText("Download ZIP (2 files)"));
  expect(screen.getAllByText(en.wordcompress_met)).toHaveLength(2);
  await waitFor(() => expect(saveAs).toHaveBeenCalledWith(expect.any(Blob), "word-compressed.zip"));
  fireEvent.click(screen.getByText("2 MB"));
  expect(screen.queryByText(/Download ZIP/)).toBeNull();
  fireEvent.click(screen.getByText(en.wordcompress_clear));
  expect(screen.getByText(en.wordcompress_start)).toBeDisabled();
});

test("queues a drop while compressing and prevents a stale ZIP after another addition", async () => {
  const zone = mount(zh, file("报告.docx"));
  await screen.findByText("报告.docx");
  fireEvent.click(screen.getByText("1 MB"));
  const start = screen.getByText(zh.wordcompress_start);
  fireEvent.click(start);
  expect(start).toBeDisabled();
  fireEvent.drop(zone, { dataTransfer: { files: [file("报告.docx")] } });
  expect(screen.getByText(/等待加入 1 份/)).toBeInTheDocument();
  const zip = await screen.findByText("打包下载 ZIP（2 份）");
  expect(zip).toBeEnabled();
  expect(screen.getAllByText(zh.wordcompress_already)).toHaveLength(2);
  fireEvent.drop(zone, { dataTransfer: { files: [file("追加.docx")] } });
  await screen.findByText("追加.docx");
  expect(zip).toBeDisabled();
  fireEvent.click(start);
  expect(await screen.findByText("打包下载 ZIP（3 份）")).toBeEnabled();
  expect(screen.getAllByText(zh.wordcompress_already)).toHaveLength(3);
});

test("validates Chinese custom targets and clears the previous result on a unit change", async () => {
  const original = file("合同.docx");
  mount(zh, original);
  await screen.findByText("合同.docx");
  const start = screen.getByText("开始压缩");
  const size = screen.getByRole("spinbutton");
  fireEvent.change(size, { target: { value: "-1" } });
  expect(start).toBeDisabled();
  expect(screen.getByText(zh.wordcompress_invalid_size)).toBeInTheDocument();
  fireEvent.change(size, { target: { value: "0.5" } });
  fireEvent.click(start);
  fireEvent.click(await screen.findByText(zh.wordcompress_original));
  expect(saveAs).toHaveBeenCalledWith(original, "合同-compressed.docx");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "KB" } });
  expect(screen.queryByText(zh.wordcompress_original)).toBeNull();
  fireEvent.click(screen.getByLabelText(zh.wordcompress_remove + " 合同.docx"));
  expect(start).toBeDisabled();
});
