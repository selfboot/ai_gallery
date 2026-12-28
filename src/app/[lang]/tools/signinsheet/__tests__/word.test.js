import PizZip from "pizzip";
import { createWord } from "../word";

const page = {
  title: "签到表 <ABC> & Staff", meta: "12/31   会场 A", subheading: "部门：行政部", footer: "1 / 2",
  columns: [
    { label: "#", width: 7 }, { label: "姓名", width: 40 }, { label: "ID", width: 13 }, { label: "签名", width: 40 },
  ],
  capacity: 20, rows: [["1", "赵明 😄", "001", ""]], sheetName: "1 行政部",
};
const nodes = (parent, tag) => [...parent.getElementsByTagName("w:" + tag)];
const values = parent => nodes(parent, "t").map(node => node.textContent);

function read(pages) {
  const bytes = createWord(pages);
  expect(bytes).toBeInstanceOf(Uint8Array);
  const zip = new PizZip(bytes);
  expect(zip.file("_rels/.rels").asText()).toContain('Target="word/document.xml"');
  expect(zip.file("[Content_Types].xml").asText()).toContain("wordprocessingml.document.main+xml");
  const doc = new DOMParser().parseFromString(zip.file("word/document.xml").asText(), "application/xml");
  expect(doc.querySelector("parsererror")).toBeNull();
  return doc;
}

test("starts each later page at its title and keeps the final partial table with its own footer", () => {
  const rows = Array.from({ length: 20 }, (_, i) => [String(i + 1), "李明", "00" + i, ""]);
  const doc = read([{ ...page, rows }, { ...page, title: "Sign-in", subheading: "", footer: "2 / 2" }]);
  const [first, second] = nodes(doc, "tbl");
  expect(nodes(first, "tr")).toHaveLength(21);
  expect(nodes(second, "tr")).toHaveLength(2);
  expect(nodes(doc, "pageBreakBefore")).toHaveLength(1);
  expect(values(nodes(doc, "pageBreakBefore")[0].parentElement.parentElement)).toEqual(["Sign-in"]);
  expect(values(doc).slice(0, 3)).toEqual([page.title, page.meta, page.subheading]);
  expect(values(doc).slice(-12)).toEqual(["1 / 2", "Sign-in", page.meta, "#", "姓名", "ID", "签名", ...page.rows[0], "2 / 2"]);
  expect(nodes(doc, "br")).toHaveLength(0);
  expect(nodes(doc, "pgSz")[0].getAttribute("w:w")).toBe("11906");
  expect(nodes(doc, "pgSz")[0].getAttribute("w:h")).toBe("16838");
  expect(nodes(doc, "pgMar")[0].getAttribute("w:left")).toBe("700");
  expect(nodes(doc, "sz")[0].getAttribute("w:val")).toBe("36");
});

test.each([12, 16, 20])("uses the %i-row layout for a single row and keeps all editable text", capacity => {
  const id = "0012345678901234567890";
  const doc = read([{ ...page, capacity, rows: [["1", "A\u0001&B </w:t> 🌲", id, ""]] }]);
  expect(nodes(doc, "pageBreakBefore")).toHaveLength(0);
  const [header, row] = nodes(doc, "tr");
  expect(nodes(header, "shd")).toHaveLength(4);
  expect(nodes(row, "trHeight")[0].getAttribute("w:val")).toBe(String(Math.round(12800 / capacity)));
  expect(nodes(row, "trHeight")[0].getAttribute("w:hRule")).toBe("exact");
  expect(nodes(doc, "gridCol").map(n => Number(n.getAttribute("w:w")))).toEqual([735, 4200, 1365, 4200]);
  expect(values(row)).toEqual(["1", "A&B </w:t> 🌲", id, ""]);
  expect(Number(nodes(row, "sz")[2].getAttribute("w:val"))).toBeLessThan(21);
});

test("fits multi-word departments into the two printable lines of a compact row", () => {
  const department = "Business Technical Research";
  const columns = [{ label: "Department", width: 18 }, { label: "Signature", width: 82 }];
  const doc = read([{ ...page, columns, rows: [[department, ""]] }]);
  const row = nodes(doc, "tr")[1];
  expect(values(row)).toEqual([department, ""]);
  expect(Number(nodes(row, "sz")[0].getAttribute("w:val"))).toBeLessThanOrEqual(18);
});
