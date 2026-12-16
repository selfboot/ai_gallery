import { getDictionary } from "@/app/dictionaries";
import Link from "next/link";
import TemplateList from "./content";
import { PageMeta } from "@/app/components/Meta";
import PageHeader from "@/app/components/PageHeader";
import { documentTemplates } from "../templates";
import { ScopedI18nProvider } from "@/app/i18n/scoped";
import MobileToolAd from "@/app/components/MobileToolAd";

export async function generateMetadata(props) {
  const params = await props.params;

  const {
    lang
  } = params;

  const dict = await getDictionary(lang);
  return {
    ...PageMeta({
      title: dict.seo.gendocx_temp.title,
      description: dict.seo.gendocx_temp.description,
      keywords: dict.seo.gendocx_temp.keywords,
      canonicalUrl: `https://gallery.selfboot.cn/${lang}/tools/gendocx/temp`,
      publishedDate: "2025-01-08T09:00:00.000Z",
      updatedDate: "2026-12-16T00:00:00.000Z",
    }),
    alternates: {
      canonical: `https://gallery.selfboot.cn/${lang}/tools/gendocx/temp`,
      languages: {
        "en": "https://gallery.selfboot.cn/en/tools/gendocx/temp",
        "zh-CN": "https://gallery.selfboot.cn/zh/tools/gendocx/temp",
        "x-default": "https://gallery.selfboot.cn/en/tools/gendocx/temp",
      },
    },
  };
}

export default async function TemplatesPage(props) {
  const params = await props.params;

  const {
    lang
  } = params;

  const dict = await getDictionary(lang);
  const templates = documentTemplates.map(({ id, previewImage }) => ({
    id, previewImage, title: dict[id], description: dict.gendocx_temp[id],
  }));

  return (
    <>
      <PageHeader lang={lang} pathname={`/${lang}/tools/gendocx/temp`} title="gendocx_templates" />
      <p className="mb-6 leading-7">
        {lang === "en" ? "Choose a Word template for an Excel list, or " : "选择 Word 模板，用 Excel 名单批量生成。只做一张时，可以"}
        <Link href={`/${lang}/tools/awards`} className="text-blue-700 underline">
          {lang === "en" ? "make a single PNG student award" : "在线制作 PNG 奖状"}
        </Link>
        {lang === "en" ? "." : "。"}
      </p>
      <ScopedI18nProvider locale={lang} scope="tools/gendocx/temp">
        <TemplateList lang={lang} templates={templates} />
      </ScopedI18nProvider>
      <MobileToolAd className="mt-8" />
    </>
  );
}
