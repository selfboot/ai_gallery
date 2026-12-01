import { getDictionary } from "@/app/dictionaries";
import Projects from "@/app/config/project";
import { PageMeta } from "@/app/components/Meta";
import PageHeader from "@/app/components/PageHeader";
import BlogMarkdown from "@/app/components/BlogMarkdown";
import CommonComments from "@/app/components/GiscusComments";
import JsonLd from "@/app/components/JsonLd";
import HuffmanVisualizer from "./content";
import english from "./en.json";
import chinese from "./zh.json";

const project = Projects.algorithms.find(item => item.id === "huffman");

export async function generateMetadata({ params }) {
  const { lang } = await params;
  const dict = await getDictionary(lang);
  return PageMeta({
    title: dict.seo.huffman.title,
    description: dict.seo.huffman.description,
    keywords: dict.seo.huffman.keywords,
    canonicalUrl: `https://gallery.selfboot.cn/${lang}/algorithms/huffman`,
    locale: lang === "zh" ? "zh_CN" : "en_US",
    alternateLocales: [lang === "zh" ? "en_US" : "zh_CN"],
    image: project.images[lang],
    imageAlt: dict.huffman_title,
    imageWidth: 1600,
    imageHeight: 900,
    publishedDate: "2026-12-01T05:25:00.000Z",
    updatedDate: "2026-12-01T05:25:00.000Z",
  });
}

export default async function Page({ params }) {
  const { lang } = await params;
  const dict = await getDictionary(lang);
  const path = `/${lang}/algorithms/huffman`;
  return <article className="min-w-0">
    <PageHeader lang={lang} pathname={path} />
    <p className="mb-4 max-w-3xl leading-6 text-slate-600">{dict.huffman_description}</p>
    <HuffmanVisualizer labels={lang === "zh" ? chinese : english} />
    <BlogMarkdown lang={lang} directory="src/app/[lang]/algorithms/huffman" />
    <JsonLd data={{
      "@context": "https://schema.org", "@type": "LearningResource",
      name: dict.huffman_title, description: dict.seo.huffman.description,
      url: `https://gallery.selfboot.cn${path}`, inLanguage: lang === "zh" ? "zh-CN" : "en",
      image: project.images[lang], learningResourceType: "Interactive simulation",
      interactivityType: "active", isAccessibleForFree: true,
    }} />
    <CommonComments lang={lang} />
  </article>;
}
