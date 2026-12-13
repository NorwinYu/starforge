"""单座战机 (docs/05 M3 单位): the interceptor, 7.4 m long, 10 m across the wings and 3.1 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/fighter.py -- [out.glb]

A single-seat flanker: a slim faceted fuselage with a knife nose, a single bubble canopy over the
pilot and a wide delta wing that carries the whole machine. The belly is cut away for an intake duct
under the chin, and two more thrusters sit in pods at the wing tips, so from behind it reads as three
engines and not one. Two fins cant outwards off the tail, and the whole thing stands on a tricycle
gear with the nose wheel tucked under the intake.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin
sits on the ground under the centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/fighter.glb")
SEED = 3504
RADIUS = 6.5
HEIGHT = 3.6

# The fuselage in sections: station y, keel half width, chine half width, deck half width, keel z,
# chine z, deck z. The nose runs out to a blade and the tail narrows to the exhausts.
STATIONS = [
    (-3.55, 0.05, 0.11, 0.04, 1.26, 1.34, 1.42),
    (-2.95, 0.18, 0.28, 0.18, 1.16, 1.38, 1.58),
    (-2.20, 0.32, 0.46, 0.34, 1.02, 1.44, 1.74),
    (-1.10, 0.43, 0.59, 0.47, 0.86, 1.44, 1.88),
    (0.30, 0.51, 0.67, 0.57, 0.74, 1.38, 1.94),
    (1.60, 0.53, 0.71, 0.59, 0.70, 1.30, 1.92),
    (2.80, 0.47, 0.63, 0.51, 0.76, 1.20, 1.82),
    (3.60, 0.41, 0.53, 0.43, 0.86, 1.10, 1.62),
]

ROOT_X = 0.84
TIP_X = 4.92


def body(b):
    """The fuselage: a dark keel under a painted upper body, both cut from the same stations."""
    lower, upper = [], []
    for (y, bw, mw, tw, zb, zc, zd) in STATIONS:
        lower += [(-bw, y, zb), (bw, y, zb), (-mw, y, zc), (mw, y, zc)]
        upper += [(-mw, y, zc), (mw, y, zc), (-tw, y, zd), (tw, y, zd)]
    b.hull(lower, "dark", bevel=0.0)
    b.hull(upper, "paint", bevel=0.05)
    # A spine ridge along the deck, so the top is not one long curve.
    pts = []
    for (y, bw, mw, tw, zb, zc, zd) in STATIONS[2:]:
        w = min(0.16, tw * 0.4)
        pts += [(-w, y, zd - 0.04), (w, y, zd - 0.04), (-w * 0.7, y, zd + 0.16), (w * 0.7, y, zd + 0.16)]
    b.hull(pts, "paint2", bevel=0.03)
    # Panel breaks along the flanks, and the gun port fairing on the nose.
    for s in (-1, 1):
        for i in range(4):
            yy = -2.40 + i * 1.20
            b.box((s * 0.52, yy, 1.18), (0.05, 0.08, 0.42), "paint2", bevel=0.0, smooth=False)
        b.hull([(s * 0.10, -2.70, 1.46), (s * 0.24, -2.70, 1.46), (s * 0.10, -2.30, 1.46), (s * 0.24, -2.30, 1.46),
                (s * 0.13, -2.62, 1.60), (s * 0.21, -2.62, 1.60), (s * 0.13, -2.38, 1.60), (s * 0.21, -2.38, 1.60)],
               "paint2", bevel=0.0)
    b.box((0, -3.50, 1.34), (0.10, 0.26, 0.05), "metal", bevel=0.0, smooth=False)
    # A blade aerial behind the canopy.
    b.hull([(-0.03, -0.70, 1.94), (0.03, -0.70, 1.94), (-0.03, -0.44, 1.94), (0.03, -0.44, 1.94),
            (-0.02, -0.66, 2.36), (0.02, -0.66, 2.36), (-0.02, -0.48, 2.36), (0.02, -0.48, 2.36)],
           "paint2", bevel=0.0)


def nose(b):
    """The blade nose, the pitot probe and the lamp under it."""
    b.hull([(-0.05, -3.71, 1.30), (0.05, -3.71, 1.30), (-0.05, -3.45, 1.30), (0.05, -3.45, 1.30),
            (-0.03, -3.73, 1.36), (0.03, -3.73, 1.36), (-0.03, -3.47, 1.36), (0.03, -3.47, 1.36)],
           "metal", bevel=0.0)
    b.tube([(0, -3.69, 1.32), (0, -4.18, 1.30)], 0.022, "metal", seg=6)
    b.cylinder((0, -3.28, 1.12), 0.12, 0.12, "metal", axis="Y", seg=10)
    b.cylinder((0, -3.34, 1.12), 0.08, 0.05, "lamp", axis="Y", seg=10)


def canopy(b):
    """The bubble canopy over the pilot, with a frame and a visor strip."""
    pts = []
    for (y, hw, z) in ((-2.48, 0.18, 1.74), (-2.06, 0.36, 1.98), (-1.50, 0.40, 2.06), (-1.02, 0.30, 1.92)):
        pts += [(-hw, y, z), (hw, y, z)]
    b.hull(pts + [(-0.20, -2.48, 1.70), (0.20, -2.48, 1.70)], "glass", bevel=0.03)
    # The frame round the base of the bubble and the rail behind it.
    for s in (-1, 1):
        b.box((s * 0.40, -1.80, 1.80), (0.05, 1.10, 0.06), "metal", bevel=0.0, smooth=False)
    b.box((0, -1.00, 1.86), (0.70, 0.08, 0.07), "metal", bevel=0.0, smooth=False)
    b.box((0, -2.36, 1.84), (0.30, 0.06, 0.05), "visor", bevel=0.0, smooth=False)
    # The headrest behind the seat.
    b.hull([(-0.22, -1.10, 1.84), (0.22, -1.10, 1.84), (-0.22, -0.86, 1.84), (0.22, -0.86, 1.84),
            (-0.16, -1.08, 2.02), (0.16, -1.08, 2.02), (-0.16, -0.88, 2.02), (0.16, -0.88, 2.02)],
           "paint2", bevel=0.02)


def intake(b):
    """The intake duct under the chin: a raised box with a dark mouth and a metal lip."""
    b.hull([(-0.52, -3.02, 1.00), (0.52, -3.02, 1.00), (0.52, -1.30, 1.00), (-0.52, -1.30, 1.00),
            (-0.44, -2.96, 0.48), (0.44, -2.96, 0.48), (0.44, -1.30, 0.60), (-0.44, -1.30, 0.60)],
           "paint", bevel=0.05)
    # The mouth: a dark recess set back inside the lip.
    b.box((0, -2.80, 0.72), (0.78, 0.18, 0.44), "dark", bevel=0.0, smooth=False)
    b.box((0, -2.94, 0.98), (0.98, 0.12, 0.09), "metal", bevel=0.0, smooth=False)
    b.box((0, -2.94, 0.48), (0.98, 0.12, 0.09), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 0.48, -2.94, 0.73), (0.09, 0.12, 0.44), "metal", bevel=0.0, smooth=False)
    # A splitter plate in the mouth.
    b.box((0, -2.88, 0.73), (0.05, 0.14, 0.38), "metal", bevel=0.0, smooth=False)
    # The scoop is braced to the belly.
    for s in (-1, 1):
        b.box((s * 0.40, -2.10, 0.86), (0.07, 1.20, 0.36), "paint2", bevel=0.0, smooth=False)
    # A second, smaller duct under the wing root.
    b.hull([(-0.34, 0.10, 0.74), (0.34, 0.10, 0.74), (0.34, 1.30, 0.74), (-0.34, 1.30, 0.74),
            (-0.30, 0.10, 0.56), (0.30, 0.10, 0.56), (0.30, 1.30, 0.62), (-0.30, 1.30, 0.62)],
           "paint2", bevel=0.04)
    b.box((0, 0.16, 0.64), (0.50, 0.12, 0.16), "dark", bevel=0.0, smooth=False)
    b.box((0, 0.12, 0.72), (0.62, 0.08, 0.06), "metal", bevel=0.0, smooth=False)


def wing(b, s):
    """One delta wing: a thick plate with a metal leading edge, seams, a fence and a tip pod."""
    root_le, root_te = (ROOT_X, -0.80), (ROOT_X, 2.74)
    tip_le, tip_te = (TIP_X, 1.88), (TIP_X, 2.66)
    up, low = [], []
    for (px, py) in (root_le, root_te, tip_te, tip_le):
        t = (px - ROOT_X) / (TIP_X - ROOT_X)
        up.append((s * px, py, 1.42 - 0.20 * t))
        low.append((s * px, py, 1.10 - 0.02 * t))
    b.hull(up + low, "paint", bevel=0.04)
    # A metal strip down the leading edge.
    b.hull([(s * ROOT_X, -0.80, 1.44), (s * TIP_X, 1.88, 1.26),
            (s * TIP_X, 1.96, 1.18), (s * ROOT_X, -0.72, 1.36)], "metal", bevel=0.0)
    # Seams that break the surface, and the elevon line along the trailing edge.
    for i in range(3):
        t = 0.22 + i * 0.22
        x = ROOT_X + (TIP_X - ROOT_X) * t
        y = -0.80 + (1.88 + 0.80) * t
        b.box((s * x, y + 0.16, 1.36 - 0.20 * t), (0.06, 0.78 - i * 0.18, 0.05), "paint2", bevel=0.0, smooth=False)
    b.box((s * 2.90, 2.70, 1.26), (4.10, 0.06, 0.07), "paint2", bevel=0.0, smooth=False)
    # The fence: a small plate on the upper surface near the tip.
    b.hull([(s * 3.60, 1.80, 1.30), (s * 3.74, 1.90, 1.29), (s * 3.60, 2.20, 1.28), (s * 3.74, 2.26, 1.27),
            (s * 3.66, 1.86, 1.52), (s * 3.78, 1.94, 1.51), (s * 3.66, 2.12, 1.50), (s * 3.78, 2.18, 1.49)],
           "paint2", bevel=0.0)
    # The tip pod and the thruster in it.
    b.hull([(s * 4.66, 1.90, 1.28), (s * 5.00, 1.90, 1.26), (s * 4.66, 2.74, 1.28), (s * 5.00, 2.74, 1.26),
            (s * 4.74, 1.96, 1.04), (s * 4.94, 1.96, 1.02), (s * 4.74, 2.68, 1.08), (s * 4.94, 2.68, 1.06)],
           "paint2", bevel=0.03)
    b.nozzle((s * 4.84, 2.72, 1.16), 0.15, 0.22, 0.32, "dark", inner="thrust", axis="Y", seg=12, wall=0.05)
    # The navigation light on the tip: the only amber on the aircraft.
    b.cylinder((s * 4.96, 2.02, 1.32), 0.04, 0.10, "glow", axis="Z", seg=8)
    # A tank under the wing, so the underside is not bare.
    b.cylinder((s * 2.10, 1.50, 0.82), 0.14, 1.50, "paint2", axis="Y", seg=10)
    b.cylinder((s * 2.10, 1.50, 1.02), 0.07, 0.24, "metal", axis="Y", seg=8)
    b.box((s * 2.10, 1.50, 1.08), (0.10, 0.34, 0.14), "metal", bevel=0.0, smooth=False)


def tail(b):
    """The tail: two canted fins, the tail planes and the two main exhausts."""
    for s in (-1, 1):
        # The fin leans out, so the two of them open like a pair of jaws.
        b.hull([(s * 1.02, 1.86, 1.86), (s * 1.34, 1.86, 1.86), (s * 1.02, 3.10, 1.86), (s * 1.34, 3.10, 1.86),
                (s * 1.40, 2.54, 3.02), (s * 1.64, 2.60, 3.02), (s * 1.40, 3.06, 3.02), (s * 1.64, 3.06, 3.02)],
               "paint", bevel=0.04)
        b.box((s * 1.50, 2.80, 2.96), (0.06, 0.34, 0.10), "paint2", bevel=0.0, smooth=False)
        # The tail plane.
        b.hull([(s * 0.56, 2.34, 1.30), (s * 2.30, 2.94, 1.36), (s * 2.30, 3.46, 1.36), (s * 0.56, 3.46, 1.30),
                (s * 0.56, 2.34, 1.16), (s * 2.30, 2.98, 1.22), (s * 2.30, 3.46, 1.22), (s * 0.56, 3.46, 1.16)],
               "paint2", bevel=0.03)
        # The main exhaust.
        b.cylinder((s * 0.40, 3.44, 1.24), 0.34, 0.34, "dark", axis="Y", seg=14)
        b.nozzle((s * 0.40, 3.56, 1.24), 0.26, 0.36, 0.40, "dark", inner="thrust", axis="Y", seg=12, wall=0.05)
    b.box((0, 3.62, 1.62), (0.80, 0.10, 0.10), "hazard", bevel=0.0, smooth=False)


def gear(b):
    """The tricycle gear: a nose wheel under the intake and two main wheels under the wing roots."""
    b.tube([(0, -2.52, 0.86), (0, -2.66, 0.30)], 0.055, "metal", seg=8)
    b.cylinder((0, -2.68, 0.21), 0.21, 0.13, "dark", axis="X", seg=12)
    b.cylinder((0, -2.68, 0.21), 0.10, 0.15, "metal", axis="X", seg=8)
    for s in (-1, 1):
        b.tube([(s * 0.50, 0.60, 0.82), (s * 1.16, 0.60, 0.32)], 0.07, "metal", seg=8)
        b.box((s * 0.66, 0.60, 0.62), (0.26, 0.16, 0.40), "paint2", bevel=0.02, seg=1)
        b.cylinder((s * 1.18, 0.60, 0.29), 0.29, 0.18, "dark", axis="X", seg=14)
        b.cylinder((s * 1.18, 0.60, 0.29), 0.13, 0.20, "metal", axis="X", seg=10)


def build(b):
    body(b)
    nose(b)
    canopy(b)
    intake(b)
    for s in (-1, 1):
        wing(b, s)
    tail(b)
    gear(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.fighter", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=1.0, max_edge=1.6)


run(main)
