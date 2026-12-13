"""机炮塔 (docs/02 §4.2 防御): the autocannon tower, two cells square and 18 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/turret.py -- [out.glb]

A squat armoured emplacement: a broad octagonal drum stands on flared skirt plates, a lit collar rings it
just under the step, and corner ribs carry a narrower shaft up to a bolted crown. A low wedge-shaped gun
cradle overhangs that crown on every side and leans forward over twin mantlet fins, splayed rail barrels
run out of its face behind glowing accelerator strips, a finned counterweight sits at its back, and a
faceted sensor cap closes the top. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/buildings/turret.glb")
SEED = 2106
SIZE = 2
HEIGHT = 18.0
FOOT = 14.4

PH = math.pi / 8            # the octagon's phase: its facets face the axes and the diagonals
LOW_Z0, LOW_Z1 = 1.35, 5.0      # the armoured drum at the foot of the column
LOW_R0, LOW_R1 = 6.05, 5.55
UP_Z0, UP_Z1 = 5.45, 11.4       # the shaft above the step
UP_R0, UP_R1 = 4.45, 3.75
BARREL_Z = 13.4


def low_r(z):
    """The drum's radius at height z."""
    t = (z - LOW_Z0) / (LOW_Z1 - LOW_Z0)
    return LOW_R0 + (LOW_R1 - LOW_R0) * t


def upper_r(z):
    """The shaft's radius at height z: it draws in as it rises."""
    t = (z - UP_Z0) / (UP_Z1 - UP_Z0)
    return UP_R0 + (UP_R1 - UP_R0) * t


def poly_prism(b, r0, r1, z0, z1, mat, n=8, phase=PH, bevel=0.0, cx=0.0, cy=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, z0), (r1, z1)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def slanted_plate(b, ang, r_out, r_in, z0, z1, hw0, hw1, thick, mat):
    """A slanted armour plate: its outer face leans from r_out at z0 back to r_in at z1."""
    ca, sa = math.cos(ang), math.sin(ang)
    pts = []
    for (r, z, hw) in ((r_out, z0, hw0), (r_in, z1, hw1)):
        for st in (-1, 1):
            px = r * ca - st * hw * sa
            py = r * sa + st * hw * ca
            pts.append((px, py, z))
            pts.append((px - thick * ca, py - thick * sa, z))
    b.hull(pts, mat)


def rib(b, ang, r0, r1, z0, z1, w0, w1, t0, t1, mat):
    """A corner rib: a tapering post that follows the column up."""
    ca, sa = math.cos(ang), math.sin(ang)
    pts = []
    for (r, z, w, t) in ((r0, z0, w0, t0), (r1, z1, w1, t1)):
        for sr in (-1, 1):
            for st in (-1, 1):
                rr = r + sr * t / 2
                pts.append((rr * ca - st * w / 2 * sa, rr * sa + st * w / 2 * ca, z))
    b.hull(pts, mat)


def blade(b, ang, r0, r1, z0, z1, w0, w1, t0, t1, mat, bevel=0.0):
    """A canted buttress fin: its foot sits at radius r0, its head at r1, w wide and t thick."""
    ca, sa = math.cos(ang), math.sin(ang)
    pts = []
    for (r, z, w, t) in ((r0, z0, w0, t0), (r1, z1, w1, t1)):
        for sr in (-1, 1):
            for st in (-1, 1):
                rr = r + sr * t / 2
                pts.append((rr * ca - st * w / 2 * sa, rr * sa + st * w / 2 * ca, z))
    b.hull(pts, mat, bevel=bevel)


def build(b):
    foundation(b, FOOT, FOOT, depth=4.0, plinth=0.5)

    # -- the anchor drum the column is bolted to ------------------------------------------------------
    poly_prism(b, 6.4, 6.15, 0.5, 1.3, "dark", bevel=0.06)
    poly_prism(b, 6.3, 6.3, 1.3, 1.48, "metal")
    for k in range(8):
        a = 2 * math.pi * k / 8
        b.box((6.0 * math.cos(a), 6.0 * math.sin(a), 1.58), (1.4, 0.5, 0.24), "metal",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a) + 90))

    # -- the armoured drum at the foot of the column ---------------------------------------------------
    poly_prism(b, LOW_R0, LOW_R1, LOW_Z0, LOW_Z1, "paint", bevel=0.08)
    for k in range(8):
        rib(b, PH + math.radians(45 * k), LOW_R0 + 0.14, LOW_R1 + 0.14, 1.6, 4.9, 0.5, 0.46, 0.58, 0.52, "metal")
    # Four canted buttress fins splay out of the drum and break the body's outline.
    for k in range(4):
        blade(b, math.radians(45 + 90 * k), 6.95, 4.75, 1.3, 6.3, 2.8, 1.7, 0.8, 0.55, "metal", bevel=0.05)
    # A wide lit slot across the front of the drum.
    b.box((0, -5.37, 3.3), (4.0, 0.16, 0.34), "visor", bevel=0.0, smooth=False)
    # The collar that rings the drum under the step, and the step itself.
    poly_prism(b, low_r(4.25) + 0.18, low_r(4.85) + 0.18, 4.25, 4.85, "visor")
    poly_prism(b, LOW_R1 + 0.18, LOW_R1 + 0.12, LOW_Z1, LOW_Z1 + 0.45, "metal", bevel=0.05)

    # -- the shaft above the step --------------------------------------------------------------------------
    poly_prism(b, UP_R0, UP_R1, UP_Z0, UP_Z1, "paint", bevel=0.07)
    for k in range(8):
        rib(b, PH + math.radians(45 * k), upper_r(5.6) + 0.12, upper_r(11.2) + 0.12,
            5.6, 11.2, 0.46, 0.42, 0.52, 0.46, "metal")
    poly_prism(b, upper_r(9.5) + 0.14, upper_r(9.9) + 0.14, 9.5, 9.9, "visor")

    # -- the crown: a bolted flange and the ring the cradle turns on ---------------------------------
    poly_prism(b, UP_R1 + 0.28, UP_R1 + 0.16, UP_Z1, UP_Z1 + 0.34, "metal", bevel=0.05)
    poly_prism(b, 3.6, 3.6, UP_Z1 + 0.34, UP_Z1 + 0.65, "dark")
    poly_prism(b, 3.66, 3.66, UP_Z1 + 0.38, UP_Z1 + 0.5, "visor")

    # -- the gun cradle: a low wedge that overhangs the shaft and leans forward -------------------------
    b.hull([(-5.0, 3.0, 12.05), (5.0, 3.0, 12.05), (5.0, -3.0, 12.05), (-5.0, -3.0, 12.05),
            (-4.5, -4.0, 14.6), (4.5, -4.0, 14.6),
            (-3.7, 3.0, 15.75), (3.7, 3.0, 15.75), (3.7, -3.3, 15.75), (-3.7, -3.3, 15.75)],
           "paint", bevel=0.09)
    # Dark shoulder blocks on the flanks, and a lit bar along the lower front lip.
    for sx in (-1, 1):
        b.hull([(sx * 4.9, 2.9, 12.3), (sx * 5.4, 2.9, 12.3), (sx * 5.4, -2.9, 12.3), (sx * 4.9, -2.9, 12.3),
                (sx * 4.3, 2.9, 15.1), (sx * 4.8, 2.9, 15.1), (sx * 4.8, -3.7, 15.1), (sx * 4.3, -3.7, 15.1)],
               "dark", bevel=0.04)
    b.box((0, -3.06, 12.3), (6.2, 0.18, 0.28), "visor", bevel=0.0, smooth=False)
    # The deck the sensor sits on.
    b.hull([(-3.6, -3.4, 15.75), (3.6, -3.4, 15.75), (3.6, 2.7, 15.75), (-3.6, 2.7, 15.75),
            (-3.4, -3.2, 16.02), (3.4, -3.2, 16.02), (3.4, 2.5, 16.02), (-3.4, 2.5, 16.02)],
           "metal", bevel=0.03)

    # -- the counterweight and its heat sink ----------------------------------------------------------
    b.hull([(-1.8, 1.6, 12.4), (1.8, 1.6, 12.4), (1.8, 3.7, 12.4), (-1.8, 3.7, 12.4),
            (-1.4, 1.5, 14.9), (1.4, 1.5, 14.9), (1.4, 3.4, 14.9), (-1.4, 3.4, 14.9)],
           "dark", bevel=0.05)
    for k in range(4):
        b.box((0, 3.3, 12.6 + k * 0.5), (3.1, 1.2, 0.14), "metal", bevel=0.0, smooth=False)
    b.box((0, 3.78, 13.8), (2.2, 0.12, 0.22), "visor", bevel=0.0, smooth=False)

    # -- the twin rail barrels -------------------------------------------------------------------------
    # The mantlet fins that cradle the barrels: they stand upright on the cradle's face.
    for sx in (-1, 1):
        b.hull([(sx * 2.55, -2.9, 12.35), (sx * 3.2, -2.9, 12.35), (sx * 3.2, -3.8, 12.35), (sx * 2.55, -3.8, 12.35),
                (sx * 2.55, -2.9, 13.95), (sx * 3.2, -2.9, 13.95), (sx * 3.2, -4.0, 13.95), (sx * 2.55, -4.0, 13.95)],
               "dark", bevel=0.04)
    with b.xf(tr(0, 0, BARREL_Z) @ rot("X", -6)):
        for sx in (-1, 1):
            with b.xf(tr(sx * 2.25, 0, 0) @ rot("Z", sx * 4)):
                x = 0.0
                # The breech collar the beam leaves the cradle through.
                b.hull([(x - 0.86, -2.4, -0.78), (x + 0.86, -2.4, -0.78), (x + 0.86, -2.4, 0.78), (x - 0.86, -2.4, 0.78),
                        (x - 0.66, -3.9, -0.6), (x + 0.66, -3.9, -0.6), (x + 0.66, -3.9, 0.6), (x - 0.66, -3.9, 0.6)],
                       "dark", bevel=0.05)
                # The rail beam: a square beam with chamfered arrises.
                b.hull([(x - 0.68, -3.4, -0.68), (x + 0.68, -3.4, -0.68), (x + 0.68, -3.4, 0.68), (x - 0.68, -3.4, 0.68),
                        (x - 0.52, -6.6, -0.52), (x + 0.52, -6.6, -0.52), (x + 0.52, -6.6, 0.52), (x - 0.52, -6.6, 0.52)],
                       "metal", bevel=0.08)
                # The accelerator strips: long glowing rails along the beam.
                b.box((x, -5.0, 0.71), (0.32, 3.0, 0.1), "visor", bevel=0.0, smooth=False)
                b.box((x + sx * 0.69, -5.0, 0.0), (0.1, 2.9, 0.62), "visor", bevel=0.0, smooth=False)
                # The muzzle collar and the lit bore.
                b.hull([(x - 0.58, -6.5, -0.58), (x + 0.58, -6.5, -0.58), (x + 0.58, -6.5, 0.58), (x - 0.58, -6.5, 0.58),
                        (x - 0.68, -7.3, -0.68), (x + 0.68, -7.3, -0.68), (x + 0.68, -7.3, 0.68), (x - 0.68, -7.3, 0.68)],
                       "dark", bevel=0.06)
                b.cylinder((x, -7.35, 0.0), 0.44, 0.12, "visor", axis="Y", seg=10)

    # -- the sensor head: a faceted cap and a small phased panel ---------------------------------------------
    poly_prism(b, 1.85, 1.78, 16.02, 16.42, "dark")
    poly_prism(b, 1.92, 1.92, 16.1, 16.26, "visor")
    poly_prism(b, 1.78, 0.8, 16.42, 17.1, "dark", bevel=0.05)
    poly_prism(b, 0.8, 0.8, 16.42, 16.5, "visor")
    with b.xf(tr(0, 0.7, 16.2) @ rot("X", -34)):
        b.box((0, 0, 0), (2.8, 1.8, 0.12), "metal", bevel=0.0, smooth=False)
        for i in range(4):
            for j in range(3):
                b.box((-1.02 + i * 0.68, -0.58 + j * 0.58, 0.09), (0.54, 0.46, 0.06), "solar",
                      bevel=0.0, smooth=False)

    # -- lights and plinth seams ---------------------------------------------------------------------------
    lamp(b, (-2.1, -1.8, 16.3), 0.17)
    lamp(b, (2.1, -1.8, 16.3), 0.17)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.turret", b, out_path(DEFAULT_OUT), {"kind": "building", "size": SIZE, "height": HEIGHT},
                  ao_dist=1.6, max_edge=4.0)


run(main)
