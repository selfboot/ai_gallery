import { readFileSync } from "node:fs";
import { fireEvent, render, screen } from "@testing-library/react";
import { I18nProvider } from "@/app/i18n/client";
import zh from "@/app/dictionaries/zh.json";
import WordImageFix from "../content";

test("select all, deselect, and removal release each document preview", async () => {
  const { createObjectURL, revokeObjectURL } = URL;
  URL.createObjectURL = jest.fn(() => "blob:picture");
  URL.revokeObjectURL = jest.fn();
  try {
    render(<I18nProvider initialDictionary={zh}><WordImageFix lang="zh" /></I18nProvider>);
    const file = new File([], "test.docx");
    file.arrayBuffer = async () => readFileSync("public/files/wordimagefix-zh.docx");
    fireEvent.change(document.querySelector('input[type="file"]'), { target: { files: [file] } });
    const boxes = await screen.findAllByRole("checkbox");
    const button = screen.getByText(zh.wordimagefix_download);
    expect(boxes).toHaveLength(2);
    expect(button).toBeDisabled();
    fireEvent.click(screen.getByText(zh.wordimagefix_all));
    boxes.forEach((box) => expect(box).toBeChecked());
    expect(button).toBeEnabled();
    fireEvent.click(screen.getByText(zh.wordimagefix_none));
    expect(button).toBeDisabled();
    fireEvent.click(screen.getByText(zh.wordimagefix_remove));
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  } finally {
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
  }
});
