import Link from "next/link";
import matter from "gray-matter";
import { getDictionary } from "@/app/dictionaries";
import { postsFiles } from "@/generated/posts-content";

// Group pages by the task a visitor might continue after reading the guide.
const groups = [
  ["tools/svgtopdf", "tools/svgpng", "tools/imagepdf", "tools/mergepdf"],
  ["tools/mergepdf", "tools/splitpdf", "tools/pdforganize", "tools/pdfpagenumber"],
  ["tools/imagepdf", "tools/pdfimage", "tools/pdfcompress", "tools/pdfprintfix"],
  ["tools/pdfaddimage", "tools/pdfsign", "tools/pdfwatermark", "tools/pdfwhiteout"],
  ["tools/pdfprotect", "tools/pdfwatermark", "tools/pdfsign"],
  ["tools/mergeword", "tools/splitword", "tools/wordblankpage", "tools/markdowntoword", "tools/wordformat", "tools/wordimagefix", "tools/wordimages", "tools/wordcompress"],
  ["tools/gendocx", "tools/wordformat", "tools/excelclean"],
  ["tools/signinsheet", "tools/gendocx", "tools/exceldropdown"],
  ["tools/excelclean", "tools/exceldedupe", "tools/excelsplitmerge", "tools/datecalculator", "tools/excelmerge"],
  ["tools/exceldropdown", "tools/excelclean", "tools/excelmerge", "tools/exceldedupe"],
  ["tools/excelmerge", "tools/excelcompare", "tools/exceljson"],
  ["tools/excelcompare", "tools/csvdiff", "tools/exceljson", "tools/jsondiff"],
  ["tools/jsondiff", "tools/yamljson", "tools/jwtdecode"],
  ["tools/wordcount", "tools/textdedupe", "tools/difftext"],
  ["tools/imagecompress", "tools/imagesizeconvert", "tools/imageresize", "tools/imagecrop"],
  ["tools/idphoto", "tools/backgroundremover", "tools/imagecrop", "tools/imagesizeconvert"],
  ["tools/heicconvert", "tools/imageconvert", "tools/pngtoico", "tools/svgpng", "tools/favicon"],
  ["tools/backgroundremover", "tools/imageblur", "tools/imagewatermark", "tools/imagemetadata"],
  ["tools/imagegrid", "tools/subtitles", "tools/imagecompare", "tools/screenshotsize"],
  ["tools/colorpalette", "tools/favicon", "tools/imagesprite"],
  ["tools/tilecalculator", "tools/flooringcalculator", "tools/colorpalette", "tools/imagepdf"],
  ["tools/chartrace", "tools/exceljson", "blog/chartrace"],
  ["games/sliding", "games/unblockme", "games/sokoban", "games/maze"],
  ["games/2048", "games/tetris", "games/snake"],
  ["games/lasermaze", "games/maze", "games/tangram", "games/cube"],
  ["games/sudoku", "games/minesweeper"],
  ["games/gomoku", "games/chess"],
  ["games/minesweeper", "blog/minesweeper", "blog/minesweeper2", "blog/minesweeper3"],
  ["games/sokoban", "blog/sokobansvg"],
  ["games/snake", "blog/snakerules"],
  ["games/gomoku", "blog/gomoku"],
  ["games/maze", "blog/mazegame"],
  ["algorithms/avltree", "algorithms/binarysearchtree", "algorithms/bplustree", "blog/binarysearchtree"],
  ["algorithms/kruskal", "algorithms/dijkstra", "algorithms/astar", "algorithms/bfs_path"],
  ["algorithms/hashtable", "algorithms/hashring", "algorithms/jumphash", "algorithms/bloomfilter"],
  ["algorithms/ratelimit", "algorithms/tokenbucket"],
  ["algorithms/linkedlist", "algorithms/skiplist", "algorithms/lru"],
  ["algorithms/huffman", "algorithms/heap", "algorithms/trie"],
  ["algorithms/kmp", "algorithms/trie"],
  ["algorithms/stack", "algorithms/hanoitower"],
  ["blog/howtoblog", "blog/markdown"],
];

export default async function RelatedPages({ path, lang }) {
  const paths = new Set(groups.filter(group => group.includes(path)).flat());
  paths.delete(path);
  if (!paths.size || !["en", "zh"].includes(lang)) return null;

  const dict = await getDictionary(lang);
  const heading = lang === "en" ? "Related pages" : "相关内容";
  return (
    <nav aria-label={heading} className="mt-8 border-t border-gray-200 pt-5">
      <h2 className="mb-3 text-lg font-semibold">{heading}</h2>
      <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {[...paths].map(target => {
          const [category, id] = target.split("/");
          const title = category === "blog"
            ? matter(postsFiles[`${id}/${lang}.md`]).data.title
            : dict[`${id}_title`];
          return (
            <li key={target}>
              <Link href={`/${lang}/${target}`} prefetch={false} className="text-blue-700 hover:underline">
                {title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
