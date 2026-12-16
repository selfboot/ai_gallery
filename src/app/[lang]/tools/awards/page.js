import GenAwards from "./ClientContent";
import PageHeader from "@/app/components/PageHeader";
import CommonComments from "@/app/components/GiscusComments";
import MobileToolAd from "@/app/components/MobileToolAd";
import Link from "next/link";
import { getDictionary } from "@/app/dictionaries";
import { createToolMetadata, ToolStructuredData } from "../toolMetadata";
import { ScopedI18nProvider } from "@/app/i18n/scoped";

export async function generateMetadata(props) {
  const params = await props.params;
  const { lang } = params;

  return createToolMetadata("awards", lang);
}

export default async function GenDocxPage(props) {
  const params = await props.params;

  const {
    lang
  } = params;

  const dict = await getDictionary(lang);
  const awards = dict.seo.awards;
  return (
    <>
      <PageHeader lang={lang} pathname={`/${lang}/tools/awards`} title={awards.title} />
      <p className="mb-4 leading-7">{awards.description}</p>
      <Link href={`/${lang}/tools/gendocx/temp`} className="text-blue-700 underline">
        {lang === "en" ? "Generate Word certificates from an Excel list" : "从 Excel 名单批量生成 Word 奖状和证书"}
      </Link>
      <ScopedI18nProvider locale={lang} scope="tools/awards"><GenAwards lang={lang} /></ScopedI18nProvider>
      <ToolStructuredData toolId="awards" lang={lang} />
      <MobileToolAd className="mt-8" />
      <CommonComments lang={lang} />
    </>
  );
}
