"""Shardling, the first tier of the star beasts: a dog sized crystal life, 1.4 m long and 1.2 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/shardling.py -- [out.glb]

The smallest of the star beasts. Its body is a low four legged frame of mineral shell: the rock has
broken into flat slabs that were laid down in overlapping courses, so the outline steps and breaks
instead of curving. The light of the core leaks out of the joints between the courses as thin veins.
The forelegs end in crystal blades it walks on, a fan of light sensitive crystals over the brow does
the work of eyes, and crystal grows out of the shoulders, the spine and the haunches.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin
sits on the ground under the centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import random
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.crystal import plate, pocket, shard, spray, vein  # noqa: E402
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../build/tmp/shardling.glb")
SEED = 7101
RADIUS = 1.2
HEIGHT = 1.4


# -------------------------------------------------------------------------------------------------------
# Shell vocabulary


def course(b, rng, z, rx, ry, count, half_t, half_r, tilt, phase=0.0, thick=0.05,
           mat="shell", n=6, bevel=0.0, jitter=0.05, yoff=0.0, front=0.0):
    """One course of shell slabs round the body.

    Every slab lies like a shingle: its long side points outward from the centre of the body and its
    outer edge dips, so a course reads as a ring of overlapping plates and the silhouette steps.
    The front factor narrows the chest, so the beast tapers into its neck instead of being a barrel.
    """
    for i in range(count):
        a = phase + 2.0 * math.pi * i / count + rng.uniform(-0.13, 0.13)
        r = 1.0 + rng.uniform(-jitter, jitter)
        cut = 1.0 - front * max(0.0, -math.sin(a)) ** 2
        with b.xf(tr(rx * r * cut * math.cos(a), yoff + ry * r * math.sin(a), z + rng.uniform(-0.015, 0.015))
                  @ rot("Z", math.degrees(a) - 90.0) @ rot("X", -tilt)):
            plate(b, (0.0, 0.0, 0.0), (half_t, half_r, thick), rng, mat, n=n, bevel=bevel)


def ridge(b, rng, y, z, half_x, half_y, thick, gap=0.05, tilt=18.0, mat="shell", n=5, bevel=0.0):
    """A pair of planks leaning apart on the spine, leaving a lit groove down the middle."""
    for s in (-1, 1):
        with b.xf(tr(s * gap, y, z) @ rot("Y", -s * tilt) @ rot("X", -13.0)):
            plate(b, (0.0, 0.0, 0.0), (half_x, half_y, thick), rng, mat, n=n, bevel=bevel)


def post(b, rng, c, half_h, half_d, thick, yaw=0.0, lean=0.0, mat="shell", n=6, bevel=0.0):
    """A slab standing on edge: its tall side is up and its face looks out to the side."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("Z", yaw) @ rot("Y", 90.0 + lean)):
        plate(b, (0.0, 0.0, 0.0), (half_h, half_d, thick), rng, mat, n=n, bevel=bevel)


def blade(b, base, tip, half_w, half_d, mat="crystal", shoulder=0.62, taper=0.45, sides=6):
    """A flattened crystal blade: a prism that narrows and ends in a point, not a cone."""
    base, tip = Vector(base), Vector(tip)
    d = tip - base
    length = d.length
    if length < 1e-6:
        return
    z = d.normalized()
    up = Vector((0.0, 0.0, 1.0))
    if abs(z.dot(up)) > 0.95:
        up = Vector((1.0, 0.0, 0.0))
    x = up.cross(z).normalized()
    y = z.cross(x).normalized()
    pts = []
    for i in range(sides):
        a = 2.0 * math.pi * i / sides
        pts.append(tuple(base + x * (math.cos(a) * half_w) + y * (math.sin(a) * half_d)))
        a2 = a + 0.3
        pts.append(tuple(base + z * (length * shoulder)
                         + x * (math.cos(a2) * half_w * taper) + y * (math.sin(a2) * half_d * taper)))
    pts.append(tuple(tip))
    b.hull(pts, mat)


# -------------------------------------------------------------------------------------------------------
# The model


def core(b):
    """The rough inner mass of rock, so the body is solid under the courses of slabs."""
    stations = [
        # (y, half width, floor, ridge)
        (-0.32, 0.10, 0.50, 0.70),
        (-0.12, 0.17, 0.42, 0.80),
        (0.10, 0.16, 0.40, 0.76),
        (0.34, 0.16, 0.42, 0.79),
        (0.50, 0.07, 0.52, 0.66),
    ]
    pts = []
    for (y, hw, z0, z1) in stations:
        pts += [(-hw, y, z0), (hw, y, z0), (-hw * 0.72, y, z1), (hw * 0.72, y, z1)]
    b.hull(pts, "shell")


def courses(b, rng):
    """The shell: four courses of slabs from the belly to the shoulder line."""
    # The belly course: the lowest slabs, the line the beast walks under.
    course(b, rng, 0.38, 0.13, 0.30, 5, 0.11, 0.11, 20.0, phase=0.3, thick=0.05, n=5,
           front=0.45)
    # The lower flank: the slabs that carry the weight down to the legs.
    course(b, rng, 0.50, 0.225, 0.34, 7, 0.12, 0.125, 44.0, phase=0.15, thick=0.05, n=5,
           front=0.38)
    # The upper flank: the main plate course, bevelled so its edges catch the light.
    course(b, rng, 0.65, 0.265, 0.36, 7, 0.135, 0.145, 30.0, phase=0.95, thick=0.05, n=6,
           bevel=0.022, front=0.40)
    # The shoulder caps: the top course, laid flat over the back.
    course(b, rng, 0.77, 0.19, 0.27, 5, 0.135, 0.14, 20.0, phase=0.65, thick=0.045, n=5,
           bevel=0.020, front=0.32)


def spine(b, rng):
    """The ridge: three pairs of planks with a lit groove down the middle."""
    for (y, z) in ((-0.28, 0.84), (-0.02, 0.87), (0.26, 0.83)):
        ridge(b, rng, y, z, 0.075, 0.135, 0.05, mat="shell")


def head(b, rng):
    """A narrow neck and a wedge of a head carried forward, with the crystal fan on the brow."""
    # The neck: two slabs standing on edge, so the head is clearly a head and not a spike.
    post(b, rng, (0.0, -0.38, 0.685), 0.105, 0.075, 0.05, mat="shell", n=5, bevel=0.018)
    post(b, rng, (0.0, -0.50, 0.700), 0.095, 0.070, 0.045, mat="shell", n=5, bevel=0.0)
    # The skull: a wedge that narrows and drops toward the muzzle.
    pts = []
    for (y, hw, z0, z1) in ((-0.54, 0.090, 0.56, 0.76), (-0.70, 0.075, 0.50, 0.66),
                            (-0.86, 0.035, 0.43, 0.55)):
        pts += [(-hw, y, z0), (hw, y, z0), (-hw * 0.7, y, z1), (hw * 0.7, y, z1)]
    b.hull(pts, "shell")
    # The nape: the slab that ties the head to the shoulders.
    with b.xf(tr(0.0, -0.40, 0.775) @ rot("X", 16.0)):
        plate(b, (0.0, 0.0, 0.0), (0.085, 0.075, 0.04), rng, "shell", n=5, bevel=0.0)
    # The brow: the slab the crystal fan stands on, tipped forward.
    with b.xf(tr(0.0, -0.62, 0.675) @ rot("X", -26.0)):
        plate(b, (0.0, 0.0, 0.0), (0.075, 0.070, 0.04), rng, "shell", n=6, bevel=0.018)
    # The cheeks: two slabs angled down and out.
    for s in (-1, 1):
        with b.xf(tr(s * 0.075, -0.63, 0.595) @ rot("Y", -s * 36.0) @ rot("X", -14.0)):
            plate(b, (0.0, 0.0, 0.0), (0.055, 0.075, 0.035), rng, "shell", n=5, bevel=0.0)
    # The jaw: the slab under the muzzle.
    with b.xf(tr(0.0, -0.72, 0.475) @ rot("X", -12.0)):
        plate(b, (0.0, 0.0, 0.0), (0.06, 0.075, 0.035), rng, "shell", n=5, bevel=0.0)


def foreleg(b, rng, s):
    """The front limb: a shoulder slab, a column of shell and the crystal blade it walks on."""
    with b.xf(tr(s * 0.145, -0.30, 0.625) @ rot("Y", -s * 28.0) @ rot("X", 8.0)):
        plate(b, (0.0, 0.0, 0.0), (0.085, 0.10, 0.045), rng, "shell", n=5, bevel=0.0)
    post(b, rng, (s * 0.165, -0.33, 0.40), 0.25, 0.075, 0.045, yaw=s * 6.0, mat="shell", n=5,
         bevel=0.018)
    blade(b, (s * 0.175, -0.345, 0.22), (s * 0.185, -0.40, 0.01), 0.030, 0.048, mat="crystal")


def hindleg(b, rng, s):
    """The back limb: a heavy haunch slab, a column of shell and a flat pad on the ground."""
    with b.xf(tr(s * 0.145, 0.30, 0.62) @ rot("Y", -s * 24.0) @ rot("X", -6.0)):
        plate(b, (0.0, 0.0, 0.0), (0.10, 0.12, 0.05), rng, "shell", n=6, bevel=0.020)
    post(b, rng, (s * 0.185, 0.31, 0.28), 0.27, 0.08, 0.05, yaw=-s * 6.0, mat="shell", n=5,
         bevel=0.0)
    with b.xf(tr(s * 0.190, 0.32, 0.055) @ rot("X", 10.0)):
        plate(b, (0.0, 0.0, 0.0), (0.09, 0.10, 0.11), rng, "shell", n=5, bevel=0.0)


def growths(b, rng):
    """The crystal that grows out of the shell: shoulders, spine, haunches and the brow."""
    # The brow fan: light sensitive crystals in place of eyes.
    spray(b, (0.0, -0.70, 0.655), (0.0, -0.55, 0.83), 5, 0.10, 0.017, rng, spread=0.75, seg=5)
    b.ball((0.0, -0.735, 0.605), 0.028, "vein", n=10)
    # The shoulder knots.
    for s in (-1, 1):
        spray(b, (s * 0.145, -0.16, 0.795), (s * 0.45, -0.12, 0.88), 3, 0.135, 0.023, rng,
              spread=0.7, seg=5)
    # The spine: one tall shard and two shorter ones beside it.
    shard(b, (0.0, -0.02, 0.90), (0.0, -0.03, 1.22), 0.034, "crystal", seg=6,
          shoulder=0.62, taper=0.78, twist=0.25)
    for (base, tip, r) in (((0.0, -0.28, 0.88), (0.02, -0.31, 1.09), 0.028),
                           ((0.0, 0.26, 0.87), (-0.02, 0.29, 1.05), 0.026),
                           ((0.05, -0.06, 0.90), (0.09, -0.09, 1.06), 0.019),
                           ((-0.05, 0.02, 0.90), (-0.09, 0.05, 1.03), 0.017)):
        shard(b, base, tip, r, "crystal", seg=5, shoulder=0.6, taper=0.75)
    # The haunch knots and the stub of the tail.
    for s in (-1, 1):
        spray(b, (s * 0.135, 0.33, 0.755), (s * 0.34, 0.24, 0.91), 3, 0.105, 0.021, rng,
              spread=0.7, seg=5)
    spray(b, (0.0, 0.50, 0.58), (0.0, 0.85, 0.70), 3, 0.09, 0.019, rng, spread=0.65, seg=5)


def light(b, rng):
    """The core and the veins: the light that tells the player where the beast is."""
    # The core, showing through the shoulder sockets on both sides.
    for s in (-1, 1):
        pocket(b, (s * 0.145, -0.24, 0.665), (s * 0.85, -0.30, 0.42), 0.070, rng, n=3,
               mat="crystal", core="vein")
    # The seam down the spine, in the groove between the ridge planks.
    vein(b, [(0.0, -0.40, 0.855), (0.0, -0.16, 0.895), (0.0, 0.10, 0.900), (0.0, 0.34, 0.845)],
         0.018, (0.0, 0.0, 1.0), thick=0.013)
    # The flank seams, where the upper and lower courses meet, broken into two runs.
    for s in (-1, 1):
        vein(b, [(s * 0.245, -0.30, 0.555), (s * 0.255, -0.10, 0.545), (s * 0.245, 0.06, 0.550)],
             0.016, (s * 1.0, 0.0, 0.0), thick=0.011)
        vein(b, [(s * 0.230, 0.14, 0.555), (s * 0.195, 0.34, 0.585)], 0.016,
             (s * 1.0, 0.0, 0.0), thick=0.011)
    # The crack across the chest, and the light under the brow.
    vein(b, [(0.0, -0.335, 0.640), (0.0, -0.365, 0.555), (0.0, -0.340, 0.470)],
         0.017, (0.0, -1.0, 0.0), thick=0.012)
    vein(b, [(0.0, -0.655, 0.660), (0.0, -0.715, 0.610)], 0.015, (0.0, -0.35, 1.0), thick=0.010)


def build(b):
    rng = random.Random(SEED)
    core(b)
    courses(b, rng)
    spine(b, rng)
    head(b, rng)
    for s in (-1, 1):
        foreleg(b, rng, s)
        hindleg(b, rng, s)
    growths(b, rng)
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
    print(f"shardling: z {min(zs):.3f}..{max(zs):.3f} (limit {HEIGHT}), "
          f"max radial {max(rad):.3f} (limit {RADIUS})")
    export_static("unit.shardling", b, out_path(DEFAULT_OUT),
                  {"kind": "unit", "radius": RADIUS, "height": HEIGHT, "tier": 1},
                  ao_dist=0.45, max_edge=0.9)


run(main)
