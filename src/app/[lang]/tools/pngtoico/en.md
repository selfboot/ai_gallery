## How to convert PNG to ICO online and keep transparency

1. Choose a transparent PNG in the [PNG to ICO converter](#converter) or select **Try example** to see how a design looks at small sizes. Images stay in your browser.
2. Choose **Website** for a favicon or **Windows** for a desktop shortcut. Check the 16 px preview first. Look for a clear outline and a checkerboard where you expect transparency.
3. Select **Download ICO**. For example, the **Website** preset turns `logo.png` into one `logo.ico` with 16, 32 and 48 px images inside. The checkerboard only appears in the preview.

Renaming a `.png` file to `.ico` leaves the file format unchanged. The converter draws each size separately and packs the images into one ICO file.

### Can I combine several PNG files into one ICO?

Each source file produces its own ICO. All files in a batch share the same sizes, crop and padding. For example, choose `logo.png` and `logo.svg`, then select **Download icons as ZIP**. The archive contains `logo.ico` and `logo (2).ico`. For one icon with multiple sizes, use one high-resolution image and select all the sizes you need.

## Which ICO sizes should I use for Windows and website favicons?

| Use | Suggested pixels | What to inspect |
| --- | --- | --- |
| Browser tabs and bookmarks | 16, 32, 48 | Check that thin strokes survive at 16 px. |
| Windows shortcuts and folders | 16, 32, 48, 64, 128, 256 | Check larger previews for blurry edges. |
| Single-size icons | Deselect all other sizes | Confirm the remaining size matches your application. |

### Why does my 256 px icon look blurry?

Scaling a 32 × 32 PNG to 256 × 256 enlarges each side eightfold. Start with a sharp square PNG of at least 256 × 256 pixels or use a vector SVG. If only the 16 px preview is hard to read, try removing small text and thickening fine strokes.

### How do I keep the whole logo visible on a transparent background?

For a 512 × 256 logo, set **Padding** to 0% and check the 32 px preview. **Fit entire image** scales the logo to 32 × 16 with 8 transparent pixels above and below. **Crop to square** keeps the central square, which can cut off lettering at the sides. If your PNG already has a white background, [remove the background](/en/tools/backgroundremover) first.

### Can I paste SVG code directly?

Choose **Paste SVG code**, enter a complete `<svg>…</svg>` element and select **Create ICO**. Include a viewBox, embed any linked images and convert custom lettering to paths where possible. SVG input is sanitized. Scripts, external resources and animated effects may be lost. Keep the SVG for future edits because ICO stores raster images.

For separate PNG files use [SVG to PNG](/en/tools/svgpng). For Apple touch icons, a web manifest and HTML tags use the [Favicon Generator](/en/tools/favicon).
