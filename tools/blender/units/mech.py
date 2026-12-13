"""重型机甲 (docs/05 M2 第一批单位): the heavy walker, 11 m tall and 5 m across.

Run: Blender -b --factory-startup -P tools/blender/units/mech.py -- [out.glb]

Deliberately not the command machine: the hero is a narrow reverse-knee biped with a cockpit slung to one
side, so this one is a four-legged siege walker. A narrow low hull rides high on four legs whose knees
break outward, the way a machine built to straddle a trench is built; the legs stand clear of the hull so
the silhouette is a hull on splayed struts rather than a figure. The joints glow, the armour is cut into
angular blocks, a heavy sensor prow hangs off the front, a magnetic cannon is bolted to a turret on its
back, and a weapon arm reaches forward off the right shoulder. Radiator fins and a reactor core stand
above the spine.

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
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/mech.glb")
SEED = 2208
RADIUS = 5.0
HEIGHT = 11.0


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


def rail(b, a, c, r=0.16, collars=2, lit=0.9):
    """A magnetic cannon: a thin barrel with dark cooling collars and a glowing emitter."""
    a, c = Vector(a), Vector(c)
    u = (c - a).normalized()
    b.tube([a, c - u * lit], r, "metal", seg=10)
    for i in range(collars):
        p = a + u * ((c - a).length * (0.26 + 0.42 * i / max(1, collars - 1)))
        b.tube([p - u * 0.11, p + u * 0.11], r * 1.75, "dark", seg=10)
    b.tube([c - u * lit, c], r * 1.3, "glow", seg=10)
    b.tube([c - u * lit * 0.6, c - u * lit * 0.2], r * 0.6, "lamp", seg=8)


def leg(b, s, front):
    """One leg: hip drum, a knee that breaks outward, a straight shin and a broad foot pad."""
    if front:
        hip, knee, ankle = (s * 1.40, -1.60, 7.00), (s * 2.10, -2.10, 4.20), (s * 1.98, -1.72, 1.05)
    else:
        hip, knee, ankle = (s * 1.40, 1.60, 7.00), (s * 1.95, 2.15, 4.20), (s * 1.80, 1.85, 1.05)
    # Where the thigh and the shin actually surface, so the plates sit on them.
    thigh_face = (abs(hip[0]) + abs(knee[0])) / 2 + 0.48
    shin_face = abs(knee[1]) + 0.43 + 0.476 * (abs(ankle[1]) + 0.31 - abs(knee[1]) - 0.43) + 0.05
    b.cylinder(hip, 0.54, 0.78, "dark", axis="X", seg=10)
    b.cylinder((s * (abs(hip[0]) + 0.28), hip[1], 7.00), 0.22, 0.16, "metal", axis="X", seg=8)
    # The hip ring glows: this machine's joints are lit.
    b.cylinder((s * (abs(hip[0]) + 0.42), hip[1], 7.00), 0.40, 0.07, "glow", axis="X", seg=10)
    # Thigh: a heavy beam out to the knee.
    bone(b, hip, knee, 0.95, 1.10, 0.72, 0.88, "dark", bevel=0.05)
    plate_at(b, (s * thigh_face, knee[1] * 0.86, 5.70), (s, 0, 0), shield(1.50, 1.10, 1.80, 0.22, 0.0), 0.07,
             "paint", ch=0.03)
    # Knee drum and the shin below it.
    b.cylinder(knee, 0.46, 0.90, "metal", axis="X", seg=10)
    b.cylinder((s * (abs(knee[0]) + 0.40), knee[1], 4.20), 0.30, 0.08, "glow", axis="X", seg=10)
    bone(b, knee, ankle, 0.74, 0.86, 0.54, 0.62, "dark", bevel=0.04)
    plate_at(b, (s * (abs(knee[0]) + abs(ankle[0])) / 2, math.copysign(shin_face, knee[1]), 2.70),
             (0, 1 if knee[1] > 0 else -1, 0), rect(0.60, 2.20, c=0.10), 0.06, "paint", ch=0.025)
    b.cylinder(ankle, 0.38, 0.74, "metal", axis="X", seg=10)
    b.cylinder((s * (abs(ankle[0]) + 0.40), ankle[1], 1.05), 0.24, 0.07, "glow", axis="X", seg=8)
    # Ankle column down to the pad, so the foot is planted instead of floating.
    bone(b, (ankle[0], ankle[1], 1.00), (ankle[0], ankle[1], 0.34), 0.56, 0.66, 0.62, 0.74, "dark", bevel=0.03)
    # Foot: a wide pad that this machine plants on the ice.
    b.box((ankle[0], ankle[1], 0.16), (1.02, 1.38, 0.32), "dark", bevel=0.0, smooth=False)
    b.box((ankle[0], ankle[1], 0.37), (0.90, 1.20, 0.10), "paint", bevel=0.0, smooth=False)
    b.box((ankle[0], ankle[1], 0.05), (1.10, 1.46, 0.10), "metal", bevel=0.0, smooth=False)


def hull(b):
    """The body: a dark lower frame with a faceted painted deck over it, and a skirt of armour."""
    b.hull([(-1.36, -2.25, 6.30), (1.36, -2.25, 6.30), (1.36, 2.25, 6.30), (-1.36, 2.25, 6.30),
            (-1.40, -2.05, 7.10), (1.40, -2.05, 7.10), (1.40, 2.05, 7.10), (-1.40, 2.05, 7.10)],
           "dark", bevel=0.06)
    b.hull([(-1.40, -2.05, 7.10), (1.40, -2.05, 7.10), (1.40, 2.05, 7.10), (-1.40, 2.05, 7.10),
            (-1.28, -1.72, 8.60), (1.28, -1.72, 8.60), (1.28, 1.72, 8.60), (-1.28, 1.72, 8.60)],
           "paint", bevel=0.08)
    b.box((0, 0.0, 8.66), (2.40, 3.60, 0.14), "paint2", bevel=0.04, seg=1)
    b.box((0, 0.0, 6.24), (2.30, 3.70, 0.16), "dark", bevel=0.0, smooth=False)
    # The raised spine along the deck.
    b.hull([(-0.42, -1.50, 8.62), (0.42, -1.50, 8.62), (0.42, 1.40, 8.62), (-0.42, 1.40, 8.62),
            (-0.26, -1.20, 9.05), (0.26, -1.20, 9.05), (0.26, 1.10, 9.05), (-0.26, 1.10, 9.05)],
           "paint2", bevel=0.05)
    for s in (-1, 1):
        # Armour on the flanks, with intake grilles under them.
        plate_at(b, (s * 1.40, 0.10, 7.60), (s, 0, 0.05), shield(3.30, 3.00, 1.60, 0.34, 0.0), 0.08, "paint",
                 ch=0.03)
        plate_at(b, (s * 1.34, 0.10, 6.10), (s, 0, 0), shield(3.60, 3.40, 1.10, 0.24, 0.0), 0.07, "dark", ch=0.03)
        with b.xf(tr(s * 1.46, -0.30, 6.80) @ rot("Z", s * 90)):
            vent(b, 1.60, 0.80, n=3, depth=0.12, bar=0.07)
        # The energy seam that runs the length of the flank.
        b.box((s * 1.47, 0.10, 7.02), (0.05, 3.40, 0.09), "glow", bevel=0.0, smooth=False)
        # Sponson boxes over the hips.
        for y in (-1.50, 1.50):
            b.box((s * 1.42, y, 7.40), (0.42, 1.60, 0.62), "paint2", bevel=0.04, seg=1)
        # A shroud over each hip, so the leg reads as hung off the hull.
        bone(b, (s * 1.10, 1.60, 7.46), (s * 1.80, 1.60, 7.26), 0.95, 1.30, 0.80, 1.10, "paint2", bevel=0.04)
        bone(b, (s * 1.10, -1.60, 7.46), (s * 1.80, -1.60, 7.26), 0.95, 1.30, 0.80, 1.10, "paint2", bevel=0.04)


def prow(b):
    """The sensor prow at the front: a heavy wedge with a visor slit and lamps."""
    bone(b, (0, -2.10, 7.40), (0, -3.55, 6.55), 2.10, 1.60, 1.30, 1.10, "paint", bevel=0.06)
    b.box((0, -3.62, 6.42), (1.00, 0.16, 0.18), "visor", bevel=0.0, smooth=False)
    b.box((0, -3.56, 6.66), (1.20, 0.14, 0.12), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.cylinder((s * 0.56, -3.60, 6.30), 0.16, 0.14, "metal", axis="Y", seg=10)
        b.cylinder((s * 0.56, -3.70, 6.30), 0.11, 0.06, "lamp", axis="Y", seg=10)
    # A chin plate and the guard over the chin lamps.
    b.box((0, -3.30, 6.12), (1.60, 0.60, 0.14), "dark", bevel=0.0, smooth=False)


def turret(b):
    """The dorsal turret and its magnetic cannon, and the sensor mast beside it."""
    b.cylinder((0, 0.90, 8.80), 0.72, 0.22, "dark", axis="Z", seg=14)
    b.cylinder((0, 0.90, 8.92), 0.56, 0.12, "metal", axis="Z", seg=14)
    b.cylinder((0, 0.90, 9.00), 0.42, 0.06, "glow", axis="Z", seg=14)
    bone(b, (0, 0.90, 8.96), (0, 0.55, 9.60), 1.70, 1.50, 1.36, 1.20, "paint", bevel=0.06)
    # Counterweight and the sensor mast.
    b.box((0, 1.55, 9.50), (1.10, 0.80, 0.40), "dark", bevel=0.04, seg=1)
    b.tube([(0.55, 1.35, 9.30), (0.52, 1.46, 10.86)], 0.07, "metal", seg=6)
    b.cylinder((0.52, 1.46, 10.92), 0.10, 0.18, "glow", axis="Z", seg=8)


def cannon(b):
    """The mantlet and the rail on the turret: it slides back into the mantlet when it fires."""
    b.cylinder((0, 0.10, 9.34), 0.52, 0.80, "dark", axis="Y", seg=12)
    b.cylinder((0, -0.30, 9.42), 0.40, 0.24, "metal", axis="Y", seg=12)
    rail(b, (0, -0.40, 9.42), (0, -3.95, 10.20))


def arm(b):
    """The weapon arm off the right shoulder, ending in a plasma emitter."""
    shoulder = (1.15, -1.40, 8.05)
    elbow = (1.98, -2.45, 6.95)
    wrist = (2.10, -3.55, 6.10)
    b.cylinder(shoulder, 0.42, 0.70, "dark", axis="X", seg=10)
    b.cylinder((1.55, shoulder[1], shoulder[2]), 0.30, 0.08, "glow", axis="X", seg=10)
    bone(b, shoulder, elbow, 0.52, 0.60, 0.42, 0.48, "dark", bevel=0.04)
    bone(b, elbow, wrist, 0.40, 0.46, 0.32, 0.36, "paint", bevel=0.04)
    b.cylinder(elbow, 0.28, 0.48, "metal", axis="X", seg=10)
    b.cylinder((2.28, elbow[1], elbow[2]), 0.19, 0.08, "glow", axis="X", seg=10)
    # The emitter: a short barrel with a collar and a lit mouth.
    b.cylinder((wrist[0], wrist[1] - 0.30, wrist[2]), 0.24, 0.70, "dark", axis="Y", seg=10)
    b.cylinder((wrist[0], wrist[1] - 0.62, wrist[2]), 0.30, 0.16, "metal", axis="Y", seg=12)
    b.cylinder((wrist[0], wrist[1] - 0.74, wrist[2]), 0.21, 0.08, "glow", axis="Y", seg=12)


def back(b):
    """The machinery at the back: radiator fins, the reactor core and thruster nozzles."""
    b.box((0, 2.05, 7.60), (2.30, 1.30, 1.20), "dark", bevel=0.05, seg=1)
    # The reactor core, held in a frame so it reads as the heart of the machine.
    b.cylinder((0, 1.55, 8.92), 0.56, 1.30, "metal", axis="X", seg=14)
    b.cylinder((0, 1.55, 8.92), 0.40, 1.36, "glow", axis="X", seg=12)
    for i in range(5):
        b.box((0, 1.55, 8.40 + i * 0.20), (1.60, 0.10, 0.05), "metal", bevel=0.0, smooth=False)
    # The radiator fins standing above the spine.
    for i in range(4):
        b.box((-0.48 + i * 0.32, 1.75, 9.60), (0.07, 0.90, 0.80), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.nozzle((s * 0.80, 2.42, 8.00), 0.20, 0.34, 0.38, "dark", inner="thrust", axis="Y", seg=12)
    b.box((0, 2.70, 7.40), (1.70, 0.10, 0.26), "hazard", bevel=0.0, smooth=False)


def build(b):
    # Each leg swings from its hip, diagonal pairs together (docs/04 §11).
    for s in (-1, 1):
        for front in (True, False):
            hip = (s * 1.40, -1.60 if front else 1.60, 7.00)
            phase = 0.0 if (s > 0) == front else math.pi
            with b.part(f"leg.{'F' if front else 'B'}{'L' if s > 0 else 'R'}", hip,
                        extras={"part": 3, "phase": phase, "swing": 0.3}):
                leg(b, s, front)
    hull(b)
    prow(b)
    with b.part("turret", (0, 0.90, 8.80), extras={"part": 1}):
        turret(b)
    with b.part("rail", (0, 0.10, 9.34), parent="turret", extras={"part": 2, "slide": 0.6}):
        cannon(b)
    arm(b)
    back(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.mech", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=0.9, max_edge=1.6)


run(main)
