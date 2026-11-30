import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { saveAs } from "file-saver";
import CourtWssdContent from "../content";

jest.mock("@/app/i18n/client", () => ({ useI18n: () => ({ t: (key) => key }) }));
jest.mock("file-saver", () => ({ saveAs: jest.fn() }));

test("submits the link from a delivery SMS and the exact phone suffix, then downloads the file", async () => {
  const url = "https://zxfw.court.gov.cn/zxfw/#/pagesAjkj/app/wssd/index?qdbh=batch&sdbh=delivery&sdsin=signature";
  const file = { id: "example", index: 1, name: "example.pdf", sourceUrl: "https://storage.example/doc.pdf" };
  const originalFetch = global.fetch;
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ files: [file], count: 1 }) })
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce({ ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer });

  try {
    render(<CourtWssdContent />);
    fireEvent.change(screen.getByLabelText("courtwssd_input_label"), {
      target: { value: `【人民法院】点击链接查阅：${url}。您也可以登录https://zxfw.court.gov.cn/ 查看详情。` },
    });
    fireEvent.change(screen.getByLabelText("courtwssd_phone_label"), { target: { value: "0012" } });
    fireEvent.click(screen.getByRole("button", { name: "courtwssd_fetch_button" }));
    const download = await screen.findByRole("button", { name: "courtwssd_download_one" });
    expect(global.fetch).toHaveBeenNthCalledWith(1, "/api/courtwssd/list", expect.objectContaining({
      body: JSON.stringify({ url, phoneLastFour: "0012" }),
    }));
    fireEvent.click(download);
    await waitFor(() => expect(saveAs).toHaveBeenCalledWith(expect.any(Blob), "example.pdf"));
  } finally {
    global.fetch = originalFetch;
  }
});
