import { getDictionary } from "@/app/dictionaries";
import Projects from "@/app/config/project";
import PageHeader from "@/app/components/PageHeader";
import { PageMeta } from "@/app/components/Meta";
import BlogMarkdown from "@/app/components/BlogMarkdown";
import CommonComments from "@/app/components/GiscusComments";
import JsonLd from "@/app/components/JsonLd";
import BPlusTree from "./content";
import english from "./en.json";
import chinese from "./zh.json";

const project = Projects.algorithms.find(item => item.id === "bplustree");

export async function generateMetadata({ params }) {
  const { lang } = await params;
  const dict = await getDictionary(lang);
  return PageMeta({
    title: dict.seo.bplustree.title,
    description: dict.seo.bplustree.description,
    keywords: dict.seo.bplustree.keywords,
    canonicalUrl: `https://gallery.selfboot.cn/${lang}/algorithms/bplustree`,
    locale: lang === "zh" ? "zh_CN" : "en_US",
    alternateLocales: [lang === "zh" ? "en_US" : "zh_CN"],
    image: project.images[lang],
    imageWidth: 1600,
    imageHeight: 900,
    imageAlt: dict.bplustree_title,
    publishedDate: "2026-12-01T02:00:00.000Z",
    updatedDate: "2026-12-01T04:28:00.000Z",
  });
}

export default async function Page({ params }) {
  const { lang } = await params;
  const dict = await getDictionary(lang);
  const path = `/${lang}/algorithms/bplustree`;
  return (
    <article className="min-w-0">
      <PageHeader lang={lang} pathname={path} />
      <p className="mb-4 max-w-3xl leading-6 text-slate-600">{dict.bplustree_description}</p>
      <BPlusTree labels={lang === "zh" ? chinese : english} />
      <BlogMarkdown lang={lang} directory="src/app/[lang]/algorithms/bplustree" />
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "LearningResource",
        name: dict.bplustree_title,
        description: dict.seo.bplustree.description,
        url: `https://gallery.selfboot.cn${path}`,
        inLanguage: lang === "zh" ? "zh-CN" : "en",
        image: project.images[lang],
        learningResourceType: "Interactive simulation",
        interactivityType: "active",
        isAccessibleForFree: true,
      }} />
      <CommonComments lang={lang} />
    </article>
  );
}
