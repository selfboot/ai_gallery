## How to compress a Word document to 1 MB, 2 MB or 5 MB

1. [Choose one or more Word files](#tool) in `.docx` format. Each file can be up to 100 MB and must fit within 300 MB when unpacked.
2. Choose 1, 2, 5 or 10 MB per document. For a 500 KB limit, type 500 in **Custom size** and select KB. Use **Automatic** when there is no upload limit.
3. Open **Review pictures**. The largest images appear first. Select **Keep original** for signatures, QR codes or screenshots with small text, then choose **Compress Word files**.
4. Check each document’s actual size and status. Open the thumbnails to compare fine details such as chart labels before downloading.

### Why does a site reject my 1 MB file even though it’s within the limit?

Check the byte limit. This tool counts 1 MB as 1024 KB and 1 KB as 1024 bytes. Some sites count 1 MB as 1,000,000 bytes. For those sites, enter a slightly smaller target under **Custom size**.

| Site limit | Suggested target |
| --- | --- |
| 1 MB (1,000,000 bytes) | 970 KB |
| 2 MB (2,000,000 bytes) | 1940 KB |
| 5 MB (5,000,000 bytes) | 4850 KB |

## How can I keep Word pictures sharp while reducing file size?

If the limit is 5 MB, start with 5 MB. Files already within that limit stay unchanged. For larger documents, the tool first tries lossless DOCX compression. If the result is still too large, it starts with the largest eligible picture and stops once the file fits. It tries to retain JPEG resolution by adjusting quality first.

**Try protecting a picture.** Download the [sample Word document](/files/wordcompress-demo.docx) (about 449 KB). Set a 250 KB limit and compare the edges of the two icons after compression. Now select **Keep original** for `image1.png` and compress again. That picture alone takes about 336 KB, so the second result will exceed the limit. In a report, try protecting just the screenshots with small text and letting the tool compress the photos.

For print or scanned documents, start with **Automatic** and zoom in to check the fine print. In Word for Windows, you can also select a photo, open **Picture Format → Compress Pictures**, check **Apply only to this picture**, choose a resolution and save a copy. See [Microsoft’s guide to reducing Word file size](https://support.microsoft.com/en-us/word/reduce-the-file-size-of-your-word-documents).

## Why is the ZIP over the limit after batch compression?

The limit applies to each output DOCX. Even if three reports are each under 2 MB, their ZIP can exceed 2 MB. Download them separately if the site limits individual attachments.

Files added during compression join the current batch. If you add more files after it finishes, choose **Compress Word files** again. The ZIP button shows how many documents it includes. Unreadable files are skipped. Unchanged originals and copies still over the limit are included. Long names are shortened and duplicates get a numeric suffix.

### Can I still edit the compressed Word file?

The result is an editable DOCX. The tool resizes embedded JPEG and static PNG images or adjusts JPEG quality. It preserves PNG transparency and leaves text, tables, comments, headers, footers, picture references and page layout settings intact. Protecting a picture keeps the original everywhere it appears in that document.

You can [extract the original pictures from Word](/en/tools/wordimages) first as a backup. If part of a picture is cut off, [check paragraph spacing and table row heights](/en/tools/wordimagefix).

### What if my document has no large images and still exceeds the limit?

Text-only documents and already optimized pictures may have little room for savings. Embedded fonts and attachments also take space and are kept intact. If the file doesn’t get smaller, the tool keeps the original. If separate uploads are allowed, try [splitting the Word document](/en/tools/splitword).

### Are my documents uploaded?

The browser compresses and packages your files locally. You can disconnect once the page loads. Use smaller batches for large documents. Save older `.doc` files as DOCX first. For encrypted documents, use an unencrypted copy. Digitally signed packages are skipped.
