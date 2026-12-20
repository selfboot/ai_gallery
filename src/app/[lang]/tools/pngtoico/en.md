## How to convert PNG to ICO

Choose a PNG, select **Website** or **Windows**, then download your ICO. Each source file becomes one icon containing every selected size. When you download a batch as a ZIP, duplicate names get a number so both icons are kept.

Renaming a PNG does not create an ICO directory. This converter draws each size separately and packs those images into a single file. The checkerboard represents transparency and stays out of the downloaded icon.

### Can I paste SVG code directly?

Choose **Paste SVG code**, enter a complete `<svg>…</svg>` element and select **Create ICO**. Include a viewBox, embed any linked images and convert custom lettering to paths where possible. SVG input is sanitized. Scripts, external resources and animated effects may be lost. Keep the SVG for future edits because ICO stores raster images.

### Which sizes should I include?

| Use | Suggested pixels | What to inspect |
| --- | --- | --- |
| Browser tabs and bookmarks | 16, 32, 48 | Check that thin strokes survive at 16 px. |
| Windows shortcuts and folders | 16, 32, 48, 64, 128, 256 | Check larger previews for blurry edges. |
| Single-size icons | Deselect all other sizes | Confirm the remaining size matches your application. |

### How do I keep the whole logo visible?

**Fit entire image** adds transparent space to the shorter side. **Crop to square** trims both ends of the longer side. Use padding to keep artwork away from the edge. If your PNG already has a white background, [remove the background](/en/tools/backgroundremover) first.

For separate PNG files use [SVG to PNG](/en/tools/svgpng). For Apple touch icons, a web manifest and HTML tags use the [Favicon Generator](/en/tools/favicon).
