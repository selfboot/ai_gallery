import { fireEvent, render, screen } from "@testing-library/react";
import { saveAs } from "file-saver";
import { I18nProvider } from "@/app/i18n/client";
import en from "@/app/dictionaries/en.json";
import zh from "@/app/dictionaries/zh.json";
import SvgToPdf from "../content";
import { createBatch } from "../batch";
import { bundle } from "../bundle";

jest.mock("../batch", () => ({ createBatch: jest.fn() }));
jest.mock("../bundle", () => ({ bundle: jest.fn() }));
jest.mock("../Preview", () => function Preview({ item }) { return <span>{item.file.name}</span>; });
jest.mock("file-saver", () => ({ saveAs: jest.fn() }));

function mount(dict = en) {
  const { container } = render(<I18nProvider initialDictionary={dict}><SvgToPdf /></I18nProvider>);
  return (...names) => fireEvent.change(container.querySelector('input[accept=".svg"]'), {
    target: { files: names.map(name => new File(["<svg/>"], name)) },
  });
}
const click = text => fireEvent.click(screen.getByRole("button", { name: text }));
const output = { size: [360, 90], bytes: new Uint8Array(3), warnings: [] };
let convert;
beforeEach(() => {
  jest.clearAllMocks();
  convert = jest.fn().mockResolvedValue(output);
  createBatch.mockReturnValue({ convert, stop: jest.fn() });
});

test("converts the pasted example, downloads it and invalidates results when paper or font changes", async () => {
  mount(zh);
  click(zh.svgtopdf_example);
  expect(screen.getByRole("textbox").value).toContain("提交订单 A01");
  click(zh.svgtopdf_start);
  await screen.findByText("已生成 1 / 1 份 PDF");
  click(zh.svgtopdf_download);
  expect(saveAs).toHaveBeenCalledWith(expect.any(Blob), "drawing.pdf");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "a4" } });
  expect(screen.queryByText(zh.svgtopdf_download)).toBeNull();
  click(zh.svgtopdf_start);
  await screen.findByText("已生成 1 / 1 份 PDF");
  expect(createBatch).toHaveBeenLastCalledWith({ paper: "a4", margin: 10, font: null });
  fireEvent.change(screen.getByLabelText(zh.svgtopdf_custom), { target: { files: [new File([], "font.ttf")] } });
  expect(screen.queryByText(zh.svgtopdf_download)).toBeNull();
});

test("separates failed files, bundles only successes and skips them on retry", async () => {
  convert.mockResolvedValueOnce(output).mockRejectedValueOnce(new Error("external"));
  mount()("one.svg", "bad.svg", "one.svg");
  click(en.svgtopdf_start);
  await screen.findByText("PDFs ready · 2 / 3");
  expect(screen.getByRole("alert")).toHaveTextContent(en.svgtopdf_external);
  bundle.mockResolvedValue(new Blob());
  click(en.svgtopdf_zip);
  expect(bundle.mock.calls[0][0].map(i => i.name)).toEqual(["one.pdf", "one (2).pdf"]);
  await screen.findByRole("button", { name: en.svgtopdf_start });
  click(en.svgtopdf_start);
  await screen.findByText("PDFs ready · 3 / 3");
  expect(convert).toHaveBeenCalledTimes(4);
  click("Remove one (2).pdf");
  expect(screen.getByText("PDFs ready · 2 / 2")).toBeInTheDocument();
});

test("enforces the batch limit and stops an unfinished job without enabling downloads", async () => {
  const add = mount();
  add(...Array(31).fill("one.svg"));
  expect(screen.getByRole("alert")).toHaveTextContent(en.svgtopdf_limit);
  add("one.svg");
  convert.mockImplementationOnce(() => new Promise(() => {}));
  click(en.svgtopdf_start);
  click(en.svgtopdf_stop);
  expect(screen.getByText(en.svgtopdf_start)).toBeEnabled();
  expect(screen.queryByText(en.svgtopdf_download)).toBeNull();
});

test("a failed paste stays editable and does not add a broken file on each retry", async () => {
  mount();
  click(en.svgtopdf_code);
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "<svg><path>" } });
  click(en.svgtopdf_start);
  expect(input).toHaveValue("<svg><path>");
  expect(screen.getByRole("alert")).toHaveTextContent(en.svgtopdf_invalid);
  expect(createBatch).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: '<svg viewBox="0 0 40 40"><circle r="5"/></svg>' } });
  click(en.svgtopdf_start);
  await screen.findByText("PDFs ready · 1 / 1");
  expect(convert.mock.calls[0][0].drawing.width).toBe(40);
});

test("a newly queued drawing prevents downloading a stale ZIP or merged file", async () => {
  const add = mount();
  add("first.svg", "second.svg");
  click(en.svgtopdf_start);
  await screen.findByText(en.svgtopdf_zip);
  add("third.svg");
  expect(screen.queryByText(en.svgtopdf_merge)).toBeNull();
  expect(screen.queryByText(en.svgtopdf_zip)).toBeNull();
  click(en.svgtopdf_start);
  await screen.findByText("PDFs ready · 3 / 3");
  expect(screen.getByText(en.svgtopdf_zip)).toBeEnabled();
  expect(convert).toHaveBeenCalledTimes(3);
});
