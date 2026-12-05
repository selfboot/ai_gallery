import { getDictionary } from "@/app/dictionaries";
import Projects from "@/app/config/project";
import { PageMeta } from "@/app/components/Meta";
import PageHeader from "@/app/components/PageHeader";
import BlogMarkdown from "@/app/components/BlogMarkdown";
import CommonComments from "@/app/components/GiscusComments";
import JsonLd from "@/app/components/JsonLd";
import LRUVisualizer from "./content";
import english from "./en.json";
import chinese from "./zh.json";

const project = Projects.algorithms.find((item) => item.id === "lru");

export async function generateMetadata({ params }) {
  const { lang } = await params;
  const dict = await getDictionary(lang);
  return PageMeta({
    title: dict.seo.lru.title,
    description: dict.seo.lru.description,
    keywords: dict.seo.lru.keywords,
    canonicalUrl: `https://gallery.selfboot.cn/${lang}/algorithms/lru`,
    locale: lang === "zh" ? "zh_CN" : "en_US",
    alternateLocales: [lang === "zh" ? "en_US" : "zh_CN"],
    image: project.images[lang],
    imageAlt: dict.lru_title,
    imageWidth: 1600,
    imageHeight: 900,
    publishedDate: "2026-12-05T04:00:00.000Z",
    updatedDate: "2026-12-05T04:00:00.000Z",
  });
}

export default async function Page({ params }) {
  const { lang } = await params;
  const dict = await getDictionary(lang);
  const path = `/${lang}/algorithms/lru`;
  return (
    <article className="min-w-0">
      <PageHeader lang={lang} pathname={path} />
      <p className="mb-4 leading-6 text-slate-600">{dict.lru_description}</p>
      <LRUVisualizer labels={lang === "zh" ? chinese : english} />
      <BlogMarkdown lang={lang} directory="src/app/[lang]/algorithms/lru" />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "LearningResource",
          name: dict.lru_title,
          description: dict.seo.lru.description,
          url: `https://gallery.selfboot.cn${path}`,
          inLanguage: lang === "zh" ? "zh-CN" : "en",
          image: new URL(project.images[lang], project.image).href,
          learningResourceType: "Interactive simulation",
          interactivityType: "active",
          isAccessibleForFree: true,
        }}
      />
      <section id="comments" aria-label={lang === "zh" ? "评论" : "Comments"}>
        <CommonComments lang={lang} />
      </section>
    </article>
  );
}
