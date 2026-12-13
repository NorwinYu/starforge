"""车辆工厂 (docs/05 M2): the vehicle factory, three cells square and 14 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/depot.py -- [out.glb]

A vaulted assembly hall: a pointed arch of armour facets over a deep bay, with two levitating door leaves
held clear of the dock floor by a magnetic emitter, a bank of storage cylinders along the left flank, a
radiator fin array on the right and a gantry tower over the back. The front faces -Y. SF_FAST=1
coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/buildings/depot.glb")
SEED = 2107
SIZE = 3
HEIGHT = 14.0

W = 21.6          # the slab; the kerb ring reaches 21.9 m, inside the 22 m limit
DOCK = 1.6        # the loading dock the bay floor stands on
APEX = 11.4       # the top of the vault
Y0, Y1 = -0.8, 6.6   # the bay, front to back


# -- local vocabulary -------------------------------------------------------------------------------


def band(b, p0, p1, d0, d1, y0, y1, mat, bevel=0.0):
    """A panel following the XZ segment p0 to p1, running between offsets d0 and d1.

    Positive offsets go inwards, towards the middle of the vault.
    """
    dx, dz = p1[0] - p0[0], p1[1] - p0[1]
    ln = math.hypot(dx, dz)
    nx, nz = dz / ln, -dx / ln
    out = [(p0[0] + nx * d0, p0[1] + nz * d0), (p1[0] + nx * d0, p1[1] + nz * d0),
           (p1[0] + nx * d1, p1[1] + nz * d1), (p0[0] + nx * d1, p0[1] + nz * d1)]
    b.prism(out, y0, y1, mat, bevel=bevel)


def poly_ring(b, c, r_in, r_out, depth, mat, seg=24):
    """A horizontal annulus lying flat."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=0.4)

    # -- the dock the bay floor stands on ------------------------------------------------------------
    b.box((0, 2.6, (DOCK - 0.4) / 2 + 0.2), (17.0, 9.6, DOCK - 0.4), "dark", bevel=0.0, smooth=False)

    # -- the vault: a pointed arch of armour facets --------------------------------------------------
    prof = [(-7.0, DOCK), (-7.0, 5.2), (-4.8, 8.8), (0.0, APEX), (4.8, 8.8), (7.0, 5.2), (7.0, DOCK)]
    for i in range(len(prof) - 1):
        p0, p1 = prof[i], prof[i + 1]
        band(b, p0, p1, 0.0, -0.55, Y0, Y1, "paint", bevel=0.05)
        band(b, p0, p1, 0.0, 0.2, Y0 + 0.05, Y1, "dark")
    # Short ribs standing proud of the skin, so the vault reads as panelled.
    for i in range(len(prof) - 1):
        p0, p1 = prof[i], prof[i + 1]
        for yy in (Y0 + 1.2, Y0 + 3.4, Y0 + 5.6):
            band(b, p0, p1, -0.55, -0.78, yy, yy + 0.3, "metal")
    # Armour panels bolted to the two big shoulder facets.
    for sy in (Y0 + 1.6, Y0 + 4.6):
        for s in (-1, 1):
            p0, p1 = (s * 4.8, 8.8), (s * 7.0, 5.2)
            band(b, p0, p1, -0.55, -0.72, sy, sy + 1.8, "metal")
    # A light seam up the ridge and along the shoulders.
    b.box((0.0, (Y0 + Y1) / 2, APEX + 0.12), (0.18, Y1 - Y0, 0.18), "visor", bevel=0.0, smooth=False)
    for x in (-4.2, 4.2):
        b.box((x, (Y0 + Y1) / 2, 9.28), (0.16, Y1 - Y0, 0.16), "visor", bevel=0.0, smooth=False)

    # -- the front rim: a heavy frame that outlines the opening ---------------------------------------
    for i in range(len(prof) - 1):
        p0, p1 = prof[i], prof[i + 1]
        band(b, p0, p1, -0.55, -0.95, Y0 - 0.5, Y0 + 0.15, "metal")
    b.box((0, Y0 - 0.62, 6.0), (13.0, 0.16, 0.2), "visor", bevel=0.0, smooth=False)

    # -- the bay interior: dark, with lit gantry rails -----------------------------------------------
    b.box((0, Y1 - 0.35, 4.9), (13.2, 0.4, 6.6), "dark", bevel=0.0, smooth=False)
    for i in range(3):
        b.box((0, Y1 - 0.62, 2.6 + i * 2.1), (11.4, 0.1, 0.16), "lamp", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 6.1, Y1 - 0.7, 3.2), (0.3, 0.3, 3.4), "metal", bevel=0.0, smooth=False)

    # -- the levitating door: two leaves held clear of the dock by a magnetic emitter ----------------
    for s in (-1, 1):
        x = s * 2.45
        b.box((x, Y0 + 0.85, 4.85), (4.3, 0.45, 5.3), "paint", bevel=0.05, seg=1)
        b.box((x, Y0 + 0.85, 7.62), (4.5, 0.6, 0.45), "metal", bevel=0.0, smooth=False)
        b.box((x, Y0 + 0.85, 2.22), (4.4, 0.58, 0.24), "visor", bevel=0.0, smooth=False)
        b.box((x, Y0 + 0.6, 5.9), (2.3, 0.06, 0.8), "screen", bevel=0.0, smooth=False)
        b.box((x, Y0 + 0.6, 3.9), (0.22, 0.06, 4.6), "visor", bevel=0.0, smooth=False)
        for k in range(2):
            b.box((x, Y0 + 0.6, 3.4 + k * 2.2), (4.0, 0.1, 0.12), "dark", bevel=0.0, smooth=False)
        # The magnet shoes that hold the leaf up.
        for k in (-1, 1):
            b.box((x + k * 1.7, Y0 + 0.85, 2.02), (0.5, 0.6, 0.26), "metal", bevel=0.0, smooth=False)
    poly_ring(b, (0, Y0 + 0.85, DOCK), 3.5, 3.9, 0.1, "glow", seg=28)
    poly_ring(b, (0, Y0 + 0.85, DOCK), 2.7, 3.1, 0.08, "visor", seg=24)

    # -- the left flank: a bank of storage cylinders ------------------------------------------------
    for i in range(3):
        y = -2.4 + i * 2.4
        b.cylinder((9.3, y, 2.6), 1.2, 4.4, "paint", axis="Z", seg=16)
        b.cylinder((9.3, y, 1.0), 1.26, 0.24, "metal", axis="Z", seg=16)
        b.cylinder((9.3, y, 4.3), 1.26, 0.24, "metal", axis="Z", seg=16)
        b.cylinder((9.3, y, 4.6), 0.5, 0.4, "dark", axis="Z", seg=10)
        b.box((8.05, y, 2.7), (0.16, 0.44, 3.2), "visor", bevel=0.0, smooth=False)
    b.tube([(9.3, -2.4, 4.9), (9.3, 2.4, 4.9), (6.4, 2.4, 4.9)], 0.22, "cable")

    # -- the right flank: a radiator fin array --------------------------------------------------------
    for i in range(6):
        z = 1.9 + i * 0.72
        b.box((-9.3, 2.6, z), (1.4, 4.4, 0.16), "solar", bevel=0.0, smooth=False)
        b.box((-9.3, 2.6, z + 0.36), (0.22, 4.6, 0.2), "metal", bevel=0.0, smooth=False)
    b.box((-8.3, 2.6, 3.9), (0.46, 4.6, 4.6), "paint", bevel=0.05, seg=1)
    b.tube([(-9.0, 2.6, 6.2), (-9.0, 2.6, 8.4)], 0.14, "metal", seg=6)
    b.cylinder((-9.0, 2.6, 8.6), 0.28, 0.5, "glow", axis="Z", seg=8)

    # -- the gantry tower over the back of the hall ----------------------------------------------------
    tx, ty = 7.9, 8.6
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.tube([(tx + sx * 0.8, ty + sy * 0.8, 0.4), (tx + sx * 0.42, ty + sy * 0.42, 12.6)],
                   0.15, "metal", seg=6)
    for z in (3.4, 6.4, 9.4, 12.4):
        f = 1.0 - (z - 0.4) / 12.2 * 0.48
        for k in range(4):
            a0 = math.radians(45 + 90 * k)
            a1 = math.radians(45 + 90 * (k + 1))
            b.tube([(tx + 0.8 * f * math.cos(a0), ty + 0.8 * f * math.sin(a0), z),
                    (tx + 0.8 * f * math.cos(a1), ty + 0.8 * f * math.sin(a1), z)], 0.06, "metal", seg=5)
    b.box((tx, ty, 12.9), (1.5, 1.5, 0.6), "metal", bevel=0.04, seg=1)
    # The jib, reaching out over the roof of the hall.
    b.box((tx - 0.1, ty - 3.6, 12.6), (0.7, 7.6, 0.5), "metal", bevel=0.04, seg=1)
    b.box((tx - 0.1, ty - 6.9, 12.15), (0.5, 1.4, 0.9), "dark", bevel=0.03, seg=1)
    b.tube([(tx - 0.1, ty - 7.3, 11.7), (tx - 0.1, ty - 7.3, 9.6)], 0.05, "cable", seg=4)
    b.cylinder((tx, ty, 13.5), 0.28, 0.6, "glow", axis="Z", seg=8)
    b.box((tx, ty, 10.4), (1.05, 1.05, 1.6), "paint", bevel=0.04, seg=1)

    # -- the roof: a phased array patch --------------------------------------------------------------
    b.box((0, 4.2, APEX + 0.35), (4.4, 3.0, 0.5), "dark", bevel=0.04, seg=1)
    for i in range(4):
        for j in range(3):
            b.box((-1.5 + i * 1.0, 3.2 + j * 1.0, APEX + 0.62), (0.8, 0.85, 0.1), "visor",
                  bevel=0.0, smooth=False)

    # -- lamps and apron furniture ---------------------------------------------------------------------
    for s in (-1, 1):
        lamp(b, (s * 5.9, Y0 - 1.0, 3.6), 0.26, axis="Y")
        b.box((s * 8.4, Y0 - 1.0, 0.7), (0.4, 0.4, 0.6), "dark", bevel=0.0, smooth=False)
        lamp(b, (s * 8.4, Y0 - 1.0, 1.1), 0.18)
    b.box((-4.6, -4.4, 0.8), (1.6, 1.4, 0.8), "metal", bevel=0.04, seg=1)
    b.box((4.9, -4.7, 0.7), (1.4, 1.4, 0.6), "dark", bevel=0.04, seg=1)
    b.box((-1.6, -4.6, 0.7), (1.2, 1.2, 0.6), "metal", bevel=0.04, seg=1)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.depot", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=4.0)


run(main)
