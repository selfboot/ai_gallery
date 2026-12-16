import BlogMarkdown from "@/app/components/BlogMarkdown";
import { getDictionary } from "@/app/dictionaries";
import TokenBucketVisualization from "./ClientContent";
import { PageMeta } from "@/app/components/Meta";
import PageHeader from "@/app/components/PageHeader";
import CommonComments from "@/app/components/GiscusComments";
import { ScopedI18nProvider } from "@/app/i18n/scoped";

export async function generateMetadata(props) {
  const params = await props.params;

  const {
    lang
  } = params;

  const dict = await getDictionary(lang);
  return PageMeta({
    title: dict.seo.tokenbucket.title,
    description: dict.seo.tokenbucket.description,
    keywords: dict.seo.tokenbucket.keywords,
    canonicalUrl: `https://gallery.selfboot.cn/${lang}/algorithms/tokenbucket`,
    publishedDate: "2024-07-15T02:00:00.000Z",
    updatedDate: "2026-12-16T00:00:00.000Z",
  });
}

export default async function TokenBucketPage(props) {
  const params = await props.params;

  const {
    lang
  } = params;

  return (
    <>
      <PageHeader lang={lang} pathname={`/${lang}/algorithms/tokenbucket`} />
      <ScopedI18nProvider locale={lang} scope="algorithms/tokenbucket"><TokenBucketVisualization lang={lang} /></ScopedI18nProvider>
      <BlogMarkdown lang={lang} directory="src/app/[lang]/algorithms/tokenbucket" />
      <CommonComments lang={lang} />
    </>
  );
}
