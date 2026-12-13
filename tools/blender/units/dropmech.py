"""空降机甲 (docs/05 M3 单位): the drop mech, 8.3 m tall and 4.2 m across.

Run: Blender -b --factory-startup -P tools/blender/units/dropmech.py -- [out.glb]

A landing machine: it comes down out of a dropship on four braking nozzles, so the pack on its back is
the biggest thing on it - a wide slab of thrusters with four bells pointing straight down under the
shoulders and two more on top for the last of the climb. The legs are built for the ground it will
hit: telescoping shock struts with corrugated boots and wide pads that spread the weight. Each
shoulder carries a hoist yoke with a lifting eye, and one of them has a supply canister slung under
it. The right arm is a short heavy breaching gun, the left is a clamp arm for cargo, so the machine
never reads as a walking turret.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin
sits on the ground under the centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect, shield, vent  # noqa: E402
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, taper  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/dropmech.glb")
SEED = 3502
RADIUS = 4.2
HEIGHT = 8.5

FOOT = (1.40, -0.10)
ANKLE = (1.32, -0.05, 1.90)
KNEE = (1.28, -0.10, 3.30)
HIP = (1.12, 0.00, 4.55)
SHOULDER = (1.34, 0.04, 6.10)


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
    b.cylinder(tuple(c), r * 0.84, w, "metal", axis=axis, seg=10)
    b.cylinder(tuple(c + Vector((s * (w / 2 - 0.04), 0, 0))), r, 0.12, "dark", axis=axis, seg=10)
    b.cylinder(tuple(c + Vector((s * (w / 2 + 0.05), 0, 0))), r * 0.60, 0.06, "visor", axis=axis, seg=10)


def pad(b, s):
    """The landing pad: a wide chamfered plate with a raised wear rim and three toe lugs."""
    x = s * FOOT[0]
    b.hull([(x - 0.62, -0.80, 0.16), (x + 0.62, -0.80, 0.16), (x + 0.62, 0.52, 0.16), (x - 0.62, 0.52, 0.16),
            (x - 0.44, -0.90, 0.00), (x + 0.44, -0.90, 0.00), (x + 0.44, 0.62, 0.00), (x - 0.44, 0.62, 0.00)],
           "dark", bevel=0.03)
    b.hull([(x - 0.48, -0.70, 0.22), (x + 0.48, -0.70, 0.22), (x + 0.48, 0.42, 0.22), (x - 0.48, 0.42, 0.22),
            (x - 0.34, -0.78, 0.18), (x + 0.34, -0.78, 0.18), (x + 0.34, 0.50, 0.18), (x - 0.34, 0.50, 0.18)],
           "metal", bevel=0.02)
    # Three toe lugs along the front edge, so the pad is not one slab.
    for dx in (-0.32, 0.32):
        b.box((x + dx, -0.84, 0.11), (0.26, 0.16, 0.22), "paint2", bevel=0.02, seg=1)
    b.box((x, -0.10, 0.30), (0.50, 0.70, 0.18), "dark", bevel=0.03, seg=1)


def leg(b, s):
    """One leg: the landing strut with its corrugated boot, the shin, the knee and the thigh."""
    x = s * FOOT[0]
    ankle = (s * ANKLE[0], ANKLE[1], ANKLE[2])
    knee = (s * KNEE[0], KNEE[1], KNEE[2])
    hip = (s * HIP[0], HIP[1], HIP[2])
    pad(b, s)
    # The shock strut: a corrugated boot over a polished rod.
    for i in range(4):
        b.cylinder((x, FOOT[1] + 0.02, 0.50 + i * 0.24), 0.34 - i * 0.026, 0.16, "dark", axis="Z", seg=10)
    b.cylinder((x, FOOT[1] + 0.02, 1.38), 0.16, 0.36, "metal", axis="Z", seg=10)
    b.cylinder((x, FOOT[1] + 0.02, 1.72), 0.26, 0.40, "metal", axis="Z", seg=10)
    b.cylinder((x, FOOT[1] + 0.02, 1.88), 0.30, 0.10, "dark", axis="Z", seg=10)
    # The ankle: the strut feeds into a joint, and the shin hangs off it.
    joint(b, ankle, 0.34, 0.52, "X", s)
    bone(b, ankle, knee, 0.66, 0.70, 0.78, 0.80, "dark", bevel=0.05)
    plate_at(b, (s * 1.60, -0.10, 2.60), (s, 0, 0), shield(0.90, 0.74, 1.30, 0.10, 0.0), 0.10, "paint", ch=0.04)
    plate_at(b, (s * 1.20, -0.52, 2.55), (0, -1, 0), shield(0.52, 0.44, 1.10, 0.08, 0.0), 0.09, "paint2", ch=0.03)
    # The leg thrusters: two ports on the back of the shin for the last metre of the drop.
    for zz, dx in ((1.46, 0.42), (2.32, 0.34)):
        with b.xf(tr(x + s * dx, 0.26, zz) @ rot("X", -34)):
            b.cylinder((0, 0.08, 0), 0.21, 0.34, "dark", axis="Y", seg=10)
            b.cylinder((0, 0.26, 0), 0.26, 0.09, "metal", axis="Y", seg=10)
            b.disc((0, 0.24, 0), 0.17, "thrust", seg=10)
    b.box((x + s * 0.44, 0.22, 1.86), (0.22, 0.34, 0.54), "paint2", bevel=0.03, seg=1)
    # The knee: a big drum with a cover plate.
    joint(b, knee, 0.40, 0.62, "X", s)
    b.hull([(s * 0.92, -0.30, 3.46), (s * 1.64, -0.30, 3.46), (s * 0.92, 0.10, 3.46), (s * 1.64, 0.10, 3.46),
            (s * 1.00, -0.24, 3.10), (s * 1.56, -0.24, 3.10), (s * 1.00, 0.06, 3.10), (s * 1.56, 0.06, 3.10)],
           "paint2", bevel=0.04)
    # The thigh, thicker than the shin.
    bone(b, knee, hip, 0.78, 0.84, 0.86, 0.90, "dark", bevel=0.05)
    plate_at(b, (s * 1.56, 0.02, 3.92), (s, 0, 0), shield(0.86, 0.74, 1.10, 0.10, 0.0), 0.10, "paint", ch=0.04)
    b.tube([(s * 1.44, -0.30, 3.60), (s * 1.40, -0.26, 4.24)], 0.07, "metal", seg=5)


def pelvis(b):
    """The waist: a wide block with a skirt of plates and a step under each hip."""
    b.hull([(-0.86, -0.62, 4.44), (0.86, -0.62, 4.44), (0.86, 0.62, 4.44), (-0.86, 0.62, 4.44),
            (-0.76, -0.56, 5.06), (0.76, -0.56, 5.06), (0.76, 0.56, 5.06), (-0.76, 0.56, 5.06)],
           "dark", bevel=0.06)
    b.box((0, 0.0, 4.66), (1.60, 1.20, 0.16), "paint2", bevel=0.04, seg=1)
    b.box((0, -0.66, 4.66), (1.10, 0.06, 0.07), "visor", bevel=0.0, smooth=False)
    for s in (-1, 1):
        # A boarding step under each hip, and the skirt plate over the thigh.
        b.box((s * 1.02, -0.50, 4.30), (0.62, 0.34, 0.10), "metal", bevel=0.0, smooth=False)
        plate_at(b, (s * 0.82, -0.34, 4.46), (s, 0, 0), shield(0.66, 0.54, 0.72, 0.08, 0.0), 0.08, "paint", ch=0.03)
    plate_at(b, (0, -0.62, 4.50), (0, -1, 0), shield(1.10, 0.86, 0.56, 0.08, 0.0), 0.08, "paint2", ch=0.03)


def torso(b):
    """The body: a broad chest in courses, with a hatch and a landing light."""
    pts = []
    for (z, hx, yf, yb) in ((5.00, 0.82, -0.60, 0.52), (5.72, 1.14, -0.86, 0.56), (6.48, 1.20, -0.54, 0.50)):
        pts += [(-hx, yf, z), (hx, yf, z), (hx, yb, z), (-hx, yb, z)]
    b.hull(pts, "paint", bevel=0.07)
    # The chest is three courses of plate, so it never reads as one wall.
    plate_at(b, (0, -0.80, 6.16), (0, -1, 0), shield(1.70, 1.30, 0.52, 0.10, 0.0), 0.12, "paint", ch=0.05)
    plate_at(b, (0, -0.74, 5.58), (0, -1, 0), shield(1.86, 1.44, 0.60, 0.10, 0.0), 0.12, "paint", ch=0.04)
    plate_at(b, (0, -0.58, 5.14), (0, -1, 0), rect(1.50, 0.34, c=0.08), 0.10, "paint2", ch=0.04)
    # The hatch in the upper chest and its strap.
    b.box((0, -0.90, 6.18), (0.86, 0.08, 0.30), "paint2", bevel=0.0, smooth=False)
    b.box((0, -0.95, 6.18), (0.90, 0.04, 0.06), "hazard", bevel=0.0, smooth=False)
    # Flank plates with intake grilles.
    for s in (-1, 1):
        plate_at(b, (s * 1.16, -0.04, 5.80), (s, 0, 0), shield(0.70, 0.86, 1.10, 0.10, 0.0), 0.10, "paint", ch=0.04)
        with b.xf(tr(s * 1.20, 0.02, 5.76) @ rot("Z", s * 90)):
            vent(b, 0.62, 0.44, n=3, depth=0.10, bar=0.06)
    # The landing light under the chest.
    b.cylinder((0, -0.72, 5.02), 0.18, 0.20, "metal", axis="Y", seg=10)
    b.cylinder((0, -0.80, 5.02), 0.13, 0.06, "lamp", axis="Y", seg=10)


def head(b):
    """A low wide cockpit head set into a heavy collar, with a single visor band."""
    b.hull([(-0.66, -0.54, 6.44), (0.66, -0.54, 6.44), (0.66, 0.48, 6.44), (-0.66, 0.48, 6.44),
            (-0.56, -0.48, 6.70), (0.56, -0.48, 6.70), (0.56, 0.44, 6.70), (-0.56, 0.44, 6.70)],
           "paint2", bevel=0.05)
    pts = []
    for (z, hx, yf, yb) in ((6.66, 0.58, -0.56, 0.44), (7.02, 0.50, -0.44, 0.36), (7.22, 0.34, -0.24, 0.26)):
        pts += [(-hx, yf, z), (hx, yf, z), (hx, yb, z), (-hx, yb, z)]
    b.hull(pts, "paint", bevel=0.05)
    b.box((0, -0.50, 6.96), (0.78, 0.06, 0.20), "visor", bevel=0.0, smooth=False)
    b.box((0, -0.47, 7.12), (0.90, 0.09, 0.07), "metal", bevel=0.0, smooth=False)
    b.box((0, -0.40, 7.26), (0.56, 0.30, 0.08), "paint2", bevel=0.0, smooth=False)
    # A whip aerial and a lamp on the cheek.
    b.tube([(0.40, 0.30, 7.10), (0.46, 0.38, 7.90), (0.44, 0.34, 8.24)], 0.022, "metal", seg=4)
    b.cylinder((0.44, 0.34, 8.28), 0.035, 0.08, "glow", axis="Z", seg=6)
    for s in (-1, 1):
        b.cylinder((s * 0.56, -0.30, 6.86), 0.07, 0.10, "metal", axis="X", seg=8)


def pack(b):
    """The thruster pack: the biggest thing on the machine, with four braking bells under it."""
    # The pack body, wider than the shoulders of the torso.
    b.hull([(-1.16, 0.44, 5.40), (1.16, 0.44, 5.40), (1.16, 1.50, 5.40), (-1.16, 1.50, 5.40),
            (-0.94, 0.56, 7.22), (0.94, 0.56, 7.22), (0.94, 1.28, 7.22), (-0.94, 1.28, 7.22)],
           "paint", bevel=0.06)
    b.box((0, 0.94, 7.26), (1.60, 0.76, 0.14), "paint2", bevel=0.04, seg=1)
    b.box((0, 0.94, 7.40), (0.80, 0.50, 0.16), "paint", bevel=0.03, seg=1)
    # The four braking bells, slung under the rear of the pack where they can be seen.
    for sx in (-1, 1):
        for yy in (1.02, 1.42):
            b.cylinder((sx * 0.58, yy, 5.40), 0.20, 0.34, "dark", axis="Z", seg=10)
            with b.xf(tr(sx * 0.58, yy, 5.26) @ rot("X", -32)):
                b.nozzle((0, 0, 0), 0.16, 0.28, 0.48, "dark", inner="thrust", axis="-Z", seg=8, wall=0.04)
    # One bell on top of the pack for the last of the climb.
    with b.xf(tr(0, 1.00, 7.44) @ rot("X", -26)):
        b.nozzle((0, 0, 0), 0.17, 0.28, 0.46, "dark", inner="thrust", axis="Y", seg=9, wall=0.04)
    # Radiator fins down each flank of the pack.
    for s in (-1, 1):
        for i in range(3):
            b.box((s * 1.10, 0.74 + i * 0.22, 6.44), (0.10, 0.07, 1.30), "metal", bevel=0.0, smooth=False)
    # A fuel line running up the pack, and a warning stripe across the back.
    b.tube([(0.92, 0.50, 5.30), (0.88, 0.56, 6.60)], 0.05, "cable", seg=4)
    b.box((0, 1.40, 6.20), (1.60, 0.06, 0.20), "hazard", bevel=0.0, smooth=False)
    b.box((0, 1.44, 6.80), (0.60, 0.08, 0.26), "screen", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        b.box((sx * 0.86, 1.42, 6.86), (0.12, 0.12, 1.30), "metal", bevel=0.0, smooth=False)
    b.box((0, 1.44, 5.86), (1.10, 0.10, 0.08), "metal", bevel=0.0, smooth=False)


def hardpoint(b, s):
    """The hoist yoke and lifting eye on a shoulder, and the canister slung under the left one."""
    x = s * SHOULDER[0]
    z = 6.62
    b.hull([(x - 0.10, 0.14, z), (x + 0.10, 0.14, z), (x - 0.10, 0.50, z), (x + 0.10, 0.50, z),
            (x - 0.07, 0.18, z + 0.42), (x + 0.07, 0.18, z + 0.42), (x - 0.07, 0.46, z + 0.42), (x + 0.07, 0.46, z + 0.42)],
           "metal", bevel=0.02)
    # The lifting eye: a ring standing in the frame of the yoke.
    b.ring((x, 0.26, z + 0.34), 0.11, 0.19, 0.10, "metal", seg=12)
    b.cylinder((x, 0.24, z + 0.06), 0.07, 0.18, "metal", axis="Z", seg=8)
    if s < 0:
        # A supply canister slung under the eye, so the hard point shows what it is for.
        b.cylinder((x, 0.30, 5.90), 0.24, 0.86, "paint2", axis="Z", seg=10)
        b.cylinder((x, 0.30, 6.36), 0.26, 0.10, "metal", axis="Z", seg=10)
        b.cylinder((x, 0.30, 5.44), 0.26, 0.10, "metal", axis="Z", seg=10)
        b.tube([(x, 0.30, z + 0.30), (x, 0.30, 6.38)], 0.035, "cable", seg=5)
        b.box((x, 0.05, 5.94), (0.18, 0.06, 0.34), "visor", bevel=0.0, smooth=False)


def gun_arm(b):
    """The right arm: a short heavy breaching gun, held down and forward."""
    shoulder = (SHOULDER[0], SHOULDER[1], SHOULDER[2])
    elbow = (1.62, -0.14, 5.16)
    wrist = (1.54, -0.44, 4.52)
    joint(b, shoulder, 0.36, 0.56, "X", 1)
    bone(b, shoulder, elbow, 0.54, 0.58, 0.48, 0.52, "dark", bevel=0.04)
    joint(b, elbow, 0.30, 0.44, "X", 1)
    bone(b, elbow, wrist, 0.48, 0.52, 0.44, 0.48, "dark", bevel=0.04)
    # The gun: a boxy receiver and a short barrel with a heavy brake.
    b.box((1.52, -0.62, 4.34), (0.52, 0.68, 0.56), "paint", bevel=0.05, seg=1)
    b.box((1.52, -0.66, 4.62), (0.44, 0.52, 0.10), "paint2", bevel=0.0, smooth=False)
    b.tube([(1.52, -0.92, 4.34), (1.52, -1.72, 4.30)], 0.13, "metal", seg=12)
    b.cylinder((1.52, -1.82, 4.30), 0.20, 0.32, "paint2", axis="Y", seg=10)
    for i in range(4):
        b.box((1.52, -1.82, 4.30), (0.44, 0.11, 0.05), "dark", bevel=0.0, smooth=False)
    b.disc((1.52, -1.99, 4.30), 0.14, "visor", seg=12)
    # The ammunition drum and the feed belt.
    b.cylinder((1.52, -0.44, 4.10), 0.22, 0.34, "paint2", axis="X", seg=10)
    b.tube([(1.52, -0.44, 4.20), (1.52, -0.66, 4.22)], 0.05, "cable", seg=4)
    b.box((1.78, -0.60, 4.36), (0.06, 0.30, 0.10), "visor", bevel=0.0, smooth=False)


def clamp_arm(b):
    """The left arm: a clamp for cargo and boarding, open at the end."""
    shoulder = (-SHOULDER[0], SHOULDER[1], SHOULDER[2])
    elbow = (-1.60, -0.12, 5.18)
    wrist = (-1.48, -0.42, 4.60)
    joint(b, shoulder, 0.34, 0.52, "X", -1)
    bone(b, shoulder, elbow, 0.52, 0.56, 0.46, 0.50, "dark", bevel=0.04)
    joint(b, elbow, 0.29, 0.42, "X", -1)
    bone(b, elbow, wrist, 0.46, 0.50, 0.42, 0.46, "dark", bevel=0.04)
    # The wrist block and three fingers that curl forward.
    b.box((-1.46, -0.52, 4.48), (0.44, 0.40, 0.40), "paint2", bevel=0.04, seg=1)
    for dx, ang in ((-0.24, -24), (0.24, 24)):
        with b.xf(tr(-1.46 + dx, -0.70, 4.44) @ rot("Z", ang)):
            b.box((0, -0.28, 0.02), (0.14, 0.56, 0.16), "metal", bevel=0.02, seg=1)
            b.box((0, -0.54, 0.02), (0.12, 0.22, 0.13), "dark", bevel=0.02, seg=1)
    b.box((-1.46, -0.74, 4.62), (0.26, 0.08, 0.10), "visor", bevel=0.0, smooth=False)


def build(b):
    for s in (-1, 1):
        leg(b, s)
    pelvis(b)
    torso(b)
    head(b)
    pack(b)
    for s in (-1, 1):
        hardpoint(b, s)
    gun_arm(b)
    clamp_arm(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.dropmech", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=1.0, max_edge=2.6)


run(main)
