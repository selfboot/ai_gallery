import { remark } from "remark";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import rehypeSlug from "rehype-slug";
import { visit } from "unist-util-visit";
import matter from "gray-matter";
import { markdownFiles } from "@/generated/markdown-content";
import RelatedPages from "./RelatedPages";
import MobileToolAd from "@/app/components/MobileToolAd";

// 自定义插件来处理图片
function rehypeImageSize() {
  return (tree) => {
    visit(tree, 'element', (node) => {
      if (node.tagName === 'img') {
        node.properties = node.properties || {};
        node.properties.loading = 'lazy';
        node.properties.decoding = 'async';
        node.properties.style = 'max-width: 100%; max-height: 70vh; width: auto; height: auto; object-fit: contain; display: block; margin: 1rem auto;';
      }
    });
  };
}

// Outside the site, the same Markdown still displays a poster linked to its animation.
function rehypeLinkedAnimations() {
  return (tree) => {
    visit(tree, { type: "element", tagName: "a" }, (link) => {
      const href = link.properties.href;
      const [poster] = link.children;
      if (!href?.endsWith(".animated.webp") || link.children.length !== 1 || poster.tagName !== "img") return;
      const source = {
        type: "element", tagName: "source", children: [],
        properties: { media: "(prefers-reduced-motion: no-preference)", srcSet: href },
      };
      link.children = [{ type: "element", tagName: "picture", properties: {}, children: [source, poster] }];
    });
  };
}

export async function markdownToHtml(markdown) {
  const result = await remark()
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeSlug)
    .use(rehypeLinkedAnimations)
    .use(rehypeImageSize)
    .use(rehypeHighlight, { ignoreMissing: true })
    .use(rehypeStringify)
    .process(markdown);
  return result.toString();
}

async function getMarkdownContent(lang, directoryPath) {
  // directoryPath is like "src/app/[lang]/algorithms/bloomfilter"
  // We need to find the key "[lang]/algorithms/bloomfilter/zh.md" in markdownFiles
  const stripped = directoryPath.replace(/^src\/app\//, "");
  const key = `${stripped}/${lang}.md`;

  const fileContents = markdownFiles[key];
  if (!fileContents) {
    console.error(`Markdown not found for key: ${key}`);
    return null;
  }

  try {
    const { data, content } = matter(fileContents);
    const contentHtml = await markdownToHtml(content);
    return {
      contentHtml,
      ...data,
    };
  } catch (error) {
    console.error(`Error processing markdown ${key}:`, error);
    return null;
  }
}

export default async function BlogMarkdown({ lang, directory, guideId }) {
  const markdownContent = await getMarkdownContent(lang, directory);
  if (markdownContent) {
    return (
      <div className="mt-16">
        {directory.includes("/tools/") && <MobileToolAd className="mb-8" />}
        <div className="flex flex-col lg:flex-row lg:gap-8">
          <div className="w-full lg:w-4/5 lg:mr-8">
            <div id={guideId} className="markdown-body scroll-mt-20" dangerouslySetInnerHTML={{ __html: markdownContent.contentHtml }} />
          </div>
          {/* <div className="w-full lg:w-1/5 mt-8 lg:mt-0 lg:sticky lg:top-8">
            <SideAdComponent />
          </div> */}
        </div>
        <RelatedPages path={directory.replace("src/app/[lang]/", "")} lang={lang} />
      </div>
    );
  }
}
