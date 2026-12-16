import RetirementCalculator from "./ClientContent";
import PageHeader from "@/app/components/PageHeader";
import CommonComments from "@/app/components/GiscusComments";
import MobileToolAd from "@/app/components/MobileToolAd";
import { createToolMetadata, ToolStructuredData } from "../toolMetadata";
import { ScopedI18nProvider } from "@/app/i18n/scoped";

export async function generateMetadata(props) {
  const params = await props.params;
  const { lang } = params;

  return createToolMetadata("retire", lang);
}

export default async function GenDocxPage(props) {
  const params = await props.params;

  const {
    lang
  } = params;

  return (
    <>
      <PageHeader lang={lang} pathname={`/${lang}/tools/retire`} />
      <p className="mb-5 leading-7 text-gray-700">
        {lang === "en"
          ? "Enter your birth year and month (出生年月) and select an employee category (职工类型). The calculator estimates your retirement month and the number of months of delay."
          : "输入出生年份和月份，按原退休年龄选择职工类型。计算结果会列出预计退休年月和延迟月数。"}
      </p>
      <ScopedI18nProvider locale={lang} scope="tools/retire"><RetirementCalculator lang={lang} /></ScopedI18nProvider>
      <ToolStructuredData toolId="retire" lang={lang} />
      <MobileToolAd className="mt-8" />
      <CommonComments lang={lang} />
    </>
  );
}
