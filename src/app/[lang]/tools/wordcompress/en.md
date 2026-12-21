## How to compress a Word document to 1 MB or 2 MB

1. Choose one or more `.docx` files. Each file can be up to 100 MB, or 300 MB when unpacked.
2. Choose 1, 2, 5 or 10 MB per document. For a 500 KB limit, type 500 in **Custom size** and select KB. Use **Automatic** when there is no upload limit.
3. Open **Review pictures**. The largest images appear first. Select **Keep original** for signatures, QR codes or screenshots with small text, then choose **Compress Word files**.
4. Check the actual file size and the status of each document. Open the thumbnails to compare details before downloading.

Try the [sample Word document](/files/wordcompress-demo.docx) with a 250 KB limit. Then protect its largest picture and run the same test to see how much space that picture needs.

## How does batch DOCX compression work?

The limit applies to each output document. For example, if you compress three reports to 2 MB each, the ZIP can still exceed 2 MB. Here 1 MB equals 1024 KB and 1 KB equals 1024 bytes. Choose a slightly lower limit if the submission site counts in decimal units.

Files added during compression join the current batch. If you add more files after it finishes, choose **Compress Word files** again to process the new ones. The ZIP button shows how many documents it includes. Unreadable files are skipped. Unchanged originals and copies still over the limit are included. Long names are shortened and duplicates get a numeric suffix.

Files already within your limit stay unchanged. For larger documents, the tool first tries lossless DOCX compression. If the result is still too large, it starts with the largest eligible picture and stops once the file fits. It tries to keep JPEG resolution by adjusting quality first.

## Can I still edit the Word file? Will the images lose quality?

The result is an editable DOCX. The compressor resizes embedded JPEG and static PNG images or adjusts JPEG quality. PNG transparency is preserved. It leaves text, tables, comments, headers, footers, picture references and page layout settings intact. Protecting a picture keeps the original everywhere it appears in that document.

Downsizing can blur fine detail. For print or scanned documents, start with Automatic. You can also [extract the original pictures from Word](/en/tools/wordimages) first. If part of a picture is cut off, [check paragraph spacing and table row heights](/en/tools/wordimagefix).

### Why is my compressed file still too large?

Text-only documents and already optimized pictures may have little room for savings. Embedded fonts and attachments also take space and are kept intact. If compression makes a file larger, the tool keeps the original. Try protecting fewer pictures or [split the Word document](/en/tools/splitword) for separate uploads.

### Are my documents uploaded?

Files are processed and packaged in this browser. You can disconnect once the page loads. Use smaller batches for large documents. Save older `.doc` files as DOCX first. For encrypted documents, use an unencrypted copy. Digitally signed packages are skipped.
