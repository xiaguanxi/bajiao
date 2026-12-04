"""Build the bundled serif subset: Noto Serif SC (the Google release of 思源宋体) SemiBold,
GB2312 characters plus ASCII, as WOFF2.

Usage: python scripts/build-serif-subset.py <NotoSerifSC-SemiBold.otf> [output.woff2]
Requires: pip install fonttools brotli
Source font: https://github.com/notofonts/noto-cjk (Serif/SubsetOTF/SC), SIL OFL 1.1.
"""
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / "app/src/main/assets/fonts/bajiao-serif-sc-600.woff2"


def gb2312_chars():
    chars = set(chr(c) for c in range(0x20, 0x7F))
    # GB2312 rows 0xA1-0xA9 hold punctuation and symbols, 0xB0-0xF7 the 6763 hanzi.
    for hi in list(range(0xA1, 0xAA)) + list(range(0xB0, 0xF8)):
        for lo in range(0xA1, 0xFF):
            try:
                chars.add(bytes([hi, lo]).decode("gb2312"))
            except UnicodeDecodeError:
                pass
    # Typographic quotes and marks common in novels.
    chars.update("“”‘’…—–·「」『』《》〈〉【】〔〕、，。！？：；（）～")
    return chars


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    source = Path(sys.argv[1])
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_OUT
    chars = gb2312_chars()
    options = subset.Options()
    options.flavor = "woff2"
    options.hinting = False
    options.desubroutinize = True
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    options.name_languages = [0x409]
    font = TTFont(source)
    subsetter = subset.Subsetter(options)
    subsetter.populate(text="".join(chars))
    subsetter.subset(font)
    out.parent.mkdir(parents=True, exist_ok=True)
    font.flavor = "woff2"
    font.save(out)
    covered = len(set(font.getBestCmap()))
    print(f"{out.relative_to(ROOT) if out.is_relative_to(ROOT) else out}: {out.stat().st_size} bytes, {covered} code points")


if __name__ == "__main__":
    main()
