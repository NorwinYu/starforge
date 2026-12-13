"""驾驶员 (docs/05 M2 第一批单位): the player's own body on foot, 1.9 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/pilot.py -- [out.glb]

The commander of the faction when the machine is left behind: a person in a hard flight suit of angular
armour blocks over a padded underlayer, with a lit visor band where the face would be, a reactor pack on
the spine and boots built like shock absorbers. No face, no exo-frame - the machine is what carries the
weight. A sidearm is held in the right hand, muzzle forward, the left arm hanging.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin
sits on the ground under the centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect  # noqa: E402
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/pilot.glb")
SEED = 2205
RADIUS = 0.6
HEIGHT = 1.9


def bone(b, a, c, w0, d0, w1, d1, mat="cloth", ch=0.0, bevel=0.03, up=(0, 0, 1)):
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


def boot(b, s):
    """A hard boot: sole, armoured toe, ankle block and a lit cuff."""
    x = s * 0.16
    b.box((x, -0.03, 0.025), (0.13, 0.30, 0.05), "dark", bevel=0.0, smooth=False)
    # The boot itself: a wedge that tapers toward the toe.
    b.hull([(x - 0.075, -0.16, 0.05), (x + 0.075, -0.16, 0.05), (x - 0.075, 0.12, 0.05), (x + 0.075, 0.12, 0.05),
            (x - 0.065, -0.13, 0.22), (x + 0.065, -0.13, 0.22), (x - 0.065, 0.10, 0.22), (x + 0.065, 0.10, 0.22)],
           "dark", bevel=0.0)
    # The toe cap and the cuff light.
    b.hull([(x - 0.07, -0.16, 0.05), (x + 0.07, -0.16, 0.05), (x - 0.07, -0.02, 0.05), (x + 0.07, -0.02, 0.05),
            (x - 0.06, -0.15, 0.13), (x + 0.06, -0.15, 0.13), (x - 0.06, -0.04, 0.13), (x + 0.06, -0.04, 0.13)],
           "paint2", bevel=0.0)
    b.cylinder((x, 0.0, 0.30), 0.085, 0.14, "dark", axis="X", seg=5)
    b.box((x, -0.12, 0.34), (0.07, 0.04, 0.02), "glow", bevel=0.0, smooth=False)


def leg(b, s):
    """One leg: the padded suit under hard knee and shin armour."""
    x = s * 0.16
    boot(b, s)
    bone(b, (x, 0.01, 0.31), (s * 0.16, -0.02, 0.72), 0.17, 0.20, 0.20, 0.22, "cloth", bevel=0.02)
    # The knee block, over the joint.
    b.hull([(x - 0.10, -0.10, 0.63), (x + 0.10, -0.10, 0.63), (x - 0.10, 0.10, 0.63), (x + 0.10, 0.10, 0.63),
            (x - 0.09, -0.09, 0.82), (x + 0.09, -0.09, 0.82), (x - 0.09, 0.09, 0.82), (x + 0.09, 0.09, 0.82)],
           "paint", bevel=0.0)
    b.box((x, -0.11, 0.72), (0.09, 0.04, 0.03), "glow", bevel=0.0, smooth=False)
    bone(b, (s * 0.16, -0.01, 0.76), (s * 0.15, 0.0, 1.08), 0.23, 0.25, 0.25, 0.26, "cloth", bevel=0.02)
    # The shin plate: a hard shell over the front of the leg.
    plate_at(b, (s * 0.16, -0.13, 0.93), (0, -1, 0), rect(0.17, 0.26, c=0.04), 0.04, "paint", ch=0.015)
    # A strap round the thigh, the way a flight suit carries its harness.
    b.box((s * 0.15, 0.0, 0.92), (0.27, 0.27, 0.05), "dark", bevel=0.0, smooth=False)
    b.box((s * 0.15, -0.14, 0.92), (0.10, 0.03, 0.02), "glow", bevel=0.0, smooth=False)


def torso(b):
    """The flight suit under a hard chest block, and the reactor pack on the spine."""
    bone(b, (0, 0.0, 1.04), (0, 0.0, 1.16), 0.34, 0.24, 0.40, 0.27, "cloth", bevel=0.02)
    b.box((0, 0.0, 1.13), (0.42, 0.29, 0.07), "dark", bevel=0.0, smooth=False)
    bone(b, (0, 0.0, 1.14), (0, -0.01, 1.48), 0.40, 0.27, 0.52, 0.30, "cloth", bevel=0.03)
    # The chest block: a faceted plate with a lit core in the middle.
    b.hull([(-0.24, -0.20, 1.18), (0.24, -0.20, 1.18), (-0.24, -0.20, 1.46), (0.24, -0.20, 1.46),
            (-0.17, -0.10, 1.44), (0.17, -0.10, 1.44), (-0.17, -0.10, 1.22), (0.17, -0.10, 1.22)],
           "paint", bevel=0.03)
    b.box((0, -0.21, 1.28), (0.15, 0.04, 0.035), "glow", bevel=0.0, smooth=False)
    b.box((0, -0.21, 1.37), (0.24, 0.04, 0.03), "metal", bevel=0.0, smooth=False)
    # The harness straps over the shoulders.
    for s in (-1, 1):
        b.box((s * 0.14, 0.0, 1.47), (0.08, 0.32, 0.05), "paint", bevel=0.0, smooth=False)
        b.box((s * 0.14, 0.15, 1.33), (0.08, 0.05, 0.28), "paint", bevel=0.0, smooth=False)
        # The shoulder pad: a chamfered wedge that breaks the flat side of the suit.
        b.hull([(s * 0.16, -0.14, 1.50), (s * 0.40, -0.11, 1.46), (s * 0.40, 0.11, 1.46), (s * 0.16, 0.14, 1.50),
                (s * 0.19, -0.10, 1.34), (s * 0.37, -0.08, 1.33), (s * 0.37, 0.08, 1.33), (s * 0.19, 0.10, 1.34)],
               "paint2", bevel=0.02)
    # Collar, folded up against the neck.
    b.box((0, 0.0, 1.50), (0.30, 0.26, 0.06), "dark", bevel=0.0, smooth=False)
    # The reactor pack: a wedge on the spine, with fins and a warm indicator.
    b.hull([(-0.15, 0.12, 1.14), (0.15, 0.12, 1.14), (-0.15, 0.28, 1.14), (0.15, 0.28, 1.14),
            (-0.12, 0.14, 1.50), (0.12, 0.14, 1.50), (-0.12, 0.24, 1.50), (0.12, 0.24, 1.50)],
           "dark", bevel=0.02)
    for i in range(3):
        b.box((0, 0.20, 1.24 + i * 0.08), (0.30, 0.10, 0.03), "metal", bevel=0.0, smooth=False)
    b.box((0, 0.27, 1.44), (0.16, 0.04, 0.05), "glow", bevel=0.0, smooth=False)
    b.tube([(0.10, 0.24, 1.48), (0.16, 0.16, 1.44)], 0.02, "cable", seg=5)
    # Neck.
    b.cylinder((0, 0.0, 1.55), 0.085, 0.09, "dark", axis="Z", seg=8)


def arm(b, s, elbow, hand):
    """One arm of the suit, with a hard gauntlet over the forearm."""
    bone(b, (s * 0.27, 0.0, 1.42), elbow, 0.15, 0.17, 0.13, 0.15, "cloth", bevel=0.02)
    b.cylinder(elbow, 0.075, 0.12, "cloth", axis="X", seg=5)
    b.cylinder((elbow[0] + s * 0.07, elbow[1], elbow[2]), 0.042, 0.04, "glow", axis="X", seg=6)
    bone(b, elbow, hand, 0.13, 0.15, 0.11, 0.12, "cloth", bevel=0.0)
    b.box(hand, (0.09, 0.09, 0.11), "dark", bevel=0.0, smooth=False)


def sidearm(b):
    """A compact sidearm in the right hand, muzzle forward."""
    b.box((-0.32, -0.19, 1.03), (0.05, 0.17, 0.08), "metal", bevel=0.0, smooth=False)
    b.box((-0.32, -0.28, 1.03), (0.04, 0.04, 0.05), "dark", bevel=0.0, smooth=False)
    bone(b, (-0.32, -0.16, 1.00), (-0.31, -0.13, 0.88), 0.05, 0.09, 0.05, 0.09, "dark", bevel=0.0)
    b.box((-0.32, -0.26, 1.00), (0.02, 0.05, 0.02), "dark", bevel=0.0, smooth=False)
    # The charge indicator on the slide.
    b.box((-0.35, -0.22, 1.08), (0.03, 0.08, 0.02), "glow", bevel=0.0, smooth=False)
    # The empty holster on the thigh.
    b.box((-0.16, -0.10, 1.00), (0.07, 0.09, 0.18), "dark", bevel=0.0, smooth=False)


def head(b):
    """Flight helmet: a faceted shell with a wide lit visor and a crest along the top."""
    # The jaw block.
    b.hull([(-0.115, -0.11, 1.59), (0.115, -0.11, 1.59), (-0.115, 0.12, 1.59), (0.115, 0.12, 1.59),
            (-0.105, -0.10, 1.68), (0.105, -0.10, 1.68), (-0.105, 0.11, 1.68), (0.105, 0.11, 1.68)],
           "paint", bevel=0.02)
    # The crown: a chamfered dome, wider at the brow than at the top.
    b.hull([(-0.125, -0.145, 1.66), (0.125, -0.145, 1.66), (-0.125, 0.135, 1.66), (0.125, 0.135, 1.66),
            (-0.095, -0.105, 1.90), (0.095, -0.105, 1.90), (-0.095, 0.095, 1.90), (0.095, 0.095, 1.90)],
           "paint", bevel=0.03)
    # The visor band across the face, and the brow rail over it.
    b.box((0, -0.135, 1.735), (0.215, 0.06, 0.085), "visor", bevel=0.0, smooth=False)
    b.box((0, -0.15, 1.80), (0.235, 0.05, 0.03), "dark", bevel=0.0, smooth=False)
    # The crest fin along the top of the crown.
    b.hull([(-0.03, -0.08, 1.84), (0.03, -0.08, 1.84), (-0.03, 0.10, 1.84), (0.03, 0.10, 1.84),
            (-0.02, -0.02, 1.90), (0.02, -0.02, 1.90), (0.02, 0.04, 1.90), (-0.02, 0.04, 1.90)],
           "paint2", bevel=0.0)
    # The boom mic and the lamp on the side of the helmet.
    b.tube([(0.10, -0.12, 1.72), (0.12, -0.16, 1.66), (0.07, -0.14, 1.63)], 0.015, "metal", seg=5)
    b.cylinder((0.12, -0.02, 1.82), 0.035, 0.05, "metal", axis="X", seg=6)
    b.cylinder((0.15, -0.02, 1.82), 0.025, 0.03, "lamp", axis="X", seg=6)


def build(b):
    for s in (-1, 1):
        leg(b, s)
    torso(b)
    # Left arm hangs; the right one comes forward with the sidearm.
    arm(b, 1, (0.31, -0.02, 1.18), (0.33, -0.05, 0.95))
    arm(b, -1, (-0.31, -0.06, 1.18), (-0.31, -0.15, 0.97))
    sidearm(b)
    head(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.pilot", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=0.9, max_edge=1.6)


run(main)
