"""工程车 (docs/05 M2 第一批单位): the utility vehicle, 6.8 m long and 3.4 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/engineer.py -- [out.glb]

The faction's work rig: a low wedge chassis on four big wheels, a segmented plasma blade on push arms at
the nose, a raked visor band instead of a windscreen, a three-jointed manipulator arm reaching forward
over the cab, and a row of tool modules on the deck. The arm's joints glow and the blade's edge burns,
so the silhouette says "this machine builds things".

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin
sits on the ground under the centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, wheel  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/engineer.glb")
SEED = 2206
RADIUS = 3.4
HEIGHT = 3.4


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


def joint(b, c, r, w=0.34, axis="X"):
    """A glowing pivot: a dark drum with a metal cap and a lit ring."""
    b.cylinder(c, r, w, "dark", axis=axis, seg=12)
    b.cylinder(c, r * 0.82, w + 0.10, "glow", axis=axis, seg=12)
    b.cylinder(c, r * 0.40, w + 0.16, "metal", axis=axis, seg=8)


def blade(b):
    """The plasma blade: a faceted plough with a burning edge and angular push arms."""
    for i, (x, a) in enumerate(((-1.06, -22), (-0.53, -11), (0.0, 0), (0.53, 11), (1.06, 22))):
        with b.xf(tr(x, -3.33, 0.60) @ rot("Z", a)):
            b.box((0, 0, 0), (0.56, 0.16, 0.86), "dark", bevel=0.0, smooth=False)
    b.box((0, -3.32, 1.09), (2.86, 0.20, 0.14), "paint", bevel=0.0, smooth=False)
    b.box((0, -3.36, 0.15), (2.80, 0.22, 0.14), "metal", bevel=0.0, smooth=False)
    # The cutting edge burns.
    b.box((0, -3.45, 0.62), (2.56, 0.05, 0.11), "glow", bevel=0.0, smooth=False)
    b.box((0, -3.44, 0.40), (2.60, 0.05, 0.07), "screen", bevel=0.0, smooth=False)
    for s in (-1, 1):
        bone(b, (s * 0.72, -3.14, 0.55), (s * 0.78, -2.10, 0.88), 0.16, 0.20, 0.16, 0.20, "dark", bevel=0.02)
        bone(b, (s * 0.78, -2.10, 0.88), (s * 0.88, -1.55, 0.95), 0.18, 0.22, 0.18, 0.22, "dark", bevel=0.02)
        b.tube([(s * 0.55, -2.55, 1.05), (s * 0.62, -3.00, 0.78)], 0.05, "metal", seg=6)
        # The blade rams glow where they meet the arms.
        b.cylinder((s * 0.88, -1.55, 0.95), 0.13, 0.22, "glow", axis="Z", seg=8)


def chassis(b):
    """The frame, the deck and the running gear."""
    b.hull([(-0.92, -2.85, 0.78), (0.92, -2.85, 0.78), (0.92, 3.30, 0.78), (-0.92, 3.30, 0.78),
            (-1.06, -2.30, 1.28), (1.06, -2.30, 1.28), (1.06, 3.30, 1.28), (-1.06, 3.30, 1.28)],
           "dark", bevel=0.05)
    b.box((0, 0.15, 1.32), (1.98, 6.20, 0.12), "metal", bevel=0.0, smooth=False)
    b.box((0, 3.28, 0.92), (1.60, 0.20, 0.40), "paint2", bevel=0.03, seg=1)
    for s in (-1, 1):
        for y in (-1.85, 1.85):
            wheel(b, (s * 1.06, y, 0.62), 0.62, 0.44, side=s, seg=14)
            # The fender over each wheel: a faceted shell, not a flat plate.
            b.hull([(s * 0.72, y - 0.76, 1.28), (s * 1.36, y - 0.62, 1.28), (s * 1.36, y + 0.62, 1.28),
                    (s * 0.72, y + 0.76, 1.28), (s * 0.78, y - 0.60, 1.52), (s * 1.30, y - 0.48, 1.52),
                    (s * 1.30, y + 0.48, 1.52), (s * 0.78, y + 0.60, 1.52)], "paint", bevel=0.04)
            b.box((s * 1.06, y, 1.24), (0.30, 1.10, 0.05), "glow", bevel=0.0, smooth=False)
    # The axle beams and the thruster slots under the belly.
    for y in (-1.85, 1.85):
        b.cylinder((0, y, 0.62), 0.10, 2.10, "dark", axis="X", seg=8)
    for s in (-1, 1):
        b.box((s * 0.70, 0.20, 0.72), (0.30, 1.60, 0.06), "glow", bevel=0.0, smooth=False)


def cab(b):
    """The cab: a raked wedge with a visor band and a sensor cluster on the roof."""
    b.hull([(-0.98, -3.02, 1.26), (0.98, -3.02, 1.26), (0.98, -1.62, 1.26), (-0.98, -1.62, 1.26),
            (-0.82, -2.66, 2.46), (0.82, -2.66, 2.46), (0.82, -1.70, 2.46), (-0.82, -1.70, 2.46)],
           "paint", bevel=0.06)
    b.box((0, -2.62, 2.54), (1.74, 1.06, 0.12), "metal", bevel=0.04, seg=1)
    # The visor band across the raked front, and the side glass under it.
    b.box((0, -2.94, 2.14), (1.12, 0.08, 0.26), "visor", bevel=0.0, smooth=False)
    b.box((0, -2.99, 2.34), (1.56, 0.08, 0.08), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 0.94, -2.24, 2.10), (0.06, 0.72, 0.26), "visor", bevel=0.0, smooth=False)
        b.cylinder((s * 0.68, -2.94, 1.62), 0.13, 0.10, "metal", axis="Y", seg=12)
        b.cylinder((s * 0.68, -3.01, 1.62), 0.09, 0.05, "lamp", axis="Y", seg=12)
    # The sensor cluster on the roof.
    b.hull([(-0.30, -2.58, 2.58), (0.30, -2.58, 2.58), (0.30, -2.10, 2.58), (-0.30, -2.10, 2.58),
            (-0.18, -2.48, 2.84), (0.18, -2.48, 2.84), (0.18, -2.20, 2.84), (-0.18, -2.20, 2.84)],
           "dark", bevel=0.04)
    b.box((0, -2.60, 2.70), (0.28, 0.05, 0.08), "visor", bevel=0.0, smooth=False)
    b.box((0.96, -1.90, 0.72), (0.22, 0.60, 0.06), "metal", bevel=0.0, smooth=False)


def arm(b):
    """The manipulator arm: a pedestal, two segments and a claw, with lit joints."""
    b.cylinder((0, 2.55, 1.38), 0.58, 0.30, "dark", axis="Z", seg=14)
    b.cylinder((0, 2.55, 1.56), 0.44, 0.12, "metal", axis="Z", seg=14)
    bone(b, (0, 2.55, 1.60), (0, 2.62, 2.06), 0.72, 0.72, 0.60, 0.60, "paint", bevel=0.04)
    # The upper arm, up and back.
    bone(b, (0, 2.58, 1.98), (0, 2.92, 3.00), 0.36, 0.46, 0.28, 0.36, "paint", bevel=0.03)
    joint(b, (0, 2.92, 3.00), 0.19, 0.50)
    # The forearm, reaching forward over the cab.
    bone(b, (0, 2.92, 3.02), (0, 0.70, 3.16), 0.28, 0.36, 0.22, 0.28, "paint", bevel=0.03)
    joint(b, (0, 0.70, 3.16), 0.15, 0.40)
    # The claw and the tool head.
    b.box((0, 0.62, 3.02), (0.20, 0.28, 0.22), "dark", bevel=0.03, seg=1)
    for s in (-1, 1):
        b.tube([(s * 0.08, 0.56, 2.94), (s * 0.18, 0.44, 2.74)], 0.035, "metal", seg=5)
    b.cylinder((0, 0.50, 2.90), 0.07, 0.22, "glow", axis="Z", seg=8)
    # The work lamp on the arm head.
    b.cylinder((0, 0.42, 3.30), 0.09, 0.12, "metal", axis="Z", seg=8)
    b.cylinder((0, 0.42, 3.38), 0.07, 0.04, "lamp", axis="Z", seg=8)
    # The hydraulic lines that feed the arm.
    b.tube([(0.30, 2.42, 1.72), (0.30, 2.80, 2.10), (0.30, 2.86, 2.55)], 0.06, "metal", seg=6)
    b.tube([(0.24, 2.70, 2.66), (0.24, 2.30, 2.88), (0.24, 1.95, 3.02)], 0.05, "metal", seg=6)


def tools(b):
    """Tool modules, a compressor and the clutter on the deck."""
    b.hull([(-0.78, -1.30, 1.38), (0.78, -1.30, 1.38), (0.78, -0.10, 1.38), (-0.78, -0.10, 1.38),
            (-0.70, -1.22, 1.94), (0.70, -1.22, 1.94), (0.70, -0.18, 1.94), (-0.70, -0.18, 1.94)],
           "paint", bevel=0.05)
    b.box((0, -0.70, 1.96), (1.60, 1.34, 0.08), "metal", bevel=0.0, smooth=False)
    b.box((0, -1.26, 1.66), (1.10, 0.05, 0.07), "glow", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 0.50, -1.28, 1.58), (0.10, 0.06, 0.34), "metal", bevel=0.0, smooth=False)
    b.hull([(-0.70, 0.34, 1.38), (0.70, 0.34, 1.38), (0.70, 1.06, 1.38), (-0.70, 1.06, 1.38),
            (-0.62, 0.42, 1.80), (0.62, 0.42, 1.80), (0.62, 0.98, 1.80), (-0.62, 0.98, 1.80)],
           "paint2", bevel=0.05)
    b.box((0, 0.70, 1.82), (1.44, 1.14, 0.08), "metal", bevel=0.0, smooth=False)
    # The compressor drums and the hose reel.
    b.cylinder((-0.42, 1.62, 1.62), 0.34, 0.72, "dark", axis="X", seg=12)
    b.cylinder((0.34, 1.62, 1.62), 0.34, 0.72, "dark", axis="X", seg=12)
    b.cylinder((0.62, 1.62, 1.62), 0.18, 0.40, "metal", axis="X", seg=8)
    b.tube([(0.60, 1.62, 1.62), (0.76, 1.30, 1.44), (0.52, 1.10, 1.32)], 0.035, "cable", seg=5)
    # A rack of long tools along the deck edge.
    for i in range(3):
        b.box((-0.86, -0.30 + i * 0.16, 1.34), (0.10, 0.12, 1.00), "metal", bevel=0.0, smooth=False)
    # Lamps on the deck rail, and a hazard band on the rear bumper.
    for s in (-1, 1):
        b.cylinder((s * 0.90, 1.10, 1.34), 0.07, 0.10, "metal", axis="Y", seg=8)
        b.cylinder((s * 0.90, 1.04, 1.34), 0.05, 0.04, "lamp", axis="Y", seg=8)
    b.box((0, 3.39, 1.02), (1.20, 0.04, 0.16), "hazard", bevel=0.0, smooth=False)


def build(b):
    chassis(b)
    blade(b)
    cab(b)
    arm(b)
    tools(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.engineer", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=0.9, max_edge=1.6)


run(main)
