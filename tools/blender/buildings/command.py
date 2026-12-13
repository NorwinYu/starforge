"""指挥中心 (docs/02 §4.2 指挥): the command centre, four cells square and 24 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/command.py -- [out.glb]

A terraced body of three receding steps carries a wide holographic war table on its top deck, a cluster of
antenna masts around it, and a glazed observation pod cantilevered out over the front wall on raked
struts. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import facing, plate_at, rect  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import block, catwalk, export_static, foundation, frustum, kerb, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/buildings/command.glb")
SEED = 3202
SIZE = 4
HEIGHT = 24.0

W = SIZE * 8 * 0.92        # 29.4 m slab; the kerb ring reaches 29.7 m, inside the 32 m limit
DECK = 0.5                 # the top of the foundation
TABLE = (0.0, 2.0)         # the centre of the war table
DECK_Z = 15.0              # the walking level of the top deck


# -- local vocabulary -------------------------------------------------------------------------------


def flat_ring(b, c, r_in, r_out, depth, mat, seg=32):
    """A horizontal annulus."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def flat_disc(b, c, r, mat, seg=32):
    """A horizontal disc facing up."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", -90)):
        b.disc((0, 0, 0), r, mat, seg=seg)


def beam(b, a, c, w0, w1, mat="metal", bevel=0.03):
    """A tapered rectangular beam from a to c."""
    a, c = Vector(a), Vector(c)
    d = c - a
    if d.length < 1e-6:
        return
    u = d.normalized()
    z = Vector((0.0, 0.0, 1.0))
    z = z - u * z.dot(u)
    if z.length < 1e-6:
        z = Vector((1.0, 0.0, 0.0)) - u * u.x
    z.normalize()
    x = u.cross(z).normalized()
    pts = []
    for p, w in ((a, w0), (c, w1)):
        for sx in (-1, 1):
            for sz in (-1, 1):
                pts.append(tuple(p + x * (sx * w / 2) + z * (sz * w / 2)))
    b.hull(pts, mat, bevel=bevel)


def mast(b, base, h, r=0.13, arms=2, tip="glow"):
    """A slim mast with cross arms and a beacon at the tip."""
    x, y, z = base
    b.tube([(x, y, z), (x, y, z + h)], r, "metal", seg=6)
    for i in range(arms):
        zz = z + h * (0.52 + 0.2 * i)
        w = 1.5 - 0.5 * i
        b.tube([(x - w, y, zz), (x + w, y, zz)], r * 0.42, "metal", seg=5)
    b.cylinder((x, y, z + h + 0.2), r * 1.7, 0.4, tip, axis="Z", seg=8)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=DECK)

    # -- the terraced body: three steps receding from the front ----------------------------------------
    block(b, (0, 0, DECK + 2.85), (21.0, 21.0, 5.7), "paint", ch=2.0, bevel=0.08)
    block(b, (0, 1.6, 8.5), (16.4, 16.4, 4.6), "paint", ch=1.6, bevel=0.08)
    block(b, (0, 3.2, 12.5), (12.2, 12.2, 3.4), "paint", ch=1.2, bevel=0.08)
    block(b, (0, 3.2, 14.6), (13.4, 13.4, 0.8), "metal", ch=1.0, bevel=0.05)
    # Corner pilasters: each step carries four, so the body reads as built, not extruded.
    for (w, d, y, z0, z1, ch) in ((21.0, 21.0, 0.0, DECK, DECK + 5.7, 2.0),
                                  (16.4, 16.4, 1.6, 6.2, 10.8, 1.6),
                                  (12.2, 12.2, 3.2, 10.8, 14.2, 1.2)):
        cx, cy = (w / 2 - ch / 2), (d / 2 - ch / 2)
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.box((sx * cx, y + sy * cy, (z0 + z1) / 2), (1.9, 1.9, z1 - z0), "paint2",
                      bevel=0.06, seg=1, rot=rot("Z", 45))
                b.box((sx * cx, y + sy * cy, z1 - 0.35), (1.4, 1.4, 0.5), "visor",
                      bevel=0.0, smooth=False, rot=rot("Z", 45))
    # A parapet round the top deck.
    kerb(b, 13.0, 13.0, DECK_Z + 0.25, 0.6, 0.3, "paint")
    flat_ring(b, (0, 3.2, DECK_Z + 0.56), 5.6, 5.9, 0.05, "visor", seg=40)

    # -- the front wall: armour plates, a situation screen and the door -------------------------------
    for k in range(4):
        plate_at(b, (-7.5 + k * 5.0, -10.5, DECK + 3.0), (0, -1, 0),
                 rect(4.0, 3.4, 0.4), 0.3, "metal", ch=0.1, inset=0.6, rise=0.06, mat2="dark")
    for sx in (-1, 1):
        plate_at(b, (sx * 10.5, -6.0, DECK + 3.0), (sx, 0, 0),
                 rect(4.0, 3.4, 0.4), 0.3, "metal", ch=0.1, inset=0.6, rise=0.06, mat2="dark")
    # Vertical ribs across the wall, so the front is not one blank plane.
    for k in range(7):
        b.box((-9.0 + k * 3.0, -10.58, DECK + 3.0), (0.44, 0.3, 5.4), "metal", bevel=0.04, seg=1)
    # Two readouts and a lit band under a projecting canopy.
    for sx in (-1, 1):
        b.box((sx * 4.6, -10.72, DECK + 3.8), (3.0, 0.16, 1.9), "screen", bevel=0.0, smooth=False)
        b.box((sx * 4.6, -10.8, DECK + 3.8), (3.3, 0.2, 2.2), "metal", bevel=0.0, smooth=False)
    b.box((0, -10.9, DECK + 5.1), (13.0, 1.2, 0.5), "metal", bevel=0.05, seg=1)
    b.box((0, -11.45, DECK + 4.8), (12.4, 0.12, 0.2), "visor", bevel=0.0, smooth=False)
    b.box((0, -10.62, DECK + 2.1), (11.0, 0.12, 0.18), "visor", bevel=0.0, smooth=False)
    # Rows of small windows along the flanks.
    for sx in (-1, 1):
        for k in range(5):
            b.box((sx * 10.52, -6.0 + k * 2.6, DECK + 4.1), (0.12, 0.8, 0.6), "lamp",
                  bevel=0.0, smooth=False)
        for k in range(4):
            b.box((sx * 8.22, -3.4 + k * 2.6, 8.9), (0.12, 0.8, 0.5), "lamp",
                  bevel=0.0, smooth=False)
    # The entrance, a lit slot under the screen.
    b.box((0, -10.5, DECK + 0.9), (5.0, 0.5, 1.8), "dark", bevel=0.0, smooth=False)
    b.box((0, -10.8, DECK + 1.75), (4.4, 0.1, 0.16), "visor", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        b.box((sx * 2.8, -10.8, DECK + 0.9), (0.6, 0.4, 1.9), "metal", bevel=0.04, seg=1)
    # A lit band under every step edge.
    for (w, d, y, z) in ((21.0, 21.0, 0.0, DECK + 5.5), (16.4, 16.4, 1.6, 10.6), (12.2, 12.2, 3.2, 14.0)):
        kerb(b, w - 0.5, d - 0.5, z, 0.16, 0.22, "visor")

    # -- the cantilevered observation pod --------------------------------------------------------------
    pod = (0.0, -9.6, 9.2)
    block(b, pod, (8.0, 4.4, 3.6), "paint", ch=1.0, bevel=0.06, top=0.72)
    # Its glazed face and the frame around it.
    b.box((0, -11.82, 9.3), (6.6, 0.12, 2.1), "glass", bevel=0.0, smooth=False)
    b.box((0, -11.86, 9.3), (0.22, 0.16, 2.2), "metal", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        b.box((sx * 3.35, -11.82, 9.3), (0.32, 0.2, 2.4), "metal", bevel=0.0, smooth=False)
    b.box((0, -11.85, 8.05), (7.2, 0.2, 0.24), "visor", bevel=0.0, smooth=False)
    b.box((0, -11.85, 10.55), (7.2, 0.2, 0.24), "visor", bevel=0.0, smooth=False)
    b.box((0, -11.4, 9.4), (5.2, 0.14, 1.0), "screen", bevel=0.0, smooth=False)
    b.box((0, -9.6, 11.2), (6.6, 3.4, 0.35), "metal", bevel=0.05, seg=1)
    # The raked struts that carry it off the wall below.
    for sx in (-1, 1):
        beam(b, (sx * 3.0, -11.0, 7.4), (sx * 3.9, -10.5, DECK + 5.5), 0.42, 0.6, "metal")
        beam(b, (sx * 3.0, -8.2, 7.4), (sx * 4.1, -8.4, DECK + 5.5), 0.42, 0.6, "metal")
    b.box((0, -9.6, 7.2), (5.8, 2.6, 0.5), "metal", bevel=0.05, seg=1)

    # -- the war table on the top deck -----------------------------------------------------------------
    tx, ty = TABLE
    b.cylinder((tx, ty, DECK_Z + 0.25), 1.7, 0.5, "metal", axis="Z", seg=16)
    flat_disc(b, (tx, ty, DECK_Z + 0.62), 4.9, "screen", seg=40)
    flat_ring(b, (tx, ty, DECK_Z + 0.55), 4.9, 5.5, 0.26, "metal", seg=40)
    flat_ring(b, (tx, ty, DECK_Z + 0.82), 5.1, 5.4, 0.06, "visor", seg=40)
    # The volume of light standing over the table.
    b.cylinder((tx, ty, DECK_Z + 1.55), 3.7, 1.9, "visor", axis="Z", seg=28, r2=1.5)
    # The force the table shows: a few blocks and a marked objective.
    for (ox, oy, s) in ((-2.4, -1.6, 0.9), (-1.2, -1.9, 0.6), (1.8, -0.4, 0.8), (2.6, 1.2, 0.5)):
        b.box((tx + ox, ty + oy, DECK_Z + 0.95), (s, s * 0.8, 0.65), "metal", bevel=0.04, seg=1)
    b.cylinder((tx + 0.6, ty + 1.9, DECK_Z + 0.95), 0.55, 0.65, "glow", axis="Z", seg=12)
    b.tube([(tx + 0.6, ty + 1.9, DECK_Z + 1.3), (tx + 0.6, ty + 1.9, DECK_Z + 2.6)], 0.06, "metal", seg=5)
    # The projector posts at the corners of the table.
    for (ox, oy) in ((-5.0, -4.0), (5.0, -4.0), (-5.0, 4.0), (5.0, 4.0)):
        b.box((tx + ox, ty + oy, DECK_Z + 0.9), (0.5, 0.5, 1.8), "metal", bevel=0.04, seg=1)
        b.box((tx + ox, ty + oy, DECK_Z + 1.85), (0.42, 0.42, 0.2), "lamp", bevel=0.0, smooth=False)

    # -- the antenna cluster ---------------------------------------------------------------------------
    for (mx, my, h) in ((-6.0, -2.6, 4.2), (6.0, -2.6, 5.4), (-6.0, 8.4, 6.2), (6.0, 8.4, 3.6)):
        mast(b, (mx, my, DECK_Z), h, r=0.15, arms=2)
    # The tall central mast with a dish and a beacon.
    b.tube([(0.0, 3.2, DECK_Z), (0.0, 3.2, 22.4)], 0.2, "metal", seg=8)
    for k in range(3):
        a = math.radians(90 * k + 20)
        b.tube([(0.0, 3.2, 19.6 + k * 0.5), (1.7 * math.cos(a), 3.2 + 1.7 * math.sin(a), 20.1 + k * 0.5)],
               0.05, "metal", seg=5)
    b.cylinder((0.0, 3.2, 22.8), 0.34, 0.8, "glow", axis="Z", seg=10)
    b.tube([(0.0, 3.2, 23.2), (0.0, 3.2, 23.8)], 0.08, "metal", seg=6)
    # A dish and a phased panel on the back of the deck.
    b.cylinder((-4.6, 7.2, DECK_Z + 0.3), 0.6, 0.6, "dark", axis="Z", seg=10)
    with b.xf(tr(-4.6, 7.2, DECK_Z + 0.6) @ rot("X", -55)):
        frustum(b, (0, 0.1, 0), 1.5, 0.45, 0.5, "metal", axis="Y", seg=18)
        b.cylinder((0, 0.5, 0), 0.24, 0.4, "dark", axis="Y", seg=10)
    with b.xf(tr(4.6, 7.0, DECK_Z + 1.4) @ rot("Z", 20) @ rot("X", -20)):
        b.box((0, 0, 0), (3.0, 0.3, 2.0), "dark", bevel=0.0, smooth=False)
        for i in range(4):
            for j in range(3):
                b.box((-1.05 + i * 0.7, -0.2, -0.62 + j * 0.62), (0.54, 0.1, 0.48), "visor",
                      bevel=0.0, smooth=False)

    # -- the deck furniture -----------------------------------------------------------------------------
    catwalk(b, (0, -2.4, DECK_Z + 0.45), (11.0, 1.2), rails=1.0)
    catwalk(b, (0, 8.6, DECK_Z + 0.45), (11.0, 1.2), rails=1.0)
    for (x, y) in ((-6.6, 8.6), (6.6, 8.6)):
        lamp(b, (x, y, DECK_Z + 0.5), 0.2, seg=8)
    # A ladder down the side of the top step.
    for i in range(9):
        b.box((6.6, 3.2, DECK_Z - 0.5 - i * 0.5), (0.7, 0.06, 0.06), "metal", bevel=0.0, smooth=False)
    for sy in (-1, 1):
        b.tube([(6.6, 3.2 + sy * 0.32, DECK_Z), (6.6, 3.2 + sy * 0.32, DECK_Z - 4.4)], 0.05, "metal", seg=5)
    # Conduits running down the flank of the steps.
    for sx in (-1, 1):
        b.tube([(sx * 9.4, 9.0, DECK_Z - 0.2), (sx * 9.4, 9.0, 11.0), (sx * 9.9, 6.0, 11.0),
                (sx * 9.9, 6.0, 7.0), (sx * 10.4, 2.0, 7.0), (sx * 10.4, 2.0, DECK + 0.4)],
               0.17, "cable", seg=6)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.command", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.8, max_edge=5.0)


run(main)
