import { fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server.node";
import { I18nProvider } from "@/app/i18n/client";
import en from "@/app/dictionaries/en.json";
import zh from "@/app/dictionaries/zh.json";
import ChartDirectory from "../chartrace/dynamic/content";
import { dynamicChartConfigs } from "../chartrace/dynamicChartConfigs";
import TemplateGallery from "../gendocx/temp/content";
import { documentTemplates } from "../gendocx/templates";
import { getToolText } from "../toolSeoData";

jest.mock("@/app/components/GiscusComments", () => () => null);

describe.each([["en", en], ["zh", zh]])("%s directory HTML", (lang, dict) => {
  test("chart detail links exist before JavaScript and remain searchable", () => {
    const summaries = Object.fromEntries(dynamicChartConfigs.map(({ id }) => [id, dict.seo.chartrace[id].description]));
    const directory = (
      <I18nProvider initialDictionary={dict}>
        <ChartDirectory lang={lang} summaries={summaries} />
      </I18nProvider>
    );
    const html = renderToStaticMarkup(directory);
    for (const { id } of dynamicChartConfigs) {
      expect(html).toContain(`href="/${lang}/tools/chartrace/dynamic/${id}"`);
    }
    render(directory);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "GDP" } });
    expect(screen.getByRole("link", { name: dict.chartrace.china_gdp.title })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: dict.chartrace.china_population.title })).toBeNull();
  });

  test("template links have distinct labels before the viewport is measured", () => {
    const templates = documentTemplates.map(({ id, previewImage }) => ({
      id, previewImage, title: dict[id], description: dict.gendocx_temp[id],
    }));
    const html = renderToStaticMarkup(<TemplateGallery templates={templates} lang={lang} />);
    expect(new Set(templates.map(item => item.title)).size).toBe(templates.length);
    for (const { id, title } of templates) {
      expect(html).toContain(`href="/${lang}/tools/gendocx/temp/${id}"`);
      expect(html).toContain(title);
    }
  });

  test("PNG awards and Word documents have distinct page titles and structured names", () => {
    const png = getToolText("awards", lang, dict);
    const word = getToolText("gendocx", lang, dict);
    expect(png.title).toMatch(/PNG/);
    expect(png.title).not.toEqual(word.title);
    expect(png.cardTitle).toEqual(png.title);
    expect(png.cardDescription).toEqual(png.description);
  });
});
