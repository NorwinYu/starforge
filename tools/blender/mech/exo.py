"""驾驶员的外骨骼 (docs/02 §3, docs/05 M2): the player's own body on foot, 1.95 m tall, as a moving assembly.

Run: Blender -b --factory-startup -P tools/blender/mech/exo.py -- [out.glb]

The pilot left the machine: a person in a hard flight suit inside an exo-frame that carries the weight, with
a helmet and a lit visor, a reactor pack on the spine with two jump nozzles, and lines of light down the
limbs and the spine. The frame is what lets a body run and jump over what is low (docs/02 §3).

Blender space is Z up and the model faces -Y, so its left is +X; the glTF exporter turns that into Y up,
facing +Z. Rigid parts in a hierarchy, each with its joint as origin, built standing at rest: game/render/
gait.ts poses them joint by joint, exactly as it poses the command machine. The part names are the machine's.

SEED is read by tools/assets/build.mjs. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect  # noqa: E402
from lib.export import export_glb, out_path, run  # noqa: E402
from lib.kit import Assembly, clear_scene  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/mech/exo.glb")
SEED = 2211
FAST = os.environ.get("SF_FAST") == "1"

# Joints on the left side; the right side mirrors x. The knee sits forward of the hip and the ankle, so the
# leg has slack to reach with, as the machine's does.
HIP = (0.105, 0.0, 0.98)
KNEE = (0.105, -0.07, 0.56)
ANKLE = (0.105, 0.02, 0.12)
PELVIS = (0.0, 0.0, 1.0)
WAIST = (0.0, 0.0, 1.10)
CHEST = (0.0, 0.0, 1.22)
NECK = (0.0, 0.0, 1.56)
SHOULDER = (0.25, 0.0, 1.44)
ELBOW = (0.27, -0.02, 1.16)
HAND = (0.29, -0.05, 0.93)
MUZZLE = (-0.29, -0.30, 0.96)


def X(s, p):
    return (s * p[0], p[1], p[2])


def bone(b, a, c, w0, d0, w1, d1, mat="cloth", ch=0.0, bevel=0.012, up=(0, 0, 1)):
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
        cx = min(ch, w / 2 - 0.002)
        cy = min(ch, d / 2 - 0.002)
        for sx in (-1, 1):
            for sy in (-1, 1):
                if ch > 0:
                    pts.append(o + x * (sx * (w / 2 - cx)) + y * (sy * d / 2))
                    pts.append(o + x * (sx * w / 2) + y * (sy * (d / 2 - cy)))
                else:
                    pts.append(o + x * (sx * w / 2) + y * (sy * d / 2))
    b.hull(pts, mat, bevel)


def drum(b, c, r, w, mat="dark", cap="metal"):
    """A pivot: a dark barrel between two bright caps."""
    b.cylinder(c, r * 0.85, w, mat, axis="X", seg=14)
    for s in (-1, 1):
        b.cylinder((c[0] + s * (w / 2 - 0.006), c[1], c[2]), r, 0.012, cap, axis="X", seg=14)
        b.cylinder((c[0] + s * (w / 2 + 0.003), c[1], c[2]), r * 0.45, 0.008, mat, axis="X", seg=10)


def strut(b, a, c, r=0.016, mat="metal"):
    """One bar of the exo-frame, with a collar at each end."""
    b.tube([a, c], r, mat, seg=6)
    a, c = Vector(a), Vector(c)
    for p in (a, c):
        d = (c - a).normalized()
        b.tube([p - d * 0.012, p + d * 0.012], r * 1.5, "dark", seg=6)


def line(b, c, size, normal="X"):
    """A line of light: a thin emissive strip set into a face."""
    b.box(c, size, "glow", bevel=0.0, smooth=False)


# ---------------------------------------------------------------------------------------------------------
# Pelvis, waist, chest, head


def pelvis(b):
    bone(b, (0, 0.0, 0.90), (0, 0.0, 1.06), 0.30, 0.20, 0.34, 0.23, "dark", bevel=0.012)
    # The belt, its buckle light, and the frame's hip yokes.
    b.box((0, 0.0, 1.045), (0.37, 0.26, 0.045), "metal", bevel=0.008)
    line(b, (0, -0.134, 1.045), (0.09, 0.012, 0.028))
    for s in (-1, 1):
        drum(b, X(s, HIP), 0.07, 0.11)
        b.box((s * 0.165, 0.0, 1.0), (0.03, 0.16, 0.12), "paint", bevel=0.006)
    # The frame's spine root at the back, and a pouch on the left hip.
    b.box((0, 0.125, 1.0), (0.07, 0.04, 0.14), "metal", bevel=0.006)
    b.box((0.185, -0.02, 0.95), (0.04, 0.11, 0.10), "cloth", bevel=0.006)


def waist(b):
    bone(b, (0, 0.0, 1.05), (0, 0.0, 1.21), 0.33, 0.22, 0.39, 0.25, "cloth", bevel=0.012)
    # The frame's lumbar bar and the light that runs up the spine.
    b.box((0, 0.128, 1.13), (0.06, 0.035, 0.17), "metal", bevel=0.006)
    line(b, (0, 0.148, 1.13), (0.022, 0.01, 0.13))
    # Ribs of the suit, front and sides.
    for k in range(3):
        b.box((0, -0.118, 1.09 + 0.04 * k), (0.26, 0.02, 0.014), "dark", bevel=0.0, smooth=False)


def chest(b):
    bone(b, (0, 0.0, 1.19), (0, -0.01, 1.50), 0.40, 0.27, 0.50, 0.30, "cloth", bevel=0.015)
    # The hard chest block, with its lit core and the reading strip above it.
    b.hull([(-0.24, -0.20, 1.19), (0.24, -0.20, 1.19), (-0.24, -0.20, 1.47), (0.24, -0.20, 1.47),
            (-0.17, -0.10, 1.45), (0.17, -0.10, 1.45), (-0.17, -0.10, 1.23), (0.17, -0.10, 1.23)],
           "paint", bevel=0.015)
    line(b, (0, -0.207, 1.29), (0.16, 0.02, 0.034))
    b.box((0, -0.207, 1.38), (0.25, 0.02, 0.026), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        # The shoulder straps and the pads that break the flat sides of the suit.
        b.box((s * 0.14, 0.0, 1.485), (0.08, 0.32, 0.04), "paint", bevel=0.006)
        b.box((s * 0.14, 0.155, 1.34), (0.08, 0.04, 0.27), "paint", bevel=0.006)
        b.hull([(s * 0.16, -0.14, 1.51), (s * 0.40, -0.11, 1.47), (s * 0.40, 0.11, 1.47), (s * 0.16, 0.14, 1.51),
                (s * 0.19, -0.10, 1.35), (s * 0.37, -0.08, 1.34), (s * 0.37, 0.08, 1.34), (s * 0.19, 0.10, 1.35)],
               "paint2", bevel=0.012)
        # A frame bar from the shoulder yoke down to the hip yoke, outside the ribs.
        strut(b, (s * 0.215, 0.06, 1.46), (s * 0.185, 0.07, 1.20))
        line(b, (s * 0.222, 0.035, 1.33), (0.012, 0.02, 0.20))
        # The shoulder yokes the arms hang from.
        drum(b, X(s, SHOULDER), 0.065, 0.09)
    # The collar, folded up against the neck.
    b.box((0, 0.0, 1.51), (0.30, 0.26, 0.05), "dark", bevel=0.006)
    # The reactor pack: a wedge on the spine, radiator fins across it, a light down the middle.
    b.hull([(-0.16, 0.13, 1.15), (0.16, 0.13, 1.15), (-0.16, 0.29, 1.15), (0.16, 0.29, 1.15),
            (-0.13, 0.15, 1.53), (0.13, 0.15, 1.53), (-0.13, 0.25, 1.53), (0.13, 0.25, 1.53)],
           "dark", bevel=0.012)

    def back(z):
        """How far back the pack's rear face is at a height: it leans in as it climbs."""
        return 0.29 - 0.04 * (z - 1.15) / 0.38

    for i in range(4):
        z = 1.22 + i * 0.07
        b.box((0, back(z) - 0.02, z), (0.31, 0.10, 0.022), "metal", bevel=0.0, smooth=False)
    line(b, (0, back(1.50) + 0.006, 1.50), (0.14, 0.012, 0.035))
    # A rod of light laid along the fin tips: the line the pilot is seen by, from behind.
    b.tube([(0, back(1.19) + 0.036, 1.19), (0, back(1.46) + 0.036, 1.46)], 0.013, "glow", seg=6)
    for s in (-1, 1):
        # Jump nozzles under the pack, opening down and back.
        b.cylinder((s * 0.09, 0.24, 1.13), 0.04, 0.06, "metal", axis="Z", seg=10, r2=0.028)
        b.cylinder((s * 0.09, 0.24, 1.10), 0.026, 0.012, "thrust", axis="Z", seg=10)
        b.tube([(s * 0.10, 0.25, 1.49), (s * 0.16, 0.17, 1.45)], 0.014, "cable", seg=5)
    # The neck.
    b.cylinder((0, 0.0, 1.55), 0.08, 0.09, "dark", axis="Z", seg=10)


def head(b):
    """The helmet: a faceted shell with a wide lit visor and a crest along the top."""
    b.hull([(-0.115, -0.11, 1.59), (0.115, -0.11, 1.59), (-0.115, 0.12, 1.59), (0.115, 0.12, 1.59),
            (-0.105, -0.10, 1.68), (0.105, -0.10, 1.68), (-0.105, 0.11, 1.68), (0.105, 0.11, 1.68)],
           "paint", bevel=0.012)
    b.hull([(-0.125, -0.145, 1.66), (0.125, -0.145, 1.66), (-0.125, 0.135, 1.66), (0.125, 0.135, 1.66),
            (-0.095, -0.105, 1.90), (0.095, -0.105, 1.90), (-0.095, 0.095, 1.90), (0.095, 0.095, 1.90)],
           "paint", bevel=0.018)
    b.box((0, -0.135, 1.735), (0.215, 0.06, 0.085), "visor", bevel=0.0, smooth=False)
    b.box((0, -0.15, 1.80), (0.235, 0.05, 0.03), "dark", bevel=0.0, smooth=False)
    b.hull([(-0.03, -0.08, 1.84), (0.03, -0.08, 1.84), (-0.03, 0.10, 1.84), (0.03, 0.10, 1.84),
            (-0.02, -0.02, 1.91), (0.02, -0.02, 1.91), (0.02, 0.04, 1.91), (-0.02, 0.04, 1.91)],
           "paint2", bevel=0.0)
    # The boom mic, the lamp on the side and a short aerial on the pack side of the helmet.
    b.tube([(0.10, -0.12, 1.72), (0.12, -0.16, 1.66), (0.07, -0.14, 1.63)], 0.012, "metal", seg=5)
    b.cylinder((0.12, -0.02, 1.82), 0.032, 0.05, "metal", axis="X", seg=8)
    b.cylinder((0.148, -0.02, 1.82), 0.022, 0.02, "lamp", axis="X", seg=8)
    b.tube([(-0.09, 0.10, 1.86), (-0.10, 0.13, 1.99)], 0.008, "cable", seg=5)
    line(b, (0, 0.118, 1.76), (0.12, 0.012, 0.02))


# ---------------------------------------------------------------------------------------------------------
# Arms


def upperarm(b, s):
    sh, el = X(s, SHOULDER), X(s, ELBOW)
    bone(b, (s * 0.255, 0.0, 1.44), el, 0.15, 0.16, 0.12, 0.13, "cloth", bevel=0.012)
    # The pauldron: a chamfered wedge over the shoulder.
    b.hull([(s * 0.20, -0.11, 1.50), (s * 0.34, -0.09, 1.47), (s * 0.34, 0.09, 1.47), (s * 0.20, 0.11, 1.50),
            (s * 0.22, -0.08, 1.37), (s * 0.33, -0.07, 1.36), (s * 0.33, 0.07, 1.36), (s * 0.22, 0.08, 1.37)],
           "paint2", bevel=0.012)
    # The frame's bar down the outside of the arm, and the light along it.
    strut(b, (s * 0.325, 0.0, 1.40), (s * 0.335, -0.02, 1.19), 0.014)
    line(b, (s * 0.338, -0.005, 1.30), (0.012, 0.02, 0.14))
    b.cylinder(el, 0.05, 0.13, "dark", axis="X", seg=10)


def forearm(b, s, weapon):
    """The forearm with its gauntlet; the right one carries the sidearm, muzzle forward."""
    el = X(s, ELBOW)
    hand = X(s, HAND) if not weapon else (-0.29, -0.16, 0.95)
    drum(b, el, 0.052, 0.13)
    bone(b, el, hand, 0.12, 0.13, 0.10, 0.11, "cloth", bevel=0.0)
    # The gauntlet: a hard shell over the outside of the forearm.
    plate_at(b, (hand[0] + s * 0.055, hand[1] + 0.05, hand[2] + 0.12), (s, 0, 0.1), rect(0.11, 0.16, c=0.02), 0.03, "paint", ch=0.008)
    line(b, (hand[0] + s * 0.088, hand[1] + 0.05, hand[2] + 0.12), (0.01, 0.02, 0.10))
    b.box(hand, (0.085, 0.09, 0.10), "dark", bevel=0.0, smooth=False)
    if weapon:
        b.box((-0.29, -0.20, 0.97), (0.045, 0.17, 0.07), "metal", bevel=0.0, smooth=False)
        b.box((-0.29, -0.30, 0.97), (0.035, 0.04, 0.045), "dark", bevel=0.0, smooth=False)
        bone(b, (-0.29, -0.17, 0.94), (-0.285, -0.14, 0.86), 0.045, 0.08, 0.045, 0.08, "dark", bevel=0.0)
        b.box((-0.29, -0.26, 0.94), (0.02, 0.05, 0.02), "dark", bevel=0.0, smooth=False)
        line(b, (-0.318, -0.23, 1.012), (0.01, 0.08, 0.018))
    else:
        # A wrist reader on the left arm.
        b.box((hand[0], hand[1] - 0.06, hand[2] + 0.14), (0.07, 0.02, 0.05), "screen", bevel=0.0, smooth=False)


# ---------------------------------------------------------------------------------------------------------
# Legs: the frame's bars run down the outside, the lights down the front


def thigh(b, s):
    hip, knee = X(s, HIP), X(s, KNEE)
    drum(b, hip, 0.07, 0.11)
    bone(b, (s * 0.105, 0.0, 0.96), (s * 0.105, -0.065, 0.58), 0.19, 0.21, 0.15, 0.17, "cloth", bevel=0.012)
    # The thigh plate down the front, the strap round it.
    plate_at(b, (s * 0.105, -0.135, 0.80), (0, -1, -0.12), rect(0.15, 0.24, c=0.03), 0.035, "paint", ch=0.01)
    line(b, (s * 0.105, -0.158, 0.80), (0.02, 0.01, 0.16))
    b.box((s * 0.105, -0.03, 0.90), (0.22, 0.24, 0.04), "dark", bevel=0.0, smooth=False)
    # The frame's bar down the outside of the thigh, with its actuator.
    strut(b, (s * 0.215, 0.0, 0.95), (s * 0.195, -0.06, 0.60), 0.016)
    b.tube([(s * 0.205, 0.03, 0.90), (s * 0.19, -0.02, 0.66)], 0.022, "dark", seg=8)
    if s < 0:
        # The empty holster on the right thigh.
        b.box((-0.155, -0.09, 0.86), (0.06, 0.09, 0.17), "dark", bevel=0.006)


def shin(b, s):
    knee, ankle = X(s, KNEE), X(s, ANKLE)
    drum(b, knee, 0.062, 0.13)
    bone(b, (s * 0.105, -0.06, 0.55), (s * 0.105, 0.015, 0.14), 0.15, 0.17, 0.12, 0.14, "cloth", bevel=0.012)
    # The knee cap over the joint.
    b.hull([(s * 0.105 - 0.085, -0.155, 0.50), (s * 0.105 + 0.085, -0.155, 0.50),
            (s * 0.105 - 0.085, -0.06, 0.50), (s * 0.105 + 0.085, -0.06, 0.50),
            (s * 0.105 - 0.075, -0.15, 0.66), (s * 0.105 + 0.075, -0.15, 0.66),
            (s * 0.105 - 0.075, -0.07, 0.66), (s * 0.105 + 0.075, -0.07, 0.66)],
           "paint", bevel=0.012)
    line(b, (s * 0.105, -0.162, 0.58), (0.09, 0.012, 0.025))
    # The shin plate and the light down it.
    plate_at(b, (s * 0.105, -0.095, 0.33), (0, -1, 0.16), rect(0.13, 0.24, c=0.03), 0.03, "paint", ch=0.01)
    line(b, (s * 0.105, -0.112, 0.33), (0.02, 0.01, 0.17))
    # The frame's bar down the outside of the shin and the calf actuator behind it.
    strut(b, (s * 0.19, -0.06, 0.53), (s * 0.175, 0.02, 0.16), 0.014)
    b.tube([(s * 0.105, 0.06, 0.50), (s * 0.105, 0.085, 0.20)], 0.026, "dark", seg=8)


def foot(b, s):
    """A hard boot: sole, armoured toe, ankle block and a lit cuff."""
    x = s * 0.105
    drum(b, X(s, ANKLE), 0.05, 0.12)
    b.box((x, -0.03, 0.025), (0.13, 0.30, 0.05), "dark", bevel=0.0, smooth=False)
    b.hull([(x - 0.075, -0.16, 0.05), (x + 0.075, -0.16, 0.05), (x - 0.075, 0.12, 0.05), (x + 0.075, 0.12, 0.05),
            (x - 0.065, -0.13, 0.20), (x + 0.065, -0.13, 0.20), (x - 0.065, 0.10, 0.20), (x + 0.065, 0.10, 0.20)],
           "dark", bevel=0.0)
    b.hull([(x - 0.07, -0.16, 0.05), (x + 0.07, -0.16, 0.05), (x - 0.07, -0.02, 0.05), (x + 0.07, -0.02, 0.05),
            (x - 0.06, -0.15, 0.13), (x + 0.06, -0.15, 0.13), (x - 0.06, -0.04, 0.13), (x + 0.06, -0.04, 0.13)],
           "paint2", bevel=0.0)
    b.box((x, -0.12, 0.225), (0.07, 0.04, 0.018), "glow", bevel=0.0, smooth=False)
    # The heel spur of the frame.
    b.hull([(x - 0.05, 0.10, 0.05), (x + 0.05, 0.10, 0.05), (x - 0.045, 0.10, 0.16), (x + 0.045, 0.10, 0.16),
            (x - 0.035, 0.17, 0.05), (x + 0.035, 0.17, 0.05), (x - 0.03, 0.16, 0.11), (x + 0.03, 0.16, 0.11)],
           "metal", bevel=0.0)


def main():
    clear_scene()
    a = Assembly(SEED)
    pelvis(a.part("pelvis", PELVIS))
    waist(a.part("waist", WAIST, "pelvis"))
    chest(a.part("chest", CHEST, "waist"))
    head(a.part("head", NECK, "chest"))
    for tag, s in (("L", 1), ("R", -1)):
        upperarm(a.part(f"upperarm.{tag}", X(s, SHOULDER), "chest"), s)
        forearm(a.part(f"forearm.{tag}", X(s, ELBOW), f"upperarm.{tag}"), s, s < 0)
        thigh(a.part(f"thigh.{tag}", X(s, HIP), "pelvis"), s)
        shin(a.part(f"shin.{tag}", X(s, KNEE), f"thigh.{tag}"), s)
        foot(a.part(f"foot.{tag}", X(s, ANKLE), f"shin.{tag}"), s)
    a.socket("socket.muzzle", MUZZLE, "forearm.R")
    a.socket("socket.eye", (0, -0.17, 1.735), "head")
    a.socket("socket.pack", (0, 0.29, 1.34), "chest")
    root, objs = a.finish("mech.exo", {"height": 1.95, "seed": SEED, "model": "外骨骼"},
                          ao_dist=0.35, ao_rays=12 if FAST else 40)
    out = out_path(DEFAULT_OUT)
    print(f"mech.exo: {a.tris(objs)} triangles in {len(a.parts)} parts")
    for name, o in objs.items():
        if o.type == "MESH":
            print(f"  {name}: {sum(len(p.vertices) - 2 for p in o.data.polygons)}")
    export_glb(out)


run(main)
