"""Cluster Titan (docs/01, star beast tier 5): the giant crystal beast, 24 m long and 16 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/clustertitan.py -- [out.glb]

The owner of a crystal nest, and the biggest animal on the ice. Six legs carry a trunk built from
broken slabs of rock shell; the chest is not flesh but a cavity full of glowing crystal, and the
whole front of the beast is that cavity under a heavy brow. Six giant crystal columns grow out of
its back and lean further back the further aft they stand, so the tips trace an arc. It has no
face: a knot of sensing crystal hangs under the brow where a head would be, and it is the light in
the chest that tells you where the animal is.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre, the origin
sits on the ground under the centre and the lowest point of the model is z = 0. SF_FAST=1 coarsens
the ambient occlusion bake.
"""

import math
import os
import random
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.crystal import plate, shard, spray, vein  # noqa: E402
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/units/clustertitan.glb")
SEED = 4821
RADIUS = 14
HEIGHT = 16

# The trunk, station by station: (y, half width, belly z, back z).
BODY = [
    (-6.4, 2.7, 6.5, 10.8),
    (-3.6, 4.0, 6.0, 11.2),
    (-0.4, 4.5, 5.8, 11.4),
    (2.8, 4.2, 5.9, 11.2),
    (5.6, 3.1, 6.2, 10.4),
]
# The three legs on one side: (hip y, hip x, knee x, foot x, knee y, foot y).
LEGS = [
    (-4.6, 3.3, 5.5, 7.0, -5.6, -6.4),
    (0.4, 4.2, 6.5, 8.3, 0.2, 0.6),
    (4.6, 3.8, 5.9, 7.5, 5.6, 6.6),
]
# The six great columns on the back: (y, tip z, lean back in degrees, base radius).
COLUMNS = [
    (-4.4, 14.2, 13.0, 1.35),
    (-2.0, 15.3, 9.0, 1.50),
    (0.6, 14.6, 6.0, 1.42),
    (3.0, 13.4, 11.0, 1.20),
    (5.0, 12.2, 15.0, 1.00),
    (6.6, 11.2, 18.0, 0.82),
]


def section(y, hw, zb, zt, c=1.2):
    """The eight corners of one chamfered cross section of the trunk."""
    return [(hw - c, y, zb), (hw, y, zb + c), (hw, y, zt - c), (hw - c, y, zt),
            (-(hw - c), y, zt), (-hw, y, zt - c), (-hw, y, zb + c), (-(hw - c), y, zb)]


def slab(b, rng, c, run, span, rise, thick, facing, yaw=0.0, pitch=0.0, mat="shell", n=4, bevel=0.09):
    """One broken slab of shell, laid on the body and standing out of the courses of shell.

    run is the half length of the slab along the body, span its half width across the body and
    rise its half height. facing says which way the flat of the slab looks: up for the back and
    the belly, side for the flanks. The slab is turned by yaw around the body and tipped by pitch.
    """
    if facing == "side":
        # Standing on edge: the flat looks out to the side of the body, the length runs along the
        # body and pitch leans the slab out and in.
        ax, bx, nx = Vector((0.0, 1.0, 0.0)), Vector((0.0, 0.0, 1.0)), Vector((1.0, 0.0, 0.0))
        sx, sy = run, rise
    elif facing == "front":
        # Standing up at the front: the flat looks forward, the width runs across the body and
        # the height runs up it.
        ax, bx, nx = Vector((1.0, 0.0, 0.0)), Vector((0.0, 0.0, 1.0)), Vector((0.0, -1.0, 0.0))
        sx, sy = span, rise
    else:
        # Lying flat: the flat looks up, the width runs across the body and the length along it.
        ax, bx, nx = Vector((1.0, 0.0, 0.0)), Vector((0.0, 1.0, 0.0)), Vector((0.0, 0.0, 1.0))
        sx, sy = span, run
    m = Matrix(((ax.x, bx.x, nx.x, 0.0), (ax.y, bx.y, nx.y, 0.0),
                (ax.z, bx.z, nx.z, 0.0), (0.0, 0.0, 0.0, 1.0)))
    if pitch:
        m = Matrix.Rotation(math.radians(pitch), 4, ax) @ m
    if yaw:
        m = rot("Z", yaw) @ m
    with b.xf(tr(*c) @ m):
        plate(b, (0.0, 0.0, 0.0), (sx, sy, thick), rng, mat, n=n, bevel=bevel)


def keel(b, rng):
    """The spine of the beast: one faceted shaft of shell, broken into segments at every station."""
    for i in range(len(BODY) - 1):
        y0, hw0, zb0, zt0 = BODY[i]
        y1, hw1, zb1, zt1 = BODY[i + 1]
        pts = section(y0, hw0, zb0, zt0) + section(y1, hw1, zb1, zt1)
        b.hull(pts, "shell", bevel=0.16)
    # The tail: two shrinking segments behind the last station.
    for (y0, hw0, zb0, zt0, y1, hw1, zb1, zt1) in (
            (5.6, 3.1, 6.2, 10.0, 8.4, 2.0, 6.6, 8.6),
            (8.4, 2.0, 6.6, 8.6, 10.8, 1.0, 7.0, 7.6)):
        pts = section(y0, hw0, zb0, zt0, 0.9) + section(y1, hw1, zb1, zt1, 0.5)
        b.hull(pts, "shell", bevel=0.14)


def courses(b, rng):
    """The courses of shell over the trunk: the back, the flanks, the shoulders and the belly."""
    # The back: courses of slabs laid across the spine, each course overhanging the one below.
    for i, (y, hw, zb, zt) in enumerate(BODY):
        count = 3 if i == 2 else 2
        run = 3.2 if i in (1, 2, 3) else 2.4
        for k in range(count):
            x = -hw + (2.0 * hw) * (k + 0.5) / count + rng.uniform(-0.3, 0.3)
            slab(b, rng, (x, y + rng.uniform(-0.35, 0.35), zt + rng.uniform(-0.2, 0.1)),
                 run, hw / count * 1.45, 0.0, 0.42, "up",
                 yaw=rng.uniform(-16.0, 16.0), pitch=rng.uniform(-9.0, 9.0))
    for s in (-1.0, 1.0):
        # The flank: big slabs down the side of the body, overlapping along the length.
        for (y, z, hw, ln, ht) in ((-3.0, 9.4, 3.6, 3.6, 2.7), (0.6, 9.9, 4.1, 4.0, 3.0),
                                   (4.2, 9.2, 3.4, 3.2, 2.5)):
            slab(b, rng, (s * hw, y, z), ln / 2, 0.0, ht / 2, 0.40, "side",
                 yaw=s * rng.uniform(-12.0, 12.0), pitch=rng.uniform(-8.0, 8.0))
        # A lower course of smaller slabs along the belly line.
        for (y, z, hw, ln) in ((-1.0, 7.0, 3.5, 3.4), (3.6, 7.0, 3.2, 2.8)):
            slab(b, rng, (s * hw, y, z), ln / 2, 0.0, 1.1, 0.34, "side",
                 yaw=s * rng.uniform(-12.0, 12.0), pitch=8.0)
        # Shoulder plates: slabs that stand off the body, so the sides are not flat.
        for (y, z, hw, ht) in ((-4.8, 9.9, 2.9, 1.6), (1.0, 10.4, 4.0, 2.0)):
            slab(b, rng, (s * (hw + 0.2), y, z), 1.8, 0.0, ht / 2, 0.32, "side",
                 yaw=s * rng.uniform(-16.0, 16.0), pitch=s * rng.uniform(16.0, 30.0))
    # The crest: a row of slabs standing along the spine, so the top of the beast is broken.
    for (y, z) in ((-3.4, 11.4), (0.2, 11.5), (3.8, 11.2)):
        hw = 1.0 + 0.5 * math.sin(y * 1.3)
        slab(b, rng, (0.0, y, z), 1.4, hw, 0.0, 0.5, "up",
             yaw=rng.uniform(-14.0, 14.0), pitch=rng.uniform(-7.0, 7.0))


def chest(b, rng):
    """The chest: a cavity of glowing crystal in a broken mineral frame, open towards the front."""
    # The jaw under the cavity: a wedge of shell that runs back into the trunk, so the cavity is
    # a hollow in the beast and not a box hung off the front of it.
    b.hull(section(-6.4, 2.7, 6.5, 9.8) + section(-9.4, 2.2, 6.4, 7.9, 0.9),
           "shell", bevel=0.16)
    # The courses of shell over the jaw, so the floor of the cavity is broken.
    for (x, z, tilt) in ((-1.4, 7.9, -12.0), (1.5, 8.0, -7.0)):
        slab(b, rng, (x, -8.4, z), 1.4, 1.5, 0.0, 0.42, "up",
             yaw=rng.uniform(-14.0, 14.0), pitch=tilt)
    # The cheeks: slabs broken off the sides of the cavity, each one at its own angle, so the
    # opening is broken rock and not a frame.
    for s in (-1.0, 1.0):
        # The walls of the cavity: one solid mass of shell on each side, from the jaw to the brow
        # and from the front rim back into the trunk, so the chamber is walled off and the light
        # only comes out of the front of it.
        b.hull([(s * 1.7, -9.5, 6.2), (s * 2.5, -9.5, 6.2), (s * 2.5, -6.4, 6.2), (s * 1.7, -6.4, 6.2),
                (s * 1.7, -9.5, 10.0), (s * 2.5, -9.5, 10.0), (s * 2.5, -6.4, 10.0), (s * 1.7, -6.4, 10.0)],
               "shell", bevel=0.12)
        # The courses of shell that break up the outside of the wall.
        slab(b, rng, (s * 2.8, -8.4, 8.8), 1.5, 0.0, 0.95, 0.40, "side",
             yaw=s * rng.uniform(-9.0, 9.0), pitch=rng.uniform(-9.0, 9.0))
    # The rim of the mouth: broken slabs standing round the opening, so the cavity is a hole
    # broken out of the beast and not a hole cut in a flat face.
    for i in range(7):
        a = 2 * math.pi * i / 7 + 0.3
        slab(b, rng, (1.85 * math.cos(a), -9.35 + 0.9 * math.sin(a), 8.4 + 1.5 * math.sin(a)),
             0.75, 0.55, 0.0, 0.38, "front",
             yaw=math.degrees(a) + 90.0, pitch=rng.uniform(-12.0, 12.0))
    # The core of light at the back of the cavity.
    b.ball((0.0, -8.7, 8.5), (0.90, 0.80, 0.90), "vein", n=12)
    # A fan of crystal standing out of the light, so the mouth is full of growth. The shards
    # are of different lengths, so the fan is a growth and not a pattern.
    for i in range(6):
        a = 2 * math.pi * i / 6 + 0.4
        ln = 0.75 + 0.55 * ((i * 3) % 5) / 4.0
        base = (0.70 * math.cos(a), -9.0, 8.5 + 0.70 * math.sin(a))
        tip = (ln * 1.7 * math.cos(a), -9.0 - 1.4 - 0.7 * ln, 8.5 + ln * 1.7 * math.sin(a))
        shard(b, base, tip, 0.24 + 0.05 * (i % 2), "crystal",
              seg=5, shoulder=0.55, taper=0.72, twist=0.35)


def head(b, rng):
    """The heavy head over the cavity: one mass of shell that runs back into the trunk."""
    b.hull([(-2.2, -9.4, 9.7), (2.2, -9.4, 9.7), (2.9, -5.6, 9.8), (-2.9, -5.6, 9.8),
            (-1.1, -9.6, 11.3), (1.1, -9.6, 11.3), (1.9, -5.6, 11.9), (-1.9, -5.6, 11.9)],
           "shell", bevel=0.16)
    # The courses of shell over the brow, laid along the slope of it so that they sit on the
    # mass and do not overhang the trunk behind it.
    slab(b, rng, (0.0, -8.4, 11.5), 1.3, 2.1, 0.0, 0.42, "up",
         yaw=rng.uniform(-9.0, 9.0), pitch=11.0)
    # The slabs that break up the front of the brow, above the mouth of the cavity.
    for (x, z, w, ht) in ((-1.4, 10.6, 1.0, 0.6), (1.3, 10.8, 0.9, 0.5)):
        slab(b, rng, (x, -9.3, z), 0.0, w, ht, 0.36, "front",
             yaw=rng.uniform(-14.0, 14.0), pitch=rng.uniform(-10.0, 10.0))


def brow(b, rng):
    """The sensing knot of crystal hung under the head, where a face would be."""
    spray(b, (0.0, -9.3, 9.4), (0.0, -1.0, -0.15), 5, 1.05, 0.20, rng, spread=0.5, seg=5, sink=0.12)
    b.ball((0.0, -9.5, 9.3), (0.42, 0.30, 0.40), "vein", n=10)


def columns(b, rng):
    """The great columns on the back: six prisms of crystal leaning back the further aft they stand."""
    for (y, tip, lean, r0) in COLUMNS:
        z0 = 10.4
        with b.xf(tr(0.0, y, z0) @ rot("X", lean)):
            shard(b, (0.0, 0.0, -0.6), (0.0, 0.0, tip - z0), r0, "crystal",
                  seg=6, shoulder=0.66, taper=0.7, twist=0.22)
            # A second, thinner crystal leaning beside it, so the column is a cluster.
            shard(b, (r0 * 0.7, 0.0, -0.4), (r0 * 1.5, -0.5, (tip - z0) * 0.62), r0 * 0.42,
                  "crystal", seg=5, shoulder=0.6, taper=0.72)
        # The lit collar where the column grows out of the shell.
        vein(b, [(r0 * 1.05 * math.cos(a), y + r0 * 1.05 * math.sin(a), z0 + 0.1)
                 for a in [2 * math.pi * k / 5 for k in range(6)]], 0.22, (0.0, 0.0, 1.0), thick=0.10)


def growth(b, rng):
    """The smaller crystal that breaks out of the shell along the shoulders and the spine."""
    for s in (-1.0, 1.0):
        for (y, z, hw, ln) in ((-1.0, 10.9, 3.9, 1.7), (3.4, 10.4, 3.4, 1.4)):
            spray(b, (s * hw, y, z - 0.4), (s * 0.35, 0.1, 1.0), 2, 1.5, 0.28, rng,
                  spread=0.45, seg=4, sink=0.2)
    for (y, z) in ((0.6, 11.5), (4.0, 10.8)):
        spray(b, (0.0, y, z - 0.3), (0.0, 0.2, 1.0), 2, 1.2, 0.24, rng, spread=0.4, seg=5, sink=0.2)


def limb(b, rng, a, c, w0, d0, w1, d1, mat="shell"):
    """One piece of a leg: a faceted block running from a to c, narrower and thinner at the far end."""
    a, c = Vector(a), Vector(c)
    z = c - a
    if z.length < 1e-6:
        return
    z.normalize()
    u = Vector((0.0, 0.0, 1.0))
    if abs(z.dot(u)) > 0.95:
        u = Vector((0.0, 1.0, 0.0))
    x = u.cross(z).normalized()
    y = z.cross(x).normalized()
    pts = []
    for (o, w, d) in ((a, w0, d0), (c, w1, d1)):
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            pts.append(o + x * (sx * w / 2) + y * (sy * d / 2))
    b.hull(pts, mat, bevel=0.12)


def leg(b, rng, s, spec, index):
    """One leg: a hip block, a thigh, a shin and a blunt pad of mineral on the ground.

    The thigh swings from the hip and the shin folds at the knee; the six legs walk as two tripods
    (docs/04 §11). The hip block stays with the trunk it is buried in.
    """
    hy, hx, kx, fx, ky, fy = spec
    hip = Vector((s * hx, hy, 6.6))
    knee = Vector((s * kx, ky, 3.6))
    foot = Vector((s * fx, fy, 0.9))
    side = "L" if s > 0 else "R"
    thigh, shin = f"thigh.{index}{side}", f"shin.{index}{side}"
    phase = 0.0 if (index % 2 == 0) == (s > 0) else math.pi
    # The hip block, half buried in the trunk.
    b.hull([(hip.x - s * 1.3, hip.y - 1.5, hip.z - 1.2), (hip.x + s * 1.3, hip.y - 1.5, hip.z - 1.2),
            (hip.x + s * 1.3, hip.y + 1.5, hip.z - 1.2), (hip.x - s * 1.3, hip.y + 1.5, hip.z - 1.2),
            (hip.x - s * 1.0, hip.y - 1.2, hip.z + 1.3), (hip.x + s * 1.0, hip.y - 1.2, hip.z + 1.3),
            (hip.x + s * 1.0, hip.y + 1.2, hip.z + 1.3), (hip.x - s * 1.0, hip.y + 1.2, hip.z + 1.3)],
           "shell", bevel=0.14)
    # The thigh: two blocks, the upper one thicker, so the leg is stacked and not a tube.
    mid = hip.lerp(knee, 0.45)
    with b.part(thigh, hip, extras={"part": 3, "phase": phase, "swing": 0.2}):
        limb(b, rng, hip, mid, 2.7, 3.1, 2.2, 2.6)
        limb(b, rng, mid, knee, 2.2, 2.6, 1.9, 2.3)
    with b.part(shin, knee, parent=thigh, extras={"part": 4, "bend": 0.35}):
        limb(b, rng, knee, foot, 2.0, 2.4, 1.5, 1.9)
        # The knee: a blunt drum of shell, the joint the leg turns on.
        b.hull([(knee.x - 1.1, knee.y - 1.1, knee.z - 0.9), (knee.x + 1.1, knee.y - 1.1, knee.z - 0.9),
                (knee.x + 1.1, knee.y + 1.1, knee.z - 0.9), (knee.x - 1.1, knee.y + 1.1, knee.z - 0.9),
                (knee.x - 0.8, knee.y - 0.8, knee.z + 1.0), (knee.x + 0.8, knee.y - 0.8, knee.z + 1.0),
                (knee.x + 0.8, knee.y + 0.8, knee.z + 1.0), (knee.x - 0.8, knee.y + 0.8, knee.z + 1.0)],
               "shell", bevel=0.13)
    # The slabs that armour the thigh and the shin, so the leg reads as layered mineral.
    with b.part(thigh):
        for (t, w, ln) in ((0.34, 1.15, 1.7), (0.74, 0.90, 1.3)):
            p = hip.lerp(knee, t)
            slab(b, rng, (p.x + s * 1.2, p.y, p.z), ln, 0.0, w, 0.30, "side",
                 yaw=90.0, pitch=rng.uniform(-14.0, 14.0))
    with b.part(shin):
        # The foot: a blunt pad of broken mineral. There are no toes and no claws.
        slab(b, rng, (foot.x, foot.y, 0.50), 1.45, 1.70, 0.0, 0.52, "up", yaw=rng.uniform(0.0, 60.0))
        # Crystal at the joint.
        spray(b, (knee.x, knee.y, knee.z + 0.7), (s * 0.3, 0.1, 1.0), 2, 0.9, 0.20, rng,
              spread=0.45, seg=5, sink=0.12)
    # The light in the crack where the leg meets the body.
    for i in range(4):
        a0 = 2 * math.pi * i / 4
        a1 = 2 * math.pi * (i + 1) / 4
        r = 1.25
        vein(b, [(hip.x + r * math.cos(a0), hip.y + r * math.sin(a0), hip.z - 1.35),
                 (hip.x + r * math.cos(a1), hip.y + r * math.sin(a1), hip.z - 1.35)],
             0.16, (0.0, 0.0, -1.0), thick=0.08)


def tail(b, rng):
    """The tail: two shrinking courses of shell and a crystal point at the end."""
    for (y, z, s) in ((9.4, 7.8, 1.5), (10.8, 7.5, 1.0)):
        slab(b, rng, (0.0, y, z), s * 0.85, s, 0.0, s * 0.7, "up", pitch=-12.0)
    shard(b, (0.0, 11.6, 7.2), (0.0, 13.4, 7.9), 0.55, "crystal", seg=6, shoulder=0.62, taper=0.72)


def veins(b):
    """The light in the cracks: broken ribbons running along the body between the courses of shell.

    Each seam is cut into short pieces with gaps between them, because light that runs unbroken
    reads as a pipe fitted to the beast and light that breaks reads as a crack in it.
    """
    # The seam down the middle of each flank, broken into three pieces.
    for s in (-1.0, 1.0):
        for (y0, y1, r0, r1, z0, z1) in ((-4.8, -2.6, 4.20, 4.55, 8.5, 8.4),
                                        (-1.4, 0.9, 4.55, 4.50, 8.4, 8.3),
                                        (2.1, 4.2, 4.50, 3.80, 8.3, 8.2)):
            vein(b, [(s * r0, y0, z0), (s * r1, y1, z1)], 0.15, (s * 1.0, 0.0, 0.0), thick=0.07)
    # The seam that runs along the crest of the back, broken into two pieces.
    vein(b, [(0.0, -5.6, 10.4), (0.0, -3.2, 11.1)], 0.13, (0.0, 0.0, 1.0), thick=0.06)
    vein(b, [(0.0, -0.6, 11.5), (0.0, 2.6, 11.4)], 0.13, (0.0, 0.0, 1.0), thick=0.06)
    # The seam that rings the mouth of the chest cavity: it follows the rim, so it curves.
    rim = []
    for k in range(7):
        a = math.pi * (0.12 + 0.76 * k / 6.0)
        rim.append((1.95 * math.cos(a), -10.0 + 0.5 * math.sin(a), 8.5 + 1.15 * math.sin(a)))
    vein(b, rim, 0.09, (0.0, -1.0, 0.25), thick=0.04)
    # The seams that run out of the flank into the legs.
    for s in (-1.0, 1.0):
        for (y, z) in ((-4.6, 8.0), (0.4, 7.9), (4.6, 8.0)):
            vein(b, [(s * 4.4, y, z), (s * 3.4, y, z - 0.5), (s * 2.4, y, z - 0.9)],
                 0.12, (s * 1.0, 0.0, 0.0), thick=0.06)


def build(b):
    rng = random.Random(SEED)
    keel(b, rng)
    courses(b, rng)
    chest(b, rng)
    head(b, rng)
    brow(b, rng)
    columns(b, rng)
    growth(b, rng)
    for s in (-1, 1):
        for index, spec in enumerate(LEGS):
            leg(b, rng, s, spec, index)
    tail(b, rng)
    veins(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.clustertitan", b, out_path(DEFAULT_OUT),
                  {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=3.0, max_edge=1.3)


run(main)
