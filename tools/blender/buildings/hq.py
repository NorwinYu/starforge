"""基地核心 (docs/02 §4.2 核心, docs/05 M2): the base core, four cells square and 26 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/hq.py -- [out.glb]

A faceted octagonal command bunker. Four canted buttress fins lean in from the plinth and cradle a reactor
tower whose light-filled core shows between the outer armour blades; a ribbed glass dome carries the
command deck, a hovering holographic ring encircles the mast, and a slim antenna spire crowns the whole
thing. The front door faces -Y. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, frustum, lamp, pipe  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/buildings/hq.glb")
SEED = 2101
SIZE = 4
HEIGHT = 26.0

W = SIZE * 8 * 0.92        # the slab; the kerb ring reaches 29.8 m, inside the 32 m limit
PH = math.pi / 8           # the octagon's phase: its facets face the axes and the diagonals


# -- local vocabulary -------------------------------------------------------------------------------


def poly_prism(b, c, r0, r1, h, mat, n=8, phase=0.0, bevel=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, c[2] - h / 2), (r1, c[2] + h / 2)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def flat_ring(b, c, r_in, r_out, depth, mat, seg=24):
    """A horizontal annulus: a collar or a hovering ring."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def radial_box(b, ang, r, z, s, mat, bevel=0.0, smooth=False):
    """A box on a radial bearing: s is (radial, tangential, vertical)."""
    b.box((r * math.cos(ang), r * math.sin(ang), z), s, mat, bevel=bevel, seg=1, smooth=smooth,
          rot=rot("Z", math.degrees(ang)))


def blade(b, ang, r0, r1, z0, z1, w0, w1, t0, t1, mat, bevel=0.0):
    """A leaning fin: its foot sits at radius r0, its head at r1, w wide and t thick."""
    ca, sa = math.cos(ang), math.sin(ang)
    pts = []
    for (r, z, w, t) in ((r0, z0, w0, t0), (r1, z1, w1, t1)):
        for sr in (-1, 1):
            for st in (-1, 1):
                rr = r + sr * t / 2
                pts.append((rr * ca - st * w / 2 * sa, rr * sa + st * w / 2 * ca, z))
    b.hull(pts, mat, bevel=bevel)


def portal(b, c, w, h, mat="dark", glow_mat="visor"):
    """A lit doorway in a wall facing -Y, c is the centre of the sill."""
    b.box((c[0], c[1] + 0.35, c[2] + h / 2), (w, 0.8, h), mat, bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((c[0] + s * (w / 2 + 0.22), c[1] - 0.06, c[2] + h / 2), (0.36, 0.26, h + 0.6), "metal",
              bevel=0.0, smooth=False)
    b.box((c[0], c[1] - 0.06, c[2] + h + 0.25), (w + 0.9, 0.26, 0.4), "metal", bevel=0.0, smooth=False)
    b.box((c[0], c[1] - 0.22, c[2] + h + 0.25), (w + 0.4, 0.1, 0.14), glow_mat, bevel=0.0, smooth=False)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=0.5)

    # -- the bunker plinth: a battered octagon, a dark skirt and a cantilevered lip -------------------
    poly_prism(b, (0, 0, 0.95), 14.2, 13.9, 0.9, "dark", n=8, phase=PH)
    poly_prism(b, (0, 0, 3.2), 13.2, 12.0, 3.6, "paint", n=8, phase=PH, bevel=0.07)
    poly_prism(b, (0, 0, 5.35), 13.0, 11.8, 0.7, "metal", n=8, phase=PH, bevel=0.04)
    # A cold light line in the shadow under the lip.
    flat_ring(b, (0, 0, 4.9), 11.5, 12.4, 0.1, "visor", seg=32)
    # Bolted armour plates on the facets of the plinth, the front one left clear for the door.
    for k in range(8):
        a = math.radians(45 * k)
        if k == 6:
            continue
        r = 12.6 * math.cos(math.pi / 8)
        plate_at(b, (r * math.cos(a), r * math.sin(a), 3.2), (math.cos(a), math.sin(a), 0),
                 rect(4.4, 2.6, 0.4), 0.22, "metal", ch=0.06, inset=0.3, rise=0.05, mat2="dark")

    # -- four canted buttress fins that cradle the tower --------------------------------------------
    for k in range(4):
        a = math.radians(45 + 90 * k)
        blade(b, a, 12.6, 9.9, 0.6, 12.0, 3.6, 2.0, 2.6, 1.4, "metal", bevel=0.06)
        sx, sy = math.cos(a + 0.3), math.sin(a + 0.3)
        b.box((10.1 * sx, 10.1 * sy, 6.6), (0.2, 0.2, 10.8), "visor", bevel=0.0, smooth=False)

    # -- the reactor tower: armour blades with the core showing through ------------------------------
    for k in range(8):
        a = 2 * math.pi * k / 8
        blade(b, a, 9.6, 8.6, 5.7, 13.2, 4.4, 4.0, 1.3, 1.1, "paint", bevel=0.05)
        radial_box(b, a, 9.9, 9.4, (0.12, 0.34, 6.6), "visor")
    poly_prism(b, (0, 0, 6.4), 5.4, 4.8, 1.4, "metal", n=8, phase=PH, bevel=0.05)
    # The core itself: a cold containment field around an amber plasma column.
    b.cylinder((0, 0, 9.7), 3.0, 7.0, "visor", axis="Z", seg=16)
    b.cylinder((0, 0, 9.7), 1.4, 5.8, "glow", axis="Z", seg=12)
    flat_ring(b, (0, 0, 7.0), 3.2, 4.6, 0.55, "metal", seg=16)
    flat_ring(b, (0, 0, 12.6), 3.2, 4.6, 0.55, "metal", seg=16)

    # -- the command deck: a cantilevred plate, a solid cabin and a ribbed glass dome ----------------
    poly_prism(b, (0, 0, 13.85), 10.2, 9.8, 0.9, "metal", n=8, phase=PH, bevel=0.05)
    flat_ring(b, (0, 0, 13.36), 6.6, 7.8, 0.12, "visor", seg=28)
    poly_prism(b, (0, 0, 15.15), 6.9, 6.5, 1.7, "paint", n=8, phase=PH, bevel=0.05)
    flat_ring(b, (0, 0, 15.95), 6.4, 6.9, 0.14, "gold", seg=24)
    b.ball((0, 0, 16.0), (6.8, 6.8, 3.4), "glass", n=32)
    for k in range(8):
        a = 2 * math.pi * k / 8
        pts = []
        for j in range(5):
            u = j / 4
            pts.append((6.85 * math.sin(u * math.pi / 2) * math.cos(a),
                        6.85 * math.sin(u * math.pi / 2) * math.sin(a),
                        16.0 + 3.45 * math.cos(u * math.pi / 2)))
        b.tube(pts, 0.13, "metal", seg=6)
    # The holographic table under the dome.
    flat_ring(b, (0, 0, 16.6), 3.0, 4.8, 0.08, "screen", seg=20)

    # -- the upper collar, its radiator fins and the hovering ring -----------------------------------
    poly_prism(b, (0, 0, 19.9), 4.4, 3.2, 1.0, "metal", n=6, phase=0.0, bevel=0.05)
    for k in range(8):
        a = 2 * math.pi * k / 8 + 0.39
        radial_box(b, a, 4.0, 19.6, (1.4, 0.14, 1.9), "metal")
    flat_ring(b, (0, 0, 20.8), 6.2, 8.0, 0.14, "visor", seg=32)
    for k in range(8):
        a = 2 * math.pi * k / 8
        b.box((7.1 * math.cos(a), 7.1 * math.sin(a), 20.82), (0.5, 0.5, 0.36), "glow",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
        b.tube([(1.7 * math.cos(a), 1.7 * math.sin(a), 20.4), (6.4 * math.cos(a), 6.4 * math.sin(a), 20.75)],
               0.06, "metal", seg=5)

    # -- the mast and its antenna array ---------------------------------------------------------------
    poly_prism(b, (0, 0, 22.8), 1.8, 0.85, 4.8, "metal", n=6, phase=0.0)
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.5
        with b.xf(tr(1.9 * math.cos(a), 1.9 * math.sin(a), 23.2) @ rot("Z", math.degrees(a)) @ rot("X", 22)):
            b.box((0, 0, 0), (0.28, 2.0, 3.0), "dark", bevel=0.0, smooth=False)
            for i in range(3):
                for j in range(4):
                    b.box((0.18, -0.62 + i * 0.62, -0.95 + j * 0.64), (0.1, 0.5, 0.46), "visor",
                          bevel=0.0, smooth=False)
    b.tube([(0, 0, 25.2), (0, 0, 25.75)], 0.11, "metal", seg=6)
    b.cylinder((0, 0, 25.7), 0.28, 0.6, "glow", axis="Z", seg=8)
    # A dish and two sensor masts.
    b.cylinder((0, 0, 20.6), 0.85, 0.5, "dark", axis="Z", seg=12)
    with b.xf(tr(0, 0, 20.8) @ rot("X", -55)):
        frustum(b, (0, 0.1, 0), 1.4, 0.42, 0.5, "metal", axis="Y", seg=20)
    for sx in (-1, 1):
        b.tube([(sx * 2.7, 0, 20.3), (sx * 2.7, 0, 22.4)], 0.07, "metal", seg=5)
        b.cylinder((sx * 2.7, 0, 22.5), 0.17, 0.3, "glow", axis="Z", seg=8)

    # -- the entrance and the service plant ---------------------------------------------------------
    portal(b, (0, -12.1, 0.5), 4.6, 4.2)
    # Energy conduits climbing from the plinth into the core.
    for k in range(4):
        a = math.radians(45 + 90 * k)
        sx, sy = math.cos(a), math.sin(a)
        pipe(b, [(11.2 * sx, 11.2 * sy, 5.2), (11.2 * sx, 11.2 * sy, 7.0), (5.4 * sx, 5.4 * sy, 7.0),
                 (5.4 * sx, 5.4 * sy, 9.4)], 0.22, "cable", flanges=False)
    # Storage tanks on the back shoulder.
    for (tx, ty) in ((-8.6, 8.9), (-5.9, 9.8), (9.0, 8.2)):
        b.cylinder((tx, ty, 5.2), 1.0, 2.4, "paint", axis="Z", seg=16)
        b.cylinder((tx, ty, 4.7), 1.06, 0.2, "metal", axis="Z", seg=16)
        b.cylinder((tx, ty, 6.4), 1.06, 0.2, "metal", axis="Z", seg=16)
        b.cylinder((tx, ty, 6.6), 0.45, 0.4, "dark", axis="Z", seg=10)
    # Floodlights on the plinth shoulder.
    for k in range(4):
        a = math.radians(45 + 90 * k)
        x, y = 11.4 * math.cos(a), 11.4 * math.sin(a)
        b.box((x, y, 6.1), (0.5, 0.5, 0.5), "dark", bevel=0.0, smooth=False)
        lamp(b, (x, y, 6.6), 0.3)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.hq", b, out_path(DEFAULT_OUT), {"kind": "building", "size": SIZE, "height": HEIGHT},
                  ao_dist=1.6, max_edge=4.0)


run(main)
