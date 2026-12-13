"""主战坦克 (docs/02 §4.3 车辆, docs/05 M2): the main battle tank, 9 m long and 3.6 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/tank.py -- [out.glb]

A wedge-nosed gun platform, not a slab tank: a faceted hull between two angular track belts, a sharp
sensor prow with a visor band, a low gem-shaped turret and a long magnetic railgun with cooling collars
and a lit emitter at the muzzle. Energy seams run the length of the flanks, battery pods sit over the
belts, and the engine block at the back pushes on two nozzles. The team paint goes on the deck and
turret; the running gear is dark. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene  # noqa: E402
from lib.parts import export_static  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/tank.glb")
SEED = 2203
RADIUS = 4.5
HEIGHT = 3.6


def rail(b, a, c, r=0.075, collars=3, lit=0.40):
    """A magnetic rail: a thin barrel with dark cooling collars and a glowing emitter at the muzzle."""
    a, c = Vector(a), Vector(c)
    u = (c - a).normalized()
    b.tube([a, c - u * lit], r, "metal", seg=12)
    for i in range(collars):
        p = a + u * ((c - a).length * (0.26 + 0.44 * i / max(1, collars - 1)))
        b.tube([p - u * 0.06, p + u * 0.06], r * 1.85, "dark", seg=12)
    b.tube([c - u * lit, c], r * 1.25, "glow", seg=12)
    b.tube([c - u * lit * 0.62, c - u * lit * 0.22], r * 0.55, "lamp", seg=8)


def belt(b, x, length, height, width, wheels=4):
    """One angular track belt: a clipped slab, road wheels and a glowing drive sprocket."""
    hw = width / 2
    y0, y1 = -length / 2, length / 2
    z0, z1 = 0.0, height
    c0, yc = 0.26, 0.34
    prof = [(y0, z0), (y0 + yc, z0), (y1 - yc, z0), (y1, z0 + c0), (y1, z1 - c0),
            (y1 - c0, z1), (y0 + yc, z1), (y0, z1 - c0)]
    pts = [(x + sx * hw, yy, zz) for sx in (-1, 1) for (yy, zz) in prof]
    b.hull(pts, "dark", bevel=0.05)
    for i in range(wheels):
        yy = y0 + 0.95 + (length - 1.9) * i / max(1, wheels - 1)
        b.cylinder((x + hw * 0.99, yy, z0 + height * 0.40), height * 0.30, 0.12, "metal", axis="X", seg=12)
        b.cylinder((x + hw * 1.06, yy, z0 + height * 0.40), height * 0.13, 0.10, "dark", axis="X", seg=8)
    b.cylinder((x + hw * 0.99, y1 - 0.52, z0 + height * 0.44), height * 0.37, 0.14, "metal", axis="X", seg=12)
    b.cylinder((x + hw * 1.08, y1 - 0.52, z0 + height * 0.44), height * 0.15, 0.10, "glow", axis="X", seg=8)


def frame(b):
    """The dark frame between the belts, raked forward under the prow."""
    b.hull([(-1.16, -3.20, 0.42), (1.16, -3.20, 0.42), (1.16, 3.30, 0.42), (-1.16, 3.30, 0.42),
            (-1.22, -2.70, 1.54), (1.22, -2.70, 1.54), (1.22, 3.30, 1.54), (-1.22, 3.30, 1.54)],
           "dark", bevel=0.05)


def deck(b):
    """The painted deck: a slab that steps in toward the top and rakes at the front."""
    b.hull([(-1.58, -2.34, 1.48), (1.58, -2.34, 1.48), (1.58, 3.34, 1.48), (-1.58, 3.34, 1.48),
            (-1.34, -1.98, 2.06), (1.34, -1.98, 2.06), (1.34, 3.28, 2.06), (-1.34, 3.28, 2.06)],
           "paint", bevel=0.06)


def prow(b):
    """The sensor prow: a sharp wedge with a visor band and two lamp pods on the shoulders."""
    b.hull([(-0.95, -1.98, 1.48), (0.95, -1.98, 1.48), (-0.95, -1.98, 2.06), (0.95, -1.98, 2.06),
            (-0.36, -3.56, 1.56), (0.36, -3.56, 1.56), (-0.36, -3.56, 1.86), (0.36, -3.56, 1.86)],
           "paint", bevel=0.05)
    b.box((0, -3.585, 1.71), (0.50, 0.05, 0.10), "visor", bevel=0.0, smooth=False)
    b.box((0, -3.57, 1.86), (0.72, 0.06, 0.06), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.cylinder((s * 1.14, -2.30, 1.72), 0.14, 0.16, "metal", axis="Y", seg=12)
        b.cylinder((s * 1.14, -2.40, 1.72), 0.10, 0.06, "lamp", axis="Y", seg=12)


def sponsons(b):
    """Battery pods over the belts, each with an energy seam and an exposed core."""
    for s in (-1, 1):
        b.hull([(s * 1.08, -1.95, 1.26), (s * 1.94, -1.95, 1.26), (s * 1.94, 1.95, 1.26), (s * 1.08, 1.95, 1.26),
                (s * 1.16, -1.72, 2.02), (s * 1.86, -1.72, 2.02), (s * 1.86, 1.72, 2.02), (s * 1.16, 1.72, 2.02)],
               "paint", bevel=0.05)
        b.box((s * 1.945, 0.10, 1.74), (0.05, 2.60, 0.05), "glow", bevel=0.0, smooth=False)
        b.box((s * 1.90, 0.10, 1.62), (0.08, 3.30, 0.06), "metal", bevel=0.0, smooth=False)
        # The exposed power core, a plug on the flank of the pod.
        b.cylinder((s * 1.93, 1.30, 1.70), 0.17, 0.08, "dark", axis="X", seg=12)
        b.cylinder((s * 1.98, 1.30, 1.70), 0.12, 0.06, "glow", axis="X", seg=12)


def turret(b):
    """The gem-shaped turret, its energy halo and the railgun on the front.

    The turret turns on its ring and the rail recoils into it (docs/04 §11): both are moving parts.
    """
    # The energy halo: a rim of light around the turret ring, not a slab of it. It stays on the hull.
    for dx, dy, sx, sy in ((0, -1.86, 2.94, 0.07), (0, 1.86, 2.94, 0.07),
                           (-1.44, 0.0, 0.07, 3.72), (1.44, 0.0, 0.07, 3.72)):
        b.box((dx, 0.32 + dy, 2.09), (sx, sy, 0.05), "glow", bevel=0.0, smooth=False)
    with b.part("turret", (0, 0.30, 2.04), extras={"part": 1}):
        turret_body(b)
    with b.part("rail", (0, -1.28, 2.45), parent="turret", extras={"part": 2, "slide": 0.5}):
        # The mantlet drum and the rail.
        b.cylinder((0, -1.28, 2.45), 0.40, 0.66, "dark", axis="Y", seg=16)
        b.cylinder((0, -1.56, 2.45), 0.30, 0.14, "metal", axis="Y", seg=16)
        rail(b, (0, -1.50, 2.45), (0, -4.95, 2.52))


def turret_body(b):
    """The turret itself and the sensors on its roof."""
    b.hull([(-1.30, -1.45, 2.04), (1.30, -1.45, 2.04), (1.30, 2.00, 2.04), (-1.30, 2.00, 2.04),
            (-1.00, -1.05, 2.86), (1.00, -1.05, 2.86), (1.00, 1.72, 2.86), (-1.00, 1.72, 2.86)],
           "paint", bevel=0.06)
    for s in (-1, 1):
        b.box((s * 1.02, 0.30, 2.48), (0.05, 1.90, 0.07), "glow", bevel=0.0, smooth=False)
    # The commander's sensor pod on the roof.
    b.hull([(0.24, 0.18, 2.84), (0.94, 0.18, 2.84), (0.24, 0.92, 2.84), (0.94, 0.92, 2.84),
            (0.30, 0.24, 3.16), (0.88, 0.24, 3.16), (0.30, 0.86, 3.16), (0.88, 0.86, 3.16)],
           "dark", bevel=0.04)
    b.box((0.59, 0.16, 3.02), (0.44, 0.05, 0.09), "visor", bevel=0.0, smooth=False)
    # The sensor array on a mast behind the pod.
    b.tube([(0.72, 1.32, 2.86), (0.62, 1.26, 3.52)], 0.06, "metal", seg=8)
    b.cylinder((0.61, 1.25, 3.58), 0.10, 0.14, "glow", axis="Z", seg=10)
    b.box((0.61, 1.18, 3.22), (0.06, 0.42, 0.34), "metal", bevel=0.0, smooth=False)


def engine(b):
    """The engine block at the back: radiator fins and two thrust nozzles."""
    b.hull([(-1.30, 2.06, 1.46), (1.30, 2.06, 1.46), (1.30, 3.72, 1.46), (-1.30, 3.72, 1.46),
            (-1.22, 2.28, 2.30), (1.22, 2.28, 2.30), (1.22, 3.66, 2.30), (-1.22, 3.66, 2.30)],
           "dark", bevel=0.05)
    for i in range(6):
        b.box((-0.85 + i * 0.34, 2.95, 2.40), (0.06, 1.10, 0.20), "metal", bevel=0.0, smooth=False)
    b.box((0, 3.70, 2.08), (0.90, 0.05, 0.10), "screen", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.nozzle((s * 0.85, 3.58, 1.78), 0.24, 0.40, 0.46, "dark", inner="thrust", axis="Y", seg=14)
        b.box((s * 0.85, 3.50, 2.14), (0.50, 0.10, 0.06), "metal", bevel=0.0, smooth=False)


def build(b):
    for s in (-1, 1):
        belt(b, s * 1.55, 7.6, 1.25, 0.85, wheels=4)
    frame(b)
    deck(b)
    prow(b)
    sponsons(b)
    turret(b)
    engine(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.tank", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=0.9, max_edge=1.6)


run(main)
