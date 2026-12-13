"""科研所 (docs/02 §4.2 科研): the research institute, three cells square and 16 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/lab.py -- [out.glb]

A glass-domed experiment drum with a slender observation mast on its crown, a side wing of labs whose
walls carry rows of small lit windows, a cluster of low cooling units standing on the forecourt, and a
raised skylight lantern on the wing roof. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import block, export_static, foundation, frustum, lamp, pipe  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/buildings/lab.glb")
SEED = 3204
SIZE = 3
HEIGHT = 16.0

W = 21.8              # the slab; the kerb ring reaches 22.1 m, inside the 24 m limit
DECK = 0.5            # the top of the foundation
DRUM = (-3.8, 2.2)    # the centre of the experiment drum
DRUM_R = 4.3
DRUM_H = 4.3          # the height of the drum wall
WING = (7.6, 3.0)     # the centre of the lab wing


# -- local vocabulary -------------------------------------------------------------------------------


def poly_prism(b, c, r0, r1, h, mat, n=8, phase=0.0, bevel=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, c[2] - h / 2), (r1, c[2] + h / 2)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def flat_ring(b, c, r_in, r_out, depth, mat, seg=32):
    """A horizontal annulus."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def cooling_unit(b, c, r=1.35, h=2.6):
    """A low heat exchanger: a finned block under a fan cowl. Not a chimney."""
    x, y = c
    b.box((x, y, DECK + 0.2), (2 * r + 0.5, 2 * r + 0.5, 0.4), "metal", bevel=0.04, seg=1)
    block(b, (x, y, DECK + 0.4 + h / 2), (2 * r, 2 * r, h), "paint2", ch=0.35, bevel=0.05, top=0.92)
    # The cooling fins on two faces.
    for k in range(5):
        yy = -r + 0.35 + k * (2 * r - 0.7) / 4
        b.box((x, y + yy, DECK + 0.4 + h * 0.5), (2 * r + 0.12, 0.14, h * 0.62), "metal",
              bevel=0.0, smooth=False)
    # Angled louvres on the front.
    for k in range(3):
        b.box((x, y - r - 0.08, DECK + 0.9 + k * 0.5), (2 * r - 0.6, 0.1, 0.2), "dark",
              bevel=0.0, smooth=False, rot=rot("X", -32))
    # The fan housing on top, with a lit grille instead of a round cowl.
    block(b, (x, y, DECK + 0.4 + h + 0.3), (2 * r - 0.1, 2 * r - 0.1, 0.6), "metal",
          ch=0.3, bevel=0.04, top=0.82)
    for (dx, dy, sx, sy) in ((0.0, -r + 0.3, 1.7, 0.12), (0.0, r - 0.3, 1.7, 0.12),
                             (-r + 0.3, 0.0, 0.12, 1.7), (r - 0.3, 0.0, 0.12, 1.7)):
        b.box((x + dx, y + dy, DECK + 0.4 + h + 0.62), (sx, sy, 0.08), "visor",
              bevel=0.0, smooth=False)
    b.box((x, y, DECK + 0.4 + h + 0.63), (1.0, 0.26, 0.1), "metal", bevel=0.0, smooth=False)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=DECK)

    # -- the experiment drum and its glass crown ------------------------------------------------------
    dx, dy = DRUM
    poly_prism(b, (dx, dy, DECK + DRUM_H / 2), DRUM_R + 0.35, DRUM_R, DRUM_H, "paint", n=8,
               phase=math.pi / 8, bevel=0.07)
    poly_prism(b, (dx, dy, DECK + DRUM_H + 0.15), DRUM_R + 0.15, DRUM_R + 0.1, 0.3, "metal", n=8,
               phase=math.pi / 8, bevel=0.04)
    flat_ring(b, (dx, dy, DECK + DRUM_H - 0.15), DRUM_R - 0.1, DRUM_R + 0.12, 0.08, "visor", seg=32)
    # Panels round the drum.
    for k in range(8):
        a = math.radians(45 * k + 22.5)
        r = (DRUM_R + 0.1) * math.cos(math.pi / 8)
        plate_at(b, (dx + r * math.cos(a), dy + r * math.sin(a), DECK + DRUM_H * 0.55),
                 (math.cos(a), math.sin(a), 0), rect(2.0, 1.5, 0.25), 0.2, "metal",
                 ch=0.05, inset=0.3, rise=0.04, mat2="dark")
    # The glass crown and its ribs.
    b.ball((dx, dy, DECK + DRUM_H + 0.2), (DRUM_R, DRUM_R, 3.9), "glass", n=32)
    for k in range(8):
        a = math.radians(45 * k)
        pts = []
        for j in range(6):
            t = (math.pi / 2) * j / 5
            pts.append((dx + (DRUM_R - 0.06) * math.cos(t) * math.cos(a),
                        dy + (DRUM_R - 0.06) * math.cos(t) * math.sin(a),
                        DECK + DRUM_H + 0.2 + 3.86 * math.sin(t)))
        b.tube(pts, 0.11, "metal", seg=6)
    flat_ring(b, (dx, dy, DECK + DRUM_H + 0.2), DRUM_R - 0.2, DRUM_R - 0.02, 0.1, "metal", seg=32)
    # The airlock on the front of the drum.
    b.box((dx, dy - DRUM_R - 0.5, DECK + 1.5), (2.6, 1.4, 3.0), "paint", bevel=0.06, seg=1)
    b.box((dx, dy - DRUM_R - 1.25, DECK + 1.6), (1.4, 0.12, 1.8), "visor", bevel=0.0, smooth=False)
    b.box((dx, dy - DRUM_R - 1.3, DECK + 2.75), (1.9, 0.2, 0.2), "metal", bevel=0.0, smooth=False)

    # -- the observation mast on the crown ---------------------------------------------------------------
    mz = DECK + DRUM_H + 3.7          # the crown of the dome, where the mast starts
    b.cylinder((dx, dy, mz + 2.3), 0.22, 4.6, "metal", axis="Z", seg=10)
    b.cylinder((dx, dy, mz + 4.7), 0.34, 0.3, "metal", axis="Z", seg=10)
    b.box((dx, dy, mz + 5.5), (1.3, 1.1, 1.2), "metal", bevel=0.05, seg=1)
    b.cylinder((dx, dy - 0.62, mz + 5.5), 0.3, 0.3, "visor", axis="Y", seg=12)
    b.tube([(dx, dy, mz + 6.15), (dx, dy, mz + 6.5)], 0.08, "metal", seg=6)
    b.cylinder((dx, dy, mz + 6.65), 0.16, 0.3, "glow", axis="Z", seg=8)
    for k in range(3):
        a = math.radians(120 * k)
        b.tube([(dx, dy, mz + 3.6),
                (dx + 0.95 * math.cos(a), dy + 0.95 * math.sin(a), mz + 4.7)], 0.05, "metal", seg=4)

    # -- the lab wing -----------------------------------------------------------------------------------
    wx, wy = WING
    block(b, (wx, wy, DECK + 4.1), (6.0, 10.0, 8.2), "paint", ch=0.9, bevel=0.07, top=0.9)
    # Its raked roof and the ribs on it.
    b.box((wx, wy + 0.4, DECK + 8.4), (6.2, 9.2, 0.5), "metal", bevel=0.05, seg=1)
    for k in range(5):
        b.box((wx, wy - 3.4 + k * 1.9, DECK + 8.75), (5.6, 0.22, 0.3), "metal", bevel=0.0, smooth=False)
    # Rows of small lit windows on the front and the outer flank.
    for r in range(3):
        for c in range(6):
            b.box((wx - 2.3 + c * 0.92, wy - 5.05, DECK + 2.4 + r * 1.75), (0.5, 0.1, 0.62), "lamp",
                  bevel=0.0, smooth=False)
    for r in range(2):
        for c in range(4):
            b.box((wx + 3.05, wy - 3.2 + c * 2.1, DECK + 2.4 + r * 1.75), (0.1, 0.5, 0.62), "lamp",
                  bevel=0.0, smooth=False)
    # A canopy over the window rows and a lit door under it.
    b.box((wx, wy - 5.5, DECK + 7.2), (6.6, 1.3, 0.4), "metal", bevel=0.05, seg=1)
    b.box((wx, wy - 6.1, DECK + 6.95), (6.0, 0.12, 0.16), "visor", bevel=0.0, smooth=False)
    b.box((wx, wy - 5.02, DECK + 1.3), (1.8, 0.14, 2.6), "dark", bevel=0.0, smooth=False)
    b.box((wx, wy - 5.14, DECK + 2.5), (1.5, 0.1, 0.16), "visor", bevel=0.0, smooth=False)
    # The skylight lantern on the roof.
    b.box((wx, wy, DECK + 8.6), (3.6, 4.0, 0.3), "metal", bevel=0.04, seg=1)
    b.box((wx, wy, DECK + 8.76), (3.0, 3.4, 0.06), "visor", bevel=0.0, smooth=False)
    block(b, (wx, wy, DECK + 9.8), (3.2, 3.6, 1.8), "metal", ch=0.5, bevel=0.05, top=0.78)
    b.box((wx, wy - 1.76, DECK + 9.9), (2.1, 0.12, 1.2), "glass", bevel=0.0, smooth=False)
    b.box((wx, wy - 1.82, DECK + 9.9), (1.7, 0.08, 0.85), "screen", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        b.box((wx + sx * 1.05, wy - 1.78, DECK + 9.9), (0.16, 0.14, 1.3), "metal",
              bevel=0.0, smooth=False)

    # -- the cooling units on the forecourt ----------------------------------------------------------------
    for (cx, cy) in ((-8.6, -4.4), (-5.2, -6.4), (-1.4, -7.2), (2.4, -6.6)):
        cooling_unit(b, (cx, cy))
    # The header that feeds them.
    pipe(b, [(-9.8, -3.0, DECK + 1.0), (-9.8, -3.0, DECK + 0.7), (3.6, -3.0, DECK + 0.7),
             (3.6, -6.0, DECK + 0.7), (3.6, -6.0, DECK + 1.8)], 0.16, "cable", flanges=False)
    for (cx, cy) in ((-8.6, -4.4), (-1.4, -7.2)):
        b.tube([(cx, cy + 1.4, DECK + 1.4), (cx, cy + 1.4, DECK + 0.7), (cx, -3.0, DECK + 0.7)],
               0.13, "cable", seg=5)

    # -- the forecourt and the ground gear -----------------------------------------------------------------
    b.box((0.0, -1.0, DECK + 0.06), (18.0, 6.0, 0.12), "paint2", bevel=0.0, smooth=False)
    for (x, y) in ((-9.6, -8.4), (8.4, -8.6)):
        b.box((x, y, DECK + 1.1), (1.6, 1.2, 2.2), "paint", bevel=0.05, seg=1)
        b.box((x, y, DECK + 2.25), (1.8, 1.4, 0.2), "metal", bevel=0.03, seg=1)
        b.box((x, y - 0.65, DECK + 1.3), (1.0, 0.1, 0.5), "visor", bevel=0.0, smooth=False)
    # A walkway from the airlock to the wing.
    b.box((2.4, 2.2, DECK + 0.5), (4.4, 2.2, 0.3), "metal", bevel=0.04, seg=1)
    for k in range(4):
        b.box((0.6 + k * 1.2, 2.2, DECK + 0.3), (0.1, 2.2, 0.6), "metal", bevel=0.0, smooth=False)
    for (x, y) in ((-9.8, 8.6), (9.8, 8.6)):
        b.cylinder((x, y, DECK + 0.4), 0.09, 0.8, "metal", axis="Z", seg=6)
        lamp(b, (x, y, DECK + 0.85), 0.14, seg=6)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.lab", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=4.0)


run(main)
