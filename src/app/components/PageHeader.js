// components/PageHeader.js

import React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faCode } from "@fortawesome/free-solid-svg-icons";
import Link from "next/link";
import { getDictionary } from "@/app/dictionaries";
import ShareButtons from "./ShareButtons";
import JsonLd from "./JsonLd";

const SITE_URL = "https://gallery.selfboot.cn";

async function PageHeader({ lang, pathname, title, backHref, backLabel }) {
  const dict = await getDictionary(lang);

  const getTitle = () => {
    if (title) {
      return dict[title] || title;
    }
    const pathSegments = pathname.split("/").filter(Boolean);
    const currentPage = pathSegments[pathSegments.length - 1];
    return dict[`${currentPage}_title`] || currentPage;
  };

  const getCodeLink = () => {
    const pathSegments = pathname.split("/").filter(Boolean);
    const languages = ['zh', 'zh-TW', 'en'];
    const filePathSegments = pathSegments.filter(segment => !languages.includes(segment));
    const filePath = filePathSegments.join("/");
    const baseUrl = "https://github.com/selfboot/ai_gallery/tree/main/src/app/%5Blang%5D";
    return `${baseUrl}/${filePath}/content.js`;
  };

  const getBackLink = () => {
    const pathSegments = pathname.split("/").filter(Boolean);
    pathSegments.pop();
    return `/${pathSegments.join("/")}` || "/";
  };

  const pageTitle = getTitle();
  const codeLink = getCodeLink();
  const backLink = backHref || getBackLink();
  const getBreadcrumbData = () => {
    const pathSegments = pathname.split("/").filter(Boolean);
    const [currentLang, category] = pathSegments;

    if (!currentLang || !category || category === "tools") {
      return null;
    }

    const categoryTitle = dict[`${category}_title`] || category;
    return {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: categoryTitle,
          item: `${SITE_URL}/${currentLang}/${category}`,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: pageTitle,
          item: `${SITE_URL}${pathname}`,
        },
      ],
    };
  };
  const breadcrumbData = getBreadcrumbData();

  return (
    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 w-full mb-6">
      {breadcrumbData ? <JsonLd data={breadcrumbData} /> : null}
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-2xl font-bold">{pageTitle}</h1>
        <div className="flex items-center gap-4">
          {codeLink && (
            <Link
              href={codeLink}
              aria-label={lang === "en" ? "View source code" : lang === "zh-TW" ? "查看原始碼" : "查看源代码"}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 hover:text-blue-700 cursor-pointer flex items-center"
            >
              <FontAwesomeIcon icon={faCode} className="mr-2" />
            </Link>
          )}
          <Link
            href={backLink}
            aria-label={backLabel || (lang === "en" ? "Back" : "返回")}
            className="text-blue-500 hover:text-blue-700 cursor-pointer flex items-center"
          >
            <FontAwesomeIcon icon={faArrowLeft} />
          </Link>
        </div>
      </div>
      <ShareButtons />
    </div>
  );
}

export default PageHeader;
