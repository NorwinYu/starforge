"""外骨骼士兵 (docs/05 M2 第一批单位): powered exo-suit infantry, 2.4 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/soldier.py -- [out.glb]

A soldier of the player's faction in a powered exo-frame: a dark skeleton of actuators and joints with
armour blocks bolted over the chest, the shins and the pauldrons. The helmet carries a lit visor band
instead of a face, the joints glow where the frame articulates, and the power pack on the back vents
through a finned radiator and runs a whip aerial above the shoulders. The rifle is a plasma carbine held
across the body, muzzle down to the left.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin
sits on the ground under the centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect, shield  # noqa: E402
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/soldier.glb")
SEED = 2204
RADIUS = 1.6
HEIGHT = 2.4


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


def lamp_beam(b, c, r=0.05, axis="Y"):
    """A small warm lamp in a metal housing; c is its centre."""
    b.cylinder(c, r * 1.4, r * 0.9, "metal", axis=axis, seg=8)
    d = {"X": (0.05, 0, 0), "Y": (0, 0.05, 0), "Z": (0, 0, 0.05)}[axis]
    b.cylinder((c[0] + d[0], c[1] + d[1], c[2] + d[2]), r, 0.04, "lamp", axis=axis, seg=8)


def boot(b, s):
    """One boot and the ankle it stands on."""
    x = s * 0.22
    b.box((x, -0.04, 0.035), (0.22, 0.44, 0.07), "dark", bevel=0.0, smooth=False)
    bone(b, (x, -0.02, 0.06), (x, 0.01, 0.25), 0.22, 0.36, 0.20, 0.26, "dark", bevel=0.0)
    b.box((x, -0.19, 0.12), (0.20, 0.10, 0.10), "metal", bevel=0.0, smooth=False)
    b.cylinder((x, 0.0, 0.27), 0.09, 0.18, "metal", axis="X", seg=6)
    # The ankle actuator glows.
    b.cylinder((x + s * 0.10, 0.0, 0.27), 0.055, 0.06, "glow", axis="X", seg=8)


def leg(b, s):
    """One exo-suit leg: shin frame, thigh frame and the plates bolted over them."""
    x = s * 0.22
    boot(b, s)
    bone(b, (x, 0.02, 0.27), (s * 0.235, -0.04, 0.92), 0.22, 0.24, 0.26, 0.28, "dark", bevel=0.02)
    plate_at(b, (s * 0.235, -0.17, 0.56), (0, -1, 0), shield(0.22, 0.18, 0.56, 0.05, 0.0), 0.05, "paint", ch=0.02)
    b.cylinder((s * 0.235, -0.04, 0.94), 0.11, 0.20, "metal", axis="X", seg=6)
    b.cylinder((s * 0.345, -0.04, 0.94), 0.06, 0.05, "glow", axis="X", seg=8)
    plate_at(b, (s * 0.235, -0.16, 0.96), (0, -1, 0), shield(0.20, 0.17, 0.18, 0.04, 0.0), 0.04, "paint", ch=0.02)
    bone(b, (s * 0.235, -0.03, 0.97), (s * 0.22, 0.0, 1.36), 0.28, 0.30, 0.30, 0.32, "dark", bevel=0.02)
    plate_at(b, (s * 0.385, -0.02, 1.16), (s, 0, 0), shield(0.32, 0.26, 0.34, 0.05, 0.0), 0.04, "paint", ch=0.02)
    # The actuator that drives the knee, on the outside of the shin.
    b.tube([(s * 0.33, -0.02, 0.32), (s * 0.34, -0.06, 0.86)], 0.035, "metal", seg=6)


def hips(b):
    """Pelvis, belt and the pouches hanging off it."""
    bone(b, (0, 0.0, 1.34), (0, 0.0, 1.52), 0.42, 0.32, 0.48, 0.34, "dark", bevel=0.03)
    b.box((0, 0.0, 1.50), (0.52, 0.38, 0.09), "metal", bevel=0.0, smooth=False)
    plate_at(b, (0, -0.21, 1.40), (0, -1, 0), shield(0.36, 0.30, 0.24, 0.05, 0.0), 0.04, "paint", ch=0.02)
    # The energy seam across the belt.
    b.box((0, -0.23, 1.50), (0.40, 0.04, 0.05), "glow", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 0.29, 0.04, 1.34), (0.12, 0.18, 0.16), "paint2", bevel=0.0, smooth=False)


def torso(b):
    """Chest frame, the plates over it and the power pack on the back."""
    bone(b, (0, 0.0, 1.50), (0, -0.01, 1.70), 0.42, 0.32, 0.52, 0.36, "dark", bevel=0.03)
    bone(b, (0, -0.01, 1.70), (0, -0.02, 2.00), 0.52, 0.36, 0.50, 0.34, "dark", bevel=0.03)
    # Chest armour, with a raised centre panel.
    plate_at(b, (0, -0.215, 1.83), (0, -1, 0), rect(0.46, 0.38, c=0.07), 0.06, "paint", ch=0.025,
             inset=0.08, mat2="paint2")
    plate_at(b, (0, 0.205, 1.80), (0, 1, 0), rect(0.44, 0.34, c=0.07), 0.06, "paint", ch=0.025)
    for s in (-1, 1):
        plate_at(b, (s * 0.275, -0.02, 1.82), (s, 0, 0), rect(0.34, 0.30, c=0.05), 0.05, "paint2", ch=0.02)
    # The energy seams down the flanks of the chest.
    for s in (-1, 1):
        b.box((s * 0.265, -0.13, 1.80), (0.04, 0.06, 0.24), "glow", bevel=0.0, smooth=False)
    # The pack: a box on the spine, a finned radiator on it and a warm status strip.
    b.box((0, 0.36, 1.76), (0.34, 0.20, 0.46), "paint2", bevel=0.04, seg=1)
    for i in range(4):
        b.box((0, 0.47, 1.60 + i * 0.10), (0.28, 0.06, 0.035), "metal", bevel=0.0, smooth=False)
    b.box((0, 0.27, 1.99), (0.20, 0.03, 0.05), "glow", bevel=0.0, smooth=False)
    # The dorsal fin that keeps the pack from reading as a plain box.
    b.hull([(-0.03, 0.26, 1.96), (0.03, 0.26, 1.96), (-0.03, 0.46, 1.96), (0.03, 0.46, 1.96),
            (-0.02, 0.30, 2.22), (0.02, 0.30, 2.22), (0.02, 0.42, 2.22), (-0.02, 0.42, 2.22)],
           "dark", bevel=0.0)
    b.tube([(0.16, 0.40, 1.98), (0.22, 0.30, 1.92), (0.24, 0.14, 1.90)], 0.03, "cable", seg=5)
    # Collar and neck.
    b.cylinder((0, 0.01, 2.03), 0.11, 0.10, "dark", axis="Z", seg=10)
    b.cylinder((0, 0.01, 2.03), 0.075, 0.12, "glow", axis="Z", seg=8)


def pauldron(b, s):
    """One shoulder: the yoke, the armour cap and the lamp on the front corner."""
    b.tube([(s * 0.20, 0.0, 1.99), (s * 0.42, 0.0, 1.94)], 0.08, "dark", seg=6)
    bone(b, (s * 0.26, 0.0, 1.96), (s * 0.74, 0.0, 1.87), 0.30, 0.36, 0.30, 0.42, "paint", bevel=0.03)
    # The pauldron: a hard chamfered shell over the shoulder, not a flat plate.
    b.hull([(s * 0.32, -0.26, 2.02), (s * 0.79, -0.20, 1.93), (s * 0.79, 0.20, 1.93), (s * 0.32, 0.26, 2.02),
            (s * 0.38, -0.20, 1.71), (s * 0.75, -0.15, 1.67), (s * 0.75, 0.15, 1.67), (s * 0.38, 0.20, 1.71),
            (s * 0.56, -0.31, 1.83), (s * 0.56, 0.31, 1.83)],
           "paint2", bevel=0.03)
    b.box((s * 0.78, 0.0, 1.70), (0.05, 0.30, 0.05), "hazard", bevel=0.0, smooth=False)
    # The seam along the top of the pauldron.
    b.box((s * 0.52, -0.01, 2.03), (0.28, 0.05, 0.04), "glow", bevel=0.0, smooth=False)
    if s > 0:
        lamp_beam(b, (0.64, -0.19, 1.92), 0.055)
        b.tube([(0.58, 0.12, 1.99), (0.56, 0.18, 2.62)], 0.02, "cable", seg=5)
        b.cylinder((0.56, 0.18, 2.64), 0.035, 0.06, "glow", axis="Z", seg=6)


def arm(b, s, elbow, hand, side_plate):
    """One arm: shoulder drum, upper arm, elbow drum, forearm and the glove."""
    b.cylinder((s * 0.52, 0.0, 1.88), 0.11, 0.20, "metal", axis="X", seg=6)
    b.cylinder((s * 0.63, 0.0, 1.88), 0.06, 0.05, "glow", axis="X", seg=8)
    bone(b, (s * 0.52, 0.0, 1.88), elbow, 0.20, 0.22, 0.17, 0.19, "dark", bevel=0.02)
    b.cylinder(elbow, 0.10, 0.18, "metal", axis="X", seg=6)
    b.cylinder((elbow[0] + s * 0.11, elbow[1], elbow[2]), 0.055, 0.05, "glow", axis="X", seg=8)
    bone(b, elbow, hand, 0.18, 0.20, 0.15, 0.17, "dark", bevel=0.0)
    plate_at(b, side_plate, (s, 0, 0), rect(0.20, 0.24, c=0.04), 0.04, "paint", ch=0.02)
    b.box(hand, (0.12, 0.12, 0.12), "dark", bevel=0.0, smooth=False)


def rifle(b):
    """The plasma carbine, held across the body: butt at the right shoulder, muzzle down to the left."""
    butt = Vector((-0.46, -0.24, 1.90))
    muzzle = Vector((0.62, -0.06, 1.50))
    d = (muzzle - butt).normalized()

    def at(t, up=0.0):
        p = butt + d * t
        return (p.x, p.y, p.z + up)

    # Receiver, grip and stock.
    bone(b, at(0.10), at(0.52), 0.07, 0.22, 0.07, 0.20, "dark", bevel=0.0)
    bone(b, at(-0.02), at(0.14), 0.06, 0.15, 0.07, 0.19, "paint2", bevel=0.0)
    bone(b, at(0.06, -0.13), at(0.20, -0.09), 0.06, 0.10, 0.06, 0.16, "dark", bevel=0.0)
    # The barrel: a thin rail with cooling collars and a lit emitter.
    b.tube([at(0.50), at(0.94)], 0.024, "metal", seg=8)
    b.tube([at(0.62), at(0.70)], 0.042, "dark", seg=8)
    b.tube([at(0.94), at(1.05)], 0.038, "dark", seg=8)
    b.tube([at(0.98), at(1.04)], 0.026, "glow", seg=8)
    b.box(at(0.90, 0.05), (0.03, 0.04, 0.07), "metal", bevel=0.0, smooth=False)
    # The power cell on top of the receiver, lit.
    b.box(at(0.36, 0.13), (0.05, 0.05, 0.07), "metal", bevel=0.0, smooth=False)
    b.box(at(0.30, 0.13), (0.10, 0.04, 0.03), "glow", bevel=0.0, smooth=False)
    # Magazine and the grip the right hand holds.
    b.box(at(0.40, -0.17), (0.08, 0.12, 0.26), "dark", bevel=0.0, smooth=False)
    b.box(at(0.40, -0.17), (0.05, 0.13, 0.05), "glow", bevel=0.0, smooth=False)


def head(b):
    """Helmet with a lit visor band: crown, jaw guard, the visor itself and a side lamp."""
    bone(b, (0, 0.0, 2.24), (0, 0.0, 2.40), 0.42, 0.48, 0.36, 0.38, "paint", bevel=0.04)
    bone(b, (0, 0.0, 2.02), (0, 0.0, 2.11), 0.34, 0.42, 0.40, 0.47, "paint", bevel=0.03)
    b.box((0, 0.0, 2.17), (0.44, 0.46, 0.14), "visor", bevel=0.0, smooth=False)
    b.box((0, -0.21, 2.27), (0.44, 0.10, 0.05), "metal", bevel=0.0, smooth=False)
    b.box((0, 0.26, 2.24), (0.22, 0.10, 0.13), "paint2", bevel=0.0, smooth=False)
    # The sensor cluster on the side of the helmet.
    b.cylinder((0.21, -0.08, 2.28), 0.05, 0.10, "metal", axis="X", seg=6)
    b.cylinder((0.27, -0.08, 2.28), 0.04, 0.04, "lamp", axis="X", seg=6)


def build(b):
    for s in (-1, 1):
        leg(b, s)
    hips(b)
    torso(b)
    for s in (-1, 1):
        pauldron(b, s)
    # Right arm reaches across to the grip, left arm supports the fore-end.
    arm(b, -1, (-0.54, -0.18, 1.60), (-0.14, -0.36, 1.78), (-0.62, -0.09, 1.74))
    arm(b, 1, (0.56, -0.16, 1.64), (0.26, -0.31, 1.66), (0.64, -0.08, 1.76))
    rifle(b)
    head(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.soldier", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=0.9, max_edge=1.6)


run(main)
