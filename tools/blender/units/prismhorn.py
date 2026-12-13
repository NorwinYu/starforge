"""Prismhorn, the second tier of the star beasts: a rhinoceros sized crystal life, 3.8 m long and 2.3 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/prismhorn.py -- [out.glb]

The heavy one. A long slab of a body under a thick shell of mineral rock, carried low: the rock is
broken into flat slabs laid down in overlapping courses, so the outline steps and breaks. One coarse
column of crystal stands in the brow like a horn, and knots of crystal grow out of the shoulders, the
spine and the rump. There is no face: a fan of light sensitive crystals on each cheek does the work
of eyes. The core shows through the front of the shoulder hump, and light runs out of the joints
between the courses.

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

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../build/tmp/prismhorn.glb")
SEED = 7202
RADIUS = 2.6
HEIGHT = 2.8


# -------------------------------------------------------------------------------------------------------
# Shell vocabulary


def course(b, rng, z, rx, ry, count, half_t, half_r, tilt, phase=0.0, thick=0.06,
           mat="shell", n=6, bevel=0.0, jitter=0.05, yoff=0.0, front=0.0):
    """One course of shell slabs round the body.

    Every slab lies like a shingle: its long side points outward from the centre of the body and its
    outer edge dips, so a course reads as a ring of overlapping plates and the silhouette steps.
    The front factor narrows the chest, so the beast tapers into its neck instead of being a barrel.
    """
    for i in range(count):
        a = phase + 2.0 * math.pi * i / count + rng.uniform(-0.12, 0.12)
        r = 1.0 + rng.uniform(-jitter, jitter)
        cut = 1.0 - front * max(0.0, -math.sin(a)) ** 2
        with b.xf(tr(rx * r * cut * math.cos(a), yoff + ry * r * math.sin(a), z + rng.uniform(-0.02, 0.02))
                  @ rot("Z", math.degrees(a) - 90.0) @ rot("X", -tilt)):
            plate(b, (0.0, 0.0, 0.0), (half_t, half_r, thick), rng, mat, n=n, bevel=bevel)


def post(b, rng, c, half_h, half_d, thick, yaw=0.0, lean=0.0, mat="shell", n=6, bevel=0.0):
    """A slab standing on edge: its tall side is up and its face looks out to the side."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("Z", yaw) @ rot("Y", 90.0 + lean)):
        plate(b, (0.0, 0.0, 0.0), (half_h, half_d, thick), rng, mat, n=n, bevel=bevel)


def flank_x(stations, y):
    """The half width of the core at a given point along the body."""
    for i in range(len(stations) - 1):
        (y0, hw0, _, _), (y1, hw1, _, _) = stations[i], stations[i + 1]
        if y0 <= y <= y1:
            return hw0 + (hw1 - hw0) * (y - y0) / (y1 - y0)
    return stations[-1][1]


def chips(b, rng, stations, count, z0=0.55, z1=1.25, y0=-1.15, y1=1.30,
          lean0=16.0, lean1=44.0, mat="shell", n=5, bevel=0.0):
    """Broken slabs standing proud of the flank: they chip the outline into steps and breaks."""
    for i in range(count):
        y = rng.uniform(y0, y1)
        s = 1 if rng.random() < 0.5 else -1
        hw = flank_x(stations, y)
        z = rng.uniform(z0, z1)
        yaw = rng.uniform(-25.0, 25.0)
        lean = rng.uniform(lean0, lean1)
        with b.xf(tr(s * (hw - 0.01), y, z) @ rot("Z", (0.0 if s > 0 else 180.0) + yaw)
                  @ rot("Y", 90.0 + lean)):
            plate(b, (0.0, 0.0, 0.0),
                  (rng.uniform(0.09, 0.17), rng.uniform(0.10, 0.20), 0.045), rng, mat, n=n, bevel=bevel)


def pad(b, rng, c, half_x, half_y, thick, yaw=0.0, tilt=0.0, mat="shell", n=5, bevel=0.0):
    """A blunt slab on the ground: the only part of a foot that touches it."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("Z", yaw) @ rot("X", tilt)):
        plate(b, (0.0, 0.0, 0.0), (half_x, half_y, thick), rng, mat, n=n, bevel=bevel)


# -------------------------------------------------------------------------------------------------------
# The model


STATIONS = [
    # (y, half width, floor, ridge)
    (-1.30, 0.30, 0.62, 1.00),
    (-0.80, 0.54, 0.52, 1.26),
    (-0.10, 0.48, 0.48, 1.18),
    (0.60, 0.56, 0.48, 1.26),
    (1.25, 0.42, 0.54, 1.12),
    (1.58, 0.16, 0.64, 0.90),
]


def core(b):
    """The rough inner mass of rock, so the body is solid under the courses of slabs."""
    stations = STATIONS
    pts = []
    for (y, hw, z0, z1) in stations:
        pts += [(-hw, y, z0), (hw, y, z0), (-hw * 0.74, y, z1), (hw * 0.74, y, z1)]
    b.hull(pts, "shell")


def courses(b, rng):
    """The shell: five courses of slabs from the belly up over the shoulder hump."""
    # The belly course: the lowest slabs, the line the beast walks under.
    course(b, rng, 0.46, 0.30, 1.28, 7, 0.30, 0.26, 20.0, phase=0.3, thick=0.07, n=5,
           front=0.35)
    # The lower flank: the slabs that carry the weight down to the legs.
    course(b, rng, 0.64, 0.42, 1.34, 8, 0.32, 0.28, 44.0, phase=0.15, thick=0.07, n=5,
           front=0.30)
    # The fringe: steeply tilted slabs hanging under the belly line.
    course(b, rng, 0.40, 0.30, 1.18, 7, 0.26, 0.24, 62.0, phase=0.75, thick=0.06, n=5,
           front=0.35)
    # The upper flank: the main plate course, bevelled so its edges catch the light.
    course(b, rng, 0.94, 0.485, 1.34, 8, 0.34, 0.30, 32.0, phase=0.95, thick=0.07, n=6,
           bevel=0.035, front=0.32)
    # The back: the course that bridges the shoulder hump and the spine.
    course(b, rng, 1.16, 0.40, 1.12, 6, 0.34, 0.32, 20.0, phase=0.65, thick=0.065, n=5,
           bevel=0.030, front=0.25)
    # The spine ridge: the narrow top course the crown grows out of.
    course(b, rng, 1.30, 0.23, 0.98, 5, 0.26, 0.27, 12.0, phase=0.2, thick=0.06, n=5,
           front=0.20)


def chips_all(b, rng):
    """The chipped shell: broken slabs over the flanks and the shoulders."""
    chips(b, rng, STATIONS, 10, z0=0.55, z1=1.22, lean0=14.0, lean1=38.0)
    chips(b, rng, STATIONS, 4, z0=1.20, z1=1.34, y0=-0.95, y1=1.05, lean0=6.0, lean1=20.0)


def hump(b, rng):
    """The shoulder hump: two masses of shell that break the line of the back."""
    for s in (-1, 1):
        with b.xf(tr(s * 0.34, -0.80, 1.36) @ rot("Z", s * 10.0) @ rot("X", -12.0)):
            plate(b, (0.0, 0.0, 0.0), (0.26, 0.34, 0.09), rng, "shell", n=6, bevel=0.030)
        with b.xf(tr(s * 0.26, -0.44, 1.34) @ rot("Y", -s * 16.0) @ rot("X", -10.0)):
            plate(b, (0.0, 0.0, 0.0), (0.22, 0.26, 0.08), rng, "shell", n=5, bevel=0.0)


def legs(b, rng):
    """Four heavy columns of shell on blunt pads: the beast carries its weight low.

    Each leg swings from its hip, diagonal pairs together (docs/04 §11).
    """
    for s in (-1, 1):
        side = "L" if s > 0 else "R"
        # The front legs, straight under the chest.
        with b.part(f"leg.F{side}", (s * 0.44, -0.95, 0.95), extras={"part": 3, "phase": 0.0 if s > 0 else math.pi,
                                                                      "swing": 0.32}):
            with b.xf(tr(s * 0.40, -0.96, 1.00) @ rot("Y", -s * 22.0)):
                plate(b, (0.0, 0.0, 0.0), (0.17, 0.24, 0.07), rng, "shell", n=5, bevel=0.0)
            post(b, rng, (s * 0.46, -0.95, 0.44), 0.44, 0.24, 0.11, yaw=s * 5.0, mat="shell", n=5,
                 bevel=0.030)
            pad(b, rng, (s * 0.46, -0.95, 0.10), 0.25, 0.28, 0.12, yaw=s * 5.0, tilt=6.0,
                mat="shell", n=5, bevel=0.0)
        # The back legs, heavier and set further back.
        with b.part(f"leg.B{side}", (s * 0.45, 1.02, 0.95), extras={"part": 3, "phase": math.pi if s > 0 else 0.0,
                                                                     "swing": 0.32}):
            with b.xf(tr(s * 0.40, 1.02, 1.00) @ rot("Y", -s * 20.0)):
                plate(b, (0.0, 0.0, 0.0), (0.19, 0.26, 0.08), rng, "shell", n=6, bevel=0.028)
            post(b, rng, (s * 0.47, 1.02, 0.44), 0.44, 0.26, 0.12, yaw=-s * 5.0, mat="shell", n=5,
                 bevel=0.030)
            pad(b, rng, (s * 0.47, 1.02, 0.10), 0.26, 0.29, 0.12, yaw=-s * 5.0, tilt=6.0,
                mat="shell", n=5, bevel=0.0)

def head(b, rng):
    """A heavy wedge carried low, with the crystal column of a horn set in the brow."""
    # The neck: two slabs on edge, slanting down and out of the chest.
    post(b, rng, (0.0, -1.26, 0.80), 0.24, 0.26, 0.12, mat="shell", n=5, bevel=0.030)
    post(b, rng, (0.0, -1.54, 0.70), 0.19, 0.22, 0.10, mat="shell", n=5, bevel=0.0)
    # The skull: a blunt wedge that narrows toward the muzzle.
    pts = []
    for (y, hw, z0, z1) in ((-1.48, 0.30, 0.60, 0.96), (-1.78, 0.26, 0.56, 0.86),
                            (-2.02, 0.13, 0.50, 0.72)):
        pts += [(-hw, y, z0), (hw, y, z0), (-hw * 0.72, y, z1), (hw * 0.72, y, z1)]
    b.hull(pts, "shell")
    # The brow: the slab the horn is socketed in.
    with b.xf(tr(0.0, -1.70, 0.92) @ rot("X", -18.0)):
        plate(b, (0.0, 0.0, 0.0), (0.24, 0.19, 0.07), rng, "shell", n=6, bevel=0.030)
    # The cheeks: two slabs angled down and out.
    for s in (-1, 1):
        with b.xf(tr(s * 0.255, -1.74, 0.78) @ rot("Y", -s * 30.0) @ rot("X", -10.0)):
            plate(b, (0.0, 0.0, 0.0), (0.16, 0.20, 0.06), rng, "shell", n=5, bevel=0.0)
    # The jaw: the slab under the muzzle.
    with b.xf(tr(0.0, -1.92, 0.52) @ rot("X", -10.0)):
        plate(b, (0.0, 0.0, 0.0), (0.20, 0.17, 0.06), rng, "shell", n=5, bevel=0.0)
    # The horn: one coarse column of crystal, worn forward and a little up.
    shard(b, (0.0, -1.72, 0.90), (0.0, -2.18, 1.34), 0.185, "crystal", seg=7,
          shoulder=0.50, taper=0.50, twist=0.18)
    # The socket the horn grows out of.
    with b.xf(tr(0.0, -1.70, 0.86) @ rot("X", -28.0)):
        plate(b, (0.0, 0.0, 0.0), (0.21, 0.15, 0.08), rng, "shell", n=6, bevel=0.030)


def growths(b, rng):
    """The crystal that grows out of the shell: shoulders, spine, rump, neck and flanks."""
    # The shoulder knots: blunt shards fanning out of the hump.
    for s in (-1, 1):
        spray(b, (s * 0.36, -0.78, 1.34), (s * 0.50, -0.22, 0.85), 5, 0.52, 0.082, rng,
              spread=0.62, seg=6)
    # The spine crown: the tallest growth on the beast.
    for (base, tip, r) in (((0.0, 0.02, 1.36), (0.0, 0.07, 2.26), 0.085),
                           ((-0.17, -0.18, 1.36), (-0.25, -0.29, 1.94), 0.068),
                           ((0.16, 0.24, 1.36), (0.24, 0.35, 1.86), 0.062),
                           ((-0.10, 0.15, 1.36), (-0.14, 0.22, 2.06), 0.054),
                           ((0.11, -0.07, 1.36), (0.15, -0.11, 2.00), 0.050)):
        shard(b, base, tip, r, "crystal", seg=6, shoulder=0.58, taper=0.72, twist=0.2)
    spray(b, (0.0, 0.02, 1.34), (0.0, 0.10, 1.0), 5, 0.42, 0.075, rng, spread=0.55, seg=5)
    # The knot over the rump.
    spray(b, (0.0, 1.22, 1.16), (0.0, 0.55, 0.84), 5, 0.42, 0.075, rng, spread=0.6, seg=5)
    # A short row of shards down the neck to the horn.
    spray(b, (0.0, -1.30, 1.00), (0.0, -0.55, 0.84), 4, 0.30, 0.055, rng, spread=0.6, seg=5)
    # Broken crystal on the flanks.
    for s in (-1, 1):
        spray(b, (s * 0.46, -0.25, 0.98), (s * 0.76, 0.10, 0.52), 3, 0.26, 0.048, rng,
              spread=0.6, seg=5)
        spray(b, (s * 0.43, 0.62, 1.02), (s * 0.70, 0.30, 0.60), 3, 0.20, 0.040, rng,
              spread=0.6, seg=5)
    # The cheek fans: light sensitive crystals in place of eyes.
    for s in (-1, 1):
        spray(b, (s * 0.27, -1.84, 0.86), (s * 0.48, -0.78, 0.32), 4, 0.30, 0.046, rng,
              spread=0.65, seg=5)


def light(b, rng):
    """The core and the veins: the light that tells the player where the beast is."""
    # The core, showing through the front of the shoulder hump.
    pocket(b, (0.0, -1.04, 1.04), (0.0, -0.95, 0.30), 0.20, rng, n=5, mat="crystal", core="vein")
    # The seam down the spine, in the groove between the ridge courses.
    vein(b, [(0.0, -0.90, 1.36), (0.0, -0.30, 1.40), (0.0, 0.40, 1.39), (0.0, 1.05, 1.30)],
         0.050, (0.0, 0.0, 1.0), thick=0.034)
    # The flank seams, where the upper and lower courses meet.
    for s in (-1, 1):
        vein(b, [(s * 0.70, -0.70, 0.80), (s * 0.72, -0.10, 0.78), (s * 0.70, 0.50, 0.79)],
             0.042, (s * 1.0, 0.0, 0.0), thick=0.028)
        vein(b, [(s * 0.62, 0.86, 0.80), (s * 0.50, 1.24, 0.84)], 0.042,
             (s * 1.0, 0.0, 0.0), thick=0.028)
    # The crack across the chest, under the horn.
    vein(b, [(0.0, -1.34, 1.02), (0.0, -1.46, 0.86), (0.0, -1.40, 0.66)],
         0.038, (0.0, -1.0, 0.0), thick=0.026)
    # The light under the brow, where the horn is socketed.
    vein(b, [(0.0, -1.76, 0.96), (0.0, -1.88, 0.90)], 0.034, (0.0, -0.55, 0.84), thick=0.022)


def build(b):
    rng = random.Random(SEED)
    core(b)
    courses(b, rng)
    chips_all(b, rng)
    hump(b, rng)
    legs(b, rng)
    head(b, rng)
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
    print(f"prismhorn: z {min(zs):.3f}..{max(zs):.3f} (limit {HEIGHT}), "
          f"max radial {max(rad):.3f} (limit {RADIUS})")
    export_static("unit.prismhorn", b, out_path(DEFAULT_OUT),
                  {"kind": "unit", "radius": RADIUS, "height": HEIGHT, "tier": 2},
                  ao_dist=1.1, max_edge=0.9)


run(main)
