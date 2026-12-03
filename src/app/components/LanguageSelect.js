"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { setCookie } from "cookies-next";

export default function ClientLanguageSelect({ currentLang, languageOptions }) {
  const pathname = usePathname();

  const handleLanguageChange = (e) => {
    const newLang = e.target.value;
    const currentPathSegments = pathname.split("/").filter(Boolean);

    // Replace the language segment (first segment) with the new language
    // Ensure newLang is a string before assigning (it should be, but good practice)
    currentPathSegments[0] = String(newLang);

    // Construct the new path safely by encoding each segment
    const newPath = `/${currentPathSegments.map(segment => encodeURIComponent(String(segment))).join("/")}`;

    setCookie("NEXT_LOCALE", newLang === "zh-TW" ? "zh" : newLang, { maxAge: 365 * 24 * 60 * 60 }); // 1 year expiry
    // Navigate to the new path
    window.location.href = newPath;
  };

  return (
    <select
      aria-label="Select language"
      value={currentLang}
      onChange={handleLanguageChange}
      className="block min-h-9 w-full rounded-md bg-white px-1 text-sm text-gray-600 focus:border-blue-500 focus:ring-blue-500 md:p-2.5 md:text-right md:text-base md:text-gray-900"
    >
      {Object.entries(languageOptions).map(([code, name]) => (
        <option key={code} value={code}>
          {name}
        </option>
      ))}
    </select>
  );
}
