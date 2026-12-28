import PageHeader from "@/app/components/PageHeader";
import CommonComments from "@/app/components/GiscusComments";
import BlogMarkdown from "@/app/components/BlogMarkdown";
import { ScopedI18nProvider } from "@/app/i18n/scoped";
import { createToolMetadata, ToolStructuredData } from "../toolMetadata";
import WordCompress from "./content";

export async function generateMetadata({ params }) {
  return createToolMetadata("wordcompress", (await params).lang);
}

export default async function Page({ params }) {
  const { lang } = await params;
  return (
    <div className="container mx-auto mt-4">
      <PageHeader lang={lang} pathname={`/${lang}/tools/wordcompress`} />
      <ScopedI18nProvider locale={lang} scope="tools/wordcompress">
        <WordCompress />
      </ScopedI18nProvider>
      <BlogMarkdown guideId="guide" lang={lang} directory="src/app/[lang]/tools/wordcompress" />
      <ToolStructuredData toolId="wordcompress" lang={lang} />
      <CommonComments lang={lang} />
    </div>
  );
}
