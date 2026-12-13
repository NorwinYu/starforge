"""储能站 (docs/02 §4.2 能源): the battery bank, two cells square and 10 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/battery.py -- [out.glb]

A bank of six square battery cabinets on a raised pad, each with a charge bar running up its front
and a grille over its head. A busbar spine climbs the right flank, a transformer crown sits on the
deck, and cooling fin stacks close the top. The front faces -Y. SF_FAST=1 coarsens the ambient
occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/buildings/battery.glb")
SEED = 3103
SIZE = 2
HEIGHT = 10.0
FOOT = 14.72          # the slab; the kerb ring reaches 15.0 m, inside the 16 m limit

CAB_X = (-4.0, 0.0, 4.0)
CAB_Y = (-2.3, 2.3)
CAB_W, CAB_D, CAB_H = 3.4, 3.6, 5.2
PAD_Z = 1.06          # the deck the cabinets stand on
SPINE_X = 6.6         # the busbar spine on the right flank


def cabinet(b, x, y):
    """One battery cabinet: a chamfered case, a charge bar and a grille over its head."""
    z0 = PAD_Z
    b.chamfer_box((x, y, z0 + CAB_H / 2), (CAB_W, CAB_D, CAB_H), 0.34, "paint", bevel=0.05)
    # The plinth and the cap the cabinet stands on.
    b.box((x, y, z0 + 0.09), (CAB_W + 0.26, CAB_D + 0.26, 0.18), "dark", bevel=0.0, smooth=False)
    b.box((x, y, z0 + CAB_H - 0.12), (CAB_W + 0.2, CAB_D + 0.2, 0.24), "metal", bevel=0.0, smooth=False)
    # The recessed front bay, the charge bar and the readout.
    b.box((x, y - CAB_D / 2 - 0.03, z0 + 2.5), (CAB_W - 0.7, 0.1, 3.4), "dark", bevel=0.0, smooth=False)
    b.box((x - 0.5, y - CAB_D / 2 - 0.09, z0 + 2.4), (0.26, 0.08, 3.0), "glow", bevel=0.0, smooth=False)
    b.box((x + 0.55, y - CAB_D / 2 - 0.09, z0 + 3.5), (0.9, 0.08, 0.5), "screen", bevel=0.0, smooth=False)
    b.box((x + 0.55, y - CAB_D / 2 - 0.12, z0 + 2.9), (0.7, 0.08, 0.12), "visor", bevel=0.0, smooth=False)
    # The heat-exchanger grille over the head: slats over a dark recess.
    b.box((x, y, z0 + CAB_H + 0.02), (CAB_W - 0.5, CAB_D - 0.5, 0.12), "dark", bevel=0.0, smooth=False)
    for k in range(7):
        b.box((x, y - 1.35 + k * 0.45, z0 + CAB_H + 0.12), (CAB_W - 0.4, 0.26, 0.14),
              "metal", bevel=0.0, smooth=False)
    b.box((x, y - CAB_D / 2 - 0.06, z0 + CAB_H - 0.3), (CAB_W - 0.2, 0.08, 0.1),
          "visor", bevel=0.0, smooth=False)
    # Side ribs and the corner bolts.
    for sx in (-1, 1):
        b.box((x + sx * (CAB_W / 2 + 0.04), y, z0 + 2.4), (0.1, CAB_D - 0.5, 4.0),
              "metal", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cylinder((x + sx * (CAB_W / 2 - 0.4), y + sy * (CAB_D / 2 - 0.4), z0 + CAB_H + 0.02),
                       0.13, 0.2, "dark", axis="Z", seg=6)


def build(b):
    foundation(b, FOOT, FOOT, depth=4.0, plinth=0.5)

    # -- the raised pad the bank stands on ---------------------------------------------------------------
    b.box((0, 0, 0.78), (12.6, 10.2, 0.56), "paint2", bevel=0.05, seg=1)
    b.box((0, 0, 1.02), (12.8, 10.4, 0.14), "metal", bevel=0.0, smooth=False)
    for sy in (-1, 1):
        b.box((0, sy * 5.0, 1.05), (12.4, 0.12, 0.08), "visor", bevel=0.0, smooth=False)

    # -- the six cabinets ------------------------------------------------------------------------------
    for x in CAB_X:
        for y in CAB_Y:
            cabinet(b, x, y)

    # -- the collector deck over the bank ----------------------------------------------------------------
    b.box((0, 0, 6.44), (12.0, 8.6, 0.2), "dark", bevel=0.0, smooth=False)
    for k in range(16):
        b.box((-5.6 + k * 0.75, 0, 6.58), (0.3, 8.4, 0.12), "net", bevel=0.0, smooth=False)
    for sy in (-1, 1):
        b.box((0, sy * 4.3, 6.6), (12.0, 0.2, 0.2), "metal", bevel=0.0, smooth=False)

    # -- the transformer crown ---------------------------------------------------------------------------
    b.hull([(-2.0, -1.6, 6.5), (2.0, -1.6, 6.5), (2.0, 1.6, 6.5), (-2.0, 1.6, 6.5),
            (-1.7, -1.3, 8.1), (1.7, -1.3, 8.1), (1.7, 1.3, 8.1), (-1.7, 1.3, 8.1)],
           "paint", bevel=0.07)
    b.box((0, -1.62, 7.4), (2.6, 0.12, 0.8), "visor", bevel=0.0, smooth=False)
    b.box((0, -1.68, 7.4), (2.0, 0.08, 0.5), "screen", bevel=0.0, smooth=False)
    b.cylinder((0, 0.9, 8.4), 0.42, 0.7, "dark", axis="Z", seg=10)
    b.cylinder((0, 0.9, 8.85), 0.3, 0.24, "glow", axis="Z", seg=10)

    # -- the cooling fin stacks --------------------------------------------------------------------------
    for (fx, fy) in ((-4.6, -3.2), (-4.6, 3.2), (4.6, -3.2), (4.6, 3.2)):
        b.box((fx, fy, 7.0), (2.2, 1.0, 1.0), "dark", bevel=0.0, smooth=False)
        for k in range(6):
            b.box((fx - 0.85 + k * 0.34, fy, 7.9), (0.16, 1.5, 1.7), "metal", bevel=0.0, smooth=False)
        b.box((fx, fy, 8.8), (2.3, 1.1, 0.16), "metal", bevel=0.0, smooth=False)

    # -- the busbar spine on the right flank ---------------------------------------------------------------
    b.box((SPINE_X, 0, 4.9), (0.62, 0.42, 7.6), "metal", bevel=0.04, seg=1)
    for z in (1.6, 2.9, 4.2, 5.5, 6.8, 8.1):
        b.cylinder((SPINE_X, -0.3, z), 0.2, 0.5, "dark", axis="Y", seg=8)
        b.box((SPINE_X, -0.42, z + 0.32), (0.34, 0.1, 0.16), "glow", bevel=0.0, smooth=False)
    b.box((SPINE_X, 0, 8.9), (0.8, 0.6, 0.3), "metal", bevel=0.0, smooth=False)
    # The busbars that reach from the spine across the cabinets.
    for y in CAB_Y:
        b.box((1.0, y, 6.0), (11.4, 0.3, 0.3), "metal", bevel=0.0, smooth=False)
        b.box((4.6, y, 5.85), (4.0, 0.16, 0.1), "visor", bevel=0.0, smooth=False)
    b.box((SPINE_X, 0, 6.0), (0.34, 5.2, 0.3), "metal", bevel=0.0, smooth=False)

    # -- a canopy over the front row, so the bank is not one flat block -----------------------------------
    for x in CAB_X:
        b.box((x, -4.55, 5.05), (3.7, 1.3, 0.2), "metal", bevel=0.0, smooth=False, rot=rot("X", -18))
        b.box((x, -5.12, 4.88), (3.5, 0.12, 0.12), "visor", bevel=0.0, smooth=False)
        b.box((x, -4.05, 5.3), (3.7, 0.3, 0.34), "dark", bevel=0.0, smooth=False)

    # -- the service gantry in front of the bank -------------------------------------------------------------
    for x in (-5.4, 5.4):
        b.tube([(x, -5.0, 0.6), (x, -5.0, 3.4)], 0.11, "metal", seg=6)
    b.box((0, -5.0, 3.5), (11.4, 0.4, 0.3), "metal", bevel=0.0, smooth=False)
    b.box((0, -5.2, 3.34), (10.8, 0.1, 0.12), "visor", bevel=0.0, smooth=False)

    # -- lamps and the yard ---------------------------------------------------------------------------------
    for x in CAB_X:
        lamp(b, (x, -4.6, 2.2), 0.2, axis="Y")
    b.box((0, -5.4, 0.62), (1.6, 0.9, 0.3), "dark", bevel=0.03, seg=1)
    b.box((0, -5.86, 0.7), (1.1, 0.08, 0.2), "screen", bevel=0.0, smooth=False)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.battery", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.4, max_edge=3.0)


run(main)
