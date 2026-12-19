import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { I18nProvider } from "@/app/i18n/client";
import en from "@/app/dictionaries/en.json";
import WordBlankPage from "../content";

test("keeps the size warning while loading valid files in the same batch", async () => {
  render(<I18nProvider initialDictionary={en}><WordBlankPage lang="en" /></I18nProvider>);
  const valid = new File([], "draft.docx");
  valid.arrayBuffer = async () => readFileSync(join(process.cwd(), "public/files/wordblankpage-en.docx"));
  const oversized = new File([], "oversize.docx");
  Object.defineProperty(oversized, "size", { value: 51 * 1024 * 1024 });
  fireEvent.change(document.querySelector('input[type="file"]'), { target: { files: [valid, oversized] } });
  const fix = await screen.findByRole("checkbox");
  expect(screen.getByText(/oversize.docx: .*50MB/)).toBeInTheDocument();
  fireEvent.click(screen.getByText(en.fileUpload_modal_close));
  const download = screen.getByRole("button", { name: en.wordblankpage_download });
  expect(download).toBeDisabled();
  fireEvent.click(fix);
  expect(download).toBeEnabled();
  fireEvent.click(screen.getByText(en.wordblankpage_clear));
  expect(screen.queryByText("draft.docx")).not.toBeInTheDocument();
});
