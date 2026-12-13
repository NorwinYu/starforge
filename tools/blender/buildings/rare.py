"""稀有元素提取站 (docs/02 §4.2 资源): the rare element station, three cells square and 20 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/rare.py -- [out.glb]

A slender extraction tower: four stacked stages rise from a hex wellhead, a condenser coil winds round
them, four risers climb the flank into a canted collector head, and a rack of glowing canisters
stands in front of the tower on a cradle frame. The front faces -Y. SF_FAST=1 coarsens the ambient
occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, frustum, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/buildings/rare.glb")
SEED = 3105
SIZE = 3
HEIGHT = 20.0
FOOT = 22.08          # the slab; the kerb ring reaches 22.4 m, inside the 24 m limit

TOWER_X, TOWER_Y = 0.0, 2.6
BASE_R = 2.35          # the tower's radius at its foot
TOP_R = 1.05           # and at its head
STAGES = ((1.7, 5.2), (5.2, 8.6), (8.6, 12.0), (12.0, 16.3))
PH = math.pi / 8       # the octagon's phase


def tower_r(z):
    """The tower's radius at height z."""
    for (z0, z1) in STAGES:
        if z0 <= z <= z1:
            f = (z - z0) / (z1 - z0)
            r0 = BASE_R + (TOP_R - BASE_R) * (z0 - STAGES[0][0]) / (STAGES[-1][1] - STAGES[0][0])
            r1 = BASE_R + (TOP_R - BASE_R) * (z1 - STAGES[0][0]) / (STAGES[-1][1] - STAGES[0][0])
            return r0 + (r1 - r0) * f
    return TOP_R


def poly_prism(b, c, r0, r1, h, mat, n=8, phase=PH, bevel=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, c[2] - h / 2), (r1, c[2] + h / 2)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def canister(b, x, y):
    """A rare element canister: a faceted case with a lit strip up its face."""
    poly_prism(b, (x, y, 2.55), 1.05, 1.05, 4.1, "metal", n=6, phase=math.pi / 6, bevel=0.05)
    poly_prism(b, (x, y, 4.68), 1.12, 0.85, 0.26, "dark", n=6, phase=math.pi / 6)
    poly_prism(b, (x, y, 4.88), 0.9, 0.9, 0.14, "visor", n=6, phase=math.pi / 6)
    poly_prism(b, (x, y, 0.62), 1.15, 1.15, 0.26, "dark", n=6, phase=math.pi / 6)
    # The lit strip and the ribs on the flat that faces the front.
    b.box((x, y - 0.92, 2.55), (0.28, 0.1, 3.6), "glow", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        b.box((x + sx * 0.82, y - 0.5, 2.55), (0.12, 0.3, 3.4), "dark", bevel=0.0, smooth=False)
    b.box((x, y - 0.95, 3.9), (0.6, 0.1, 0.16), "visor", bevel=0.0, smooth=False)


def build(b):
    foundation(b, FOOT, FOOT, depth=4.0, plinth=0.5)

    # -- the wellhead the tower stands on -------------------------------------------------------------------
    poly_prism(b, (TOWER_X, TOWER_Y, 0.95), 4.1, 3.7, 0.9, "paint2", n=8, phase=PH, bevel=0.06)
    poly_prism(b, (TOWER_X, TOWER_Y, 1.52), 3.5, 3.4, 0.24, "metal", n=8, phase=PH)
    poly_prism(b, (TOWER_X, TOWER_Y, 1.72), 3.1, 3.1, 0.2, "dark", n=8, phase=PH)
    poly_prism(b, (TOWER_X, TOWER_Y, 1.86), 2.9, 2.9, 0.12, "visor", n=8, phase=PH)
    # The anchor blocks that hold the tower down.
    for k in range(4):
        a = math.pi / 4 + 2 * math.pi * k / 4
        b.box((TOWER_X + 3.9 * math.cos(a), TOWER_Y + 3.9 * math.sin(a), 0.75),
              (1.3, 1.3, 0.5), "metal", bevel=0.04, seg=1, rot=rot("Z", math.degrees(a)))
        b.box((TOWER_X + 3.9 * math.cos(a), TOWER_Y + 3.9 * math.sin(a), 1.04),
              (0.5, 0.5, 0.12), "glow", bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))

    # -- the four stages of the tower -------------------------------------------------------------------------
    for i, (z0, z1) in enumerate(STAGES):
        r0, r1 = tower_r(z0), tower_r(z1)
        poly_prism(b, (TOWER_X, TOWER_Y, (z0 + z1) / 2), r0, r1, z1 - z0, "paint", n=8,
                   phase=PH, bevel=0.06)
        # The flange that closes the stage.
        poly_prism(b, (TOWER_X, TOWER_Y, z0 + 0.22), r0 + 0.42, r0 + 0.3, 0.44, "metal", n=8,
                   phase=PH, bevel=0.04)
        poly_prism(b, (TOWER_X, TOWER_Y, z0 + 0.24), r0 + 0.34, r0 + 0.34, 0.12, "visor", n=8, phase=PH)
        # The ribs and the window slits.
        for k in range(8):
            a = PH + 2 * math.pi * k / 8
            b.box((TOWER_X + (r0 + 0.05) * math.cos(a), TOWER_Y + (r0 + 0.05) * math.sin(a),
                   (z0 + z1) / 2), (0.14, 0.34, z1 - z0 - 0.9), "metal", bevel=0.0, smooth=False,
                  rot=rot("Z", math.degrees(a)))
        for k in range(2):
            a = math.pi / 2 + k * math.pi
            b.box((TOWER_X + (r0 + 0.12) * math.cos(a), TOWER_Y + (r0 + 0.12) * math.sin(a),
                   (z0 + z1) / 2), (0.12, 0.5, z1 - z0 - 1.8), "visor", bevel=0.0, smooth=False,
                  rot=rot("Z", math.degrees(a)))
        # The service ladder up the back of the tower.
        if i in (0, 2):
            for sx in (-1, 1):
                b.tube([(TOWER_X + sx * 0.45, TOWER_Y + r0 + 0.3, z0 + 0.4),
                        (TOWER_X + sx * 0.45, TOWER_Y + r1 + 0.3, z1 - 0.4)], 0.04, "metal", seg=5)

    # -- the condenser coil winding round the tower -------------------------------------------------------
    pts = []
    for i in range(61):
        f = i / 60
        a = 2 * math.pi * 2.5 * f
        z = 5.4 + f * (11.8 - 5.4)
        r = tower_r(z) + 0.62
        pts.append((TOWER_X + r * math.cos(a), TOWER_Y + r * math.sin(a), z))
    b.tube(pts, 0.17, "metal", seg=6)
    for z in (5.4, 11.8):
        r = tower_r(z) + 0.62
        a = 2 * math.pi * 2.5 * ((z - 5.4) / (11.8 - 5.4))
        b.cylinder((TOWER_X + r * math.cos(a), TOWER_Y + r * math.sin(a), z), 0.3, 0.5,
                   "dark", axis="Z", seg=8)

    # -- the four risers that carry the vapour up to the head ---------------------------------------------
    for k in range(4):
        a = math.radians(45 + 90 * k)
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(TOWER_X + 3.3 * ca, TOWER_Y + 3.3 * sa, 1.9),
                (TOWER_X + 3.3 * ca, TOWER_Y + 3.3 * sa, 14.4),
                (TOWER_X + 2.6 * ca, TOWER_Y + 2.6 * sa, 15.8),
                (TOWER_X + 1.3 * ca, TOWER_Y + 1.3 * sa, 16.6)], 0.24, "metal", seg=8)
        for z in (3.6, 7.2, 10.8):
            b.box((TOWER_X + 3.3 * ca, TOWER_Y + 3.3 * sa, z), (0.7, 0.7, 0.34), "dark",
                  bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
            b.box((TOWER_X + 3.3 * ca, TOWER_Y + 3.3 * sa, z + 0.22), (0.4, 0.4, 0.08), "glow",
                  bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))

    # -- the collector head ------------------------------------------------------------------------------------
    frustum(b, (TOWER_X, TOWER_Y, 16.9), TOP_R + 0.05, 2.6, 1.2, "paint", axis="Z", seg=8)
    poly_prism(b, (TOWER_X, TOWER_Y, 17.3), 2.7, 2.7, 0.16, "visor", n=8, phase=PH)
    frustum(b, (TOWER_X, TOWER_Y, 18.1), 2.5, 0.9, 1.0, "metal", axis="Z", seg=8)
    poly_prism(b, (TOWER_X, TOWER_Y, 18.75), 0.95, 0.8, 0.3, "dark", n=8, phase=PH)
    for k in range(3):
        a = math.radians(30 + 120 * k)
        b.tube([(TOWER_X + 0.8 * math.cos(a), TOWER_Y + 0.8 * math.sin(a), 18.8),
                (TOWER_X + 0.8 * math.cos(a), TOWER_Y + 0.8 * math.sin(a), 19.6)], 0.06, "metal", seg=5)
        b.cylinder((TOWER_X + 0.8 * math.cos(a), TOWER_Y + 0.8 * math.sin(a), 19.68), 0.15, 0.24,
                   "glow", axis="Z", seg=8)

    # -- the rack of canisters in front of the tower ------------------------------------------------------------
    for i, x in enumerate((-5.4, -2.0, 1.4, 4.8)):
        canister(b, x, -6.6)
        # The cradle that holds each canister.
        for sx in (-1, 1):
            b.tube([(x + sx * 1.3, -6.6, 0.5), (x + sx * 1.3, -6.6, 1.1)], 0.09, "metal", seg=6)
        b.box((x, -6.6, 0.55), (3.0, 2.4, 0.2), "dark", bevel=0.0, smooth=False)
    b.box((-0.3, -6.6, 5.1), (12.4, 0.5, 0.4), "metal", bevel=0.0, smooth=False)
    b.box((-0.3, -6.9, 4.98), (11.8, 0.1, 0.1), "visor", bevel=0.0, smooth=False)
    for x in (-5.4, -2.0, 1.4, 4.8):
        b.tube([(x, -6.6, 4.95), (x, -6.6, 4.85)], 0.12, "metal", seg=6)
    # The pipes that draw the element out of the tower into the rack.
    for x in (-5.4, 4.8):
        b.tube([(TOWER_X + 2.6, TOWER_Y - 2.6, 2.6), (x, -4.6, 2.6), (x, -5.5, 2.6)],
               0.16, "cable", seg=8)

    # -- the plant around the wellhead -------------------------------------------------------------------------
    for (bx, by) in ((-7.4, 4.6), (7.0, 6.2)):
        b.chamfer_box((bx, by, 1.5), (2.6, 2.2, 2.0), 0.3, "paint", bevel=0.05)
        b.box((bx, by, 2.62), (2.7, 2.3, 0.22), "metal", bevel=0.0, smooth=False)
        b.box((bx, by - 1.12, 1.8), (1.4, 0.1, 0.7), "screen", bevel=0.0, smooth=False)
        b.box((bx, by - 1.16, 2.4), (2.2, 0.1, 0.12), "visor", bevel=0.0, smooth=False)
    lamp(b, (-7.4, 3.4, 2.4), 0.2, axis="Y")

    # -- the mast and the yard lamps ---------------------------------------------------------------------------
    b.tube([(7.6, -3.4, 0.5), (7.6, -3.4, 4.4)], 0.12, "metal", seg=7)
    b.box((7.6, -3.4, 4.6), (0.6, 0.4, 0.4), "dark", bevel=0.0, smooth=False)
    b.cylinder((7.6, -3.4, 4.9), 0.18, 0.3, "glow", axis="Z", seg=8)
    for (lx, ly) in ((-9.2, -1.0), (9.2, -1.0)):
        b.tube([(lx, ly, 0.5), (lx, ly, 3.4)], 0.1, "metal", seg=6)
        b.box((lx, ly, 3.5), (0.7, 0.3, 0.18), "dark", bevel=0.0, smooth=False)
        b.box((lx, ly - 0.16, 3.4), (0.55, 0.2, 0.08), "lamp", bevel=0.0, smooth=False)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.rare", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.8, max_edge=4.0)


run(main)
