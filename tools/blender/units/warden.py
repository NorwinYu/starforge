"""Warden, the star beast that shields its pack: a tall crystal lantern, 3.6 m across and 4.6 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/warden.py -- [out.glb]

The one that holds the others together. It stands on four splayed legs that end in flat pads, and
out of the middle of the body rises a stalk of stacked shell slabs, each course a little narrower
than the one under it, up to a crown: a cluster of long crystal shards that open like a hand round
a core of light. That core is what it throws the shield from, so the crown is the brightest thing
on the field. The body below is small and low, so the silhouette reads as a lamp on a stand and
not as another brute.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin
sits on the ground under the centre. SF_FAST=1 coarsens the ambient occlusion bake.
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

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../build/tmp/warden.glb")
SEED = 7507
RADIUS = 2.0
HEIGHT = 4.6

# The stalk: (z of the course, half width, half depth). It narrows as it climbs, then flares under the crown.
STALK = [
    (0.92, 0.40, 0.36),
    (1.28, 0.33, 0.30),
    (1.64, 0.27, 0.25),
    (2.00, 0.22, 0.21),
    (2.36, 0.19, 0.18),
    (2.72, 0.20, 0.19),
    (3.06, 0.28, 0.27),
]


def post(b, rng, c, half_h, half_d, thick, yaw=0.0, lean=0.0, n=6, bevel=0.0):
    """A slab standing on edge: its tall side is up and its face looks out to the side."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("Z", yaw) @ rot("Y", 90.0 + lean)):
        plate(b, (0.0, 0.0, 0.0), (half_h, half_d, thick), rng, "shell", n=n, bevel=bevel)


def body(b, rng):
    """The low body the stalk stands on: a flat pod of shell with a lit chest."""
    pts = []
    for (y, hw, z0, z1) in ((-0.62, 0.26, 0.50, 0.86), (-0.24, 0.44, 0.42, 0.98),
                            (0.24, 0.42, 0.42, 0.96), (0.62, 0.22, 0.52, 0.84)):
        pts += [(-hw, y, z0), (hw, y, z0), (-hw * 0.74, y, z1), (hw * 0.74, y, z1)]
    b.hull(pts, "shell")
    # Two courses of slabs round it, so the outline steps.
    for (z, rx, ry, count, half_t, half_r, tilt, phase) in ((0.50, 0.40, 0.62, 8, 0.17, 0.16, 30.0, 0.2),
                                                             (0.76, 0.34, 0.56, 7, 0.17, 0.17, 22.0, 0.7)):
        for i in range(count):
            a = phase + 2.0 * math.pi * i / count + rng.uniform(-0.12, 0.12)
            r = 1.0 + rng.uniform(-0.05, 0.05)
            with b.xf(tr(rx * r * math.cos(a), ry * r * math.sin(a), z + rng.uniform(-0.02, 0.02))
                      @ rot("Z", math.degrees(a) - 90.0) @ rot("X", -tilt)):
                plate(b, (0.0, 0.0, 0.0), (half_t, half_r, 0.055), rng, "shell", n=6, bevel=0.022)
    # The head: a small wedge carried forward and low, with the crystal fan on the brow.
    pts = []
    for (y, hw, z0, z1) in ((-0.66, 0.20, 0.52, 0.82), (-0.90, 0.15, 0.48, 0.72),
                            (-1.08, 0.06, 0.44, 0.58)):
        pts += [(-hw, y, z0), (hw, y, z0), (-hw * 0.7, y, z1), (hw * 0.7, y, z1)]
    b.hull(pts, "shell")
    with b.xf(tr(0.0, -0.86, 0.735) @ rot("X", -22.0)):
        plate(b, (0.0, 0.0, 0.0), (0.13, 0.09, 0.04), rng, "shell", n=6, bevel=0.018)


def legs(b, rng):
    """Four splayed legs that end in flat pads: it stands like a lamp on a tripod and a half."""
    for (sx, sy, yaw) in ((-1, -1, 38.0), (1, -1, -38.0), (-1, 1, 142.0), (1, 1, -142.0)):
        hip = (sx * 0.34, sy * 0.44, 0.62)
        foot = (sx * 0.98, sy * 1.12, 0.06)
        # The hip slab.
        with b.xf(tr(hip[0], hip[1], hip[2]) @ rot("Z", yaw) @ rot("X", -34.0)):
            plate(b, (0.0, 0.0, 0.0), (0.20, 0.14, 0.05), rng, "shell", n=6, bevel=0.020)
        # The leg: two slabs on edge, leaning out toward the foot.
        mid = ((hip[0] + foot[0]) / 2, (hip[1] + foot[1]) / 2, 0.34)
        with b.xf(tr(mid[0], mid[1], mid[2]) @ rot("Z", yaw) @ rot("Y", 90.0 - 52.0)):
            plate(b, (0.0, 0.0, 0.0), (0.36, 0.085, 0.05), rng, "shell", n=5, bevel=0.018)
        # The pad.
        with b.xf(tr(foot[0], foot[1], 0.05) @ rot("Z", yaw)):
            plate(b, (0.0, 0.0, 0.0), (0.20, 0.24, 0.05), rng, "shell", n=6, bevel=0.020)
        # A small knot of crystal at the knee.
        spray(b, (mid[0], mid[1], 0.42), (mid[0] * 1.2, mid[1] * 1.2, 0.80), 3, 0.20, 0.036, rng,
              spread=0.6, seg=5)


def stalk(b, rng):
    """The stalk: courses of slabs, each a little narrower than the one under it."""
    for (z, hw, hd) in STALK:
        # Four slabs round a square core, laid like a collar.
        for (dx, dy, yaw) in ((0.0, -hd, 0.0), (hw, 0.0, 90.0), (0.0, hd, 180.0), (-hw, 0.0, 270.0)):
            with b.xf(tr(dx, dy, z + rng.uniform(-0.02, 0.02)) @ rot("Z", yaw + rng.uniform(-6.0, 6.0))
                      @ rot("X", -12.0)):
                plate(b, (0.0, 0.0, 0.0), (hw * 0.96, 0.16, 0.05), rng, "shell", n=6, bevel=0.022)
    # The inner core of the stalk, so it is solid between the collars.
    b.hull([(-0.20, -0.18, 0.90), (0.20, -0.18, 0.90), (-0.20, 0.18, 0.90), (0.20, 0.18, 0.90),
            (-0.12, -0.11, 3.10), (0.12, -0.11, 3.10), (-0.12, 0.11, 3.10), (0.12, 0.11, 3.10)], "shell")


def crown(b, rng):
    """The crown: long crystal shards opening round the core, like a hand round a lamp."""
    top = 3.16
    # The collar the crown grows out of.
    with b.xf(tr(0.0, 0.0, top + 0.04)):
        plate(b, (0.0, 0.0, 0.0), (0.34, 0.32, 0.06), rng, "shell", n=7, bevel=0.026)
    # Seven long shards, leaning out a little more the further round they stand.
    for i in range(7):
        a = 2.0 * math.pi * i / 7 + 0.2
        lean = 0.30 + 0.10 * math.sin(i * 1.7)
        length = 1.16 + 0.22 * math.sin(i * 2.3)
        base = (0.16 * math.cos(a), 0.16 * math.sin(a), top + 0.06)
        tip = (base[0] + math.cos(a) * lean * length, base[1] + math.sin(a) * lean * length,
               top + 0.06 + length)
        shard(b, base, tip, 0.085, "crystal", seg=6, shoulder=0.58, taper=0.55, twist=0.3)
        spray(b, (base[0], base[1], top + 0.10), (base[0] * 2.4, base[1] * 2.4, top + 0.40), 3, 0.22,
              0.040, rng, spread=0.7, seg=5)
    # One straight shard up the middle, the tallest thing on it.
    shard(b, (0.0, 0.0, top + 0.10), (0.0, 0.03, top + 1.36), 0.095, "crystal", seg=6,
          shoulder=0.60, taper=0.50, twist=0.5)
    # The core of light the crown stands round.
    b.ball((0.0, 0.0, top + 0.46), 0.20, "vein", n=16)


def light(b, rng):
    """The core and the seams: the light that tells the player where it is."""
    # The chest core, showing through the front of the body.
    pocket(b, (0.0, -0.56, 0.70), (0.0, -0.72, 0.46), 0.15, rng, n=5, mat="crystal", core="vein")
    # The light that runs up the stalk, in the grooves between the collars.
    for s in (-1, 1):
        vein(b, [(s * 0.24, -0.16, 0.98), (s * 0.18, -0.14, 1.60), (s * 0.14, -0.12, 2.30),
                 (s * 0.16, -0.14, 3.02)], 0.030, (s * 0.8, -0.6, 0.0), thick=0.022)
        vein(b, [(s * 0.22, 0.16, 1.06), (s * 0.17, 0.13, 1.72), (s * 0.13, 0.11, 2.40),
                 (s * 0.15, 0.13, 3.00)], 0.028, (s * 0.8, 0.6, 0.0), thick=0.020)
    # The seam round the base of the stalk.
    vein(b, [(-0.34, -0.30, 0.94), (0.0, -0.38, 0.96), (0.34, -0.30, 0.94)], 0.030,
         (0.0, -0.7, 0.7), thick=0.022)
    # The brow fan and the light under it.
    spray(b, (0.0, -0.94, 0.74), (0.0, -0.66, 0.90), 5, 0.18, 0.030, rng, spread=0.75, seg=5)
    b.ball((0.0, -0.98, 0.66), 0.042, "vein", n=10)


def build(b):
    rng = random.Random(SEED)
    body(b, rng)
    legs(b, rng)
    stalk(b, rng)
    crown(b, rng)
    light(b, rng)
    # The feet stand on the ground: nothing sinks below it.
    for v in b.bm.verts:
        if v.co.z < 0.0:
            v.co.z = 0.0


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    zs = [v.co.z for v in b.bm.verts]
    rad = [math.hypot(v.co.x, v.co.y) for v in b.bm.verts]
    print(f"warden: z {min(zs):.3f}..{max(zs):.3f} (limit {HEIGHT}), "
          f"max radial {max(rad):.3f} (limit {RADIUS})")
    export_static("unit.warden", b, out_path(DEFAULT_OUT),
                  {"kind": "unit", "radius": RADIUS, "height": HEIGHT, "tier": 0},
                  ao_dist=1.0, max_edge=0.9)


run(main)
