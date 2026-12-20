import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nProvider } from "@/app/i18n/client";
import en from "@/app/dictionaries/en.json";
import PngToIco from "../content";
import { convertIcon, WEB } from "../logic";

jest.mock("../logic", () => ({ ...jest.requireActual("../logic"), convertIcon: jest.fn() }));

test("failed conversion retains pasted SVG and a corrected retry replaces the failed item", async () => {
  convertIcon.mockRejectedValueOnce(new Error("invalid_svg")).mockResolvedValueOnce({ icon: new Blob(["ico"]), frames: [] });
  render(<I18nProvider initialDictionary={en}><PngToIco /></I18nProvider>);
  fireEvent.click(screen.getByText(en.pngtoico_paste));
  const input = screen.getByRole("textbox");
  const submit = screen.getByText(en.pngtoico_add);
  const partial = '<svg viewBox="0 0 4 4"><rect width="4" height="4"/>';
  fireEvent.change(input, { target: { value: partial } });
  fireEvent.click(submit);
  expect(await screen.findByRole("alert")).toHaveTextContent(en.pngtoico_invalid);
  expect(input).toHaveValue(partial);
  fireEvent.change(input, { target: { value: partial + "</svg>" } });
  fireEvent.click(submit);
  expect(await screen.findByText(en.pngtoico_download)).toBeEnabled();
  expect(input).toHaveValue("");
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a finished conversion does not erase newer edits", async () => {
  convertIcon.mockClear().mockResolvedValueOnce({ icon: new Blob(["ico"]), frames: [] });
  render(<I18nProvider initialDictionary={en}><PngToIco /></I18nProvider>);
  fireEvent.click(screen.getByText(en.pngtoico_paste));
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "<svg><circle r='3'/></svg>" } });
  fireEvent.click(screen.getByText(en.pngtoico_add));
  fireEvent.change(input, { target: { value: "<svg>new draft" } });
  await waitFor(() => expect(screen.getByText(en.pngtoico_download)).toBeEnabled());
  expect(input).toHaveValue("<svg>new draft");
});

test("switching presets removes stale downloads and preserves per-file errors", async () => {
  convertIcon.mockImplementation(async (file) => {
    if (file.name === "bad.png") throw new Error("format");
    return { icon: new Blob(["ico"]), frames: [] };
  });
  render(<I18nProvider initialDictionary={en}><PngToIco /></I18nProvider>);
  const files = [new File([], "test.png"), new File([], "bad.png")];
  fireEvent.change(document.querySelector('input[type="file"]'), { target: { files } });
  expect(await screen.findByText(en.pngtoico_download)).toBeEnabled();
  expect(screen.getByRole("alert")).toHaveTextContent(en.pngtoico_invalid);
  fireEvent.click(screen.getByText(en.pngtoico_web));
  expect(screen.queryByText(en.pngtoico_download)).toBeNull();
  expect(await screen.findByText(en.pngtoico_download)).toBeEnabled();
  expect(convertIcon).toHaveBeenCalledWith(files[0], expect.objectContaining({ sizes: WEB }));
  fireEvent.click(screen.getByText(en.pngtoico_clear));
  expect(screen.queryByRole("article")).toBeNull();
});
