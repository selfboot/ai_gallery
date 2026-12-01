import fs from "fs";
import path from "path";
import RSS from "rss";
import matter from "gray-matter";

// 修改导入语句
import dynamicChartConfigsModule from '../src/app/[lang]/tools/chartrace/dynamicChartConfigs.js';
const { dynamicChartConfigs } = dynamicChartConfigsModule;
import documentTemplatesModule from '../src/app/[lang]/tools/gendocx/templates.js';
const { documentTemplates } = documentTemplatesModule;

const DOMAIN = "https://gallery.selfboot.cn";
const LANGUAGES = ["en", "zh"];
const TOOL_SEO_ALIASES = {
  awards: "gendocx",
};

function buildLanguageAlternateLinks(url) {
  try {
    const { pathname } = new URL(url);
    const match = pathname.match(/^\/(en|zh|zh-TW)(\/.*)?$/);
    if (!match) return "";

    const route = match[2] || "";
    const taiwan = route === "/tools/datecalculator"
      ? `
  <xhtml:link rel="alternate" hreflang="zh-TW" href="${DOMAIN}/zh-TW${route}" />`
      : "";
    return `
  <xhtml:link rel="alternate" hreflang="en" href="${DOMAIN}/en${route}" />
  <xhtml:link rel="alternate" hreflang="zh-CN" href="${DOMAIN}/zh${route}" />${taiwan}
  <xhtml:link rel="alternate" hreflang="x-default" href="${DOMAIN}/en${route}" />`;
  } catch {
    return "";
  }
}

function makeSitemapUrl({ url, lastmod, changefreq = "weekly", priority = "0.7" }) {
  const lastmodTag = lastmod ? `\n  <lastmod>${lastmod}</lastmod>` : "";
  return `
<url>
  <loc>${url}</loc>${lastmodTag}
  <changefreq>${changefreq}</changefreq>
  <priority>${priority}</priority>${buildLanguageAlternateLinks(url)}
</url>`;
}

function readObjectLiteralFromFile(filePath, exportName) {
  const content = fs.readFileSync(filePath, "utf8");
  const startToken = `export const ${exportName} = `;
  const start = content.indexOf(startToken);
  if (start === -1) return {};

  const braceStart = content.indexOf("{", start + startToken.length);
  let depth = 0;
  for (let index = braceStart; index < content.length; index += 1) {
    const char = content[index];
    if (char === "{") depth += 1;
    if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        const literal = content.slice(braceStart, index + 1);
        return Function(`"use strict"; return (${literal});`)();
      }
    }
  }

  return {};
}

const TOOL_METADATA_DATES = readObjectLiteralFromFile(
  path.join(process.cwd(), "src", "app", "[lang]", "tools", "toolSeoData.js"),
  "TOOL_METADATA_DATES"
);

// 读取字典文件
function getDictionary(lang) {
  const dictPath = path.join(
    process.cwd(),
    "src",
    "app",
    "dictionaries",
    `${lang}.json`
  );
  const dictContent = fs.readFileSync(dictPath, "utf8");
  return JSON.parse(dictContent);
}

function getNestedValue(obj, path) {
  return path.split(".").reduce((acc, part) => acc && acc[part], obj);
}

async function generateSitemapAndRss() {
  const { globby } = await import("globby");
  const sitemapIndexLastmods = {};

  for (const lang of LANGUAGES) {
    const pages = await globby([
      `src/app/[lang]/**/page.js`,
      `!src/app/[lang]/api`,
      `!src/app/[lang]/blog/[slug]`,
    ]);

    // console.log(`Found pages for ${lang}:`, pages);

    let sitemapItems = [];
    let rssItems = [];

    const dict = getDictionary(lang);

    for (const page of pages) {
      // console.log(`Processing page: ${page}`);

      const route = page
        .replace("src/app/[lang]", "")
        .replace("/page.js", "")
        .replace("/index", "");

      if (route === "") {
        continue;
      }

      // console.log(`Route: ${route}`);

      try {
        const content = fs.readFileSync(page, "utf8");
        
        if (route.includes("[chartId]")) {
          // Handle dynamic chart routes
          for (const config of dynamicChartConfigs) {
            const dynamicRoute = route.replace("[chartId]", config.id);
            const metadata = {
              title: dict.seo.chartrace[config.id]?.title || config.title,
              description: dict.seo.chartrace[config.id]?.description || config.description,
              canonicalUrl: `${DOMAIN}/${lang}${dynamicRoute}`,
              publishedDate: config.publishedDate || "2024-10-01T02:00:00.000Z",
              updatedDate: config.updatedDate || "2024-10-03T09:00:00.000Z",
            };

            addToSitemapAndRss(sitemapItems, rssItems, metadata);
          }
        } else if (route.includes("[id]")) {
          // Handle dynamic docx template routes
          for (const template of documentTemplates) {
            const dynamicRoute = route.replace("[id]", template.id);
            const metadata = {
              title: dict[template.id],
              description: dict.gendocx_temp[template.id],
              canonicalUrl: `${DOMAIN}/${lang}${dynamicRoute}`,
              publishedDate: template.publishedDate || "2025-01-08T02:00:00.000Z",
              updatedDate: template.updatedDate || "2025-01-08T09:00:00.000Z",
            };

            addToSitemapAndRss(sitemapItems, rssItems, metadata);
          }
        } else {
          // Existing logic for static routes
          const toolMetadataMatch = content.match(/createToolMetadata\("([^"]+)"/);
          const titleMatch = content.match(/title:\s*([^,\n]+)/);
          const descriptionMatch = content.match(/description:\s*([^,\n]+)/);
          const canonicalUrlMatch = content.match(/canonicalUrl:\s*(`[^`]+`)/);
          const publishedDateMatch = content.match(/publishedDate:\s*"([^"]+)"/);
          const updatedDateMatch = content.match(/updatedDate:\s*"([^"]+)"/);

          if (toolMetadataMatch) {
            const toolId = toolMetadataMatch[1];
            const seoId = TOOL_SEO_ALIASES[toolId] || toolId;
            const dates = TOOL_METADATA_DATES[toolId] || TOOL_METADATA_DATES[seoId] || {};
            const metadata = {
              title: getNestedValue(dict, `seo.${seoId}.title`),
              description: getNestedValue(dict, `seo.${seoId}.description`),
              canonicalUrl: `${DOMAIN}/${lang}${route}`,
              publishedDate: dates.publishedDate || null,
              updatedDate: dates.updatedDate || null,
            };

            addToSitemapAndRss(sitemapItems, rssItems, metadata);
            if (lang === "zh" && toolId === "datecalculator") {
              sitemapItems.push(makeSitemapUrl({ url: `${DOMAIN}/zh-TW${route}`, lastmod: dates.updatedDate }));
            }
          } else if (titleMatch && descriptionMatch) {
            const titleKey = titleMatch[1]
              .trim()
              .replace(/^dict\./, "")
              .replace(/['"]/g, "");
            const descriptionKey = descriptionMatch[1]
              .trim()
              .replace(/^dict\./, "")
              .replace(/['"]/g, "");

            if (titleKey && descriptionKey) {
              const metadata = {
                title: getNestedValue(dict, titleKey),
                description: getNestedValue(dict, descriptionKey),
                canonicalUrl: canonicalUrlMatch
                  ? eval(canonicalUrlMatch[1]).replace("${lang}", lang)
                  : `${DOMAIN}/${lang}${route}`,
                publishedDate: publishedDateMatch ? publishedDateMatch[1] : null,
                updatedDate: updatedDateMatch ? updatedDateMatch[1] : null,
              };

              addToSitemapAndRss(sitemapItems, rssItems, metadata);
            } else {
              console.error("Invalid metadata structure");
            }
          } else {
            console.error("No Meta function call found");
          }
        }
      } catch (error) {
        console.error(`Error processing page ${page}:`, error);
      }
    }

    const blogPosts = await globby([`src/posts/*/${lang}.md`]);

    for (const post of blogPosts) {
      const content = fs.readFileSync(post, "utf8");
      const { data, content: postContent } = matter(content);
      
      const slug = path.basename(path.dirname(post));
      const url = `${DOMAIN}/${lang}/blog/${slug}`;

      const lastmod = new Date(data.date).toISOString().split('.')[0] + '.000Z';

      sitemapItems.push(makeSitemapUrl({
        url,
        lastmod,
        changefreq: "weekly",
        priority: "0.8",
      }));

      // 添加到 RSS
      rssItems.push({
        title: data.title,
        description: data.description || "",
        url: url,
        date: data.date,
        content: postContent
      });
    }

    console.log(`Sitemap items: ${sitemapItems.length}`);
    console.log(`RSS items: ${rssItems.length}`);

    // 生成 sitemap
    const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
  ${sitemapItems.join("")}
</urlset>
`;
    fs.writeFileSync(`public/sitemap-${lang}.xml`, sitemap);
    const itemLastmods = sitemapItems
      .map((item) => item.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1])
      .filter(Boolean)
      .sort();
    sitemapIndexLastmods[lang] = itemLastmods[itemLastmods.length - 1] || new Date().toISOString();

    const getRssFileName = (lang) => lang === 'zh' ? 'rss.xml' : `rss-${lang}.xml`;
    const feed = new RSS({
      title: `${getNestedValue(dict, "seo.index.title")}`,
      description: `${getNestedValue(dict, "seo.index.description")}`,
      feed_url: `${DOMAIN}/${getRssFileName(lang)}`,
      site_url: `${DOMAIN}/${lang}`,
      language: lang,
    });

    rssItems.forEach((item) => feed.item(item));
    const rssFileName = getRssFileName(lang);
    fs.writeFileSync(`public/${rssFileName}`, feed.xml({ indent: true }));
  }

  // 生成 sitemap 索引
  const sitemapIndex = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  ${LANGUAGES.map(
    (lang) => `
    <sitemap>
      <loc>${DOMAIN}/sitemap-${lang}.xml</loc>
      <lastmod>${sitemapIndexLastmods[lang]}</lastmod>
    </sitemap>`
  ).join("")}
</sitemapindex>`;
  fs.writeFileSync("public/sitemap.xml", sitemapIndex);
}

function addToSitemapAndRss(sitemapItems, rssItems, metadata) {
  // console.log("Metadata:", metadata);

  const url = metadata.canonicalUrl;
  const lastmod = metadata.updatedDate || metadata.publishedDate || null;

  // Add to sitemap
  sitemapItems.push(makeSitemapUrl({
    url,
    lastmod,
    changefreq: "weekly",
    priority: "0.7",
  }));

  // Add to RSS
  rssItems.push({
    title: metadata.title,
    description: metadata.description,
    url: url,
    date: lastmod,
  });
}

generateSitemapAndRss();
