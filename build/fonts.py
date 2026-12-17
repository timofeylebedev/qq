# Subset Apercu Pro and PT Mono fonts from assets-src/fonts into src/assets/fonts/*.woff2.
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parent.parent
src, out = root / "assets-src/fonts", root / "src/assets/fonts"
out.mkdir(parents=True, exist_ok=True)
TEXT = "U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2010-2015,U+2018-201E,U+2022,U+2026,U+2032-2033,U+2039-203A,U+20BD,U+2116,U+2190-2193,U+2212,U+2248,U+2260,U+2264-2265"

def make(name, features="kern,liga,lnum,tnum,case,ss01"):
    opts = subset.Options(flavor="woff2", layout_features=features.split(","), name_IDs=["*"], notdef_outline=True, hinting=False)
    font = TTFont(src / f"{name}.ttf")
    s = subset.Subsetter(opts)
    s.populate(unicodes=subset.parse_unicodes(TEXT))
    s.subset(font)
    font.flavor = "woff2"
    font.save(out / f"{name}.woff2")

for w in (400, 500, 700):
    make(f"apercu-{w}")
make("pt-mono-700", "kern,liga,case")
