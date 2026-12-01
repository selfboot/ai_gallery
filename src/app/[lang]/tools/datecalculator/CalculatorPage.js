import Link from "next/link";
import { getDictionary } from "@/app/dictionaries";
import { ToolStructuredData } from "../toolMetadata";
import Calculator from "./content";
import english from "./en.json";
import simplified from "./zh.json";
import traditional from "./zh-TW.json";

const labels = { en: english, zh: simplified, "zh-TW": traditional };

const languages = { en: "English", zh: "简体中文", "zh-TW": "繁體中文" };

export default async function CalculatorPage({ lang }) {
  const dict = await getDictionary(lang);
  const t = labels[lang];
  return (
    <article className="mx-auto max-w-6xl space-y-6 pb-12">
      <nav aria-label="Language" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <Link className="mr-auto text-blue-700 underline" href={lang === "en" ? "/en/tools" : "/zh/tools"}>{t.tools}</Link>
        {Object.entries(languages).map(([locale, label]) =>
          <Link key={locale} lang={locale} hrefLang={locale} aria-current={locale === lang ? "page" : undefined}
            className={locale === lang ? "font-bold text-slate-900" : "text-blue-700 underline"}
            href={`/${locale}/tools/datecalculator`}>{label}</Link>)}
      </nav>
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">{dict.datecalculator_title}</h1>
        <p className="mt-2 max-w-3xl text-slate-600">{dict.datecalculator_description}</p>
      </header>
      <Calculator labels={t} />
      <section className="max-w-3xl">
        <h2 className="text-xl font-semibold">{t.guide}</h2>
        <p className="mt-2 leading-relaxed text-slate-700">{t.guideText}</p>
      </section>
      <ToolStructuredData toolId="datecalculator" lang={lang} />
    </article>
  );
}
