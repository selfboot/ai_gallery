import { getDictionary } from "@/app/dictionaries";
import PageHeader from "@/app/components/PageHeader";
import BlogMarkdown from "@/app/components/BlogMarkdown";
import { ToolStructuredData } from "../toolMetadata";
import Calculator from "./content";
import english from "./en.json";
import simplified from "./zh.json";
import traditional from "./zh-TW.json";

const labels = { en: english, zh: simplified, "zh-TW": traditional };

export default async function CalculatorPage({ lang }) {
  const dict = await getDictionary(lang);
  const t = labels[lang];
  return (
    <article className="container mx-auto mt-4 pb-12">
      <PageHeader lang={lang} pathname={`/${lang}/tools/datecalculator`}
        backHref={lang === "en" ? "/en/tools" : "/zh/tools"} backLabel={t.tools} />
      <p className="mb-5 max-w-3xl leading-6 text-gray-600">{dict.datecalculator_description}</p>
      <Calculator labels={t} />
      <BlogMarkdown lang={lang} directory="src/app/[lang]/tools/datecalculator" />
      <ToolStructuredData toolId="datecalculator" lang={lang} />
    </article>
  );
}
