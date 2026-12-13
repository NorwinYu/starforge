"""矿井 (docs/05 M2): the mine, three cells square and 9 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/mine.py -- [out.glb]

A deep hexagonal shaft framed by a leaning derrick of four raked legs, with a drill crown turning above
it and an extraction column of light rising from the mouth. A collector hopper, a curved conveyor and a
cell bank sit beside it. The shaft faces -Y. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/buildings/mine.glb")
SEED = 2110
SIZE = 3
HEIGHT = 9.0

W = 21.6          # the slab; the kerb ring reaches 21.9 m, inside the 22 m limit
SX, SY = 1.6, 3.4  # the shaft, in plan
MOUTH = 2.6       # the radius of the shaft mouth
HEAD = 6.6        # where the derrick's legs meet the crown


# -- local vocabulary -------------------------------------------------------------------------------


def poly_prism(b, c, r0, r1, h, mat, n=6, phase=0.0, bevel=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, c[2] - h / 2), (r1, c[2] + h / 2)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def flat_ring(b, c, r_in, r_out, depth, mat, seg=16):
    """A horizontal annulus."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def leg(b, ang, r0, r1, z0, z1, w0, w1, mat="metal", bevel=0.03):
    """A raked derrick leg: its foot sits at radius r0, its head at r1."""
    ca, sa = math.cos(ang), math.sin(ang)
    pts = []
    for (r, z, w) in ((r0, z0, w0), (r1, z1, w1)):
        for st in (-1, 1):
            for sn in (-1, 1):
                pts.append(((r + sn * 0.16) * ca - st * w / 2 * sa,
                            (r + sn * 0.16) * sa + st * w / 2 * ca, z))
    b.hull(pts, mat, bevel=bevel)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=0.4)

    # -- the shaft mouth: a hexagonal collar around a dark, lit throat -------------------------------
    poly_prism(b, (SX, SY, 1.1), MOUTH + 1.5, MOUTH + 1.35, 1.4, "paint", n=6, phase=0.26, bevel=0.06)
    poly_prism(b, (SX, SY, 1.95), MOUTH + 1.55, MOUTH + 1.2, 0.3, "metal", n=6, phase=0.26, bevel=0.03)
    poly_prism(b, (SX, SY, 0.55), MOUTH + 0.1, MOUTH + 0.1, 1.1, "dark", n=6, phase=0.26)
    # The extraction column, a cold shaft of light standing in the mouth.
    b.cylinder((SX, SY, 1.5), MOUTH - 0.35, 2.0, "visor", axis="Z", seg=12)
    b.cylinder((SX, SY, 1.2), MOUTH - 1.0, 1.6, "glow", axis="Z", seg=10)
    flat_ring(b, (SX, SY, 2.05), MOUTH + 0.05, MOUTH + 0.55, 0.14, "visor", seg=16)
    # A painted collar drum around the shaft, carrying the team stripe.
    poly_prism(b, (SX, SY, 2.5), MOUTH + 1.25, MOUTH + 0.95, 0.9, "paint", n=6, phase=0.26, bevel=0.05)
    for k in (0, 2, 4):
        a = 2 * math.pi * (k + 0.5) / 6
        r = (MOUTH + 1.0) * math.cos(math.pi / 6)
        b.box((r * math.cos(a), SY + r * math.sin(a), 2.5), (0.18, 1.5, 0.18), "visor",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a) + 90))

    # -- the derrick: four raked legs, laced with cross bracing ---------------------------------------
    for k in range(4):
        a = math.radians(45 + 90 * k)
        leg(b, a, MOUTH + 1.9, 1.5, 0.5, HEAD, 0.9, 0.5, "metal")
        # An armour plate strapped to the outer face of each leg.
        f0, f1 = 1.0, 1.0 - (HEAD - 0.5) / (HEAD - 0.5) * 0.62
        for j in (0, 1, 2):
            z = 3.0 + j * 1.3
            f = 1.0 - (z - 0.5) / (HEAD - 0.5) * 0.62
            r = MOUTH + 1.9 * f + 0.12
            b.box((r * math.cos(a), SY + r * math.sin(a), z), (0.14, 0.72, 1.2), "paint",
                  bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
    levels = (1.2, 3.0, 4.8, 6.4)
    for i in range(len(levels) - 1):
        z0, z1 = levels[i], levels[i + 1]
        f0 = 1.0 - (z0 - 0.5) / (HEAD - 0.5) * 0.62
        f1 = 1.0 - (z1 - 0.5) / (HEAD - 0.5) * 0.62
        for k in range(4):
            a0 = math.radians(45 + 90 * k)
            a1 = math.radians(45 + 90 * (k + 1))
            p0 = (SX + (MOUTH + 1.9) * f0 * math.cos(a0), SY + (MOUTH + 1.9) * f0 * math.sin(a0), z0)
            p1 = (SX + (MOUTH + 1.9) * f0 * math.cos(a1), SY + (MOUTH + 1.9) * f0 * math.sin(a1), z0)
            q0 = (SX + (MOUTH + 1.9) * f1 * math.cos(a0), SY + (MOUTH + 1.9) * f1 * math.sin(a1), z1)
            b.tube([p0, p1], 0.09, "metal", seg=5)
            b.tube([p0, q0], 0.07, "metal", seg=5)
    # The crown the drill turns on.
    poly_prism(b, (SX, SY, HEAD + 0.3), 1.7, 1.5, 0.6, "metal", n=6, phase=0.26, bevel=0.04)
    flat_ring(b, (SX, SY, HEAD + 0.7), 1.5, 1.95, 0.24, "metal", seg=18)
    for k in range(6):
        a = 2 * math.pi * k / 6 + 0.26
        b.box((1.7 * math.cos(a), SY + 1.7 * math.sin(a), HEAD + 0.7), (0.44, 0.44, 0.4), "dark",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
    # The drill crown itself: a ring of cutting heads around a glowing core.
    b.cylinder((SX, SY, HEAD + 1.15), 1.25, 0.9, "paint", axis="Z", seg=12)
    b.cylinder((SX, SY, HEAD + 1.75), 0.75, 0.5, "visor", axis="Z", seg=10)
    b.cylinder((SX, SY, HEAD + 2.05), 0.45, 0.3, "glow", axis="Z", seg=8)
    for k in range(6):
        a = 2 * math.pi * k / 6 + 0.26
        b.cylinder((SX + 1.3 * math.cos(a), SY + 1.3 * math.sin(a), HEAD + 0.9), 0.32, 1.0,
                   "metal", axis="Z", seg=8)

    # -- the extraction column of light rising out of the shaft ---------------------------------------
    for k, z in enumerate((3.15, 3.9, 4.65)):
        b.cylinder((SX, SY, z), 1.0 - k * 0.22, 0.12, "visor", axis="Z", seg=12)
    b.cylinder((SX, SY, 3.7), 0.4, 2.4, "visor", axis="Z", seg=10)
    b.cylinder((SX, SY, 4.9), 0.26, 0.3, "glow", axis="Z", seg=8)

    # -- a collector hopper and a curved conveyor on the left -----------------------------------------
    hx, hy = -6.2, -2.0
    poly_prism(b, (hx, hy, 1.4), 2.5, 0.9, 2.0, "paint", n=6, phase=0.26, bevel=0.06)
    poly_prism(b, (hx, hy, 2.55), 0.95, 1.15, 0.3, "metal", n=6, phase=0.26, bevel=0.03)
    for k in (0, 2):
        a = math.radians(30 + 90 * k)
        b.box((hx + 1.9 * math.cos(a), hy + 1.9 * math.sin(a), 1.4), (0.2, 0.2, 2.0), "visor",
              bevel=0.0, smooth=False)
    b.tube([(SX - 1.2, SY - 1.6, 1.0), (hx + 0.6, hy + 0.4, 2.2)], 0.34, "metal", seg=10)
    b.tube([(SX - 1.2, SY - 1.6, 1.4), (hx + 0.6, hy + 0.4, 2.6)], 0.34, "metal", seg=10)
    for t in (0.3, 0.65):
        p = Vector((SX - 1.2, SY - 1.6, 1.0)).lerp(Vector((hx + 0.6, hy + 0.4, 2.2)), t)
        b.box((p.x, p.y, p.z - 0.5), (0.4, 0.4, 0.9), "dark", bevel=0.0, smooth=False)
    # A stack of ore cells beside the hopper.
    for i in range(3):
        b.cylinder((hx - 1.2 + i * 1.1, hy - 2.6, 0.95), 0.52, 1.1, "paint", axis="Z", seg=10)
        b.cylinder((hx - 1.2 + i * 1.1, hy - 2.6, 1.52), 0.55, 0.12, "metal", axis="Z", seg=10)

    # -- the cell bank and the mast on the right -----------------------------------------------------
    for i in range(2):
        b.cylinder((7.2, 2.2 + i * 1.6, 1.3), 0.72, 2.0, "paint", axis="Z", seg=12)
        b.cylinder((7.2, 2.2 + i * 1.6, 0.6), 0.76, 0.2, "metal", axis="Z", seg=12)
        b.cylinder((7.2, 2.2 + i * 1.6, 2.3), 0.76, 0.2, "metal", axis="Z", seg=12)
        b.box((6.4, 2.2 + i * 1.6, 1.4), (0.16, 0.4, 1.4), "visor", bevel=0.0, smooth=False)
    b.tube([(7.2, 2.2, 2.5), (7.2, 2.2, 3.3), (4.4, 2.2, 3.3), (4.4, 4.4, 3.3)], 0.18, "cable")
    # A survey mast with a light on top.
    b.tube([(9.2, 5.4, 0.5), (9.2, 5.4, 6.4)], 0.13, "metal", seg=6)
    for z in (2.4, 4.2):
        b.box((9.2, 5.4, z), (0.5, 0.5, 0.16), "metal", bevel=0.0, smooth=False)
    b.cylinder((9.2, 5.4, 6.6), 0.24, 0.4, "glow", axis="Z", seg=8)

    # -- the control booth on the right flank ----------------------------------------------------------
    poly_prism(b, (8.0, -4.0, 1.2), 2.1, 1.9, 1.6, "paint", n=4, phase=0.785, bevel=0.05)
    b.box((8.0, -5.9, 1.5), (2.6, 0.14, 1.0), "visor", bevel=0.0, smooth=False)
    b.box((8.0, -5.95, 2.2), (2.4, 0.1, 0.4), "screen", bevel=0.0, smooth=False)
    poly_prism(b, (8.0, -4.0, 2.15), 2.3, 2.0, 0.3, "metal", n=4, phase=0.785, bevel=0.03)
    lamp(b, (8.0, -6.1, 2.4), 0.2, axis="Y")

    # -- lamps round the shaft ----------------------------------------------------------------------------
    for k in range(6):
        a = 2 * math.pi * (k + 0.5) / 6
        x, y = SX + 4.6 * math.cos(a), SY + 4.6 * math.sin(a)
        b.box((x, y, 0.7), (0.24, 0.24, 0.7), "metal", bevel=0.0, smooth=False)
        lamp(b, (x, y, 1.12), 0.16, seg=8)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.mine", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=4.0)


run(main)
