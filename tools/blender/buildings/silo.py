"""导弹发射井 (docs/02 §4.2 战略): the strategic missile silo, four cells square and 22 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/silo.py -- [out.glb]

A wide armoured deck is sunk around a launch well. The reinforced octagonal hatch stands thrown open on its
hinge at the back of the well and is propped on two hydraulic arms, the shaft below it glowing. Beside the
well a strategic missile stands on its launch cradle, segmented, with a bell nozzle at its tail, and a
control bunker with its antenna holds the far corner of the deck. SF_FAST=1 coarsens the ambient occlusion
bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import piston, plate_at, rect  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../build/tmp/silo.glb")
SEED = 3304
SIZE = 4
HEIGHT = 22.0
W = SIZE * 8 * 0.92        # the slab; the kerb ring reaches 29.7 m, inside the 32 m limit

WELL_R = 2.8              # the radius of the launch well
LID_R = 3.3               # the radius of the hatch lid
HINGE_Y, HINGE_Z = 2.8, 1.9
LID_ANGLE = 62.0          # how far the hatch is thrown open
MSL_X, MSL_Y = 7.8, -3.0  # where the missile stands
BUNK_X, BUNK_Y = -7.6, 3.4


# -- local vocabulary -------------------------------------------------------------------------------


def poly_prism(b, c, r0, r1, h, mat, n=8, phase=0.0, bevel=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, c[2] - h / 2), (r1, c[2] + h / 2)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def flat_ring(b, c, r_in, r_out, depth, mat, seg=24, spin=0.0):
    """A horizontal annulus: a collar or a light ring."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("Z", spin) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def lathe(b, c, profile, mat, seg=16):
    """A surface of revolution about the Z axis at c: the profile is a list of (radius, height)."""
    z0 = c[2] if len(c) > 2 else 0.0
    pts = []
    for (r, z) in profile:
        for i in range(seg):
            a = 2 * math.pi * i / seg
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z0 + z))
    b.hull(pts, mat)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=0.5)

    # -- the deck: a wide octagon of armour round the well ---------------------------------------------
    flat_ring(b, (0, 0, 0.5), WELL_R, 12.2, 1.0, "dark", seg=8, spin=22.5)
    flat_ring(b, (0, 0, 1.5), 11.6, 12.2, 0.35, "metal", seg=8, spin=22.5)
    # The deck panels, so the ring is not one flat slab.
    for k in range(8):
        a = math.radians(22.5 + 45 * k)
        r = 9.4
        b.box((r * math.cos(a), r * math.sin(a), 1.56), (3.4, 2.6, 0.12), "paint",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
        b.box((r * math.cos(a), r * math.sin(a), 1.64), (2.6, 1.8, 0.06), "dark",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
        b.box((r * math.cos(a) * 1.24, r * math.sin(a) * 1.24, 1.9), (0.24, 0.24, 0.9), "metal",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
        lamp(b, (r * math.cos(a) * 1.24, r * math.sin(a) * 1.24, 2.4), 0.17, seg=8)
    # The heavy collar round the well mouth.
    flat_ring(b, (0, 0, 1.5), 2.55, 3.95, 0.85, "metal", seg=8, spin=22.5)
    flat_ring(b, (0, 0, 2.28), 2.65, 3.85, 0.1, "visor", seg=8, spin=22.5)
    # Hazard blocks round the collar.
    for k in range(8):
        a = math.radians(22.5 + 45 * k)
        b.box((3.25 * math.cos(a), 3.25 * math.sin(a), 2.4), (1.6, 0.4, 0.22), "hazard",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
    # Radial buttress arms round the collar.
    for k in range(4):
        a = math.radians(45 * k)
        ca, sa = math.cos(a), math.sin(a)
        pts = []
        for (r, z, w) in ((3.9, 1.5, 1.8), (6.4, 1.5, 1.3)):
            for sr in (-1, 1):
                for st in (-1, 1):
                    rr = r + sr * 0.35
                    pts.append((rr * ca - st * w / 2 * sa, rr * sa + st * w / 2 * ca, z))
        b.hull(pts, "metal", bevel=0.05)
        b.box((5.2 * ca, 5.2 * sa, 1.85), (0.18, 1.4, 0.3), "visor", bevel=0.0, smooth=False,
              rot=rot("Z", math.degrees(a)))

    # -- the shaft: a deep dark throat with the launch tube lit at the bottom -------------------------
    flat_ring(b, (0, 0, 0.52), 2.2, WELL_R, 1.0, "dark", seg=8, spin=22.5)
    b.cylinder((0, 0, 0.56), 2.25, 0.12, "dark", axis="Z", seg=8)
    b.cylinder((0, 0, 0.64), 1.3, 0.14, "glow", axis="Z", seg=12)
    b.cylinder((0, 0, 0.72), 0.72, 0.12, "thrust", axis="Z", seg=12)

    # -- the hatch, thrown open --------------------------------------------------------------------------
    with b.xf(tr(0, HINGE_Y, HINGE_Z) @ rot("X", LID_ANGLE)):
        # The slab: an octagon centred on the hinge line, thrown up and back.
        pts = []
        for z in (-0.55, 0.55):
            for i in range(8):
                a = 2 * math.pi * i / 8 + 0.39
                pts.append((LID_R * math.cos(a), 3.3 + LID_R * math.sin(a), z))
        b.hull(pts, "paint", bevel=0.09)
        # Radial stiffeners on the exposed face, so the hatch reads as a reinforced cover.
        for i in range(8):
            a = 2 * math.pi * i / 8 + 0.39
            b.box((1.6 * math.cos(a), 3.3 + 1.6 * math.sin(a), 0.68), (2.9, 0.34, 0.26), "metal",
                  bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
        b.cylinder((0, 3.3, 0.72), 0.8, 0.34, "dark", axis="Z", seg=12)
        b.cylinder((0, 3.3, 0.88), 0.45, 0.16, "visor", axis="Z", seg=10)
        # The locking dogs round the rim and the hinge blocks.
        for i in range(8):
            a = 2 * math.pi * i / 8 + 0.39
            b.box((3.05 * math.cos(a), 3.3 + 3.05 * math.sin(a), 0.6), (0.5, 0.6, 0.22), "hazard",
                  bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
        for x in (-2.8, 0.0, 2.8):
            b.cylinder((x, 0.0, 0.0), 0.32, 1.2, "dark", axis="X", seg=10)
    # The two hydraulic arms that hold the hatch up.
    for sx in (-1, 1):
        piston(b, (sx * 3.8, 6.4, 1.6), (sx * 2.4, 4.2, 3.2), 0.32, ext=0.5, body="dark", rod="metal")

    # -- the strategic missile on its cradle --------------------------------------------------------------
    mx, my = MSL_X, MSL_Y
    poly_prism(b, (mx, my, 0.85), 2.5, 2.3, 0.7, "dark", n=8, phase=0.2, bevel=0.05)
    flat_ring(b, (mx, my, 1.2), 1.7, 2.35, 0.14, "visor", seg=16)
    poly_prism(b, (mx, my, 1.5), 2.1, 1.9, 0.5, "metal", n=8, phase=0.2, bevel=0.04)
    # The hold-down arms that clamp the missile.
    for k in range(4):
        a = math.radians(45 * k + 0.2)
        ca, sa = math.cos(a), math.sin(a)
        b.hull([(mx + 1.5 * ca - 0.35 * sa, my + 1.5 * sa + 0.35 * ca, 1.7),
                (mx + 1.5 * ca + 0.35 * sa, my + 1.5 * sa - 0.35 * ca, 1.7),
                (mx + 2.2 * ca + 0.35 * sa, my + 2.2 * sa - 0.35 * ca, 3.4),
                (mx + 2.2 * ca - 0.35 * sa, my + 2.2 * sa + 0.35 * ca, 3.4),
                (mx + 2.2 * ca + 0.35 * sa, my + 2.2 * sa - 0.35 * ca, 3.6),
                (mx + 2.2 * ca - 0.35 * sa, my + 2.2 * sa + 0.35 * ca, 3.6),
                (mx + 1.5 * ca + 0.35 * sa, my + 1.5 * sa - 0.35 * ca, 1.9),
                (mx + 1.5 * ca - 0.35 * sa, my + 1.5 * sa + 0.35 * ca, 1.9)],
               "metal", bevel=0.04)
    # The bell nozzle, open at the tail.
    b.nozzle((mx, my, 3.2), 0.62, 1.15, 1.7, "metal", inner="thrust", axis="-Z", seg=16, wall=0.07)
    b.cylinder((mx, my, 3.3), 1.0, 0.5, "dark", axis="Z", seg=14)
    # The segmented body.
    lathe(b, (mx, my), [(1.5, 3.5), (1.5, 9.5)], "paint", seg=16)
    for z in (4.4, 6.3, 8.3):
        b.cylinder((mx, my, z), 1.6, 0.3, "metal", axis="Z", seg=16)
    b.cylinder((mx, my, 7.35), 1.56, 0.2, "visor", axis="Z", seg=16)
    lathe(b, (mx, my), [(1.5, 9.5), (1.16, 10.3)], "dark", seg=16)
    lathe(b, (mx, my), [(1.16, 10.3), (1.16, 14.9)], "paint", seg=16)
    for z in (11.4, 13.3):
        b.cylinder((mx, my, z), 1.24, 0.26, "metal", axis="Z", seg=14)
    lathe(b, (mx, my), [(1.16, 14.9), (0.84, 15.7)], "dark", seg=14)
    lathe(b, (mx, my), [(0.84, 15.7), (0.84, 18.2)], "paint", seg=14)
    b.cylinder((mx, my, 16.9), 0.9, 0.22, "metal", axis="Z", seg=14)
    # The ogive nose.
    nose = []
    for i in range(7):
        u = i / 6
        nose.append((max(0.04, 0.84 * math.cos(u * math.pi / 2) ** 0.75), 18.2 + u * 2.5))
    lathe(b, (mx, my), nose, "metal", seg=16)
    # Fins at the base of the first stage.
    for k in range(4):
        a = math.radians(45 * k + 45)
        with b.xf(tr(mx, my, 0) @ rot("Z", math.degrees(a))):
            b.hull([(1.45, -0.1, 3.4), (1.45, 0.1, 3.4), (2.55, 0.1, 3.6), (2.55, -0.1, 3.6),
                    (1.45, -0.1, 6.2), (1.45, 0.1, 6.2), (2.15, 0.1, 6.0), (2.15, -0.1, 6.0)],
                   "metal", bevel=0.04)
    # Umbilical boxes and a lit panel on the body.
    b.box((mx + 1.5, my, 12.2), (0.7, 1.4, 2.2), "dark", bevel=0.05)
    b.box((mx + 1.82, my, 12.2), (0.16, 0.9, 1.4), "screen", bevel=0.0, smooth=False)
    b.tube([(mx + 1.6, my + 1.4, 12.2), (mx + 1.0, my + 2.6, 9.0), (mx + 0.6, my + 2.8, 5.0),
            (mx + 1.4, my + 2.4, 2.0)], 0.13, "cable", seg=6)
    # The erector boom that raised the missile, still leaning against it.
    b.hull([(mx + 2.6, my - 0.5, 1.5), (mx + 3.5, my - 0.5, 1.5), (mx + 3.5, my + 0.5, 1.5),
            (mx + 2.6, my + 0.5, 1.5), (mx + 2.35, my - 0.35, 11.6), (mx + 2.95, my - 0.35, 11.6),
            (mx + 2.95, my + 0.35, 11.6), (mx + 2.35, my + 0.35, 11.6)],
           "metal", bevel=0.05)
    b.cylinder((mx + 2.65, my, 11.5), 0.45, 0.5, "dark", axis="X", seg=10)
    b.box((mx + 3.15, my, 6.0), (0.3, 0.9, 0.9), "paint", bevel=0.03)
    b.tube([(mx + 3.0, my + 0.6, 8.0), (mx + 3.0, my + 1.4, 7.4)], 0.1, "cable", seg=5)

    # -- the control bunker --------------------------------------------------------------------------------
    poly_prism(b, (BUNK_X, BUNK_Y, 1.95), 3.4, 3.15, 2.9, "paint", n=6, phase=0.52, bevel=0.07)
    poly_prism(b, (BUNK_X, BUNK_Y, 3.6), 3.25, 2.6, 0.7, "dark", n=6, phase=0.52, bevel=0.05)
    poly_prism(b, (BUNK_X, BUNK_Y, 4.15), 2.6, 2.0, 0.5, "metal", n=6, phase=0.52, bevel=0.04)
    # A lit door and a slit window on the front face.
    a = math.radians(255)
    r = 3.2 * math.cos(math.pi / 6)
    b.box((BUNK_X + r * math.cos(a), BUNK_Y + r * math.sin(a), 1.9), (1.5, 0.24, 2.5), "dark",
          bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a) + 90))
    b.box((BUNK_X + r * math.cos(a) * 1.01, BUNK_Y + r * math.sin(a) * 1.01, 1.9),
          (1.7, 0.12, 0.18), "visor", bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a) + 90))
    b.box((BUNK_X + r * math.cos(a) * 1.01, BUNK_Y + r * math.sin(a) * 1.01, 2.85),
          (1.9, 0.12, 0.5), "screen", bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a) + 90))
    # The antenna mast on the roof.
    b.tube([(BUNK_X + 0.5, BUNK_Y + 0.3, 4.4), (BUNK_X + 0.5, BUNK_Y + 0.3, 8.6)], 0.12, "metal", seg=8)
    for i in range(3):
        b.box((BUNK_X + 0.5, BUNK_Y + 0.3, 5.6 + i * 0.9), (1.3, 0.14, 0.12), "metal",
              bevel=0.0, smooth=False)
    b.cylinder((BUNK_X + 0.5, BUNK_Y + 0.3, 8.8), 0.2, 0.4, "lamp", axis="Z", seg=8)
    # A dish on the roof.
    with b.xf(tr(BUNK_X - 1.3, BUNK_Y + 1.2, 4.6) @ rot("X", -58)):
        b.cylinder((0, 0.12, 0), 1.15, 0.4, "metal", axis="Y", seg=16)
        b.cylinder((0, 0.36, 0), 0.9, 0.1, "visor", axis="Y", seg=16)

    # -- the deck furniture ---------------------------------------------------------------------------
    for k in range(2):
        x = -3.2 + k * 1.3
        b.box((x, -7.4, 1.1), (1.1, 1.6, 1.1), "dark", bevel=0.04)
        b.box((x, -7.4, 1.72), (1.2, 1.7, 0.14), "metal", bevel=0.0, smooth=False)
        b.box((x, -8.22, 1.2), (0.6, 0.08, 0.5), "visor", bevel=0.0, smooth=False)
    # A cable trench from the bunker to the well.
    b.tube([(BUNK_X + 2.6, BUNK_Y - 1.4, 1.7), (-2.0, -0.6, 1.7), (3.0, -1.2, 1.7)], 0.16, "cable", seg=6)
    # A perimeter duct along the back of the deck.
    b.box((0, 9.9, 2.0), (13.0, 0.9, 0.9), "dark", bevel=0.05)
    b.box((0, 9.42, 2.1), (12.4, 0.12, 0.22), "visor", bevel=0.0, smooth=False)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.silo", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=4.0)


run(main)
