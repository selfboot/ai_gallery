## How to export pictures from a batch of DOCX files

Drop your documents into the box above. Check the previews under each filename, then choose **Download images as ZIP**. For example, if both `Report.docx` and `Proposal.docx` contain `image1.png`, the archive contains both `Report/image1.png` and `Proposal/image1.png`. Documents with the same name get numbered folders.

### What quality will I get?

The ZIP contains the image bytes stored inside Word. A picture resized on the page keeps its embedded resolution. If Word already compressed a photo or discarded cropped areas, the extracted file reflects those changes. A picture reused several times may have only one stored file.

If the extracted picture is complete but only half shows in Word, [check the line spacing and table row height](/en/tools/wordimagefix).

If you need a smaller document for an upload, back up the pictures first. Then [compress the DOCX to a target size](/en/tools/wordcompress) and keep important images at their original quality.

### What about linked pictures and older Word documents?

The tool reads embedded image files in `word/media/`. An image linked only to a website has no embedded file to export. Formats such as EMF and WMF are included even when the browser cannot preview them. For legacy `.doc` or password-protected documents, open the file in Word and save an unencrypted `.docx` copy first.

For a single document, you can also open a copy of the DOCX with a ZIP utility and inspect `word/media/`. To check an export byte for byte, compare the SHA-256 hash of that embedded file with its counterpart in the downloaded ZIP.
