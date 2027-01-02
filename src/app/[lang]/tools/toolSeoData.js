import Projects from "../../config/project.js";

export const SITE_URL = "https://gallery.selfboot.cn";
export const TOOL_LANGUAGES = ["en", "zh"];

export const TOOL_METADATA_DATES = {
  awards: {
    publishedDate: "2024-10-30T10:00:00.000Z",
    updatedDate: "2026-12-16T00:00:00.000Z",
  },
  backgroundremover: {
    publishedDate: "2026-04-27T13:00:00.000Z",
    updatedDate: "2026-12-28T04:00:00.000Z",
  },
  chartrace: {
    publishedDate: "2024-07-08T02:00:00.000Z",
    updatedDate: "2026-12-16T00:00:00.000Z",
  },
  datecalculator: {
    publishedDate: "2026-12-01T00:00:00.000Z",
    updatedDate: "2026-12-01T00:00:00.000Z",
  },
  excelclean: {
    publishedDate: "2026-04-18T10:00:00.000Z",
    updatedDate: "2026-12-28T09:30:00.000Z",
  },
  exceldropdown: {
    publishedDate: "2026-12-28T09:30:00.000Z",
    updatedDate: "2026-12-28T11:45:00.000Z",
  },
  excelmerge: {
    publishedDate: "2026-12-22T00:00:00.000Z",
    updatedDate: "2026-12-28T09:30:00.000Z",
  },
  excelcompare: {
    publishedDate: "2026-04-17T10:00:00.000Z",
    updatedDate: "2026-04-17T10:00:00.000Z",
  },
  exceldedupe: {
    publishedDate: "2026-04-17T10:00:00.000Z",
    updatedDate: "2026-04-17T10:00:00.000Z",
  },
  exceljson: {
    publishedDate: "2026-04-18T13:00:00.000Z",
    updatedDate: "2026-04-18T13:00:00.000Z",
  },
  excelsplitmerge: {
    publishedDate: "2026-04-18T10:00:00.000Z",
    updatedDate: "2026-04-18T10:00:00.000Z",
  },
  favicon: {
    publishedDate: "2026-04-25T13:00:00.000Z",
    updatedDate: "2026-04-25T13:00:00.000Z",
  },
  gendocx: {
    publishedDate: "2024-10-25T02:00:00.000Z",
    updatedDate: "2026-12-28T11:45:00.000Z",
  },
  heicconvert: {
    publishedDate: "2026-04-24T04:00:00.000Z",
    updatedDate: "2026-04-24T04:00:00.000Z",
  },
  idphoto: {
    publishedDate: "2026-12-28T04:00:00.000Z",
    updatedDate: "2026-12-28T04:00:00.000Z",
  },
  iit: {
    publishedDate: "2026-02-11T08:00:00.000Z",
    updatedDate: "2026-02-11T08:00:00.000Z",
  },
  imagecompress: {
    publishedDate: "2026-04-19T01:00:00.000Z",
    updatedDate: "2026-04-19T01:20:00.000Z",
  },
  imagecompare: {
    publishedDate: "2026-05-05T12:00:00.000Z",
    updatedDate: "2026-05-05T12:00:00.000Z",
  },
  imageconvert: {
    publishedDate: "2026-04-19T01:40:00.000Z",
    updatedDate: "2026-04-19T01:40:00.000Z",
  },
  imagecrop: {
    publishedDate: "2026-04-22T10:00:00.000Z",
    updatedDate: "2026-12-28T04:00:00.000Z",
  },
  imagegrid: {
    publishedDate: "2026-05-05T13:00:00.000Z",
    updatedDate: "2026-05-05T13:00:00.000Z",
  },
  imagemetadata: {
    publishedDate: "2026-04-24T02:00:00.000Z",
    updatedDate: "2026-04-24T02:00:00.000Z",
  },
  imagepdf: {
    publishedDate: "2026-04-18T13:00:00.000Z",
    updatedDate: "2026-04-18T13:00:00.000Z",
  },
  imageresize: {
    publishedDate: "2026-04-21T05:00:00.000Z",
    updatedDate: "2026-04-21T05:00:00.000Z",
  },
  imagesizeconvert: {
    publishedDate: "2026-04-22T09:00:00.000Z",
    updatedDate: "2026-12-28T04:00:00.000Z",
  },
  imagesprite: {
    publishedDate: "2026-04-26T03:00:00.000Z",
    updatedDate: "2026-04-26T03:00:00.000Z",
  },
  imagewatermark: {
    publishedDate: "2026-04-22T15:30:00.000Z",
    updatedDate: "2026-04-22T15:30:00.000Z",
  },
  colorpalette: {
    publishedDate: "2026-05-05T08:00:00.000Z",
    updatedDate: "2026-05-05T08:00:00.000Z",
  },
  csvdiff: {
    publishedDate: "2026-05-07T10:00:00.000Z",
    updatedDate: "2026-05-07T10:00:00.000Z",
  },
  wordcount: {
    publishedDate: "2026-05-05T09:00:00.000Z",
    updatedDate: "2026-05-05T09:00:00.000Z",
  },
  signinsheet: {
    publishedDate: "2026-12-28T11:45:00.000Z",
    updatedDate: "2026-12-28T11:45:00.000Z",
  },
  svgtopdf: {
    publishedDate: "2026-12-24T00:00:00.000Z",
    updatedDate: "2026-12-24T00:00:00.000Z",
  },
  svgpng: {
    publishedDate: "2026-05-05T11:00:00.000Z",
    updatedDate: "2026-05-05T11:00:00.000Z",
  },
  textdedupe: {
    publishedDate: "2026-05-05T10:00:00.000Z",
    updatedDate: "2026-05-05T10:00:00.000Z",
  },
  tilecalculator: {
    publishedDate: "2026-12-29T06:40:00.000Z",
    updatedDate: "2026-12-29T07:58:00.000Z",
  },
  flooringcalculator: {
    publishedDate: "2027-01-02T12:15:00.000Z",
    updatedDate: "2027-01-02T12:15:00.000Z",
  },
  yamljson: {
    publishedDate: "2026-05-05T07:00:00.000Z",
    updatedDate: "2026-05-05T07:00:00.000Z",
  },
  jwtdecode: {
    publishedDate: "2026-05-05T14:00:00.000Z",
    updatedDate: "2026-05-05T14:00:00.000Z",
  },
  jsondiff: {
    publishedDate: "2026-05-07T07:00:00.000Z",
    updatedDate: "2026-05-07T07:00:00.000Z",
  },
  loanrate: {
    publishedDate: "2025-04-28T12:00:00.000Z",
    updatedDate: "2025-05-07T12:00:00.000Z",
  },
  mergepdf: {
    publishedDate: "2026-02-12T10:00:00.000Z",
    updatedDate: "2026-12-16T00:00:00.000Z",
  },
  courtwssd: {
    publishedDate: "2026-06-05T07:00:00.000Z",
    updatedDate: "2026-06-05T07:00:00.000Z",
  },
  mergeword: {
    publishedDate: "2025-07-04T17:00:00.000Z",
    updatedDate: "2026-12-28T03:30:00.000Z",
  },
  pdfaddimage: {
    publishedDate: "2026-04-19T09:00:00.000Z",
    updatedDate: "2026-04-19T09:00:00.000Z",
  },
  pdfcompress: {
    publishedDate: "2026-04-19T08:00:00.000Z",
    updatedDate: "2026-04-19T08:00:00.000Z",
  },
  pdfimage: {
    publishedDate: "2026-04-19T02:00:00.000Z",
    updatedDate: "2026-04-19T02:00:00.000Z",
  },
  pdforganize: {
    publishedDate: "2026-04-18T10:00:00.000Z",
    updatedDate: "2026-04-18T10:00:00.000Z",
  },
  pdfpagenumber: {
    publishedDate: "2026-04-22T10:10:00.000Z",
    updatedDate: "2026-04-22T10:10:00.000Z",
  },
  pdfprotect: {
    publishedDate: "2026-04-26T06:00:00.000Z",
    updatedDate: "2026-04-26T06:00:00.000Z",
  },
  pdfsign: {
    publishedDate: "2026-04-20T02:00:00.000Z",
    updatedDate: "2026-04-20T02:00:00.000Z",
  },
  pdfwatermark: {
    publishedDate: "2026-04-22T13:30:00.000Z",
    updatedDate: "2026-04-22T13:30:00.000Z",
  },
  pdfwhiteout: {
    publishedDate: "2026-04-21T13:59:00.000Z",
    updatedDate: "2026-04-21T13:59:00.000Z",
  },
  pdfprintfix: {
    publishedDate: "2026-05-06T13:00:00.000Z",
    updatedDate: "2026-05-06T13:00:00.000Z",
  },
  qrcodebatch: {
    publishedDate: "2026-05-06T12:00:00.000Z",
    updatedDate: "2026-05-06T12:00:00.000Z",
  },
  retire: {
    publishedDate: "2025-03-27T02:00:00.000Z",
    updatedDate: "2025-03-27T09:00:00.000Z",
  },
  splitpdf: {
    publishedDate: "2026-02-11T10:00:00.000Z",
    updatedDate: "2026-02-11T10:00:00.000Z",
  },
  splitword: {
    publishedDate: "2026-02-11T06:00:00.000Z",
    updatedDate: "2026-12-28T03:30:00.000Z",
  },
  wordcompress: {
    publishedDate: "2026-12-21T00:00:00.000Z",
    updatedDate: "2026-12-28T03:30:00.000Z",
  },
  wordimagefix: {
    publishedDate: "2026-12-20T00:00:00.000Z",
    updatedDate: "2026-12-28T03:30:00.000Z",
  },
  pngtoico: {
    publishedDate: "2026-12-20T00:00:00.000Z",
    updatedDate: "2026-12-28T03:30:00.000Z",
  },
  markdowntoword: {
    publishedDate: "2026-12-20T00:00:00.000Z",
    updatedDate: "2026-12-28T03:30:00.000Z",
  },
  wordblankpage: {
    publishedDate: "2026-12-19T00:00:00.000Z",
    updatedDate: "2026-12-28T03:30:00.000Z",
  },
  wordimages: {
    publishedDate: "2026-11-30T13:00:00.000Z",
    updatedDate: "2026-12-28T03:30:00.000Z",
  },
  wordformat: {
    publishedDate: "2026-06-17T08:00:00.000Z",
    updatedDate: "2026-06-17T08:00:00.000Z",
  },
  subtitles: {
    publishedDate: "2024-07-28T02:00:00.000Z",
    updatedDate: "2025-01-15T09:00:00.000Z",
  },
};

export function getToolDefinition(toolId) {
  return Projects.tools.find((tool) => tool.id === toolId);
}

export function getToolRoute(toolId) {
  return `/tools/${toolId}`;
}

export function getCanonicalUrl(toolId, lang) {
  return `${SITE_URL}/${lang}${getToolRoute(toolId)}`;
}

export function getLocalizedToolImage(toolId, lang) {
  const tool = getToolDefinition(toolId);
  if (tool?.socialImages?.[lang]) return SITE_URL + tool.socialImages[lang];
  if (tool?.localImages?.[lang]) return SITE_URL + tool.localImages[lang];
  return tool?.images?.[lang] || tool?.image || `${SITE_URL}/logo512.png`;
}

export function getToolDates(toolId) {
  return TOOL_METADATA_DATES[toolId] || {};
}

export function getLocale(lang) {
  return { zh: "zh_CN", "zh-TW": "zh_TW", en: "en_US" }[lang];
}

export function getAlternateLocales(lang, toolId) {
  const locales = Object.keys(getLanguageAlternates(toolId)).filter(key => key !== "x-default");
  return locales.map(key => key === "en" ? "en_US" : key.replace("-", "_")).filter(key => key !== getLocale(lang));
}

export function getLanguageAlternates(toolId) {
  return {
    en: getCanonicalUrl(toolId, "en"),
    "zh-CN": getCanonicalUrl(toolId, "zh"),
    ...(toolId === "datecalculator" && { "zh-TW": getCanonicalUrl(toolId, "zh-TW") }),
    "x-default": getCanonicalUrl(toolId, "en"),
  };
}

export function getToolText(toolId, lang, dict) {
  const tool = getToolDefinition(toolId);
  const seo = dict.seo?.[toolId] || {};

  return {
    title: seo.title || dict[tool?.title] || toolId,
    description: seo.description || dict[tool?.description] || "",
    keywords: seo.keywords || "",
    cardTitle: dict[tool?.title] || seo.title || toolId,
    cardDescription: dict[tool?.description] || seo.description || "",
  };
}

export function createToolStructuredData({ toolId, lang, title, description, image }) {
  const canonicalUrl = getCanonicalUrl(toolId, lang);
  const tool = getToolDefinition(toolId);
  const alternateName = tool?.alternateNames?.[lang];
  const routeLabel = lang === "en" ? "Tools" : "工具";

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: title,
        ...(alternateName && { alternateName }),
        description,
        url: canonicalUrl,
        image,
        inLanguage: lang === "zh" ? "zh-CN" : lang,
        applicationCategory: tool?.applicationCategory || "WebApplication",
        operatingSystem: "Any",
        isAccessibleForFree: true,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: routeLabel,
            item: `${SITE_URL}/${lang === "zh-TW" ? "zh" : lang}/tools`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: title,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };
}
