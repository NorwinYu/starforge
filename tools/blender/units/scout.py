"""侦察车 (docs/05 M2): the scout car, six wheels, about 6 m long and 3 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/scout.py -- [out.glb]

A fast recce rig of the ice: a faceted wedge hull on six hub drives, a bubble canopy with a visor band,
twin short magnetic rails on the prow and a tall sensor mast carrying a dish at the back. The engine
block at the rear pushes on two nozzles. The nose points toward -Y.
SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene  # noqa: E402
from lib.parts import dish, export_static  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/units/scout.glb")
SEED = 2209
RADIUS = 3.1
HEIGHT = 3.0

AXLES = (-1.85, 0.05, 1.95)
TRACK = 1.15


def rail(b, a, c, r=0.06, collars=2, lit=0.26):
    """A short magnetic rail: a thin barrel with a dark collar and a glowing muzzle."""
    a, c = Vector(a), Vector(c)
    u = (c - a).normalized()
    b.tube([a, c - u * lit], r, "metal", seg=10)
    p = a + u * ((c - a).length * 0.55)
    b.tube([p - u * 0.05, p + u * 0.05], r * 1.9, "dark", seg=10)
    b.tube([c - u * lit, c], r * 1.3, "glow", seg=10)


def hub(b, c, r, side):
    """One hub drive: a fat dark wheel, a metal ring and a glowing centre."""
    x, y, z = c
    b.cylinder(c, r, 0.34, "dark", axis="X", seg=14)
    b.cylinder((x + side * 0.19, y, z), r * 0.66, 0.06, "metal", axis="X", seg=12)
    b.cylinder((x + side * 0.23, y, z), r * 0.30, 0.05, "glow", axis="X", seg=10)


def running(b):
    """Six hub drives on three axles, and the spine between them."""
    for s in (-1, 1):
        for y in AXLES:
            hub(b, (s * TRACK, y, 0.46), 0.46, s)
        b.box((s * TRACK, 0.05, 0.46), (0.16, 4.2, 0.16), "dark", bevel=0.0, smooth=False)
    # The belly plate: a dark keel that closes the underside of the hull.
    b.hull([(-0.86, -1.95, 0.62), (0.86, -1.95, 0.62), (0.86, 2.30, 0.62), (-0.86, 2.30, 0.62),
            (-0.70, -1.40, 0.80), (0.70, -1.40, 0.80), (0.70, 2.20, 0.80), (-0.70, 2.20, 0.80)],
           "dark", bevel=0.04)


def hull(b):
    """The body: a wedge that narrows to the prow, with a strake along each flank."""
    b.hull([(-0.92, -2.10, 0.70), (0.92, -2.10, 0.70), (0.92, 2.40, 0.70), (-0.92, 2.40, 0.70),
            (-0.70, -1.50, 1.34), (0.70, -1.50, 1.34), (0.70, 2.20, 1.34), (-0.70, 2.20, 1.34)],
           "paint", bevel=0.05)
    for s in (-1, 1):
        b.box((s * 0.93, 0.25, 1.02), (0.05, 3.00, 0.08), "glow", bevel=0.0, smooth=False)
        b.box((s * 0.90, 0.25, 0.90), (0.08, 3.20, 0.07), "metal", bevel=0.0, smooth=False)
        # A strake over each wheel arch.
        for y in AXLES:
            b.hull([(s * 0.80, y - 0.72, 0.66), (s * 1.22, y - 0.62, 0.66), (s * 1.22, y + 0.62, 0.66),
                    (s * 0.80, y + 0.72, 0.66), (s * 0.84, y - 0.58, 1.12), (s * 1.16, y - 0.50, 1.12),
                    (s * 1.16, y + 0.50, 1.12), (s * 0.84, y + 0.58, 1.12)], "paint", bevel=0.04)


def prow(b):
    """The pointed nose, its sensor band and the twin rails."""
    b.hull([(-0.62, -1.45, 0.72), (0.62, -1.45, 0.72), (0.62, -1.45, 1.30), (-0.62, -1.45, 1.30),
            (-0.26, -2.95, 0.90), (0.26, -2.95, 0.90), (0.26, -2.95, 1.10), (-0.26, -2.95, 1.10)],
           "paint", bevel=0.04)
    b.box((0, -2.97, 1.00), (0.40, 0.05, 0.09), "visor", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 0.58, -1.60, 1.30), (0.24, 0.70, 0.20), "dark", bevel=0.0, smooth=False)
        rail(b, (s * 0.58, -1.85, 1.34), (s * 0.58, -3.05, 1.42))
    b.box((0, -2.60, 1.24), (0.70, 0.06, 0.06), "metal", bevel=0.0, smooth=False)


def canopy(b):
    """The bubble canopy over the crew, with a visor band and a spine fin."""
    b.ball((0, 0.08, 1.52), (0.50, 0.74, 0.38), "glass", n=20)
    b.box((0, -0.42, 1.50), (0.74, 0.10, 0.17), "visor", bevel=0.0, smooth=False)
    b.hull([(-0.09, -0.24, 1.88), (0.09, -0.24, 1.88), (0.09, 0.56, 1.88), (-0.09, 0.56, 1.88),
            (-0.05, -0.16, 1.98), (0.05, -0.16, 1.98), (0.05, 0.48, 1.98), (-0.05, 0.48, 1.98)],
           "paint", bevel=0.0)
    for s in (-1, 1):
        b.box((s * 0.45, 0.16, 1.55), (0.05, 0.76, 0.13), "visor", bevel=0.0, smooth=False)
        b.box((s * 0.50, 0.16, 1.68), (0.05, 0.76, 0.05), "metal", bevel=0.0, smooth=False)


def engine(b):
    """The engine block at the back, with radiator fins and two nozzles."""
    b.hull([(-0.78, 1.72, 1.00), (0.78, 1.72, 1.00), (0.78, 2.50, 1.00), (-0.78, 2.50, 1.00),
            (-0.66, 1.86, 1.58), (0.66, 1.86, 1.58), (0.66, 2.44, 1.58), (-0.66, 2.44, 1.58)],
           "dark", bevel=0.05)
    for i in range(5):
        b.box((-0.50 + i * 0.25, 2.18, 1.66), (0.05, 0.50, 0.16), "metal", bevel=0.0, smooth=False)
    b.box((0, 2.52, 1.30), (0.62, 0.05, 0.09), "screen", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.nozzle((s * 0.42, 2.42, 1.06), 0.14, 0.24, 0.34, "dark", inner="thrust", axis="Y", seg=12)


def mast(b):
    """The sensor mast at the back, carrying a dish and a beacon."""
    b.tube([(0.52, 1.42, 1.30), (0.52, 1.42, 2.34)], 0.06, "metal", seg=8)
    b.box((0.52, 1.42, 1.46), (0.20, 0.20, 0.22), "dark", bevel=0.0, smooth=False)
    dish(b, (0.52, 1.42, 2.38), 0.32, tilt=25, yaw=-40)
    b.cylinder((0.52, 1.42, 2.60), 0.07, 0.12, "glow", axis="Z", seg=8)
    b.tube([(-0.66, 2.05, 1.28), (-0.66, 2.05, 2.10)], 0.03, "metal", seg=6)
    b.cylinder((-0.66, 2.05, 2.14), 0.05, 0.10, "lamp", axis="Z", seg=6)


def build(b):
    running(b)
    hull(b)
    prow(b)
    canopy(b)
    engine(b)
    mast(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.scout", b, out_path(DEFAULT_OUT),
                  {"kind": "unit", "radius": RADIUS, "height": HEIGHT}, ao_dist=0.9, max_edge=1.6)


run(main)
