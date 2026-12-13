"""精炼厂 (docs/02 §4.2 资源): the ore refinery, three cells square and 14 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/refinery.py -- [out.glb]

A plasma separation plant: a faceted core stands on a flared feed mouth, its straight shaft fluted
by vertical fins and lit by vertical seams, and two melter blocks with molten windows flank it. A closed
square conveyor carries ore from a charging bunker into the core's mouth, a slim energy spire with three
light rings rises behind, and a prismatic outfeed silo closes the other corner. SF_FAST=1 coarsens the
ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from mathutils import Vector  # noqa: E402

from lib.kit import Builder, clear_scene, tr  # noqa: E402
from lib.parts import export_static, foundation, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/buildings/refinery.glb")
SEED = 2104
SIZE = 3
HEIGHT = 14.0
FOOT = 21.5

PH = math.pi / 8            # the octagon's phase: its facets face the axes and the diagonals
CORE_X, CORE_Y = 0.0, 3.4      # the separation core
MOUTH_Z1 = 3.0                # the feed mouth ends and the drum starts
DRUM_Z1 = 4.6
SHAFT_Z0, SHAFT_Z1 = 4.95, 9.8
SHAFT_R = 3.1
MELT_X, MELT_Y = 7.2, 0.6      # the two melter blocks
SPIRE_X, SPIRE_Y = -7.6, 7.4   # the energy spire
SILO_X, SILO_Y = 7.0, 6.8      # the outfeed silo
HOP_X, HOP_Y = -6.0, -5.8      # the charging bunker


def poly_prism(b, r0, r1, z0, z1, mat, n=8, phase=PH, bevel=0.0, cx=0.0, cy=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, z0), (r1, z1)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def blade(b, ang, r0, r1, z0, z1, w0, w1, t0, t1, mat, bevel=0.0, cx=0.0, cy=0.0):
    """A canted armour blade: its foot sits at radius r0, its head at r1, w wide and t thick."""
    ca, sa = math.cos(ang), math.sin(ang)
    pts = []
    for (r, z, w, t) in ((r0, z0, w0, t0), (r1, z1, w1, t1)):
        for sr in (-1, 1):
            for st in (-1, 1):
                rr = r + sr * t / 2
                pts.append((cx + rr * ca - st * w / 2 * sa, cy + rr * sa + st * w / 2 * ca, z))
    b.hull(pts, mat, bevel=bevel)


def seam(b, ang, r_out, r_in, z0, z1, hw, thick, mat, cx=0.0, cy=0.0):
    """A vertical light seam on a facet: it leans with the taper and sinks into the wall."""
    ca, sa = math.cos(ang), math.sin(ang)
    pts = []
    for (r, z) in ((r_out, z0), (r_in, z1)):
        for st in (-1, 1):
            px = cx + r * ca - st * hw * sa
            py = cy + r * sa + st * hw * ca
            pts.append((px, py, z))
            pts.append((px - thick * ca, py - thick * sa, z))
    b.hull(pts, mat)


def melter(b, cx, cy):
    """A canted melter block: upright flanks, a double-shadowed front and a molten window in it."""
    b.hull([(cx - 2.7, cy - 2.6, 0.5), (cx + 2.7, cy - 2.6, 0.5), (cx + 2.7, cy + 2.5, 0.5), (cx - 2.7, cy + 2.5, 0.5),
            (cx - 2.7, cy - 1.2, 5.0), (cx + 2.7, cy - 1.2, 5.0),
            (cx - 1.9, cy - 0.35, 6.2), (cx + 1.9, cy - 0.35, 6.2),
            (cx + 2.7, cy + 0.7, 6.2), (cx - 2.7, cy + 0.7, 6.2)],
           "paint", bevel=0.09)
    # A raised rear deck, so the roof steps instead of running flat.
    b.hull([(cx - 2.3, cy + 0.7, 6.2), (cx + 2.3, cy + 0.7, 6.2), (cx + 2.3, cy + 2.5, 6.2), (cx - 2.3, cy + 2.5, 6.2),
            (cx - 2.1, cy + 0.9, 7.3), (cx + 2.1, cy + 0.9, 7.3), (cx + 2.1, cy + 2.5, 7.3), (cx - 2.1, cy + 2.5, 7.3)],
           "metal", bevel=0.05)
    # Angular corner fins that frame the window.
    for sx in (-1, 1):
        b.hull([(sx * 2.6, cy - 2.5, 0.7), (sx * 3.05, cy - 2.5, 0.7), (sx * 3.05, cy - 2.0, 0.7), (sx * 2.6, cy - 2.0, 0.7),
                (sx * 2.6, cy - 1.2, 5.0), (sx * 3.05, cy - 1.2, 5.0), (sx * 3.05, cy - 0.7, 5.0), (sx * 2.6, cy - 0.7, 5.0)],
               "dark", bevel=0.04)
    # The window: a dark frame sunk in the slope, with the molten face standing proud of it.
    up = Vector((0.0, 0.2971, 0.9549))
    out = Vector((0.0, -0.9549, 0.2971))
    for (w, h, lift, mat) in ((4.1, 3.0, 0.03, "dark"), (3.3, 2.3, 0.09, "screen")):
        c = Vector((cx, cy - 2.04, 2.3)) + out * lift
        o = c - Vector((w / 2, 0, 0)) - up * (h / 2)
        b.quad(o, Vector((w, 0, 0)), up * h, mat)
    b.box((cx, cy - 2.62, 1.3), (4.3, 0.14, 0.22), "visor", bevel=0.0, smooth=False)
    b.box((cx, cy - 1.24, 5.15), (4.3, 0.14, 0.2), "visor", bevel=0.0, smooth=False)
    # A dark vent band above the window, to break the blank slope.
    b.quad(Vector((cx - 2.2, cy - 1.558, 3.85)) + out * 0.03, Vector((4.4, 0, 0)), up * 0.42, "dark")


def conduit(b, a, c, w, h, mat, collars=3):
    """A closed square duct from a to c, with collars around it and a light line along its back."""
    a, c = Vector(a), Vector(c)
    length = (c - a).length
    frame = tr(*a) @ (c - a).normalized().to_track_quat("Y", "Z").to_matrix().to_4x4()
    with b.xf(frame):
        b.box((0, length / 2, 0), (w, length, h), mat, bevel=0.05)
        for i in range(collars):
            b.box((0, length * (i + 0.5) / collars, 0), (w * 1.28, 0.36, h * 1.28), "metal", bevel=0.05)
        b.box((0, length / 2, h / 2 + 0.05), (w * 0.4, length * 0.84, 0.07), "visor", bevel=0.0, smooth=False)


def build(b):
    foundation(b, FOOT, FOOT, depth=4.0, plinth=0.5)

    # -- the separation core: a flared feed mouth, a drum and a braced shaft -------------------------
    poly_prism(b, 4.0, 3.45, 0.5, MOUTH_Z1, "metal", bevel=0.06, cx=CORE_X, cy=CORE_Y)
    for k in range(8):
        blade(b, PH + math.radians(45 * k), 3.95, 3.5, 0.6, 3.0, 0.7, 0.55, 0.4, 0.3, "dark",
              cx=CORE_X, cy=CORE_Y)
    poly_prism(b, 3.95, 3.9, MOUTH_Z1, DRUM_Z1, "paint", bevel=0.08, cx=CORE_X, cy=CORE_Y)
    poly_prism(b, 4.15, 4.05, DRUM_Z1, DRUM_Z1 + 0.35, "metal", bevel=0.04, cx=CORE_X, cy=CORE_Y)
    poly_prism(b, SHAFT_R, SHAFT_R, SHAFT_Z0, SHAFT_Z1, "paint", bevel=0.07, cx=CORE_X, cy=CORE_Y)
    # Eight vertical fins flute the shaft, and four light seams run between them.
    for k in range(8):
        blade(b, PH + math.radians(45 * k), SHAFT_R + 0.06, SHAFT_R + 0.06, 5.3, 9.5, 0.75, 0.6, 0.45, 0.4,
              "metal", bevel=0.04, cx=CORE_X, cy=CORE_Y)
    for deg in (0, 90, 180, 270):
        a = math.radians(deg)
        seam(b, a, SHAFT_R * math.cos(math.pi / 8) + 0.05, SHAFT_R * math.cos(math.pi / 8) + 0.05,
             5.3, 9.4, 0.26, 0.12, "visor", cx=CORE_X, cy=CORE_Y)
    # A collar of light around the mouth.
    poly_prism(b, 3.6, 3.6, 2.6, 2.82, "visor", cx=CORE_X, cy=CORE_Y)
    # The collector cap: a squared drum on a stepped shoulder, not a flared roof.
    poly_prism(b, 3.35, 3.3, SHAFT_Z1, SHAFT_Z1 + 0.3, "metal", bevel=0.05, cx=CORE_X, cy=CORE_Y)
    poly_prism(b, 3.3, 3.3, SHAFT_Z1 + 0.3, SHAFT_Z1 + 0.95, "metal", bevel=0.05, cx=CORE_X, cy=CORE_Y)
    poly_prism(b, 3.36, 3.36, SHAFT_Z1 + 0.5, SHAFT_Z1 + 0.66, "visor", cx=CORE_X, cy=CORE_Y)
    poly_prism(b, 2.75, 2.0, SHAFT_Z1 + 0.95, SHAFT_Z1 + 1.45, "dark", bevel=0.05, cx=CORE_X, cy=CORE_Y)
    poly_prism(b, 1.3, 1.3, SHAFT_Z1 + 1.45, SHAFT_Z1 + 1.75, "visor", cx=CORE_X, cy=CORE_Y)

    # -- the two melter blocks, with service blocks bridging them to the core -------------------------
    melter(b, -MELT_X, MELT_Y)
    melter(b, MELT_X, MELT_Y)
    for sx in (-1, 1):
        b.hull([(sx * 4.0, -1.6, 0.5), (sx * 5.4, -1.6, 0.5), (sx * 5.4, 3.6, 0.5), (sx * 4.0, 3.6, 0.5),
                (sx * 4.0, -1.2, 4.4), (sx * 5.4, -1.2, 4.4), (sx * 5.4, 3.2, 4.4), (sx * 4.0, 3.2, 4.4)],
               "metal", bevel=0.06)
        b.box((sx * 4.7, -1.25, 2.6), (1.2, 0.16, 0.5), "visor", bevel=0.0, smooth=False)
        b.box((sx * 4.7, -1.25, 3.5), (1.2, 0.16, 0.34), "visor", bevel=0.0, smooth=False)

    # -- the charging bunker and the closed conveyor into the core -------------------------------------
    # A squat charging hopper: a wide funnel on a short stem, its mouth lit.
    poly_prism(b, 1.8, 1.55, 0.5, 1.9, "metal", n=6, phase=math.pi / 6, bevel=0.06, cx=HOP_X, cy=HOP_Y)
    poly_prism(b, 2.9, 1.3, 1.7, 4.3, "paint", n=6, phase=math.pi / 6, bevel=0.08, cx=HOP_X, cy=HOP_Y)
    # The mouth is a lit ring around a dark plug, so the funnel reads as open.
    poly_prism(b, 2.25, 2.25, 4.28, 4.34, "visor", n=6, phase=math.pi / 6, cx=HOP_X, cy=HOP_Y)
    poly_prism(b, 2.05, 2.05, 4.34, 4.42, "dark", n=6, phase=math.pi / 6, cx=HOP_X, cy=HOP_Y)
    conduit(b, (HOP_X + 0.5, HOP_Y + 0.7, 1.7), (CORE_X - 2.0, CORE_Y - 2.1, 2.05), 1.15, 0.95, "metal")

    # -- the energy spire -------------------------------------------------------------------------------
    poly_prism(b, 1.7, 1.35, 0.5, 2.3, "metal", n=6, phase=math.pi / 6, bevel=0.05, cx=SPIRE_X, cy=SPIRE_Y)
    poly_prism(b, 1.3, 0.6, 2.3, 12.3, "metal", n=6, phase=math.pi / 6, bevel=0.05, cx=SPIRE_X, cy=SPIRE_Y)
    for z in (3.9, 7.0, 10.1):
        r = 1.3 - 0.7 * (z - 2.3) / 10.0
        poly_prism(b, r + 0.32, r + 0.32, z, z + 0.62, "visor", n=6, phase=math.pi / 6, cx=SPIRE_X, cy=SPIRE_Y)
    poly_prism(b, 0.6, 0.6, 12.3, 12.8, "dark", n=6, phase=math.pi / 6, cx=SPIRE_X, cy=SPIRE_Y)
    poly_prism(b, 0.3, 0.3, 12.8, 13.2, "visor", n=6, phase=math.pi / 6, cx=SPIRE_X, cy=SPIRE_Y)

    # -- the outfeed silo -------------------------------------------------------------------------------
    poly_prism(b, 2.95, 2.6, 0.5, 6.3, "paint", n=6, phase=math.pi / 6, bevel=0.08, cx=SILO_X, cy=SILO_Y)
    poly_prism(b, 2.65, 1.7, 6.3, 7.1, "metal", n=6, phase=math.pi / 6, bevel=0.05, cx=SILO_X, cy=SILO_Y)
    # A tall lit slot down its front and a discharge chute at its foot.
    seam(b, math.radians(270), 2.62, 2.36, 1.4, 5.6, 0.42, 0.16, "visor", cx=SILO_X, cy=SILO_Y)
    conduit(b, (SILO_X, SILO_Y - 2.1, 1.4), (SILO_X, SILO_Y - 5.6, 1.0), 1.3, 1.0, "metal", collars=2)

    # -- yard lights and plinth seams ---------------------------------------------------------------------
    lamp(b, (CORE_X - 2.6, CORE_Y - 2.2, 3.4), 0.2, axis="Y")
    lamp(b, (CORE_X + 2.6, CORE_Y - 2.2, 3.4), 0.2, axis="Y")


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.refinery", b, out_path(DEFAULT_OUT), {"kind": "building", "size": SIZE, "height": HEIGHT},
                  ao_dist=1.6, max_edge=4.0)


run(main)
