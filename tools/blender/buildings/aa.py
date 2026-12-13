"""防空阵列 (docs/02 §4.2 防御): the anti-air array, two cells square and 16 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/aa.py -- [out.glb]

A hexagonal pad carries two towers. The short forward pylon holds a quad launcher box, traversed to the
left and tilted up at 50 degrees, with its four cells open and a small round missile in each; behind it the
slender mast carries a rotating search head with a phased blade. Reload racks and floodlights stand round
the pad. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, lamp, ladder  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../build/tmp/aa.glb")
SEED = 3303
SIZE = 2
HEIGHT = 16.0
W = SIZE * 8 * 0.92        # the slab; the kerb ring reaches 15.0 m, inside the 16 m limit

BOX_TILT = 50.0            # the launcher box points up and forward at this angle
BOX_YAW = -48.0            # and is traversed off the axis, so the box reads from the front too
BOX_PY, BOX_PZ = 2.9, 6.9  # the pivot the box turns on, on top of the launcher pylon
MAST_Y = -2.4              # the radar tower stands behind the launcher
MAST_TOP = 12.2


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
    """A horizontal annulus: a collar or a light ring."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=0.4)

    # -- the pad: a hexagonal emplacement ---------------------------------------------------------------
    poly_prism(b, (0, 0, 0.65), 6.0, 5.85, 0.5, "dark", n=6, phase=0.26, bevel=0.05)
    poly_prism(b, (0, 0, 1.5), 5.6, 5.15, 1.2, "paint", n=6, phase=0.26, bevel=0.07)
    poly_prism(b, (0, 0, 2.3), 5.35, 5.05, 0.4, "metal", n=6, phase=0.26, bevel=0.04)
    flat_ring(b, (0, 0, 2.12), 4.85, 5.05, 0.12, "visor", seg=24)
    # Armour on the facets and a hazard band on the front.
    for k in range(6):
        a = 2 * math.pi * (k + 0.5) / 6
        r = 5.35 * math.cos(math.pi / 6)
        if k != 4:
            plate_at(b, (r * math.cos(a), r * math.sin(a), 1.5), (math.cos(a), math.sin(a), 0),
                     rect(2.8, 1.1, 0.26), 0.18, "metal", ch=0.05, inset=0.2, rise=0.04, mat2="dark")
        for j in range(3):
            b.cylinder((r * math.cos(a) * 1.02, r * math.sin(a) * 1.02, 2.15), 0.09, 0.14, "metal",
                       axis="Z", seg=6)
    for j in range(4):
        b.box((-1.4 + j * 0.95, -5.05, 1.1), (0.5, 0.18, 0.16), "hazard", bevel=0.0, smooth=False)

    # -- the radar tower --------------------------------------------------------------------------------
    poly_prism(b, (0, MAST_Y, 4.4), 2.0, 1.7, 4.0, "paint", n=6, phase=0.0, bevel=0.05)
    poly_prism(b, (0, MAST_Y, 9.5), 1.5, 1.25, 5.0, "paint", n=6, phase=0.0)
    poly_prism(b, (0, MAST_Y, 11.9), 1.25, 1.05, 0.9, "metal", n=6, phase=0.0, bevel=0.04)
    for z, r in ((2.6, 2.05), (6.2, 1.8), (7.3, 1.6), (11.2, 1.35), (12.4, 1.2)):
        flat_ring(b, (0, MAST_Y, z), r - 0.08, r + 0.22, 0.26, "metal", seg=18)
    for z, r in ((6.35, 1.7), (11.3, 1.26)):
        flat_ring(b, (0, MAST_Y, z), r - 0.02, r + 0.09, 0.12, "visor", seg=18)
    # A lit slot up the front of the tower and a cable run down the back.
    b.box((0, MAST_Y - 1.6, 4.4), (0.5, 0.12, 2.4), "visor", bevel=0.0, smooth=False)
    b.tube([(0.9, MAST_Y + 1.1, 3.0), (1.15, MAST_Y + 0.95, 7.0), (1.0, MAST_Y + 0.8, 11.0)],
           0.12, "cable", seg=6)

    # -- the launcher pylon -------------------------------------------------------------------------------
    poly_prism(b, (0, BOX_PY, 4.1), 2.05, 1.75, 3.4, "paint", n=6, phase=0.52, bevel=0.05)
    poly_prism(b, (0, BOX_PY, 6.1), 1.8, 1.55, 0.9, "metal", n=6, phase=0.52, bevel=0.04)
    flat_ring(b, (0, BOX_PY, 3.0), 1.85, 2.0, 0.12, "visor", seg=18)
    b.box((0, BOX_PY, 6.55), (2.7, 2.4, 0.6), "dark", bevel=0.05)
    for sx in (-1, 1):
        b.box((sx * 1.5, BOX_PY, 6.9), (0.4, 2.0, 1.4), "metal", bevel=0.0, smooth=False)
    b.tube([(0, BOX_PY - 1.9, 2.6), (0, BOX_PY - 0.6, 4.6), (0, BOX_PY, 6.4)], 0.2, "cable", seg=6)

    # -- the quad launcher box, tilted up and forward -------------------------------------------------------
    with b.xf(tr(0, BOX_PY, BOX_PZ) @ rot("Z", BOX_YAW) @ rot("X", -BOX_TILT)):
        # The box itself.
        b.hull([(-2.3, -5.2, -1.15), (2.3, -5.2, -1.15), (2.3, 0.8, -1.15), (-2.3, 0.8, -1.15),
                (-2.05, -4.9, 1.15), (2.05, -4.9, 1.15), (2.05, 0.8, 1.15), (-2.05, 0.8, 1.15)],
               "paint", bevel=0.09)
        # The four cells, two by two, with a round missile in each.
        for cx in (-1.02, 1.02):
            for cz in (-0.55, 0.55):
                b.box((cx, -4.85, cz), (1.8, 0.8, 0.94), "dark", bevel=0.0, smooth=False)
                b.box((cx, -5.26, cz - 0.38), (1.5, 0.12, 0.14), "visor", bevel=0.0, smooth=False)
                b.cylinder((cx, -5.4, cz), 0.3, 1.5, "metal", axis="Y", seg=10, r2=0.06)
                b.cylinder((cx, -4.7, cz), 0.34, 0.2, "dark", axis="Y", seg=10)
        # The frame round the cell face and the lit top strip.
        for sx in (-1, 1):
            b.box((sx * 2.1, -5.0, 0), (0.4, 0.6, 2.6), "metal", bevel=0.0, smooth=False)
        b.box((0, -5.0, 1.06), (4.3, 0.6, 0.22), "visor", bevel=0.0, smooth=False)
        b.box((0, -5.0, -1.06), (4.3, 0.6, 0.22), "metal", bevel=0.0, smooth=False)
        # The two blast doors, standing open behind the box.
        for sx in (-1, 1):
            with b.xf(tr(sx * 1.05, 0.8, 1.15) @ rot("X", 58)):
                b.box((0, 0.62, 0), (1.9, 1.25, 0.18), "metal", bevel=0.0, smooth=False)
                b.box((0, 0.62, 0.12), (1.6, 1.0, 0.06), "dark", bevel=0.0, smooth=False)
                b.box((0, 1.1, 0.14), (1.6, 0.14, 0.08), "visor", bevel=0.0, smooth=False)
        # The trunnion drum the box turns on.
        b.cylinder((0, 0, 0), 0.32, 4.6, "dark", axis="X", seg=12)
        for sx in (-1, 1):
            b.cylinder((sx * 2.2, 0, 0), 0.5, 0.4, "metal", axis="X", seg=12)

    # -- the rotating search head -------------------------------------------------------------------------
    b.cylinder((0, MAST_Y, MAST_TOP + 0.55), 1.35, 0.7, "dark", axis="Z", seg=14)
    flat_ring(b, (0, MAST_Y, MAST_TOP + 0.92), 1.2, 1.5, 0.12, "visor", seg=20)
    b.cylinder((0, MAST_Y, MAST_TOP + 1.05), 0.5, 0.4, "metal", axis="Z", seg=10)
    # A tilted planar array on the head.
    with b.xf(tr(0, MAST_Y - 0.1, MAST_TOP + 1.35) @ rot("X", -38)):
        pts = []
        for i in range(8):
            a = 2 * math.pi * i / 8 + 0.39
            pts.append((2.15 * math.cos(a), 2.15 * math.sin(a), 0.0))
        for i in range(8):
            a = 2 * math.pi * i / 8 + 0.39
            pts.append((1.85 * math.cos(a), 1.85 * math.sin(a), 0.22))
        b.hull(pts, "metal", bevel=0.05)
        flat_ring(b, (0, 0, 0.2), 0.9, 1.15, 0.1, "visor", seg=18)
        flat_ring(b, (0, 0, 0.2), 1.4, 1.7, 0.1, "visor", seg=18)
        b.cylinder((0, 0, 0.28), 0.55, 0.2, "screen", axis="Z", seg=12)
    # A phased blade standing beside the head, a whip antenna and a beacon.
    with b.xf(tr(1.55, MAST_Y + 0.5, MAST_TOP + 1.5) @ rot("Y", -16)):
        b.box((0, 0, 0), (0.3, 1.5, 2.6), "dark", bevel=0.0, smooth=False)
        for i in range(3):
            for j in range(3):
                b.box((-0.17, -0.5 + j * 0.5, -0.85 + i * 0.85), (0.08, 0.42, 0.7), "visor",
                      bevel=0.0, smooth=False)
    b.tube([(-1.0, MAST_Y + 0.7, MAST_TOP + 0.8), (-1.3, MAST_Y + 0.9, MAST_TOP + 2.4)],
           0.06, "metal", seg=5)
    b.cylinder((-1.3, MAST_Y + 0.9, MAST_TOP + 2.5), 0.16, 0.36, "lamp", axis="Z", seg=8)
    b.box((-1.5, MAST_Y + 0.9, MAST_TOP + 0.4), (0.5, 0.5, 0.5), "dark", bevel=0.0, smooth=False)
    b.box((-1.5, MAST_Y + 0.62, MAST_TOP + 0.4), (0.36, 0.06, 0.3), "screen", bevel=0.0, smooth=False)

    # -- the reload racks and the service plant ------------------------------------------------------------
    for k in range(3):
        x = -3.6 + k * 1.15
        b.box((x, 4.6, 0.95), (0.95, 1.5, 1.0), "dark", bevel=0.04)
        b.box((x, 4.6, 1.5), (1.0, 1.55, 0.12), "metal", bevel=0.0, smooth=False)
        b.box((x, 3.82, 1.05), (0.5, 0.06, 0.4), "visor", bevel=0.0, smooth=False)
    b.box((4.2, 2.6, 1.2), (1.6, 1.3, 1.5), "dark", bevel=0.05)
    b.box((4.2, 2.6, 2.02), (1.75, 1.45, 0.16), "metal", bevel=0.0, smooth=False)
    b.box((4.2, 1.93, 1.4), (1.0, 0.06, 0.6), "screen", bevel=0.0, smooth=False)
    ladder(b, (2.6, -4.4, 0.4), (2.6, -3.8, 2.4), 0.5)
    for k in range(6):
        a = 2 * math.pi * (k + 0.5) / 6
        x, y = 5.4 * math.cos(a), 5.4 * math.sin(a)
        b.box((x, y, 0.8), (0.26, 0.26, 0.9), "metal", bevel=0.0, smooth=False)
        lamp(b, (x, y, 1.3), 0.16, seg=8)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.aa", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=4.0)


run(main)
