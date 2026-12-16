import { getDictionary } from "@/app/dictionaries";
import { PageMeta } from "@/app/components/Meta";
import PageHeader from "@/app/components/PageHeader";
import CommonComments from "@/app/components/GiscusComments";
import SokobanGallery from "./ClientContent";
import levelsData from "../levels.json";
import extraLevelsData from "./more.json";
import { ELEMENTS, calculateMapId } from "../gameLogic";
import { ScopedI18nProvider } from "@/app/i18n/scoped";

function deduplicateAndSortLevels(levels) {
  const duplicates = new Map();
  const uniqueLevels = new Map();

  levels.forEach((level, index) => {
    const mapId = calculateMapId(level);
    if (!uniqueLevels.has(mapId)) {
      uniqueLevels.set(mapId, level);
    } else {
      if (!duplicates.has(mapId)) {
        duplicates.set(mapId, []);
      }
      duplicates.get(mapId).push(index);
    }
  });

  if (duplicates.size > 0) {
    console.log("Found duplicate maps:");
    duplicates.forEach((indices, mapId) => {
      console.log(`MapId ${mapId} appears at indices: ${indices.join(", ")}`);
    });
  }

  return [...uniqueLevels.values()].sort((a, b) => {
    const sizeA = a.length * a[0].length;
    const sizeB = b.length * b[0].length;
    if (sizeA !== sizeB) {
      return sizeA - sizeB;
    }

    const targetsA = a.flat().filter((cell) => cell === ELEMENTS.TARGET || cell === ELEMENTS.PLAYER_ON_TARGET).length;
    const targetsB = b.flat().filter((cell) => cell === ELEMENTS.TARGET || cell === ELEMENTS.PLAYER_ON_TARGET).length;
    return targetsA - targetsB;
  });
}

export async function generateMetadata(props) {
  const params = await props.params;

  const {
    lang
  } = params;

  const dict = await getDictionary(lang);
  return {
    ...PageMeta({
      title: dict.seo.sokoban_more.title,
      description: dict.seo.sokoban_more.description,
      keywords: dict.seo.sokoban_more.keywords,
      canonicalUrl: `https://gallery.selfboot.cn/${lang}/games/sokoban/more`,
      publishedDate: "2024-11-20T04:00:00.000Z",
      updatedDate: "2024-11-20T04:10:00.000Z",
    }),
    alternates: {
      canonical: `https://gallery.selfboot.cn/${lang}/games/sokoban/more`,
      languages: {
        "en": "https://gallery.selfboot.cn/en/games/sokoban/more",
        "zh-CN": "https://gallery.selfboot.cn/zh/games/sokoban/more",
        "x-default": "https://gallery.selfboot.cn/en/games/sokoban/more",
      },
    },
  };
}

export default async function SokobanGalleryPage(props) {
  const params = await props.params;

  const {
    lang
  } = params;

  const levels = deduplicateAndSortLevels([...levelsData.levels, ...extraLevelsData]);
  const dict = await getDictionary(lang);
  return (
    <>
      <PageHeader lang={lang} pathname={`/${lang}/games/sokoban/more`} title="sokoban_more_title" />
      <p className="mb-5 leading-7 text-gray-700">{dict.seo.sokoban_more.description}</p>
      <ScopedI18nProvider locale={lang} scope="games/sokoban/more"><SokobanGallery levels={levels} /></ScopedI18nProvider>
      <CommonComments lang={lang} />
    </>
  );
}
