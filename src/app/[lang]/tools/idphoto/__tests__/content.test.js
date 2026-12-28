import { Blob as BinaryBlob } from "node:buffer";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { saveAs } from "file-saver";
import PizZip from "pizzip";
import { I18nProvider } from "@/app/i18n/client";
import en from "@/app/dictionaries/en.json";
import zh from "@/app/dictionaries/zh.json";
import IdPhoto from "../content";
import { hasPlainBackdrop, readPhoto } from "../logic";
import { removePhotoBackground, removeSolidBackground } from "../matting";
import { exportPhoto } from "../export";

jest.mock("file-saver", () => ({ saveAs: jest.fn() }));
jest.mock("../logic", () => ({ ...jest.requireActual("../logic"), readPhoto: jest.fn(), hasPlainBackdrop: jest.fn() }));
jest.mock("../matting", () => ({ removePhotoBackground: jest.fn(), removeSolidBackground: jest.fn() }));
jest.mock("../export", () => ({ exportPhoto: jest.fn() }));

function photo(width = 480, height = 640) {
  return Object.assign(document.createElement("canvas"), { width, height, naturalWidth: width, naturalHeight: height });
}

function jpeg({ width, height }, { dpi, maxKB }) {
  const blob = new BinaryBlob([`${width}x${height}`.padEnd(2048)], { type: "image/jpeg" });
  const status = maxKB && blob.size > maxKB * 1024 ? "large" : "ok";
  return { width, height, dpi, bytes: blob.size, format: "JPEG", status, blob };
}

function readZip(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  }).then(buffer => new PizZip(buffer));
}

const { createObjectURL, revokeObjectURL } = URL;
beforeEach(() => {
  jest.useFakeTimers();
  URL.createObjectURL = jest.fn(() => "blob:preview");
  URL.revokeObjectURL = jest.fn();
  readPhoto.mockResolvedValue(photo());
  hasPlainBackdrop.mockReturnValue(false);
  removeSolidBackground.mockImplementation(() => photo());
  removePhotoBackground.mockResolvedValue(photo());
  exportPhoto.mockImplementation(async (...args) => jpeg(...args));
});

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
  Object.assign(URL, { createObjectURL, revokeObjectURL });
});

async function mount(dictionary = en) {
  render(<I18nProvider initialDictionary={dictionary}><IdPhoto /></I18nProvider>);
  await screen.findByText(dictionary.idphoto_ok);
}

const button = name => screen.getByRole("button", { name });
const click = name => fireEvent.click(button(name));
const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const upload = (label, name) => fireEvent.change(screen.getByLabelText(label), { target: { files: [new File([], name)] } });

test("switching and removing versions preserves each crop and never reuses a removed JPG", async () => {
  await mount();
  click(en.idphoto_add);
  click(en.idphoto_red);
  change(en.idphoto_size, "one");
  expect(button(en.idphoto_download)).toBeDisabled();
  await screen.findByText(en.idphoto_ok);
  click(/^Version 1/);
  expect(button(en.idphoto_blue)).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByLabelText(en.idphoto_size)).toHaveValue("original");
  expect(button(en.idphoto_download)).toBeEnabled();
  click(/^Version 2/);
  expect(button(en.idphoto_red)).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByLabelText(en.idphoto_size)).toHaveValue("one");
  click(en.idphoto_download);
  expect(saveAs).toHaveBeenCalledWith(expect.anything(), "id-2-d9001b-295x413.jpg");
  click(en.idphoto_remove);
  expect(screen.queryByText(en.idphoto_zip)).not.toBeInTheDocument();
  click(en.idphoto_add);
  expect(button(en.idphoto_download)).toBeDisabled();
  await screen.findByText(en.idphoto_ok);
  click(en.idphoto_download);
  expect(saveAs).toHaveBeenLastCalledWith(expect.anything(), "id-2-438edb-480x640.jpg");
});

test("a late JPG cannot replace newer settings, and invalid KB ranges prevent downloads", async () => {
  await mount();
  let finish;
  exportPhoto.mockImplementationOnce((canvas, options) => new Promise(resolve => {
    finish = () => resolve(jpeg(canvas, options));
  }));
  change(en.idphoto_size, "one");
  expect(button(en.idphoto_download)).toBeDisabled();
  await waitFor(() => expect(finish).toBeDefined());
  change(en.idphoto_dpi, "600");
  await act(async () => finish());
  expect(button(en.idphoto_download)).toBeDisabled();
  await screen.findByText(en.idphoto_ok);
  click(en.idphoto_download);
  expect(saveAs).toHaveBeenCalledWith(expect.anything(), "id-1-438edb-591x827.jpg");

  change(en.idphoto_minKB, "12");
  change(en.idphoto_maxKB, "8");
  expect(screen.getByRole("alert")).toHaveTextContent(en.idphoto_invalidKB);
  expect(button(en.idphoto_download)).toBeDisabled();
  change(en.idphoto_minKB, "1");
  await screen.findByText(en.idphoto_ok);
  expect(exportPhoto).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ minKB: 1, maxKB: 8 }));
});

test("AI failure invalidates only recolored versions and retry restores the result", async () => {
  await mount(zh);
  click(zh.idphoto_keep);
  await screen.findByText(zh.idphoto_ok);
  click(zh.idphoto_add);
  click(zh.idphoto_white);
  await screen.findByText(zh.idphoto_ok);
  removePhotoBackground.mockRejectedValueOnce(new Error("offline"));
  click(zh.idphoto_ai);
  expect(button(zh.idphoto_download)).toBeDisabled();
  expect(await screen.findByRole("alert")).toHaveTextContent(zh.idphoto_aiError);
  expect(button(zh.idphoto_zip)).toBeEnabled();
  click(zh.idphoto_retry);
  await screen.findByText(zh.idphoto_ok);
  expect(removePhotoBackground).toHaveBeenCalledTimes(2);
  expect(button(zh.idphoto_download)).toBeEnabled();
});

test("a tolerance change invalidates every recolored JPG even when the mask canvas is reused", async () => {
  await mount();
  hasPlainBackdrop.mockReturnValueOnce(true);
  removeSolidBackground.mockReturnValue(photo());
  upload(en.idphoto_upload, "plain.jpg");
  await screen.findByText(en.idphoto_ok);
  expect(button(en.idphoto_solid)).toHaveAttribute("aria-pressed", "true");
  click(en.idphoto_add);
  click(en.idphoto_red);
  await screen.findByText(en.idphoto_ok);
  expect(button(en.idphoto_zip)).toBeEnabled();
  exportPhoto.mockClear();
  change(/Tolerance/, "45");
  expect(button(en.idphoto_zip)).toBeDisabled();
  expect(button(en.idphoto_download)).toBeDisabled();
  await screen.findByText(en.idphoto_ok);
  expect(removeSolidBackground).toHaveBeenLastCalledWith(expect.anything(), 45);
  expect(exportPhoto).toHaveBeenCalledTimes(2);
  expect(removePhotoBackground).not.toHaveBeenCalled();
  click(/^Version 1/);
  expect(button(en.idphoto_download)).toBeEnabled();
});

test("one failed JPG does not stop another version from exporting or prevent a correction", async () => {
  await mount();
  exportPhoto.mockRejectedValueOnce(new Error("encode failed"));
  change(en.idphoto_size, "two");
  expect(await screen.findByRole("alert")).toHaveTextContent(en.idphoto_exportError);
  expect(button(en.idphoto_download)).toBeDisabled();
  click(en.idphoto_add);
  await screen.findByText(en.idphoto_ok);
  expect(button(en.idphoto_zip)).toBeEnabled();
  click(/^Version 1/);
  expect(screen.getByRole("alert")).toHaveTextContent(en.idphoto_exportError);
  change(en.idphoto_size, "one");
  await screen.findByText(en.idphoto_ok);
  expect(button(en.idphoto_download)).toBeEnabled();
});

test("a new upload clears old results and ignores late photo reads, even after an error", async () => {
  await mount();
  let finish;
  readPhoto.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  upload(en.idphoto_upload, "slow.jpg");
  expect(screen.queryByText(en.idphoto_download)).not.toBeInTheDocument();
  readPhoto.mockRejectedValueOnce(new Error("fileType"));
  upload(en.idphoto_upload, "wrong.txt");
  expect(await screen.findByRole("alert")).toHaveTextContent(en.idphoto_fileType);
  await act(async () => finish(photo()));
  expect(screen.getByRole("alert")).toHaveTextContent(en.idphoto_fileType);
  upload(en.idphoto_upload, "portrait.jpg");
  await screen.findByText(en.idphoto_ok);
  expect(button(en.idphoto_ai)).toHaveAttribute("aria-pressed", "true");
  expect(removePhotoBackground).toHaveBeenCalledTimes(1);
  click(en.idphoto_sample);
  await screen.findByText(en.idphoto_ok);
  expect(button(en.idphoto_solid)).toHaveAttribute("aria-pressed", "true");
});

test("out-of-range JPGs are downloadable separately but excluded from the actual ZIP", async () => {
  await mount();
  click(en.idphoto_add);
  click(en.idphoto_red);
  change(en.idphoto_size, "one");
  await screen.findByText(en.idphoto_ok);
  click(en.idphoto_add);
  change(en.idphoto_maxKB, "1");
  await screen.findByText(en.idphoto_anyway);
  click(en.idphoto_anyway);
  expect(saveAs).toHaveBeenCalledWith(expect.anything(), "id-3-d9001b-295x413.jpg");
  click(en.idphoto_zip);
  await waitFor(() => expect(saveAs).toHaveBeenLastCalledWith(expect.anything(), "id-photos.zip"));
  const zip = await readZip(saveAs.mock.calls[1][0]);
  expect(Object.keys(zip.files).sort()).toEqual(["id-1-438edb-480x640.jpg", "id-2-d9001b-295x413.jpg"]);
  expect(zip.file("id-1-438edb-480x640.jpg").asText().trim()).toBe("480x640");
  expect(zip.file("id-2-d9001b-295x413.jpg").asText().trim()).toBe("295x413");
});

test("switching custom units retains the chosen dimensions after rounding to whole pixels", async () => {
  await mount();
  change(en.idphoto_size, "px");
  change(en.idphoto_width, "300");
  change(en.idphoto_height, "400");
  change(en.idphoto_size, "mm");
  expect(screen.getByLabelText(en.idphoto_width)).toHaveValue(25.4);
  expect(screen.getByLabelText(en.idphoto_height)).toHaveValue(33.867);
  change(en.idphoto_size, "px");
  expect(screen.getByLabelText(en.idphoto_width)).toHaveValue(300);
  expect(screen.getByLabelText(en.idphoto_height)).toHaveValue(400);
  await screen.findByText(en.idphoto_ok);
  click(en.idphoto_download);
  expect(saveAs).toHaveBeenCalledWith(expect.anything(), "id-1-438edb-300x400.jpg");
});

test("the original background hides cutout controls and restores them for a custom color", async () => {
  await mount();
  click(en.idphoto_keep);
  expect(button(en.idphoto_keep)).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText(en.idphoto_keepHint)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: en.idphoto_solid })).not.toBeInTheDocument();
  expect(screen.getByRole("slider", { name: en.idphoto_zoom })).toHaveAttribute("min", "100");
  change(en.idphoto_custom, "#2244cc");
  expect(screen.getByText("#2244CC")).toBeInTheDocument();
  expect(button(en.idphoto_solid)).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByText(en.idphoto_keepHint)).not.toBeInTheDocument();
  await screen.findByText(en.idphoto_ok);
  click(en.idphoto_download);
  expect(saveAs).toHaveBeenLastCalledWith(expect.anything(), "id-1-2244cc-480x640.jpg");
});

test("progress and download availability follow the selected version during AI processing", async () => {
  await mount(zh);
  click(zh.idphoto_keep);
  await screen.findByText(zh.idphoto_ok);
  click(zh.idphoto_add);
  click(zh.idphoto_blue);
  let finish;
  removePhotoBackground.mockImplementationOnce((image, report) => {
    report(35);
    return new Promise(resolve => { finish = resolve; });
  });
  click(zh.idphoto_ai);
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("35%"));
  expect(button(zh.idphoto_download)).toBeDisabled();
  click(/^规格 1/);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(button(zh.idphoto_download)).toBeEnabled();
  click(/^规格 2/);
  expect(screen.getByRole("status")).toHaveTextContent("35%");
  await act(async () => finish(photo()));
  await screen.findByText(zh.idphoto_ok);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(button(zh.idphoto_download)).toBeEnabled();
});
