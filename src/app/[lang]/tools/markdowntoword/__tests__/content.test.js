import { readFileSync } from "node:fs";
import { TextDecoder } from "node:util";
import { fireEvent, render, screen } from "@testing-library/react";
import { saveAs } from "file-saver";
import { I18nProvider } from "@/app/i18n/client";
import en from "@/app/dictionaries/en.json";
import zh from "@/app/dictionaries/zh.json";
import MarkdownToWord from "../content";

jest.mock("file-saver", () => ({ saveAs: jest.fn() }));
// The real ESM parser and DOCX parts are exercised in logic.test.js.
jest.mock("../parser.mjs", () => ({
  parseMarkdown: text => ({ type: "root", children: [{ type: "paragraph", children: [{ type: "text", value: text }] }] }),
}));

function mount(lang = "en") {
  return render(
    <I18nProvider initialDictionary={lang === "zh" ? zh : en}>
      <MarkdownToWord lang={lang} />
    </I18nProvider>
  );
}

function upload(input, ...files) {
  fireEvent.change(input, { target: { files: files.map(([name, bytes]) => ({ name, size: bytes.length, arrayBuffer: async () => bytes })) } });
}

beforeEach(() => saveAs.mockClear());

test.each(["en", "zh"])("shows localized example downloads before input on the %s page", lang => {
  const { container } = mount(lang);
  const samples = Array.from(container.querySelectorAll("#examples a[download]"));
  expect(samples.map(link => link.getAttribute("href"))).toEqual(
    [".md", ".docx", "-template.docx"].map(suffix => "/files/markdowntoword-" + lang + suffix)
  );
  for (const link of samples) expect(link).toHaveAccessibleName(/\.(md|docx)/);
});

test("clears stale results after editing the Chinese example and disables blank input", async () => {
  mount("zh");
  const convert = screen.getByText("转换为 Word");
  expect(convert).toBeDisabled();
  fireEvent.click(screen.getByText("载入示例"));
  fireEvent.click(convert);
  fireEvent.click(await screen.findByText("下载 DOCX"));
  expect(saveAs).toHaveBeenCalledWith(expect.any(Blob), "文档.docx");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "  " } });
  expect(screen.queryByText("下载 DOCX")).toBeNull();
  expect(convert).toBeDisabled();
});

test("keeps the last usable DOCX on invalid input and resets custom mapping", async () => {
  mount();
  const input = screen.getByLabelText(en.markdowntoword_upload);
  upload(input, ["company.docx", readFileSync("public/files/wordformat-company-template.docx")]);
  await screen.findByText("company.docx");
  fireEvent.click(screen.getByText(en.markdowntoword_map));
  const heading = screen.getByLabelText("Heading 1");
  fireEvent.change(heading, { target: { value: "Title" } });
  upload(input, ["invalid.docx", new Uint8Array([1])]);
  expect(await screen.findByRole("alert")).toHaveTextContent(en.markdowntoword_bad_template);
  expect(heading).toHaveValue("Title");
  fireEvent.click(screen.getByText("Reset to default"));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByText("company.docx")).toBeNull();
  expect(screen.getByText(en.markdowntoword_default)).toBeVisible();
});

test("batch mode skips malformed UTF-8, downloads successful files and clears results on removal", async () => {
  const original = global.TextDecoder;
  global.TextDecoder = TextDecoder;
  try {
    const { container } = mount();
    fireEvent.click(screen.getByText("Batch files"));
    upload(container.querySelector('input[accept^=".md"]'), ["valid.md", Buffer.from("Valid")], ["invalid.txt", new Uint8Array([255])]);
    fireEvent.click(await screen.findByText("Convert 2 files"));
    expect(await screen.findByRole("status")).toHaveTextContent("Word documents ready: 1 / 2");
    expect(screen.getAllByText("Download DOCX")).toHaveLength(1);
    fireEvent.click(screen.getByText("Download ZIP"));
    expect(saveAs).toHaveBeenCalledWith(expect.any(Blob), "markdown-word.zip");
    fireEvent.click(screen.getByLabelText("Remove valid.md"));
    expect(screen.queryByText("Download ZIP")).toBeNull();
    expect(screen.getByText("Convert to Word")).toBeDisabled();
  } finally {
    global.TextDecoder = original;
  }
});
