"use client";

import { usePathname } from "next/navigation";
import React from "react";
import Link from "next/link";
import ClientLanguageSelect from "./LanguageSelect";

const defaultOptions = {
  en: "🇺🇸 English",
  zh: "🇨🇳 简体中文",
};

export default function LanguageSwitcher({ currentLang }) {
  const currentPath = usePathname();
  const languageOptions = /^\/(?:en|zh|zh-TW)\/tools\/datecalculator\/?$/.test(currentPath)
    ? { ...defaultOptions, "zh-TW": "繁體中文" }
    : defaultOptions;
  const alternateLanguages = Object.keys(languageOptions).filter(
    (lang) => lang !== currentLang
  );

  return (
    <div>
      <ClientLanguageSelect
        currentLang={currentLang}
        languageOptions={languageOptions}
      />
      {alternateLanguages.map((lang) => (
        <Link
          key={lang}
          href={currentPath.replace(`/${currentLang}`, `/${lang}`)}
          prefetch={false}
          rel="alternate"
          hrefLang={lang === "zh" ? "zh-CN" : lang}
          className="hidden"
        >
          {languageOptions[lang]}
        </Link>
      ))}
    </div>
  );
}
