import PageHeader from "@/app/components/PageHeader";
import CommonComments from "@/app/components/GiscusComments";
import BlogMarkdown from "@/app/components/BlogMarkdown";
import { ScopedI18nProvider } from "@/app/i18n/scoped";
import { createToolMetadata, ToolStructuredData } from "../toolMetadata";
import MarkdownToWord from "./content";

export async function generateMetadata({ params }) {
  return createToolMetadata("markdowntoword", (await params).lang);
}

export default async function Page({ params }) {
  const { lang } = await params;
  return (
    <div className="container mx-auto mt-4">
      <PageHeader lang={lang} pathname={`/${lang}/tools/markdowntoword`} />
      <ScopedI18nProvider locale={lang} scope="tools/markdowntoword">
        <MarkdownToWord lang={lang} />
      </ScopedI18nProvider>
      <BlogMarkdown guideId="guide" lang={lang} directory="src/app/[lang]/tools/markdowntoword" />
      <ToolStructuredData toolId="markdowntoword" lang={lang} />
      <CommonComments lang={lang} />
    </div>
  );
}
