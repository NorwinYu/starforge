"""居住舱 (docs/02 §4.2 居住): the habitat block, three cells square and 18 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/habitat.py -- [out.glb]

A pressurised home on a frozen world. Three housing terraces step up from a slate plinth around a broad
core drum, only a little taller than the top terrace, whose lit daylight band marks the stair and lift
shaft that serves every floor. Rows of small windows run along the walls, most of them lit, an airlock
door opens on the yard, and the roofs carry storage tanks, heat-exchange fins and antennae.
SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import facing  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import block, catwalk, door, export_static, foundation, lamp, mast, pipe, tank, vent_stack  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/buildings/habitat.glb")
SEED = 2110
SIZE = 3
HEIGHT = 18.0

W = 22.08          # the slab; the kerb ring reaches 22.4 m, inside the 24 m limit
PH = math.pi / 8   # the core drum's octagon phase: its facets face the axes and the diagonals

CORE_X, CORE_Y = -4.6, 6.0     # the core drum's centre
CORE_R = 3.9                   # its radius at the foot
CORE_TOP = 14.6                # the top of its shell, a little above the top terrace
LIFT_X, LIFT_Y = 7.4, -9.0     # the lift shaft hung off the front of the block


# -- local vocabulary ---------------------------------------------------------------------------------


def poly_prism(b, c, r0, r1, z0, z1, mat, n=8, phase=0.0, bevel=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, z0), (r1, z1)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def window_cell(b, origin, normal, x, z, w=0.56, h=0.7, pane="lamp"):
    """One small window on a wall: a dark recess and a pane that may be lit."""
    with b.xf(facing(origin, normal)):
        b.box((x, 0.07, z), (w + 0.2, 0.16, h + 0.2), "dark", bevel=0.0, smooth=False)
        b.box((x, -0.035, z), (w, 0.06, h), pane, bevel=0.0, smooth=False)


def window_grid(b, origin, normal, span, rows, cols, z0, pitch_z, rng, w=0.56, h=0.7, skip=()):
    """Rows of small windows along a wall, each row on its own sill; span is the length of the run."""
    for r in range(rows):
        z = z0 + r * pitch_z
        for c in range(cols):
            if c in skip:
                continue
            x = -span / 2 + span * (c + 0.5) / cols
            pane = "lamp" if rng.random() < 0.85 else "glass"
            window_cell(b, origin, normal, x, z, w, h, pane)
        # One sill under the whole row, rather than a kerb round every window.
        with b.xf(facing(origin, normal)):
            b.box((0.0, -0.05, z - h / 2 - 0.11), (span, 0.14, 0.06), "metal", bevel=0.0, smooth=False)


def facet_ring(b, centre, r, z, n=8, phase=0.0, w=0.56, h=0.7, pane="lamp", facets=None):
    """A ring of windows around a polygonal drum, one on each facet."""
    d = r * math.cos(math.pi / n)
    for k in range(n if facets is None else facets):
        am = phase + 2 * math.pi * (k + 0.5) / n
        nx, ny = math.cos(am), math.sin(am)
        window_cell(b, (centre[0] + d * nx, centre[1] + d * ny, 0), (nx, ny, 0), 0.0, z, w, h, pane)


def stair_flight(b, x0, x1, y, z0, z1, steps=12, w=1.3, mat="metal"):
    """A flight of steps climbing from x0 to x1, with stringers and a rail down each side."""
    run = (x1 - x0) / steps
    for i in range(steps):
        b.box((x0 + run * (i + 0.5), y, z0 + (z1 - z0) * (i + 1) / steps), (run * 1.2, w, 0.1), mat,
              bevel=0.0, smooth=False)
    for sy in (-1, 1):
        yy = y + sy * (w / 2 + 0.07)
        b.hull([(x0, yy - 0.07, z0 - 0.22), (x1, yy - 0.07, z1 - 0.22), (x1, yy + 0.07, z1 - 0.22),
                (x0, yy + 0.07, z0 - 0.22), (x0, yy - 0.07, z0), (x1, yy - 0.07, z1),
                (x1, yy + 0.07, z1), (x0, yy + 0.07, z0)], mat, bevel=0.0)
        b.tube([(x0, yy, z0 + 0.95), (x1, yy, z1 + 0.95)], 0.035, mat, seg=5)
        for i in range(0, steps + 1, 6):
            t = i / steps
            b.tube([(x0 + (x1 - x0) * t, yy, z0 + (z1 - z0) * t), (x0 + (x1 - x0) * t, yy, z0 + (z1 - z0) * t + 0.95)],
                   0.028, mat, seg=5)


def fin_bank(b, c, n, pitch, w, h, mat="metal"):
    """A heat exchanger: a row of thin cooling fins standing on a manifold."""
    x, y, z = c
    b.box((x, y, z), (n * pitch + 0.6, 0.9, 0.55), "metal", bevel=0.0, smooth=False)
    for i in range(n):
        b.box((x - (n - 1) * pitch / 2 + i * pitch, y, z + h / 2 + 0.22), (0.08, w, h), mat,
              bevel=0.0, smooth=False)
    b.box((x, y - w / 2 - 0.07, z + h * 0.45), (n * pitch + 0.2, 0.06, 0.1), "visor", bevel=0.0, smooth=False)


def build(b):
    rng = random.Random(SEED)
    foundation(b, W, W, depth=4.0, plinth=0.5)

    # -- the slate plinth every block stands on --------------------------------------------------------
    block(b, (0.0, 0.8, 1.05), (19.6, 15.6, 1.1), "paint2", ch=0.8, bevel=0.08)
    b.box((0.0, 0.8, 1.66), (19.0, 15.0, 0.16), "metal", bevel=0.0, smooth=False)

    # -- the core drum: the broad shaft that serves every floor -----------------------------------------
    poly_prism(b, (CORE_X, CORE_Y), CORE_R, 3.72, 0.6, CORE_TOP, "paint", n=8, phase=PH, bevel=0.07)
    # Ribs on the corners, so the drum is panelled and not a smooth pipe.
    for k in range(8):
        am = PH + 2 * math.pi * k / 8
        b.box((CORE_X + 3.78 * math.cos(am), CORE_Y + 3.78 * math.sin(am), 6.5), (0.36, 0.36, 11.8), "metal",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(am)))
    # The daylight band: a lit ring of glazing under the cap.
    poly_prism(b, (CORE_X, CORE_Y), 3.82, 3.82, 12.0, 13.1, "screen", n=8, phase=PH)
    poly_prism(b, (CORE_X, CORE_Y), 3.96, 3.96, 11.72, 12.0, "metal", n=8, phase=PH, bevel=0.04)
    poly_prism(b, (CORE_X, CORE_Y), 3.96, 3.96, 13.1, 13.42, "metal", n=8, phase=PH, bevel=0.04)
    poly_prism(b, (CORE_X, CORE_Y), 3.9, 3.55, CORE_TOP, CORE_TOP + 0.45, "metal", n=8, phase=PH, bevel=0.05)
    # A service deck and the antenna on the cap.
    catwalk(b, (CORE_X, 1.6, 12.3), (4.8, 1.5), rails=0.95)
    mast(b, (CORE_X, CORE_Y, CORE_TOP + 0.45), 2.6, 0.12, 2)
    # Windows round the drum: a lit belt at gallery height and a sparser ring below.
    facet_ring(b, (CORE_X, CORE_Y), 3.80, 10.8, phase=PH, pane="lamp")
    facet_ring(b, (CORE_X, CORE_Y), 3.84, 6.4, phase=PH, pane="glass", facets=4)
    # Services climbing the drum.
    pipe(b, [(CORE_X + 3.3, CORE_Y - 2.6, 2.2), (CORE_X + 3.3, CORE_Y - 2.6, 11.6),
             (CORE_X + 2.4, CORE_Y - 2.2, 12.6)], 0.16, "cable", flanges=False)
    pipe(b, [(CORE_X - 3.3, CORE_Y - 2.6, 2.2), (CORE_X - 3.3, CORE_Y - 2.6, 9.4)], 0.13, "metal", flanges=False)
    lamp(b, (CORE_X + 2.6, CORE_Y - 2.8, 4.2), 0.2, axis="X")

    # -- the three housing terraces, stepping up the length of the block --------------------------------
    block(b, (1.2, -2.4, 3.6), (16.4, 10.0, 4.0), "white", ch=0.9, bevel=0.08)
    block(b, (2.0, -0.9, 7.5), (10.8, 7.0, 3.8), "paint", ch=0.8, bevel=0.08)
    block(b, (-0.6, -0.6, 10.8), (6.8, 5.6, 2.8), "white", ch=0.6, bevel=0.08)
    # A lip round each terrace roof, so the steps read as decks and not as one wall.
    for (c, s) in (((1.2, -2.4, 5.72), (16.7, 10.3)), ((2.0, -0.9, 9.52), (11.1, 7.3)),
                   ((-0.6, -0.6, 12.32), (7.1, 5.9))):
        b.box((c[0], c[1], c[2]), (s[0], s[1], 0.24), "metal", bevel=0.0, smooth=False)
        b.box((c[0], c[1] - s[1] / 2 + 0.1, c[2] + 0.02), (s[0] - 0.6, 0.12, 0.1), "visor", bevel=0.0, smooth=False)
    # A storey seam at the foot of each terrace, so the walls read as floors and not as slabs.
    b.box((1.2, -2.4, 2.1), (16.5, 10.1, 0.16), "dark", bevel=0.0, smooth=False)
    b.box((2.0, -0.9, 6.1), (10.9, 7.1, 0.16), "dark", bevel=0.0, smooth=False)
    b.box((-0.6, -0.6, 9.9), (6.9, 5.7, 0.16), "dark", bevel=0.0, smooth=False)

    # -- windows: many small ones, most of them lit ------------------------------------------------------
    window_grid(b, (1.2, -7.4, 0), (0, -1, 0), 14.4, 2, 11, 2.9, 1.55, rng, skip=(2, 3, 4))
    window_grid(b, (9.4, -2.4, 0), (1, 0, 0), 8.6, 2, 4, 2.9, 1.55, rng)
    window_grid(b, (-7.0, -2.4, 0), (-1, 0, 0), 8.6, 1, 4, 2.9, 1.55, rng)
    window_grid(b, (2.0, -4.4, 0), (0, -1, 0), 9.0, 2, 7, 7.0, 1.45, rng)
    window_grid(b, (7.4, -0.9, 0), (1, 0, 0), 6.0, 1, 4, 7.0, 1.45, rng)
    window_grid(b, (-0.6, -3.4, 0), (0, -1, 0), 5.4, 1, 5, 11.0, 1.4, rng)
    window_grid(b, (-4.0, -0.6, 0), (-1, 0, 0), 4.8, 1, 3, 11.0, 1.4, rng)
    # A lit band under the top terrace's eaves.
    b.box((-0.6, -3.42, 9.78), (6.2, 0.1, 0.16), "visor", bevel=0.0, smooth=False)

    # -- the airlock door on the yard -------------------------------------------------------------------
    door(b, (-4.4, -7.42, 1.62), 3.0, 3.4)
    b.box((-4.4, -8.0, 4.42), (4.2, 1.4, 0.24), "metal", bevel=0.03, seg=1)
    b.box((-4.4, -8.75, 4.2), (3.8, 0.12, 0.16), "visor", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        b.box((-4.4 + sx * 2.0, -7.9, 2.6), (0.16, 0.16, 2.0), "metal", bevel=0.0, smooth=False)
        b.cylinder((-4.4 + sx * 2.0, -7.9, 3.7), 0.16, 0.3, "glow", axis="Z", seg=8)
    for i in range(3):
        b.box((-4.4, -8.2 - i * 0.34, 0.78 + i * 0.36), (3.8, 0.7, 0.16), "metal", bevel=0.0, smooth=False)

    # -- the external stair up the left flank --------------------------------------------------------------
    with b.xf(tr(-7.9, -6.2, 0) @ rot("Z", 90)):
        stair_flight(b, 0.0, 4.2, 0.0, 0.62, 3.1)
    b.box((-7.9, -2.0, 3.05), (1.8, 1.8, 0.18), "net", bevel=0.0, smooth=False)
    with b.xf(tr(-7.9, -2.0, 0) @ rot("Z", -90)):
        stair_flight(b, 0.0, 4.2, 0.0, 3.15, 5.62)
    b.box((-7.9, -6.2, 5.58), (1.8, 1.8, 0.2), "net", bevel=0.0, smooth=False)
    for sy in (-1, 1):
        b.tube([(-7.9 + sy * 0.85, -6.4, 6.55), (-7.9 + sy * 0.85, -2.0, 6.55)], 0.035, "metal", seg=5)

    # -- the lift shaft hung off the front of the block -----------------------------------------------------
    block(b, (LIFT_X, LIFT_Y, 6.1), (3.2, 3.2, 11.2), "white", ch=0.45, bevel=0.07)
    b.box((LIFT_X, LIFT_Y, 12.4), (3.5, 3.5, 0.3), "metal", bevel=0.04, seg=1)
    b.box((LIFT_X, LIFT_Y, 12.59), (2.8, 2.8, 0.08), "visor", bevel=0.0, smooth=False)
    # The lift slot: a lit column up the front face, and a door at its foot.
    window_grid(b, (LIFT_X, LIFT_Y - 1.6, 0), (0, -1, 0), 2.2, 6, 2, 5.2, 1.05, rng, w=0.6, h=0.78)
    door(b, (LIFT_X, LIFT_Y - 1.62, 0.6), 2.2, 2.6)
    b.box((LIFT_X, LIFT_Y - 1.64, 3.6), (2.9, 0.12, 0.16), "visor", bevel=0.0, smooth=False)
    b.box((LIFT_X, LIFT_Y - 1.64, 1.1), (0.14, 0.1, 0.9), "visor", bevel=0.0, smooth=False)

    # -- roof plant: tanks, a heat exchanger, vents and antennae ------------------------------------------
    tank(b, (5.4, 1.4, 9.64), 1.35, 2.6, "paint", seg=14)
    tank(b, (2.0, 1.6, 9.64), 1.1, 2.2, "paint", ladder=False, seg=14)
    pipe(b, [(6.8, 1.4, 11.0), (7.6, 1.4, 11.0), (7.6, 1.4, 9.7)], 0.16, "metal", flanges=False)
    vent_stack(b, (0.9, 0.9, 9.64), 0.34, 2.4)
    fin_bank(b, (-0.6, -0.4, 12.44), 5, 0.5, 1.5, 2.0)
    mast(b, (2.6, 1.6, 12.32), 1.6, 0.09, 1)
    b.box((-2.2, -1.4, 12.4), (1.2, 1.2, 0.5), "dark", bevel=0.03, seg=1)
    b.box((-2.2, -1.4, 12.66), (0.9, 0.9, 0.06), "screen", bevel=0.0, smooth=False)
    # Frost on the exposed ledges.
    for (c, s) in (((-0.6, -0.6, 12.5), (6.4, 0.5)), ((1.2, -2.4, 5.8), (15.9, 0.45))):
        b.box((c[0], c[1] - s[1] / 2 - 0.1, c[2]), (s[0], s[1], 0.1), "ice", bevel=0.0, smooth=False)

    # -- yard lights and the apron ---------------------------------------------------------------------
    for (x, y) in ((-9.6, -9.0), (9.6, -9.0), (-9.6, 6.4)):
        b.box((x, y, 0.95), (0.22, 0.22, 0.9), "metal", bevel=0.0, smooth=False)
        lamp(b, (x, y, 1.45), 0.18)
    b.box((-2.2, -9.4, 0.85), (2.2, 1.6, 0.7), "dark", bevel=0.03, seg=1)
    b.box((-2.2, -9.4, 1.24), (1.9, 1.3, 0.08), "screen", bevel=0.0, smooth=False)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.habitat", b, out_path(DEFAULT_OUT), {"kind": "building", "size": SIZE, "height": HEIGHT},
                  ao_dist=1.6, max_edge=4.0)


run(main)
