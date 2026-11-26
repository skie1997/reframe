"""Embed a licensed WOFF subset for headings. Usage: python build-native-font.py FONT.otf.

Requires fonttools. Source: notofonts/noto-cjk, Serif/OTF/SimplifiedChinese/
NotoSerifCJKsc-Regular.otf, licensed under SIL OFL 1.1.
"""
import base64
import json
from io import BytesIO
from pathlib import Path
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
rows = json.loads((root / 'dist/prompts.json').read_text())
text = '复映关于你的一万种可能全部萌宠人像旅行艺术美食空间浏览指令推荐最近收录发现收藏'
text += ''.join(item['title'] for item in rows)
for page in (root / 'miniprogram/pages').rglob('*.wxml'):
    text += page.read_text()
characters = set(text) | {chr(number) for number in range(32, 127)}

font = TTFont(sys.argv[1])
options = subset.Options()
options.name_IDs = ['*']  # Retain copyright and license metadata in the embedded font.
options.layout_features = []
builder = subset.Subsetter(options=options)
builder.populate(text=''.join(sorted(characters)))
builder.subset(font)
missing = {ord(char) for char in text if '\u4e00' <= char <= '\u9fff'} - font.getBestCmap().keys()
if missing:
    raise RuntimeError(f'Missing heading characters: {sorted(missing)}')
names = {1: 'Reframe Serif', 2: 'Regular', 3: 'ReframeSerifSubset-1.0',
         4: 'Reframe Serif Regular', 6: 'ReframeSerif-Regular', 16: 'Reframe Serif', 17: 'Regular'}
for record in font['name'].names:
    if record.nameID in names:
        record.string = names[record.nameID].encode(record.getEncoding())
if 'CFF ' in font:
    cff = font['CFF '].cff
    cff.fontNames = ['ReframeSerif-Regular']
    cff.topDictIndex[0].FamilyName = 'Reframe Serif'
    cff.topDictIndex[0].FullName = 'Reframe Serif Regular'
font.flavor = 'woff'
output = BytesIO()
font.save(output)
encoded = base64.b64encode(output.getvalue()).decode('ascii')
css = ('/* Noto Serif CJK subset, SIL OFL 1.1. See licenses/NotoSerifCJK-OFL.txt. */\n'
       '@font-face{font-family:ReframeSerif;font-style:normal;font-weight:400;'
       'font-display:swap;src:url("data:font/woff;base64,' + encoded + '") format("woff")}\n'
       '.app-root .brand,.app-root .landing-title,.app-root .category,.app-root .drawer-header,.app-root .title{font-family:ReframeSerif,"Songti SC",STSong,serif}\n')
(root / 'miniprogram/typography.wxss').write_text(css)
print(f'Embedded {len(characters)} characters; WOFF {len(output.getvalue()):,} bytes, WXSS {len(css):,} bytes.')
