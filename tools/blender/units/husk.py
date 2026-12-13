"""Star husk, the remains a crystal beast leaves when it dies: the drop the player melts down.

Run: Blender -b --factory-startup -P tools/blender/units/husk.py -- [out.glb]

The carcass has stopped growing. The shell broke into angular slabs that fell where the body
dropped, the crystal that grew out of it is snapped stumps, and a dim cyan light still leaks
from the hollow where the core was. Nothing about it is alive: no face, no limb, no pose.

The render layer scales this model by tier, so every shape here is faceted and large enough to
keep reading under magnification. Blender space is Z up, the model faces -Y, one unit is one
metre and the origin sits on the ground under the centre. SF_FAST=1 coarsens the AO bake.
"""

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.crystal import plate, shard, spray, vein  # noqa: E402
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../build/tmp/husk.glb")
SEED = 7107
RADIUS = 1.0
HEIGHT = 0.9


def stump(b, base, r, h, mat="crystal", sides=6, phase=0.0, lean=(0.0, 0.0), slant=0.25):
    """A snapped crystal: a prism whose crown is a slanted fracture surface, not a point."""
    x0, y0, z0 = base
    pts = []
    for i in range(sides):
        a = phase + 2 * math.pi * i / sides
        pts.append((x0 + r * math.cos(a), y0 + r * math.sin(a), z0))
        pts.append((x0 + r * 0.88 * math.cos(a) + lean[0], y0 + r * 0.88 * math.sin(a) + lean[1],
                    z0 + h + slant * r * math.cos(a + 0.7)))
    b.hull(pts, mat)


def bowl(b, rng):
    """The shell that collapsed where the beast fell: slabs standing round the hollow, leaning out."""
    for i in range(10):
        a = 2 * math.pi * i / 10 + rng.uniform(-0.10, 0.10)
        r = 0.30 + rng.uniform(-0.03, 0.06)
        h = 0.13 + rng.uniform(0.0, 0.13)
        with b.xf(tr(r * math.cos(a), r * math.sin(a), h * 0.45) @ rot("Z", math.degrees(a) - 90.0)
                  @ rot("X", -rng.uniform(14.0, 44.0))):
            plate(b, (0.0, 0.0, 0.0), (0.13 + rng.uniform(0.0, 0.07), 0.035, h), rng, "shell", n=6, bevel=0.012)
    # A second, lower course outside it, so the mound has a foot and is not a single ring of cards.
    for i in range(7):
        a = 2 * math.pi * i / 7 + 0.35 + rng.uniform(-0.15, 0.15)
        r = 0.47 + rng.uniform(-0.04, 0.07)
        with b.xf(tr(r * math.cos(a), r * math.sin(a), 0.05) @ rot("Z", math.degrees(a) + rng.uniform(-25.0, 25.0))
                  @ rot("X", -rng.uniform(50.0, 72.0))):
            plate(b, (0.0, 0.0, 0.0), (0.15 + rng.uniform(0.0, 0.08), 0.03, 0.10 + rng.uniform(0.0, 0.06)), rng,
                  "shell", n=6, bevel=0.010)
    # The floor of the hollow: one flat slab the core sits on.
    plate(b, (0.0, 0.0, 0.035), (0.30, 0.28, 0.07), rng, "shell", n=9, bevel=0.012)


def heart(b, rng):
    """The last light in the core, and the cracks it leaks out along."""
    b.ball((0.0, 0.0, 0.11), (0.13, 0.12, 0.08), "vein", n=14)
    # Small crystals standing in the hollow, still growing toward the light.
    spray(b, (0.0, 0.0, 0.09), (0.0, 0.0, 1.0), 7, 0.30, 0.035, rng, spread=0.75, seg=5, sink=0.03)
    # Cracks of light running out between the slabs.
    for i in range(5):
        a = 2 * math.pi * i / 5 + 0.5 + rng.uniform(-0.2, 0.2)
        pts = []
        for k in range(4):
            rr = 0.10 + 0.13 * k
            aa = a + 0.22 * math.sin(k * 1.7 + i)
            pts.append((rr * math.cos(aa), rr * math.sin(aa), 0.075 + 0.012 * k))
        vein(b, pts, 0.026, (0.0, 0.0, 1.0), thick=0.02)


def crystals(b, rng):
    """The crystal that stopped growing: snapped stumps, two whole spires, and shards on the ground."""
    for i in range(7):
        a = 2 * math.pi * i / 7 + 0.3 + rng.uniform(-0.2, 0.2)
        r = 0.20 + rng.uniform(0.0, 0.20)
        h = 0.20 + rng.uniform(0.0, 0.22)
        tilt = rng.uniform(22.0, 52.0)
        with b.xf(tr(r * math.cos(a), r * math.sin(a), 0.03) @ rot("Z", math.degrees(a)) @ rot("Y", tilt)):
            stump(b, (0.0, 0.0, 0.0), 0.045 + rng.uniform(0.0, 0.04), h, "crystal", sides=6,
                  phase=rng.uniform(0.0, 1.0), lean=(0.03, 0.02), slant=rng.uniform(-0.5, 0.5))
    # Two spires that were still whole when the beast died: they hold the silhouette up.
    for (x, y, h, lean, yaw) in ((0.10, -0.12, 0.78, 12.0, 20.0), (-0.16, 0.10, 0.56, 24.0, 200.0)):
        with b.xf(tr(x, y, 0.02) @ rot("Z", yaw) @ rot("Y", lean)):
            shard(b, (0.0, 0.0, 0.0), (0.0, 0.0, h), 0.075, "crystal", seg=6, shoulder=0.68, taper=0.82, twist=0.3)
            shard(b, (0.07, 0.03, 0.0), (0.13, 0.05, h * 0.55), 0.045, "crystal", seg=5, shoulder=0.6, taper=0.8)
            shard(b, (-0.06, 0.05, 0.0), (-0.12, 0.09, h * 0.42), 0.04, "crystal", seg=5, shoulder=0.6, taper=0.8)
    # Loose shards scattered round the mound.
    for i in range(11):
        a = 2 * math.pi * i / 11 + rng.uniform(0.0, 0.5)
        r = 0.56 + rng.uniform(0.0, 0.34)
        with b.xf(tr(r * math.cos(a), r * math.sin(a), 0.012) @ rot("Z", math.degrees(a) + rng.uniform(-40.0, 40.0))
                  @ rot("Y", rng.uniform(58.0, 78.0))):
            stump(b, (0.0, 0.0, 0.0), 0.022 + rng.uniform(0.0, 0.026), 0.07 + rng.uniform(0.0, 0.11), "crystal",
                  sides=5, phase=rng.uniform(0.0, 1.0), slant=0.6)


def build(b):
    rng = random.Random(SEED)
    bowl(b, rng)
    heart(b, rng)
    crystals(b, rng)
    # The remains lie on the ground: nothing sinks below it.
    for v in b.bm.verts:
        if v.co.z < 0.0:
            v.co.z = 0.0


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.husk", b, out_path(DEFAULT_OUT),
                  {"kind": "husk", "radius": RADIUS, "height": HEIGHT}, ao_dist=0.45, max_edge=0.22)


run(main)
