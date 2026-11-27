"""Build self-hosted heading fonts: python build-web-font.py FONT.otf.

Requires fonttools and brotli. Use NotoSerifCJKsc-Regular.otf from
notofonts/noto-cjk (SIL OFL 1.1). No font service is needed at runtime.
"""
import hashlib
from html.parser import HTMLParser
from io import BytesIO
import json
from pathlib import Path
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont


ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
OUTPUT = DIST / 'assets/fonts'


class VisibleText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.ignored = 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'svg'):
            self.ignored += 1

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'svg'):
            self.ignored -= 1

    def handle_data(self, data):
        if not self.ignored:
            self.parts.append(data)


def unicode_ranges(characters):
    points = sorted(map(ord, characters))
    ranges = []
    for point in points:
        if ranges and ranges[-1][1] + 1 == point:
            ranges[-1][1] = point
        else:
            ranges.append([point, point])
    return ','.join(f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}' for a, b in ranges)


source = Path(sys.argv[1])
source_font = TTFont(source, recalcTimestamp=False)
cmap = source_font.getBestCmap()
parser = VisibleText()
html = (DIST / 'index.html').read_text()
parser.feed(html)
ui_text = ''.join(parser.parts) + '全部萌宠人像旅行艺术美食空间推荐最近收录浏览指令暂无结果清除筛选'
ui_characters = set(ui_text) | {chr(point) for point in range(32, 127)}
rows = json.loads((DIST / 'prompts.json').read_text())
title_text = ''.join(row['title'] for row in rows)
missing = {char for char in ui_text + title_text if '\u4e00' <= char <= '\u9fff' and ord(char) not in cmap}
if missing:
    raise RuntimeError(f'Source font lacks Chinese characters: {sorted(missing)}')
ui_characters = {char for char in ui_characters if ord(char) in cmap}
title_characters = {char for char in title_text if ord(char) in cmap} - ui_characters
OUTPUT.mkdir(parents=True, exist_ok=True)
css = ['/* Noto Serif CJK subsets, SIL OFL 1.1. See assets/fonts/OFL.txt. */']
manifest = {'source': 'NotoSerifCJKsc-Regular.otf', 'chunks': []}

for label, characters in [('ui', ui_characters), ('titles', title_characters)]:
    font = TTFont(source, recalcTimestamp=False)
    options = subset.Options()
    options.name_IDs = ['*']
    options.layout_features = []
    builder = subset.Subsetter(options=options)
    builder.populate(text=''.join(sorted(characters)))
    builder.subset(font)
    if not {ord(char) for char in characters} <= font.getBestCmap().keys():
        raise RuntimeError(f'Incomplete {label} subset')
    postscript_name = f'ReframeSerifWeb-{label}'
    names = {1: 'Reframe Serif Web', 2: 'Regular', 3: postscript_name,
             4: f'Reframe Serif Web {label}', 6: postscript_name,
             16: 'Reframe Serif Web', 17: 'Regular'}
    for record in font['name'].names:
        if record.nameID in names:
            record.string = names[record.nameID].encode(record.getEncoding())
    if 'CFF ' in font:
        cff = font['CFF '].cff
        cff.fontNames = [postscript_name]
        cff.topDictIndex[0].FamilyName = 'Reframe Serif Web'
        cff.topDictIndex[0].FullName = names[4]
    assets = {}
    for flavor in ('woff2', 'woff'):
        font.flavor = flavor
        output = BytesIO()
        font.save(output)
        data = output.getvalue()
        digest = hashlib.sha256(data).hexdigest()[:12]
        filename = f'reframe-serif-{label}.{digest}.{flavor}'
        (OUTPUT / filename).write_bytes(data)
        assets[flavor] = filename
        print(f'{label}: {len(characters)} glyphs, {flavor} {len(data):,} bytes')
    css.append('@font-face{font-family:ReframeSerifWeb;font-style:normal;font-weight:400;'
               'font-display:swap;src:'
               f'url("assets/fonts/{assets["woff2"]}") format("woff2"),'
               f'url("assets/fonts/{assets["woff"]}") format("woff");'
               f'unicode-range:{unicode_ranges(characters)}' + '}')
    manifest['chunks'].append({'name': label, 'characters': ''.join(sorted(characters)), **assets})

(OUTPUT / 'OFL.txt').write_text((ROOT / 'licenses/NotoSerifCJK-OFL.txt').read_text())
(OUTPUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
stylesheet = '\n'.join(css) + '\n'
(DIST / 'typography.css').write_text(stylesheet)
version = hashlib.sha256(stylesheet.encode()).hexdigest()[:12]
preload = f'  <link rel="preload" href="assets/fonts/{manifest["chunks"][0]["woff2"]}" as="font" type="font/woff2" crossorigin>\n'
links = preload + f'  <link rel="stylesheet" href="typography.css?v={version}">\n'
links += f'  <link rel="stylesheet" href="style.css?v=fonts-{version}">'
# Generated block replaces itself on subsequent runs, without duplicating links.
html = re.sub(r'  <link rel="preload" href="assets/fonts/[^\n]+\n', '', html)
html = re.sub(r'  <link rel="stylesheet" href="typography\.css[^\n]+\n', '', html)
html, count = re.subn(r'  <link rel="stylesheet" href="style\.css[^"\n]*">', lambda _: links, html)
if count != 1:
    raise RuntimeError('Expected exactly one main stylesheet link')
(DIST / 'index.html').write_text(html)
