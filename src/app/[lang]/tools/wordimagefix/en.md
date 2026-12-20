## Why is only the bottom of a picture visible in Word?

An inline picture sits on a line of text. A fixed 18 pt line can clip a 72 pt picture. Select the picture’s paragraph, open **Home → Paragraph → Indents and Spacing**, then change **Exactly** to **At least** or **Single**. With At least, the original height becomes a minimum, so the line can grow.

### Pictures cut off in a table

Right-click the row, choose **Table Properties → Row**, and change the height to **At least** or clear **Specify height**. A picture can be constrained by both its paragraph and its row. Changing the row affects every cell across it. Check the layout carefully for labels and printed forms.

For a vertically merged cell, the tool compares the picture with the combined height of all rows if each has a fixed height. If the picture still exceeds that limit, choose which row to enlarge in Word. A flexible row prevents a fixed-height warning for the merged cell. Paragraph spacing is checked separately.

### How to repair several DOCX files

1. Choose one or more unencrypted DOCX files. Save older DOC files in DOCX format first.
2. Compare the source previews with the fixed heights. Paragraph numbers include table cells. When several pictures share one constraint, the preview shows the tallest affected picture.
3. Select the paragraphs or rows to change. Download a copy or a ZIP of the selected documents. Check pagination in Print Preview. The tool changes selected fixed heights to minimum heights in your browser and leaves the image files intact.

### What if there are no matches?

The check compares individual inline picture heights with fixed paragraph and row heights in the document body. It cannot reproduce the entire Word layout. Check floating objects, text boxes, headers, footers, broken links, cell padding and stacked images manually. For intentional cropping, review **Picture Format → Crop**.

Use [Extract Word Images](/en/tools/wordimages) to check the embedded originals. If a page appears at the end after reflow, [check for extra page breaks](/en/tools/wordblankpage).
