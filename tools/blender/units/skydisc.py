"""Sky Disc (docs/01, star beast tier 4): the flying crystal disc, 6.5 m across and 1.2 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/skydisc.py -- [out.glb]

A flying crystal life. The body is a shallow drum of mineral shell laid up in four terraced courses
of broken slabs; every course is a ring of slabs overhanging the one below and a second ring of
slabs slipped in under it, so the edge of the disc steps in and out instead of running round as one
lump. Eight thin mineral sails sweep back out of the rim and are the wings the disc flies on; each is
folded along a spar, kinked upward at mid span, and carries a row of crystal teeth along its outer
edge. Crystal grows in clusters: a knot of prisms over the hub, the teeth of the rim, a cluster in
the brow at the front, and a long keel under the belly. The light in the cracks is what tells a
player where the beast is: lit seams run round two courses of the body, veins run out along the top
of the shell, and a glowing core sits over the hub with a second one in the brow at the front.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre, the origin
sits under the centre and the lowest point of the model is z = 0. SF_FAST=1 coarsens the ambient
occlusion bake.
"""

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.crystal import plate, pocket, shard, spray, vein  # noqa: E402
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/units/skydisc.glb")
SEED = 4820
RADIUS = 3.5
HEIGHT = 1.2

PHASE = math.pi / 8        # two sails stand either side of the front, none dead on it
SAILS = 8                  # the number of wings, and of prongs between them
SWEEP = 0.42               # how far a sail is swept back, in radians
R_TIP = 3.05               # how far a sail reaches, so the disc is 6.5 m across
# The terraced courses of shell: (slabs, ring radius, height, slab length, slab depth, slab thickness).
COURSES = [
    (7, 1.80, 0.29, 1.00, 0.60, 0.12),
    (6, 1.40, 0.42, 0.88, 0.54, 0.11),
    (5, 0.98, 0.54, 0.72, 0.46, 0.10),
    (4, 0.56, 0.64, 0.50, 0.36, 0.09),
]
# The tops of the courses, where the veins run: (radius, height) of each lit ring.
RINGS = [(1.82, 0.38), (1.42, 0.50)]


def course(b, rng, count, r, z, s):
    """One course of shell: a ring of broken slabs, each one turned to face outward and tipped."""
    for i in range(count):
        a = PHASE + 2 * math.pi * i / count + rng.uniform(-0.08, 0.08)
        with b.xf(tr(r * math.cos(a), r * math.sin(a), z + rng.uniform(-0.02, 0.02))
                  @ rot("Z", math.degrees(a) + 90.0 + rng.uniform(-12.0, 12.0))
                  @ rot("X", rng.uniform(-8.0, 8.0)) @ rot("Y", rng.uniform(-8.0, 8.0))):
            plate(b, (0.0, 0.0, 0.0), (s[0], s[1], s[2]), rng, "shell", n=5, bevel=0.018)


def undercourse(b, rng, count, r, z, s):
    """The second ring of a course: slabs slipped in under the first, so the courses overlap."""
    for i in range(count):
        a = PHASE + 2 * math.pi * (i + 0.5) / count + rng.uniform(-0.10, 0.10)
        with b.xf(tr(r * math.cos(a), r * math.sin(a), z - 0.13 + rng.uniform(-0.02, 0.02))
                  @ rot("Z", math.degrees(a) + 90.0 + rng.uniform(-18.0, 18.0))
                  @ rot("X", rng.uniform(-14.0, 14.0)) @ rot("Y", rng.uniform(-10.0, 10.0))):
            plate(b, (0.0, 0.0, 0.0), (s[0] * 0.86, s[1] * 0.9, s[2]), rng, "shell", n=5, bevel=0.018)


def belly(b, rng):
    """The under plate of the drum: one wide slab of shell the courses stand on."""
    with b.xf(rot("Z", rng.uniform(0.0, 50.0))):
        plate(b, (0.0, 0.0, 0.18), (1.82, 1.72, 0.14), rng, "shell", n=8, bevel=0.03)


def body(b, rng):
    """The drum: a belly plate and four terraced courses of shell, each cut back from the one below."""
    belly(b, rng)
    for i, (count, r, z, sl, sd, st) in enumerate(COURSES):
        course(b, rng, count, r, z, (sl, sd, st))
        # Only the outer courses are doubled, so the rim reads as overlapping slate.
        if i < 2:
            undercourse(b, rng, count, r + 0.14, z, (sl, sd, st))


def sail(b, rng, a):
    """One wing: a thin sheet of mineral shell, folded along a spar, kinked up and swept back."""
    # Three spanwise stations: the root at the rim, a kink in the middle, and the swept tip.
    stations = [(1.72, 0.38, 0.54), (2.40, 0.52, 0.44), (R_TIP, 0.42, 0.14)]
    pts = []
    spine = []
    for (r, z, half) in stations:
        ang = a - SWEEP * (r - 1.72) / (R_TIP - 1.72)
        cx, cy = r * math.cos(ang), r * math.sin(ang)
        qx, qy = -math.sin(ang), math.cos(ang)
        for sgn in (-1.0, 1.0):
            pts.append((cx + qx * half * sgn, cy + qy * half * sgn, z))
        for sgn in (-1.0, 1.0):
            pts.append((cx + qx * half * sgn, cy + qy * half * sgn, z - 0.05))
        spine.append((cx - qx * (half - 0.02), cy - qy * (half - 0.02), z))
    b.hull(pts, "shell")
    # The spar along the leading edge of the sail, a bar of shell that carries it.
    sp = []
    for (x, y, z) in spine:
        sp.append((x, y, z - 0.05))
        sp.append((x, y, z + 0.04))
    b.hull(sp, "shell")
    # Crystal teeth along the outer edge of the sail, so the rim of the disc is a growth.
    for i in range(2):
        u = 0.50 + 0.40 * i
        r = 2.16 + (R_TIP - 2.16) * u
        z = 0.48 + (0.42 - 0.48) * u
        ang = a - SWEEP * (r - 1.72) / (R_TIP - 1.72)
        bx, by = r * math.cos(ang), r * math.sin(ang)
        shard(b, (bx, by, z), (bx + math.cos(ang) * 0.30, by + math.sin(ang) * 0.30, z + 0.22),
              0.068, "crystal", seg=5, shoulder=0.55, taper=0.7, twist=0.3)


def prongs(b, rng):
    """A blunt prong of crystal between every pair of sails."""
    for i in range(SAILS):
        a = PHASE + 2 * math.pi * (i + 0.5) / SAILS
        ax, ay = math.cos(a), math.sin(a)
        shard(b, (1.98 * ax, 1.98 * ay, 0.38), (2.54 * ax, 2.54 * ay, 0.28),
              0.112, "crystal", seg=5, shoulder=0.58, taper=0.68, twist=0.3)


def crown(b, rng):
    """The knot of crystal over the hub: the sensor of the animal and the light it reads by."""
    pocket(b, (0.0, 0.0, 0.70), (0.0, 0.0, 1.0), 0.26, rng, n=7)
    # The collar of shell round the knot, so the crown sits in the body and not on it.
    for i in range(5):
        a = PHASE + 2 * math.pi * i / 5 + 0.3
        with b.xf(tr(0.46 * math.cos(a), 0.46 * math.sin(a), 0.63) @ rot("Z", math.degrees(a) + 90.0)
                  @ rot("X", -30.0)):
            plate(b, (0.0, 0.0, 0.0), (0.25, 0.16, 0.05), rng, "shell", n=5, bevel=0.012)


def brow(b, rng):
    """The front of the disc: a core of light in the brow, so the front reads from far away."""
    pocket(b, (0.0, -1.56, 0.42), (0.0, -1.0, 0.20), 0.22, rng, n=7)
    # The plates that frame the brow, one over each shoulder of the drum.
    for s in (-1.0, 1.0):
        with b.xf(tr(s * 0.68, -1.30, 0.50) @ rot("Z", 90.0 + s * 30.0) @ rot("X", -38.0)):
            plate(b, (0.0, 0.0, 0.0), (0.29, 0.17, 0.05), rng, "shell", n=5, bevel=0.012)


def keel(b, rng):
    """The keel under the belly: one long crystal and the shards that grow round it."""
    shard(b, (0.0, 0.0, 0.24), (0.0, 0.0, 0.0), 0.155, "crystal", seg=6, shoulder=0.62, taper=0.7)
    for i in range(4):
        a = 2 * math.pi * i / 4 + 0.6
        base = (0.26 * math.cos(a), 0.26 * math.sin(a), 0.20)
        tip = (0.50 * math.cos(a), 0.50 * math.sin(a), 0.02)
        shard(b, base, tip, 0.092, "crystal", seg=5, shoulder=0.55, taper=0.7)


def seams(b):
    """The lit seams: a ring on each course and the veins that run out along the top of the shell."""
    # Two rings lying flat on the courses, so the cracks between the slabs read as light.
    for (r, z) in RINGS:
        for i in range(12):
            a0 = PHASE + 2 * math.pi * i / 12
            a1 = PHASE + 2 * math.pi * (i + 1) / 12
            p0 = (r * math.cos(a0), r * math.sin(a0), z)
            p1 = (r * math.cos(a1), r * math.sin(a1), z)
            vein(b, [p0, p1], 0.085, (0.0, 0.0, 1.0), thick=0.03)
    # Four veins that run out of the hub and step down the courses.
    for i in range(4):
        a = PHASE + 2 * math.pi * i / 4 + 0.4
        ax, ay = math.cos(a), math.sin(a)
        pts = [(0.38 * ax, 0.38 * ay, 0.58), (0.84 * ax, 0.84 * ay, 0.52),
               (1.28 * ax, 1.28 * ay, 0.43), (1.70 * ax, 1.70 * ay, 0.40),
               (2.12 * ax, 2.12 * ay, 0.42)]
        vein(b, pts, 0.07, (0.0, 0.0, 1.0), thick=0.028)
    # The ring of light under the belly, seen from below.
    for i in range(8):
        a0 = 2 * math.pi * i / 8 + 0.17
        a1 = 2 * math.pi * (i + 1) / 8 + 0.17
        r = 1.32
        p0 = (r * math.cos(a0), r * math.sin(a0), 0.14)
        p1 = (r * math.cos(a1), r * math.sin(a1), 0.14)
        vein(b, [p0, p1], 0.08, (0.0, 0.0, -1.0), thick=0.028)


def build(b):
    rng = random.Random(SEED)
    body(b, rng)
    for i in range(SAILS):
        sail(b, rng, PHASE + 2 * math.pi * i / SAILS)
    prongs(b, rng)
    crown(b, rng)
    brow(b, rng)
    keel(b, rng)
    seams(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.skydisc", b, out_path(DEFAULT_OUT),
                  {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=0.6, max_edge=0.65)


run(main)
