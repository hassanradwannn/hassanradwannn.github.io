"""Regenerate the site's WOFF2 assets from the locked Fontsource packages.
Run after npm ci: python -m pip install 'fonttools[woff]' && python scripts/subset-fonts.py
"""
from pathlib import Path
from shutil import copyfile
from fontTools import subset

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'fonts'
OUT.mkdir(parents=True, exist_ok=True)
# Keep printable ASCII, common terminal punctuation, and every character used
# by the site's copy. The browser falls back for other user-entered characters.
GLYPHS = {*range(32, 127), 160, 183, 215, 0x2013, 0x2014, 0x2018, 0x2019,
          0x201c, 0x201d, 0x2026, *range(0x2190, 0x219a)}
for path in (ROOT / 'src').rglob('*'):
    if path.suffix in {'.astro', '.md', '.ts'}:
        GLYPHS.update(map(ord, path.read_text(encoding='utf-8')))
for family, weights in [('silkscreen', (400,)), ('ibm-plex-mono', (400, 500))]:
    package = ROOT / 'node_modules' / '@fontsource' / family
    copyfile(package / 'LICENSE', OUT / f'{family}-OFL.txt')
    for weight in weights:
        source = package / 'files' / f'{family}-latin-{weight}-normal.woff2'
        font = subset.load_font(str(source), subset.Options())
        sub = subset.Subsetter()
        sub.populate(unicodes=GLYPHS)
        sub.subset(font)
        target = OUT / f'{family}-{weight}-v1.woff2'
        font.save(target)
        print(f'{family} {weight}: {source.stat().st_size:,} -> {target.stat().st_size:,} bytes')
