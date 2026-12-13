"""地热电站 (docs/02 §4.2 能源): the geothermal plant, two cells square and 12 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/power.py -- [out.glb]

A thermal core: the bore is tapped by a caged plasma pillar standing on a stepped octagonal deck. Finned
constraint collars clamp the pillar, radiator blades fan out around it, and a stepped collector cap
carries the lamp and the antennae. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, frustum, kerb, pipe  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/buildings/power.glb")
SEED = 2102
SIZE = 2
HEIGHT = 12.0
FOOT = 14.4


def posts(b, r, z0, z1, n, mat, dr=0.2, dt=0.34, phase=0.0):
    """n vertical struts on a circle of radius r, each one thin in the radial direction."""
    for k in range(n):
        a = phase + 2 * math.pi * k / n
        b.box((r * math.cos(a), r * math.sin(a), (z0 + z1) / 2), (dr, dt, z1 - z0), mat,
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))


def collar(b, z, r_in, r_out, mat, seg=16, depth=0.24):
    """A horizontal band around the core, opening upward."""
    with b.xf(tr(0, 0, z) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def finned_collar(b, z, r_in, r_out, n=8):
    """A collar with radial cooling fins hanging off it."""
    collar(b, z, r_in, r_out, "metal")
    for k in range(n):
        a = 2 * math.pi * k / n
        b.box((r_out * math.cos(a), r_out * math.sin(a), z + 0.12), (0.55, 0.14, 0.5), "metal",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))


def blade(b, a, r0, z0, w, h, tilt=-22.0, face="solar"):
    """A radiator blade standing on the deck: a frame with a panel on the outward face."""
    with b.xf(tr(r0 * math.cos(a), r0 * math.sin(a), z0) @ rot("Z", math.degrees(a) - 90) @ rot("X", tilt)):
        b.box((0, 0, h / 2), (w, 0.18, h), "metal", bevel=0.0, smooth=False)
        b.box((0, 0.12, h / 2), (w - 0.34, 0.06, h - 0.3), face, bevel=0.0, smooth=False)
        b.box((0, 0.13, 0.12), (w - 0.24, 0.09, 0.12), "visor", bevel=0.0, smooth=False)


def build(b):
    foundation(b, FOOT, FOOT, depth=4.0, plinth=0.5)

    # -- the stepped octagonal deck --------------------------------------------------------------------
    b.cylinder((0, 0, 1.0), 5.6, 1.0, "paint", axis="Z", seg=8, bevel=0.08)
    b.cylinder((0, 0, 1.62), 5.72, 0.24, "dark", axis="Z", seg=8)
    b.cylinder((0, 0, 2.05), 4.7, 0.62, "paint", axis="Z", seg=8, bevel=0.06)
    b.cylinder((0, 0, 2.46), 4.84, 0.2, "metal", axis="Z", seg=8)
    for k in range(8):
        a = math.radians(22.5 + 45 * k)
        b.box((3.2 * math.cos(a), 3.2 * math.sin(a), 2.58), (1.6, 0.16, 0.04), "visor",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
        b.box((5.63 * math.cos(a), 5.63 * math.sin(a), 1.05), (0.18, 1.5, 0.6), "visor",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))

    # -- the core: a plasma pillar in a cage -----------------------------------------------------------
    b.cylinder((0, 0, 5.9), 1.05, 7.0, "lamp", axis="Z", seg=16)
    posts(b, 1.56, 2.4, 9.4, 8, "metal", dr=0.2, dt=0.34, phase=math.radians(22.5))
    finned_collar(b, 3.25, 1.32, 2.06)
    finned_collar(b, 6.5, 1.32, 2.06)
    finned_collar(b, 8.62, 1.32, 2.0)
    # The painted mid collar: eight pillars with gaps between them, so the team band crosses the core.
    posts(b, 1.92, 3.9, 5.85, 8, "paint", dr=0.3, dt=0.5)
    # The bore throat the pillar rises out of.
    b.cylinder((0, 0, 2.86), 2.05, 0.72, "dark", axis="Z", seg=8, bevel=0.04)
    collar(b, 3.2, 1.58, 2.16, "visor", depth=0.14)

    # -- the collector cap: two steps narrowing to the lamp and the antennae ----------------------------
    frustum(b, (0, 0, 9.7), 2.42, 1.72, 0.62, "metal", axis="Z", seg=16)
    collar(b, 10.0, 1.6, 1.86, "visor", depth=0.16)
    frustum(b, (0, 0, 10.34), 1.68, 1.14, 0.52, "dark", axis="Z", seg=16)
    b.cylinder((0, 0, 10.68), 1.32, 0.16, "metal", axis="Z", seg=16)
    b.cylinder((0, 0, 10.9), 0.4, 0.28, "dark", axis="Z", seg=10)
    b.ball((0, 0, 11.2), 0.4, "lamp", n=20)
    for a in (30, 150, 270):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        b.tube([(1.9 * ca, 1.9 * sa, 10.6), (1.9 * ca, 1.9 * sa, 11.55)], 0.07, "metal", seg=6)
        b.cylinder((1.9 * ca, 1.9 * sa, 11.78), 0.17, 0.3, "glow", axis="Z", seg=8)

    # -- radiator blades around the core ---------------------------------------------------------------
    for a in (45, 135, 225, 315):
        blade(b, math.radians(a), 3.5, 2.5, 2.8, 3.2)

    # -- buttresses from the deck rim up to the core throat ---------------------------------------------
    for a in (0, 90, 180, 270):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        with b.xf(tr(3.4 * ca, 3.4 * sa, 2.35) @ rot("Z", math.degrees(a) - 90) @ rot("X", -24.6)):
            b.box((0, 0, 0), (1.7, 2.7, 0.26), "metal", bevel=0.0, smooth=False)
            b.box((0, 0.6, 0.22), (1.3, 1.4, 0.12), "dark", bevel=0.0, smooth=False)

    # -- console blisters on the deck -----------------------------------------------------------------
    for sx in (-1, 1):
        with b.xf(rot("Z", 0 if sx > 0 else 180)):
            b.box((4.25, 0, 3.42), (2.0, 2.8, 1.8), "paint", bevel=0.06)
            b.box((4.25, 0, 4.4), (2.1, 2.9, 0.16), "metal", bevel=0.0, smooth=False)
            b.box((5.3, 0, 3.62), (0.08, 2.1, 1.15), "dark", bevel=0.0, smooth=False)
            b.box((5.35, 0, 3.62), (0.06, 1.85, 0.95), "screen", bevel=0.0, smooth=False)
            b.box((5.3, 0, 4.62), (0.1, 2.3, 0.1), "visor", bevel=0.0, smooth=False)

    # -- energy conduits running down to the plinth ----------------------------------------------------
    for k in range(4):
        a = math.radians(45 + 90 * k)
        ca, sa = math.cos(a), math.sin(a)
        pipe(b, [(1.4 * ca, 1.4 * sa, 2.6), (2.4 * ca, 2.4 * sa, 2.2), (5.35 * ca, 5.35 * sa, 1.95),
                 (5.85 * ca, 5.85 * sa, 1.1), (5.85 * ca, 5.85 * sa, 0.65)], 0.13, "metal")
        b.box((5.85 * ca, 5.85 * sa, 0.72), (0.6, 0.6, 0.3), "dark", bevel=0.0, smooth=False)
        b.box((5.85 * ca, 5.85 * sa, 0.9), (0.34, 0.34, 0.06), "glow", bevel=0.0, smooth=False)

    # -- heat seams in the plinth ------------------------------------------------------------------------
    for k in range(4):
        a = math.radians(22.5 + 90 * k)
        b.box((6.4 * math.cos(a), 6.4 * math.sin(a), 0.53), (1.5, 0.22, 0.05), "glow",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.power", b, out_path(DEFAULT_OUT), {"kind": "building", "size": SIZE, "height": HEIGHT},
                  ao_dist=1.6, max_edge=4.0)


run(main)
