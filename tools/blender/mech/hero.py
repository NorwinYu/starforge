"""指挥机甲「燧」第一版 (docs/04 §4 主角势力, docs/05 M2): the hero's command walker, 12 m tall.

Run: Blender -b --factory-startup -P tools/blender/mech/hero.py -- [out.glb]

Blender space is Z up and the machine faces -Y, so its left is +X; the glTF exporter turns that into Y up,
facing +Z. Rigid parts in a hierarchy, each with its joint as origin, built standing at rest: the game
rotates them for the walk cycle (M3). Deliberately asymmetric: the cockpit is slung to the left, the sensor
head and the antenna sit to the right, the cannon is the right forearm, the shield and claw the left.

SF_FAST=1 skips the texture bake and coarsens the vertex bake, for iterating on the shape.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.export import export_glb, out_path, run  # noqa: E402
from lib.armor import facing, joint, piston, plate_at, rect, rivets, shield, side, vent  # noqa: E402
from lib.kit import Assembly, MIRROR_X, clear_scene, rot, tr  # noqa: E402
from lib.texbake import bake_frame  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/mech/hero.glb")
SEED = 1207
FAST = os.environ.get("SF_FAST") == "1"

# Joints on the left side; the right side mirrors x.
HIP = (1.45, 0.3, 5.6)
KNEE = (1.55, -1.05, 3.5)
ANKLE = (1.6, 0.55, 1.05)
PELVIS = (0.0, 0.3, 5.9)
WAIST = (0.0, 0.3, 6.6)
CHEST = (0.0, 0.2, 7.2)
NECK = (-0.55, -0.45, 9.75)
SHOULDER = (2.75, 0.2, 8.85)
ELBOW = (3.05, 0.55, 6.85)
MUZZLE = (-3.05, -4.5, 6.75)


def X(s, p):
    return (s * p[0], p[1], p[2])


def taper(b, lo, hi, w0, d0, w1, d1, mat="paint", ch=0.0, bevel=0.03):
    """A block between two section centres: w0 x d0 at `lo`, w1 x d1 at `hi`, corners cut by ch."""
    pts = []
    for c, w, d in ((lo, w0, d0), (hi, w1, d1)):
        for sx in (-1, 1):
            for sy in (-1, 1):
                if ch > 0:
                    pts.append((c[0] + sx * (w / 2 - ch), c[1] + sy * (d / 2), c[2]))
                    pts.append((c[0] + sx * (w / 2), c[1] + sy * (d / 2 - ch), c[2]))
                else:
                    pts.append((c[0] + sx * w / 2, c[1] + sy * d / 2, c[2]))
    b.hull(pts, mat, bevel=bevel)


def strut(b, a, c, r, mat="dark", seg=10):
    b.tube([a, c], r, mat, seg=seg)


def weld(b, pts, r=0.05):
    """A repair bead, its tail bent the way a right-handed welder leaves it."""
    b.weld(pts, r, "metal", hook=(-0.1, 0.0, -0.05))


def fins(b, origin, n, size, pitch, axis):
    """A stack of thin radiator fins, `n` plates `pitch` apart along `axis`."""
    o = origin
    ax = {"X": (1, 0, 0), "Y": (0, 1, 0), "Z": (0, 0, 1)}[axis]
    for i in range(n):
        c = (o[0] + ax[0] * pitch * i, o[1] + ax[1] * pitch * i, o[2] + ax[2] * pitch * i)
        b.box(c, size, "metal", bevel=0.0, smooth=False)


# ---------------------------------------------------------------------------------------------------------
# Pelvis and waist


def pelvis(b):
    taper(b, (0, 0.3, 5.25), (0, 0.3, 6.3), 2.3, 1.5, 2.7, 1.8, "dark", ch=0.25)
    for s in (-1, 1):
        joint(b, X(s, HIP), 0.78, 0.75, axis="X")
        # A hip guard hanging over the drum, bolted on.
        plate_at(b, (s * 2.0, 0.3, 6.35), (s, 0, 0.25), shield(1.5, 1.1, 1.25, 0.18, -0.3), 0.16, "paint", inset=0.14, mat2="paint2")
    # Front skirt plate and the tow hook under it.
    plate_at(b, (0, -0.62, 5.75), (0, -1, -0.15), shield(1.5, 0.9, 1.1, 0.2, 0.0), 0.14, "paint", inset=0.12)
    b.tube([(-0.25, -0.75, 5.1), (-0.25, -0.95, 4.95), (0.25, -0.95, 4.95), (0.25, -0.75, 5.1)], 0.07, "metal", seg=6)
    # Rear: the winch housing and its cable drum.
    b.cylinder((0, 1.35, 5.8), 0.42, 1.3, "metal", axis="X", seg=16, bevel=0.03)
    b.box((0, 1.2, 6.25), (1.6, 0.5, 0.3), "paint2", bevel=0.03)
    for s in (-1, 1):
        b.box((s * 0.72, 1.35, 5.8), (0.1, 0.9, 0.9), "dark", bevel=0.02)


def waist(b):
    b.cylinder((0, 0.3, 6.42), 1.12, 0.16, "metal", axis="Z", seg=28, bevel=0.03)
    b.cylinder((0, 0.3, 6.72), 0.95, 0.5, "dark", axis="Z", seg=28)
    b.cylinder((0, 0.3, 7.02), 1.08, 0.14, "metal", axis="Z", seg=28, bevel=0.03)
    for k in range(12):
        a = 2 * math.pi * k / 12
        b.cylinder((1.0 * math.cos(a), 0.3 + 1.0 * math.sin(a), 6.42), 0.05, 0.08, "metal", axis="Z", seg=6)
    # A ribbed bellows between the rings.
    for k in range(4):
        b.cylinder((0, 0.3, 6.55 + 0.12 * k), 1.0, 0.06, "cable", axis="Z", seg=28)


# ---------------------------------------------------------------------------------------------------------
# Chest: hull, cockpit, reactor, thrusters, missile pod, antenna


def chest(b):
    taper(b, (0, 0.3, 7.05), (0, 0.15, 9.55), 2.9, 2.1, 4.7, 3.1, "paint", ch=0.4, bevel=0.04)
    # Upper glacis: a plate sloping back over the nose, with a raised centre panel.
    plate_at(b, (0, -1.52, 9.05), (0, -0.82, 0.57), shield(3.3, 3.9, 1.15, 0.22, 0.0), 0.14, "paint", inset=0.2, mat2="paint2")
    # Lower nose block under the glacis.
    taper(b, (0, -0.9, 7.1), (0, -1.35, 8.3), 2.3, 1.2, 2.9, 1.3, "paint", ch=0.25)
    for s in (-1, 1):
        # Headlamps on the lower nose.
        b.cylinder((s * 0.95, -2.02, 7.75), 0.19, 0.16, "metal", axis="Y", seg=14, bevel=0.02)
        b.cylinder((s * 0.95, -2.1, 7.75), 0.14, 0.06, "lamp", axis="Y", seg=14)
        # Intake grilles on the hull sides.
        with b.xf(facing((s * 2.36, 0.2, 8.35), (s, 0, 0))):
            vent(b, 1.5, 0.9, n=6, depth=0.14, bar=0.07)
        # Reactor vessels on the back, with their fins.
        b.cylinder((s * 0.95, 1.95, 8.35), 0.56, 2.3, "metal", axis="Z", seg=20, bevel=0.06)
        b.cylinder((s * 0.95, 1.95, 9.62), 0.4, 0.3, "dark", axis="Z", seg=20, bevel=0.03)
        fins(b, (s * 0.95, 2.62, 7.55), 9, (1.0, 0.34, 0.05), 0.2, "Z")
        # Jump thrusters under the reactor, opening down and back.
        b.nozzle((s * 0.95, 2.05, 7.35), 0.2, 0.44, 0.95, "metal", axis="-Z", seg=16)
        b.box((s * 0.95, 1.75, 7.5), (0.7, 0.6, 0.7), "dark", bevel=0.04)
        # Shoulder yokes: the drums the arms hang from.
        b.cylinder(X(s, (2.35, 0.2, 8.85)), 0.62, 0.5, "dark", axis="X", seg=20, bevel=0.04)
    # Dorsal spine between the reactor vessels, with the hoses that feed the thrusters.
    b.box((0, 1.5, 8.4), (0.7, 0.5, 2.0), "dark", bevel=0.04)
    for s in (-1, 1):
        b.tube([(s * 0.3, 1.8, 9.2), (s * 0.5, 2.1, 8.6), (s * 0.7, 2.0, 7.7)], 0.09, "cable", seg=6)
        # Exhaust stacks leaning back over the shoulders.
        with b.xf(tr(s * 1.75, 1.55, 9.45) @ rot("X", -14)):
            b.cylinder((0, 0, 0.45), 0.2, 1.0, "metal", axis="Z", seg=12, bevel=0.02)
            b.cylinder((0, 0, 0.98), 0.16, 0.08, "dark", axis="Z", seg=12)
        # Side armour over the upper hull, above the intakes.
        plate_at(b, (s * 2.3, 0.25, 9.2), (s, 0, 0.3), rect(2.3, 0.75, 0.16), 0.12, "paint", inset=0.14, mat2="paint" if s < 0 else "paint2")
    # Seam lines across the glacis and the nose.
    b.tube([(-1.5, -1.78, 8.75), (1.5, -1.78, 8.75)], 0.025, "dark", seg=4)
    b.tube([(0, -2.0, 7.3), (0, -2.0, 8.2)], 0.025, "dark", seg=4)
    # Tow plate with a hazard band on the lower nose.
    b.box((0, -2.02, 7.25), (1.1, 0.12, 0.3), "hazard", bevel=0.02)
    # Neck collar under the head.
    b.cylinder(NECK, 0.5, 0.22, "dark", axis="Z", seg=18, bevel=0.03)


    # Cockpit pod slung to the left of the nose: the pilot sits forward and low, behind a framed canopy.
    taper(b, (1.25, -1.35, 7.45), (1.25, -1.75, 8.95), 1.7, 1.5, 1.6, 1.9, "paint2", ch=0.28, bevel=0.04)
    with b.xf(facing((1.25, -2.72, 8.42), (0, -0.9, 0.44))):
        b.box((0, 0.07, 0), (1.2, 0.06, 0.86), "dark", bevel=0.0, smooth=False)
        b.quad((0.52, -0.02, 0.4), (-1.04, 0, 0), (0, 0, -0.8), "glass")
        b.frame(0, 0, 1.14, 0.9, 0.07, 0.1, -0.02, "metal", bevel=0.01)
        b.box((0, -0.03, 0), (0.06, 0.08, 0.86), "metal", bevel=0.01)
    b.box((1.25, -2.35, 7.55), (1.5, 0.7, 0.3), "paint", bevel=0.04)
    weld(b, [(0.55, -2.55, 7.45), (1.95, -2.55, 7.45)], 0.045)
    b.box((2.12, -1.6, 8.2), (0.12, 0.9, 0.6), "hazard", bevel=0.02)


    # Missile pod on the left shoulder: six tubes, a hazard band, a blast deflector at the back.
    b.box((1.95, 0.35, 10.2), (1.75, 2.4, 1.2), "paint", bevel=0.06)
    b.box((1.95, -0.86, 10.2), (1.6, 0.06, 1.05), "dark", bevel=0.0, smooth=False)
    for ix in range(3):
        for iz in range(2):
            c = (1.45 + 0.5 * ix, -0.9, 9.95 + 0.5 * iz)
            b.cylinder(c, 0.2, 0.12, "metal", axis="Y", seg=12)
            b.cylinder((c[0], c[1] - 0.03, c[2]), 0.15, 0.08, "dark", axis="Y", seg=12)
    b.box((1.95, -0.55, 10.82), (1.78, 0.3, 0.06), "hazard", bevel=0.0, smooth=False)
    b.box((1.95, 1.6, 10.25), (1.9, 0.12, 1.35), "metal", bevel=0.03)
    b.box((1.95, 0.35, 9.55), (1.3, 1.8, 0.2), "dark", bevel=0.03)


    # Antenna mast and dish on the right shoulder, the beacon at its tip.
    b.box((-1.95, 0.6, 9.7), (1.2, 1.4, 0.35), "dark", bevel=0.04)
    b.tube([(-1.95, 0.6, 9.8), (-1.95, 0.75, 11.1), (-1.95, 0.9, 11.9)], 0.09, "metal", seg=8)
    with b.xf(tr(-1.95, 0.55, 10.75) @ rot("X", -28) @ rot("Z", 20)):
        b.cylinder((0, 0, 0), 0.72, 0.1, "metal", axis="Y", seg=24, r2=0.5)
        b.cylinder((0, -0.22, 0), 0.05, 0.4, "dark", axis="Y", seg=6)
    b.cylinder((-1.95, 0.92, 12.0), 0.11, 0.2, "glow", axis="Z", seg=10)
    b.tube([(-2.35, 0.3, 9.8), (-2.4, 0.3, 11.2)], 0.025, "cable", seg=5)


    # Stencilled hull number, right hull side and back (the decal quads carry UVs into the runtime atlas).
    b.quad((-2.37, -0.7, 7.5), (0, 1.4, 0), (0, 0, 0.7), "decal", uv=(0.0, 0.5, 0.5, 1.0))
    b.quad((1.1, 1.72, 7.5), (-2.2, 0, 0), (0, 0, 0.7), "decal", uv=(0.5, 0.5, 1.0, 1.0))
    # Grab rails and steps: someone climbs this machine.
    for s in (-1, 1):
        b.tube([(s * 1.5, -1.6, 7.3), (s * 1.62, -1.72, 7.6), (s * 1.62, -1.72, 8.4), (s * 1.5, -1.6, 8.7)], 0.035, "metal", seg=6)



def head(b):
    taper(b, (-0.55, -0.4, 9.85), (-0.55, -0.5, 10.5), 1.15, 1.3, 0.95, 1.1, "paint", ch=0.2, bevel=0.03)
    # Sensor slit across the brow.
    b.quad_front(-0.98, 10.18, -0.12, 10.36, -1.06, "visor", uv=True)
    b.frame(-0.55, 10.27, 1.0, 0.3, 0.06, 0.08, -1.04, "metal", bevel=0.01)
    # Rangefinder drum on the right cheek, a small lamp on the left.
    b.cylinder((-1.12, -0.55, 10.15), 0.17, 0.4, "dark", axis="Y", seg=12, bevel=0.02)
    b.cylinder((-1.12, -0.77, 10.15), 0.12, 0.06, "glass", axis="Y", seg=12)
    b.cylinder((0.02, -0.95, 10.0), 0.09, 0.1, "lamp", axis="Y", seg=10)
    # A whip aerial and a bolted-on patch plate.
    b.tube([(-0.2, 0.05, 10.5), (-0.15, 0.2, 11.6)], 0.02, "cable", seg=5)
    plate_at(b, (-0.55, 0.2, 10.2), (0, 1, 0.1), rect(0.7, 0.45, 0.06), 0.06, "paint2")


# ---------------------------------------------------------------------------------------------------------
# Arms


def upperarm(b, s):
    sh, el = X(s, SHOULDER), X(s, ELBOW)
    joint(b, sh, 0.88, 0.95, axis="X")
    # Pauldron: a big bent plate over the shoulder, standing proud of the drum.
    taper(b, (s * 3.25, 0.2, 8.5), (s * 3.05, 0.2, 10.0), 1.2, 2.3, 0.95, 1.9, "paint", ch=0.25, bevel=0.04)
    plate_at(b, (s * 3.86, 0.2, 9.2), (s, 0, 0.12), shield(1.7, 1.9, 1.25, 0.2, 0.0), 0.12, "paint", inset=0.16, mat2="paint2" if s < 0 else "paint")
    with b.xf(facing((s * 3.25, -0.98, 9.2), (0, -1, 0))):
        rivets(b, [(-0.4, 0.4), (0.4, 0.4), (-0.4, -0.4), (0.4, -0.4)], 0.045, 0.04)
    with b.xf(facing((s * 3.25, 1.38, 9.2), (0, 1, 0))):
        vent(b, 1.0, 0.6, n=4, depth=0.1, bar=0.06)
    b.box((s * 3.25, 0.2, 8.5), (1.26, 2.34, 0.08), "hazard" if s > 0 else "metal", bevel=0.0, smooth=False)
    strut(b, (s * 3.0, 0.2, 8.6), el, 0.4)
    taper(b, (s * 3.0, 0.25, 8.3), (s * 3.05, 0.5, 7.2), 0.9, 1.0, 0.8, 0.9, "dark", ch=0.15)
    piston(b, (s * 3.05, -0.45, 8.5), (s * 3.05, 0.0, 7.2), 0.11)
    if s > 0:
        weld(b, [(3.5, -0.9, 8.7), (3.5, 0.6, 8.75)], 0.045)


def cannon_arm(b):
    """The right forearm: a long-barrelled cannon. Coordinates are the machine's right side (-X)."""
    el = X(-1, ELBOW)
    joint(b, el, 0.62, 0.85, axis="X")
    b.box((-3.05, -0.35, 6.75), (1.15, 2.7, 1.25), "paint", bevel=0.06)
    plate_at(b, (-3.64, -0.35, 6.75), (-1, 0, 0), rect(2.3, 1.0, 0.16), 0.1, "paint", inset=0.14, mat2="paint2")
    # Recoil sleeve, barrel, muzzle brake.
    b.cylinder((-3.05, -2.25, 6.75), 0.36, 1.2, "dark", axis="Y", seg=18, bevel=0.03)
    b.cylinder((-3.05, -2.95, 6.75), 0.3, 0.3, "hazard", axis="Y", seg=18)
    b.cylinder((-3.05, -3.55, 6.75), 0.2, 1.5, "metal", axis="Y", seg=16)
    b.box((-3.05, -4.4, 6.75), (0.62, 0.6, 0.5), "dark", bevel=0.05)
    for k in range(3):
        b.box((-3.05, -4.25 - 0.14 * k, 6.75), (0.66, 0.05, 0.3), "metal", bevel=0.0, smooth=False)
    # Ammunition drum above the receiver, with a feed chute down to the breech.
    b.cylinder((-3.05, 0.35, 7.65), 0.55, 1.3, "metal", axis="X", seg=20, bevel=0.04)
    b.cylinder((-3.05, 0.35, 7.65), 0.3, 1.36, "dark", axis="X", seg=12)
    b.tube([(-3.05, -0.2, 7.45), (-3.05, -0.75, 7.3), (-3.05, -0.95, 7.05)], 0.16, "cable", seg=8)
    b.box((-3.05, 0.95, 6.75), (0.9, 0.5, 0.9), "dark", bevel=0.05)
    piston(b, (-2.6, 0.3, 7.3), (-2.6, -1.3, 7.25), 0.08)


def claw_arm(b):
    """The left forearm: a manipulator claw behind a tall shield plate."""
    el = X(1, ELBOW)
    joint(b, el, 0.62, 0.85, axis="X")
    b.box((3.05, -0.35, 6.7), (1.0, 2.5, 1.1), "paint", bevel=0.06)
    # Shield: a tall plate on the outer side, patched and riveted.
    plate_at(b, (3.62, -0.45, 6.9), (1, 0, 0.08), shield(1.9, 1.2, 3.0, 0.25, 0.0), 0.16, "paint", inset=0.2, mat2="paint2")
    with b.xf(facing((3.8, -0.45, 6.9), (1, 0, 0.08))):
        rivets(b, [(-0.55, 1.0), (0.55, 1.0), (0.0, -1.1)], 0.05, 0.04)
        b.box((0.0, -0.02, 0.75), (1.3, 0.03, 0.22), "hazard", bevel=0.0, smooth=False)
    # Wrist and three fingers.
    b.cylinder((3.05, -1.85, 6.7), 0.42, 0.5, "dark", axis="Y", seg=16, bevel=0.04)
    for k, a in enumerate((-38, 0, 38)):
        ar = math.radians(a)
        cx, cz = 3.05 + 0.32 * math.sin(ar), 6.7 - 0.32 * math.cos(ar) * 0.6
        b.hull([(cx - 0.14, -2.05, cz + 0.16), (cx + 0.14, -2.05, cz + 0.16), (cx - 0.14, -2.05, cz - 0.16), (cx + 0.14, -2.05, cz - 0.16),
                (cx * 0.999, -2.75, 6.7 - 0.05), (cx * 0.999, -2.75, 6.7 + 0.05)], "metal", bevel=0.02)
    piston(b, (2.7, 0.4, 7.25), (2.7, -1.2, 7.2), 0.08)
    b.box((3.05, 0.75, 6.7), (0.85, 0.5, 0.85), "dark", bevel=0.05)


# ---------------------------------------------------------------------------------------------------------
# Legs: reverse-knee, with the thigh going forward to the knee and the shin back to the ankle


def thigh(b, s):
    with side(b, s):
        strut(b, HIP, KNEE, 0.5)
        taper(b, (1.5, -0.15, 4.0), (1.45, 0.2, 5.35), 1.25, 1.3, 1.35, 1.45, "dark", ch=0.2)
        # Outer armour, bolted over the beam.
        plate_at(b, (2.2, -0.3, 4.55), (1, 0, 0.1), shield(1.7, 2.1, 2.3, 0.24, 0.0), 0.15, "paint", inset=0.18, mat2="paint2")
        # Two hydraulic hoses down the back of the thigh, clipped to the beam.
        b.tube([(1.2, 0.75, 5.2), (1.15, 0.5, 4.5), (1.25, -0.25, 3.95)], 0.07, "cable", seg=6)
        b.tube([(1.8, 0.78, 5.2), (1.85, 0.45, 4.4), (1.8, -0.2, 3.9)], 0.06, "cable", seg=6)
        b.box((1.5, 0.62, 4.6), (0.95, 0.12, 0.2), "metal", bevel=0.02)
        # Front armour following the thigh down to the knee.
        plate_at(b, (1.5, -0.82, 4.75), (0, -0.93, -0.36), shield(1.25, 0.95, 1.7, 0.16, 0.0), 0.13, "paint")
        piston(b, (1.45, 0.75, 5.3), (1.5, -0.3, 3.95), 0.12)
        with b.xf(facing((2.36, -0.3, 4.55), (1, 0, 0.1))):
            rivets(b, [(-0.5, 0.7), (0.5, 0.7), (-0.6, -0.7), (0.6, -0.7)], 0.05, 0.04)
        if s < 0:
            weld(b, [(2.38, -0.75, 4.1), (2.38, 0.15, 4.15)], 0.05)


def shin(b, s):
    with side(b, s):
        joint(b, KNEE, 0.66, 0.85, axis="X")
        strut(b, KNEE, ANKLE, 0.46)
        taper(b, (1.58, 0.3, 1.35), (1.55, -0.85, 3.25), 1.05, 1.1, 1.25, 1.3, "dark", ch=0.18)
        # Knee cap.
        plate_at(b, (1.55, -1.72, 3.55), (0, -1, 0.1), shield(1.15, 1.45, 1.3, 0.22, 0.0), 0.14, "paint", inset=0.14)
        # A brake line along the inside of the shin.
        b.tube([(1.02, -0.6, 3.2), (1.0, 0.0, 2.3), (1.08, 0.5, 1.4)], 0.05, "cable", seg=6)
        # Shin guard down the front.
        plate_at(b, (1.57, -0.42, 2.3), (0, -0.83, -0.56), shield(1.05, 1.35, 1.9, 0.18, 0.0), 0.12, "paint")
        # Calf: a radiator stack and a small vernier thruster.
        fins(b, (1.58, 1.02, 1.75), 7, (0.9, 0.3, 0.05), 0.2, "Z")
        b.box((1.58, 0.85, 2.3), (1.0, 0.35, 1.6), "metal", bevel=0.03)
        piston(b, (1.55, -0.35, 3.3), (1.58, 0.75, 1.5), 0.1)


def foot(b, s):
    with side(b, s):
        joint(b, ANKLE, 0.5, 0.9, axis="X")
        taper(b, (1.6, 0.25, 0.0), (1.6, 0.4, 0.9), 1.75, 2.5, 1.3, 1.7, "dark", ch=0.22, bevel=0.04)
        # Two splayed toes and a heel spur.
        for dx, yaw in ((-0.42, 10), (0.42, -10)):
            with b.xf(tr(1.6 + dx, -0.75, 0.0) @ rot("Z", yaw)):
                b.hull([(-0.38, 0.0, 0.0), (0.38, 0.0, 0.0), (-0.34, 0.0, 0.7), (0.34, 0.0, 0.7),
                        (-0.3, -1.9, 0.0), (0.3, -1.9, 0.0), (-0.22, -1.85, 0.34), (0.22, -1.85, 0.34)], "paint", bevel=0.03)
                b.box((0, -0.95, 0.74), (0.56, 1.2, 0.08), "metal", bevel=0.02)
                b.cylinder((0, -0.35, 0.8), 0.14, 0.5, "dark", axis="X", seg=10)
        b.hull([(1.3, 1.2, 0.0), (1.9, 1.2, 0.0), (1.35, 1.2, 0.6), (1.85, 1.2, 0.6),
                (1.42, 2.05, 0.0), (1.78, 2.05, 0.0), (1.48, 2.0, 0.28), (1.72, 2.0, 0.28)], "paint", bevel=0.03)
        plate_at(b, (1.6, -0.55, 0.88), (0, -0.35, 0.94), rect(1.2, 1.3, 0.18), 0.1, "paint2")
        b.cylinder((1.6, 0.55, 0.95), 0.36, 0.5, "metal", axis="X", seg=16, bevel=0.03)



def main():
    clear_scene()
    a = Assembly(SEED)
    pelvis(a.part("pelvis", PELVIS))
    waist(a.part("waist", WAIST, "pelvis"))
    chest(a.part("chest", CHEST, "waist"))
    head(a.part("head", NECK, "chest"))
    for tag, s in (("L", 1), ("R", -1)):
        upperarm(a.part(f"upperarm.{tag}", X(s, SHOULDER), "chest"), s)
        thigh(a.part(f"thigh.{tag}", X(s, HIP), "pelvis"), s)
        shin(a.part(f"shin.{tag}", X(s, KNEE), f"thigh.{tag}"), s)
        foot(a.part(f"foot.{tag}", X(s, ANKLE), f"shin.{tag}"), s)
    cannon_arm(a.part("forearm.R", X(-1, ELBOW), "upperarm.R"))
    claw_arm(a.part("forearm.L", X(1, ELBOW), "upperarm.L"))
    a.socket("socket.muzzle", MUZZLE, "forearm.R")
    a.socket("socket.claw", (3.05, -2.8, 6.7), "forearm.L")
    a.socket("socket.cockpit", (1.25, -1.9, 8.4), "chest")
    a.socket("socket.eye", (-0.55, -1.1, 10.27), "head")
    a.socket("socket.pod", (1.95, -1.0, 10.2), "chest")
    a.socket("socket.beacon", (-1.95, 0.92, 12.1), "chest")
    for tag, s in (("L", 1), ("R", -1)):
        a.socket(f"socket.thrust.{tag}", (s * 0.95, 2.05, 6.35), "chest")
    root, objs = a.finish("mech.hero", {"height": 12.0, "seed": SEED, "model": "燧", "number": "S-01"},
                          ao_dist=1.6, ao_rays=12 if FAST else 40,
                          max_edge=0.9 if FAST else None)
    out = out_path(DEFAULT_OUT)
    if not FAST:
        bake_frame(objs, out)
    print(f"mech.hero: {a.tris(objs)} triangles in {len(a.parts)} parts")
    for name, o in objs.items():
        if o.type == "MESH":
            print(f"  {name}: {sum(len(p.vertices) - 2 for p in o.data.polygons)}")
    export_glb(out)


run(main)
