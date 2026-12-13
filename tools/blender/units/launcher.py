"""导弹车 (docs/05 M2 第一批单位): the missile truck, 8 m long and 4.2 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/launcher.py -- [out.glb]

A six-wheeled gun platform carrying a missile pod on a turntable behind the cab. The pod is elevated, so
its front face - twelve launch cells in three columns of four - looks up and forward over the deck, and
the silhouette is a low wedge cab with a tall wedge of ordnance behind it. The cab has a raked visor band
instead of a windscreen, the pod glows along its energy seams, and the hull pushes on thruster nozzles.
Stabiliser legs stand on the ground at the rear corners.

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

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/launcher.glb")
SEED = 2207
RADIUS = 4.0
HEIGHT = 4.2

# The launcher pod hangs off a trunnion behind the cab and points up and forward.
PIVOT = (0.0, 2.60, 2.15)
TILT = -18.0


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


def chassis(b):
    """A wedge frame, six wheels and the thruster nozzles at the back."""
    b.hull([(-1.05, -3.55, 0.82), (1.05, -3.55, 0.82), (1.05, 3.90, 0.82), (-1.05, 3.90, 0.82),
            (-1.22, -2.30, 1.36), (1.22, -2.30, 1.36), (1.22, 3.90, 1.36), (-1.22, 3.90, 1.36)],
           "dark", bevel=0.05)
    b.box((0, 0.60, 1.40), (2.44, 6.60, 0.14), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        for y in (-2.75, 0.95, 2.30):
            wheel(b, (s * 1.12, y, 0.66), 0.66, 0.46, side=s, seg=12)
            b.box((s * 1.08, y, 1.38), (0.68, 1.46, 0.10), "paint", bevel=0.03, seg=1)
        b.box((s * 1.40, 0.10, 1.10), (0.06, 6.60, 0.36), "paint", bevel=0.0, smooth=False)
    # The nose and tail bumpers, and the thruster slots at the back.
    b.box((0, -3.92, 0.96), (2.30, 0.24, 0.34), "paint2", bevel=0.04, seg=1)
    b.box((0, 3.92, 0.96), (2.30, 0.24, 0.34), "paint2", bevel=0.04, seg=1)
    b.box((0, 4.06, 1.08), (1.30, 0.04, 0.16), "hazard", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.nozzle((s * 0.74, 3.76, 1.12), 0.16, 0.28, 0.30, "dark", inner="thrust", axis="Y", seg=12)
    b.box((0, 4.05, 1.24), (0.80, 0.05, 0.10), "screen", bevel=0.0, smooth=False)


def cab(b):
    """The cab: a raked wedge with a visor band instead of a windscreen."""
    b.hull([(-1.14, -3.88, 1.32), (1.14, -3.88, 1.32), (1.14, -2.30, 1.32), (-1.14, -2.30, 1.32),
            (-0.92, -3.42, 2.30), (0.92, -3.42, 2.30), (0.92, -2.36, 2.30), (-0.92, -2.36, 2.30)],
           "paint", bevel=0.06)
    b.box((0, -3.40, 2.38), (1.94, 1.16, 0.12), "metal", bevel=0.04, seg=1)
    # The visor band wraps the front of the cab, and the side glass sits under it.
    b.box((0, -3.86, 2.02), (1.36, 0.08, 0.28), "visor", bevel=0.0, smooth=False)
    b.box((0, -3.90, 2.24), (1.86, 0.08, 0.10), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 1.09, -3.00, 2.02), (0.06, 0.86, 0.28), "visor", bevel=0.0, smooth=False)
        b.box((s * 1.06, -3.00, 1.82), (0.06, 0.90, 0.08), "metal", bevel=0.0, smooth=False)
        b.cylinder((s * 0.80, -3.86, 1.62), 0.13, 0.10, "metal", axis="Y", seg=12)
        b.cylinder((s * 0.80, -3.93, 1.62), 0.09, 0.05, "lamp", axis="Y", seg=12)
    # The sensor cluster on the roof of the cab.
    b.hull([(-0.36, -3.30, 2.44), (0.36, -3.30, 2.44), (0.36, -2.72, 2.44), (-0.36, -2.72, 2.44),
            (-0.22, -3.18, 2.72), (0.22, -3.18, 2.72), (0.22, -2.84, 2.72), (-0.22, -2.84, 2.72)],
           "dark", bevel=0.04)
    b.box((0, -3.32, 2.58), (0.34, 0.05, 0.08), "visor", bevel=0.0, smooth=False)
    b.cylinder((0.62, -2.72, 2.50), 0.10, 0.12, "dark", axis="Z", seg=8)
    b.cylinder((0.62, -2.72, 2.60), 0.08, 0.10, "lamp", axis="Z", seg=8)


def deck(b):
    """The working deck between the cab and the pod: a console and stowage."""
    b.hull([(-0.72, -2.00, 1.46), (0.72, -2.00, 1.46), (0.72, -1.26, 1.46), (-0.72, -1.26, 1.46),
            (-0.60, -1.92, 1.94), (0.60, -1.92, 1.94), (0.60, -1.34, 1.94), (-0.60, -1.34, 1.94)],
           "paint2", bevel=0.04)
    b.box((0, -1.94, 1.80), (0.92, 0.06, 0.30), "screen", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 0.96, -0.70, 1.58), (0.70, 0.90, 0.38), "paint", bevel=0.04, seg=1)
        b.box((s * 0.96, -0.70, 1.79), (0.74, 0.94, 0.07), "metal", bevel=0.0, smooth=False)
        b.box((s * 1.05, -0.70, 1.62), (0.04, 0.70, 0.06), "glow", bevel=0.0, smooth=False)
    # Spare energy drums and a crate.
    for s in (-1, 1):
        b.cylinder((s * 0.55, 3.30, 1.62), 0.30, 0.58, "dark", axis="X", seg=12)
        b.cylinder((s * 0.55, 3.30, 1.62), 0.16, 0.62, "glow", axis="X", seg=10)
    b.box((0, 3.34, 2.02), (1.20, 0.70, 0.22), "metal", bevel=0.03, seg=1)


def pod(b):
    """The missile pod on its turntable: shell, twelve cells, seams and the blast shield."""
    b.cylinder((0, 2.60, 1.46), 0.86, 0.26, "dark", axis="Z", seg=16)
    b.cylinder((0, 2.60, 1.62), 0.70, 0.10, "metal", axis="Z", seg=16)
    b.hull([(-0.95, 2.05, 1.70), (0.95, 2.05, 1.70), (0.95, 3.15, 1.70), (-0.95, 3.15, 1.70),
            (-0.86, 2.14, 2.20), (0.86, 2.14, 2.20), (0.86, 3.06, 2.20), (-0.86, 3.06, 2.20)],
           "paint", bevel=0.05)
    for s in (-1, 1):
        b.cylinder((s * 0.92, 2.60, 2.15), 0.17, 0.30, "metal", axis="X", seg=10)
    with b.xf(tr(*PIVOT) @ rot("X", TILT)):
        # The pod shell: a chamfered wedge, narrower at the front face.
        bone(b, (0, -3.60, 0), (0, 0.40, 0), 2.10, 1.60, 2.10, 1.60, "paint", bevel=0.05)
        b.box((0, -3.62, 0), (2.02, 0.12, 1.52), "metal", bevel=0.0, smooth=False)
        # Twelve launch cells in three columns of four, each with a glowing throat.
        for ix in range(3):
            for iz in range(4):
                b.cylinder((-0.34 + 0.34 * ix, -3.70, -0.45 + 0.30 * iz), 0.135, 0.16, "dark", axis="Y", seg=10)
                b.cylinder((-0.34 + 0.34 * ix, -3.76, -0.45 + 0.30 * iz), 0.10, 0.06, "glow", axis="Y", seg=10)
        # The energy seams down the sides, and the ribs between them.
        for s in (-1, 1):
            b.box((s * 1.02, -1.60, 0.86), (0.12, 4.00, 0.12), "metal", bevel=0.0, smooth=False)
            b.box((s * 1.07, -1.60, 0.50), (0.05, 3.60, 0.10), "glow", bevel=0.0, smooth=False)
            for i in range(4):
                b.box((s * 1.06, -3.10 + i * 0.85, 0.0), (0.05, 0.10, 1.44), "metal", bevel=0.0, smooth=False)
        # The blast shield at the back, and a walkway along the top.
        b.box((0, 0.46, 0.10), (2.10, 0.14, 1.40), "dark", bevel=0.03, seg=1)
        b.box((0, 0.54, 0.10), (1.90, 0.06, 1.20), "metal", bevel=0.0, smooth=False)
        b.box((0, -1.60, 0.96), (1.60, 3.80, 0.06), "net", bevel=0.0, smooth=False)
    # The ram that lifts the pod, and the cables to the deck.
    for s in (-1, 1):
        b.tube([(s * 0.55, 1.60, 1.50), (s * 0.55, 1.85, 1.72)], 0.07, "metal", seg=6)
    b.tube([(0.9, 1.10, 1.40), (0.9, 1.60, 1.45)], 0.04, "cable", seg=5)


def outriggers(b):
    """Stabiliser legs standing on the ground at the rear corners."""
    for s in (-1, 1):
        bone(b, (s * 1.20, 3.30, 1.30), (s * 1.70, 3.30, 0.30), 0.24, 0.24, 0.20, 0.20, "dark", bevel=0.03)
        b.cylinder((s * 1.70, 3.30, 0.12), 0.26, 0.14, "metal", axis="Z", seg=10)
        b.cylinder((s * 1.70, 3.30, 0.21), 0.16, 0.06, "glow", axis="Z", seg=10)
        b.tube([(s * 1.20, 3.30, 1.30), (s * 1.46, 3.30, 0.72)], 0.05, "metal", seg=6)


def build(b):
    chassis(b)
    cab(b)
    deck(b)
    pod(b)
    outriggers(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.launcher", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=0.9, max_edge=1.6)


run(main)
