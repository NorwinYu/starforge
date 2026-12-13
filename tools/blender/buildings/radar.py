"""雷达站 (docs/05 M2): the radar station, two cells square and 20 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/radar.py -- [out.glb]

A slender hexagonal tower braced by three canted fins, carrying a fan of phased-array blades that splay
off the mast like the leaves of a flower, with a dish and a ring antenna above them and a faceted bunker
at its foot. The blades face -Y. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, frustum, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/buildings/radar.glb")
SEED = 2108
SIZE = 2
HEIGHT = 20.0

W = 14.3          # the slab; the kerb ring reaches 14.6 m, inside the 14.7 m limit
TY = 1.0          # the tower's centre in Y
TOP = 15.0        # the top of the tower shaft


# -- local vocabulary -------------------------------------------------------------------------------


def poly_prism(b, c, r0, r1, h, mat, n=6, phase=0.0, bevel=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, c[2] - h / 2), (r1, c[2] + h / 2)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def flat_ring(b, c, r_in, r_out, depth, mat, seg=24):
    """A horizontal annulus."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def strut(b, a, c, w0, w1, mat="metal"):
    """A square strut tapering from w0 at a to w1 at c."""
    a, c = Vector(a), Vector(c)
    d = c - a
    up = Vector((0, 0, 1))
    if abs(d.normalized().dot(up)) > 0.95:
        up = Vector((1, 0, 0))
    side = d.cross(up).normalized()
    across = side.cross(d).normalized()
    pts = []
    for p, w in ((a, w0), (c, w1)):
        for s in (-1, 1):
            for t in (-1, 1):
                pts.append(tuple(p + side * (s * w / 2) + across * (t * w / 2)))
    b.hull(pts, mat, bevel=0.02)


def array_blade(b, c, w, h, tilt, yaw, cols=4, rows=3, mat="visor"):
    """A phased-array blade: a chamfered frame carrying a grid of light tiles."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("Z", yaw) @ rot("X", -tilt)):
        # The frame, cut back at the corners so the blade is not a plain rectangle.
        outline = [(-w / 2 + 0.5, -h / 2), (w / 2 - 0.5, -h / 2), (w / 2, -h / 2 + 0.5),
                   (w / 2, h / 2 - 0.5), (w / 2 - 0.5, h / 2), (-w / 2 + 0.5, h / 2),
                   (-w / 2, h / 2 - 0.5), (-w / 2, -h / 2 + 0.5)]
        b.prism([(x, 0.22) for x, z in outline], -w / 2, w / 2, "dark")
        b.prism([(x, -0.06) for x, z in outline], -w / 2 + 0.28, w / 2 - 0.28, "metal")
        for i in range(cols):
            for j in range(rows):
                x = -w / 2 + 0.6 + (w - 1.2) * (i + 0.5) / cols
                z = -h / 2 + 0.6 + (h - 1.2) * (j + 0.5) / rows
                b.box((x, -0.14, z), ((w - 1.2) / cols - 0.2, 0.12, (h - 1.2) / rows - 0.2), mat,
                      bevel=0.0, smooth=False)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=0.4)

    # -- the bunker at the foot of the tower ----------------------------------------------------------
    poly_prism(b, (0, TY, 1.25), 4.4, 3.9, 1.7, "paint", n=6, phase=0.26, bevel=0.06)
    poly_prism(b, (0, TY, 2.35), 4.1, 3.6, 0.4, "metal", n=6, phase=0.26, bevel=0.03)
    poly_prism(b, (0, TY, 0.65), 4.6, 4.5, 0.5, "dark", n=6, phase=0.26, bevel=0.03)
    for k in range(6):
        a = 2 * math.pi * (k + 0.5) / 6
        r = 3.7 * math.cos(math.pi / 6)
        plate_at(b, (r * math.cos(a), TY + r * math.sin(a), 1.25), (math.cos(a), math.sin(a), 0),
                 rect(2.3, 1.3, 0.3), 0.18, "metal", ch=0.05, inset=0.2, rise=0.04, mat2="dark")
    # A lit slit window band around the front of the bunker.
    for k in (4, 5, 0):
        a = 2 * math.pi * (k + 0.5) / 6
        r = 3.7 * math.cos(math.pi / 6)
        b.box((r * math.cos(a), TY + r * math.sin(a), 1.95), (0.22, 1.5, 0.26), "visor",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a) + 90))

    # -- the tower: a slim tapering hexagonal shaft with segment collars -----------------------------
    poly_prism(b, (0, TY, 0.75), 2.3, 2.1, 1.9, "paint", n=6, phase=0.0, bevel=0.05)
    poly_prism(b, (0, TY, 4.5), 1.75, 1.5, 4.7, "paint", n=6, phase=0.0)
    poly_prism(b, (0, TY, 9.2), 1.35, 1.15, 4.7, "paint", n=6, phase=0.0)
    # A flared waist drum, where the team stripe lands.
    poly_prism(b, (0, TY, 7.7), 1.6, 2.3, 2.6, "paint", n=6, phase=0.0, bevel=0.05)
    flat_ring(b, (0, TY, 6.4), 1.55, 2.1, 0.24, "metal", seg=18)
    flat_ring(b, (0, TY, 9.0), 1.9, 2.35, 0.24, "metal", seg=18)
    poly_prism(b, (0, TY, 13.0), 1.05, 0.85, 3.0, "metal", n=6, phase=0.0)
    for z, r in ((1.7, 2.2), (6.6, 1.62), (11.5, 1.25), (14.0, 1.0)):
        flat_ring(b, (0, TY, z), r - 0.08, r + 0.24, 0.26, "metal", seg=18)
    for z, r in ((6.9, 1.66), (11.8, 1.28)):
        flat_ring(b, (0, TY, z), r - 0.02, r + 0.1, 0.12, "visor", seg=18)

    # -- three canted bracing fins tying the shaft to the ground -------------------------------------
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.5
        ca, sa = math.cos(a), math.sin(a)
        pts = []
        for (r, z, w) in ((3.5, 0.4, 1.3), (1.4, 6.6, 0.7)):
            for sr in (-1, 1):
                for st in (-1, 1):
                    rr = r + sr * 0.28
                    pts.append((rr * ca - st * w / 2 * sa, TY + rr * sa + st * w / 2 * ca, z))
        b.hull(pts, "metal", bevel=0.04)
        # A light strip up the inner face of each fin.
        ix, iy = math.cos(a + 0.42), math.sin(a + 0.42)
        b.box((2.6 * ix, TY + 2.6 * iy, 3.4), (0.16, 0.16, 5.4), "visor", bevel=0.0, smooth=False)

    # -- the array fan: three canted blades splaying off the mast ------------------------------------
    array_blade(b, (0, TY - 2.4, 9.2), 5.0, 7.0, 8.0, 0.0, cols=3, rows=4)
    array_blade(b, (-2.6, TY - 1.4, 8.6), 3.0, 4.8, 12.0, 46.0, cols=2, rows=3)
    array_blade(b, (2.6, TY - 1.4, 8.6), 3.0, 4.8, 12.0, -46.0, cols=2, rows=3)
    # The yokes carrying them.
    strut(b, (0, TY - 0.7, 12.4), (0, TY - 2.2, 9.2), 0.36, 0.26, "metal")
    strut(b, (-1.7, TY - 0.5, 11.6), (-2.5, TY - 1.2, 8.6), 0.26, 0.2, "metal")
    strut(b, (1.7, TY - 0.5, 11.6), (2.5, TY - 1.2, 8.6), 0.26, 0.2, "metal")
    strut(b, (0, TY - 0.7, 12.0), (-2.2, TY - 1.0, 8.4), 0.16, 0.12, "cable")
    strut(b, (0, TY - 0.7, 12.0), (2.2, TY - 1.0, 8.4), 0.16, 0.12, "cable")

    # -- the crown: a dish, a ring antenna and the beacon --------------------------------------------
    b.cylinder((0, TY, 13.9), 0.72, 0.5, "dark", axis="Z", seg=12)
    with b.xf(tr(0, TY, 14.1) @ rot("X", -52)):
        frustum(b, (0, 0.1, 0), 1.4, 0.4, 0.5, "metal", axis="Y", seg=20)
        b.cylinder((0, 0.55, 0), 0.24, 0.5, "dark", axis="Y", seg=10)
    flat_ring(b, (0, TY, 14.9), 1.35, 1.8, 0.2, "metal", seg=20)
    for k in range(6):
        a = 2 * math.pi * k / 6
        b.tube([(0.6 * math.cos(a), TY + 0.6 * math.sin(a), 14.9), (1.42 * math.cos(a), TY + 1.42 * math.sin(a), 14.9)],
               0.05, "metal", seg=5)
    b.tube([(0, TY, 15.1), (0, TY, 19.4)], 0.1, "metal", seg=6)
    for k in range(3):
        a = 2 * math.pi * k / 3
        b.tube([(0, TY, 18.5), (0.55 * math.cos(a), TY + 0.55 * math.sin(a), 19.5)], 0.04, "metal", seg=4)
    b.cylinder((0, TY, 19.4), 0.26, 0.5, "glow", axis="Z", seg=8)

    # -- the power plant at the foot ------------------------------------------------------------------
    for i in range(3):
        x = -4.2 + i * 1.5
        b.cylinder((x, TY - 4.6, 1.0), 0.6, 2.0, "paint", axis="Z", seg=12)
        b.cylinder((x, TY - 4.6, 0.35), 0.64, 0.2, "metal", axis="Z", seg=12)
        b.cylinder((x, TY - 4.6, 2.0), 0.64, 0.2, "metal", axis="Z", seg=12)
    b.tube([(-4.2, TY - 4.6, 2.2), (-4.2, TY - 4.6, 3.0), (-1.4, TY - 4.6, 3.0), (-1.4, TY - 2.2, 3.0)],
           0.16, "cable")
    # Lamps around the base.
    for k in range(6):
        a = 2 * math.pi * (k + 0.5) / 6
        x, y = 4.4 * math.cos(a), TY + 4.4 * math.sin(a)
        b.box((x, y, 0.75), (0.22, 0.22, 0.75), "metal", bevel=0.0, smooth=False)
        lamp(b, (x, y, 1.2), 0.16, seg=8)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.radar", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=4.0)


run(main)
