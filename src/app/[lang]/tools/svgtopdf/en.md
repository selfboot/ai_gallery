## How to convert SVG files or code to a vector PDF

1. Select one or more SVG files, or paste SVG markup. Choose **Add to list and paste another** to queue several drawings from the clipboard.
2. Keep the original canvas size for logos and diagrams. A4 and US Letter pages switch orientation to fit each drawing, scale it proportionally and center it within the margins.
3. Select **Convert to PDF**. Preview each item to compare the sanitized SVG with the rendered PDF. Check the labels, arrows, corners and page edges.
4. Download the selected PDF or get a ZIP of separate files. **Combine into one PDF** puts each completed drawing on a separate page in list order. Use [Merge PDF](/en/tools/mergepdf) to add other documents later.

## Can I keep Chinese characters searchable?

Try the Chinese diagram and convert it. The labels should be centered in the two rounded boxes. Search for “审核” in the downloaded PDF to check the text layer. The example puts its alignment on the parent group, a useful check for diagrams exported by drawing apps.

The default Noto Sans SC font is served by this site. The PDF embeds a subset of the font so ordinary SVG text can be searched and copied. For missing characters or differences in letter spacing, try a matching static TTF or OTF licensed for embedding. One font is applied across the batch. Mixed fonts, bold and italic styling and complex scripts may look different. Letters already converted to paths remain shapes.

## What size will the printed PDF be?

Original size uses 96 pixels per inch. The 480 × 120 px example produces a 127 × 31.75 mm page. Physical units such as mm, cm and inches are converted to PDF points. The viewBox supplies missing dimensions when available. Check the measurements in the file list and print at actual size.

## What should I check before exporting?

- Paths, lines, common shapes and supported gradients stay vector. Embedded JPEG and PNG images remain raster images. Embed linked images in the SVG before conversion.
- Scripts, animation and remote fonts are skipped. Compare complex CSS, filters and masks with the source. Export HTML labels inside foreignObject as SVG text or outlines first.
- For a pixel-based alternative, use [SVG to PNG](/en/tools/svgpng) and then [Images to PDF](/en/tools/imagepdf).
- Conversion runs locally in your browser for up to 30 SVG files of 5 MB each. The converter loads font resources as needed. Your drawings and custom font stay on your device.
