"""侦察无人机 (docs/05 M3 单位): the recon drone, 1.2 m tall and 3.6 m across the rotors.

Run: Blender -b --factory-startup -P tools/blender/units/drone.py -- [out.glb]

An unmanned eye that flies: a flat octagonal hull slung between four ducted rotors on X-arms, with the
rotor rings standing proud of the body so the machine reads as a fan and not as a lump. Under the nose
hangs a gimballed sensor ball in a ring and a stubby cannon, so it can look and shoot at the same time.
Two skids under the hull let it settle on the ice between sorties. The machine is all flat plate and
small parts: nothing on it is thicker than a hand.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin
sits on the ground under the centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/drone.glb")
SEED = 3503
RADIUS = 2.0
HEIGHT = 1.2

HULL_Z = (0.50, 0.80)
ARM = (1.00, 1.00)


def octagon(hx, yf, yb, z):
    """The eight points of the flattened octagon the hull is cut from."""
    return [(hx, yf, z), (hx * 0.62, yf - 0.22, z), (-hx * 0.62, yf - 0.22, z), (-hx, yf, z),
            (-hx, yb, z), (-hx * 0.62, yb + 0.18, z), (hx * 0.62, yb + 0.18, z), (hx, yb, z)]


def hull(b):
    """The body: a flat octagonal shell, wider than it is deep, with a raised deck on top."""
    b.hull(octagon(0.52, -0.32, 0.32, HULL_Z[0]) + octagon(0.46, -0.26, 0.28, HULL_Z[1]), "paint", bevel=0.03)
    # The belly is a separate darker plate, so the underside does not read as the top.
    b.hull(octagon(0.50, -0.30, 0.30, 0.52) + octagon(0.46, -0.28, 0.28, 0.46), "paint2", bevel=0.0)
    # The deck: a hatch, a spine and two antenna stubs.
    b.hull(octagon(0.26, -0.16, 0.16, 0.82) + octagon(0.22, -0.12, 0.14, 0.90), "paint2", bevel=0.02)
    # A low fairing over the hatch, so the machine is not a flat plate from the side.
    b.hull(octagon(0.16, -0.10, 0.12, 0.88) + octagon(0.13, -0.08, 0.10, 0.98), "paint", bevel=0.02)
    b.box((0, 0.06, 0.99), (0.09, 0.34, 0.04), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.cylinder((s * 0.26, 0.30, 0.86), 0.035, 0.12, "metal", axis="Z", seg=6)
    # A vertical whip aerial with a marker lamp on it: the only amber on the machine.
    b.tube([(0.30, 0.36, 0.86), (0.32, 0.38, 1.06), (0.31, 0.36, 1.12)], 0.016, "metal", seg=4)
    b.cylinder((0.31, 0.36, 1.14), 0.03, 0.06, "glow", axis="Z", seg=6)
    # Panel seams on the deck, so the flat top is broken into plates.
    for s in (-1, 1):
        b.box((s * 0.34, -0.06, 0.81), (0.04, 0.44, 0.03), "dark", bevel=0.0, smooth=False)
        b.box((s * 0.50, -0.02, 0.63), (0.05, 0.46, 0.20), "dark", bevel=0.0, smooth=False)
    b.box((0, -0.34, 0.81), (0.34, 0.05, 0.03), "dark", bevel=0.0, smooth=False)


def arm(b, sx, sy):
    """One rotor arm: a flat strut out of the hull corner to the motor pod."""
    a = Vector((sx * 0.38, sy * 0.34, 0.66))
    c = Vector((sx * ARM[0], sy * ARM[1], 0.72))
    d = c - a
    u = Vector((-d.y, d.x, 0.0)).normalized()
    w = Vector((0, 0, 1))
    pts = []
    for (o, hw, hh) in ((a, 0.14, 0.07), (c, 0.11, 0.06)):
        for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            pts.append(tuple(o + u * (su * hw) + w * (sv * hh)))
    b.hull(pts, "dark", bevel=0.02)
    # The arm is plated over, so it is not one bare strut.
    b.box((sx * 0.66, sy * 0.60, 0.71), (0.38, 0.38, 0.04), "paint2", bevel=0.0, smooth=False)


def rotor(b, sx, sy):
    """One ducted rotor: a ring, a motor pod, a hub and three blades."""
    x, y = sx * ARM[0], sy * ARM[1]
    # The duct stands above the arm so it is the highest thing on the machine.
    with b.xf(tr(x, y, 0.72) @ rot("X", 90)):
        b.ring((0, 0, 0), 0.25, 0.38, 0.18, "paint", seg=12)
    with b.xf(tr(x, y, 0.90) @ rot("X", 90)):
        b.ring((0, 0, 0), 0.26, 0.40, 0.05, "dark", seg=12)
    # The motor pod hangs under the duct and the hub sits in the middle of the fan.
    b.cylinder((x, y, 0.64), 0.12, 0.18, "dark", axis="Z", seg=8)
    b.cylinder((x, y, 0.81), 0.08, 0.14, "metal", axis="Z", seg=8)
    for k in range(3):
        with b.xf(tr(x, y, 0.83) @ rot("Z", k * 120.0)):
            b.box((0.14, 0, 0), (0.24, 0.05, 0.02), "metal", bevel=0.0, smooth=False)


def skids(b):
    """Two landing skids under the hull, so the machine can settle on the ice."""
    for s in (-1, 1):
        x = s * 0.40
        b.box((x, -0.06, 0.05), (0.09, 0.86, 0.10), "dark", bevel=0.02, seg=1)
        b.box((x, -0.44, 0.07), (0.11, 0.14, 0.08), "metal", bevel=0.0, smooth=False)
        for yy in (-0.28, 0.20):
            b.tube([(x, yy, 0.08), (x, yy * 0.86, 0.52)], 0.035, "metal", seg=5)


def sensor(b):
    """The belly sensor: a glass ball in a ring under the nose, and a small cannon beside it."""
    b.ball((0.0, -0.40, 0.46), (0.17, 0.17, 0.15), "glass", n=14)
    b.ring((0.0, -0.56, 0.46), 0.13, 0.19, 0.07, "dark", seg=12)
    b.cylinder((0.0, -0.40, 0.60), 0.07, 0.14, "metal", axis="Z", seg=8)
    # The little cannon under the chin.
    b.box((0.0, -0.52, 0.40), (0.16, 0.34, 0.16), "paint2", bevel=0.02, seg=1)
    b.tube([(0.0, -0.66, 0.40), (0.0, -0.90, 0.38)], 0.035, "metal", seg=8)
    b.cylinder((0.0, -0.93, 0.38), 0.05, 0.08, "dark", axis="Y", seg=8)
    b.disc((0.0, -0.97, 0.38), 0.032, "visor", seg=8)
    # A pair of landing lamps on the nose.
    for s in (-1, 1):
        b.cylinder((s * 0.20, -0.34, 0.56), 0.045, 0.08, "metal", axis="Y", seg=8)
        b.cylinder((s * 0.20, -0.38, 0.56), 0.032, 0.04, "lamp", axis="Y", seg=8)


def build(b):
    hull(b)
    for sx in (-1, 1):
        for sy in (-1, 1):
            arm(b, sx, sy)
            rotor(b, sx, sy)
    skids(b)
    sensor(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.drone", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=0.5, max_edge=0.8)


run(main)
