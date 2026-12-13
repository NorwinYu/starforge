"""Crystal nest, the enemy lair the crystal swarm breeds in: 18 m tall and 24 m across.

Run: Blender -b --factory-startup -P tools/blender/buildings/nest.py -- [out.glb]

A colony, not a building. The nest is a cup of stone: courses of broken mineral slabs step inward
and up from the ground to a low lip, and out of that lip grows a crown of crystal columns which
flare away from the centre like the ribs of a chalice. The hollow they enclose is lit from below
by the brood the nest grows, a cluster of crystal that stands up out of the floor, so the nest can
be found from a long way off and the light of it spills out under the open side of the crown.
Light runs in the seams between the courses and out along the ribs. There is no door and nothing
that looks made: it grew here.

Blender space is Z up, one unit is one metre, and the foundation is buried 4 m so the ground never
shows a gap under it. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import random
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.crystal import plate, pocket, shard, spray, vein  # noqa: E402
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../build/tmp/nest.glb")
SEED = 3307
SIZE = 3
RADIUS = 24.0
HEIGHT = 18.0
DEPTH = 4.0            # the foundation is buried this deep, so the lowest point of the model is z = -4

FLOOR = 0.0            # the floor of the hollow
LIP_R = 8.6            # the radius of the lip of the hollow
MOUTH = -1.9           # the angle of the open side, where the brood light comes out
BACK = 0.0             # the angle of the tallest column of the crown
CROWN = 14             # the number of columns in the crown


# -------------------------------------------------------------------------------------------------------
# Crystal vocabulary


def face_matrix(origin, azimuth, elevation):
    """A matrix whose local +Z is the normal of a face and whose local +Y runs up that face.

    azimuth points the face, elevation leans its normal up from the horizontal: zero gives an
    upright wall, a right angle gives a slab lying flat. One helper therefore lays a course on
    the outside of the mound or on the inside of the wall.
    """
    ca, sa = math.cos(azimuth), math.sin(azimuth)
    ce, se = math.cos(elevation), math.sin(elevation)
    normal = Vector((ca * ce, sa * ce, se))
    up = Vector((-ca * se, -sa * se, ce))
    x = up.cross(normal)
    return Matrix(((x.x, up.x, normal.x, origin[0]),
                   (x.y, up.y, normal.y, origin[1]),
                   (x.z, up.z, normal.z, origin[2]),
                   (0.0, 0.0, 0.0, 1.0)))


def angle_to(a, b):
    """The signed angle from a to b, wrapped into one turn."""
    return math.atan2(math.sin(b - a), math.cos(b - a))


def ring(b, rng, count, radius, z, azimuth, elevation, sx, sy, sz, phase=0.0, jitter=0.03,
         mat="shell", n=7, bevel=0.06, skip=()):
    """A ring of mineral slabs, all leaning the same way, each one its own broken polygon.

    The slabs are set close enough to overlap, so a course reads as a course of stone and not as
    scattered rubble. Every placement is returned, so light can be laid along the faces later.
    """
    placed = []
    for i in range(count):
        if i in skip:
            continue
        a = 2.0 * math.pi * i / count + phase + rng.uniform(-jitter, jitter)
        r = radius + rng.uniform(-0.18, 0.18)
        cz = z + rng.uniform(-0.14, 0.14)
        m = face_matrix((r * math.cos(a), r * math.sin(a), cz), a + azimuth, elevation)
        with b.xf(m):
            plate(b, (0.0, 0.0, 0.0),
                  (sx * rng.uniform(0.93, 1.07), sy * rng.uniform(0.93, 1.07), sz),
                  rng, mat, n=n, bevel=bevel)
        placed.append((a, r, cz, m))
    return placed


def face_crack(b, rng, m, sx, sy, sz, w, along="y", offset=0.0):
    """A crack of light running along the face of a slab."""
    pts = []
    for k in range(4):
        t = k / 3.0
        if along == "y":
            local = Vector((offset * sx + rng.uniform(-0.16, 0.16) * sx,
                            (t * 2.0 - 1.0) * sy * 0.82, sz * 0.52))
        else:
            local = Vector(((t * 2.0 - 1.0) * sx * 0.82,
                            offset * sy + rng.uniform(-0.16, 0.16) * sy, sz * 0.52))
        pts.append(m @ local)
    n = (m.to_3x3() @ Vector((0.0, 0.0, 1.0))).normalized()
    vein(b, pts, w, n, thick=w * 0.55)


def spire(b, rng, base, r, h, lean, yaw, satellites=1):
    """A crystal column with satellites beside it and a little cluster at its foot."""
    base = Vector(base)
    d = Vector((math.cos(yaw) * lean, math.sin(yaw) * lean, 1.0)).normalized()
    side = Vector((-math.sin(yaw), math.cos(yaw), 0.0))
    shard(b, tuple(base), tuple(base + d * h), r, "crystal", seg=6, shoulder=0.74, taper=0.86)
    for k in range(satellites):
        ang = yaw + (1.0 if k % 2 == 0 else -1.0) * rng.uniform(0.35, 0.85)
        dd = Vector((math.cos(ang) * lean * 1.12, math.sin(ang) * lean * 1.12, 1.0)).normalized()
        ln = h * rng.uniform(0.26, 0.44)
        rr = r * rng.uniform(0.30, 0.46)
        start = base + side * rng.uniform(0.4, 1.2) * r + Vector((0.0, 0.0, rng.uniform(0.1, 1.1) * r))
        shard(b, tuple(start), tuple(start + dd * ln), rr, "crystal", seg=5, shoulder=0.68, taper=0.82)
    # The cluster of small crystals it grew out of the slab it stands on.
    spray(b, tuple(base - d * (r * 0.5)), tuple(d), 2, r * 2.2, r * 0.30, rng, spread=0.9,
          mat="crystal", seg=5, sink=0.6)


def crown(b, rng):
    """The crown: a ring of crystal columns that flare out of the lip like the ribs of a cup."""
    for i in range(CROWN):
        a = 2.0 * math.pi * i / CROWN + 0.22
        # The crown is closed and steep at the back and wide open at the front.
        openness = 0.5 * (1.0 - math.cos(angle_to(BACK, a)))
        lean = 0.42 + 0.58 * openness
        h = 16.6 - 6.8 * openness
        r = 11.0 + 0.2 * openness + rng.uniform(-0.2, 0.2)
        z = 2.4 + 1.0 * openness
        rr = 1.45 - 0.45 * openness
        # The columns flare away from the centre of the hollow, so the cup opens upward.
        spire(b, rng, (r * math.cos(a), r * math.sin(a), z), rr, h, lean,
              a + rng.uniform(-0.22, 0.22))


# -------------------------------------------------------------------------------------------------------
# The nest


def foundation(b, rng):
    """The raft of broken slabs the nest stands on, buried so the ground never shows a gap."""
    ring(b, rng, 4, 7.6, -3.3, 0.0, 1.25, 3.6, 3.6, 1.4, phase=0.2, jitter=0.05, bevel=0.08)


def mound(b, rng):
    """The cup of stone: three courses that step inward and up from the ground to the lip."""
    outer = ring(b, rng, 12, 14.2, 0.4, 0.0, 0.32, 3.4, 3.8, 0.9, phase=0.0)
    middle = ring(b, rng, 11, 12.2, 1.4, 0.0, 0.58, 3.2, 3.4, 0.85, phase=0.28)
    upper = ring(b, rng, 11, 10.4, 2.3, 0.0, 0.84, 3.0, 2.8, 0.8, phase=0.0)
    return outer, middle, upper


def lip(b, rng):
    """The lip of the hollow: a course of slabs that turns in over the brood."""
    return ring(b, rng, 10, LIP_R, 1.4, math.pi, 1.00, 2.9, 2.6, 0.85, phase=0.24)


def hollow(b, rng):
    """The floor of the hollow and the brood that grows in it: the light of the nest."""
    for i in range(4):
        a = 2.0 * math.pi * i / 4 + 0.5
        with b.xf(Matrix.Translation(Vector((2.6 * math.cos(a), 2.6 * math.sin(a), FLOOR - 0.4)))
                  @ Matrix.Rotation(a, 4, "Z")):
            plate(b, (0.0, 0.0, 0.0), (2.6, 2.6, 0.9), rng, "shell", n=7, bevel=0.06)
    # The core of the brood: a knot of light with crystal growing out of it.
    pocket(b, (0.0, 0.0, FLOOR + 1.6), (0.0, 0.0, 1.0), 3.0, rng, n=9, mat="crystal")
    # The heart of the brood: a knot of light that shows between the crystal it grows.
    b.ball((0.0, 0.0, FLOOR + 2.4), (2.4, 2.4, 1.7), "vein", n=14)
    # The brood itself: crystal that stands up out of the floor of the hollow.
    for i in range(5):
        a = 2.0 * math.pi * i / 5 + 0.4
        r = 0.8 + rng.uniform(0.0, 1.5)
        base = (r * math.cos(a), r * math.sin(a), FLOOR + 0.5)
        tip = (base[0] * rng.uniform(0.15, 0.45), base[1] * rng.uniform(0.15, 0.45),
               FLOOR + rng.uniform(5.6, 8.6))
        shard(b, base, tip, rng.uniform(0.55, 0.90), "crystal", seg=6, shoulder=0.72, taper=0.86)
    # The light of the brood runs up the crystal it grows on.
    for i in range(3):
        a = 2.0 * math.pi * i / 3 + 0.9
        pts = [(1.2 * math.cos(a), 1.2 * math.sin(a), FLOOR + 1.8),
               (0.8 * math.cos(a + 0.2), 0.8 * math.sin(a + 0.2), FLOOR + 4.0),
               (0.5 * math.cos(a + 0.4), 0.5 * math.sin(a + 0.4), FLOOR + 6.2)]
        vein(b, pts, 0.24, (0.0, 0.0, 1.0), thick=0.12)


def growths(b, rng):
    """Small crystal that broke out of the flank of the mound."""
    for i in range(5):
        a = 2.0 * math.pi * i / 5 + 0.3
        r = 13.0 + rng.uniform(-0.6, 0.6)
        z = 0.8 + rng.uniform(-0.4, 0.5)
        spray(b, (r * math.cos(a), r * math.sin(a), z), (math.cos(a), math.sin(a), 0.35), 3,
              1.7, 0.28, rng, spread=0.8, mat="crystal", seg=5, sink=0.5)


def seams(b, rng, groups):
    """Light in the cracks of the mound, and the ribs of light that run out of the brood."""
    mound_courses, lip_placed = groups[0], groups[1]
    # The ring of light along the lip of the hollow: it shows the nest from far away.
    for i in range(10):
        a0 = 2.0 * math.pi * i / 10 + 0.1
        a1 = a0 + 0.44
        pts = []
        for k in range(4):
            a = a0 + (a1 - a0) * k / 3.0
            pts.append(((LIP_R - 1.4) * math.cos(a), (LIP_R - 1.4) * math.sin(a), 0.25))
        vein(b, pts, 0.40, (0.0, 0.0, 1.0), thick=0.26)
    # The ring of light at the root of the crown, where the crystal grows out of the shelf.
    for i in range(10):
        a0 = 2.0 * math.pi * i / 10 + 0.05
        a1 = a0 + 0.40
        pts = []
        for k in range(4):
            a = a0 + (a1 - a0) * k / 3.0
            pts.append((10.4 * math.cos(a), 10.4 * math.sin(a), 2.75))
        vein(b, pts, 0.34, (0.0, 0.0, 1.0), thick=0.22)
    # Cracks down the flank of the mound, one on every other slab.
    for group in mound_courses:
        for i, (a, r, cz, m) in enumerate(group):
            if i % 2:
                continue
            face_crack(b, rng, m, 3.1, 3.0, 0.85, 0.26)
    for i, (a, r, cz, m) in enumerate(lip_placed):
        if i % 3:
            continue
        face_crack(b, rng, m, 2.9, 2.6, 0.85, 0.24)
    # The ribs of light: the light of the brood runs out over the lip and down the flank.
    for i in range(8):
        a = 2.0 * math.pi * i / 8 + 0.2
        profile = [(2.2, 0.2), (5.4, 0.3), (7.4, 1.0), (10.2, 3.0), (12.8, 2.7), (14.8, 0.8)]
        pts = []
        for (rr, zz) in profile:
            wob = 0.16 * math.sin(rr * 1.7 + i)
            pts.append((rr * math.cos(a + wob), rr * math.sin(a + wob), zz))
        vein(b, pts, 0.26, (0.0, 0.0, 1.0), thick=0.14)


def build(b):
    rng = random.Random(SEED)
    foundation(b, rng)
    mound_courses = mound(b, rng)
    lip_placed = lip(b, rng)
    hollow(b, rng)
    crown(b, rng)
    growths(b, rng)
    seams(b, rng, (mound_courses, lip_placed))
    # Nothing sinks into the ground past the burial depth.
    for v in b.bm.verts:
        if v.co.z < -DEPTH:
            v.co.z = -DEPTH


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.nest", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=2.6)


run(main)
