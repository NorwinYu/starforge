"""Spinecaster, the third tier of the star beasts: a lean crystal life, 2.9 m long and 3.0 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/spinecaster.py -- [out.glb]

The shooting one. The body is narrow and climbs from a low chest to a high rear quarter, and out of
that back grows a crown of nine crystal spines of uneven length, each socketed in the shell: these
are the spines it throws. The rock of the body is broken into flat slabs laid down in overlapping
courses that follow the line of the back, so the outline steps and breaks. The front limbs are
support limbs that end in splayed flat toe plates, the back legs are heavy and braced. There is no
face: a fan of light sensitive crystals over the brow does the work of eyes. The core shows through
the front of the chest, and light runs out of the joints between the courses.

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

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../build/tmp/spinecaster.glb")
SEED = 7303
RADIUS = 2.2
HEIGHT = 3.2

# (y, half width, floor, ridge): the line of the body from the neck to the tail.
STATIONS = [
    (-1.10, 0.16, 0.56, 0.78),
    (-0.74, 0.28, 0.48, 1.04),
    (-0.20, 0.34, 0.44, 1.24),
    (0.40, 0.38, 0.42, 1.42),
    (0.94, 0.32, 0.48, 1.40),
    (1.22, 0.16, 0.54, 1.18),
    (1.46, 0.06, 0.62, 0.96),
]
WIDTH = 0.38


# -------------------------------------------------------------------------------------------------------
# Shell vocabulary


def profile(stations, y):
    """The floor height, the ridge height and the half width of the body at a point along it."""
    if y <= stations[0][0]:
        s = stations[0]
        return s[2], s[3], s[1]
    for i in range(len(stations) - 1):
        a, b = stations[i], stations[i + 1]
        if a[0] <= y <= b[0]:
            u = (y - a[0]) / (b[0] - a[0])
            return (a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u, a[1] + (b[1] - a[1]) * u)
    s = stations[-1]
    return s[2], s[3], s[1]


def course(b, rng, t, rx, ry, count, half_t, half_r, tilt, phase=0.0, thick=0.06,
           mat="shell", n=6, bevel=0.0, jitter=0.05, front=0.0, back=0.0, stations=STATIONS):
    """One course of shell slabs round the body.

    The course sits at t of the way between the floor of the body and its ridge, so every course
    climbs with the back and the layers stay parallel. Each slab lies like a shingle: its long side
    points outward and its outer edge dips, so the outline steps.
    """
    for i in range(count):
        a = phase + 2.0 * math.pi * i / count + rng.uniform(-0.12, 0.12)
        r = 1.0 + rng.uniform(-jitter, jitter)
        cut = 1.0 - front * max(0.0, -math.sin(a)) ** 2 - back * max(0.0, math.sin(a)) ** 2
        x = rx * r * cut * math.cos(a)
        y = ry * r * math.sin(a)
        z0, z1, hw = profile(stations, y)
        z = z0 + (z1 - z0) * t + rng.uniform(-0.02, 0.02)
        with b.xf(tr(x * hw / WIDTH, y, z) @ rot("Z", math.degrees(a) - 90.0) @ rot("X", -tilt)):
            plate(b, (0.0, 0.0, 0.0), (half_t, half_r, thick), rng, mat, n=n, bevel=bevel)


def post(b, rng, c, half_h, half_d, thick, yaw=0.0, lean=0.0, mat="shell", n=6, bevel=0.0):
    """A slab standing on edge: its tall side is up and its face looks out to the side."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("Z", yaw) @ rot("Y", 90.0 + lean)):
        plate(b, (0.0, 0.0, 0.0), (half_h, half_d, thick), rng, mat, n=n, bevel=bevel)


def toe(b, rng, base, ang, half_w, half_l, thick, mat="shell", n=5, bevel=0.0):
    """One flat toe plate of a support foot, splayed forward. It is a plate, not a claw."""
    with b.xf(tr(base[0], base[1], base[2]) @ rot("Z", ang - 90.0)):
        plate(b, (0.0, 0.0, 0.0), (half_w, half_l, thick), rng, mat, n=n, bevel=bevel)


def chips(b, rng, count, z0=0.55, z1=1.30, y0=-0.95, y1=1.15, lean0=14.0, lean1=40.0,
          mat="shell", n=5, bevel=0.0, stations=STATIONS):
    """Broken slabs standing proud of the flank: they chip the outline into steps and breaks."""
    for i in range(count):
        y = rng.uniform(y0, y1)
        s = 1 if rng.random() < 0.5 else -1
        _, _, hw = profile(stations, y)
        z = rng.uniform(z0, z1)
        yaw = rng.uniform(-25.0, 25.0)
        lean = rng.uniform(lean0, lean1)
        with b.xf(tr(s * (hw - 0.02), y, z) @ rot("Z", (0.0 if s > 0 else 180.0) + yaw)
                  @ rot("Y", 90.0 + lean)):
            plate(b, (0.0, 0.0, 0.0),
                  (rng.uniform(0.07, 0.13), rng.uniform(0.08, 0.16), 0.035), rng, mat, n=n, bevel=bevel)


# -------------------------------------------------------------------------------------------------------
# The model


def core(b):
    """The rough inner mass of rock, so the body is solid under the courses of slabs."""
    pts = []
    for (y, hw, z0, z1) in STATIONS:
        pts += [(-hw, y, z0), (hw, y, z0), (-hw * 0.74, y, z1), (hw * 0.74, y, z1)]
    b.hull(pts, "shell")


def courses(b, rng):
    """The shell: five courses of slabs that climb with the line of the back."""
    # The belly course: the lowest slabs, the line the beast walks under.
    course(b, rng, 0.04, 0.13, 1.02, 5, 0.22, 0.16, 18.0, phase=0.3, thick=0.05, n=5,
           front=0.30)
    # The lower flank: the slabs that carry the weight down to the legs.
    course(b, rng, 0.30, 0.245, 1.05, 7, 0.24, 0.205, 42.0, phase=0.15, thick=0.05, n=5,
           front=0.28, back=0.20)
    # The upper flank: the main plate course, bevelled so its edges catch the light.
    course(b, rng, 0.56, 0.375, 1.05, 7, 0.26, 0.225, 30.0, phase=0.95, thick=0.055, n=6,
           bevel=0.026, front=0.30, back=0.22)
    # The back: the course that bridges the flanks and the ridge.
    course(b, rng, 0.80, 0.30, 0.95, 6, 0.25, 0.235, 18.0, phase=0.65, thick=0.05, n=5,
           bevel=0.024, front=0.25, back=0.28)
    # The ridge: the narrow top course the crown of spines grows out of.
    course(b, rng, 0.95, 0.15, 0.80, 5, 0.19, 0.19, 10.0, phase=0.2, thick=0.045, n=5,
           front=0.20)


def shoulders(b, rng):
    """The haunches: two masses of shell that break the line of the back."""
    for s in (-1, 1):
        with b.xf(tr(s * 0.24, 0.42, 1.24) @ rot("Z", s * 12.0) @ rot("X", -10.0)):
            plate(b, (0.0, 0.0, 0.0), (0.18, 0.30, 0.07), rng, "shell", n=6, bevel=0.024)
        with b.xf(tr(s * 0.17, -0.28, 1.02) @ rot("Y", -s * 14.0) @ rot("X", -8.0)):
            plate(b, (0.0, 0.0, 0.0), (0.14, 0.22, 0.06), rng, "shell", n=5, bevel=0.0)


def limbs(b, rng):
    """Front support limbs with splayed toe plates, and heavy braced back legs."""
    for s in (-1, 1):
        # The front limb: a slim column down to a splayed foot.
        with b.xf(tr(s * 0.20, -0.78, 0.92) @ rot("Y", -s * 20.0)):
            plate(b, (0.0, 0.0, 0.0), (0.11, 0.15, 0.05), rng, "shell", n=5, bevel=0.0)
        post(b, rng, (s * 0.22, -0.80, 0.40), 0.42, 0.085, 0.05, yaw=s * 5.0, mat="shell", n=5,
             bevel=0.0)
        for (dx, ang) in ((-0.10, -56.0), (0.0, -90.0), (0.10, -124.0)):
            toe(b, rng, (s * 0.22 + dx, -0.82, 0.06), ang, 0.045, 0.13, 0.08, mat="shell", n=5)
        # The back leg: heavy, and braced under the high rear quarter.
        with b.xf(tr(s * 0.27, 0.66, 1.20) @ rot("Y", -s * 18.0)):
            plate(b, (0.0, 0.0, 0.0), (0.17, 0.22, 0.07), rng, "shell", n=6, bevel=0.024)
        post(b, rng, (s * 0.30, 0.70, 0.52), 0.46, 0.14, 0.07, yaw=-s * 5.0, mat="shell", n=5,
             bevel=0.0)
        with b.xf(tr(s * 0.30, 0.72, 0.11) @ rot("X", 8.0)):
            plate(b, (0.0, 0.0, 0.0), (0.17, 0.20, 0.13), rng, "shell", n=5, bevel=0.0)


def head(b, rng):
    """A small wedge carried low, with the crystal fan that stands in for eyes."""
    post(b, rng, (0.0, -1.06, 0.70), 0.10, 0.10, 0.055, mat="shell", n=5, bevel=0.0)
    pts = []
    for (y, hw, z0, z1) in ((-1.08, 0.145, 0.58, 0.76), (-1.32, 0.115, 0.54, 0.68),
                            (-1.54, 0.045, 0.50, 0.58)):
        pts += [(-hw, y, z0), (hw, y, z0), (-hw * 0.7, y, z1), (hw * 0.7, y, z1)]
    b.hull(pts, "shell")
    # The brow: the slab the crystal fan stands on.
    with b.xf(tr(0.0, -1.30, 0.685) @ rot("X", -18.0)):
        plate(b, (0.0, 0.0, 0.0), (0.10, 0.09, 0.04), rng, "shell", n=6, bevel=0.018)
    # The cheeks: two slabs angled down and out.
    for s in (-1, 1):
        with b.xf(tr(s * 0.115, -1.28, 0.575) @ rot("Y", -s * 34.0)):
            plate(b, (0.0, 0.0, 0.0), (0.06, 0.09, 0.035), rng, "shell", n=5, bevel=0.0)


def crown(b, rng):
    """The crown: nine crystal spines of uneven length, each socketed in the shell."""
    # (x, y, base z, length, radius, lean back)
    spines = ((-0.05, -0.80, 0.94, 0.52, 0.082, 0.10),
              (0.07, -0.48, 1.04, 0.86, 0.092, 0.12),
              (-0.08, -0.16, 1.16, 1.06, 0.098, 0.12),
              (0.06, 0.14, 1.28, 1.18, 0.104, 0.14),
              (-0.05, 0.38, 1.38, 1.30, 0.110, 0.12),
              (0.12, 0.58, 1.40, 1.64, 0.118, 0.12),
              (-0.08, 0.84, 1.36, 1.02, 0.098, 0.16),
              (0.06, 1.06, 1.26, 1.28, 0.092, 0.18),
              (0.0, 1.28, 1.10, 0.60, 0.082, 0.20))
    for (x, y, z, ln, r, lean) in spines:
        tip = (x, y + ln * lean, z + ln)
        # The socket the spine grows out of.
        with b.xf(tr(x, y, z - 0.04) @ rot("Y", -lean * 26.0)):
            plate(b, (0.0, 0.0, 0.0), (r * 1.7, r * 1.7, 0.055), rng, "shell", n=6, bevel=0.020)
        shard(b, (x, y, z), tip, r, "crystal", seg=6, shoulder=0.60, taper=0.74, twist=0.2)
        # Small shards round the foot of the spine.
        spray(b, (x, y, z + 0.02), (x * 4.0, y - 0.4, 1.0), 3, 0.20, r * 0.42, rng,
              spread=0.7, seg=5)
    # The lit socket under the tallest spine: this is what it throws from.
    b.ball((0.12, 0.58, 1.36), 0.055, "vein", n=10)


def growths(b, rng):
    """The smaller growths: the shell is never bare."""
    # The shoulder knots and the haunch knots.
    for s in (-1, 1):
        spray(b, (s * 0.22, -0.30, 1.04), (s * 0.55, -0.10, 0.84), 4, 0.36, 0.055, rng,
              spread=0.65, seg=5)
        spray(b, (s * 0.28, 0.62, 1.26), (s * 0.52, 0.35, 0.86), 4, 0.30, 0.050, rng,
              spread=0.65, seg=5)
    # A low row of shards down the neck to the brow.
    spray(b, (0.0, -0.98, 0.92), (0.0, -0.70, 0.72), 4, 0.24, 0.042, rng, spread=0.6, seg=5)
    # The brow fan: light sensitive crystals in place of eyes.
    spray(b, (0.0, -1.36, 0.70), (0.0, -0.55, 0.83), 5, 0.22, 0.034, rng, spread=0.75, seg=5)
    b.ball((0.0, -1.40, 0.645), 0.045, "vein", n=10)
    # Broken crystal on the flanks.
    for s in (-1, 1):
        spray(b, (s * 0.32, -0.02, 0.92), (s * 0.85, 0.10, 0.50), 3, 0.24, 0.040, rng,
              spread=0.65, seg=5)
    # A row of shards along the rump, behind the last spine.
    for (x, y, z, r, ln) in ((-0.12, 1.10, 1.18, 0.036, 0.20), (0.11, 1.14, 1.14, 0.032, 0.16)):
        shard(b, (x, y, z), (x, y + ln * 0.3, z + ln), r, "crystal", seg=5, shoulder=0.6, taper=0.75)


def light(b, rng):
    """The core and the veins: the light that tells the player where the beast is."""
    # The core, showing through the front of the chest.
    pocket(b, (0.0, -0.86, 0.86), (0.0, -0.95, 0.30), 0.16, rng, n=5, mat="crystal", core="vein")
    # The seam down the spine, in the groove between the ridge courses.
    vein(b, [(0.0, -0.86, 1.02), (0.0, -0.30, 1.28), (0.0, 0.30, 1.46), (0.0, 0.86, 1.44)],
         0.040, (0.0, 0.0, 1.0), thick=0.028)
    # The flank seams, where the upper and lower courses meet.
    for s in (-1, 1):
        vein(b, [(s * 0.42, -0.62, 0.78), (s * 0.44, -0.10, 0.94), (s * 0.44, 0.36, 1.08)],
             0.034, (s * 1.0, 0.0, 0.0), thick=0.024)
        vein(b, [(s * 0.38, 0.70, 1.10), (s * 0.26, 1.06, 1.08)], 0.034,
             (s * 1.0, 0.0, 0.0), thick=0.024)
    # The crack across the chest, under the core.
    vein(b, [(0.0, -1.02, 0.92), (0.0, -1.10, 0.74), (0.0, -1.04, 0.58)],
         0.032, (0.0, -1.0, 0.0), thick=0.022)
    # The light under the brow, where the fan of crystals stands.
    vein(b, [(0.0, -1.30, 0.68), (0.0, -1.38, 0.645)], 0.026, (0.0, -0.55, 0.84), thick=0.018)


def build(b):
    rng = random.Random(SEED)
    core(b)
    courses(b, rng)
    chips(b, rng, 12, z0=0.60, z1=1.30)
    shoulders(b, rng)
    limbs(b, rng)
    head(b, rng)
    crown(b, rng)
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
    print(f"spinecaster: z {min(zs):.3f}..{max(zs):.3f} (limit {HEIGHT}), "
          f"max radial {max(rad):.3f} (limit {RADIUS})")
    export_static("unit.spinecaster", b, out_path(DEFAULT_OUT),
                  {"kind": "unit", "radius": RADIUS, "height": HEIGHT, "tier": 3},
                  ao_dist=1.0, max_edge=0.8)


run(main)
