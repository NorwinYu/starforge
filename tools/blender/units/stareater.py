"""Star Eater (docs/01, star beast tier 6): the mother nest, 210 m across and 90 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/stareater.py -- [out.glb]

The mother nest itself, and the thing the story is about: a half-living crystal structure that sits
on the ice and breathes. It is built like a building, so it stands on a foundation buried four
metres down and it is built like an animal, so it is a mountain of rock courses with a broken lip of
slabs round every step, crystal columns standing out of the terraces and long arms of rock
reaching over the plain. The light in the core is the only place on the model where the nest is
alive.

Blender space is Z up and the model faces -Y, so its front is -Y. One unit is one metre and the
origin sits at ground level under the centre. The lowest point of the model is z = -4, because a
structure of this kind stands on a foundation that reaches below the ground. SF_FAST=1 coarsens the
ambient occlusion bake.
"""

import math
import os
import random
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.crystal import plate, pocket, shard, spray, vein  # noqa: E402
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/units/stareater.glb")
SEED = 4822
RADIUS = 120
HEIGHT = 90

Z_BASE = -4.0     # the foundation is buried, so the model starts below the ground
RIM = 76.0        # the radius of the rock where it stands on the ice

# The courses of the mound. Each one is a step of the nest: a battered wall of rock that rises
# from the course below and a broken lip of slabs round the top of it.
# (rim radius, top z, sides, phase in radians, centre x, centre y)
COURSES = [
    (64.0, 17.0, 11, 0.00, 0.0, 0.0),
    (51.0, 30.0, 10, 0.31, -5.0, 4.0),
    (39.0, 43.0, 9, 0.18, 5.0, -6.0),
    (28.0, 55.0, 8, 0.40, -4.0, 5.0),
    (17.0, 66.0, 7, 0.22, 3.0, 3.0),
]
# The arms of rock that reach out over the plain: (angle in degrees, inner r, outer r, root z).
ARMS = [
    (6.0, 44.0, 95.0, 20.0, 13.0, 4.5),
    (49.0, 44.0, 93.0, 20.0, 12.0, 4.0),
    (92.0, 46.0, 100.0, 21.0, 14.0, 5.0),
    (135.0, 44.0, 94.0, 19.0, 13.0, 4.5),
    (182.0, 44.0, 95.0, 20.0, 13.0, 4.5),
    (226.0, 44.0, 93.0, 19.0, 12.0, 4.0),
    (269.0, 46.0, 100.0, 21.0, 14.0, 5.0),
    (314.0, 44.0, 93.0, 20.0, 13.0, 4.5),
]


def ring(r, z, n, rng, jitter=0.08, phase=0.0, cx=0.0, cy=0.0):
    """A ring of n points at radius r with a little jitter, so nothing is a perfect circle."""
    out = []
    for i in range(n):
        a = phase + 2 * math.pi * i / n
        rr = r * (1.0 + rng.uniform(-jitter, jitter))
        out.append((cx + rr * math.cos(a), cy + rr * math.sin(a), z))
    return out


def slab(b, rng, c, half_radial, half_tangent, thick, a_deg, pitch_deg, mat="shell", n=5, bevel=0.06):
    """One broken slab of shell lying on the rock.

    half_radial is its half length measured out from the middle of the mound and half_tangent its
    half width across that. a_deg is the direction it points and pitch_deg tips its outer edge
    down, so a slab can hang over the edge of a course like a broken eave.
    """
    a = math.radians(a_deg)
    radial = Vector((math.cos(a), math.sin(a), 0.0))
    tangent = Vector((-math.sin(a), math.cos(a), 0.0))
    up = Vector((0.0, 0.0, 1.0))
    m = Matrix(((tangent.x, radial.x, up.x, 0.0),
                (tangent.y, radial.y, up.y, 0.0),
                (tangent.z, radial.z, up.z, 0.0),
                (0.0, 0.0, 0.0, 1.0)))
    if pitch_deg:
        m = Matrix.Rotation(math.radians(pitch_deg), 4, tangent) @ m
    with b.xf(tr(*c) @ m):
        plate(b, (0.0, 0.0, 0.0), (half_tangent, half_radial, thick), rng, mat, n=n, bevel=bevel)


def bedrock(b, rng):
    """The foundation: a wide faceted plinth of rock that reaches below the ice."""
    b.hull(ring(RIM + 3.0, Z_BASE, 14, rng, 0.04, 0.2) + ring(RIM, 2.0, 14, rng, 0.05, 0.2),
           "shell", bevel=0.5)


def rubble(b, rng):
    """Broken rock at the foot of the mound: slabs tipped up out of the ice."""
    for i in range(16):
        a = 2 * math.pi * i / 16 + rng.uniform(-0.15, 0.15)
        r = 68.0 + rng.uniform(-7.0, 5.0)
        h = 5.0 + rng.uniform(0.0, 9.0)
        slab(b, rng, (r * math.cos(a), r * math.sin(a), rng.uniform(0.0, 2.0) + h * 0.22),
             h * 0.55, h * 0.40, 2.0, math.degrees(a) + rng.uniform(-25.0, 25.0),
             rng.uniform(45.0, 78.0), "shell", n=4, bevel=0.05)
    # Broken plates lying flat on the ice at the foot of the mound.
    for i in range(6):
        a = 2 * math.pi * i / 6 + rng.uniform(-0.18, 0.18)
        r = 71.0 + rng.uniform(-4.0, 5.0)
        slab(b, rng, (r * math.cos(a), r * math.sin(a), 1.8),
             6.5 + rng.uniform(0.0, 3.0), 5.5 + rng.uniform(0.0, 3.0), 2.4,
             math.degrees(a) + rng.uniform(-20.0, 20.0), rng.uniform(2.0, 9.0),
             "shell", n=4, bevel=0.05)


def courses(b, rng):
    """The mound: five steps of rock, each a battered wall with a broken lip of slabs on top."""
    prev_r = RIM
    prev_z = 2.0
    for (r_out, z, n, phase, cx, cy) in COURSES:
        bot = ring(prev_r * 0.97, prev_z, n, rng, 0.07, phase, cx, cy)
        top = ring(r_out, z, n, rng, 0.09, phase, cx, cy)
        b.hull(bot + top, "shell", bevel=0.5)
        slot = 2.0 * math.pi * r_out / n
        # The lip: broken slabs round the top of the wall, overlapping one another.
        for i in range(n):
            a = math.degrees(phase) + 360.0 * i / n + rng.uniform(-6.0, 6.0)
            rr = r_out - 2.0 + rng.uniform(-1.5, 1.5)
            slab(b, rng, (cx + rr * math.cos(math.radians(a)), cy + rr * math.sin(math.radians(a)), z),
                 max(4.0, r_out * 0.105), slot * 0.60, 2.6, a, -rng.uniform(6.0, 15.0),
                 "shell", n=5, bevel=0.06)
        # The under-course: a second band slipped in under the lip, so the steps overlap.
        for i in range(n):
            if i % 4 == 3:
                continue
            a = math.degrees(phase) + 360.0 * (i + 0.5) / n + rng.uniform(-9.0, 9.0)
            rr = r_out + 1.0 + rng.uniform(-1.5, 1.5)
            slab(b, rng, (cx + rr * math.cos(math.radians(a)), cy + rr * math.sin(math.radians(a)), z - 3.4),
                 max(3.5, r_out * 0.09), slot * 0.58, 2.2, a, -rng.uniform(15.0, 26.0),
                 "shell", n=4, bevel=0.05)
        # Broken stumps left standing on the step, so the line of the terrace is never clean.
        for i in range(2):
            a = math.degrees(phase) + 360.0 * (i * 3 + 1) / n + rng.uniform(-16.0, 16.0)
            rr = r_out - 3.0 + rng.uniform(-2.0, 2.0)
            h = 5.0 + rng.uniform(0.0, 7.0)
            slab(b, rng, (cx + rr * math.cos(math.radians(a)), cy + rr * math.sin(math.radians(a)), z + h * 0.22),
                 h * 0.55, h * 0.40, 2.0, a + rng.uniform(-30.0, 30.0), rng.uniform(40.0, 75.0),
                 "shell", n=4, bevel=0.05)
        prev_r = r_out
        prev_z = z


def arm_block(b, rng, ux, uy, r0, r1, z0, z1, w0, w1, t0, t1):
    """One block of an arm: a slab of rock that steps down and out over the plain."""
    px, py = -uy, ux
    pts = []
    for (rr, zz, ww, tt) in ((r0, z0, w0, t0), (r1, z1, w1, t1)):
        for (sy, sz) in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
            pts.append((ux * rr + px * sy * ww * 0.5, uy * rr + py * sy * ww * 0.5,
                        zz + sz * tt * 0.5))
    b.hull(pts, "shell", bevel=0.35)


def arms(b, rng):
    """The arms: long limbs of rock that step down and out, paved with broken plates."""
    for (a_deg, r0, r1, z0, w_root, w_tip) in ARMS:
        a = math.radians(a_deg + rng.uniform(-5.0, 5.0))
        ux, uy = math.cos(a), math.sin(a)
        px, py = -uy, ux
        segs = 3
        for i in range(segs):
            t0 = i / segs
            t1 = (i + 1) / segs
            rr0 = r0 + (r1 - r0) * t0
            rr1 = r0 + (r1 - r0) * t1
            zz0 = z0 - 6.0 * t0
            zz1 = z0 - 6.0 * t1
            ww0 = w_root + (w_tip - w_root) * t0
            ww1 = w_root + (w_tip - w_root) * t1
            arm_block(b, rng, ux, uy, rr0, rr1, zz0, zz1, ww0, ww1,
                      16.0 - 8.0 * t0, 16.0 - 8.0 * t1)
            if i == 1:
                # A broken plate lying on the back of the arm, slipped off to one side.
                slab(b, rng, (ux * (rr0 + rr1) * 0.5 + px * 2.6, uy * (rr0 + rr1) * 0.5 + py * 2.6,
                             (zz0 + zz1) * 0.5 + 2.4),
                     (rr1 - rr0) * 0.48, ww0 * 0.40, 1.8, a_deg, -7.0, "shell", n=4, bevel=0.05)
        # The crystal that breaks out along the arm and clusters at its broken tip.
        for i in range(3):
            t = 0.42 + 0.19 * i
            rr = r0 + (r1 - r0) * t
            zz = z0 - 6.0 * t
            spray(b, (ux * rr, uy * rr, zz + 2.6), (ux * 0.28, uy * 0.28, 1.0), 4, 8.5, 1.7,
                  rng, spread=0.55, seg=5)
        tip = (ux * (r1 - 3.0), uy * (r1 - 3.0), z0 - 12.0 + 2.0)
        for i in range(9):
            side = rng.uniform(-1.0, 1.0)
            out = rng.uniform(0.35, 1.0)
            shard(b, tip,
                  (tip[0] + ux * out * 11.0 + px * side * 7.0,
                   tip[1] + uy * out * 11.0 + py * side * 7.0,
                   tip[2] + rng.uniform(13.0, 26.0)),
                  3.4 + rng.uniform(0.0, 2.2), "crystal", seg=6, shoulder=0.58, taper=0.72)
        # The lit crack that runs along the back of the arm.
        vein(b, [(ux * (r0 + 10.0), uy * (r0 + 10.0), z0 + 3.0),
                 (ux * (r0 + (r1 - r0) * 0.5), uy * (r0 + (r1 - r0) * 0.5), z0 - 3.0 + 3.0),
                 (ux * (r1 - 8.0), uy * (r1 - 8.0), z0 - 12.0 + 3.0)], 1.8, (0.0, 0.0, 1.0), thick=0.45)


def seams(b, rng):
    """The lit joints: light in the cracks between the courses of rock."""
    for (r_out, z, n, phase, cx, cy) in COURSES:
        slot = 2.0 * math.pi * r_out / n
        for i in range(n):
            if rng.random() < 0.42:
                continue
            a = math.degrees(phase) + 360.0 * (i + 0.5) / n + rng.uniform(-7.0, 7.0)
            span = slot * rng.uniform(0.50, 1.00)
            rr = r_out + 1.0
            vein(b, [(cx + rr * math.cos(math.radians(a - span * 0.5)),
                      cy + rr * math.sin(math.radians(a - span * 0.5)), z + 1.6),
                     (cx + rr * math.cos(math.radians(a + span * 0.5)),
                      cy + rr * math.sin(math.radians(a + span * 0.5)), z + 1.6)],
                 1.3 + rng.uniform(0.0, 1.0), (0.0, 0.0, 1.0), thick=0.4)


def growths(b, rng):
    """The crystal that breaks out of the terraces: columns on the low steps, sprays on the rest."""
    spots = [(0, 3), (0, 7), (1, 2), (1, 6), (2, 4), (2, 8), (3, 1), (3, 5)]
    for (ci, k) in spots:
        r_out, z, n, phase, cx, cy = COURSES[ci]
        a = math.degrees(phase) + 360.0 * k / n + rng.uniform(-10.0, 10.0)
        rr = r_out + rng.uniform(0.0, 4.0)
        base = (cx + rr * math.cos(math.radians(a)), cy + rr * math.sin(math.radians(a)), z - 3.0)
        h = 34.0 - ci * 4.0 + rng.uniform(0.0, 6.0)
        with b.xf(tr(base[0], base[1], base[2]) @ rot("Z", a) @ rot("Y", rng.uniform(8.0, 20.0))):
            shard(b, (0.0, 0.0, 0.0), (0.0, 0.0, h), 3.4 + rng.uniform(0.0, 2.2), "crystal",
                  seg=6, shoulder=0.64, taper=0.7, twist=0.2)
        # The lit collar where the column grows out of the rock.
        b.cylinder((base[0], base[1], base[2] + 1.6), 2.4, 2.0, "vein", axis="Z", seg=6)
    # Sprays of smaller crystal all over the steps.
    for i in range(10):
        ci = i % 4
        r_out, z, n, phase, cx, cy = COURSES[ci]
        a = math.degrees(phase) + 360.0 * ((i * 3) % n) / n + rng.uniform(-12.0, 12.0)
        rr = r_out + rng.uniform(-3.0, 3.0)
        c = (cx + rr * math.cos(math.radians(a)), cy + rr * math.sin(math.radians(a)), z + 1.0)
        spray(b, c, (math.cos(math.radians(a)) * 0.45, math.sin(math.radians(a)) * 0.45, 1.0),
              4, 9.0, 1.7, rng, spread=0.7, seg=5)


def core(b, rng):
    """The heart of the nest: a knot of light in a broken collar of rock at the summit."""
    r_out, z, n, phase, cx, cy = COURSES[-1]
    # The collar: slabs round the top of the last course, standing up like a ruined rim.
    for i in range(8):
        a = math.degrees(phase) + 360.0 * i / 8 + rng.uniform(-9.0, 9.0)
        rr = 10.0 + rng.uniform(-1.5, 2.0)
        slab(b, rng, (cx + rr * math.cos(math.radians(a)), cy + rr * math.sin(math.radians(a)), z - 1.0),
             4.5, 3.8, 3.0, a, -rng.uniform(10.0, 30.0), "shell", n=4, bevel=0.05)
    b.ball((cx, cy, z + 6.0), (7.5, 7.5, 8.0), "vein", n=10)
    # The crown of crystal that grows out of the light.
    pocket(b, (cx, cy, z + 8.0), (0.0, 0.0, 1.0), 4.5, rng, n=9)
    for i in range(8):
        a = math.degrees(phase) + 360.0 * (i + 0.5) / 8 + rng.uniform(-12.0, 12.0)
        base = (cx + 13.0 * math.cos(math.radians(a)), cy + 13.0 * math.sin(math.radians(a)), z - 2.0)
        tip = (cx + 14.5 * math.cos(math.radians(a)), cy + 14.5 * math.sin(math.radians(a)),
               z + 11.0 + 4.0 * (i % 3))
        shard(b, base, tip, 2.6 + rng.uniform(0.0, 1.4), "crystal", seg=6, shoulder=0.58, taper=0.7)


def build(b):
    rng = random.Random(SEED)
    bedrock(b, rng)
    rubble(b, rng)
    courses(b, rng)
    arms(b, rng)
    seams(b, rng)
    growths(b, rng)
    core(b, rng)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.stareater", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=6.0, max_edge=14.0)


run(main)
