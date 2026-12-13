"""通讯阵列 (docs/02 §4.2 指挥): the communications array, two cells square and 26 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/comms.py -- [out.glb]

A slim square lattice mast braced on all four faces, carrying three layers of antenna: a wide dish low
down, a second dish above it turned the other way, and a flat phased panel near the head, with a beacon
burning at the tip. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import catwalk, export_static, foundation, frustum, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/buildings/comms.glb")
SEED = 3203
SIZE = 2
HEIGHT = 26.0

W = 14.4              # the slab; the kerb ring reaches 14.7 m, inside the 16 m limit
DECK = 0.5            # the top of the foundation
BASE = 2.3            # the half width of the lattice at its foot
TOP_A = 0.55          # the half width of the lattice at its head
TOP_Z = 19.0          # where the lattice ends and the mast takes over
LEVELS = 9
STEP = (TOP_Z - DECK) / (LEVELS - 1)


# -- local vocabulary -------------------------------------------------------------------------------


def flat_ring(b, c, r_in, r_out, depth, mat, seg=32):
    """A horizontal annulus."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def half_width(z):
    """The half width of the lattice at height z."""
    t = (z - DECK) / (TOP_Z - DECK)
    return BASE + (TOP_A - BASE) * t


def corners(z):
    """The four feet of the lattice at height z."""
    a = half_width(z)
    return [(-a, -a), (a, -a), (a, a), (-a, a)]


def dish(b, c, r, tilt=40.0, yaw=0.0, mat="metal"):
    """A dish on a yoke: the shell opens toward -Y, raised by tilt degrees."""
    x, y, z = c
    b.cylinder((x, y, z - 0.4), r * 0.16, 0.8, "dark", axis="Z", seg=10)
    with b.xf(tr(x, y, z) @ rot("Z", yaw) @ rot("X", -tilt)):
        frustum(b, (0, 0.25, 0), r, r * 0.22, 0.85, mat, axis="Y", seg=28)
        flat_ring(b, (0, -0.18, 0), r * 0.96, r, 0.1, "dark", seg=28)
        b.cylinder((0, -0.3, 0), r * 0.14, 0.5, "dark", axis="Y", seg=10)
        for a in (90, 210, 330):
            ar = math.radians(a)
            b.tube([(r * 0.85 * math.cos(ar), 0.0, r * 0.85 * math.sin(ar)), (0, -r * 0.55, 0)],
                   0.035, "metal", seg=5)
        b.cylinder((0, -r * 0.62, 0), 0.1, 0.3, "visor", axis="Y", seg=8)


def panel(b, c, w, h, tilt=25.0, yaw=0.0, cols=5, rows=4):
    """A flat phased panel: a frame carrying a grid of light tiles."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("Z", yaw) @ rot("X", -tilt)):
        b.box((0, 0.18, 0), (w, 0.36, h), "dark", bevel=0.0, smooth=False)
        b.box((0, -0.04, 0), (w - 0.5, 0.14, h - 0.5), "metal", bevel=0.0, smooth=False)
        for i in range(cols):
            for j in range(rows):
                x = -w / 2 + 0.5 + (w - 1.0) * (i + 0.5) / cols
                z = -h / 2 + 0.5 + (h - 1.0) * (j + 0.5) / rows
                b.box((x, -0.14, z), ((w - 1.0) / cols - 0.14, 0.1, (h - 1.0) / rows - 0.14),
                      "visor", bevel=0.0, smooth=False)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=DECK)

    # -- the lattice mast: four legs, braced on every face --------------------------------------------
    for i in range(4):
        x0, y0 = corners(DECK)[i]
        x1, y1 = corners(TOP_Z)[i]
        b.tube([(x0, y0, DECK), (x1, y1, TOP_Z)], 0.16, "metal", seg=6)
    for k in range(LEVELS):
        z = DECK + k * STEP
        cs = corners(z)
        for i in range(4):
            a, c = cs[i], cs[(i + 1) % 4]
            b.tube([(a[0], a[1], z), (c[0], c[1], z)], 0.075, "metal", seg=4)
            if k < LEVELS - 1:
                z2 = z + STEP
                cs2 = corners(z2)
                c2, a2 = cs2[(i + 1) % 4], cs2[i]
                # The X brace of the face.
                b.tube([(a[0], a[1], z), (c2[0], c2[1], z2)], 0.055, "metal", seg=4)
                b.tube([(c[0], c[1], z), (a2[0], a2[1], z2)], 0.055, "metal", seg=4)
    # The foot frame: a wider square of beams on the ground.
    for i in range(4):
        a, c = corners(DECK)[i], corners(DECK)[(i + 1) % 4]
        b.tube([(a[0] * 1.25, a[1] * 1.25, DECK), (c[0] * 1.25, c[1] * 1.25, DECK)], 0.2, "metal", seg=6)
    for (x0, y0) in corners(DECK):
        b.tube([(x0 * 1.25, y0 * 1.25, DECK), (x0, y0, DECK + 0.5)], 0.14, "metal", seg=6)

    # -- the first layer: the wide dish -------------------------------------------------------------
    dish(b, (0.0, -2.5, 7.6), 3.0, tilt=38.0)
    b.tube([(0.0, -1.6, 6.4), (0.0, -2.5, 7.6)], 0.13, "metal", seg=6)
    b.box((0.0, -1.5, 6.2), (1.2, 1.2, 0.5), "metal", bevel=0.05, seg=1)
    # The amplifier that feeds it.
    b.box((1.9, -1.2, 6.4), (1.3, 1.6, 1.5), "paint2", bevel=0.06, seg=1)
    b.box((1.9, -2.05, 6.4), (1.0, 0.1, 0.9), "visor", bevel=0.0, smooth=False)

    # -- the second layer: a dish turned away and a horn ------------------------------------------------
    dish(b, (2.9, 0.9, 12.4), 2.1, tilt=52.0, yaw=118.0)
    b.tube([(1.5, 0.3, 11.2), (2.9, 0.9, 12.4)], 0.11, "metal", seg=6)
    b.cylinder((0.0, 2.6, 12.2), 0.5, 1.3, "metal", axis="Y", seg=12)
    b.cylinder((0.0, 3.3, 12.2), 0.72, 0.4, "dark", axis="Y", seg=14)

    # -- the third layer: the flat phased panel --------------------------------------------------------
    panel(b, (0.0, -1.5, 16.4), 3.4, 2.4, tilt=22.0, cols=5, rows=4)
    b.tube([(0.0, -0.6, 15.4), (0.0, -1.5, 16.4)], 0.1, "metal", seg=6)
    b.box((0.0, -0.5, 15.4), (1.0, 1.0, 0.45), "metal", bevel=0.05, seg=1)

    # -- the head: a slim mast and the beacon ----------------------------------------------------------
    # Service platforms: grated decks round the mast at two heights.
    for pz in (9.8, 14.4):
        a = half_width(pz) + 1.5
        for (cx, cy, sx, sy) in ((0.0, -a, 2 * a, 1.2), (0.0, a, 2 * a, 1.2),
                                 (-a, 0.0, 1.2, 2 * a), (a, 0.0, 1.2, 2 * a)):
            catwalk(b, (cx, cy, pz), (sx, sy), rails=0.9)
    # The feed cables climbing the mast.
    for k in range(2):
        off = 0.16 * (k + 1)
        b.tube([(off, off * 0.4, DECK + 3.0), (off * 0.8, off * 0.3, 9.6), (off * 0.5, off * 0.2, 15.4),
                (off * 0.3, off * 0.1, 20.6)], 0.07, "cable", seg=5)
    b.tube([(0.0, 0.0, TOP_Z - 0.3), (0.0, 0.0, 24.2)], 0.17, "metal", seg=6)
    for k in range(3):
        a = math.radians(120 * k + 30)
        b.tube([(0.0, 0.0, 21.4 + k * 0.7), (0.9 * math.cos(a), 0.9 * math.sin(a), 22.2 + k * 0.7)],
               0.05, "metal", seg=4)
    dish(b, (0.9, -0.8, 20.6), 1.15, tilt=62.0, yaw=35.0)
    b.tube([(0.35, -0.3, 19.4), (0.9, -0.8, 20.6)], 0.08, "metal", seg=5)
    b.cylinder((0.0, 0.0, 24.8), 0.4, 1.2, "dark", axis="Z", seg=12)
    b.cylinder((0.0, 0.0, 25.4), 0.32, 0.8, "glow", axis="Z", seg=10)
    b.tube([(0.0, 0.0, 25.7), (0.0, 0.0, 25.9)], 0.06, "metal", seg=5)

    # -- the ground station ---------------------------------------------------------------------------
    b.box((-4.2, 2.6, DECK + 1.1), (3.4, 3.0, 2.2), "paint", bevel=0.06, seg=1)
    b.box((-4.2, 2.6, DECK + 2.3), (3.6, 3.2, 0.3), "metal", bevel=0.04, seg=1)
    b.box((-4.2, 1.05, DECK + 1.3), (2.2, 0.12, 0.7), "visor", bevel=0.0, smooth=False)
    # Cable drums and the trunk that carries the feed up the mast.
    for (cx, cy) in ((4.3, 2.9), (5.4, 1.4)):
        b.cylinder((cx, cy, DECK + 0.7), 0.7, 1.2, "dark", axis="X", seg=14)
        b.cylinder((cx, cy, DECK + 0.7), 0.75, 0.16, "metal", axis="X", seg=14)
    b.tube([(2.2, 1.8, DECK + 0.3), (2.2, 1.8, DECK + 1.6), (1.9, 1.9, DECK + 2.2),
            (1.9, 1.9, DECK + 4.0)], 0.16, "cable", seg=6)
    # Ground lights round the foot.
    for k in range(6):
        a = math.radians(60 * k + 30)
        x, y = 5.4 * math.cos(a), 5.4 * math.sin(a)
        b.cylinder((x, y, DECK + 0.4), 0.09, 0.8, "metal", axis="Z", seg=6)
        lamp(b, (x, y, DECK + 0.85), 0.13, seg=6)
    # The ladder up the first bays.
    for k in range(8):
        b.box((0.0, -half_width(DECK + 1.0) - 0.1, DECK + 0.5 + k * 0.4), (0.6, 0.05, 0.05),
              "metal", bevel=0.0, smooth=False)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.comms", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=3.5)


run(main)
