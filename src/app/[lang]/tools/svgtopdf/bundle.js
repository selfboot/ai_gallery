export async function bundle(items, mode) {
  if (mode === "zip") {
    const { default: PizZip } = await import("pizzip");
    const zip = new PizZip();
    for (const item of items) zip.file(item.name, item.result.bytes);
    return zip.generate({ type: "blob" });
  }
  const { PDFDocument } = await import("pdf-lib");
  const book = await PDFDocument.create();
  for (const item of items) {
    const source = await PDFDocument.load(item.result.bytes);
    const [page] = await book.copyPages(source, [0]);
    book.addPage(page);
  }
  return new Blob([await book.save()], { type: "application/pdf" });
}
