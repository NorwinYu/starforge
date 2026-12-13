"""轨道船坞 (docs/02 §4.2 生产): the orbital shipyard, five cells square and 34 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/orbital.py -- [out.glb]

The launch complex that puts a warship into orbit: an umbilical tower stands on a heavy plinth, gripping
the launch rail with tiers of swing arms and a ring platform, while a tilted truss rail climbs into the
sky on glowing accelerator rings. A farm of fuel and coolant tanks feeds the mount through big pipes,
and a large antenna keeps the ground in touch with the ships already in flight.
SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import block, catwalk, export_static, foundation, lamp, mast, pipe, tank  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/buildings/orbital.glb")
SEED = 2112
SIZE = 5
HEIGHT = 34.0

W = 36.8           # the slab; the kerb ring reaches 37.1 m, inside the 40 m limit
PH = math.pi / 8   # the tower's octagon phase: its facets face the axes and the diagonals

TW_X, TW_Y = -7.5, 3.0       # the umbilical tower's centre
TW_R = 4.3                  # its radius at the foot
TW_TOP = 30.2               # the top of its shaft
RAIL_X, RAIL_Y = 1.6, 1.0   # the foot of the launch rail
RAIL_TILT = 28.0            # how far the rail leans off vertical, in degrees
RAIL_LEN = 33.0


# -- local vocabulary ---------------------------------------------------------------------------------


def poly_prism(b, c, r0, r1, z0, z1, mat, n=8, phase=0.0, bevel=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, z0), (r1, z1)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def flat_ring(b, c, r_in, r_out, depth, mat, seg=16):
    """A horizontal annulus lying flat."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def swing_arm(b, x0, x1, y, z0, z1, mat="metal"):
    """A swing arm reaching out from the tower: a hinge, a lattice boom and a clamp head."""
    # The hinge drum on the tower's flank.
    b.cylinder((x0, y, z0), 1.0, 1.6, "dark", axis="Y", seg=12)
    b.cylinder((x0, y - 0.85, z0), 0.62, 0.2, "metal", axis="Y", seg=10)
    # Two longerons and the bracing between them, the boom sloping up towards the rail.
    for sy in (-1, 1):
        b.tube([(x0, y + sy * 0.62, z0), (x1, y + sy * 0.62, z1)], 0.16, mat, seg=6)
    n = 3
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        a = (x0 + (x1 - x0) * t0, y - 0.62, z0 + (z1 - z0) * t0)
        c = (x0 + (x1 - x0) * t1, y + 0.62, z0 + (z1 - z0) * t1)
        b.tube([a, c], 0.07, mat, seg=4)
        b.tube([(x0 + (x1 - x0) * t0, y + 0.62, z0 + (z1 - z0) * t0), c], 0.07, mat, seg=4)
    b.tube([(x0, y - 0.62, z0), (x0, y + 0.62, z0)], 0.1, mat, seg=5)
    b.tube([(x1, y - 0.62, z1), (x1, y + 0.62, z1)], 0.1, mat, seg=5)
    # The clamp head: a block with two prongs that close on the rail.
    b.box((x1 + 0.4, y, z1 + 0.3), (1.6, 1.9, 1.5), "dark", bevel=0.0, smooth=False)
    for sy in (-1, 1):
        b.box((x1 + 1.2, y + sy * 0.55, z1 + 1.1), (1.4, 0.4, 1.2), "metal", bevel=0.0, smooth=False)
    b.box((x1 + 1.3, y, z1 - 0.55), (0.9, 1.3, 0.2), "glow", bevel=0.0, smooth=False)
    # A light line along the top of the boom.
    b.tube([(x0, y, z0 + 0.8), (x1, y, z1 + 0.8)], 0.08, "visor", seg=5)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=0.6)

    # -- the heavy plinth the whole complex stands on -----------------------------------------------------
    block(b, (TW_X, TW_Y, 2.2), (12.0, 12.0, 3.2), "paint2", ch=1.2, bevel=0.1)
    b.box((TW_X, TW_Y, 4.0), (12.6, 12.6, 0.4), "metal", bevel=0.0, smooth=False)
    for k in range(8):
        a = PH + 2 * math.pi * k / 8
        b.box((TW_X + 5.6 * math.cos(a), TW_Y + 5.6 * math.sin(a), 2.4), (1.6, 1.6, 2.4), "metal",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
    # The launch pad, a recess in the ground where the rail stands.
    b.cylinder((RAIL_X, RAIL_Y, 0.4), 5.4, 1.2, "dark", axis="Z", seg=16)
    b.cylinder((RAIL_X, RAIL_Y, 0.95), 4.6, 0.3, "visor", axis="Z", seg=16)
    b.cylinder((RAIL_X, RAIL_Y, 0.6), 3.4, 0.6, "glow", axis="Z", seg=14)

    # -- the umbilical tower ---------------------------------------------------------------------------
    poly_prism(b, (TW_X, TW_Y), TW_R, 3.0, 3.6, TW_TOP, "paint", n=8, phase=PH, bevel=0.08)
    # Segment collars up the shaft.
    for z in (8.0, 14.0, 20.0, 26.0):
        r = TW_R + (3.0 - TW_R) * (z - 3.6) / (TW_TOP - 3.6)
        flat_ring(b, (TW_X, TW_Y, z), r - 0.1, r + 0.5, 0.7, "metal", seg=12)
        flat_ring(b, (TW_X, TW_Y, z + 0.5), r - 0.05, r + 0.12, 0.16, "visor", seg=12)
    # Light seams up the corners.
    for k in range(8):
        a = PH + 2 * math.pi * k / 8
        b.box((TW_X + (TW_R + 0.1) * math.cos(a), TW_Y + (TW_R + 0.1) * math.sin(a), 16.0), (0.2, 0.2, 25.0), "visor",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
    # The ring platform, a gallery round the tower near the top.
    flat_ring(b, (TW_X, TW_Y, 24.6), 3.2, 7.4, 0.55, "metal", seg=16)
    flat_ring(b, (TW_X, TW_Y, 25.2), 6.9, 7.4, 0.14, "visor", seg=16)
    for k in range(12):
        a = 2 * math.pi * k / 12
        b.tube([(TW_X + 7.1 * math.cos(a), TW_Y + 7.1 * math.sin(a), 25.2),
                (TW_X + 7.1 * math.cos(a), TW_Y + 7.1 * math.sin(a), 26.3)], 0.04, "metal", seg=4)
        a2 = a + 2 * math.pi / 12
        b.tube([(TW_X + 7.1 * math.cos(a), TW_Y + 7.1 * math.sin(a), 26.3),
                (TW_X + 7.1 * math.cos(a2), TW_Y + 7.1 * math.sin(a2), 26.3)], 0.035, "metal", seg=4)
    # The head of the tower: machinery, a cap and the beacon.
    poly_prism(b, (TW_X, TW_Y), 3.3, 2.2, TW_TOP, TW_TOP + 1.2, "metal", n=8, phase=PH, bevel=0.05)
    poly_prism(b, (TW_X, TW_Y), 3.36, 3.36, TW_TOP + 1.2, TW_TOP + 1.34, "visor", n=8, phase=PH)
    b.cylinder((TW_X, TW_Y, TW_TOP + 1.7), 1.5, 0.7, "dark", axis="Z", seg=12)
    mast(b, (TW_X, TW_Y, TW_TOP + 2.0), 1.6, 0.14, 2)
    # The tiers of swing arms, each one sloping up to where the rail runs at its height.
    for (z0, z1, x1) in ((9.0, 12.4, 5.6), (15.0, 18.4, 8.2), (21.0, 24.4, 10.8)):
        swing_arm(b, TW_X + 3.4, x1, TW_Y, z0, z1)

    # -- the launch rail: a long truss climbing into the sky ---------------------------------------------
    with b.xf(tr(RAIL_X, RAIL_Y, 2.0) @ rot("Y", RAIL_TILT)):
        for (sx, sy) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            b.tube([(sx * 1.2, sy * 1.2, 0.0), (sx * 1.2, sy * 1.2, RAIL_LEN)], 0.18, "metal", seg=6)
        n = 6
        for i in range(n):
            z0 = RAIL_LEN * i / n
            z1 = RAIL_LEN * (i + 1) / n
            for (a, c) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
                b.tube([(a[0] * 1.2, a[1] * 1.2, z0), (c[0] * 1.2, c[1] * 1.2, z1)], 0.07, "metal", seg=4)
                b.tube([(a[0] * 1.2, a[1] * 1.2, z1), (c[0] * 1.2, c[1] * 1.2, z0)], 0.07, "metal", seg=4)
        # The accelerator rings, lit, with a guide rail up the middle of the truss.
        for i in range(4):
            z = 5.0 + (RAIL_LEN - 9.0) * i / 3
            with b.xf(tr(0, 0, z) @ rot("X", 90)):
                b.ring((0, 0, 0), 1.45, 1.9, 0.3, "glow", seg=16)
                b.ring((0, 0, 0), 1.98, 2.16, 0.2, "visor", seg=16)
            for k in range(4):
                a = 2 * math.pi * k / 4
                b.tube([(2.05 * math.cos(a), 2.05 * math.sin(a), z), (2.05 * math.cos(a), 2.05 * math.sin(a), z + 0.9)],
                       0.09, "metal", seg=5)
        b.tube([(0, 0, 1.0), (0, 0, RAIL_LEN - 1.0)], 0.26, "dark", seg=8)
        b.box((0, 0, RAIL_LEN + 0.6), (2.6, 2.6, 1.2), "metal", bevel=0.05, seg=1)
        b.box((0, 0, RAIL_LEN + 1.25), (1.6, 1.6, 0.14), "glow", bevel=0.0, smooth=False)
    # The mount the rail stands in: a heavy frame with hydraulic rams either side.
    block(b, (RAIL_X, RAIL_Y, 1.6), (5.4, 5.4, 2.0), "metal", ch=0.5, bevel=0.06)
    for sy in (-1, 1):
        b.tube([(RAIL_X + sy * 2.4, RAIL_Y - 1.8, 0.7), (RAIL_X + sy * 0.9, RAIL_Y - 1.0, 5.2)], 0.26, "metal", seg=8)
        b.tube([(RAIL_X + sy * 2.4, RAIL_Y + 1.8, 0.7), (RAIL_X + sy * 0.9, RAIL_Y + 1.0, 5.2)], 0.26, "metal", seg=8)
        b.box((RAIL_X + sy * 2.0, RAIL_Y, 1.6), (1.2, 3.0, 1.4), "dark", bevel=0.0, smooth=False)

    # -- the tank farm: fuel and coolant for the mount ----------------------------------------------------
    for (tx, ty, r, h) in ((9.0, -12.0, 3.4, 9.5), (14.4, -9.6, 2.9, 8.0), (12.0, -15.2, 2.6, 7.0)):
        tank(b, (tx, ty, 0.6), r, h, "paint", seg=16, ladder=(tx < 10.0))
        b.cylinder((tx, ty, 0.6 + h + 0.75), r * 0.5, 0.3, "metal", axis="Z", seg=12)
        # A ring of catwalk round each tank, with a light line under its rim.
        flat_ring(b, (tx, ty, 0.6 + h * 0.72), r * 0.98, r + 0.9, 0.22, "net", seg=12)
        flat_ring(b, (tx, ty, 0.6 + h * 0.72 - 0.2), r * 0.98, r + 0.4, 0.1, "visor", seg=12)
    # The pipe run from the farm to the mount.
    for dz in (0.0, 0.9):
        pipe(b, [(14.0, -11.0, 2.4 + dz), (6.0, -8.0, 2.4 + dz), (3.4, -3.0, 2.4 + dz),
                 (3.4, -1.0, 2.4 + dz), (3.4, 2.4, 2.4 + dz)], 0.34, "metal", flanges=False)
    pipe(b, [(9.0, -12.0, 10.6), (9.0, -12.0, 12.4), (4.0, -6.0, 12.4), (4.0, 0.0, 6.0)], 0.3, "cable", flanges=False)
    # A pump house and its cabinets.
    b.box((16.0, -3.0, 1.7), (5.0, 6.0, 2.2), "paint2", bevel=0.05, seg=1)
    b.box((16.0, -3.0, 3.0), (5.2, 6.2, 0.4), "metal", bevel=0.0, smooth=False)
    b.box((13.4, -6.1, 2.0), (0.1, 0.1, 1.2), "visor", bevel=0.0, smooth=False)
    for i in range(3):
        b.box((15.0 + i * 1.2, -6.2, 1.2), (0.9, 0.5, 1.4), "dark", bevel=0.0, smooth=False)

    # -- the comms antenna ----------------------------------------------------------------------------------
    b.cylinder((-13.5, -11.0, 1.9), 2.0, 2.6, "metal", axis="Z", seg=12)
    b.cylinder((-13.5, -11.0, 3.5), 2.2, 0.4, "dark", axis="Z", seg=12)
    with b.xf(tr(-13.5, -11.0, 4.4) @ rot("Z", 35) @ rot("X", -34)):
        # The dish: a shallow pale bowl with a metal rim, and its feed on three struts.
        b.cylinder((0, 0, 0), 1.3, 0.6, "white", axis="Z", seg=16, r2=4.6)
        b.cylinder((0, 0, 0.28), 4.65, 0.22, "metal", axis="Z", seg=16)
        b.cylinder((0, 0, -0.4), 0.9, 0.8, "dark", axis="Z", seg=10)
        for a in (90, 210, 330):
            ar = math.radians(a)
            b.tube([(3.9 * math.cos(ar), 3.9 * math.sin(ar), 0.4), (0, 0, 1.9)], 0.08, "metal", seg=4)
        b.cylinder((0, 0, 2.1), 0.5, 0.7, "dark", axis="Z", seg=10)
    b.cylinder((-13.5, -11.0, 6.0), 0.16, 3.2, "metal", axis="Z", seg=8)
    b.cylinder((-13.5, -11.0, 7.5), 0.3, 0.5, "glow", axis="Z", seg=8)
    # The mast that keeps the complex in touch with the ships already in orbit.
    mast(b, (-16.5, 14.0, 0.6), 9.0, 0.16, 3)

    # -- yard lighting and the service gantry ---------------------------------------------------------------
    for (x, y) in ((-16.0, 6.0), (2.0, -16.0), (16.0, 6.0), (-2.0, 16.0)):
        b.box((x, y, 1.1), (0.24, 0.24, 1.0), "metal", bevel=0.0, smooth=False)
        lamp(b, (x, y, 1.7), 0.2)
    catwalk(b, (-1.0, 6.0, 4.4), (9.0, 1.6), rails=1.0)
    b.box((-1.0, 5.15, 4.5), (8.4, 0.12, 0.14), "visor", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        b.tube([(TW_X + sx * 4.6, TW_Y - 4.6, 4.2), (TW_X + sx * 4.6, TW_Y - 4.6, 11.0)], 0.12, "metal", seg=6)
    b.box((TW_X, TW_Y - 5.2, 4.3), (9.4, 0.12, 0.16), "visor", bevel=0.0, smooth=False)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.orbital", b, out_path(DEFAULT_OUT), {"kind": "building", "size": SIZE, "height": HEIGHT},
                  ao_dist=2.0, max_edge=5.0)


run(main)
