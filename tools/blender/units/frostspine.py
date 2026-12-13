"""Frost spine, the white crystal variant of the tier five cluster beast: 20 m tall, 17 m across.

Run: Blender -b --factory-startup -P tools/blender/units/frostspine.py -- [out.glb]

The beast that grew around an old geothermal well: a pale version of the common cluster beast,
with the carapace cut from white crystal instead of dark rock shell. The shell is laid in courses
of overlapping slabs, so the body is stepped and broken rather than smooth, and a dark band of
rock runs under the white plates of the flank. Plates of frost ice run along the spine. Six legs
carry the long faceted body, a fan of crystal columns stands along its back, and the chest
cavity holds one big crystal pointing forward under the head, lit from behind by the light that
leaks out of the seams. There is no face anywhere on it: the head is a blunt wedge and the crest
is crystal.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the
origin sits on the ground under the centre, with the lowest point of the model at z = 0.
SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import random
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.crystal import plate, pocket, shard, vein  # noqa: E402
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../build/tmp/frostspine.glb")
SEED = 7205
RADIUS = 17.0
HEIGHT = 20.0

# The body: a station is (y, half width, floor, ridge) of the carapace.
STATIONS = [
    (-7.2, 1.5, 9.4, 11.4),
    (-5.4, 3.2, 8.2, 12.6),
    (-2.6, 4.6, 7.0, 13.4),
    (0.8, 5.2, 6.5, 13.6),
    (3.8, 4.8, 6.4, 13.0),
    (6.2, 3.4, 6.8, 11.8),
    (7.8, 1.9, 7.4, 10.2),
]
# The five great columns: (y on the spine, lean in degrees, length, base radius).
FAN = [
    (-3.2, -34.0, 5.4, 1.20),
    (-1.2, -17.0, 6.2, 1.32),
    (0.9, 0.0, 7.2, 1.45),
    (2.9, 17.0, 6.2, 1.32),
    (4.7, 34.0, 5.4, 1.20),
]
FAN_BASE = 12.2            # the height the columns stand on
FAN_X = (-3.2, -1.6, 0.0, 1.6, 3.2)

LEGS = [
    # (hip x, hip y, knee x, knee y, ankle x, ankle y, foot x, foot y)
    (2.6, -4.2, 4.6, -5.0, 6.2, -5.6, 6.7, -5.9),
    (4.6, 0.2, 7.2, 0.9, 9.2, 1.3, 9.7, 1.5),
    (4.0, 4.8, 6.8, 5.9, 8.6, 6.5, 9.1, 6.8),
]


# -------------------------------------------------------------------------------------------------------
# Crystal vocabulary


def face_matrix(origin, azimuth, elevation):
    """A matrix whose local +Z is the normal of a face and whose local +Y runs up that face."""
    ca, sa = math.cos(azimuth), math.sin(azimuth)
    ce, se = math.cos(elevation), math.sin(elevation)
    normal = Vector((ca * ce, sa * ce, se))
    up = Vector((-ca * se, -sa * se, ce))
    x = up.cross(normal)
    return Matrix(((x.x, up.x, normal.x, origin[0]),
                   (x.y, up.y, normal.y, origin[1]),
                   (x.z, up.z, normal.z, origin[2]),
                   (0.0, 0.0, 0.0, 1.0)))


def profile(y):
    """The half width, the floor and the ridge of the carapace at station y."""
    if y <= STATIONS[0][0]:
        return STATIONS[0][1:]
    if y >= STATIONS[-1][0]:
        return STATIONS[-1][1:]
    for a, b in zip(STATIONS, STATIONS[1:]):
        if a[0] <= y <= b[0]:
            t = (y - a[0]) / (b[0] - a[0])
            return tuple(a[i] + (b[i] - a[i]) * t for i in (1, 2, 3))
    return STATIONS[-1][1:]


def station(y, hw, z0, z1, c=0.9):
    """The eight points of a chamfered section of the carapace at one station."""
    return [(hw - c, y, z0), (-(hw - c), y, z0), (-hw, y, z0 + c), (-hw, y, z1 - c * 1.6),
            (-(hw - c), y, z1), (hw - c, y, z1), (hw, y, z1 - c * 1.6), (hw, y, z0 + c)]


def slab(b, origin, azimuth, elevation, sx, sy, sz, rng, mat="shell", n=6, bevel=0.04):
    """A broken slab laid on a face: sx across it, sy up it, sz thick."""
    with b.xf(face_matrix(origin, azimuth, elevation)):
        plate(b, (0.0, 0.0, 0.0), (sx, sy, sz), rng, mat, n=n, bevel=bevel)


def seam(b, pts, w, normal=(0.0, 0.0, 1.0), mat="vein"):
    """A crack of light running along a polyline."""
    vein(b, pts, w, normal, mat, thick=w * 0.55)


# -------------------------------------------------------------------------------------------------------
# The model


def body(b, rng):
    """The carapace: a faceted core under courses of overlapping slabs of white crystal."""
    # The core: the stepped spine the slabs are laid over, so the gaps between them show breaks.
    pts = []
    for (y, hw, z0, z1) in STATIONS:
        pts += station(y, hw * 0.84, z0 + 0.3, z1 - 0.2, c=0.8)
    b.hull(pts, "shell")

    # The dorsal course: slabs of white crystal along the ridge, each one overlapping the next.
    for i in range(8):
        y = -6.0 + i * 1.95
        hw, z0, z1 = profile(y)
        w = 1.5 + 0.35 * math.sin(i * 0.9)
        z = z1 - 0.35
        slab(b, (0.0, y, z), 0.0, math.radians(12.0 + (i % 3) * 7.0), w, 1.3, 0.34, rng,
             "ice", n=6)
        # A second plate of frost laid over the white one, so the back reads as two layers.
        if i % 2 == 0:
            slab(b, (0.0, y + 0.45, z + 0.40), 0.0, math.radians(20.0), w * 0.70, 0.85, 0.20,
                 rng, "ice", n=5, bevel=0.03)

    # The flank courses: three rows of slabs down each side, white crystal over a dark band.
    for s in (-1, 1):
        for row in range(3):
            for i in range(5):
                y = -5.6 + i * 2.7
                hw, z0, z1 = profile(y)
                if row == 0:
                    x, z, sx, mat = hw * 0.80, z1 - 1.4, 1.40, "ice"
                elif row == 1:
                    x, z, sx, mat = hw * 0.99, (z0 + z1) * 0.5 + 0.3, 1.50, "shell"
                else:
                    x, z, sx, mat = hw * 0.74, z0 + 1.2, 1.25, "ice"
                slab(b, (s * x, y, z), math.pi * 0.5 * s, math.radians(s * (16.0 - row * 9.0)),
                     sx, 2.0, 0.32, rng, mat, n=6)

    # The haunch cap: a big slab over the hips, so the rear reads as a separate mass.
    hw, z0, z1 = profile(5.4)
    slab(b, (0.0, 5.4, z1 - 0.5), 0.0, math.radians(26.0), 2.4, 1.7, 0.4, rng, "ice", n=7,
         bevel=0.05)
    # The shoulder cap over the front of the body.
    hw, z0, z1 = profile(-3.4)
    slab(b, (0.0, -3.4, z1 - 0.4), 0.0, math.radians(14.0), 2.2, 1.6, 0.4, rng, "ice", n=7,
         bevel=0.05)

    # The belly: plates of frost ice under the beast.
    for i in range(6):
        y = -5.2 + i * 2.1
        hw, z0, z1 = profile(y)
        slab(b, (0.0, y, z0 - 0.15), math.pi, 0.0, hw * 0.72, 1.2, 0.26, rng, "ice", n=6,
             bevel=0.03)


def head(b, rng):
    """The head: a blunt wedge of crystal with a short crest. No face."""
    pts = []
    for (y, hw, z0, z1) in ((-5.4, 2.0, 10.0, 12.7), (-7.6, 1.5, 9.9, 12.1), (-9.6, 0.85, 9.7, 11.0)):
        pts += station(y, hw, z0, z1, c=0.55)
    b.hull(pts, "shell")
    # The brow: a plate of white crystal over the wedge.
    slab(b, (0.0, -7.0, 12.1), 0.0, math.radians(16.0), 1.30, 1.7, 0.26, rng, "ice", n=5,
         bevel=0.03)
    # The jaw: a slab of shell under the wedge, so the head has a chin.
    slab(b, (0.0, -7.6, 9.9), math.pi, 0.0, 1.0, 1.5, 0.26, rng, "shell", n=6, bevel=0.03)
    # The cheek plates, one on each side.
    for s in (-1, 1):
        slab(b, (s * 1.55, -6.6, 11.2), math.pi * 0.5 * s, math.radians(s * 12.0), 1.0, 1.5,
             0.26, rng, "ice", n=6, bevel=0.03)
    # The collar where the head leaves the body.
    slab(b, (0.0, -5.3, 11.5), 0.0, math.radians(8.0), 1.7, 0.7, 0.3, rng, "shell", n=6,
         bevel=0.04)
    # The crest: two short crystals leaning back.
    for s in (-1, 1):
        shard(b, (s * 0.66, -6.8, 12.5), (s * 0.86, -6.0, 14.8), 0.42, "crystal", seg=5,
              shoulder=0.68, taper=0.82)
    # The light in the joint of the neck.
    seam(b, [(-1.2, -5.4, 11.9), (0.0, -5.5, 12.05), (1.2, -5.4, 11.9)], 0.22)


def chest_crystal(b, rng):
    """The chest cavity holds one single big crystal, pointing forward under the head."""
    base = (0.0, -4.9, 8.6)
    shard(b, base, (0.0, -9.9, 9.2), 1.80, "crystal", seg=6, shoulder=0.64, taper=0.84)
    # A pale crown on the crystal, so it reads as white crystal and not a dark shard.
    shard(b, (0.0, -6.3, 8.5), (0.0, -9.3, 9.0), 1.25, "ice", seg=6, shoulder=0.6, taper=0.8)
    # The core behind it: the light of the beast, seen between the plates of the chest.
    pocket(b, (0.0, -4.5, 8.4), (0.0, -1.0, 0.05), 1.6, rng, n=8, mat="crystal")
    # The ring of light where the crystal leaves the chest.
    for i in range(10):
        a = 2.0 * math.pi * i / 10
        pts = [(1.95 * math.cos(a), -5.05, 8.6 + 1.95 * math.sin(a)),
               (2.1 * math.cos(a + 0.3), -5.2, 8.6 + 2.1 * math.sin(a + 0.3))]
        seam(b, pts, 0.2)


def back_crystals(b, rng):
    """The five great columns: they lean further and further back, so the tips trace an arc."""
    for i, (y, lean, h, r) in enumerate(FAN):
        a = math.radians(lean)
        d = Vector((0.0, math.sin(a), math.cos(a)))
        base = (FAN_X[i], y, FAN_BASE)
        shard(b, base, tuple(Vector(base) + d * h), r, "crystal", seg=6, shoulder=0.70, taper=0.85)
        # The pale crown of each column.
        tip_base = Vector(base) + d * (h * 0.58)
        shard(b, tuple(tip_base), tuple(tip_base + d * (h * 0.40)), r * 0.60, "ice", seg=6,
              shoulder=0.66, taper=0.8)
        # The collar of light at the foot of the column.
        with b.xf(Matrix.Translation(Vector(base)) @ Matrix.Rotation(a, 4, "X")):
            seam(b, [(r * 1.02, 0.0, 0.0), (r * 1.02, 0.0, 0.45), (r * 1.02, 0.0, 0.9)], 0.2,
                 normal=(0.0, -1.0, 0.0))


def legs(b, rng):
    """Six legs: a heavy upper strut, a faceted knee drum and a blunt foot."""
    for s in (-1, 1):
        for (hx, hy, kx, ky, ax, ay, fx, fy) in LEGS:
            hip = (s * hx, hy, 7.0)
            knee = (s * kx, ky, 3.9)
            ankle = (s * ax, ay, 0.6)
            # The upper leg: two slabs that step like the courses of the body do.
            slab(b, (s * (hx + kx) * 0.5, (hy + ky) * 0.5, (7.0 + 3.9) * 0.5), math.pi * 0.5 * s,
                 math.radians(s * 12.0), 1.15, 1.9, 0.8, rng, "shell", n=6, bevel=0.05)
            # The knee: a faceted drum with a crystal spur where the beast bends.
            b.cylinder(knee, 1.15, 2.2, "shell", axis="X", seg=8)
            b.cylinder(knee, 0.72, 2.5, "ice", axis="X", seg=8)
            seam(b, [(knee[0] - 0.6, knee[1] - 1.05, knee[2]), (knee[0] + 0.6, knee[1] - 1.1, knee[2])],
                 0.22, normal=(0.0, -1.0, 0.0))
            shard(b, (knee[0], knee[1] - 0.8, knee[2] + 0.15),
                  (knee[0] + s * 0.5, knee[1] - 2.1, knee[2] + 0.9), 0.4, "crystal", seg=5,
                  shoulder=0.62, taper=0.8)
            # The lower leg.
            slab(b, (s * (kx + ax) * 0.5, (ky + ay) * 0.5, (3.9 + 0.6) * 0.5), math.pi * 0.5 * s,
                 math.radians(s * 8.0), 0.95, 1.6, 0.65, rng, "shell", n=6, bevel=0.05)
            # The foot: a blunt faceted pad, the only part that touches the ground.
            b.hull([(s * fx - 1.2, fy - 1.7, 0.0), (s * fx + 1.2, fy - 1.7, 0.0),
                    (s * fx + 1.55, fy - 0.8, 0.0), (s * fx + 1.55, fy + 0.8, 0.0),
                    (s * fx + 1.2, fy + 1.7, 0.0), (s * fx - 1.2, fy + 1.7, 0.0),
                    (s * fx - 1.55, fy + 0.8, 0.0), (s * fx - 1.55, fy - 0.8, 0.0),
                    (s * fx - 0.95, fy - 1.05, 1.0), (s * fx + 0.95, fy - 1.05, 1.0),
                    (s * fx + 0.95, fy + 1.05, 1.0), (s * fx - 0.95, fy + 1.05, 1.0)], "shell")
            # A plate of frost ice over the shin, laid along the leg.
            slab(b, (s * (fx - 0.6), fy, 2.4), math.pi * 0.5 * s, math.radians(s * 14.0), 0.85,
                 1.45, 0.24, rng, "ice", n=5, bevel=0.03)


def growths(b, rng):
    """Small crystal growths: the shell of this beast is always sprouting new crystal."""
    for s in (-1, 1):
        for (y, z, r, h, d) in ((-2.8, 10.4, 0.52, 2.2, (0.7, -0.6, 0.5)),
                                (1.4, 9.8, 0.44, 1.8, (0.8, 0.4, 0.3)),
                                (4.8, 9.2, 0.48, 2.0, (0.6, 0.7, 0.5))):
            hw, z0, z1 = profile(y)
            shard(b, (s * hw * 0.9, y, z), (s * (hw + d[0] * 1.8), y + d[1] * 1.6, z + d[2] * h),
                  r, "ice", seg=5, shoulder=0.64, taper=0.82)
    # A short row of crystal on the tail of the back, behind the great columns.
    for i in range(3):
        y = 5.6 + i * 0.9
        shard(b, (0.0, y, 11.4), (0.0, y + 0.4, 12.6 + i * 0.35), 0.36, "ice", seg=5,
              shoulder=0.6, taper=0.8)


def body_seams(b, rng):
    """The light that leaks out of the seams of the carapace."""
    for s in (-1, 1):
        for (y0, y1) in ((-5.0, -1.6), (-1.0, 2.4), (3.0, 6.2)):
            pts = []
            for k in range(4):
                y = y0 + (y1 - y0) * k / 3.0
                hw, z0, z1 = profile(y)
                pts.append((s * (hw + 0.12), y, (z0 + z1) * 0.5 - 0.2 + 0.25 * math.sin(k * 1.7)))
            seam(b, pts, 0.24, normal=(s * 0.4, 0.0, 0.9))
    # A vein along the spine, under the plates of frost.
    pts = []
    for i in range(8):
        y = -6.0 + i * 1.95
        hw, z0, z1 = profile(y)
        pts.append((0.0, y, z1 - 0.1))
    seam(b, pts, 0.26)


def build(b):
    rng = random.Random(SEED)
    body(b, rng)
    head(b, rng)
    chest_crystal(b, rng)
    back_crystals(b, rng)
    growths(b, rng)
    legs(b, rng)
    body_seams(b, rng)
    # The beast stands on the ground: nothing sinks below it.
    for v in b.bm.verts:
        if v.co.z < 0.0:
            v.co.z = 0.0


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.frostspine", b, out_path(DEFAULT_OUT),
                  {"kind": "unit", "radius": RADIUS, "height": HEIGHT}, ao_dist=1.1, max_edge=1.5)


run(main)
