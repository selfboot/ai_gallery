# Noto Sans SC Regular

Source: [Google Fonts, Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) · [SIL Open Font License 1.1](./OFL.txt)

NotoSansSC-Regular.woff is a static weight 400 instance of NotoSansSC[wght].ttf. It preserves the source character set. PDFKit embeds only the glyphs used by each drawing. To reproduce the conversion with FontTools 4.69.1, run the following in a directory with the upstream font.

```python
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
font = TTFont("NotoSansSC[wght].ttf")
instantiateVariableFont(font, {"wght": 400}, inplace=True, updateFontNames=True)
font.flavor = "woff"
font.save("NotoSansSC-Regular.woff")
```
