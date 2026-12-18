# Subset Apercu Pro and PT Mono fonts from assets-src/fonts into src/assets/fonts/*.woff2.
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "assets-src/fonts"
OUT_DIR = ROOT / "src/assets/fonts"
OUT_DIR.mkdir(parents=True, exist_ok=True)

UNICODES = (
    "U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,"
    "U+0400-045F,U+0490-0491,U+04B0-04B1,U+2010-2015,U+2018-201E,U+2022,"
    "U+2026,U+2032-2033,U+2039-203A,U+20BD,U+2116,U+2190-2193,U+2212,"
    "U+2248,U+2260,U+2264-2265"
)


def subset_font(name: str, features: str = "kern,liga,lnum,tnum,case,ss01") -> None:
    src_path = SRC_DIR / f"{name}.ttf"
    if not src_path.exists():
        raise FileNotFoundError(f"Missing source font: {src_path}")

    opts = subset.Options(
        flavor="woff2",
        layout_features=features.split(","),
        name_IDs=["*"],
        notdef_outline=True,
        hinting=False,
    )
    out_path = OUT_DIR / f"{name}.woff2"
    with TTFont(src_path) as font:
        subsetter = subset.Subsetter(opts)
        subsetter.populate(unicodes=subset.parse_unicodes(UNICODES))
        subsetter.subset(font)
        font.flavor = "woff2"
        font.save(out_path)
    print(f"{out_path.relative_to(ROOT)}: {out_path.stat().st_size:,} bytes")


if __name__ == "__main__":
    for weight in (400, 500, 700):
        subset_font(f"apercu-{weight}")
    subset_font("pt-mono-700", "kern,liga,case")
