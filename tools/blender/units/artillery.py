"""炮兵车 (docs/05 M3 单位): the artillery carrier, about 9 m long and 3.6 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/artillery.py -- [out.glb]

A self-propelled grenade mortar: a tracked carrier with a long barrel cranked up over the front deck,
a wide armoured gun house in the middle, a narrow crew box behind it and a digging spade dropped at the
back. Shell crates ride on the sponsons over the belts, and the director sits on the crew roof. The
barrel points along -Y.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin
sits on the ground under the centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/artillery.glb")
SEED = 3403
RADIUS = 4.5
HEIGHT = 3.8

BELT_X = 1.65
BELT_LEN = 7.7
BELT_H = 1.30
BELT_W = 0.80
DECK = 1.45

# The barrel: a breech on the trunnion at the back of the gun house and a muzzle 3.7 m forward.
BREECH = Vector((0.0, -0.80, 2.42))
MUZZLE = Vector((0.0, -4.42, 3.30))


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


def belt(b, x):
    """One track belt: an angular loop, road wheels, a glowing drive sprocket and cleats."""
    hw = BELT_W / 2
    y0, y1 = -BELT_LEN / 2, BELT_LEN / 2
    z0, z1 = 0.0, BELT_H
    c0, yc = 0.26, 0.42
    prof = [(y0, z0), (y0 + yc, z0), (y1 - yc, z0), (y1, z0 + c0), (y1, z1 - c0),
            (y1 - c0, z1), (y0 + yc, z1), (y0, z1 - c0)]
    pts = [(x + sx * hw, yy, zz) for sx in (-1, 1) for (yy, zz) in prof]
    b.hull(pts, "dark", bevel=0.05)
    for i in range(5):
        yy = y0 + 1.0 + (BELT_LEN - 2.1) * i / 4
        b.cylinder((x + hw * 0.99, yy, z0 + BELT_H * 0.38), BELT_H * 0.30, 0.12, "metal", axis="X", seg=12)
        b.cylinder((x + hw * 1.06, yy, z0 + BELT_H * 0.38), BELT_H * 0.13, 0.10, "dark", axis="X", seg=8)
    b.cylinder((x + hw * 0.99, y1 - 0.58, z0 + BELT_H * 0.44), BELT_H * 0.37, 0.14, "metal", axis="X", seg=12)
    b.cylinder((x + hw * 1.08, y1 - 0.58, z0 + BELT_H * 0.44), BELT_H * 0.15, 0.10, "glow", axis="X", seg=8)
    # Cleats along the bottom run, proud of the belt but clear of the ground.
    for i in range(9):
        yy = y0 + 0.55 + (BELT_LEN - 1.1) * i / 8
        b.box((x + hw * 1.02, yy, 0.06), (0.07, 0.26, 0.05), "metal", bevel=0.0, smooth=False)


def chassis(b):
    """The frame between the belts, the flat deck and the sponsons that carry the shells."""
    b.hull([(-1.20, -3.55, 0.82), (1.20, -3.55, 0.82), (1.20, 3.55, 0.82), (-1.20, 3.55, 0.82),
            (-1.22, -3.20, DECK), (1.22, -3.20, DECK), (1.22, 3.55, DECK), (-1.22, 3.55, DECK)],
           "dark", bevel=0.05)
    b.box((0, 0.0, DECK + 0.03), (2.44, 7.10, 0.08), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        # The sponson shelf over the belt, carrying the shell crates.
        b.box((s * 1.40, 1.90, 1.36), (0.58, 2.50, 0.16), "paint2", bevel=0.03, seg=1)
        b.box((s * 1.40, 1.90, 1.26), (0.04, 2.30, 0.05), "glow", bevel=0.0, smooth=False)
    # The nose and tail bumpers.
    b.box((0, -3.72, 1.06), (2.36, 0.26, 0.36), "paint2", bevel=0.04, seg=1)
    b.box((0, 3.68, 1.06), (2.36, 0.26, 0.36), "paint2", bevel=0.04, seg=1)
    b.box((0, -3.84, 1.16), (1.20, 0.05, 0.14), "hazard", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.cylinder((s * 0.88, -3.80, 1.30), 0.13, 0.10, "metal", axis="Y", seg=10)
        b.cylinder((s * 0.88, -3.86, 1.30), 0.09, 0.05, "lamp", axis="Y", seg=10)


def gun_house(b):
    """The wide armoured gun house: a raked front, the cradle and the gun sight."""
    b.hull([(-1.02, -3.25, DECK), (1.02, -3.25, DECK), (1.02, 0.30, DECK), (-1.02, 0.30, DECK),
            (-0.86, -2.72, 2.42), (0.86, -2.72, 2.42), (0.86, 0.22, 2.42), (-0.86, 0.22, 2.42)],
           "paint", bevel=0.06)
    # The cradle that carries the barrel.
    b.hull([(-0.62, -1.45, 2.28), (0.62, -1.45, 2.28), (0.62, -0.20, 2.28), (-0.62, -0.20, 2.28),
            (-0.50, -1.30, 2.70), (0.50, -1.30, 2.70), (0.50, -0.35, 2.70), (-0.50, -0.35, 2.70)],
           "paint2", bevel=0.05)
    for s in (-1, 1):
        b.cylinder((s * 0.62, -0.80, 2.42), 0.17, 0.26, "metal", axis="X", seg=10)
        b.cylinder((s * 0.76, -0.80, 2.42), 0.08, 0.05, "glow", axis="X", seg=8)
    # The sight on the left shoulder of the gun house.
    b.hull([(0.34, -2.10, 2.42), (0.78, -2.10, 2.42), (0.34, -1.58, 2.42), (0.78, -1.58, 2.42),
            (0.38, -2.02, 2.68), (0.74, -2.02, 2.68), (0.38, -1.65, 2.68), (0.74, -1.65, 2.68)],
           "dark", bevel=0.03)
    b.box((0.56, -2.12, 2.56), (0.30, 0.05, 0.09), "visor", bevel=0.0, smooth=False)
    # A lifting eye and a cable run on the roof.
    b.box((-0.40, -2.55, 2.48), (0.16, 0.16, 0.12), "metal", bevel=0.0, smooth=False)
    b.tube([(0.74, -2.60, 2.46), (0.78, -1.60, 2.46), (0.78, -0.40, 2.46)], 0.03, "cable", seg=5)


def barrel(b):
    """The long mortar barrel, cranked up over the front deck."""
    d = (MUZZLE - BREECH).normalized()
    b.tube([BREECH + d * 0.08, MUZZLE - d * 0.30], 0.115, "metal", seg=14)
    # The breech block behind the trunnion.
    b.hull([(-0.30, -0.46, 2.18), (0.30, -0.46, 2.18), (0.30, 0.10, 2.18), (-0.30, 0.10, 2.18),
            (-0.26, -0.40, 2.74), (0.26, -0.40, 2.74), (0.26, 0.04, 2.74), (-0.26, 0.04, 2.74)],
           "dark", bevel=0.04)
    # Four coil rings along the barrel.
    for i in range(4):
        p = BREECH + d * (0.75 + i * 0.70)
        b.tube([p - d * 0.10, p + d * 0.10], 0.175, "paint2", seg=14)
        b.tube([p - d * 0.13, p - d * 0.10], 0.10, "visor", seg=10)
    # The muzzle: a flared collar and a lit throat.
    b.tube([MUZZLE - d * 0.34, MUZZLE - d * 0.12], 0.19, "dark", seg=14)
    b.tube([MUZZLE - d * 0.14, MUZZLE - d * 0.02], 0.125, "glow", seg=12)
    b.tube([MUZZLE - d * 0.02, MUZZLE], 0.10, "metal", seg=12)


def crates(b):
    """Shell crates on the sponsons over the belts."""
    for s in (-1, 1):
        for i in range(2):
            y = 1.20 + i * 1.40
            b.box((s * 1.40, y, 1.72), (0.48, 1.10, 0.56), "paint2", bevel=0.04, seg=1)
            b.box((s * 1.40, y, 2.02), (0.52, 1.14, 0.05), "metal", bevel=0.0, smooth=False)
            b.box((s * 1.64, y, 1.74), (0.04, 0.86, 0.06), "glow", bevel=0.0, smooth=False)
            b.box((s * 1.40, y - 0.58, 1.54), (0.34, 0.03, 0.10), "hazard", bevel=0.0, smooth=False)


def crew_box(b):
    """The narrow crew box at the back: a forward slit window, side hatches and the director."""
    b.hull([(-0.94, 0.85, DECK), (0.94, 0.85, DECK), (0.94, 3.20, DECK), (-0.94, 3.20, DECK),
            (-0.86, 1.00, 2.80), (0.86, 1.00, 2.80), (0.86, 3.10, 2.80), (-0.86, 3.10, 2.80)],
           "paint", bevel=0.06)
    # The slit window in the front of the crew box.
    b.box((0, 0.82, 2.24), (1.00, 0.06, 0.26), "visor", bevel=0.0, smooth=False)
    b.box((0, 0.80, 2.42), (1.16, 0.08, 0.08), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 0.92, 2.10, 2.10), (0.06, 1.10, 0.44), "paint2", bevel=0.0, smooth=False)
        b.box((s * 0.94, 2.10, 2.10), (0.04, 0.90, 0.30), "visor", bevel=0.0, smooth=False)
        b.box((s * 0.96, 1.10, 1.80), (0.06, 0.80, 0.10), "metal", bevel=0.0, smooth=False)
    # The director on the roof: a box with a lit face and a mast.
    b.hull([(-0.38, 1.55, 2.80), (0.38, 1.55, 2.80), (0.38, 2.22, 2.80), (-0.38, 2.22, 2.80),
            (-0.28, 1.62, 3.22), (0.28, 1.62, 3.22), (0.28, 2.15, 3.22), (-0.28, 2.15, 3.22)],
           "dark", bevel=0.04)
    b.box((0, 1.52, 3.00), (0.40, 0.05, 0.14), "screen", bevel=0.0, smooth=False)
    b.tube([(0.0, 2.56, 2.80), (0.0, 2.56, 3.34)], 0.05, "metal", seg=8)
    b.cylinder((0.0, 2.56, 3.38), 0.08, 0.12, "glow", axis="Z", seg=8)
    # Radiator fins on the back of the crew box.
    for i in range(5):
        b.box((-0.62 + i * 0.31, 3.18, 2.30), (0.06, 0.14, 0.84), "metal", bevel=0.0, smooth=False)


def spade(b):
    """The digging spade dropped behind the vehicle and its two struts."""
    b.hull([(-1.74, 3.30, 2.05), (1.74, 3.30, 2.05), (1.74, 3.42, 1.96), (-1.74, 3.42, 1.96),
            (-1.74, 4.36, 0.05), (1.74, 4.36, 0.05), (1.74, 4.42, 0.02), (-1.74, 4.42, 0.02)],
           "paint2", bevel=0.04)
    b.box((0, 3.40, 2.02), (3.52, 0.16, 0.22), "metal", bevel=0.0, smooth=False)
    b.box((0, 4.34, 0.14), (3.48, 0.10, 0.12), "metal", bevel=0.0, smooth=False)
    # Stiffening ribs on the back of the blade, so the spade reads as a solid wedge from the side.
    for sx in (-0.86, 0.86):
        b.hull([(sx - 0.10, 3.34, 1.96), (sx + 0.10, 3.34, 1.96), (sx - 0.10, 4.32, 0.14), (sx + 0.10, 4.32, 0.14),
                (sx - 0.10, 3.34, 2.24), (sx + 0.10, 3.34, 2.24), (sx - 0.10, 4.32, 0.42), (sx + 0.10, 4.32, 0.42)],
               "metal", bevel=0.0)
    for s in (-1, 1):
        b.tube([(s * 0.80, 3.05, 1.70), (s * 0.80, 3.36, 2.00)], 0.09, "metal", seg=8)
        b.box((s * 0.80, 3.34, 1.72), (0.24, 0.20, 0.34), "dark", bevel=0.0, smooth=False)


def build(b):
    for s in (-1, 1):
        belt(b, s * BELT_X)
    chassis(b)
    gun_house(b)
    barrel(b)
    crates(b)
    crew_box(b)
    spade(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.artillery", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=1.1, max_edge=1.8)


run(main)
