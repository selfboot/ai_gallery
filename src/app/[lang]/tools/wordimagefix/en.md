## Why is only the bottom of a picture visible in Word?

Click beside the picture, right-click the paragraph and open **Paragraph → Indents and Spacing**. Change **Line spacing** from **Exactly** to **At least**. If the picture is inside a table and still looks cut off, check the row height as well.

### Is the picture clipped by spacing or cropped?

| What you see | What to check first |
| --- | --- |
| Only a strip of a pasted screenshot is visible | Select the picture and open **Layout Options**. If it’s **In Line with Text**, check the paragraph spacing. |
| A picture looks fine in the body but gets cut off inside a table | Check the paragraph inside the cell, then the height of the row. |
| The sides of the picture are missing too | Open **Picture Format → Crop** and try dragging the crop handles outward to reveal any hidden areas. |
| You can drag the picture freely and another object covers it | Check text wrapping and stacking order. Floating pictures need manual adjustment. |

### How to change line spacing in Word or WPS

1. Click next to the picture to select just its paragraph. In Word for Windows, you can also open the dialog using the small arrow in the **Paragraph** group on the **Home** tab.
2. Under **Indents and Spacing**, check the fixed line height. For example, a 72 pt inline picture won’t fit on a line fixed at 18 pt.
3. Choose **At least** and leave the value at 18 pt so the line can grow to fit the picture. You can also try **Single**. Confirm the change and check the text above and below the picture.

If the paragraph inherited fixed spacing from a shared style, changing just that paragraph leaves the others alone. See [Microsoft’s guide to paragraph spacing](https://support.microsoft.com/en-us/word/adjust-indents-and-spacing) for the controls in your version of Word.

### What if a picture is still cut off in a Word table?

Right-click the cell, choose **Table Properties → Row**, then clear **Specify height** or set the row height to **At least**. Both the paragraph and the row can limit the same picture. Changing the row affects every cell across it. Check the layout carefully for labels and printed forms.

For a vertically merged cell, the tool compares the picture with the combined height of all rows if each has a fixed height. If the picture still exceeds that limit, choose which row to enlarge in Word. A flexible row prevents a fixed-height warning for the merged cell. Paragraph spacing is checked separately.

## How to fix cut-off pictures in multiple Word documents

1. [Choose one or more unencrypted DOCX files](#tool). Save older DOC files in DOCX format first.
2. Compare the original picture previews with the fixed heights. Paragraph numbers include table cells. When several pictures share one constraint, the preview shows the tallest affected picture.
3. Select the paragraphs or rows to change. Download a copy or a ZIP of the selected documents. Check pagination in Print Preview. The tool changes selected fixed heights to minimum heights in your browser and leaves the image files intact.

**Try the [sample DOCX with clipped pictures](/files/wordimagefix-en.docx).** The first icon is 72 pt tall on a line fixed at 18 pt. The second is 96 pt tall in a table row fixed at 24 pt. Changing line spacing alone leaves the second icon clipped. Select both fixes, then open the downloaded copy to check that both icons are fully visible.

### What if the tool finds no matches?

The tool compares individual inline picture heights with fixed paragraph and row heights in the document body. It cannot reproduce the entire Word layout. Check text boxes, headers, footers, broken links, cell padding and stacked images manually.

Use [Extract Word Images](/en/tools/wordimages) to check the embedded originals. If a page appears at the end after reflow, [check for extra page breaks](/en/tools/wordblankpage).
