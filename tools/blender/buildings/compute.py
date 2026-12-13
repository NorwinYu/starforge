"""算力中心 (docs/02 §4.2 科研): the compute centre, three cells square and 14 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/compute.py -- [out.glb]

Two banks of rack blocks standing in rows, every face carrying vertical light bands, with a liquid
cooling header and its radiator comb running along the roof of the bank, a coolant core rising between
them and bundles of fibre arcing from the racks into the core. SF_FAST=1 coarsens the ambient occlusion
bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import block, catwalk, export_static, foundation, lamp, pipe  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/buildings/compute.glb")
SEED = 3205
SIZE = 3
HEIGHT = 14.0

W = 21.8              # the slab; the kerb ring reaches 22.1 m, inside the 24 m limit
DECK = 0.5            # the top of the foundation
CORE = (0.0, 2.0)     # the centre of the coolant core
RACK_W, RACK_D, RACK_H = 2.3, 2.5, 6.3
BANKS = (-7.4, -4.3, 4.3, 7.4)
ROWS = (-5.4, -2.4, 0.6)


# -- local vocabulary -------------------------------------------------------------------------------


def flat_ring(b, c, r_in, r_out, depth, mat, seg=32):
    """A horizontal annulus."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def rack(b, x, y):
    """A rack block: a chamfered body with vertical light bands and a radiator comb on top."""
    z0 = DECK
    block(b, (x, y, z0 + RACK_H / 2), (RACK_W, RACK_D, RACK_H), "paint", ch=0.3, bevel=0.05, top=0.97)
    b.box((x, y, z0 + 0.18), (RACK_W + 0.3, RACK_D + 0.3, 0.36), "metal", bevel=0.04, seg=1)
    # The vertical light bands on the front and the outer flank.
    for k in (-0.62, 0.0, 0.62):
        b.box((x + k, y - RACK_D / 2 - 0.04, z0 + RACK_H * 0.5), (0.16, 0.08, RACK_H * 0.74), "visor",
              bevel=0.0, smooth=False)
    b.box((x + RACK_W / 2 + 0.04, y, z0 + RACK_H * 0.5), (0.08, 0.16, RACK_H * 0.74), "visor",
          bevel=0.0, smooth=False)
    b.box((x, y - RACK_D / 2 - 0.05, z0 + RACK_H * 0.86), (RACK_W - 0.5, 0.06, 0.16), "visor",
          bevel=0.0, smooth=False)
    # The cap and the radiator comb that cools it.
    b.box((x, y, z0 + RACK_H + 0.12), (RACK_W + 0.2, RACK_D + 0.2, 0.24), "metal", bevel=0.03, seg=1)
    for k in range(4):
        b.box((x - 0.75 + k * 0.5, y, z0 + RACK_H + 0.95), (0.09, RACK_D - 0.2, 1.5), "metal",
              bevel=0.0, smooth=False)
    b.tube([(x - 1.0, y - RACK_D / 2 + 0.2, z0 + RACK_H + 1.6),
            (x + 1.0, y - RACK_D / 2 + 0.2, z0 + RACK_H + 1.6)], 0.09, "cable", seg=5)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=DECK)

    # -- the two banks of racks --------------------------------------------------------------------------
    for bx in BANKS:
        for ry in ROWS:
            rack(b, bx, ry)

    # -- the coolant core between the banks ----------------------------------------------------------------
    cx, cy = CORE
    b.cylinder((cx, cy, DECK + 0.3), 2.5, 0.6, "metal", axis="Z", seg=20)
    b.cylinder((cx, cy, DECK + 4.6), 1.9, 8.0, "paint", axis="Z", seg=20)
    for k in range(8):
        a = math.radians(45 * k)
        b.box((cx + 1.9 * math.cos(a), cy + 1.9 * math.sin(a), DECK + 4.6), (0.16, 0.5, 7.0), "visor",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
    b.cylinder((cx, cy, DECK + 8.8), 2.2, 0.5, "metal", axis="Z", seg=20)
    flat_ring(b, (cx, cy, DECK + 9.1), 1.4, 2.1, 0.1, "visor", seg=24)
    # The great radiator on the core: a comb of fins round a header drum.
    b.cylinder((cx, cy, DECK + 10.2), 0.9, 1.4, "metal", axis="Z", seg=14)
    for k in range(12):
        a = math.radians(30 * k)
        b.box((cx + 1.7 * math.cos(a), cy + 1.7 * math.sin(a), DECK + 10.2), (0.1, 1.0, 2.2), "metal",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
    b.cylinder((cx, cy, DECK + 11.5), 0.34, 0.7, "dark", axis="Z", seg=10)
    b.cylinder((cx, cy, DECK + 12.0), 0.28, 0.6, "glow", axis="Z", seg=10)
    b.tube([(cx, cy, DECK + 11.9), (cx, cy, DECK + 12.9)], 0.1, "metal", seg=6)
    b.cylinder((cx, cy, DECK + 13.0), 0.2, 0.4, "glow", axis="Z", seg=8)

    # -- the cooling headers along the roofs ---------------------------------------------------------------
    for bx in BANKS:
        b.tube([(bx - 1.2, ROWS[0] - 1.4, DECK + RACK_H + 1.7),
                (bx - 1.2, ROWS[-1] + 1.4, DECK + RACK_H + 1.7)], 0.16, "cable", seg=6)
        b.tube([(bx + 1.2, ROWS[0] - 1.4, DECK + RACK_H + 1.7),
                (bx + 1.2, ROWS[-1] + 1.4, DECK + RACK_H + 1.7)], 0.16, "cable", seg=6)
    # The drops that feed each rack.
    for bx in BANKS:
        for ry in ROWS:
            b.tube([(bx, ry - RACK_D / 2 + 0.2, DECK + RACK_H + 1.6),
                    (bx, ry - RACK_D / 2 - 0.35, DECK + RACK_H + 0.9)], 0.08, "cable", seg=5)

    # -- the fibre bundles arcing into the core --------------------------------------------------------------
    for (bx, ry) in ((-7.4, -2.4), (-4.3, 0.6), (4.3, -5.4), (7.4, 0.6), (-4.3, -5.4), (7.4, -2.4)):
        sx = 1.0 if bx > 0 else -1.0
        b.tube([(bx, ry, DECK + RACK_H + 0.3), (bx - sx * 0.4, ry + 0.5, DECK + RACK_H + 1.9),
                (bx - sx * 1.9, ry + 0.9, DECK + RACK_H + 2.4),
                (cx + sx * 1.9, cy - 0.9, DECK + 8.0), (cx + sx * 1.85, cy - 0.2, DECK + 6.4)],
               0.12, "cable", seg=6)
        b.box((bx, ry, DECK + RACK_H + 0.45), (0.5, 0.5, 0.3), "visor", bevel=0.0, smooth=False)

    # -- the plant on the ground -----------------------------------------------------------------------------
    # The chiller block at the back.
    block(b, (-6.4, 7.0, DECK + 1.6), (6.0, 4.0, 3.2), "paint", ch=0.4, bevel=0.06)
    b.box((-6.4, 7.0, DECK + 3.3), (6.2, 4.2, 0.3), "metal", bevel=0.04, seg=1)
    for k in range(4):
        b.box((-8.4 + k * 1.3, 4.95, DECK + 1.9), (0.7, 0.12, 1.6), "visor", bevel=0.0, smooth=False)
    b.cylinder((-2.6, 7.6, DECK + 4.3), 1.1, 2.6, "paint2", axis="Z", seg=16)
    b.cylinder((-2.6, 7.6, DECK + 5.7), 1.2, 0.3, "metal", axis="Z", seg=16)
    flat_ring(b, (-2.6, 7.6, DECK + 5.9), 0.5, 1.0, 0.06, "visor", seg=20)
    # The pipework running from the chiller to the core.
    pipe(b, [(-1.4, 7.4, DECK + 2.2), (-1.4, 4.6, DECK + 2.2), (-1.4, 4.6, DECK + 0.9),
             (0.0, 4.6, DECK + 0.9), (0.0, 3.9, DECK + 0.9)], 0.22, "cable", flanges=False)
    # Service catwalks down the middle of each bank.
    catwalk(b, (-5.85, -2.4, DECK + 0.35), (1.4, 8.4), rails=0.9)
    catwalk(b, (5.85, -2.4, DECK + 0.35), (1.4, 8.4), rails=0.9)
    # Ground lights and a service mast.
    for (x, y) in ((-9.6, -7.4), (9.6, -7.4), (-9.6, 8.8), (9.6, 8.8)):
        b.cylinder((x, y, DECK + 0.4), 0.09, 0.8, "metal", axis="Z", seg=6)
        lamp(b, (x, y, DECK + 0.85), 0.14, seg=6)
    b.tube([(9.0, 8.4, DECK), (9.0, 8.4, DECK + 5.4)], 0.12, "metal", seg=6)
    b.cylinder((9.0, 8.4, DECK + 5.6), 0.2, 0.4, "glow", axis="Z", seg=8)
    # Warning stripes on the deck.
    for k in range(6):
        b.box((-7.0 + k * 2.8, -7.6, DECK + 0.08), (1.2, 0.5, 0.06), "hazard", bevel=0.0, smooth=False)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.compute", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=4.0)


run(main)
