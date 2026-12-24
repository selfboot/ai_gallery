import PageHeader from "@/app/components/PageHeader";
import CommonComments from "@/app/components/GiscusComments";
import BlogMarkdown from "@/app/components/BlogMarkdown";
import { ScopedI18nProvider } from "@/app/i18n/scoped";
import { createToolMetadata, ToolStructuredData } from "../toolMetadata";
import SvgToPdf from "./ClientContent";

export async function generateMetadata({ params }) {
  return createToolMetadata("svgtopdf", (await params).lang);
}

export default async function Page({ params }) {
  const { lang } = await params;
  return (
    <div className="container mx-auto mt-4">
      <PageHeader lang={lang} pathname={`/${lang}/tools/svgtopdf`} />
      <ScopedI18nProvider locale={lang} scope="tools/svgtopdf">
        <SvgToPdf lang={lang} />
      </ScopedI18nProvider>
      <BlogMarkdown lang={lang} directory="src/app/[lang]/tools/svgtopdf" />
      <ToolStructuredData toolId="svgtopdf" lang={lang} />
      <CommonComments lang={lang} />
    </div>
  );
}
