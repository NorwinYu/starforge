"""护盾发生器 (docs/02 §4.2 防御): the shield generator, two cells square and 14 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/shield.py -- [out.glb]

A low octagonal plinth carries the emitter on four curved petals that lean in and cup it. The emitter
itself is a faceted cyan polyhedron in a metal collar, and a wide focusing ring hangs over it on four
struts. Field pylons ring the plinth, where the field is anchored. SF_FAST=1 coarsens the ambient
occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, lamp, ladder  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../build/tmp/shield.glb")
SEED = 3302
SIZE = 2
HEIGHT = 14.0
W = SIZE * 8 * 0.92        # the slab; the kerb ring reaches 15.0 m, inside the 16 m limit
PH = math.pi / 8           # the octagon's phase: its facets face the axes and the diagonals

CORE_Z = 10.8              # the centre of the emitter
CORE_R = 2.5
RING_Z = 12.6              # the focusing ring over the emitter


# -- local vocabulary -------------------------------------------------------------------------------


def poly_prism(b, c, r0, r1, h, mat, n=8, phase=PH, bevel=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, c[2] - h / 2), (r1, c[2] + h / 2)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def flat_ring(b, c, r_in, r_out, depth, mat, seg=24):
    """A horizontal annulus: a collar or a light ring."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def petal(b, ang, stations, mat):
    """One of the four cradle petals: stations are (radius, height, half width, thickness)."""
    ca, sa = math.cos(ang), math.sin(ang)
    pts = []
    for (r, z, w, t) in stations:
        for st in (-1, 1):
            for sr in (-1, 1):
                rr = r + sr * t / 2
                pts.append((rr * ca - st * w / 2 * sa, rr * sa + st * w / 2 * ca, z))
    b.hull(pts, mat, bevel=0.07)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=0.4)

    # -- the plinth: a low octagonal pedestal ----------------------------------------------------------
    poly_prism(b, (0, 0, 0.7), 5.35, 5.2, 0.6, "dark", bevel=0.05)
    poly_prism(b, (0, 0, 1.75), 5.0, 4.55, 1.7, "paint", bevel=0.08)
    poly_prism(b, (0, 0, 2.75), 4.8, 4.6, 0.4, "metal", bevel=0.04)
    flat_ring(b, (0, 0, 2.52), 4.3, 4.5, 0.12, "visor", seg=28)
    # Bolted armour on the facets and a row of bosses along the shoulder.
    for k in range(8):
        a = math.radians(45 * (k + 1))
        r = 4.7 * math.cos(math.pi / 8)
        if k != 3:
            plate_at(b, (r * math.cos(a), r * math.sin(a), 1.75), (math.cos(a), math.sin(a), 0),
                     rect(2.6, 1.2, 0.28), 0.18, "metal", ch=0.05, inset=0.2, rise=0.04, mat2="dark")
        for j in range(4):
            b.cylinder((r * math.cos(a) * 1.02, r * math.sin(a) * 1.02, 2.45), 0.09, 0.16, "metal",
                       axis="Z", seg=6)
    # Radiator fins under the collar.
    for k in range(12):
        a = 2 * math.pi * k / 12 + 0.13
        b.box((4.85 * math.cos(a), 4.85 * math.sin(a), 1.1), (0.5, 0.18, 1.2), "dark",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))

    # -- the four cradle petals --------------------------------------------------------------------------
    # A skirt hides the feet of the petals, so they read as one cup instead of four legs.
    poly_prism(b, (0, 0, 3.4), 4.8, 4.05, 1.3, "paint", bevel=0.08)
    flat_ring(b, (0, 0, 3.0), 4.35, 4.6, 0.12, "visor", seg=28)
    stations = ((4.35, 3.2, 2.25, 1.1), (4.0, 4.8, 2.15, 1.0), (3.35, 6.4, 1.85, 0.85),
                (2.75, 8.0, 1.45, 0.7), (2.2, 9.4, 1.05, 0.55))
    for k in range(4):
        # One petal faces the front, so the cup reads as solid mass from the front too.
        a = math.radians(90 * k)
        petal(b, a, stations, "paint")
        # A conduit and a lit seam up the inner face of each petal.
        ca, sa = math.cos(a), math.sin(a)
        pts = []
        for (r, z, w, t) in stations:
            pts.append(((r - t * 0.55) * ca, (r - t * 0.55) * sa, z))
        b.tube(pts, 0.13, "cable", seg=6)
        for (r, z, w, t) in stations[1:]:
            b.box(((r - t * 0.5) * ca, (r - t * 0.5) * sa, z), (0.16, 0.5, 0.16), "visor",
                  bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
        # A rib down the outer face.
        b.tube([(4.9 * ca, 4.9 * sa, 2.9), (4.35 * ca, 4.35 * sa, 4.4), (3.6 * ca, 3.6 * sa, 6.2),
                (2.9 * ca, 2.9 * sa, 7.9)], 0.14, "metal", seg=6)

    # -- the emitter: a faceted polyhedron in a collar ----------------------------------------------------
    b.ball((0, 0, CORE_Z), CORE_R, "visor", n=26)
    flat_ring(b, (0, 0, CORE_Z - 0.28), CORE_R - 0.05, CORE_R + 0.42, 0.55, "metal", seg=28)
    flat_ring(b, (0, 0, CORE_Z + 0.5), CORE_R - 0.35, CORE_R + 0.1, 0.2, "screen", seg=24)
    # Panel struts over the facets of the polyhedron.
    for k in range(10):
        a = 2 * math.pi * k / 10
        b.box((1.55 * math.cos(a), 1.55 * math.sin(a), CORE_Z - 1.2), (0.5, 0.14, 1.5), "metal",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))

    # -- the focusing ring over the emitter ---------------------------------------------------------------
    flat_ring(b, (0, 0, RING_Z), 3.15, 3.7, 0.75, "metal", seg=32)
    flat_ring(b, (0, 0, RING_Z + 0.62), 3.05, 3.4, 0.16, "visor", seg=32)
    flat_ring(b, (0, 0, RING_Z - 0.06), 3.05, 3.3, 0.18, "visor", seg=32)
    # Vanes hang from the ring, so it reads as a ring and not a lid.
    for k in range(10):
        a = 2 * math.pi * k / 10
        b.box((3.42 * math.cos(a), 3.42 * math.sin(a), RING_Z - 0.75), (0.16, 0.5, 1.3), "dark",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
        b.box((3.42 * math.cos(a), 3.42 * math.sin(a), RING_Z - 1.35), (0.16, 0.34, 0.16), "visor",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
    # The four struts that carry the ring.
    for k in range(4):
        a = math.radians(45 + 90 * k)
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(2.0 * ca, 2.0 * sa, 9.3), (2.9 * ca, 2.9 * sa, 11.0), (3.5 * ca, 3.5 * sa, RING_Z)],
               0.17, "metal", seg=6)
        b.cylinder((3.5 * ca, 3.5 * sa, RING_Z - 0.35), 0.26, 0.5, "dark", axis="Z", seg=8)

    # -- the field pylons round the plinth ------------------------------------------------------------------
    for k in range(4):
        a = math.radians(45 + 90 * k)
        x, y = 6.4 * math.cos(a), 6.4 * math.sin(a)
        b.box((x, y, 0.95), (1.5, 1.5, 1.1), "dark", bevel=0.05)
        b.box((x, y, 1.58), (1.7, 1.7, 0.16), "metal", bevel=0.0, smooth=False)
        b.cylinder((x, y, 1.95), 0.26, 0.6, "metal", axis="Z", seg=8)
        b.cylinder((x, y, 2.32), 0.34, 0.2, "visor", axis="Z", seg=10)
        b.box((x, y, 0.62), (1.1, 1.1, 0.1), "visor", bevel=0.0, smooth=False)
        b.tube([(x, y, 2.1), (4.9 * math.cos(a), 4.9 * math.sin(a), 2.3)], 0.1, "cable", seg=5)

    # -- the control console ------------------------------------------------------------------------------
    b.box((0, -5.5, 1.3), (3.4, 1.4, 1.8), "dark", bevel=0.06)
    b.box((0, -5.5, 2.3), (3.6, 1.6, 0.2), "metal", bevel=0.0, smooth=False)
    b.box((0, -6.22, 1.5), (2.6, 0.08, 0.8), "screen", bevel=0.0, smooth=False)
    b.box((0, -6.22, 2.02), (2.6, 0.08, 0.12), "visor", bevel=0.0, smooth=False)
    ladder(b, (-1.9, -6.2, 0.4), (-1.9, -5.6, 2.4), 0.5)
    for k in range(4):
        a = math.radians(45 * (k + 1))
        x, y = 5.2 * math.cos(a), 5.2 * math.sin(a)
        b.box((x, y, 0.9), (0.28, 0.28, 1.1), "metal", bevel=0.0, smooth=False)
        lamp(b, (x, y, 1.5), 0.18, seg=8)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.shield", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=4.0)


run(main)
