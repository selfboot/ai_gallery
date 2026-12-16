import BlogMarkdown from "@/app/components/BlogMarkdown";
import { getDictionary } from "@/app/dictionaries";
import LinkedListVisualization from "./ClientContent";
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
    title: dict.seo.linkedlist.title,
    description: dict.seo.linkedlist.description,
    keywords: dict.seo.linkedlist.keywords,
    canonicalUrl: `https://gallery.selfboot.cn/${lang}/algorithms/linkedlist`,
    publishedDate: "2024-07-19T02:00:00.000Z",
    updatedDate: "2026-12-16T00:00:00.000Z",
  });
}

export default async function LinkedListPage(props) {
  const params = await props.params;

  const {
    lang
  } = params;

  return (
    <>
      <PageHeader lang={lang} pathname={`/${lang}/algorithms/linkedlist`} />
      <ScopedI18nProvider locale={lang} scope="algorithms/linkedlist"><LinkedListVisualization lang={lang} /></ScopedI18nProvider>
      <BlogMarkdown lang={lang} directory="src/app/[lang]/algorithms/linkedlist" />
      <CommonComments lang={lang} />
    </>
  );
}
