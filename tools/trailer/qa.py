# Three frames of every shot, on one sheet per third of the film (build/trailer/qa-1.jpg to qa-3.jpg).
# Usage, from the repository root: python3 tools/trailer/qa.py
import os
import re
from PIL import Image, ImageDraw

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, '..', '..', 'build', 'trailer')
frames = os.path.join(root, 'frames')

# The order of the film, read from the storyboard so that the sheets cannot drift from the cut.
with open(os.path.join(here, 'storyboard.mjs'), encoding='utf8') as f:
    shots = re.findall(r"^    id: '([a-z]+)',", f.read(), re.M)


def pick(s):
    d = os.path.join(frames, s)
    n = len([f for f in os.listdir(d) if f.endswith('.jpg')])
    return [os.path.join(d, '%04d.jpg' % int(n * k)) for k in (0.3, 0.55, 0.8)]


for part in range(3):
    group = shots[part * 9:(part + 1) * 9]
    if not group:
        continue
    tiles = []
    for s in group:
        for f in pick(s):
            im = Image.open(f).convert('RGB').resize((640, 360), Image.LANCZOS)
            dr = ImageDraw.Draw(im)
            dr.text((8, 6), s + ' ' + os.path.basename(f)[:4], fill=(255, 220, 90))
            tiles.append(im)
    cols = 3
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * 640, rows * 360), (20, 20, 20))
    for i, im in enumerate(tiles):
        sheet.paste(im, ((i % cols) * 640, (i // cols) * 360))
    out = os.path.join(root, 'qa-%d.jpg' % (part + 1))
    sheet.save(out, quality=88)
    print(out, sheet.size)
