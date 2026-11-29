"""Reuse the Web icon paths as standalone, font-independent mini program SVGs."""
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
symbols = dict(re.findall(r'<symbol id="i-([\w-]+)" viewBox="0 0 24 24">(.*?)</symbol>',
                          (root / 'dist/index.html').read_text()))
names = ['shuffle', 'copy', 'share', 'moon', 'sun', 'info', 'search', 'close', 'grid', 'heart', 'chev']
for theme, color, ink, on_button in [('light', '#6e6961', '#181715', '#fff'),
                                    ('dark', '#aaa9a4', '#f5f5f5', '#111')]:
    directory = root / 'miniprogram/ui-icons' / theme
    directory.mkdir(parents=True, exist_ok=True)
    variants = [(name, symbols[name], color, 'none') for name in names]
    variants += [('grid-active', symbols['grid'], ink, 'none'),
                 ('heart-active', symbols['heart'], ink, 'none'),
                 ('heart-filled', symbols['heart'], ink, ink),
                 ('copy-button', symbols['copy'], on_button, 'none')]
    for name, body, stroke, fill in variants:
        svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" '
               f'fill="{fill}" stroke="{stroke}" stroke-width="1.6" stroke-linecap="round" '
               f'stroke-linejoin="round">{body}</svg>')
        (directory / (name + '.svg')).write_text(svg)
print('Built light and dark icons from the shared Web SVG symbols.')
