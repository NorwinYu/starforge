"""聚变电站 (docs/02 §4.2 能源): the fusion plant, three cells square and 16 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/fusion.py -- [out.glb]

A containment ring: twelve coil pods are bolted shoulder to shoulder around a dodecagonal drum and
held clear of it on raked struts, a lit plasma annulus caps the ring, and a tapered constraint column
climbs through the ring's mouth to a crown of radiator blades. The front faces -Y. SF_FAST=1 coarsens
the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/buildings/fusion.glb")
SEED = 3101
SIZE = 3
HEIGHT = 16.0
FOOT = 22.08          # the slab; the kerb ring reaches 22.4 m, inside the 24 m limit

RING_R = 7.35         # the radius the coil pods stand on
POD_HW = 1.55         # a pod's half width across the ring
POD_HD = 1.75         # a pod's half depth along the radius
POD_Z0, POD_Z1 = 4.55, 8.05
COL_Z0, COL_Z1 = 3.3, 12.35


def poly_prism(b, c, r0, r1, h, mat, n=12, phase=0.0, bevel=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, c[2] - h / 2), (r1, c[2] + h / 2)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def flat_ring(b, c, r_in, r_out, depth, mat, seg=36):
    """A horizontal annulus lying flat."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def blade(b, ang, r0, r1, z0, z1, w0, w1, t0, t1, mat, bevel=0.0):
    """A canted fin: its foot sits at radius r0, its head at r1, w wide and t thick."""
    ca, sa = math.cos(ang), math.sin(ang)
    pts = []
    for (r, z, w, t) in ((r0, z0, w0, t0), (r1, z1, w1, t1)):
        for sr in (-1, 1):
            for st in (-1, 1):
                rr = r + sr * t / 2
                pts.append((rr * ca - st * w / 2 * sa, rr * sa + st * w / 2 * ca, z))
    b.hull(pts, mat, bevel=bevel)


def pod(b, ang):
    """One coil pod of the ring: an armoured block with a lit band round its waist."""
    ca, sa = math.cos(ang), math.sin(ang)
    x, y = RING_R * ca, RING_R * sa
    # The block itself, its outer face leaning back.
    pts = []
    for (r, z, hw) in ((RING_R - POD_HD * 0.85, POD_Z0, POD_HW * 0.8),
                       (RING_R + POD_HD, POD_Z0, POD_HW * 0.88),
                       (RING_R + POD_HD * 0.95, POD_Z1, POD_HW),
                       (RING_R - POD_HD * 0.8, POD_Z1, POD_HW * 0.9)):
        for st in (-1, 1):
            px = r * ca - st * hw * sa
            py = r * sa + st * hw * ca
            pts.append((px, py, z))
    b.hull(pts, "paint", bevel=0.07)
    # A dark skirt under it, and a metal collar over its top.
    b.box((x, y, POD_Z0 + 0.12), (POD_HD * 1.85, POD_HW * 1.9, 0.34), "dark",
          bevel=0.0, smooth=False, rot=rot("Z", math.degrees(ang)))
    b.box((x, y, POD_Z1 - 0.12), (POD_HD * 1.9, POD_HW * 1.95, 0.34), "metal",
          bevel=0.0, smooth=False, rot=rot("Z", math.degrees(ang)))
    # The coil band: four lit strips round the waist.
    zc = POD_Z0 + 1.45
    for st in (-1, 1):
        b.box((x + st * POD_HD * 0.98 * ca, y + st * POD_HD * 0.98 * sa, zc),
              (0.16, POD_HW * 1.7, 0.5), "visor", bevel=0.0, smooth=False, rot=rot("Z", math.degrees(ang)))
    for st in (-1, 1):
        b.box((x - st * POD_HW * 0.94 * sa, y + st * POD_HW * 0.94 * ca, zc),
              (POD_HD * 1.7, 0.16, 0.5), "visor", bevel=0.0, smooth=False, rot=rot("Z", math.degrees(ang)))
    # A glow line on the outer face, and cooling ribs on the inner face.
    b.box((x + (POD_HD + 0.08) * ca, y + (POD_HD + 0.08) * sa, zc + 0.95),
          (0.16, POD_HW * 1.5, 0.22), "glow", bevel=0.0, smooth=False, rot=rot("Z", math.degrees(ang)))
    for j in range(3):
        b.box((x - (POD_HD * 0.86 - j * 0.26) * ca, y - (POD_HD * 0.86 - j * 0.26) * sa, POD_Z1 - 0.48),
              (0.14, POD_HW * 1.5, 0.6), "metal", bevel=0.0, smooth=False, rot=rot("Z", math.degrees(ang)))
    # Corner bolts on the top collar.
    for st in (-1, 1):
        for sr in (-1, 1):
            rr = RING_R + sr * POD_HD * 0.78
            hw = POD_HW * 0.84 * st
            b.cylinder((rr * ca - hw * sa, rr * sa + hw * ca, POD_Z1 + 0.14), 0.14, 0.22,
                       "dark", axis="Z", seg=6)


def build(b):
    foundation(b, FOOT, FOOT, depth=4.0, plinth=0.5)

    # -- the drum the ring is bolted to ---------------------------------------------------------------
    poly_prism(b, (0, 0, 1.25), 9.35, 9.0, 1.5, "paint", n=12, phase=0.0, bevel=0.07)
    poly_prism(b, (0, 0, 2.15), 9.05, 8.75, 0.3, "metal", n=12)
    poly_prism(b, (0, 0, 2.65), 8.7, 8.4, 0.7, "dark", n=12)
    poly_prism(b, (0, 0, 3.12), 8.45, 8.3, 0.26, "metal", n=12)
    # Deck plates around the drum, so the plinth is not one flat disc.
    for k in range(12):
        a = 2 * math.pi * (k + 0.5) / 12
        b.box((10.0 * math.cos(a), 10.0 * math.sin(a), 0.58), (1.5, 2.6, 0.16), "paint2",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
        b.box((10.0 * math.cos(a), 10.0 * math.sin(a), 0.68), (0.2, 2.2, 0.06), "visor",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))

    # -- the coil ring ------------------------------------------------------------------------------
    for k in range(12):
        pod(b, 2 * math.pi * k / 12)

    # -- the plasma annulus that caps the ring ------------------------------------------------------
    flat_ring(b, (0, 0, POD_Z1 + 0.12), 5.6, 9.15, 0.36, "visor", seg=48)
    flat_ring(b, (0, 0, POD_Z1 + 0.24), 4.95, 5.55, 0.3, "glow", seg=40)
    # A guard rail of short posts round the lit annulus.
    for k in range(24):
        a = 2 * math.pi * k / 24
        b.box((9.05 * math.cos(a), 9.05 * math.sin(a), POD_Z1 + 0.6), (0.16, 0.16, 0.72), "metal",
              bevel=0.0, smooth=False)

    # -- the raked struts that hold the ring clear of the drum ---------------------------------------
    for k in range(6):
        a = 2 * math.pi * k / 6 + 0.26
        ca, sa = math.cos(a), math.sin(a)
        pts = []
        for (r, z, hw, t) in ((8.5, 3.1, 0.44, 0.55), (RING_R + POD_HD * 0.55, POD_Z0 + 0.1, 0.34, 0.4)):
            for sr in (-1, 1):
                for st in (-1, 1):
                    rr = r + sr * t / 2
                    pts.append((rr * ca - st * hw * sa, rr * sa + st * hw * ca, z))
        b.hull(pts, "metal", bevel=0.04)
        b.box((8.3 * ca, 8.3 * sa, 3.6), (0.8, 0.2, 0.24), "visor", bevel=0.0, smooth=False,
              rot=rot("Z", math.degrees(a)))

    # -- the constraint column in the middle ---------------------------------------------------------
    poly_prism(b, (0, 0, (COL_Z0 + COL_Z1) / 2), 2.45, 1.6, COL_Z1 - COL_Z0, "paint", n=8,
               phase=math.pi / 8, bevel=0.06)
    for k in range(8):
        a = math.pi / 8 + 2 * math.pi * k / 8
        b.box((2.0 * math.cos(a), 2.0 * math.sin(a), (COL_Z0 + COL_Z1) / 2),
              (0.16, 0.4, COL_Z1 - COL_Z0 - 0.8), "metal", bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
    # The coil rings that clamp the column.
    for z in (4.6, 6.6, 8.6, 10.6):
        r = 2.45 - (z - COL_Z0) / (COL_Z1 - COL_Z0) * 0.85
        poly_prism(b, (0, 0, z), r + 0.26, r + 0.26, 0.5, "metal", n=8, phase=math.pi / 8, bevel=0.04)
        poly_prism(b, (0, 0, z), r + 0.3, r + 0.3, 0.18, "visor", n=8, phase=math.pi / 8)
    # A lit slot up the column's front.
    b.box((0, -1.95, 7.4), (0.32, 0.12, 6.4), "glow", bevel=0.0, smooth=False)

    # -- the radiator crown on the column's head ------------------------------------------------------
    poly_prism(b, (0, 0, 12.6), 2.0, 1.9, 0.5, "metal", n=8, phase=math.pi / 8, bevel=0.05)
    for k in range(12):
        a = 2 * math.pi * k / 12 + math.pi / 12
        blade(b, a, 1.45, 3.15, 12.85, 15.0, 0.62, 1.25, 0.14, 0.1, "metal", bevel=0.03)
        ca, sa = math.cos(a), math.sin(a)
        b.box((3.05 * ca, 3.05 * sa, 13.9), (0.08, 0.95, 1.7), "visor", bevel=0.0, smooth=False,
              rot=rot("Z", math.degrees(a)))
    poly_prism(b, (0, 0, 15.2), 1.55, 1.3, 0.4, "dark", n=8, phase=math.pi / 8, bevel=0.04)
    poly_prism(b, (0, 0, 15.5), 1.35, 1.35, 0.2, "visor", n=8, phase=math.pi / 8)
    b.tube([(0, 0, 15.55), (0, 0, 15.8)], 0.09, "metal", seg=6)
    b.cylinder((0, 0, 15.78), 0.18, 0.22, "glow", axis="Z", seg=8)

    # -- energy conduits from the ring into the drum -------------------------------------------------
    for k in range(4):
        a = math.radians(45 + 90 * k)
        ca, sa = math.cos(a), math.sin(a)
        b.tube([((RING_R + POD_HD) * ca, (RING_R + POD_HD) * sa, 5.6),
                (9.8 * ca, 9.8 * sa, 4.6), (9.8 * ca, 9.8 * sa, 2.2), (8.6 * ca, 8.6 * sa, 1.5)],
               0.22, "cable", seg=8)
        b.box((8.6 * ca, 8.6 * sa, 1.6), (0.8, 0.8, 0.34), "dark", bevel=0.0, smooth=False,
              rot=rot("Z", math.degrees(a)))
        b.box((8.6 * ca, 8.6 * sa, 1.84), (0.5, 0.5, 0.08), "glow", bevel=0.0, smooth=False,
              rot=rot("Z", math.degrees(a)))

    # -- a service gantry round the column's foot ----------------------------------------------------
    for k in range(8):
        a = math.pi / 8 + 2 * math.pi * k / 8
        b.tube([(2.6 * math.cos(a), 2.6 * math.sin(a), 3.2), (2.6 * math.cos(a), 2.6 * math.sin(a), 4.4)],
               0.07, "metal", seg=5)
    flat_ring(b, (0, 0, 4.45), 2.5, 3.3, 0.12, "net", seg=24)

    # -- lamps round the drum -------------------------------------------------------------------------
    for k in range(8):
        a = math.radians(22.5 + 45 * k)
        x, y = 9.4 * math.cos(a), 9.4 * math.sin(a)
        b.box((x, y, 3.45), (0.34, 0.34, 0.5), "dark", bevel=0.0, smooth=False)
        lamp(b, (x, y, 3.8), 0.17)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.fusion", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=4.0)


run(main)
