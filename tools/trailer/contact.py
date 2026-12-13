# One frame of every shot, in order: the whole film on a single sheet (build/trailer/contact.jpg).
# Usage, from the repository root: python3 tools/trailer/contact.py
import os
import re
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, '..', '..', 'build', 'trailer')
frames = os.path.join(root, 'frames')

# The order of the film, read from the storyboard so that the sheet cannot drift from the cut.
with open(os.path.join(here, 'storyboard.mjs'), encoding='utf8') as f:
    shots = re.findall(r"^    id: '([a-z]+)',", f.read(), re.M)

cols = 5
rows = (len(shots) + cols - 1) // cols
sheet = Image.new('RGB', (cols * 384, rows * 216), (0, 0, 0))
for i, s in enumerate(shots):
    d = os.path.join(frames, s)
    n = len([f for f in os.listdir(d) if f.endswith('.jpg')])
    im = Image.open(os.path.join(d, '%04d.jpg' % int(n * 0.62))).convert('RGB').resize((384, 216), Image.LANCZOS)
    sheet.paste(im, ((i % cols) * 384, (i // cols) * 216))
out = os.path.join(root, 'contact.jpg')
sheet.save(out, quality=90)
print(out, sheet.size)
