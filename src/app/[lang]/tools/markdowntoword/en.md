## How to convert Markdown to an editable Word document

Paste Markdown into the editor or choose **Batch files** and drop in UTF-8 files ending in `.md`, `.markdown` or `.txt`. Convert and download the DOCX. Try the example first to check headings, a table and a fraction.

If a chat app wraps the entire document in triple backticks, remove the outer pair. Otherwise the converter will preserve the whole document as a code block.

### How can I use my own Word template?

1. Save an unencrypted DOCX with named paragraph styles in Word or WPS. You can also download the sample template above.
2. Choose the template and open **Review or change style mapping**. For example, map `#` to your Report Title style and `##` to Chapter Heading. Missing styles use built-in defaults.
3. Review the preview and convert. Each output uses the same styles, theme, paper size and margins. Sample text, comments, headers, footers and existing list numbering stay out of your files. Manually formatting selected text does not define a named style.

### What happens to Markdown formatting?

| Source | Word output |
| --- | --- |
| Headings 1–6 | Styled paragraphs. For a table of contents, use styles with outline levels and insert the contents from the References tab in Word. |
| Numbered lists, bullet lists and tasks | Native numbering, bullets and checkbox symbols. |
| Pipe tables | Editable tables with aligned columns. Check wide tables in Print Preview. |
| Inline code, fenced code and quotes | Monospaced text, code paragraphs and quotation styles. |
| Inline and display math | Common fractions, roots and scripts become editable equations. Unsupported expressions stay as LaTeX with a warning. |
| `![Caption](images/chart.png)` | Add the local chart.png file. PNG and JPEG files are matched by filename. Ambiguous or missing images keep their Markdown reference. |

The preview shows structure and selected style details, with math displayed as source. When mixing prices and math, use `\$5` to force a literal dollar sign. HTML is not executed. Remote images are not fetched. Fonts and page breaks depend on the copy of Word used to open the file.

### Can I convert multiple Markdown files at once?

Image filenames must be unique across the batch. If two files reference `A/logo.png` and `B/logo.png`, the converter keeps both references and shows a warning. Rename the images and update the Markdown, or convert the files in separate batches.

Download individual documents or a ZIP of all successful conversions. Duplicate names get a numeric suffix. To combine chapters, use [Merge Word documents](/en/tools/mergeword) after conversion. To restyle existing DOCX files, use [Apply a Word template](/en/tools/wordformat).
