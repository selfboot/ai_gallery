import PageHeader from "@/app/components/PageHeader";
import CommonComments from "@/app/components/GiscusComments";
import BlogMarkdown from "@/app/components/BlogMarkdown";
import { ScopedI18nProvider } from "@/app/i18n/scoped";
import { createToolMetadata, ToolStructuredData } from "../toolMetadata";
import ExcelDropdown from "./content";

export async function generateMetadata({ params }) {
  return createToolMetadata("exceldropdown", (await params).lang);
}

export default async function Page({ params }) {
  const { lang } = await params;
  return (
    <div className="container mx-auto mt-4">
      <header className="[&>div]:mb-3 [&>div]:flex-wrap [&>div]:gap-y-2">
        <PageHeader lang={lang} pathname={`/${lang}/tools/exceldropdown`} />
      </header>
      <ScopedI18nProvider locale={lang} scope="tools/exceldropdown">
        <ExcelDropdown lang={lang} />
      </ScopedI18nProvider>
      <BlogMarkdown guideId="guide" lang={lang} directory="src/app/[lang]/tools/exceldropdown" />
      <ToolStructuredData toolId="exceldropdown" lang={lang} />
      <CommonComments lang={lang} />
    </div>
  );
}
