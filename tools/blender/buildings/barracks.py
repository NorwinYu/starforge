"""兵营 (docs/02 §4.2 生产): the infantry barracks, three cells square and 10 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/barracks.py -- [out.glb]

A low, open camp: an angular quarters block with a cantilevered roof deck, a glazed cupola and a phased
array at the back, and in front of it an open training pad with a holo projector, three amber display
walls and target rigs. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import facing  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import block, export_static, foundation, lamp, mast  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/buildings/barracks.glb")
SEED = 2103
SIZE = 3
HEIGHT = 10.0
FOOT = 21.5


def holo_panel(b, x, y, yaw, z=1.5, w=3.2, h=2.8):
    """A holographic display wall on a post, its face turned by the yaw angle."""
    with b.xf(tr(x, y, 0) @ rot("Z", yaw)):
        for sx in (-1, 1):
            b.tube([(sx * (w / 2 - 0.25), 0, 0.5), (sx * (w / 2 - 0.25), 0, z + h / 2)], 0.08, "metal", seg=6)
        b.box((0, 0, z + h / 2), (w, 0.16, h), "dark", bevel=0.0, smooth=False)
        b.box((0, -0.1, z + h / 2), (w - 0.3, 0.06, h - 0.32), "screen", bevel=0.0, smooth=False)
        b.box((0, -0.12, z - h / 2 - 0.16), (w + 0.2, 0.2, 0.16), "metal", bevel=0.0, smooth=False)
        b.box((0, -0.12, z + h / 2 + 0.16), (w + 0.2, 0.2, 0.16), "metal", bevel=0.0, smooth=False)


def target_rig(b, x, y, yaw, w=1.8, h=2.6):
    """An open target frame with a lit crossbar."""
    with b.xf(tr(x, y, 0) @ rot("Z", yaw)):
        for sx in (-1, 1):
            b.tube([(sx * w / 2, 0, 0.5), (sx * w / 2, 0, h)], 0.08, "metal", seg=6)
        b.box((0, 0, h), (w + 0.2, 0.16, 0.16), "metal", bevel=0.0, smooth=False)
        b.box((0, -0.1, h - 0.22), (w - 0.3, 0.08, 0.12), "visor", bevel=0.0, smooth=False)
        b.box((0, 0, h * 0.45), (0.5, 0.5, 0.7), "dark", bevel=0.0, smooth=False)


def build(b):
    foundation(b, FOOT, FOOT, depth=4.0, plinth=0.5)

    # -- the quarters block: angular, with a cantilevered roof deck -------------------------------------
    block(b, (0, 6.2, 2.0), (14.0, 6.6, 3.0), "paint", ch=1.7, bevel=0.08, top=0.96)
    # A set-back painted upper course, so the team band crosses the front of the block.
    b.box((0, 6.2, 3.9), (13.0, 5.8, 0.8), "paint", bevel=0.05)
    b.box((0, 6.2, 4.46), (14.0, 6.8, 0.32), "metal", bevel=0.04)
    b.box((0, 6.2, 4.72), (12.2, 5.4, 0.2), "dark", bevel=0.0, smooth=False)
    # A long lit window band under the overhang, and angled corner buttresses.
    b.box((0, 2.33, 2.95), (11.4, 0.14, 0.42), "visor", bevel=0.0, smooth=False)
    b.box((0, 2.3, 3.24), (11.8, 0.2, 0.16), "metal", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        for sy in (-1, 1):
            with b.xf(facing((sx * 6.0, 6.2 + sy * 2.4, 1.9), (sx, sy, 0), (0, 0, 1))):
                b.hull([(-1.2, 0, -1.3), (1.2, 0, -1.3), (0.9, 0, 1.3), (-0.9, 0, 1.3),
                        (-0.85, 0.3, -1.0), (0.85, 0.3, -1.0), (0.6, 0.3, 1.0), (-0.6, 0.3, 1.0)],
                       "dark", bevel=0.03)
    # A glazed cupola and the phased array on the roof deck.
    b.cylinder((-3.8, 5.4, 4.92), 1.35, 0.24, "metal", axis="Z", seg=16)
    with b.xf(tr(-3.8, 5.4, 4.96) @ rot("X", 90)):
        b.ring((0, 0, 0), 1.15, 1.32, 0.04, "visor", seg=16)
    b.ball((-3.8, 5.4, 5.04), (1.15, 1.15, 0.95), "glass", n=24)
    b.cylinder((4.8, 7.0, 5.1), 0.2, 0.7, "metal", axis="Z", seg=8)
    with b.xf(tr(4.8, 7.0, 5.52) @ rot("X", -32)):
        b.box((0, 0, 0), (2.6, 1.9, 0.1), "metal", bevel=0.0, smooth=False)
        for i in range(4):
            for j in range(3):
                b.box((-0.9 + i * 0.6, -0.6 + j * 0.6, 0.08), (0.46, 0.46, 0.06), "dark",
                      bevel=0.0, smooth=False)
        b.box((0, 0, -0.1), (2.4, 1.7, 0.1), "dark", bevel=0.0, smooth=False)
    # A roof plant: a small drum with its own light.
    b.cylinder((1.4, 8.6, 5.1), 0.75, 1.0, "metal", axis="Z", seg=12, bevel=0.04)
    b.cylinder((1.4, 8.6, 5.66), 0.8, 0.12, "dark", axis="Z", seg=12)
    b.cylinder((1.4, 8.6, 5.78), 0.2, 0.14, "glow", axis="Z", seg=8)
    # The entry: a recessed bay with a visor frame, a lamp and a canopy on angled struts.
    b.box((0, 2.7, 1.5), (2.6, 0.5, 2.0), "dark", bevel=0.0, smooth=False)
    b.box((0, 2.44, 1.5), (2.2, 0.1, 1.7), "visor", bevel=0.0, smooth=False)
    b.box((0, 2.4, 2.7), (3.0, 0.3, 0.22), "metal", bevel=0.0, smooth=False)
    lamp(b, (0, 2.25, 2.95), 0.2, axis="Y")
    b.box((0, 1.5, 3.35), (6.4, 2.6, 0.18), "metal", bevel=0.0, smooth=False)
    b.box((0, 0.25, 3.27), (6.2, 0.14, 0.3), "visor", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        b.tube([(sx * 2.9, 2.7, 2.9), (sx * 2.9, 0.6, 3.35)], 0.09, "metal", seg=6)

    # -- the training pad, open to the sky -------------------------------------------------------------
    b.cylinder((0, -4.8, 0.6), 5.4, 0.2, "dark", axis="Z", seg=8)
    b.cylinder((0, -4.8, 0.72), 5.2, 0.08, "metal", axis="Z", seg=8)
    with b.xf(tr(0, -4.8, 0.74) @ rot("X", 90)):
        b.ring((0, 0, 0), 4.0, 4.35, 0.05, "visor", seg=28)
    # The holo projector: a dais, a lit ring, the projection column and a small hovering figure.
    b.cylinder((0, -4.8, 0.92), 1.7, 0.42, "metal", axis="Z", seg=16)
    with b.xf(tr(0, -4.8, 1.1) @ rot("X", 90)):
        b.ring((0, 0, 0), 1.4, 1.62, 0.05, "visor", seg=20)
    b.cylinder((0, -4.8, 3.0), 0.6, 3.8, "lamp", axis="Z", seg=14)
    b.cylinder((0, -4.8, 4.98), 1.0, 0.32, "metal", axis="Z", seg=14)
    with b.xf(tr(0, -4.8, 5.1) @ rot("X", 90)):
        b.ring((0, 0, 0), 0.6, 0.94, 0.05, "visor", seg=16)
    b.cylinder((0, -4.8, 5.55), 0.42, 0.5, "screen", axis="Z", seg=8)
    b.ball((0, -4.8, 5.98), 0.26, "screen", n=16)
    # Three amber display walls around the pad.
    holo_panel(b, 5.6, -5.6, -101.0)
    holo_panel(b, -5.6, -5.6, 101.0)
    holo_panel(b, 0, -9.5, 180.0)
    # Target rigs and a few low training blocks.
    target_rig(b, 6.4, -1.6, 40.0)
    target_rig(b, -6.4, -1.6, -40.0)
    for px, py in ((3.1, -3.2), (-3.0, -6.4)):
        b.cylinder((px, py, 0.95), 0.9, 0.5, "metal", axis="Z", seg=6, bevel=0.05)
        b.cylinder((px, py, 1.23), 0.76, 0.06, "visor", axis="Z", seg=6)
    for k in range(6):
        a = math.radians(30 + 60 * k)
        b.cylinder((3.8 * math.cos(a), -4.8 + 3.8 * math.sin(a), 0.9), 0.1, 0.44, "metal", axis="Z", seg=8)
        b.cylinder((3.8 * math.cos(a), -4.8 + 3.8 * math.sin(a), 1.16), 0.16, 0.12, "lamp", axis="Z", seg=8)
    # A walkway from the block to the pad.
    b.box((0, 1.8, 0.62), (2.2, 3.4, 0.12), "net", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        b.tube([(sx * 1.0, 0.4, 1.5), (sx * 1.0, 3.2, 1.5)], 0.04, "metal", seg=5)

    # -- the low rail around the front of the camp ------------------------------------------------------
    for k in range(6):
        a = math.radians(200 + 28 * k)
        px, py = 9.6 * math.cos(a), 9.6 * math.sin(a)
        b.box((px, py, 0.78), (2.3, 0.26, 0.56), "dark", bevel=0.03)
        b.box((px, py, 1.1), (2.4, 0.36, 0.08), "visor", bevel=0.0, smooth=False)

    # -- the sensor mast, the one tall thing in a low camp ---------------------------------------------
    mast(b, (-8.4, 8.0, 0.5), 7.8, r=0.16, arms=2)
    b.box((-8.4, 8.0, 0.7), (1.6, 1.6, 0.4), "metal", bevel=0.04)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.barracks", b, out_path(DEFAULT_OUT), {"kind": "building", "size": SIZE, "height": HEIGHT},
                  ao_dist=1.6, max_edge=4.0)


run(main)
