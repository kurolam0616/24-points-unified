#!/usr/bin/env python3
"""Rebuild the two bundled fonts so that every character the UI draws exists in
a font we ship — no per-glyph fallback to the OS font.

Why two files: Noto Sans TC has the CJK ideographs and fullwidth punctuation but
no card suits / check marks / arrows; DejaVu Sans has those but no CJK. Canvas
and CSS both fall back per glyph inside one font-family stack, so the pair acts
like one font as long as they do not overlap.

    python3 scripts/font_build.py            # needs fontTools (apt: python3-fonttools)
    node scripts/font_check.mjs              # dependency-free verification (CI)

Sources are cached in .cache/fonts/ and are not committed.
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "fonts"
OUT = ROOT / "src" / "assets" / "fonts"

# The full CJK build, not the "SubsetOTF/TC" one: the subset build omits some
# fullwidth punctuation (？ ：), which then falls back to the OS font.
NOTO = {
    "Regular": "https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/OTF/TraditionalChinese/NotoSansCJKtc-Regular.otf",
    "Bold": "https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/OTF/TraditionalChinese/NotoSansCJKtc-Bold.otf",
}
DEJAVU = {
    "Regular": "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "Bold": "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
}

# Characters produced at runtime rather than written in source.
RUNTIME = (
    "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
    " ,.:;!?()[]{}<>/\\|-+=*_#'\"%&@~^`"
    "×÷−＋－＝"
)


def collect_chars() -> set[str]:
    chars: set[str] = set(RUNTIME)
    for path in (ROOT / "src").rglob("*"):
        if path.suffix not in {".ts", ".css", ".html"}:
            continue
        text = path.read_text(encoding="utf-8")
        for ch in text:
            if ch.isprintable():
                chars.add(ch)
    # index.html sits outside src/
    html = ROOT / "index.html"
    if html.exists():
        chars.update(ch for ch in html.read_text(encoding="utf-8") if ch.isprintable())
    chars.discard(" ")
    return chars


def cmap_of(font_path: Path) -> set[int]:
    from fontTools.ttLib import TTFont

    font = TTFont(str(font_path), lazy=True)
    covered: set[int] = set()
    for table in font["cmap"].tables:
        covered.update(table.cmap.keys())
    font.close()
    return covered


def fetch(url: str, dest: Path) -> Path:
    if dest.exists() and dest.stat().st_size > 1000:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"  download {url.rsplit('/', 1)[-1]} …")
    subprocess.run(["curl", "-sSL", "--max-time", "180", "-o", str(dest), url], check=True)
    return dest


def subset(src: Path, dest: Path, chars: set[str]) -> int:
    text_file = CACHE / f"{dest.stem}.txt"
    text_file.write_text("".join(sorted(chars)), encoding="utf-8")
    subprocess.run(
        [
            sys.executable,
            "-m",
            "fontTools.subset",
            str(src),
            f"--text-file={text_file}",
            f"--output-file={dest}",
            "--layout-features=*",
            "--no-hinting",
            "--desubroutinize",
            "--drop-tables+=DSIG",
            "--name-IDs=*",
            "--recalc-bounds",
        ],
        check=True,
    )
    return dest.stat().st_size


def main() -> int:
    wanted = collect_chars()
    print(f"characters drawn by the UI: {len(wanted)}")

    OUT.mkdir(parents=True, exist_ok=True)
    report = []

    for weight in ("Regular", "Bold"):
        noto_src = fetch(NOTO[weight], CACHE / f"NotoSansTC-{weight}.otf")
        dejavu_src = Path(DEJAVU[weight])
        noto_cov = cmap_of(noto_src)
        dejavu_cov = cmap_of(dejavu_src)

        cjk_chars = {ch for ch in wanted if ord(ch) in noto_cov}
        sym_chars = {ch for ch in wanted if ord(ch) not in noto_cov and ord(ch) in dejavu_cov}
        missing = sorted(ch for ch in wanted if ord(ch) not in noto_cov and ord(ch) not in dejavu_cov)

        cjk_size = subset(noto_src, OUT / f"NotoTC-{weight}.otf", cjk_chars)
        sym_size = subset(dejavu_src, OUT / f"NotoSym-{weight}.ttf", sym_chars)

        report.append((weight, len(cjk_chars), cjk_size, len(sym_chars), sym_size, missing))

    print()
    ok = True
    for weight, ncjk, scjk, nsym, ssym, missing in report:
        print(f"{weight:5} NotoTC {ncjk:4} glyphs {scjk / 1024:6.1f} KB   NotoSym {nsym:3} glyphs {ssym / 1024:5.1f} KB")
        if missing:
            ok = False
            print(f"      MISSING from both fonts: {' '.join(f'{c}(U+{ord(c):04X})' for c in missing)}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
