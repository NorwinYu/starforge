"""仓储 (docs/02 §4.2 资源): the ore depot, three cells square and 12 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/storage.py -- [out.glb]

A cluster of four closed hoppers on legs, each a faceted bin with a ribbed flank and a stepped cap.
A hooded unloading bay faces the front, a covered conveyor runs from the bay and climbs the west
flank to a transfer hopper, and a loading gantry spans the bins with a trolley parked over a hatch.
The front faces -Y. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, frustum, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/buildings/storage.glb")
SEED = 3104
SIZE = 3
HEIGHT = 12.0
FOOT = 22.08          # the slab; the kerb ring reaches 22.4 m, inside the 24 m limit

BIN_XY = ((-4.9, -4.9), (4.9, -4.9), (-4.9, 4.9), (4.9, 4.9))
BIN_R = 2.75
BIN_BODY0, BIN_BODY1 = 4.6, 9.15
BIN_TOP = 9.95
GANTRY_X = 9.9        # the legs of the loading gantry
RAIL_Z = 10.6
PH = math.pi / 6       # the hexagon's phase: its flats face the axes


def poly_prism(b, c, r0, r1, h, mat, n=6, phase=PH, bevel=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, c[2] - h / 2), (r1, c[2] + h / 2)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def hopper(b, x, y):
    """One closed bin: legs, a funnel, a ribbed body and a stepped cap."""
    # The legs that carry the funnel.
    for k in range(6):
        a = PH + 2 * math.pi * k / 6
        b.tube([(x + 2.15 * math.cos(a), y + 2.15 * math.sin(a), 1.5),
                (x + 1.35 * math.cos(a), y + 1.35 * math.sin(a), 2.75)], 0.14, "metal", seg=6)
    b.box((x, y, 1.62), (4.6, 4.6, 0.24), "dark", bevel=0.0, smooth=False, rot=rot("Z", 30))
    # The funnel and its gate.
    frustum(b, (x, y, 3.4), 1.05, BIN_R, 2.4, "paint", axis="Z", seg=6)
    b.box((x, y, 2.0), (1.7, 1.7, 0.7), "dark", bevel=0.04, seg=1)
    b.box((x, y - 0.88, 2.0), (1.2, 0.1, 0.2), "visor", bevel=0.0, smooth=False)
    b.box((x, y, 1.58), (1.9, 1.9, 0.16), "metal", bevel=0.0, smooth=False)
    # The body: a faceted bin with a rib on every edge.
    poly_prism(b, (x, y, (BIN_BODY0 + BIN_BODY1) / 2), BIN_R, BIN_R, BIN_BODY1 - BIN_BODY0,
               "paint", n=6, bevel=0.07)
    for k in range(6):
        a = PH + 2 * math.pi * k / 6
        b.box((x + (BIN_R + 0.05) * math.cos(a), y + (BIN_R + 0.05) * math.sin(a),
               (BIN_BODY0 + BIN_BODY1) / 2), (0.22, 0.5, BIN_BODY1 - BIN_BODY0 - 0.3),
              "metal", bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
    # Two panel bands round the body, so the bin reads as fabricated plate.
    for z in (5.9, 7.7):
        poly_prism(b, (x, y, z), BIN_R + 0.12, BIN_R + 0.12, 0.22, "metal", n=6)
    # A lit seam up the front and a collar under the cap.
    b.box((x, y - BIN_R * 0.87, (BIN_BODY0 + BIN_BODY1) / 2), (0.16, 0.1, BIN_BODY1 - BIN_BODY0 - 1.0),
          "visor", bevel=0.0, smooth=False)
    poly_prism(b, (x, y, BIN_BODY1 - 0.1), BIN_R + 0.18, BIN_R + 0.1, 0.34, "metal", n=6)
    # The cap.
    frustum(b, (x, y, 9.55), BIN_R + 0.1, 1.85, 0.8, "metal", axis="Z", seg=6)
    poly_prism(b, (x, y, BIN_TOP - 0.1), 1.9, 1.75, 0.3, "dark", n=6)
    b.cylinder((x, y, BIN_TOP + 0.12), 0.55, 0.34, "metal", axis="Z", seg=10)
    b.cylinder((x, y, BIN_TOP + 0.34), 0.34, 0.12, "visor", axis="Z", seg=10)


def conveyor(b, a, c, w=1.6):
    """A covered belt run from a to c, on a lattice frame."""
    a, c = Vector(a), Vector(c)
    d = c - a
    length = d.length
    frame = tr(*a) @ d.normalized().to_track_quat("Y", "Z").to_matrix().to_4x4()
    with b.xf(frame):
        b.box((0, length / 2, 0), (w, length, 0.9), "paint", bevel=0.05)
        b.box((0, length / 2, 0.52), (w * 0.72, length * 0.97, 0.1), "dark", bevel=0.0, smooth=False)
        b.box((0, length / 2, 0.6), (w * 0.44, length * 0.96, 0.06), "visor", bevel=0.0, smooth=False)
        for k in range(int(length / 1.6)):
            b.box((0, 0.8 + k * 1.6, -0.52), (w + 0.16, 0.24, 0.2), "metal", bevel=0.0, smooth=False)
    # The head housing at the top.
    b.hull([(c[0] - w / 2 - 0.2, c[1] - w / 2 - 0.2, c[2] + 0.3), (c[0] + w / 2 + 0.2, c[1] - w / 2 - 0.2, c[2] + 0.3),
            (c[0] + w / 2 + 0.2, c[1] + w / 2 + 0.2, c[2] + 0.3), (c[0] - w / 2 - 0.2, c[1] + w / 2 + 0.2, c[2] + 0.3),
            (c[0] - w / 2, c[1] - w / 2, c[2] + 1.4), (c[0] + w / 2, c[1] - w / 2, c[2] + 1.4),
            (c[0] + w / 2, c[1] + w / 2, c[2] + 1.4), (c[0] - w / 2, c[1] + w / 2, c[2] + 1.4)],
           "metal", bevel=0.05)


def build(b):
    foundation(b, FOOT, FOOT, depth=4.0, plinth=0.5)

    # -- the yard the cluster stands on -----------------------------------------------------------------
    poly_prism(b, (0, 0, 0.95), 9.6, 9.2, 0.9, "paint2", n=8, phase=math.pi / 8, bevel=0.05)
    poly_prism(b, (0, 0, 1.5), 9.0, 8.8, 0.2, "metal", n=8, phase=math.pi / 8)

    # -- the four hoppers ------------------------------------------------------------------------------
    for (x, y) in BIN_XY:
        hopper(b, x, y)

    # -- the unloading bay at the front ------------------------------------------------------------------
    b.hull([(-2.6, -9.4, 0.5), (2.6, -9.4, 0.5), (2.6, -6.6, 0.5), (-2.6, -6.6, 0.5),
            (-2.3, -9.1, 4.0), (2.3, -9.1, 4.0), (2.3, -6.9, 4.0), (-2.3, -6.9, 4.0)],
           "paint", bevel=0.08)
    # The mouth of the bay: a dark recess with a lit frame and a ramp.
    b.box((0, -9.42, 1.9), (4.0, 0.14, 2.6), "dark", bevel=0.0, smooth=False)
    b.box((0, -9.5, 3.3), (4.6, 0.16, 0.2), "visor", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        b.box((sx * 2.2, -9.44, 1.9), (0.3, 0.18, 2.6), "metal", bevel=0.0, smooth=False)
    b.box((0, -8.2, 0.62), (4.4, 2.6, 0.24), "metal", bevel=0.0, smooth=False)
    b.box((0, -9.5, 2.9), (2.2, 0.12, 0.5), "screen", bevel=0.0, smooth=False)
    lamp(b, (0, -9.6, 3.6), 0.22, axis="Y")

    # -- the covered conveyor: out of the bay, up the west flank ---------------------------------------
    conveyor(b, (-2.0, -8.2, 1.5), (-8.6, -8.2, 1.5), 1.6)
    conveyor(b, (-8.6, -7.4, 1.5), (-8.6, 1.6, 10.4), 1.6)
    # The legs that carry the belt.
    for (lx, ly, lz) in ((-8.6, -6.0, 3.8), (-8.6, -2.0, 7.6)):
        b.tube([(lx, ly, 0.5), (lx, ly, lz)], 0.13, "metal", seg=6)
        b.box((lx, ly, lz + 0.3), (0.9, 0.9, 0.3), "dark", bevel=0.0, smooth=False)
    # The transfer hopper the belt tips into.
    b.hull([(-9.5, 1.0, 9.9), (-7.7, 1.0, 9.9), (-7.7, 2.6, 9.9), (-9.5, 2.6, 9.9),
            (-9.2, 1.3, 11.0), (-8.0, 1.3, 11.0), (-8.0, 2.3, 11.0), (-9.2, 2.3, 11.0)],
           "metal", bevel=0.05)
    b.box((-8.6, 1.25, 11.15), (1.1, 0.9, 0.2), "visor", bevel=0.0, smooth=False)

    # -- the loading gantry over the bins -----------------------------------------------------------------
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * GANTRY_X, sy * 4.9
            b.hull([(x - 0.42, y - 0.42, 0.5), (x + 0.42, y - 0.42, 0.5),
                    (x + 0.42, y + 0.42, 0.5), (x - 0.42, y + 0.42, 0.5),
                    (x - 0.3, y - 0.3, 10.4), (x + 0.3, y - 0.3, 10.4),
                    (x + 0.3, y + 0.3, 10.4), (x - 0.3, y + 0.3, 10.4)],
                   "paint", bevel=0.05)
            b.box((x, y - 0.36, 5.4), (0.16, 0.12, 8.8), "visor", bevel=0.0, smooth=False)
        # The cross beam that ties the two legs of a side together.
        b.box((sx * GANTRY_X, 0, 10.4), (0.7, 9.8, 0.6), "metal", bevel=0.0, smooth=False)
    # The two rails that run over the bins.
    for sy in (-1, 1):
        b.box((0, sy * 4.9, RAIL_Z), (2 * GANTRY_X, 0.34, 0.34), "metal", bevel=0.0, smooth=False)
        b.box((0, sy * 4.9, RAIL_Z + 0.2), (2 * GANTRY_X - 1.0, 0.16, 0.1), "visor", bevel=0.0, smooth=False)
        for k in range(13):
            b.box((-9.6 + k * 1.6, sy * 4.9, RAIL_Z - 0.24), (0.3, 0.8, 0.22), "metal",
                  bevel=0.0, smooth=False)
    # The trolley, parked over the front-left hatch.
    b.box((-4.9, -4.9, 11.2), (3.2, 2.6, 1.0), "paint", bevel=0.06, seg=1)
    b.box((-4.9, -4.9, 11.78), (3.4, 2.8, 0.22), "metal", bevel=0.0, smooth=False)
    b.box((-4.9, -6.16, 11.1), (1.5, 0.1, 0.5), "screen", bevel=0.0, smooth=False)
    b.cylinder((-4.9, -4.9, 11.82), 0.24, 0.16, "glow", axis="Z", seg=8)
    b.box((-4.9, -4.9, 9.9), (1.5, 1.5, 1.5), "metal", bevel=0.04, seg=1)
    b.box((-4.9, -4.9, 8.05), (1.2, 1.2, 0.2), "dark", bevel=0.0, smooth=False)

    # -- yard furniture -------------------------------------------------------------------------------------
    for (lx, ly) in ((-9.0, 5.6), (9.0, 5.6), (0.0, 8.6)):
        b.tube([(lx, ly, 0.5), (lx, ly, 3.2)], 0.1, "metal", seg=6)
        b.box((lx, ly, 3.3), (0.7, 0.3, 0.18), "dark", bevel=0.0, smooth=False)
        b.box((lx, ly - 0.16, 3.2), (0.55, 0.2, 0.08), "lamp", bevel=0.0, smooth=False)
    b.box((6.4, -8.4, 0.8), (2.2, 1.6, 0.6), "paint", bevel=0.04, seg=1)
    b.box((6.4, -9.22, 0.9), (1.2, 0.1, 0.3), "screen", bevel=0.0, smooth=False)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.storage", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=4.0)


run(main)
