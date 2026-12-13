"""防空车 (docs/05 M3 单位): the anti-air vehicle, about 7 m long and 4.2 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/aatrack.py -- [out.glb]

A truck-borne air defence rig: six hub drives under a flat deck, a low armoured cab with a visor band
at the front, a four-tube missile box tilted up over the middle of the deck and, at the back, a small
rotating radar on a drum. The radar head is turned off the axis of the vehicle, so the rig reads as
something that scans.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin
sits on the ground under the centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, wheel  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/aatrack.glb")
SEED = 3404
RADIUS = 3.6
HEIGHT = 4.2

AXLES = (-2.35, 0.15, 2.65)
TRACK = 1.30
DECK = 1.58

# The missile box hangs off a turntable and is cranked up over the deck.
PIVOT = (0.0, 0.80, 2.28)
TILT = -30.0
YAW = 8.0


def bone(b, a, c, w0, d0, w1, d1, mat="paint", ch=0.0, bevel=0.03, up=(0, 0, 1)):
    """A tapered block running from point a to point c: section w x d at each end, kept square to the axis."""
    a, c = Vector(a), Vector(c)
    z = c - a
    if z.length < 1e-6:
        return
    z.normalize()
    u = Vector(up)
    if abs(z.dot(u)) > 0.95:
        u = Vector((0, 1, 0))
    x = u.cross(z).normalized()
    y = z.cross(x).normalized()
    pts = []
    for (o, w, d) in ((a, w0, d0), (c, w1, d1)):
        cx = min(ch, w / 2 - 0.004)
        cy = min(ch, d / 2 - 0.004)
        for sx in (-1, 1):
            for sy in (-1, 1):
                if ch > 0:
                    pts.append(o + x * (sx * (w / 2 - cx)) + y * (sy * d / 2))
                    pts.append(o + x * (sx * w / 2) + y * (sy * (d / 2 - cy)))
                else:
                    pts.append(o + x * (sx * w / 2) + y * (sy * d / 2))
    b.hull(pts, mat, bevel)


def running(b):
    """Six hub drives on three axles, the spine between them and the belly plate."""
    for s in (-1, 1):
        for y in AXLES:
            wheel(b, (s * TRACK, y, 0.56), 0.56, 0.40, side=s, seg=12)
        b.box((s * TRACK, 0.15, 0.56), (0.14, 5.20, 0.14), "dark", bevel=0.0, smooth=False)
        # The fenders over the wheels.
        for y in AXLES:
            b.box((s * TRACK, y, 1.16), (0.62, 1.36, 0.10), "paint2", bevel=0.03, seg=1)
    b.hull([(-0.92, -2.95, 0.66), (0.92, -2.95, 0.66), (0.92, 3.05, 0.66), (-0.92, 3.05, 0.66),
            (-0.78, -2.50, 0.86), (0.78, -2.50, 0.86), (0.78, 2.95, 0.86), (-0.78, 2.95, 0.86)],
           "dark", bevel=0.04)


def chassis(b):
    """The hull and the deck that carries the cab, the missile box and the radar."""
    b.hull([(-1.10, -3.20, 0.82), (1.10, -3.20, 0.82), (1.10, 3.15, 0.82), (-1.10, 3.15, 0.82),
            (-1.12, -2.90, DECK), (1.12, -2.90, DECK), (1.12, 3.10, DECK), (-1.12, 3.10, DECK)],
           "paint", bevel=0.05)
    b.box((0, 0.10, DECK + 0.03), (2.24, 6.10, 0.08), "metal", bevel=0.0, smooth=False)
    # The bumpers and the lamps.
    b.box((0, -3.32, 1.02), (2.20, 0.22, 0.34), "paint2", bevel=0.04, seg=1)
    b.box((0, 3.22, 1.02), (2.20, 0.22, 0.34), "paint2", bevel=0.04, seg=1)
    for s in (-1, 1):
        b.cylinder((s * 0.80, -3.40, 1.26), 0.12, 0.10, "metal", axis="Y", seg=10)
        b.cylinder((s * 0.80, -3.46, 1.26), 0.085, 0.05, "lamp", axis="Y", seg=10)
    b.box((0, 3.34, 1.14), (0.90, 0.04, 0.12), "hazard", bevel=0.0, smooth=False)


def cab(b):
    """A low armoured cab with a raked visor band instead of a windscreen."""
    b.hull([(-1.08, -3.18, DECK), (1.08, -3.18, DECK), (1.08, -1.55, DECK), (-1.08, -1.55, DECK),
            (-0.94, -2.92, 2.52), (0.94, -2.92, 2.52), (0.94, -1.62, 2.52), (-0.94, -1.62, 2.52)],
           "paint", bevel=0.06)
    b.box((0, -2.72, 2.56), (1.90, 1.26, 0.10), "metal", bevel=0.04, seg=1)
    b.box((0, -3.16, 2.16), (1.30, 0.08, 0.26), "visor", bevel=0.0, smooth=False)
    b.box((0, -3.20, 2.36), (1.78, 0.08, 0.09), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 1.05, -2.30, 2.12), (0.06, 0.80, 0.24), "visor", bevel=0.0, smooth=False)
        b.box((s * 1.02, -2.30, 1.92), (0.06, 0.84, 0.08), "metal", bevel=0.0, smooth=False)
        b.box((s * 1.10, -2.40, 1.90), (0.04, 0.70, 0.05), "glow", bevel=0.0, smooth=False)
    # The sensor cluster on the roof of the cab.
    b.hull([(-0.34, -3.00, 2.60), (0.34, -3.00, 2.60), (0.34, -2.50, 2.60), (-0.34, -2.50, 2.60),
            (-0.22, -2.92, 2.86), (0.22, -2.92, 2.86), (0.22, -2.58, 2.86), (-0.22, -2.58, 2.86)],
           "dark", bevel=0.04)
    b.box((0, -3.02, 2.74), (0.30, 0.05, 0.08), "visor", bevel=0.0, smooth=False)
    b.cylinder((0.56, -2.48, 2.62), 0.09, 0.12, "dark", axis="Z", seg=8)
    b.cylinder((0.56, -2.48, 2.72), 0.07, 0.10, "lamp", axis="Z", seg=8)


def missile_box(b):
    """The four-tube box on its turntable, cranked up and turned off the axis."""
    # The pedestal that carries the turntable clear of the cab roof.
    b.hull([(-0.78, -0.30, DECK), (0.78, -0.30, DECK), (0.78, 1.90, DECK), (-0.78, 1.90, DECK),
            (-0.70, -0.18, 2.14), (0.70, -0.18, 2.14), (0.70, 1.80, 2.14), (-0.70, 1.80, 2.14)],
           "paint2", bevel=0.05)
    b.cylinder((PIVOT[0], PIVOT[1], 2.16), 0.80, 0.20, "dark", axis="Z", seg=16)
    b.cylinder((PIVOT[0], PIVOT[1], 2.26), 0.66, 0.08, "metal", axis="Z", seg=16)
    with b.xf(tr(*PIVOT) @ rot("Z", YAW) @ rot("X", TILT)):
        # The shell of the box, split into two courses so it is not one blank slab.
        bone(b, (0, -1.30, 0), (0, 0.10, 0), 1.50, 1.06, 1.50, 1.06, "paint", bevel=0.05)
        b.box((0, 0.16, 0.0), (1.54, 0.16, 1.10), "paint2", bevel=0.04, seg=1)
        # Four launch tubes in two columns of two, each with a lit throat.
        for ix in (-1, 1):
            for iz in (-1, 1):
                x, z = ix * 0.36, iz * 0.28
                b.cylinder((x, -1.36, z), 0.235, 0.24, "dark", axis="Y", seg=12)
                b.cylinder((x, -1.50, z), 0.175, 0.08, "glow", axis="Y", seg=12)
                b.cylinder((x, -1.20, z), 0.255, 0.10, "metal", axis="Y", seg=12)
        # The frame ribs and the energy seams down the sides.
        for s in (-1, 1):
            b.box((s * 0.76, -0.60, 0.0), (0.08, 1.40, 1.14), "metal", bevel=0.0, smooth=False)
            b.box((s * 0.80, -0.60, -0.30), (0.04, 1.20, 0.10), "visor", bevel=0.0, smooth=False)
            for i in range(3):
                b.box((s * 0.79, -1.05 + i * 0.45, 0.0), (0.06, 0.08, 1.06), "metal", bevel=0.0, smooth=False)
        # The blast shield at the back of the box.
        b.box((0, 1.18, 0.0), (1.54, 0.14, 1.10), "dark", bevel=0.04, seg=1)
        b.box((0, 1.26, 0.0), (1.34, 0.05, 0.92), "metal", bevel=0.0, smooth=False)
    # The ram that lifts the box and the cable to the deck.
    for s in (-1, 1):
        b.tube([(s * 0.60, 1.70, 2.06), (s * 0.60, 1.46, 2.30)], 0.07, "metal", seg=6)
    b.tube([(0.80, 1.66, 1.70), (0.80, 1.40, 2.05)], 0.04, "cable", seg=5)


def radar(b):
    """The rotating radar on its drum: a bearing ring, a tall column and a slatted array head."""
    x, y = 0.0, 2.52
    b.box((x, y, DECK + 0.16), (1.10, 1.10, 0.30), "paint2", bevel=0.04, seg=1)
    b.cylinder((x, y, DECK + 0.36), 0.46, 0.14, "dark", axis="Z", seg=16)
    b.cylinder((x, y, DECK + 0.44), 0.42, 0.04, "visor", axis="Z", seg=16)
    # The column lifts the head well clear of the deck, so the rig reads as tall.
    b.cylinder((x, y, DECK + 1.02), 0.28, 1.10, "paint", axis="Z", seg=12)
    b.cylinder((x, y, DECK + 1.62), 0.33, 0.10, "metal", axis="Z", seg=12)
    # The head is turned off the axis of the vehicle, so the rig reads as something that scans.
    with b.xf(tr(x, y, DECK + 1.74) @ rot("Z", -42)):
        b.cylinder((0, 0, 0.08), 0.26, 0.16, "dark", axis="Z", seg=12)
        # The counterweight behind the bearing, so the head reads as something that swings.
        b.box((0, 0.30, 0.10), (0.26, 0.36, 0.22), "paint2", bevel=0.03, seg=1)
        for s in (-1, 1):
            b.box((s * 0.52, -0.02, 0.24), (0.08, 0.18, 0.34), "metal", bevel=0.0, smooth=False)
        with b.xf(rot("X", -40)):
            # The array: a lit face behind five slats, in a frame.
            b.box((0, 0.07, 0.34), (1.02, 0.06, 0.54), "dark", bevel=0.0, smooth=False)
            b.box((0, 0.02, 0.34), (0.88, 0.03, 0.40), "visor", bevel=0.0, smooth=False)
            for i in range(5):
                b.box((0, -0.03, 0.16 + i * 0.09), (0.94, 0.05, 0.045), "metal", bevel=0.0, smooth=False)
            b.box((0, 0.10, 0.62), (1.06, 0.08, 0.06), "paint2", bevel=0.0, smooth=False)
        # A whip antenna and a beacon on the head.
        b.tube([(0.0, 0.10, 0.16), (0.0, 0.10, 0.60)], 0.03, "metal", seg=6)
        b.cylinder((0.0, 0.10, 0.64), 0.07, 0.10, "glow", axis="Z", seg=8)


def stowage(b):
    """Crate stowage and a cable drum on the rear deck."""
    for s in (-1, 1):
        b.box((s * 0.86, -0.95, DECK + 0.28), (0.44, 0.84, 0.50), "paint2", bevel=0.04, seg=1)
        b.box((s * 0.86, -0.95, DECK + 0.55), (0.48, 0.88, 0.05), "metal", bevel=0.0, smooth=False)
        b.box((s * 1.07, -0.95, DECK + 0.30), (0.04, 0.62, 0.06), "glow", bevel=0.0, smooth=False)
    b.cylinder((0.84, 1.70, DECK + 0.26), 0.26, 0.48, "dark", axis="X", seg=12)
    b.cylinder((0.84, 1.70, DECK + 0.26), 0.12, 0.54, "metal", axis="X", seg=8)


def build(b):
    running(b)
    chassis(b)
    cab(b)
    missile_box(b)
    radar(b)
    stowage(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.aatrack", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=1.0, max_edge=1.7)


run(main)
