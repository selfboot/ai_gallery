self.onmessage = async ({ data: { format, pages } }) => {
  try {
    let bytes;
    if (format === "pdf") {
      const { createPdf } = await import("./pdf");
      const font = await fetch("/files/svgtopdf/NotoSansSC-Regular.woff");
      if (!font.ok) throw new Error("font");
      bytes = await createPdf(pages, new Uint8Array(await font.arrayBuffer()));
    } else if (format === "xlsx") {
      const { createExcel } = await import("./excel");
      bytes = await createExcel(pages);
    } else {
      const { createWord } = await import("./word");
      bytes = await createWord(pages);
    }
    self.postMessage({ bytes }, [bytes.buffer]);
  } catch (error) {
    self.postMessage({ error: ["font", "missingGlyph", "pdfOverflow"].includes(error.message) ? error.message : "failed" });
  }
};
