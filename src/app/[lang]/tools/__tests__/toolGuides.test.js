import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server.node";
import { I18nProvider } from "@/app/i18n/client";
import { getScopedDictionary } from "@/app/i18n/scoped";
import { createToolMetadata, ToolStructuredData } from "../toolMetadata";
import MarkdownToWord from "../markdowntoword/content";
import IdPhoto from "../idphoto/content";
import ExcelDropdown from "../exceldropdown/content";
import SignInSheet from "../signinsheet/content";
import TileCalculator from "../tilecalculator/content";
import FlooringCalculator from "../flooringcalculator/content";
import PngToIco from "../pngtoico/content";
import WordCompress from "../wordcompress/content";
import WordBlankPage from "../wordblankpage/content";
import WordImageFix from "../wordimagefix/content";

jest.mock("../markdowntoword/parser.mjs", () => ({ parseMarkdown: jest.fn() }));

const converters = {
  flooringcalculator: FlooringCalculator,
  tilecalculator: TileCalculator,
  signinsheet: SignInSheet,
  exceldropdown: ExcelDropdown,
  markdowntoword: MarkdownToWord,
  idphoto: IdPhoto,
  pngtoico: PngToIco,
  wordcompress: WordCompress,
  wordblankpage: WordBlankPage,
  wordimagefix: WordImageFix,
};
const readGuide = (id, lang) => readFileSync(join(__dirname, "..", id, lang + ".md"), "utf8");

describe.each(["zh", "en"])("%s tool discovery", (lang) => {
  test.each([...Object.keys(converters), "excelmerge", "svgtopdf"])(
    "%s uses a single localized URL across metadata, social cards and structured data",
    async (toolId) => {
      const url = `https://gallery.selfboot.cn/${lang}/tools/${toolId}`;
      const meta = await createToolMetadata(toolId, lang);
      const { languages, canonical } = meta.alternates;
      expect(canonical).toBe(url);
      expect(languages["zh-CN"]).toBe(`https://gallery.selfboot.cn/zh/tools/${toolId}`);
      expect(languages.en).toBe(`https://gallery.selfboot.cn/en/tools/${toolId}`);
      expect(languages["x-default"]).toBe(languages.en);
      expect(meta.robots.index).toBe(true);
      expect(meta.openGraph).toMatchObject({ url, title: meta.title, description: meta.description });
      const html = renderToStaticMarkup(await ToolStructuredData({ toolId, lang }));
      const node = new DOMParser().parseFromString(html, "text/html").querySelector('script[type="application/ld+json"]');
      const graph = JSON.parse(node.textContent)["@graph"];
      expect(graph.find(item => item["@type"] === "WebApplication")).toMatchObject({
        url, inLanguage: lang === "zh" ? "zh-CN" : "en", isAccessibleForFree: true,
      });
      expect(graph.find(item => item["@type"] === "BreadcrumbList").itemListElement.at(-1).item).toBe(url);
    }
  );

  test.each(Object.entries(converters))("%s links to the guide before hydration and back to the tool", async (id, Tool) => {
    const dict = await getScopedDictionary(lang, "tools/" + id);
    const html = renderToStaticMarkup(
      <I18nProvider initialDictionary={dict}><Tool lang={lang} /></I18nProvider>
    );
    const dom = new DOMParser().parseFromString(html, "text/html");
    const label = dict[id + "_guide"];
    expect(label).toBeTruthy();
    expect(dom.querySelector('a[href="#guide"]').textContent).toBe(label);
    const md = readGuide(id, lang);
    const anchor = ["markdowntoword", "pngtoico"].includes(id) ? "converter" : "tool";
    expect(md).toContain(`](#${anchor})`);
    for (const [, fragment] of md.matchAll(/\]\(#([\w-]+)\)/g)) {
      expect(dom.querySelectorAll("#" + fragment)).toHaveLength(1);
    }
    for (const [, file] of md.matchAll(/\]\((\/files\/[^)]+)\)/g)) {
      expect(existsSync("public" + file)).toBe(true);
    }
  });

  test.each([
    ["tilecalculator", "flooringcalculator"], ["flooringcalculator", "tilecalculator"],
    ["gendocx", "signinsheet"], ["exceldropdown", "signinsheet"],
    ["splitword", "markdowntoword"], ["mergeword", "wordblankpage"],
    ["imagesizeconvert", "idphoto"], ["backgroundremover", "idphoto"], ["imagecrop", "idphoto"],
    ["backgroundremover", "pngtoico"], ["wordimages", "wordimagefix"],
    ["markdowntoword", "wordcompress"],
  ])("%s links to the %s workflow in the same language", (from, to) => {
    expect(readGuide(from, lang)).toContain(`](/${lang}/tools/${to})`);
  });
});
