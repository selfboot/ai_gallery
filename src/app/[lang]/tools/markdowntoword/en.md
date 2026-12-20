## How to convert Markdown to an editable Word document

1. Paste Markdown into the [converter](#converter), or choose **Batch files** to open one or more `.md`, `.markdown` or `.txt` files. Each file must use UTF-8 encoding and can be up to 5 MB.
2. Check the heading levels, lists and tables in the preview. Use the built-in A4 layout or select a DOCX template for your own styles.
3. Select **Convert to Word** or the batch conversion button, then download the `.docx`. You can edit the paragraphs and table cells directly in Word.

### How do I export a ChatGPT response to Word?

Copy the Markdown source, including the `#` headings, `**bold**` markers and table pipes. If the entire preview looks like code, remove the opening and closing lines of triple backticks around the response. Keep the fences around individual code samples. If copying strips the formatting, ask for the response as Markdown source and compare it with these [Markdown examples](/en/blog/markdown).

## How to batch convert MD files to DOCX with a custom Word template

Suppose each team sends a weekly report with `# Project report`, `## Progress` and `## Next steps`. Map those heading levels once to apply the same styles to every report.

1. In Word or WPS, set up named styles for headings and body text and save an unencrypted DOCX. You can also [download the sample Word template](/files/wordformat-company-template.docx).
2. Select **Choose DOCX template**, then **Review or change style mapping**. Map Heading 1 to your report title style and Heading 2 to your section heading style. Changing the font size on selected text alone does not create a named style.
3. Under **Batch files**, add the reports and select a filename to preview it. Convert the batch, then download individual Word files or a ZIP of all successful conversions. Duplicate filenames get a numeric suffix.

The output uses the template’s styles, theme, paper size and margins. Sample text, comments, headers, footers and existing list numbering stay out of the new files. For existing DOCX files, [apply a Word template directly](/en/tools/wordformat). To produce one document from several chapters, unzip the results and [merge the Word documents](/en/tools/mergeword) in reading order.

## What formatting does Markdown to Word preserve?

| Markdown source | Word output |
| --- | --- |
| Headings 1–6 | Styled paragraphs. For a table of contents, choose styles with outline levels and insert the contents from the References tab in Word. |
| Ordered lists, bullets and tasks | Native numbering, bullets and checkbox symbols. |
| Pipe tables | Editable cells. Use `---:` in the separator row to right-align a column of prices or measurements. |
| Inline code, fenced code and quotes | Monospaced text, code paragraphs and quotation styles. |
| LaTeX math | Common fractions, roots, superscripts and subscripts become editable Word equations. |
| Local images | Add the matching PNG, JPG or JPEG files under **Add local images**. |

### Why does the preview show LaTeX source?

Equations are converted when you export the DOCX. Try the fraction `$\frac{3+4+2}{3}=3$` from the [sample documents](#examples). For a display equation, put the opening and closing `$$` on separate lines. Unsupported expressions stay as LaTeX with a warning. To make a dollar sign literal in a price, write `\$5`.

### Why is an image missing from the Word file?

For `![Caption](images/chart.png)`, add the local file named `chart.png`. Remote images are never fetched. If two reports reference `A/logo.png` and `B/logo.png`, the converter keeps both references to avoid mixing up the images. Rename the files and update the paths, or convert the reports separately.

### Does the converter upload my files?

Conversion runs in your browser. Once the page has loaded, you can disconnect, select local documents, images and a template, and export the results. The converter does not execute HTML. Fonts and page breaks depend on the device you use to open the document.
