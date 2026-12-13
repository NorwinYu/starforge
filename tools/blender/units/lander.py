"""登陆舰 (docs/05 M2 第一批单位): the troop lander, 22 m long, 10 m across and 8 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/lander.py -- [out.glb]

A square transport rather than a warship: a boxy troop hold with its tail door folded down into a ramp at
the stern, so the lit interior shows the way the hold fills up. Four ducted lift fans on short swept wings
hold the hull off the ice, the cockpit with its visor band sits at the bow, and a belly gun covers the
ground under the ramp. The team paint goes on the hull and the fans; the undercarriage and the machinery
are dark.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin sits
at the lowest point of the model, under its centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/lander.glb")
SEED = 2212
RADIUS = 8.0
HEIGHT = 8.0

# The hold: a box from the cockpit bulkhead to the tail opening.
HOLD_X = 2.30
HOLD_Y0 = -4.60
HOLD_Y1 = 8.60
FLOOR_Z = 1.78
ROOF_Z = 5.40

# The four lift fans: the duct centres and their radii.
FAN_X = 4.10
FAN_R = 0.88
FAN_RI = 0.64
FAN_H = 0.95
FANS = ((FAN_X, -7.60), (FAN_X, 7.20))


def disc_down(b, c, r, mat, seg=12):
    """A flat disc facing down."""
    with b.xf(tr(*c) @ rot("X", 90)):
        b.disc((0, 0, 0), r, mat, seg=seg)


def hold(b):
    """The troop hold: a boxy shell of armour plates, open at the stern, with a lit interior.

    The shell is built from plates rather than one long box, so the seams between them read as panel
    lines and the bake keeps a vertex on every large face.
    """
    seg = 5
    span = (HOLD_Y1 - HOLD_Y0) / seg
    low_c, low_h = 2.39, 1.22
    up_c, up_h = 4.20, 2.40
    for i in range(seg):
        yc = HOLD_Y0 + span * (i + 0.5)
        for s in (-1, 1):
            # The floor and the roof, in two plates across.
            b.box((s * HOLD_X / 2, yc, 1.69), (HOLD_X, span, 0.18), "dark", bevel=0.0, smooth=False)
            b.box((s * HOLD_X / 2, yc, 5.51), (HOLD_X, span, 0.22), "paint", bevel=0.0, smooth=False)
            # The flank in two rows: graphite blue below the waist, team paint above it.
            b.box((s * (HOLD_X - 0.10), yc, low_c), (0.20, span, low_h), "paint2", bevel=0.0, smooth=False)
            b.box((s * (HOLD_X - 0.10), yc, up_c), (0.20, span, up_h), "paint", bevel=0.0, smooth=False)
    # The bulkhead that closes the hold at the front.
    for s in (-1, 1):
        b.box((s * HOLD_X / 2, -4.50, low_c), (HOLD_X, 0.20, low_h), "paint2", bevel=0.0, smooth=False)
        b.box((s * HOLD_X / 2, -4.50, up_c), (HOLD_X, 0.20, up_h), "paint", bevel=0.0, smooth=False)
    # The tail frame: two pillars, a lintel and a sill, with the opening between them.
    for s in (-1, 1):
        b.box((s * 2.00, 8.50, low_c), (0.60, 0.20, low_h), "paint2", bevel=0.0, smooth=False)
        b.box((s * 2.00, 8.50, up_c), (0.60, 0.20, up_h), "paint", bevel=0.0, smooth=False)
        b.box((s * 0.85, 8.50, 5.20), (1.70, 0.20, 0.40), "paint", bevel=0.0, smooth=False)
    b.box((0, 8.50, 1.69), (3.40, 0.20, 0.18), "metal", bevel=0.0, smooth=False)
    # Ribs on the upper flank, a strake along the waist and a warning panel by the ramp.
    for s in (-1, 1):
        for y in (-3.2, -0.2, 2.8, 5.8):
            b.box((s * (HOLD_X + 0.06), y, up_c), (0.12, 0.34, up_h), "paint2", bevel=0.0, smooth=False)
        for i in range(seg):
            yc = HOLD_Y0 + span * (i + 0.5)
            b.box((s * (HOLD_X + 0.05), yc, 3.05), (0.10, span * 0.9, 0.26), "paint2", bevel=0.0, smooth=False)
        b.box((s * (HOLD_X + 0.07), 7.30, 3.90), (0.08, 1.30, 1.00), "hazard", bevel=0.0, smooth=False)
    # The lit interior: strips on the ceiling, screens on the walls, a lit edge around the opening.
    for s in (-1, 1):
        for i in range(2):
            yc = HOLD_Y0 + span * (1.0 + 2.0 * i)
            b.box((s * 0.95, yc, ROOF_Z - 0.06), (0.24, span * 1.9, 0.10), "lamp", bevel=0.0, smooth=False)
        for y in (-1.0, 3.4):
            b.box((s * (HOLD_X - 0.24), y, 3.30), (0.06, 1.70, 1.10), "screen", bevel=0.0, smooth=False)
        b.box((s * 1.62, 8.36, 3.70), (0.10, 0.06, 3.20), "lamp", bevel=0.0, smooth=False)
    b.box((0, 8.36, 5.24), (3.20, 0.06, 0.10), "lamp", bevel=0.0, smooth=False)
    # A lit panel on the far bulkhead and a walkway down the floor, so the hold reads deep.
    b.box((0, -4.30, 3.60), (2.20, 0.06, 1.00), "lamp", bevel=0.0, smooth=False)
    for i in range(2):
        b.box((0, 3.00 + i * 3.00, 1.81), (0.90, 2.90, 0.06), "metal", bevel=0.0, smooth=False)
    # Crates and pallets stacked near the ramp.
    b.box((-1.25, 7.30, 2.28), (1.00, 1.10, 1.00), "paint2", bevel=0.03, seg=1)
    b.box((1.30, 6.90, 2.20), (0.90, 0.90, 0.84), "cloth", bevel=0.03, seg=1)
    b.box((0.10, 7.80, 2.14), (1.40, 0.80, 0.72), "metal", bevel=0.03, seg=1)


def cockpit(b):
    """The cockpit at the bow: a raked nose with a visor band and side glass."""
    b.hull([(-1.95, -11.00, 2.30), (1.95, -11.00, 2.30), (1.95, -4.60, 2.30), (-1.95, -4.60, 2.30),
            (-1.70, -9.70, 4.80), (1.70, -9.70, 4.80), (1.70, -4.60, 4.80), (-1.70, -4.60, 4.80)],
           "paint", bevel=0.05)
    # The visor band sits on the raked face, with a metal brow over it.
    with b.xf(tr(0, -10.12, 4.00) @ rot("X", -27.5)):
        b.box((0, -0.02, 0), (2.30, 0.08, 0.44), "visor", bevel=0.0, smooth=False)
        b.box((0, -0.04, 0.32), (2.50, 0.12, 0.12), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 1.86, -7.60, 3.90), (0.06, 3.00, 0.40), "visor", bevel=0.0, smooth=False)
        b.box((s * 1.90, -7.60, 4.16), (0.08, 3.10, 0.10), "metal", bevel=0.0, smooth=False)
    # The landing light in the nose and a rubbing strip along the chine.
    b.cylinder((0, -10.90, 3.10), 0.16, 0.16, "metal", axis="Y", seg=10)
    b.cylinder((0, -10.99, 3.10), 0.11, 0.08, "lamp", axis="Y", seg=10)
    for s in (-1, 1):
        b.box((s * 1.92, -7.60, 2.42), (0.10, 6.20, 0.16), "paint2", bevel=0.0, smooth=False)


def ramp(b):
    """The tail door, folded down into a boarding ramp, with treads and a warning edge."""
    with b.xf(tr(0, 9.50, 1.00) @ rot("X", -40.9)):
        b.box((0, 0, 0), (3.30, 2.40, 0.20), "metal", bevel=0.0, smooth=False)
        b.box((0, 0, -0.14), (3.10, 2.30, 0.08), "dark", bevel=0.0, smooth=False)
        for i in range(4):
            b.box((0, -0.85 + i * 0.57, 0.12), (3.06, 0.18, 0.06), "dark", bevel=0.0, smooth=False)
        for s in (-1, 1):
            b.box((s * 1.56, 0, 0.17), (0.16, 2.20, 0.16), "paint2", bevel=0.0, smooth=False)
        b.box((0, 1.14, 0.12), (3.30, 0.18, 0.06), "hazard", bevel=0.0, smooth=False)
    # The hinges at the sill.
    for s in (-1, 1):
        b.cylinder((s * 1.30, 8.62, FLOOR_Z), 0.16, 0.36, "metal", axis="X", seg=8)


def fan(b, cx, cy):
    """One ducted lift fan: the duct ring, the lit inner lip and the blades."""
    with b.xf(tr(cx, cy, 0.0) @ rot("X", 90)):
        b.ring((0, 0, 0), FAN_RI, FAN_R, FAN_H, "paint", seg=10)
    # The lit inner lip at the bottom of the duct.
    with b.xf(tr(cx, cy, 0.05) @ rot("X", 90)):
        b.ring((0, 0, 0), FAN_RI - 0.04, FAN_RI + 0.13, 0.15, "glow", seg=10)
    disc_down(b, (cx, cy, 0.04), FAN_RI - 0.05, "glow", seg=12)
    # The hub and the four blades.
    b.cylinder((cx, cy, 0.62), 0.17, 0.34, "dark", axis="Z", seg=6)
    for k in range(4):
        with b.xf(tr(cx, cy, 0.62) @ rot("Z", 90 * k + 20)):
            b.box((0.33, 0, 0), (0.44, 0.20, 0.04), "metal", bevel=0.0, smooth=False)
    # The gearbox on top of the duct, where the wing lands.
    b.cylinder((cx, cy, 1.06), 0.30, 0.26, "dark", axis="Z", seg=6)


def wing(b, s, y_root, y_tip, chord_root, chord_tip):
    """A short swept wing that carries a fan from the flank of the hold."""
    pts = []
    for (x, yc, ch, z0, z1) in ((2.20, y_root, chord_root, 0.95, 1.65),
                                 (3.30, y_tip, chord_tip, 0.95, 1.50)):
        pts += [(s * x, yc - ch / 2, z0), (s * x, yc + ch / 2, z0),
                (s * x, yc - ch / 2, z1), (s * x, yc + ch / 2, z1)]
    b.hull(pts, "paint", bevel=0.0)
    b.box((s * 2.26, y_root, 1.30), (0.10, chord_root * 0.9, 0.22), "paint2", bevel=0.0, smooth=False)


def gun(b):
    """The belly gun under the forward hold, covering the ground below the ramp."""
    b.cylinder((0, -5.80, 1.50), 0.74, 0.28, "dark", axis="Z", seg=12)
    b.ball((0, -5.80, 1.34), (0.72, 0.80, 0.50), "dark", n=16)
    b.cylinder((0, -6.50, 1.34), 0.22, 0.34, "dark", axis="Y", seg=10)
    b.tube([(0, -6.50, 1.34), (0, -8.60, 1.38)], 0.15, "metal", seg=8)
    b.cylinder((0, -8.66, 1.38), 0.21, 0.24, "dark", axis="Y", seg=8)
    b.box((0, -6.10, 1.66), (0.32, 0.26, 0.10), "visor", bevel=0.0, smooth=False)
    b.box((0.66, -5.80, 1.44), (0.34, 0.70, 0.40), "paint2", bevel=0.03, seg=1)


def mast(b):
    """The mast over the cockpit: a tapered tower with a whip antenna and a beacon."""
    b.hull([(-0.46, -7.90, 4.78), (0.46, -7.90, 4.78), (0.46, -6.70, 4.78), (-0.46, -6.70, 4.78),
            (-0.26, -7.60, 6.20), (0.26, -7.60, 6.20), (0.26, -7.00, 6.20), (-0.26, -7.00, 6.20)],
           "paint", bevel=0.03)
    b.box((0, -7.30, 6.05), (1.70, 0.12, 0.12), "metal", bevel=0.0, smooth=False)
    b.box((0, -7.30, 5.70), (0.90, 0.10, 0.36), "visor", bevel=0.0, smooth=False)
    b.tube([(0, -7.30, 6.20), (0, -7.30, 7.50)], 0.05, "metal", seg=6)
    b.cylinder((0, -7.30, 7.58), 0.11, 0.16, "glow", axis="Z", seg=8)


def roof(b):
    """The roof of the hold: a cargo hatch, a walkway and the navigation lights."""
    b.box((0, 2.60, 5.72), (2.30, 3.40, 0.20), "paint2", bevel=0.03, seg=1)
    b.box((0, 2.60, 5.83), (2.00, 3.10, 0.04), "metal", bevel=0.0, smooth=False)
    b.box((0, -1.60, 5.64), (1.20, 4.20, 0.05), "net", bevel=0.0, smooth=False)
    b.box((0, 6.90, 5.72), (1.60, 2.20, 0.34), "dark", bevel=0.03, seg=1)
    # Navigation lights on the outside of the fans.
    for (cx, cy) in FANS:
        for s in (-1, 1):
            b.box((s * 4.94, cy, 0.62), (0.12, 0.24, 0.16), "glow", bevel=0.0, smooth=False)
            b.box((s * 4.96, cy, 0.62), (0.06, 0.30, 0.24), "dark", bevel=0.0, smooth=False)


def build(b):
    hold(b)
    cockpit(b)
    ramp(b)
    for (cx, cy) in FANS:
        fan(b, cx, cy)
        fan(b, -cx, cy)
    for s in (-1, 1):
        wing(b, s, -8.40, -7.60, 4.40, 3.00)
        wing(b, s, 6.20, 7.20, 4.40, 3.00)
    gun(b)
    mast(b)
    roof(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.lander", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=0.9, max_edge=1.6)


run(main)
