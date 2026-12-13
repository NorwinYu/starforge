"""Burster, the star beast that blows itself up: a swollen crystal pod on four stubby legs, 1.8 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/burster.py -- [out.glb]

The one that runs at you. It has no weapon: the whole body is the charge. A round pod of shell,
cracked open along its seams so the core shows through everywhere, carried on four short legs that
end in flat pads. Short crystal spikes stand out of the shell, more of them the closer to the top,
and the top itself is a single blunt spike with the brightest light under it. It reads as a bomb
with legs: anything that has seen one knows to kill it before it arrives.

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

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../build/tmp/burster.glb")
SEED = 7609
RADIUS = 1.8
HEIGHT = 1.9

POD_Z = 0.92
POD_R = 0.74


def post(b, rng, c, half_h, half_d, thick, yaw=0.0, lean=0.0, n=6, bevel=0.0):
    """A slab standing on edge: its tall side is up and its face looks out to the side."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("Z", yaw) @ rot("Y", 90.0 + lean)):
        plate(b, (0.0, 0.0, 0.0), (half_h, half_d, thick), rng, "shell", n=n, bevel=bevel)


def pod(b, rng):
    """The pod: a rough ball of rock with four courses of slabs laid over it."""
    b.ball((0.0, 0.0, POD_Z), POD_R * 0.92, "shell", n=20)
    # (height of the course, radius of the ring, slabs, half tangent, half radial, tilt)
    for (z, r, count, half_t, half_r, tilt, phase) in ((0.42, 0.58, 7, 0.22, 0.20, 30.0, 0.3),
                                                       (0.74, 0.76, 9, 0.24, 0.22, 16.0, 0.1),
                                                       (1.08, 0.74, 9, 0.23, 0.21, -8.0, 0.6),
                                                       (1.40, 0.50, 7, 0.20, 0.19, -30.0, 0.2)):
        for i in range(count):
            a = phase + 2.0 * math.pi * i / count + rng.uniform(-0.13, 0.13)
            rr = r * (1.0 + rng.uniform(-0.06, 0.06))
            with b.xf(tr(rr * math.cos(a), rr * math.sin(a), z + rng.uniform(-0.03, 0.03))
                      @ rot("Z", math.degrees(a) - 90.0) @ rot("X", -tilt)):
                plate(b, (0.0, 0.0, 0.0), (half_t, half_r, 0.055), rng, "shell", n=6, bevel=0.024)


def seams(b, rng):
    """The cracks the core shows through: this is what makes it read as a charge."""
    # Four great cracks running up the pod, between the courses.
    for i in range(4):
        a = 0.4 + i * math.pi / 2
        pts = []
        for (z, r) in ((0.44, 0.60), (0.72, 0.80), (1.04, 0.80), (1.34, 0.56)):
            aa = a + 0.25 * math.sin(z * 3.1 + i)
            pts.append((r * math.cos(aa), r * math.sin(aa), z))
        vein(b, pts, 0.040, (math.cos(a), math.sin(a), 0.0), thick=0.028)
    # The belt round the middle, where the two middle courses meet.
    belt = []
    for i in range(9):
        a = 2.0 * math.pi * i / 9
        belt.append((0.80 * math.cos(a), 0.80 * math.sin(a), 0.90 + 0.03 * math.sin(i * 2.1)))
    belt.append(belt[0])
    vein(b, belt, 0.036, (0.0, 0.0, 1.0), thick=0.026)
    # The core showing through the chest, the brightest thing on it.
    pocket(b, (0.0, -0.70, 0.90), (0.0, -1.0, 0.42), 0.20, rng, n=5, mat="crystal", core="vein")


def spikes(b, rng):
    """The spikes: short and blunt round the pod, one tall one on top."""
    for i in range(9):
        a = 2.0 * math.pi * i / 9 + 0.35
        z = 0.60 + 0.62 * ((i * 5) % 9) / 8
        r = POD_R * math.sqrt(max(0.05, 1 - ((z - POD_Z) / POD_R) ** 2))
        base = (r * math.cos(a), r * math.sin(a), z)
        out = 0.22 + 0.08 * ((i * 3) % 4) / 3
        tip = (base[0] + math.cos(a) * out, base[1] + math.sin(a) * out, z + 0.16)
        shard(b, base, tip, 0.062, "crystal", seg=5, shoulder=0.60, taper=0.55, twist=0.2)
    # The top spike, and the light under it.
    shard(b, (0.0, 0.0, 1.46), (0.0, 0.02, 1.88), 0.090, "crystal", seg=6, shoulder=0.58, taper=0.50,
          twist=0.4)
    spray(b, (0.0, 0.0, 1.50), (0.0, 0.0, 1.80), 4, 0.20, 0.040, rng, spread=0.8, seg=5)
    b.ball((0.0, 0.0, 1.52), 0.085, "vein", n=12)
    # The brow fan: light sensitive crystals in place of eyes, low on the front.
    spray(b, (0.0, -0.74, 1.02), (0.0, -0.50, 1.24), 5, 0.18, 0.030, rng, spread=0.75, seg=5)
    b.ball((0.0, -0.80, 0.98), 0.045, "vein", n=10)


def legs(b, rng):
    """Four stubby legs that end in flat pads."""
    for (sx, sy, yaw) in ((-1, -1, 42.0), (1, -1, -42.0), (-1, 1, 138.0), (1, 1, -138.0)):
        hip = (sx * 0.40, sy * 0.40, 0.56)
        foot = (sx * 0.66, sy * 0.66, 0.06)
        with b.xf(tr(hip[0], hip[1], hip[2]) @ rot("Z", yaw) @ rot("X", -30.0)):
            plate(b, (0.0, 0.0, 0.0), (0.20, 0.16, 0.055), rng, "shell", n=6, bevel=0.022)
        post(b, rng, ((hip[0] + foot[0]) / 2, (hip[1] + foot[1]) / 2, 0.30), 0.26, 0.11, 0.06,
             yaw=yaw, lean=-20.0, n=5)
        with b.xf(tr(foot[0], foot[1], 0.055) @ rot("Z", yaw)):
            plate(b, (0.0, 0.0, 0.0), (0.18, 0.20, 0.055), rng, "shell", n=6, bevel=0.020)


def build(b):
    rng = random.Random(SEED)
    pod(b, rng)
    seams(b, rng)
    spikes(b, rng)
    legs(b, rng)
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
    print(f"burster: z {min(zs):.3f}..{max(zs):.3f} (limit {HEIGHT}), "
          f"max radial {max(rad):.3f} (limit {RADIUS})")
    export_static("unit.burster", b, out_path(DEFAULT_OUT),
                  {"kind": "unit", "radius": RADIUS, "height": HEIGHT, "tier": 0},
                  ao_dist=0.6, max_edge=0.7)


run(main)
