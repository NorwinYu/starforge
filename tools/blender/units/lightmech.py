"""轻型机甲 (docs/05 M3 单位): the light mech, 5.0 m tall and 2.2 m across.

Run: Blender -b --factory-startup -P tools/blender/units/lightmech.py -- [out.glb]

A raider biped, a fraction of the bulk of the siege walker: two thin reverse-jointed legs, a narrow
chest with the pilot's window sunk into it, and one long arm-cannon on the right where the siege
walker carries a turret on its back. The left arm is a slim boom with a sensor pod on the end. Two
vanes sweep up and back off the spine and carry the lift nozzles that make it quick; the machine
stands on the balls of its feet, leaning forward, ready to move. The armour is cut into small plates
so it never reads as one block.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin
sits on the ground under the centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect, shield, vent  # noqa: E402
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, taper  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/lightmech.glb")
SEED = 3501
RADIUS = 3.0
HEIGHT = 5.5

# The leg joints, read from the side: the hip sits forward, the knee breaks backward and the ankle
# comes forward again, so the leg is a zigzag and not a post.
HIP = (0.50, -0.10, 2.32)
KNEE = (0.54, 0.34, 1.38)
ANKLE = (0.52, -0.06, 0.58)
SHOULDER = (0.84, 0.04, 3.40)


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


def joint(b, c, r, w, axis="X", s=1):
    """A pivot drum with a lit ring on the outside, so the machine shows where it bends."""
    c = Vector(c)
    b.cylinder(tuple(c), r * 0.82, w, "metal", axis=axis, seg=14)
    for side in (-1, 1):
        b.cylinder(tuple(c + Vector((side * (w / 2 - 0.05), 0, 0))), r, 0.10, "dark", axis=axis, seg=14)
    b.cylinder(tuple(c + Vector((s * (w / 2 + 0.02), 0, 0))), r * 0.62, 0.05, "visor", axis=axis, seg=14)


def foot(b, s):
    """The toe the machine stands on: a flat sole, a slanted toe cap and a short heel spur."""
    x = s * 0.52
    b.box((x, -0.24, 0.05), (0.32, 0.60, 0.10), "dark", bevel=0.0, smooth=False)
    b.hull([(x - 0.16, -0.54, 0.10), (x + 0.16, -0.54, 0.10), (x - 0.16, -0.30, 0.10), (x + 0.16, -0.30, 0.10),
            (x - 0.13, -0.52, 0.28), (x + 0.13, -0.52, 0.28), (x - 0.13, -0.34, 0.32), (x + 0.13, -0.34, 0.32)],
           "paint2", bevel=0.0)
    b.box((x, -0.24, 0.115), (0.20, 0.46, 0.03), "metal", bevel=0.0, smooth=False)
    # The heel spur, clear of the ground: the leg is a digitigrade one.
    b.hull([(x - 0.13, 0.04, 0.62), (x + 0.13, 0.04, 0.62), (x - 0.13, 0.22, 0.62), (x + 0.13, 0.22, 0.62),
            (x - 0.11, 0.06, 0.34), (x + 0.11, 0.06, 0.34), (x - 0.11, 0.20, 0.34), (x + 0.11, 0.20, 0.34)],
           "dark", bevel=0.0)
    b.box((x, 0.12, 0.40), (0.16, 0.14, 0.10), "hazard", bevel=0.0, smooth=False)


def leg(b, s):
    """One leg: hip drum, a backward-bending knee, a long shin and the toe."""
    hip = (s * HIP[0], HIP[1], HIP[2])
    knee = (s * KNEE[0], KNEE[1], KNEE[2])
    ankle = (s * ANKLE[0], ANKLE[1], ANKLE[2])
    tag = "L" if s > 0 else "R"
    # The thigh swings from the hip and the shin folds at the knee as the foot comes forward (docs/04 §11).
    with b.part(f"thigh.{tag}", hip, extras={"part": 3, "phase": 0.0 if s > 0 else math.pi, "swing": 0.4}):
        thigh(b, s, hip, knee)
    with b.part(f"shin.{tag}", knee, parent=f"thigh.{tag}", extras={"part": 4, "bend": -0.7}):
        shin(b, s, knee, ankle)


def thigh(b, s, hip, knee):
    joint(b, hip, 0.20, 0.26, "X", s)
    # The femur: down and back to the knee.
    bone(b, hip, knee, 0.30, 0.32, 0.24, 0.26, "dark", bevel=0.03)
    plate_at(b, (s * 0.66, 0.08, 1.88), (s, 0, 0), shield(0.52, 0.38, 0.70, 0.07, 0.0), 0.07, "paint", ch=0.03)
    plate_at(b, (s * 0.58, -0.30, 1.94), (0, -1, 0), shield(0.36, 0.28, 0.58, 0.05, 0.0), 0.05, "paint2", ch=0.02)


def shin(b, s, knee, ankle):
    foot(b, s)
    # The knee: the joint that breaks backward, with a lit ring.
    joint(b, knee, 0.19, 0.28, "X", s)
    b.hull([(s * 0.36, 0.28, 1.50), (s * 0.72, 0.28, 1.50), (s * 0.36, 0.42, 1.50), (s * 0.72, 0.42, 1.50),
            (s * 0.40, 0.30, 1.22), (s * 0.68, 0.30, 1.22), (s * 0.40, 0.40, 1.22), (s * 0.68, 0.40, 1.22)],
           "paint2", bevel=0.0)
    # The tibia: down and forward to the ankle.
    bone(b, knee, ankle, 0.25, 0.28, 0.20, 0.22, "dark", bevel=0.03)
    plate_at(b, (s * 0.64, -0.12, 1.00), (s, 0, 0), shield(0.56, 0.42, 0.74, 0.07, 0.0), 0.07, "paint", ch=0.03)
    plate_at(b, (s * 0.56, 0.04, 1.00), (0, 1, 0), shield(0.34, 0.26, 0.48, 0.05, 0.0), 0.05, "paint2", ch=0.02)
    # The actuator that drives the knee, on the outside of the shin.
    b.tube([(s * 0.66, 0.28, 1.56), (s * 0.70, 0.02, 1.16), (s * 0.70, -0.04, 0.90)], 0.045, "metal", seg=6)
    joint(b, ankle, 0.16, 0.24, "X", s)
    bone(b, ankle, (s * ANKLE[0], ANKLE[1] - 0.04, 0.40), 0.22, 0.26, 0.24, 0.28, "dark", bevel=0.0)


def pelvis(b):
    """The waist: a narrow block with a split skirt and a belt seam."""
    b.hull([(-0.40, -0.28, 2.24), (0.40, -0.28, 2.24), (0.40, 0.30, 2.24), (-0.40, 0.30, 2.24),
            (-0.34, -0.24, 2.64), (0.34, -0.24, 2.64), (0.34, 0.28, 2.64), (-0.34, 0.28, 2.64)],
           "dark", bevel=0.04)
    b.box((0, 0.02, 2.44), (0.78, 0.64, 0.10), "paint2", bevel=0.02, seg=1)
    b.box((0, -0.31, 2.44), (0.54, 0.05, 0.05), "visor", bevel=0.0, smooth=False)
    # Split skirt plates on the front and back of the hips.
    plate_at(b, (0, -0.32, 2.16), (0, -1, 0), shield(0.56, 0.42, 0.36, 0.05, 0.0), 0.07, "paint", ch=0.02)
    plate_at(b, (0, 0.34, 2.16), (0, 1, 0), shield(0.60, 0.44, 0.38, 0.05, 0.0), 0.07, "paint2", ch=0.02)
    for s in (-1, 1):
        b.box((s * 0.36, 0.04, 2.54), (0.15, 0.42, 0.24), "paint2", bevel=0.03, seg=1)
    # The column between the waist and the chest.
    b.cylinder((0, 0.02, 2.74), 0.28, 0.26, "metal", axis="Z", seg=12)


def chest(b):
    """The body: a narrow faceted chest, split into plates, with the pilot's window in it."""
    pts = []
    for (z, hx, yf, yb) in ((2.84, 0.38, -0.28, 0.32), (3.24, 0.52, -0.44, 0.36), (3.66, 0.54, -0.22, 0.32)):
        pts += [(-hx, yf, z), (hx, yf, z), (hx, yb, z), (-hx, yb, z)]
    b.hull(pts, "paint", bevel=0.05)
    # The breastplate is two courses, not one wall.
    plate_at(b, (0, -0.44, 3.26), (0, -1, 0), shield(0.92, 0.64, 0.34, 0.09, 0.0), 0.10, "paint", ch=0.04,
             inset=0.16, mat2="paint2")
    plate_at(b, (0, -0.28, 3.54), (0, -1, 0), rect(0.62, 0.24, c=0.06), 0.08, "paint", ch=0.03)
    b.box((0, -0.31, 3.68), (0.68, 0.07, 0.05), "metal", bevel=0.0, smooth=False)
    # The window: a wide slit sunk into the breastplate under the pilot's brow.
    plate_at(b, (0, -0.50, 2.99), (0, -1, 0), rect(0.54, 0.20, c=0.06), 0.05, "glass", ch=0.02)
    b.box((0, -0.52, 3.12), (0.64, 0.07, 0.05), "metal", bevel=0.0, smooth=False)
    b.box((0, -0.52, 2.87), (0.60, 0.07, 0.05), "metal", bevel=0.0, smooth=False)
    # The chin sensor under the window.
    b.hull([(-0.18, -0.40, 2.80), (0.18, -0.40, 2.80), (0.18, -0.26, 2.80), (-0.18, -0.26, 2.80),
            (-0.14, -0.47, 2.70), (0.14, -0.47, 2.70), (0.14, -0.34, 2.70), (-0.14, -0.34, 2.70)],
           "paint2", bevel=0.0)
    b.box((0, -0.48, 2.76), (0.24, 0.04, 0.06), "visor", bevel=0.0, smooth=False)
    # Flank plates and intake grilles.
    for s in (-1, 1):
        plate_at(b, (s * 0.51, 0.02, 3.24), (s, 0, 0), shield(0.48, 0.56, 0.64, 0.08, 0.0), 0.08, "paint", ch=0.03)
        with b.xf(tr(s * 0.54, 0.06, 3.20) @ rot("Z", s * 90)):
            vent(b, 0.32, 0.26, n=3, depth=0.08, bar=0.04)
        b.box((s * 0.53, -0.18, 3.50), (0.05, 0.06, 0.24), "visor", bevel=0.0, smooth=False)
    # The shoulder yokes.
    for s in (-1, 1):
        b.tube([(s * 0.44, 0.04, 3.46), (s * 0.76, 0.04, 3.42)], 0.12, "dark", seg=8)
        # A pauldron over each shoulder, so the front view has a shoulder line.
        b.hull([(s * 0.52, -0.24, 3.66), (s * 0.94, -0.18, 3.60), (s * 0.94, 0.26, 3.60), (s * 0.52, 0.28, 3.66),
                (s * 0.60, -0.20, 3.40), (s * 0.90, -0.14, 3.36), (s * 0.90, 0.22, 3.36), (s * 0.60, 0.24, 3.40),
                (s * 0.73, -0.21, 3.52), (s * 0.73, 0.23, 3.52)], "paint2", bevel=0.04)
        b.box((s * 0.92, 0.02, 3.62), (0.06, 0.44, 0.05), "visor", bevel=0.0, smooth=False)


def head(b):
    """The sensor head: a narrow wedge with a visor band and a crest."""
    b.cylinder((0, 0.02, 3.74), 0.18, 0.14, "metal", axis="Z", seg=10)
    pts = []
    for (z, hx, yf, yb) in ((3.78, 0.27, -0.28, 0.26), (4.08, 0.22, -0.22, 0.20), (4.22, 0.14, -0.12, 0.14)):
        pts += [(-hx, yf, z), (hx, yf, z), (hx, yb, z), (-hx, yb, z)]
    b.hull(pts, "paint", bevel=0.04)
    b.box((0, -0.24, 4.00), (0.32, 0.05, 0.10), "visor", bevel=0.0, smooth=False)
    b.box((0, -0.21, 4.10), (0.36, 0.08, 0.05), "metal", bevel=0.0, smooth=False)
    # The crest: a thin blade that keeps the head from reading as a box.
    b.hull([(-0.02, 0.04, 4.20), (0.02, 0.04, 4.20), (-0.02, 0.16, 4.20), (0.02, 0.16, 4.20),
            (-0.015, 0.08, 4.40), (0.015, 0.08, 4.40), (-0.015, 0.14, 4.40), (0.015, 0.14, 4.40)],
           "paint2", bevel=0.0)
    for s in (-1, 1):
        b.cylinder((s * 0.24, -0.12, 3.96), 0.06, 0.10, "metal", axis="X", seg=8)


def cannon_arm(b):
    """The right arm: it is the gun. A shoulder yoke, a short upper arm and a long cannon."""
    shoulder = (SHOULDER[0], SHOULDER[1], SHOULDER[2])
    elbow = (0.88, -0.20, 2.88)
    joint(b, shoulder, 0.21, 0.34, "X", 1)
    bone(b, shoulder, elbow, 0.28, 0.32, 0.24, 0.28, "dark", bevel=0.03)
    joint(b, elbow, 0.18, 0.30, "X", 1)
    # The cannon housing, tapered toward the muzzle.
    taper(b, (0.88, -0.32, 2.88), (0.88, -1.14, 2.92), 0.38, 0.40, 0.28, 0.30, "paint", ch=0.06, bevel=0.04)
    b.box((0.88, -0.70, 3.08), (0.26, 0.70, 0.06), "paint2", bevel=0.0, smooth=False)
    # The barrel, with cooling collars and a slotted muzzle brake.
    b.tube([(0.88, -1.10, 2.92), (0.88, -2.40, 3.00)], 0.075, "metal", seg=10)
    for yy in (-1.42, -1.92):
        b.cylinder((0.88, yy, 2.94 + (yy + 1.10) * 0.0267), 0.125, 0.16, "dark", axis="Y", seg=10)
    b.cylinder((0.88, -2.48, 3.00), 0.115, 0.26, "paint2", axis="Y", seg=12)
    for i in range(4):
        b.box((0.88, -2.48, 3.00), (0.26, 0.09, 0.035), "dark", bevel=0.0, smooth=False)
    b.disc((0.88, -2.62, 3.00), 0.082, "visor", seg=12)
    # A heat shroud over the barrel and the feed box on the side of the housing.
    b.box((0.88, -1.72, 3.10), (0.16, 1.10, 0.10), "dark", bevel=0.0, smooth=False)
    for i in range(4):
        b.box((0.88, -1.35 - i * 0.26, 3.17), (0.13, 0.07, 0.09), "metal", bevel=0.0, smooth=False)
    b.box((1.06, -0.72, 2.90), (0.14, 0.44, 0.28), "paint2", bevel=0.03, seg=1)
    b.box((1.13, -0.72, 2.90), (0.04, 0.30, 0.06), "visor", bevel=0.0, smooth=False)
    b.box((0.88, -0.50, 2.66), (0.30, 0.34, 0.06), "hazard", bevel=0.0, smooth=False)
    # Braces from the chest to the gun, so the arm is not floating.
    b.tube([(0.46, -0.14, 3.14), (0.66, -0.36, 3.02), (0.84, -0.52, 2.96)], 0.045, "metal", seg=6)
    b.tube([(0.52, 0.06, 3.30), (0.70, -0.06, 3.12), (0.80, -0.20, 3.02)], 0.05, "metal", seg=6)


def sensor_arm(b):
    """The left arm: a slim boom with a sensor pod, so the machine has a hand as well as a gun."""
    shoulder = (-SHOULDER[0], SHOULDER[1], SHOULDER[2])
    elbow = (-0.84, -0.18, 2.90)
    wrist = (-0.76, -0.54, 2.64)
    joint(b, shoulder, 0.19, 0.30, "X", -1)
    bone(b, shoulder, elbow, 0.24, 0.28, 0.20, 0.24, "dark", bevel=0.03)
    joint(b, elbow, 0.16, 0.26, "X", -1)
    bone(b, elbow, wrist, 0.20, 0.24, 0.16, 0.20, "dark", bevel=0.02)
    # The pod: a squat head with a lens.
    b.hull([(-0.88, -0.52, 2.64), (-0.64, -0.52, 2.64), (-0.88, -0.70, 2.64), (-0.64, -0.70, 2.64),
            (-0.86, -0.54, 2.50), (-0.66, -0.54, 2.50), (-0.86, -0.68, 2.50), (-0.66, -0.68, 2.50)],
           "paint2", bevel=0.0)
    b.disc((-0.76, -0.71, 2.60), 0.065, "visor", seg=12)
    b.cylinder((-0.76, -0.62, 2.76), 0.05, 0.10, "metal", axis="Z", seg=8)
    b.cylinder((-0.76, -0.62, 2.82), 0.04, 0.05, "lamp", axis="Z", seg=8)
    b.box((-0.76, -0.44, 2.72), (0.12, 0.20, 0.10), "paint", bevel=0.0, smooth=False)


def back(b):
    """The spine: a power block, the swept vanes and the lift nozzles on them."""
    b.box((0, 0.40, 3.62), (0.80, 0.34, 0.70), "dark", bevel=0.05, seg=1)
    for i in range(3):
        b.box((0, 0.56, 3.40 + i * 0.16), (0.60, 0.07, 0.05), "metal", bevel=0.0, smooth=False)
    # One blade on the spine: a single fin reads as a machine, a pair reads as horns.
    pts = [(-0.05, 0.28, 3.86), (0.05, 0.28, 3.86), (-0.05, 0.46, 3.86), (0.05, 0.46, 3.86),
           (-0.035, 0.58, 4.66), (0.035, 0.58, 4.66), (-0.035, 0.70, 4.66), (0.035, 0.70, 4.66)]
    b.hull(pts, "paint2", bevel=0.0)
    b.box((0, 0.64, 4.68), (0.10, 0.16, 0.05), "dark", bevel=0.0, smooth=False)
    # Two winglets sweep back and out of the pack; the lamps on their tips are navigation lights.
    for s in (-1, 1):
        pts = [(s * 0.18, 0.38, 3.86), (s * 0.46, 0.38, 3.86), (s * 0.18, 0.54, 3.86), (s * 0.46, 0.54, 3.86),
               (s * 0.60, 0.98, 4.04), (s * 0.82, 0.98, 4.04), (s * 0.60, 1.08, 4.04), (s * 0.82, 1.08, 4.04)]
        b.hull(pts, "paint", bevel=0.03)
        b.hull([(s * 0.20, 0.38, 3.86), (s * 0.44, 0.38, 3.86), (s * 0.62, 0.98, 4.02), (s * 0.80, 0.98, 4.02),
                (s * 0.22, 0.42, 3.86), (s * 0.42, 0.42, 3.86), (s * 0.64, 1.00, 4.00), (s * 0.78, 1.00, 4.00)],
               "paint2", bevel=0.0)
        b.box((s * 0.71, 1.03, 4.08), (0.14, 0.16, 0.08), "dark", bevel=0.0, smooth=False)
        # The marker lamp on the tip: a navigation light, the only amber on the machine.
        b.cylinder((s * 0.71, 1.03, 4.14), 0.045, 0.09, "glow", axis="Z", seg=8)
        # The lift nozzle under each wing root, pointing up and back.
        with b.xf(tr(s * 0.32, 0.50, 3.78) @ rot("X", 34)):
            b.nozzle((0, 0, 0), 0.10, 0.17, 0.30, "dark", inner="thrust", axis="Y", seg=12)
    b.box((0, 0.60, 3.30), (0.44, 0.05, 0.16), "hazard", bevel=0.0, smooth=False)


def build(b):
    for s in (-1, 1):
        leg(b, s)
    pelvis(b)
    chest(b)
    head(b)
    cannon_arm(b)
    sensor_arm(b)
    back(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.lightmech", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=0.9, max_edge=1.6)


run(main)
