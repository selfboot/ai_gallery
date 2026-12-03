import React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faGithub } from "@fortawesome/free-brands-svg-icons";
import LanguageSwitcher from "@/app/components/LanguageSwitcher";
import ClientActiveLink from "@/app/components/ActiveLink";
import { getDictionary } from "@/app/dictionaries";
import MiniProgramCTA from "@/app/components/MiniProgramCTA";

const categories = ["games", "algorithms", "tools", "blog"];

export default async function Navigation({ lang }) {
  const dict = await getDictionary(lang);
  const directoryLang = lang === "zh-TW" ? "zh" : lang;

  return (
    <nav className="border-b border-gray-200 bg-white md:min-h-[64px] md:border-0 md:shadow-md">
      <div className="container mx-auto px-3 py-1 md:px-4 md:py-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between">
          <ul className="grid grid-cols-[repeat(4,minmax(min-content,1fr))] gap-1 border-b border-gray-100 pb-1 md:-ml-2 lg:-ml-4 md:flex md:gap-2 md:border-0 lg:gap-4 md:pb-0">
            {categories.map((category) => (
              <li key={category}>
                <ClientActiveLink
                  href={`/${directoryLang}/${category}`}
                  activeClassName="block rounded-md bg-blue-50 px-1.5 py-2 text-center text-sm font-semibold text-blue-700 md:rounded md:bg-blue-700 md:px-2 md:text-base lg:px-4 md:font-normal md:text-white"
                  inactiveClassName="block rounded-md px-1.5 py-2 text-center text-sm text-gray-600 hover:bg-gray-100 md:rounded md:px-2 md:text-base lg:px-4 md:hover:bg-gray-200"
                  category={category}
                >
                  <span>{dict[category]}</span>
                </ClientActiveLink>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-x-2 pt-1 md:flex-nowrap md:gap-4 md:pt-0">
            <MiniProgramCTA
              buttonLabel={dict.mini_program_cta_label}
              buttonMobileLabel={dict.mini_program_cta_mobile_label}
              modalTitle={dict.mini_program_modal_title}
              modalDescription={dict.mini_program_modal_description}
              closeLabel={dict.mini_program_modal_close}
              imageAlt={dict.mini_program_modal_title}
              imageSrc="https://slefboot-1251736664.cos.ap-beijing.myqcloud.com/puzzles/puzzles_game_mini_cover_square_small.jpg"
            />
            <div className="ml-auto flex items-center gap-1 md:gap-4">
              <a
                href="https://github.com/selfboot/ai_gallery"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub Star"
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-full text-gray-600 transition hover:text-gray-800 md:border md:border-gray-200 md:px-4 md:py-2 md:hover:border-gray-300"
              >
                <FontAwesomeIcon icon={faGithub} size="lg" />
                <span className="ml-2 hidden md:inline">Star</span>
              </a>
              <LanguageSwitcher currentLang={lang} />
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}
