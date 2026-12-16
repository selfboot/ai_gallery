import { getDictionary } from "@/app/dictionaries";
import { PageMeta } from "@/app/components/Meta";
import DynamicChartsContent from "./content";
import { dynamicChartConfigs } from "../dynamicChartConfigs";
import { ScopedI18nProvider } from "@/app/i18n/scoped";
import MobileToolAd from "@/app/components/MobileToolAd";

export async function generateMetadata(props) {
  const params = await props.params;

  const {
    lang
  } = params;

  const dict = await getDictionary(lang);

  return PageMeta({
    title: dict.seo.chartrace.dynamicCharts.title ,
    description: dict.seo.chartrace.dynamicCharts.description,
    keywords: dict.seo.chartrace.dynamicCharts.keywords,
    canonicalUrl: `https://gallery.selfboot.cn/${lang}/tools/chartrace/dynamic`,
    publishedDate: "2024-10-01T02:00:00.000Z",
    updatedDate: "2026-12-16T00:00:00.000Z",
  });
}

export default async function DynamicChartsPage(props) {
  const params = await props.params;

  const {
    lang
  } = params;

  const dict = await getDictionary(lang);
  const summaries = Object.fromEntries(
    dynamicChartConfigs.map(({ id }) => [id, dict.seo.chartrace[id].description])
  );
  return (
    <>
      <ScopedI18nProvider locale={lang} scope="tools/chartrace/dynamic">
        <DynamicChartsContent lang={lang} summaries={summaries} />
      </ScopedI18nProvider>
      <MobileToolAd className="mt-8" />
    </>
  );
}
