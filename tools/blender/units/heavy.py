"""重装兵 (docs/05 M3 单位): the heavy trooper, 2.6 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/heavy.py -- [out.glb]

A breacher of the player's faction: a wide exo-frame under a deep layered breastplate, three-lame
pauldrons that reach past the elbow, and a sealed helmet with a single narrow visor slit. The left arm
carries a tall slab shield with a lit strip down its face; the right one holds a short fat breaching
gun. Everything on it is thicker than the light exo trooper: the chest is nearly twice as wide and the
shoulders sit lower and further out.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin
sits on the ground under the centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect, shield  # noqa: E402
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/heavy.glb")
SEED = 3401
RADIUS = 1.8
HEIGHT = 2.6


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


def boot(b, s):
    """A wide boot: sole, armoured toe cap, ankle drum and a lit cuff."""
    x = s * 0.26
    b.box((x, -0.04, 0.045), (0.34, 0.56, 0.09), "dark", bevel=0.0, smooth=False)
    b.hull([(x - 0.17, -0.30, 0.09), (x + 0.17, -0.30, 0.09), (x - 0.17, -0.08, 0.09), (x + 0.17, -0.08, 0.09),
            (x - 0.14, -0.28, 0.27), (x + 0.14, -0.28, 0.27), (x - 0.14, -0.02, 0.22), (x + 0.14, -0.02, 0.22)],
           "paint2", bevel=0.0)
    b.cylinder((x, 0.02, 0.30), 0.14, 0.28, "metal", axis="X", seg=8)
    b.cylinder((x + s * 0.15, 0.02, 0.30), 0.07, 0.05, "glow", axis="X", seg=8)


def leg(b, s):
    """One leg: a fat exo shin, a heavy knee drum and a plated thigh."""
    x = s * 0.26
    boot(b, s)
    bone(b, (x, 0.02, 0.32), (s * 0.29, -0.02, 0.92), 0.34, 0.38, 0.40, 0.44, "dark", bevel=0.03)
    plate_at(b, (s * 0.29, -0.24, 0.62), (0, -1, 0), rect(0.32, 0.50, c=0.06), 0.07, "paint", ch=0.03)
    b.cylinder((s * 0.29, -0.01, 0.95), 0.15, 0.36, "metal", axis="X", seg=8)
    b.cylinder((s * 0.48, -0.01, 0.95), 0.08, 0.06, "glow", axis="X", seg=8)
    bone(b, (s * 0.29, -0.02, 0.99), (s * 0.26, 0.0, 1.44), 0.42, 0.46, 0.48, 0.52, "dark", bevel=0.03)
    plate_at(b, (s * 0.26, -0.27, 1.20), (0, -1, 0), shield(0.42, 0.34, 0.44, 0.05, 0.0), 0.07, "paint", ch=0.03)
    b.tube([(s * 0.44, -0.16, 0.38), (s * 0.46, -0.21, 0.88)], 0.05, "metal", seg=6)


def hips(b):
    """A wide pelvis under a heavy belt."""
    bone(b, (0, 0.0, 1.40), (0, 0.0, 1.68), 0.62, 0.46, 0.72, 0.52, "dark", bevel=0.04)
    b.box((0, 0.0, 1.66), (0.76, 0.50, 0.12), "metal", bevel=0.0, smooth=False)
    plate_at(b, (0, -0.27, 1.52), (0, -1, 0), rect(0.60, 0.30, c=0.05), 0.07, "paint", ch=0.03)
    b.box((0, -0.29, 1.63), (0.52, 0.05, 0.05), "glow", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 0.39, 0.06, 1.44), (0.16, 0.26, 0.24), "paint2", bevel=0.0, smooth=False)


def torso(b):
    """A deep chest: a layered breastplate, a back plate and a heavy power pack."""
    bone(b, (0, 0.0, 1.62), (0, -0.01, 1.92), 0.72, 0.52, 0.94, 0.64, "dark", bevel=0.04)
    bone(b, (0, -0.01, 1.92), (0, -0.02, 2.14), 0.94, 0.64, 0.82, 0.56, "dark", bevel=0.04)
    # The breastplate: a deep slab in two courses, so the front reads as panels and not one wall.
    plate_at(b, (0, -0.31, 1.80), (0, -1, 0), rect(0.88, 0.46, c=0.08), 0.10, "paint", ch=0.04, inset=0.10, mat2="paint2")
    plate_at(b, (0, -0.28, 2.04), (0, -1, 0), rect(0.72, 0.24, c=0.05), 0.09, "paint", ch=0.03)
    # The energy seams down the flanks of the chest.
    for s in (-1, 1):
        b.box((s * 0.40, -0.22, 1.88), (0.05, 0.08, 0.30), "glow", bevel=0.0, smooth=False)
    # The back plate and the power pack with its radiator.
    plate_at(b, (0, 0.33, 1.88), (0, 1, 0), rect(0.82, 0.60, c=0.07), 0.09, "paint2", ch=0.03)
    b.box((0, 0.44, 1.86), (0.44, 0.22, 0.54), "dark", bevel=0.04, seg=1)
    for i in range(4):
        b.box((0, 0.56, 1.66 + i * 0.12), (0.36, 0.07, 0.04), "metal", bevel=0.0, smooth=False)
    b.box((0, 0.34, 2.06), (0.24, 0.04, 0.06), "glow", bevel=0.0, smooth=False)
    # The dorsal fin keeps the pack from reading as a plain box.
    b.hull([(-0.04, 0.34, 2.10), (0.04, 0.34, 2.10), (-0.04, 0.52, 2.10), (0.04, 0.52, 2.10),
            (-0.03, 0.38, 2.36), (0.03, 0.38, 2.36), (0.03, 0.48, 2.36), (-0.03, 0.48, 2.36)],
           "dark", bevel=0.0)
    b.tube([(0.20, 0.50, 2.06), (0.27, 0.36, 1.98), (0.29, 0.18, 1.96)], 0.03, "cable", seg=5)
    # Collar and neck.
    b.cylinder((0, 0.02, 2.15), 0.17, 0.12, "dark", axis="Z", seg=10)
    b.cylinder((0, 0.02, 2.21), 0.11, 0.10, "glow", axis="Z", seg=8)


def pauldron(b, s):
    """A heavy pauldron: a yoke, a faceted shell with a hard top ridge and a lower lame."""
    b.tube([(s * 0.28, 0.0, 2.08), (s * 0.58, 0.0, 2.00)], 0.11, "dark", seg=6)
    # The shell: a flat outer face with the front and back corners cut away.
    b.hull([(s * 0.32, -0.28, 2.30), (s * 0.72, -0.28, 2.22), (s * 0.72, 0.28, 2.22), (s * 0.32, 0.28, 2.30),
            (s * 0.88, -0.14, 2.12), (s * 0.88, 0.14, 2.12), (s * 0.88, -0.14, 1.96), (s * 0.88, 0.14, 1.96),
            (s * 0.40, -0.32, 1.98), (s * 0.40, 0.32, 1.98)],
           "paint", bevel=0.05)
    # The ridge along the top edge of the shell.
    b.hull([(s * 0.34, -0.05, 2.30), (s * 0.34, 0.05, 2.30), (s * 0.74, -0.05, 2.22), (s * 0.74, 0.05, 2.22),
            (s * 0.36, -0.04, 2.38), (s * 0.36, 0.04, 2.38), (s * 0.70, -0.04, 2.30), (s * 0.70, 0.04, 2.30)],
           "paint2", bevel=0.0)
    # The lower lame, a slab that flares out over the arm.
    b.hull([(s * 0.44, -0.30, 1.98), (s * 0.86, -0.26, 1.86), (s * 0.86, 0.26, 1.86), (s * 0.44, 0.30, 1.98),
            (s * 0.48, -0.28, 1.78), (s * 0.84, -0.24, 1.70), (s * 0.84, 0.24, 1.70), (s * 0.48, 0.28, 1.78)],
           "paint2", bevel=0.03)
    # The lit seam along the top of the shell and a warning stripe at the front.
    b.box((s * 0.54, -0.30, 2.06), (0.42, 0.05, 0.04), "glow", bevel=0.0, smooth=False)
    b.box((s * 0.82, -0.26, 1.94), (0.10, 0.06, 0.30), "hazard", bevel=0.0, smooth=False)


def arm(b, s, elbow, hand):
    """One arm: a shoulder drum, an upper arm, an elbow drum, a forearm and a glove."""
    b.cylinder((s * 0.58, 0.0, 2.00), 0.15, 0.30, "metal", axis="X", seg=8)
    b.cylinder((s * 0.74, 0.0, 2.00), 0.08, 0.06, "glow", axis="X", seg=8)
    bone(b, (s * 0.58, 0.0, 2.00), elbow, 0.28, 0.30, 0.24, 0.26, "dark", bevel=0.03)
    b.cylinder(elbow, 0.13, 0.26, "metal", axis="X", seg=8)
    b.cylinder((elbow[0] + s * 0.14, elbow[1], elbow[2]), 0.07, 0.05, "glow", axis="X", seg=8)
    bone(b, elbow, hand, 0.25, 0.27, 0.20, 0.22, "dark", bevel=0.02)
    b.box(hand, (0.16, 0.17, 0.16), "dark", bevel=0.0, smooth=False)


def shield_arm(b):
    """The slab shield on the left arm, tapered and set clear of the chest."""
    with b.xf(tr(0.62, -0.44, 0.0) @ rot("Z", -16)):
        # The slab: wider at the top, narrower at the bottom.
        pts = []
        for yy in (0.06, 0.20):
            pts += [(-0.22, yy, 0.72), (0.22, yy, 0.72), (0.30, yy, 2.12), (0.16, yy, 2.30),
                    (-0.16, yy, 2.30), (-0.30, yy, 2.12)]
        b.hull(pts, "paint", bevel=0.04)
        # The metal face plate over it.
        pts = []
        for yy in (-0.02, 0.06):
            pts += [(-0.25, yy, 0.76), (0.25, yy, 0.76), (0.33, yy, 2.10), (0.18, yy, 2.26),
                    (-0.18, yy, 2.26), (-0.33, yy, 2.10)]
        b.hull(pts, "metal", bevel=0.02)
        # The visor strip, broken into three short bars so it reads as a lit seam.
        for i in range(3):
            b.box((0, -0.05, 1.00 + i * 0.44), (0.11, 0.04, 0.30), "visor", bevel=0.0, smooth=False)
        # Ribs across the face and the grip bar behind.
        for i in range(4):
            b.box((0, -0.04, 0.86 + i * 0.42), (0.56, 0.03, 0.05), "paint2", bevel=0.0, smooth=False)
        b.box((0, 0.26, 1.24), (0.12, 0.22, 0.12), "dark", bevel=0.0, smooth=False)
        b.box((0, 0.24, 1.84), (0.34, 0.16, 0.08), "dark", bevel=0.0, smooth=False)


def breacher(b):
    """The short fat breaching gun in the right hand, muzzle forward and a little down."""
    b.box((-0.52, -0.42, 1.38), (0.26, 0.40, 0.30), "dark", bevel=0.04, seg=1)
    b.tube([(-0.52, -0.58, 1.40), (-0.52, -1.14, 1.30)], 0.095, "metal", seg=12)
    # The muzzle brake: a heavy collar with four slots cut around it.
    b.cylinder((-0.52, -1.24, 1.29), 0.145, 0.26, "paint2", axis="Y", seg=12)
    for i in range(4):
        b.box((-0.52, -1.24, 1.29), (0.30, 0.07, 0.035), "dark", bevel=0.0, smooth=False)
    b.cylinder((-0.52, -1.38, 1.29), 0.09, 0.05, "glow", axis="Y", seg=10)
    # The brace over the barrel, the drum magazine under it and the lit indicator.
    b.tube([(-0.52, -0.60, 1.56), (-0.52, -1.02, 1.50)], 0.035, "metal", seg=6)
    b.cylinder((-0.52, -0.38, 1.18), 0.16, 0.24, "paint2", axis="X", seg=12)
    b.box((-0.52, -0.40, 1.54), (0.10, 0.18, 0.03), "glow", bevel=0.0, smooth=False)


def head(b):
    """A sealed helmet: a solid faceplate with a narrow visor slit and a filter canister."""
    b.hull([(-0.26, -0.27, 2.16), (0.26, -0.27, 2.16), (-0.26, 0.25, 2.16), (0.26, 0.25, 2.16),
            (-0.23, -0.24, 2.46), (0.23, -0.24, 2.46), (-0.23, 0.22, 2.46), (0.23, 0.22, 2.46),
            (-0.12, -0.15, 2.56), (0.12, -0.15, 2.56), (-0.12, 0.14, 2.56), (0.12, 0.14, 2.56)],
           "paint", bevel=0.04)
    # The faceplate seals the front of the shell.
    b.box((0, -0.27, 2.36), (0.40, 0.08, 0.26), "paint2", bevel=0.0, smooth=False)
    # The visor slit: one narrow bar, not a band.
    b.box((0, -0.31, 2.41), (0.30, 0.04, 0.055), "visor", bevel=0.0, smooth=False)
    b.box((0, -0.29, 2.50), (0.44, 0.08, 0.05), "metal", bevel=0.0, smooth=False)
    b.box((0, -0.21, 2.24), (0.30, 0.18, 0.10), "dark", bevel=0.0, smooth=False)
    # The filter canister on one cheek and the comms box on the other.
    b.cylinder((0.20, -0.16, 2.31), 0.07, 0.14, "metal", axis="X", seg=8)
    b.cylinder((0.27, -0.16, 2.31), 0.05, 0.05, "lamp", axis="X", seg=8)
    b.box((-0.24, 0.02, 2.38), (0.10, 0.20, 0.16), "paint2", bevel=0.0, smooth=False)
    b.box((0, 0.26, 2.34), (0.22, 0.08, 0.14), "paint2", bevel=0.0, smooth=False)


def build(b):
    for s in (-1, 1):
        leg(b, s)
    hips(b)
    torso(b)
    for s in (-1, 1):
        pauldron(b, s)
    # The left arm carries the shield forward; the right one holds the breaching gun.
    arm(b, 1, (0.68, -0.24, 1.66), (0.60, -0.42, 1.36))
    arm(b, -1, (-0.62, -0.16, 1.70), (-0.52, -0.36, 1.40))
    shield_arm(b)
    breacher(b)
    head(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.heavy", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=0.9, max_edge=1.6)


run(main)
