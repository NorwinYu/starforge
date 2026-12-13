"""机甲工厂 (docs/02 §4.2 生产): the mech factory, three cells square and 16 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/factory.py -- [out.glb]

An open assembly hall: two chamfered wings flank a tall bay with a magnetic cradle and its assembly
beam, and a giant girder gantry straddles the front with a cradle slung from its trolley. SF_FAST=1
coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import facing  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import block, export_static, foundation, lamp, taper  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/buildings/factory.glb")
SEED = 2105
SIZE = 3
HEIGHT = 16.0
FOOT = 21.5


def strut(b, x, y, z, a, length, thick, mat, lean=55.0):
    """A leaning strut: its foot at the given point, leaning inward by the lean angle."""
    with b.xf(tr(x, y, z) @ rot("Z", math.degrees(a) - 90) @ rot("X", lean)):
        b.box((0, 0, length / 2), (thick, thick * 1.15, length), mat, bevel=0.0, smooth=False)


def build(b):
    foundation(b, FOOT, FOOT, depth=4.0, plinth=0.5)

    # -- the hall: two wings, one of them set back a storey, and an open bay between them ------------------
    block(b, (-5.7, 2.6, 5.6), (5.8, 13.0, 10.2), "paint", ch=1.2, bevel=0.08, top=0.97)
    block(b, (5.7, 3.6, 4.6), (5.8, 11.0, 8.2), "paint", ch=1.2, bevel=0.08, top=0.97)
    block(b, (5.7, 4.6, 9.5), (4.4, 8.0, 2.0), "dark", ch=1.0, bevel=0.06)
    # The back of the bay and the header that closes it.
    b.box((0, 8.9, 5.6), (12.4, 0.8, 10.2), "dark", bevel=0.0, smooth=False)
    b.box((0, 2.6, 11.3), (7.0, 13.6, 1.3), "metal", bevel=0.06, seg=1)
    b.box((0, 2.6, 12.05), (7.6, 14.2, 0.2), "dark", bevel=0.0, smooth=False)
    # The portal frame: heavy posts, a lintel and angled haunches.
    for sx in (-1, 1):
        b.box((sx * 3.3, -3.6, 5.4), (0.8, 1.2, 10.6), "metal", bevel=0.05, seg=1)
        b.box((sx * 3.3, -3.6, 10.9), (1.3, 1.5, 0.5), "metal", bevel=0.04, seg=1)
    b.box((0, -3.6, 11.1), (7.6, 1.4, 0.5), "metal", bevel=0.04, seg=1)
    for sx in (-1, 1):
        b.box((sx * 2.1, -3.6, 10.3), (0.6, 1.1, 1.7), "metal", bevel=0.0, smooth=False)
    # Lit bands on the wing fronts and the bay's back wall.
    b.box((-5.7, -3.75, 7.2), (4.2, 0.14, 0.5), "visor", bevel=0.0, smooth=False)
    b.box((5.7, -1.85, 6.2), (4.2, 0.14, 0.5), "visor", bevel=0.0, smooth=False)
    b.box((0, 8.45, 8.4), (7.0, 0.12, 0.34), "visor", bevel=0.0, smooth=False)
    for k in range(3):
        b.box((-2.2 + k * 2.2, 8.42, 4.2), (1.5, 0.1, 2.0), "screen", bevel=0.0, smooth=False)
    # Angled buttress fins on the outer flanks.
    for sx in (-1, 1):
        for yy in (-1.0, 4.0, 8.0):
            with b.xf(facing((sx * 8.55, yy, 4.6), (sx, 0, 0), (0, 0, 1))):
                b.hull([(-1.3, 0, -3.4), (1.3, 0, -3.4), (0.9, 0, 3.4), (-0.9, 0, 3.4),
                        (-0.9, 0.5, -2.8), (0.9, 0.5, -2.8), (0.6, 0.5, 2.8), (-0.6, 0.5, 2.8)],
                       "dark", bevel=0.03)

    # -- the assembly cradle in the bay ---------------------------------------------------------------------
    b.box((0, 1.2, 0.62), (7.0, 10.0, 0.24), "dark", bevel=0.0, smooth=False)
    b.cylinder((0, 1.2, 0.9), 2.5, 0.3, "metal", axis="Z", seg=20)
    with b.xf(tr(0, 1.2, 1.04) @ rot("X", 90)):
        b.ring((0, 0, 0), 2.05, 2.42, 0.06, "visor", seg=24)
    for k in range(4):
        a = math.radians(45 + 90 * k)
        strut(b, 2.1 * math.cos(a), 1.2 + 2.1 * math.sin(a), 1.05, a, 2.2, 0.34, "metal", lean=52.0)
    b.cylinder((0, 1.2, 3.3), 0.85, 4.4, "lamp", axis="Z", seg=14)
    with b.xf(tr(0, 1.2, 5.5) @ rot("X", 90)):
        b.ring((0, 0, 0), 0.6, 0.95, 0.06, "visor", seg=16)

    # -- the gantry: two legs and a deep girder over the front ------------------------------------------------
    for sx in (-1, 1):
        taper(b, (sx * 9.3, -5.6, 0.5), (sx * 9.3, -5.6, 13.4), 2.6, 2.6, 1.5, 1.5, "paint", ch=0.3, bevel=0.06)
        b.box((sx * 9.3, -5.6, 0.66), (3.2, 3.2, 0.34), "metal", bevel=0.04, seg=1)
        b.box((sx * 8.5, -5.6, 12.6), (0.5, 0.5, 1.9), "metal", bevel=0.0, smooth=False)
        b.box((sx * 10.05, -5.6, 12.6), (0.5, 0.5, 1.9), "metal", bevel=0.0, smooth=False)
        b.box((sx * 9.3, -6.35, 6.0), (0.16, 0.12, 5.6), "visor", bevel=0.0, smooth=False)
    b.box((0, -5.6, 14.1), (20.4, 2.6, 0.42), "metal", bevel=0.05, seg=1)
    b.box((0, -5.6, 13.35), (20.4, 0.7, 1.1), "metal", bevel=0.04, seg=1)
    b.box((0, -5.6, 13.0), (20.4, 2.6, 0.42), "metal", bevel=0.05, seg=1)
    b.box((0, -6.95, 14.1), (20.0, 0.14, 0.16), "visor", bevel=0.0, smooth=False)
    # The trolley and the cradle it carries.
    b.box((1.2, -5.6, 13.5), (3.4, 2.2, 1.0), "dark", bevel=0.05, seg=1)
    b.box((1.2, -5.6, 14.35), (2.6, 1.8, 0.3), "metal", bevel=0.0, smooth=False)
    b.tube([(1.2, -5.6, 12.9), (1.2, -5.6, 10.6)], 0.07, "cable", seg=6)
    b.box((1.2, -5.6, 10.3), (2.4, 2.0, 0.6), "metal", bevel=0.05, seg=1)
    for k in range(3):
        a = math.radians(30 + 120 * k)
        strut(b, 1.2 + 1.0 * math.cos(a), -5.6 + 1.0 * math.sin(a), 10.0, a, 1.7, 0.28, "metal", lean=38.0)
    b.cylinder((1.2, -5.6, 9.6), 0.24, 0.3, "glow", axis="Z", seg=8)

    # -- roof plant: a phased array, radiator fins and a comms mast ------------------------------------------
    b.cylinder((-6.4, 6.0, 11.2), 0.22, 1.2, "metal", axis="Z", seg=8)
    with b.xf(tr(-6.4, 6.0, 11.9) @ rot("X", -30)):
        b.box((0, 0, 0), (3.0, 2.2, 0.1), "metal", bevel=0.0, smooth=False)
        for i in range(5):
            for j in range(3):
                b.box((-1.2 + i * 0.6, -0.7 + j * 0.7, 0.08), (0.46, 0.5, 0.06), "dark",
                      bevel=0.0, smooth=False)
    for k in range(4):
        b.box((4.2 + k * 1.5, 8.0, 11.4), (0.14, 3.4, 2.2), "solar", bevel=0.0, smooth=False,
              rot=rot("X", -38))
    b.tube([(7.6, 5.4, 11.0), (7.6, 5.4, 15.2)], 0.11, "metal", seg=8)
    b.box((7.6, 5.4, 15.45), (0.9, 0.9, 0.6), "metal", bevel=0.04, seg=1)
    b.cylinder((7.6, 5.4, 15.85), 0.22, 0.28, "glow", axis="Z", seg=8)

    # Diagonal braces from the gantry legs to the hall header, and a back wall with its pipework.
    for sx in (-1, 1):
        b.tube([(sx * 8.6, -5.6, 12.2), (sx * 4.0, -5.0, 11.4)], 0.17, "metal", seg=6)
    for xx in (-4.2, 4.2):
        b.tube([(xx, 9.35, 0.8), (xx, 9.35, 9.4)], 0.16, "metal", seg=8)
        b.box((xx, 9.3, 9.6), (0.8, 0.5, 0.4), "metal", bevel=0.0, smooth=False)
    b.box((0, 9.3, 5.2), (8.4, 0.16, 0.36), "visor", bevel=0.0, smooth=False)
    for k in range(3):
        b.box((-6.4 + k * 0.9, 8.6, 10.9), (0.4, 0.9, 0.8), "dark", bevel=0.0, smooth=False)

    # -- the service stair and door on the right wing -----------------------------------------------------
    for i in range(12):
        t = i / 11
        b.box((9.0, 0.6 + t * 5.2, 0.72 + t * 4.2), (1.6, 0.4, 0.12), "metal", bevel=0.0, smooth=False)
    b.box((9.0, 3.2, 2.9), (1.7, 5.6, 0.24), "metal", bevel=0.0, smooth=False)
    lamp(b, (8.55, -1.4, 4.6), 0.2, axis="X")


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.factory", b, out_path(DEFAULT_OUT), {"kind": "building", "size": SIZE, "height": HEIGHT},
                  ao_dist=1.6, max_edge=4.0)


run(main)
