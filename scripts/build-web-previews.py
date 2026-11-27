"""Build bounded-resolution Web previews without changing original case images.

Run with Python + Pillow after updating the catalog or homepage pictures.
"""
import json
from pathlib import Path
import re

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
OUTPUT = DIST / 'assets/previews'
DECORATIONS = DIST / 'assets/decorations'
OUTPUT.mkdir(parents=True, exist_ok=True)
DECORATIONS.mkdir(parents=True, exist_ok=True)
manifest_path = OUTPUT / 'manifest.json'
previous = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
manifest = {'cases': {}, 'decorations': {}}


def preview(source, target, edge):
    with Image.open(DIST / source) as original:
        image = ImageOps.exif_transpose(original).convert('RGBA')
        background = Image.new('RGB', image.size, 'white')
        background.paste(image, mask=image.getchannel('A'))
        background.thumbnail((edge, edge), Image.Resampling.LANCZOS)
        background.save(target, format='JPEG', quality=86, optimize=True)
        return {'width': background.width, 'height': background.height,
                'bytes': target.stat().st_size}


for item in json.loads((DIST / 'prompts.json').read_text()):
    if not re.fullmatch(r'[a-zA-Z0-9._-]+', item['id']):
        raise RuntimeError(f'Unsafe preview ID: {item["id"]}')
    if max(item['imageWidth'], item['imageHeight']) > 960:
        target = OUTPUT / (item['id'] + '.jpg')
        manifest['cases'][item['id']] = preview(item['image'], target, 960)

html = (DIST / 'index.html').read_text()
for current in set(re.findall(r'src="(assets/[^"<>]+\.(?:jpg|png|webp))"', html)):
    source = previous.get('decorations', {}).get(current, {}).get('source', current)
    relative = 'assets/decorations/' + Path(source).stem + '.jpg'
    dimensions = preview(source, DIST / relative, 360)
    manifest['decorations'][relative] = {'source': source, **dimensions}
    html = html.replace(f'src="{current}"', f'src="{relative}"')
(DIST / 'index.html').write_text(html)
manifest_path.write_text(json.dumps(manifest, indent=2) + '\n')
print(f'Built {len(manifest["cases"])} case previews and '
      f'{len(manifest["decorations"])} small homepage decorations; originals retained.')
