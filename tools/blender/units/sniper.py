"""狙击手 (docs/05 M3 单位): the sniper, 2.0 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/sniper.py -- [out.glb]

A marksman of the player's faction: a slim exo-frame under a hide cloak wrapped round the shoulders,
with a single-eye optic set into the side of the hood instead of a visor band. The weapon is a
magnetic rail rifle a little under two metres long - two rail bars, four coil rings and a lit emitter
at the muzzle - carried low, pointed forward along -Y and swung a little off the line of the body so
the muzzle clears the outline.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin
sits on the ground under the centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import random
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect  # noqa: E402
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/sniper.glb")
SEED = 3402
RADIUS = 0.7
HEIGHT = 2.0

# The rail rifle: a butt at the shoulder and a muzzle 1.9 m down the line, tilted a little down.
BUTT = Vector((-0.19, 0.20, 1.62))
MUZZLE = Vector((-0.19, -1.68, 1.40))
# The rifle is carried off the line of the body, so the muzzle clears the outline.
YAW = -18.0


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


def rifle_frame():
    """The rifle in world space: the butt, the muzzle and the length along the barrel."""
    muzzle = BUTT + rot("Z", YAW) @ (MUZZLE - BUTT)
    return BUTT, muzzle, (muzzle - BUTT).length


def at(t, lift=0.0, out=0.0):
    """A point t metres along the rifle, lifted up and pushed out to the side of it."""
    butt, muzzle, length = rifle_frame()
    d = (muzzle - butt).normalized()
    side = d.cross(Vector((0, 0, 1))).normalized()
    up = side.cross(d).normalized()
    p = butt + d * min(t, length)
    return p + up * lift + side * out


def boot(b, s):
    """A light boot: sole, toe cap and a slim ankle."""
    x = s * 0.16
    b.box((x, -0.03, 0.03), (0.18, 0.38, 0.06), "dark", bevel=0.0, smooth=False)
    b.hull([(x - 0.09, -0.20, 0.06), (x + 0.09, -0.20, 0.06), (x - 0.09, -0.04, 0.06), (x + 0.09, -0.04, 0.06),
            (x - 0.07, -0.18, 0.20), (x + 0.07, -0.18, 0.20), (x - 0.07, 0.02, 0.17), (x + 0.07, 0.02, 0.17)],
           "paint2", bevel=0.0)
    b.cylinder((x, 0.0, 0.24), 0.085, 0.16, "metal", axis="X", seg=6)
    b.cylinder((x + s * 0.09, 0.0, 0.24), 0.045, 0.04, "glow", axis="X", seg=6)


def leg(b, s):
    """One leg of the light frame: a slim shin, a knee drum and a thin thigh."""
    x = s * 0.16
    boot(b, s)
    bone(b, (x, 0.01, 0.26), (s * 0.17, -0.02, 0.80), 0.19, 0.21, 0.22, 0.24, "cloth", bevel=0.02)
    b.cylinder((s * 0.17, -0.01, 0.83), 0.095, 0.20, "metal", axis="X", seg=6)
    b.cylinder((s * 0.28, -0.01, 0.83), 0.05, 0.04, "glow", axis="X", seg=6)
    bone(b, (s * 0.17, -0.01, 0.86), (s * 0.16, 0.0, 1.24), 0.24, 0.26, 0.26, 0.28, "cloth", bevel=0.02)
    # The frame rail that carries the leg, and a small knee plate.
    b.tube([(s * 0.24, 0.02, 0.30), (s * 0.25, -0.04, 0.80)], 0.035, "metal", seg=6)
    plate_at(b, (s * 0.17, -0.14, 0.60), (0, -1, 0), rect(0.16, 0.34, c=0.04), 0.04, "paint", ch=0.02)


def hips(b):
    """A narrow pelvis with a light ammunition band."""
    bone(b, (0, 0.0, 1.20), (0, 0.0, 1.38), 0.38, 0.28, 0.42, 0.30, "cloth", bevel=0.02)
    b.box((0, 0.0, 1.36), (0.44, 0.32, 0.07), "metal", bevel=0.0, smooth=False)
    b.box((0, -0.17, 1.33), (0.34, 0.04, 0.04), "glow", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 0.20, 0.06, 1.22), (0.10, 0.16, 0.14), "paint2", bevel=0.0, smooth=False)


def torso(b):
    """A slim chest under the cloak straps, with a light pack on the spine."""
    bone(b, (0, 0.0, 1.34), (0, -0.01, 1.54), 0.36, 0.24, 0.44, 0.28, "cloth", bevel=0.02)
    bone(b, (0, -0.01, 1.54), (0, -0.02, 1.72), 0.44, 0.28, 0.38, 0.24, "cloth", bevel=0.02)
    # A narrow chest plate and the strap that crosses it.
    plate_at(b, (0, -0.17, 1.56), (0, -1, 0), rect(0.30, 0.30, c=0.05), 0.05, "paint", ch=0.02)
    b.box((0, -0.19, 1.62), (0.14, 0.03, 0.025), "visor", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 0.11, 0.0, 1.70), (0.07, 0.28, 0.04), "paint2", bevel=0.0, smooth=False)
        b.box((s * 0.11, 0.12, 1.54), (0.07, 0.05, 0.22), "paint2", bevel=0.0, smooth=False)
    # The pack: a thin slab with a couple of cells.
    b.box((0, 0.22, 1.56), (0.26, 0.13, 0.34), "paint2", bevel=0.03, seg=1)
    for i in range(2):
        b.cylinder((0, 0.24, 1.44 + i * 0.12), 0.05, 0.16, "metal", axis="Z", seg=8)
    b.box((0, 0.29, 1.70), (0.14, 0.03, 0.04), "glow", bevel=0.0, smooth=False)
    b.cylinder((0, 0.0, 1.73), 0.08, 0.08, "dark", axis="Z", seg=8)


def arm(b, s, elbow, hand):
    """One arm: a small shoulder drum, a thin upper arm, a forearm and a glove."""
    b.cylinder((s * 0.26, 0.0, 1.66), 0.085, 0.18, "metal", axis="X", seg=6)
    bone(b, (s * 0.26, 0.0, 1.66), elbow, 0.15, 0.16, 0.13, 0.14, "cloth", bevel=0.02)
    b.cylinder(elbow, 0.075, 0.16, "metal", axis="X", seg=6)
    bone(b, elbow, hand, 0.14, 0.15, 0.11, 0.12, "cloth", bevel=0.0)
    b.box(hand, (0.11, 0.12, 0.12), "dark", bevel=0.0, smooth=False)


def cloak(b):
    """A hide cloak wrapped round the shoulders: hanging panels with an uneven hem."""
    rng = random.Random(SEED)
    # The panels hang at an angle round the body, so the cloak wraps instead of hanging flat.
    for ang, z0, half, cells in ((0.0, 0.58, 0.16, 4), (48.0, 0.66, 0.15, 3), (82.0, 0.80, 0.11, 3),
                                 (-48.0, 0.64, 0.15, 3), (-82.0, 0.78, 0.11, 3)):
        with b.xf(rot("Z", ang) @ tr(0, 0.27, 0)):
            b.quilt(-half, half, z0, 1.68, 0.0, 0.05, 2, cells, "cloth", rng)
    # Three points of the hem hang lower at the back.
    for x, z in ((-0.13, 0.44), (0.0, 0.36), (0.12, 0.46)):
        b.hull([(x - 0.06, 0.24, z + 0.26), (x + 0.06, 0.24, z + 0.26), (x - 0.06, 0.30, z + 0.26), (x + 0.06, 0.30, z + 0.26),
                (x - 0.03, 0.26, z - 0.04), (x + 0.03, 0.26, z - 0.04), (x + 0.03, 0.30, z - 0.04), (x - 0.03, 0.30, z - 0.04)],
               "cloth", bevel=0.0)
    # The collar band that holds the cloak up, and the fold over the shoulders.
    b.box((0, 0.10, 1.70), (0.46, 0.26, 0.06), "paint2", bevel=0.0, smooth=False)
    b.box((0, -0.04, 1.72), (0.40, 0.04, 0.03), "glow", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.hull([(s * 0.08, -0.14, 1.72), (s * 0.28, -0.10, 1.70), (s * 0.08, 0.16, 1.72), (s * 0.28, 0.14, 1.70),
                (s * 0.10, -0.12, 1.62), (s * 0.26, -0.08, 1.60), (s * 0.10, 0.14, 1.62), (s * 0.26, 0.12, 1.60)],
               "cloth", bevel=0.0)
    # The strap that holds the cloak across the chest, with its buckle.
    b.box((0, -0.16, 1.34), (0.40, 0.05, 0.06), "paint2", bevel=0.0, smooth=False)
    b.box((0.10, -0.19, 1.34), (0.08, 0.04, 0.09), "metal", bevel=0.0, smooth=False)


def head(b):
    """A hooded head with one optic on the side instead of a visor band."""
    b.hull([(-0.13, -0.14, 1.72), (0.13, -0.14, 1.72), (-0.13, 0.14, 1.72), (0.13, 0.14, 1.72),
            (-0.11, -0.12, 1.90), (0.11, -0.12, 1.90), (-0.11, 0.12, 1.90), (0.11, 0.12, 1.90)],
           "paint", bevel=0.03)
    # The hood over the crown.
    b.hull([(-0.15, -0.16, 1.76), (0.15, -0.16, 1.76), (-0.15, 0.16, 1.76), (0.15, 0.16, 1.76),
            (-0.13, -0.14, 1.98), (0.13, -0.14, 1.98), (-0.13, 0.14, 1.98), (0.13, 0.14, 1.98)],
           "cloth", bevel=0.03)
    # The single optic: one lens on the right of the face.
    b.cylinder((0.07, -0.15, 1.84), 0.055, 0.10, "metal", axis="Y", seg=10)
    b.cylinder((0.07, -0.21, 1.84), 0.04, 0.03, "visor", axis="Y", seg=10)
    # The breather and the ear pod.
    b.box((-0.04, -0.16, 1.76), (0.10, 0.06, 0.08), "paint2", bevel=0.0, smooth=False)
    b.cylinder((0.14, 0.02, 1.82), 0.045, 0.06, "metal", axis="X", seg=8)
    b.cylinder((0.17, 0.02, 1.82), 0.03, 0.03, "lamp", axis="X", seg=8)


def rail_rifle(b):
    """The magnetic rail rifle: a butt, a receiver, two rail bars and a lit emitter."""
    butt, muzzle, length = rifle_frame()
    d = (muzzle - butt).normalized()
    # The butt plate and the cheek rest.
    b.hull([at(-0.02, -0.06, -0.05), at(-0.02, -0.06, 0.05), at(-0.02, 0.10, -0.05), at(-0.02, 0.10, 0.05),
            at(0.16, -0.06, -0.05), at(0.16, -0.06, 0.05), at(0.16, 0.10, -0.05), at(0.16, 0.10, 0.05)],
           "paint2", bevel=0.02)
    # The receiver: a long box with a lit rail line on its side.
    b.hull([at(0.16, -0.05, -0.06), at(0.16, -0.05, 0.06), at(0.16, 0.11, -0.06), at(0.16, 0.11, 0.06),
            at(0.62, -0.04, -0.05), at(0.62, -0.04, 0.05), at(0.62, 0.09, -0.05), at(0.62, 0.09, 0.05)],
           "dark", bevel=0.02)
    b.tube([at(0.22, -0.055, 0.055), at(0.58, -0.055, 0.055)], 0.012, "visor", seg=6)
    # The grip the right hand holds and the trigger guard.
    b.hull([at(0.30, -0.16, -0.03), at(0.30, -0.16, 0.03), at(0.30, -0.05, -0.03), at(0.30, -0.05, 0.03),
            at(0.40, -0.19, -0.03), at(0.40, -0.19, 0.03), at(0.40, -0.06, -0.03), at(0.40, -0.06, 0.03)],
           "dark", bevel=0.0)
    b.tube([at(0.34, -0.07, 0.0), at(0.34, -0.13, 0.0), at(0.44, -0.13, 0.0), at(0.44, -0.07, 0.0)], 0.012, "metal", seg=5)
    # The scope on top of the receiver, with a lit front lens.
    b.tube([at(0.30, 0.14, 0.0), at(0.56, 0.15, 0.0)], 0.035, "metal", seg=8)
    b.tube([at(0.58, 0.15, 0.0), at(0.64, 0.15, 0.0)], 0.042, "visor", seg=8)
    b.tube([at(0.34, 0.10, 0.0), at(0.34, 0.14, 0.0)], 0.02, "metal", seg=5)
    # Two rail bars running out to the muzzle, with four coil rings between them.
    for o in (-0.055, 0.055):
        b.tube([at(0.60, 0.03, o), at(length - 0.10, 0.03, o)], 0.018, "metal", seg=6)
    for i in range(4):
        t = 0.80 + i * 0.22
        b.tube([at(t, 0.03, -0.075), at(t, 0.03, 0.075)], 0.026, "paint2", seg=8)
    # The emitter at the muzzle.
    b.tube([at(length - 0.12, 0.03, 0.0), at(length - 0.02, 0.03, 0.0)], 0.07, "dark", seg=10)
    b.tube([at(length - 0.04, 0.03, 0.0), at(length, 0.03, 0.0)], 0.045, "glow", seg=10)
    # The folded bipod under the fore-end.
    for s in (-1, 1):
        b.tube([at(1.05, 0.0, s * 0.05), at(1.16, -0.22, s * 0.12)], 0.018, "metal", seg=5)


def build(b):
    for s in (-1, 1):
        leg(b, s)
    hips(b)
    torso(b)
    # The right hand holds the grip and the left one supports the fore-end.
    grip = at(0.35, -0.11, 0.0)
    fore = at(1.02, -0.03, 0.0)
    arm(b, -1, (-0.26, -0.06, 1.46), tuple(grip))
    arm(b, 1, (0.26, -0.10, 1.46), tuple(fore))
    cloak(b)
    rail_rifle(b)
    head(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.sniper", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=0.8, max_edge=1.4)


run(main)
