"""Burrower, a star beast that lives under the snow: a low digging wedge, 4.4 m long and 1.5 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/burrower.py -- [out.glb]

The one that goes under. Its whole front is a shovel: a broad plate of shell tipped down into the
ground, with two crystal drills set in the brow that turn the snow in front of it. The body behind
the shovel is flat and wide, so it slides under the surface, and a row of thin fins down the back
is what shows when it is half sunk. The legs are short and end in flat spades. Light leaks out of
the seam where the shovel meets the body, and out of the core in the chest.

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

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../build/tmp/burrower.glb")
SEED = 7401
RADIUS = 2.4
HEIGHT = 1.5

# (y, half width, floor, ridge): the line of the body from the shovel back to the tail.
STATIONS = [
    (-1.30, 0.62, 0.20, 0.46),
    (-0.70, 0.74, 0.26, 0.66),
    (0.00, 0.66, 0.30, 0.78),
    (0.70, 0.52, 0.32, 0.74),
    (1.30, 0.30, 0.36, 0.62),
    (1.74, 0.10, 0.40, 0.52),
]


def profile(y):
    """The floor height, the ridge height and the half width of the body at a point along it."""
    if y <= STATIONS[0][0]:
        s = STATIONS[0]
        return s[2], s[3], s[1]
    for i in range(len(STATIONS) - 1):
        a, b = STATIONS[i], STATIONS[i + 1]
        if a[0] <= y <= b[0]:
            u = (y - a[0]) / (b[0] - a[0])
            return (a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u, a[1] + (b[1] - a[1]) * u)
    s = STATIONS[-1]
    return s[2], s[3], s[1]


def course(b, rng, t, count, half_t, half_r, tilt, phase=0.0, thick=0.06, n=6, bevel=0.0,
           jitter=0.05, front=0.0):
    """One course of shell slabs round the body, at t of the way from its floor to its ridge."""
    for i in range(count):
        a = phase + 2.0 * math.pi * i / count + rng.uniform(-0.12, 0.12)
        r = 1.0 + rng.uniform(-jitter, jitter)
        y = r * math.sin(a)
        z0, z1, hw = profile(y)
        cut = 1.0 - front * max(0.0, -math.sin(a)) ** 2
        with b.xf(tr(hw * r * cut * math.cos(a), y, z0 + (z1 - z0) * t + rng.uniform(-0.02, 0.02))
                  @ rot("Z", math.degrees(a) - 90.0) @ rot("X", -tilt)):
            plate(b, (0.0, 0.0, 0.0), (half_t, half_r, thick), rng, "shell", n=n, bevel=bevel)


def post(b, rng, c, half_h, half_d, thick, yaw=0.0, lean=0.0, n=6, bevel=0.0):
    """A slab standing on edge: its tall side is up and its face looks out to the side."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("Z", yaw) @ rot("Y", 90.0 + lean)):
        plate(b, (0.0, 0.0, 0.0), (half_h, half_d, thick), rng, "shell", n=n, bevel=bevel)


def core(b):
    """The rough inner mass of rock, so the body is solid under the courses of slabs."""
    pts = []
    for (y, hw, z0, z1) in STATIONS:
        pts += [(-hw, y, z0), (hw, y, z0), (-hw * 0.76, y, z1), (hw * 0.76, y, z1)]
    b.hull(pts, "shell")


def courses(b, rng):
    """The shell: three low courses that follow the flat line of the back."""
    course(b, rng, 0.10, 9, 0.30, 0.24, 16.0, phase=0.2, thick=0.06, n=5, front=0.10)
    course(b, rng, 0.46, 10, 0.32, 0.27, 34.0, phase=0.6, thick=0.06, n=6, bevel=0.026, front=0.12)
    course(b, rng, 0.82, 8, 0.28, 0.26, 18.0, phase=0.1, thick=0.055, n=6, bevel=0.024, front=0.14)


def shovel(b, rng):
    """The front: a broad plate tipped into the ground, with the drills set in its brow."""
    # The plate itself, laid in three overlapping leaves so the edge steps.
    for (y, half_w, half_l, tilt, z) in ((-1.44, 0.66, 0.30, 34.0, 0.34),
                                         (-1.72, 0.60, 0.26, 44.0, 0.20),
                                         (-1.94, 0.50, 0.20, 54.0, 0.09)):
        with b.xf(tr(0.0, y, z) @ rot("X", -tilt)):
            plate(b, (0.0, 0.0, 0.0), (half_w, half_l, 0.055), rng, "shell", n=7, bevel=0.026)
    # The side cheeks that hold the shovel to the shoulders.
    for s in (-1, 1):
        with b.xf(tr(s * 0.66, -1.28, 0.36) @ rot("Z", s * 22.0) @ rot("Y", -s * 52.0)):
            plate(b, (0.0, 0.0, 0.0), (0.30, 0.24, 0.055), rng, "shell", n=6, bevel=0.024)
    # The drills: two long crystal cones pointing forward and down.
    for s in (-1, 1):
        shard(b, (s * 0.30, -1.56, 0.36), (s * 0.34, -2.34, 0.05), 0.115, "crystal", seg=6,
              shoulder=0.55, taper=0.55, twist=0.9)
        spray(b, (s * 0.30, -1.52, 0.40), (s * 0.42, -1.90, 0.52), 3, 0.20, 0.045, rng,
              spread=0.6, seg=5)
    # The brow: the slab the light sensitive fan stands on.
    with b.xf(tr(0.0, -1.36, 0.52) @ rot("X", -24.0)):
        plate(b, (0.0, 0.0, 0.0), (0.34, 0.14, 0.05), rng, "shell", n=6, bevel=0.022)


def limbs(b, rng):
    """Four short legs that end in flat spades."""
    for s in (-1, 1):
        # The front leg, set under the shoulder of the shovel.
        with b.xf(tr(s * 0.60, -0.70, 0.46) @ rot("Y", -s * 34.0)):
            plate(b, (0.0, 0.0, 0.0), (0.20, 0.24, 0.06), rng, "shell", n=6, bevel=0.024)
        post(b, rng, (s * 0.68, -0.74, 0.24), 0.22, 0.13, 0.06, yaw=s * 8.0, n=5)
        with b.xf(tr(s * 0.70, -0.80, 0.05) @ rot("X", 14.0) @ rot("Z", -s * 18.0)):
            plate(b, (0.0, 0.0, 0.0), (0.20, 0.26, 0.05), rng, "shell", n=5, bevel=0.020)
        # The back leg, heavier, braced under the haunch.
        with b.xf(tr(s * 0.50, 0.78, 0.50) @ rot("Y", -s * 30.0)):
            plate(b, (0.0, 0.0, 0.0), (0.22, 0.26, 0.065), rng, "shell", n=6, bevel=0.024)
        post(b, rng, (s * 0.58, 0.82, 0.26), 0.24, 0.15, 0.065, yaw=-s * 8.0, n=5)
        with b.xf(tr(s * 0.60, 0.86, 0.055) @ rot("X", 10.0) @ rot("Z", s * 16.0)):
            plate(b, (0.0, 0.0, 0.0), (0.22, 0.26, 0.055), rng, "shell", n=5, bevel=0.020)


def fins(b, rng):
    """The row of thin fins down the back: what shows when it is half sunk in the snow."""
    for i in range(7):
        y = -1.02 + i * 0.42
        z0, z1, _ = profile(y)
        h = 0.40 - 0.028 * abs(i - 2.4)
        shard(b, (0.0, y, z1 - 0.05), (0.0, y + 0.20, z1 + h), 0.060, "crystal", seg=5,
              shoulder=0.55, taper=0.42, twist=0.15)
        if i % 2 == 0:
            for s in (-1, 1):
                spray(b, (s * 0.34, y, z1 - 0.16), (s * 0.72, y + 0.10, z1 + 0.10), 3, 0.20, 0.036,
                      rng, spread=0.6, seg=5)


def light(b, rng):
    """The core and the seams: the light that tells the player where it is."""
    # The core, showing through the chest behind the shovel.
    pocket(b, (0.0, -1.10, 0.44), (0.0, -1.30, 0.62), 0.20, rng, n=5, mat="crystal", core="vein")
    # The seam where the shovel meets the body.
    vein(b, [(-0.60, -1.22, 0.40), (-0.30, -1.30, 0.50), (0.0, -1.33, 0.53), (0.30, -1.30, 0.50),
             (0.60, -1.22, 0.40)], 0.036, (0.0, -0.7, 0.7), thick=0.026)
    # The seam down the spine, under the fins.
    vein(b, [(0.0, -1.16, 0.52), (0.0, -0.50, 0.72), (0.0, 0.30, 0.80), (0.0, 1.10, 0.72),
             (0.0, 1.66, 0.56)], 0.034, (0.0, 0.0, 1.0), thick=0.024)
    # The flank seams, where the courses meet.
    for s in (-1, 1):
        vein(b, [(s * 0.72, -0.90, 0.40), (s * 0.70, -0.20, 0.50), (s * 0.62, 0.50, 0.52)],
             0.030, (s * 1.0, 0.0, 0.0), thick=0.022)
        vein(b, [(s * 0.56, 0.66, 0.52), (s * 0.36, 1.26, 0.52)], 0.030, (s * 1.0, 0.0, 0.0),
             thick=0.022)
    # The light under the brow, where the fan of crystals stands.
    spray(b, (0.0, -1.42, 0.56), (0.0, -1.10, 0.80), 5, 0.22, 0.034, rng, spread=0.75, seg=5)
    b.ball((0.0, -1.46, 0.50), 0.050, "vein", n=10)


def build(b):
    rng = random.Random(SEED)
    core(b)
    courses(b, rng)
    shovel(b, rng)
    limbs(b, rng)
    fins(b, rng)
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
    print(f"burrower: z {min(zs):.3f}..{max(zs):.3f} (limit {HEIGHT}), "
          f"max radial {max(rad):.3f} (limit {RADIUS})")
    export_static("unit.burrower", b, out_path(DEFAULT_OUT),
                  {"kind": "unit", "radius": RADIUS, "height": HEIGHT, "tier": 0},
                  ao_dist=0.9, max_edge=0.8)


run(main)
