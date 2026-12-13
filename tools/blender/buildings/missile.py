"""导弹塔 (docs/05 M2): the missile turret, two cells square and 15 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/missile.py -- [out.glb]

A launch well sunk into a hexagonal pad, with a vertical rack of six missile tubes raised above it on
locking rings, a blast deflector raked up in front and a magazine of charge cells round the base. The
rack faces -Y. SF_FAST=1 coarsens the ambient occlusion bake.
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
                           "../../../game/public/assets/buildings/missile.glb")
SEED = 2109
SIZE = 2
HEIGHT = 15.0

W = 14.3          # the slab; the kerb ring reaches 14.6 m, inside the 14.7 m limit
TUBE_R = 0.52     # the radius of one launch tube
RING_R = 1.65     # the radius of the tube ring
DECK = 3.4        # the top of the launch well collar


# -- local vocabulary -------------------------------------------------------------------------------


def poly_prism(b, c, r0, r1, h, mat, n=6, phase=0.0, bevel=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, c[2] - h / 2), (r1, c[2] + h / 2)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def flat_ring(b, c, r_in, r_out, depth, mat, seg=12):
    """A horizontal annulus."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def tube_ring(b, c, r, tube_r, thick, mat, seg=8):
    """A vertical tube standing on c, capped at the top."""
    b.cylinder((c[0], c[1], c[2] + tube_r), r, tube_r * 2, mat, axis="Z", seg=seg)
    b.cylinder((c[0], c[1], c[2] + tube_r * 2 - 0.08), r * 0.82, 0.16, "dark", axis="Z", seg=seg)
    b.cylinder((c[0], c[1], c[2] + 0.06), r * 1.12, 0.12, "metal", axis="Z", seg=seg)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=0.4)

    # -- the pad: a wide hexagon with a chamfered collar ---------------------------------------------
    poly_prism(b, (0, 0, 0.75), 6.6, 6.3, 0.7, "dark", n=6, phase=0.0, bevel=0.05)
    poly_prism(b, (0, 0, 1.55), 6.1, 5.6, 1.0, "paint", n=6, phase=0.0, bevel=0.06)
    poly_prism(b, (0, 0, 2.35), 5.8, 5.4, 0.6, "metal", n=6, phase=0.0, bevel=0.04)
    # A shoulder collar of armour at the waistline, where the team stripe lands.
    poly_prism(b, (0, 0, 3.05), 3.5, 3.3, 1.0, "paint", n=6, phase=0.0, bevel=0.05)
    for k in (0, 2, 4):
        a = 2 * math.pi * (k + 0.5) / 6
        r = 3.2 * math.cos(math.pi / 6)
        b.box((r * math.cos(a), r * math.sin(a), 3.05), (0.18, 1.4, 0.18), "visor",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a) + 90))
    # Armour plates on the pad facets.
    for k in (0, 2, 4):
        a = 2 * math.pi * (k + 0.5) / 6
        r = 5.2 * math.cos(math.pi / 6)
        plate_at(b, (r * math.cos(a), r * math.sin(a), 1.55), (math.cos(a), math.sin(a), 0),
                 rect(3.0, 1.5, 0.3), 0.18, "metal", ch=0.05, inset=0.22, rise=0.04, mat2="dark")

    # -- the launch well: a dark shaft sunk through the pad, ringed by a collar ----------------------
    poly_prism(b, (0, 0, 1.5), 2.9, 2.9, 2.6, "dark", n=8, phase=0.13)
    flat_ring(b, (0, 0, DECK - 0.5), 2.9, 3.5, 0.5, "metal", seg=24)
    flat_ring(b, (0, 0, DECK - 0.05), 2.7, 3.1, 0.12, "visor", seg=24)
    # The charged throat of the well.
    b.cylinder((0, 0, 0.6), 2.4, 1.0, "visor", axis="Z", seg=16)
    b.cylinder((0, 0, 0.5), 1.7, 0.9, "glow", axis="Z", seg=12)

    # -- the elevating collar the rack turns on --------------------------------------------------------
    poly_prism(b, (0, 0, 3.9), 2.6, 2.3, 1.0, "metal", n=8, phase=0.13, bevel=0.04)

    # -- the rack: six launch tubes raised vertical on locking rings ----------------------------------
    for k in range(6):
        a = 2 * math.pi * k / 6 + 0.13
        x, y = RING_R * math.cos(a), RING_R * math.sin(a)
        tube_ring(b, (x, y, 4.7), TUBE_R, 4.3, 0.3, "paint")
        # A muzzle ring and the charge indicator.
        b.cylinder((x, y, 9.15), TUBE_R * 1.24, 0.34, "metal", axis="Z", seg=8)
        b.cylinder((x, y, 9.4), TUBE_R * 0.92, 0.16, "visor", axis="Z", seg=8)
        if k % 3 == 0:
            b.box((x, y, 6.6), (0.14, 0.14, 3.4), "visor", bevel=0.0, smooth=False)
    # The locking rings that grip the tubes.
    for z, r in ((5.4, 2.32), (7.4, 2.32)):
        flat_ring(b, (0, 0, z), r - 0.16, r + 0.16, 0.34, "metal", seg=24)
        for k in range(6):
            a = 2 * math.pi * k / 6 + 0.13
            b.box((r * math.cos(a), r * math.sin(a), z + 0.17), (0.5, 0.5, 0.4), "dark",
                  bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
    # A spine down the middle of the rack, with the hydraulic rams that raise it.
    b.cylinder((0, 0, 7.0), 0.55, 5.0, "metal", axis="Z", seg=8)
    b.cylinder((0, 0, 9.8), 0.72, 0.4, "dark", axis="Z", seg=8)
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.5
        b.tube([(2.6 * math.cos(a), 2.6 * math.sin(a), 4.4), (0.75 * math.cos(a), 0.75 * math.sin(a), 8.6)],
               0.13, "metal", seg=6)
        b.box((2.6 * math.cos(a), 2.6 * math.sin(a), 4.5), (0.4, 0.4, 0.5), "dark", bevel=0.0, smooth=False)
    # A service gantry around the rack.
    for k in range(3):
        a = 2 * math.pi * k / 3 + 1.1
        x, y = 3.4 * math.cos(a), 3.4 * math.sin(a)
        b.tube([(x, y, 0.5), (x, y, 6.2)], 0.11, "metal", seg=6)
        b.tube([(x, y, 6.2), (0.4 * x, 0.4 * y, 7.4)], 0.08, "metal", seg=5)
        b.box((x, y, 6.3), (0.5, 0.5, 0.2), "dark", bevel=0.0, smooth=False)

    # -- the blast deflector, raked up in front of the muzzle ----------------------------------------
    for sx in (-1, 1):
        with b.xf(tr(sx * 2.5, -4.2, 2.4) @ rot("Z", sx * 22) @ rot("X", -34)):
            b.box((0, 0, 0), (3.0, 0.35, 4.0), "metal", bevel=0.05, seg=1)
            b.box((0, -0.2, 1.3), (2.7, 0.1, 0.26), "visor", bevel=0.0, smooth=False)
            for k in range(2):
                b.box((0, 0.22, -0.6 + k * 1.5), (2.7, 0.12, 0.2), "dark", bevel=0.0, smooth=False)
        x = sx * 3.4
        b.hull([(x - 0.14, -3.4, 3.4), (x + 0.14, -3.4, 3.4), (x - 0.14, -5.4, 0.6),
                (x + 0.14, -5.4, 0.6), (x - 0.14, -2.8, 0.6), (x + 0.14, -2.8, 0.6)], "metal", bevel=0.0)
    # The muzzle safety interlock: a ring of emitters around the well.
    flat_ring(b, (0, 0, 4.1), 3.5, 3.9, 0.12, "glow", seg=24)

    # -- the magazine of charge cells round the base ---------------------------------------------------
    for k in range(4):
        a = 2 * math.pi * (k + 0.5) / 6
        x, y = 4.7 * math.cos(a), 4.7 * math.sin(a)
        b.cylinder((x, y, 0.95), 0.62, 1.6, "paint", axis="Z", seg=8)
        b.cylinder((x, y, 0.5), 0.66, 0.2, "metal", axis="Z", seg=8)
        b.cylinder((x, y, 1.75), 0.66, 0.2, "metal", axis="Z", seg=8)
    # Control cabinets and lamps.
    b.box((-4.4, 2.6, 1.1), (1.0, 0.9, 1.8), "dark", bevel=0.03, seg=1)
    b.box((-4.4, 2.6, 2.06), (1.1, 1.0, 0.14), "metal", bevel=0.0, smooth=False)
    b.box((-4.4, 2.6, 1.6), (0.08, 0.7, 0.5), "screen", bevel=0.0, smooth=False)
    for k in range(4):
        a = 2 * math.pi * (k + 0.5) / 6
        x, y = 6.2 * math.cos(a), 6.2 * math.sin(a)
        b.box((x, y, 0.6), (0.26, 0.26, 0.7), "metal", bevel=0.0, smooth=False)
        lamp(b, (x, y, 1.05), 0.16, seg=8)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.missile", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=4.0)


run(main)
