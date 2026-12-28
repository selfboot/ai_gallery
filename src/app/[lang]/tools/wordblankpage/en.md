## How to delete a blank page in Word

On the **Home** tab, select **¶** to show formatting marks. Press **Ctrl + Shift + 8** on Windows or **Command + 8** on Mac. If the last page contains just one ¶, set its font size to 1 pt. If there are two consecutive page breaks between chapters, remove just one.

| What you see | What to do in Word |
| --- | --- |
| Several empty paragraphs marked ¶ | Select the extra empty paragraphs and press Backspace. Keep the final paragraph mark Word needs. |
| A single ¶ after a table | Reduce the font size and spacing of the final paragraph using the steps below. |
| Page Break | Select the extra manual break and press Delete. A single manual break at the end can also create a blank page. |
| Section Break (Next Page, Odd Page or Even Page) | Check where the next section should start, especially for double-sided printing. Deleting the break can change headers, footers and numbering. |

### Why can’t I delete the last blank page after a table?

Word requires a final paragraph. If a table fills the page, even an empty paragraph can spill onto the next one. Backspace alone won’t remove that required paragraph.

1. Show formatting marks and select only the **¶** after the table. Leave the table contents unselected.
2. Type **1** in the font size box on the **Home** tab and press Enter. Open **Paragraph** and set spacing before and after to zero. If the mark still spills over, set line spacing to **Exactly** 1 pt.
3. If you see a small square beside the ¶, open **Paragraph → Line and Page Breaks**. Clear **Page break before** if selected, then check Print Preview.
4. If there is no room even for 1 pt, shorten the last table row slightly or reduce the bottom margin if your layout allows it.

The **Final paragraph after a table** fix keeps that paragraph, sets the font size and line spacing to 1 pt and clears extra paragraph spacing. [Microsoft’s guide to blank pages in Word](https://support.microsoft.com/en-us/word/remove-blank-page-section-break) also covers end paragraphs and section breaks.

### What causes a blank page in the middle of a Word document with no manual page break?

- **The next chapter starts on an odd page.** If one chapter ends on page 3, an Odd Page section break leaves page 4 blank and starts the next chapter on page 5. If you only need a fresh page, place the cursor in the next section and choose **Page Setup → Layout → Section start → New page**. Keep the odd-page setting if your print layout requires it.
- **A heading jumps to the next page.** Select it and check **Page break before** under **Paragraph → Line and Page Breaks**. If a whole block of text moves together, also check **Keep with next** and **Keep lines together**. Change one setting at a time and preview the result.

If the gap appeared after [merging Word files](/en/tools/mergeword), review the section settings from the source documents. To save chapters separately, use the [Word splitter](/en/tools/splitword).

## How to remove blank pages from several DOCX files

1. [Choose one or more unencrypted DOCX files](#tool) or try the [sample document with a blank page](/files/wordblankpage-en.docx).
2. Check the text around each suggested change. In the sample, select **Consecutive page breaks** between “Project overview” and “Deliverables” to keep just one page break. Leave intentional cover pages and signature spaces unchecked.
3. Download an editable DOCX copy or save the selected documents in a ZIP. Your originals stay intact. Check chapter starts, tables and page numbers in Word’s print preview.

### Why did the tool miss a blank page?

Fonts, paper size and printer settings affect pagination. The tool counts body paragraphs and tables to identify locations. Check actual page numbers in Word’s print preview. It preserves section breaks, single breaks between chapters and complex content such as pictures and bookmarks. In the middle of a document, it flags groups of at least three plain empty paragraphs.
