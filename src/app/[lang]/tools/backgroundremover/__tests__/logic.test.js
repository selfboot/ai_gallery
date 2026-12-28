import PizZip from "pizzip";
import { makeTransparentPngName, makeUniqueNames } from "../logic";

describe("backgroundremover logic", () => {
  test("photos with the same base name get different output names", () => {
    const names = ["photo.jpg", "photo.png", "photo.webp"].map(makeTransparentPngName);
    expect(names).toEqual(Array(3).fill("photo_background_removed.png"));
    expect(makeUniqueNames(names)).toEqual([
      "photo_background_removed.png",
      "photo_background_removed_2.png",
      "photo_background_removed_3.png",
    ]);
  });

  test("a suffix does not collide with a later real name", () => {
    expect(makeUniqueNames(["a.png", "a.png", "a_2.png"])).toEqual(["a.png", "a_2.png", "a_2_2.png"]);
  });

  test("names differing only by case stay separate", () => {
    expect(makeUniqueNames(["A.png", "a.png"])).toEqual(["A.png", "a_2.png"]);
  });

  test("hidden files keep distinct names", () => {
    const names = [".photo", ".scan"].map(makeTransparentPngName);
    expect(makeUniqueNames(names)).toEqual(["image_background_removed.png", "image_background_removed_2.png"]);
  });

  test("zip keeps every file", () => {
    const zip = new PizZip();
    makeUniqueNames(["x.png", "x.png"]).forEach((name, index) => zip.file(name, `file${index}`));
    expect(Object.keys(zip.files).sort()).toEqual(["x.png", "x_2.png"]);
  });
});
