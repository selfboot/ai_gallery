import PageHeader from "@/app/components/PageHeader";
import CommonComments from "@/app/components/GiscusComments";
import BlogMarkdown from "@/app/components/BlogMarkdown";
import { ScopedI18nProvider } from "@/app/i18n/scoped";
import { createToolMetadata, ToolStructuredData } from "../toolMetadata";
import FlooringCalculator from "./content";

export async function generateMetadata({ params }) {
  return createToolMetadata("flooringcalculator", (await params).lang);
}

export default async function Page({ params }) {
  const { lang } = await params;
  return (
    <div className="container mx-auto mt-4">
      <header className="[&>div]:mb-3 [&>div]:flex-wrap [&>div]:gap-y-2">
        <PageHeader lang={lang} pathname={`/${lang}/tools/flooringcalculator`} />
      </header>
      <ScopedI18nProvider locale={lang} scope="tools/flooringcalculator">
        <FlooringCalculator lang={lang} />
      </ScopedI18nProvider>
      <BlogMarkdown guideId="guide" lang={lang} directory="src/app/[lang]/tools/flooringcalculator" />
      <ToolStructuredData toolId="flooringcalculator" lang={lang} />
      <CommonComments lang={lang} />
    </div>
  );
}
