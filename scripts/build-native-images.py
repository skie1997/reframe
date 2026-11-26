"""Build sharp JPG previews in resource subpackages, with a small home package.

Run before sync-content.mjs. Requires Pillow; Web originals stay unchanged.
"""
import json
import shutil
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'dist/prompts.json'
items = json.loads(SOURCE.read_text())
images = {}
packs = []
pack_size = 0
pack_index = -1
MAX_PACK_BYTES = 1_850_000
for item in items:
    with Image.open(ROOT / 'dist' / item['image']) as original:
        image = ImageOps.exif_transpose(original).convert('RGBA')
        background = Image.new('RGB', image.size, 'white')
        background.paste(image, mask=image.getchannel('A'))
        background.thumbnail((640, 640), Image.Resampling.LANCZOS)
        output = BytesIO()
        background.save(output, format='JPEG', quality=76, optimize=True)
        content = output.getvalue()
        if not packs or pack_size + len(content) > MAX_PACK_BYTES:
            pack_index += 1
            pack_size = 0
            packs.append({'name': f'images-{pack_index:02}',
                          'root': f'imagepacks/p{pack_index:02}', 'pages': []})
        relative = Path(packs[-1]['root']) / (item['id'] + '.jpg')
        images[relative] = content
        item['nativeImage'] = relative.as_posix()
        pack_size += len(content)

native = ROOT / 'miniprogram'
# The six small floating decorations do not need the full-size card previews.
# Keep 360px copies for high-density screens; all list/detail previews stay at 640px.
hero_ids = [f'collected-20261125-{number:03}' for number in [1, 2, 7, 13, 3, 4]]
for item in items:
    if item['id'] in hero_ids:
        with Image.open(BytesIO(images[Path(item['nativeImage'])])) as hero:
            hero.thumbnail((360, 360), Image.Resampling.LANCZOS)
            output = BytesIO()
            hero.save(output, format='JPEG', quality=82, optimize=True)
            images[Path('assets') / (item['id'] + '.jpg')] = output.getvalue()
other_bytes = sum(p.stat().st_size for p in native.rglob('*') if p.is_file()
                  and not any(part in {'assets', 'imagepacks'} for part in p.relative_to(native).parts))
total = other_bytes + sum(map(len, images.values()))
if total >= 30 * 1024 * 1024 - 500_000:
    raise RuntimeError(f'Image packages exceed the total budget: {total} bytes')
for folder in ['assets', 'imagepacks']:
    shutil.rmtree(native / folder, ignore_errors=True)
    (native / folder).mkdir()
for relative, content in images.items():
    (native / relative).parent.mkdir(parents=True, exist_ok=True)
    (native / relative).write_bytes(content)
app_path = native / 'app.json'
app = json.loads(app_path.read_text())
app['subPackages'] = packs
app_path.write_text(json.dumps(app, ensure_ascii=False, indent=2) + '\n')
for pack in packs:
    (native / pack['root'] / 'ready.js').write_text('module.exports = true\n')
loaders = ',\n'.join(f'  {json.dumps(pack["name"])}: () => require.async("../{pack["root"]}/ready.js")'
                     for pack in packs)
(native / 'data/image-packs.js').write_text('const packs = ' + json.dumps(packs, indent=2)
    + '\nconst loaders = {\n' + loaders + '\n}\nmodule.exports = { packs, load: name => loaders[name]() }\n')
SOURCE.write_text(json.dumps(items, ensure_ascii=False, indent=2) + '\n')
print(f'Built {len(items)} sharp JPG previews in {len(packs)} packages; total source about {total:,} bytes.')
