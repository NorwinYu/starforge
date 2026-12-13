"""磁轨炮 (docs/02 §4.2 防御): the magnetic rail gun, three cells square and 20 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/railgun.py -- [out.glb]

A low armoured emplacement. A wide octagonal base carries the capacitor bank at its back on a raised deck
and the collar the gun turns on; the carriage is traversed off the axis, so two heavy yoke arms climb to the
trunnion and the long twin-rail lance points out over the corner of the pad at 35 degrees, its accelerator
strips lit along the gap between the rails. A keel truss runs under the rails, hydraulic rams hold the
elevation, and a hazard-striped lip runs round the base. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import piston, plate_at, rect  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, lamp, ladder  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../build/tmp/railgun.glb")
SEED = 3301
SIZE = 3
HEIGHT = 20.0
W = SIZE * 8 * 0.92        # the slab; the kerb ring reaches 22.4 m, inside the 24 m limit
PH = math.pi / 8           # the octagon's phase: its facets face the axes and the diagonals

ELEV = 35.0                # the gun's elevation above the horizon
YAW = 38.0                 # the carriage is traversed off the axis, so the lance reads from the front too
PIVOT_Y, PIVOT_Z = 1.8, 5.8
BARREL_L = 16.0            # from the breech to the muzzle
RAIL_X = 0.95              # the half distance between the two rails


# -- local vocabulary -------------------------------------------------------------------------------


def poly_prism(b, c, r0, r1, h, mat, n=8, phase=PH, bevel=0.0):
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


def chamfer_rect(hx, hz, ch):
    """The eight points of a hx x hz rectangle with its corners cut by ch."""
    return [(hx - ch, hz), (hx, hz - ch), (hx, -hz + ch), (hx - ch, -hz),
            (-hx + ch, -hz), (-hx, -hz + ch), (-hx, hz - ch), (-hx + ch, hz)]


def yoke_arm(b, sx, stations, t, mat):
    """A plate in the YZ plane at x = sx * 3.6; each station is (z, y, half width)."""
    pts = []
    for (z, yc, hw) in stations:
        for sy in (-1, 1):
            pts.append((sx * 3.6 - t / 2, yc + sy * hw, z))
            pts.append((sx * 3.6 + t / 2, yc + sy * hw, z))
    b.hull(pts, mat, bevel=0.05)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=0.5)

    # -- the base: a wide octagonal emplacement -------------------------------------------------------
    poly_prism(b, (0, 0, 0.8), 8.8, 8.6, 0.6, "dark", bevel=0.05)
    poly_prism(b, (0, 0, 2.1), 8.4, 7.9, 2.0, "paint", bevel=0.09)
    poly_prism(b, (0, 0, 3.4), 8.15, 7.95, 0.6, "metal", bevel=0.05)
    # Bolted armour on the flanks, and a lit slot across the front.
    for k in (0, 1, 2, 6, 7):
        a = math.radians(45 * (k + 1))
        r = 7.5 * math.cos(math.pi / 8)
        plate_at(b, (r * math.cos(a), r * math.sin(a), 2.1), (math.cos(a), math.sin(a), 0),
                 rect(3.8, 1.5, 0.3), 0.2, "metal", ch=0.06, inset=0.24, rise=0.05, mat2="dark")
    for k in (3, 4, 5):
        a = math.radians(45 * (k + 1))
        r = 7.45 * math.cos(math.pi / 8)
        b.box((r * math.cos(a), r * math.sin(a), 2.2), (0.18, 5.0, 0.34), "visor",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a) + 90))
    # A hazard-striped lip round the shoulder of the base.
    for k in range(8):
        a = math.radians(45 * (k + 1))
        r = 7.75 * math.cos(math.pi / 8)
        b.box((r * math.cos(a), r * math.sin(a), 3.72), (4.6, 0.2, 0.16), "hazard",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a) + 90))
    # Buttress fins under the shoulder.
    for k in range(4):
        a = math.radians(45 * (k + 1))
        ca, sa = math.cos(a), math.sin(a)
        pts = []
        for (r, z, w) in ((8.2, 0.7, 1.5), (8.5, 3.2, 1.0)):
            for sr in (-1, 1):
                for st in (-1, 1):
                    rr = r + sr * 0.3
                    pts.append((rr * ca - st * w / 2 * sa, rr * sa + st * w / 2 * ca, z))
        b.hull(pts, "metal", bevel=0.04)

    # -- the turntable collar and the traversed carriage ---------------------------------------------
    with b.xf(rot("Z", YAW)):
        poly_prism(b, (0, 0, 4.15), 5.9, 5.4, 0.9, "metal", bevel=0.05)
        flat_ring(b, (0, 0, 4.62), 5.2, 5.5, 0.1, "visor", seg=28)
        poly_prism(b, (0, 0, 4.75), 4.6, 4.3, 0.5, "dark", bevel=0.04)

        # -- the yoke arms and the trunnion -------------------------------------------------------------
        for sx in (-1, 1):
            yoke_arm(b, sx, ((4.3, 0.2, 1.7), (5.9, PIVOT_Y, 1.0)), 1.0, "paint")
            b.box((sx * 3.6, PIVOT_Y, 5.0), (0.24, 1.5, 2.6), "visor", bevel=0.0, smooth=False)
        b.cylinder((0, PIVOT_Y, PIVOT_Z), 0.72, 7.4, "dark", axis="X", seg=16)
        for sx in (-1, 1):
            b.cylinder((sx * 3.5, PIVOT_Y, PIVOT_Z), 0.95, 0.5, "metal", axis="X", seg=16)

        # -- the twin-rail lance, 35 degrees up ---------------------------------------------------------
        with b.xf(tr(0, PIVOT_Y, PIVOT_Z) @ rot("X", -ELEV)):
            # The breech block the rails leave the trunnion through.
            b.hull([(-1.5, 0.2, -0.85), (1.5, 0.2, -0.85), (1.5, 2.3, -0.85), (-1.5, 2.3, -0.85),
                    (-1.2, 0.2, 0.85), (1.2, 0.2, 0.85), (1.2, 2.3, 0.85), (-1.2, 2.3, 0.85)],
                   "dark", bevel=0.07)
            for i in range(4):
                b.box((0, 0.6 + i * 0.45, 0.9), (2.2, 0.16, 0.2), "metal", bevel=0.0, smooth=False)
            b.box((0, 1.3, -0.92), (1.5, 0.9, 0.12), "screen", bevel=0.0, smooth=False)
            # The two rails: chamfered beams that draw in slightly toward the muzzle.
            for sx in (-1, 1):
                pts = []
                for (y, hx, hz, ch) in ((-0.6, 0.42, 0.58, 0.13), (-BARREL_L + 0.6, 0.34, 0.46, 0.11)):
                    for (cx, cz) in chamfer_rect(hx, hz, ch):
                        pts.append((sx * RAIL_X + cx, y, cz))
                b.hull(pts, "metal", bevel=0.05)
                # The accelerator strip: a lit band on the inner face of the rail.
                b.box((sx * (RAIL_X - 0.43), -8.4, 0.06), (0.08, 9.6, 0.34), "visor", bevel=0.0, smooth=False)
                b.box((sx * (RAIL_X - 0.43), -12.6, 0.34), (0.08, 3.4, 0.12), "screen", bevel=0.0, smooth=False)
            # A keel truss under the rails, braced four times: a spine, not a ladder.
            b.box((0, -8.7, -0.78), (0.55, 13.4, 0.3), "dark", bevel=0.0, smooth=False)
            for sx in (-1, 1):
                b.box((sx * 0.29, -8.7, -0.78), (0.07, 12.6, 0.09), "visor", bevel=0.0, smooth=False)
            for i, y in enumerate((-2.8, -6.9, -11.0, -14.4)):
                b.box((0, y, -0.66), (2.36, 0.3, 0.26), "metal", bevel=0.0, smooth=False)
                b.box((0, y, -0.5), (0.5, 0.16, 0.1), "visor", bevel=0.0, smooth=False)
            # The muzzle: an electrode yoke with the arc lit between the rail tips.
            for sx in (-1, 1):
                pts = []
                for (y, hx, hz) in ((-BARREL_L + 0.6, 0.34, 0.46), (-BARREL_L - 0.5, 0.46, 0.58)):
                    for (cx, cz) in chamfer_rect(hx, hz, 0.1):
                        pts.append((sx * RAIL_X + cx, y, cz))
                b.hull(pts, "dark", bevel=0.05)
                b.box((sx * (RAIL_X - 0.40), -BARREL_L - 0.1, 0.0), (0.1, 0.5, 0.7), "visor", bevel=0.0, smooth=False)
            b.box((0, -BARREL_L + 0.35, 0.0), (1.5, 0.5, 0.9), "screen", bevel=0.0, smooth=False)
            # A blast hood over the breech.
            b.box((0, 1.2, 1.0), (2.8, 2.0, 0.16), "metal", bevel=0.0, smooth=False)

        # -- the elevation rams --------------------------------------------------------------------------
        for sx in (-1, 1):
            piston(b, (sx * 1.9, -1.0, 4.9), (sx * 1.55, -4.2, 9.25), 0.3, ext=0.5, body="dark", rod="metal")

    # -- the capacitor bank at the tail ----------------------------------------------------------------
    b.box((0, 5.1, 3.85), (7.4, 5.2, 0.3), "metal", bevel=0.04)
    for sx in (-1, 1):
        b.box((sx * 3.6, 5.1, 4.15), (0.3, 5.2, 0.6), "dark", bevel=0.03)
    for (x, y) in ((-2.3, 4.0), (0.0, 4.0), (2.3, 4.0),
                   (-2.3, 6.3), (0.0, 6.3), (2.3, 6.3)):
        b.cylinder((x, y, 5.35), 0.78, 2.6, "paint", axis="Z", seg=10)
        b.cylinder((x, y, 6.72), 0.84, 0.24, "metal", axis="Z", seg=10)
        b.cylinder((x, y, 5.55), 0.82, 0.26, "visor", axis="Z", seg=10)
        b.cylinder((x, y, 4.15), 0.84, 0.3, "dark", axis="Z", seg=10)
    # The bus collector and the bars that feed the breech.
    b.box((0, 2.9, 7.15), (5.6, 0.9, 0.7), "metal", bevel=0.04)
    b.box((0, 2.42, 7.15), (5.0, 0.12, 0.2), "visor", bevel=0.0, smooth=False)
    for x in (-2.3, 0.0, 2.3):
        b.tube([(x, 4.0, 6.9), (x, 3.4, 7.1), (x, 3.0, 7.15)], 0.12, "metal", seg=6)
    b.tube([(0, 2.9, 6.85), (0.7, 2.0, 7.3), (1.3, 1.3, 7.25)], 0.2, "cable", seg=8)
    # A sloped bulkhead behind the bank, with cooling fins.
    b.hull([(-3.6, 7.5, 4.0), (3.6, 7.5, 4.0), (3.6, 7.9, 4.0), (-3.6, 7.9, 4.0),
            (-3.2, 7.2, 7.1), (3.2, 7.2, 7.1), (3.2, 7.6, 7.1), (-3.2, 7.6, 7.1)],
           "paint", bevel=0.06)
    for i in range(5):
        b.box((0, 7.0, 4.5 + i * 0.6), (6.0, 0.22, 0.16), "metal", bevel=0.0, smooth=False)

    # -- the rangefinder pylon on the far shoulder ----------------------------------------------------
    b.box((5.3, 3.4, 5.1), (0.9, 0.9, 2.6), "paint", bevel=0.05)
    b.box((5.3, 3.4, 6.55), (1.1, 1.1, 0.24), "metal", bevel=0.0, smooth=False)
    b.box((5.3, 2.92, 5.3), (0.62, 0.1, 1.0), "visor", bevel=0.0, smooth=False)
    b.box((5.3, 3.4, 7.0), (0.16, 0.16, 0.7), "metal", bevel=0.0, smooth=False)
    b.cylinder((5.3, 3.4, 7.45), 0.22, 0.5, "lamp", axis="Z", seg=8)

    # -- the service plant ----------------------------------------------------------------------------
    b.box((-6.4, -4.6, 1.5), (2.0, 1.6, 1.9), "dark", bevel=0.05)
    b.box((-6.4, -4.6, 2.55), (2.2, 1.8, 0.2), "metal", bevel=0.0, smooth=False)
    b.box((-6.4, -5.42, 1.7), (1.5, 0.06, 0.7), "screen", bevel=0.0, smooth=False)
    ladder(b, (-5.0, -7.3, 0.5), (-5.0, -6.7, 3.7), 0.55)
    for k in range(4):
        a = math.radians(45 * (k + 1))
        x, y = 7.2 * math.cos(a), 7.2 * math.sin(a)
        b.box((x, y, 0.9), (0.3, 0.3, 1.4), "metal", bevel=0.0, smooth=False)
        lamp(b, (x, y, 1.7), 0.2, seg=8)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.railgun", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=4.0)


run(main)
