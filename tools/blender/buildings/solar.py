"""太阳能阵列 (docs/02 §4.2 能源): the solar array, four cells square and 6 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/solar.py -- [out.glb]

A field of photovoltaic tables: five bermed rows of six panels each, all leaning the same way, with a
grated walkway down every gap and a cable trough along the back. A line of inverter cabinets and a
survey mast close the field. The panels face -Y. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, foundation, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/buildings/solar.glb")
SEED = 3102
SIZE = 4
HEIGHT = 6.0
FOOT = 29.44          # the slab; the kerb ring reaches 29.7 m, inside the 32 m limit

ROW_Y = (-10.4, -5.2, 0.0, 5.2, 10.4)
COL_X = (-12.5, -7.5, -2.5, 2.5, 7.5, 12.5)
PW, PD = 3.6, 2.6      # a table's width across the row and its depth down the slope
TILT = 36.0
PANEL_Z = 2.45        # the height of a table's centre above the deck


def table(b, x, y):
    """One photovoltaic table: a framed panel leaning back on two legs."""
    with b.xf(tr(x, y, PANEL_Z) @ rot("X", TILT)):
        b.box((0, 0, 0), (PW, PD, 0.1), "metal", bevel=0.0, smooth=False)
        nx, ny = 5, 2
        cw = (PW - 0.3) / nx
        cd = (PD - 0.3) / ny
        for i in range(nx):
            for j in range(ny):
                x0 = -PW / 2 + 0.15 + i * cw
                y0 = -PD / 2 + 0.15 + j * cd
                b.quad((x0, y0, 0.056), (cw - 0.08, 0, 0), (0, cd - 0.08, 0), "solar",
                       uv=(i / nx, j / ny, (i + 1) / nx, (j + 1) / ny))
        # A lit strip along the low edge, and a rib across the top.
        b.box((0, -PD / 2 + 0.07, 0.078), (PW - 0.26, 0.14, 0.06), "visor", bevel=0.0, smooth=False)
        b.box((0, PD / 2 - 0.07, 0.078), (PW - 0.26, 0.14, 0.06), "visor", bevel=0.0, smooth=False)
    # The legs and the diagonal brace that hold the table up.
    back_y = y + PD / 2 * math.cos(math.radians(TILT))
    back_z = PANEL_Z + PD / 2 * math.sin(math.radians(TILT))
    front_y = y - PD / 2 * math.cos(math.radians(TILT))
    front_z = PANEL_Z - PD / 2 * math.sin(math.radians(TILT))
    for sx in (-1, 1):
        b.tube([(x + sx * 1.4, back_y, 0.9), (x + sx * 1.4, back_y, back_z)], 0.07, "metal", seg=6)
    b.tube([(x, front_y, 0.9), (x, back_y, back_z)], 0.05, "metal", seg=5)


def inverter(b, x, y):
    """An inverter cabinet: a chamfered case with a screen on its front."""
    b.chamfer_box((x, y, 2.0), (2.8, 1.9, 1.9), 0.3, "paint", bevel=0.05)
    b.box((x, y, 3.02), (2.9, 2.0, 0.24), "metal", bevel=0.0, smooth=False)
    b.box((x, y, 0.98), (3.0, 2.1, 0.2), "dark", bevel=0.0, smooth=False)
    # The screen and the vent louvres on the front face.
    b.box((x, y - 0.98, 2.2), (1.3, 0.08, 0.9), "dark", bevel=0.0, smooth=False)
    b.box((x, y - 1.04, 2.2), (1.1, 0.06, 0.7), "screen", bevel=0.0, smooth=False)
    for k in range(4):
        b.box((x, y - 0.99, 1.4 + k * 0.2), (2.2, 0.08, 0.1), "metal", bevel=0.0, smooth=False)
    b.box((x, y - 1.02, 2.78), (2.4, 0.08, 0.12), "visor", bevel=0.0, smooth=False)
    b.box((x + 1.02, y, 2.7), (0.16, 0.5, 0.5), "glow", bevel=0.0, smooth=False)
    # The service ladder on the side.
    for sx in (-1, 1):
        b.tube([(x + sx * 1.45, y + 0.7, 1.05), (x + sx * 1.45, y + 0.7, 2.9)], 0.04, "metal", seg=5)
    for k in range(4):
        b.tube([(x - 1.45, y + 0.7, 1.35 + k * 0.5), (x + 1.45, y + 0.7, 1.35 + k * 0.5)],
               0.03, "metal", seg=4)


def build(b):
    foundation(b, FOOT, FOOT, depth=4.0, plinth=0.4)

    # -- the rows: a berm, a rail and the tables on it -----------------------------------------------
    # The long surfaces are laid as separate plates: one big plane would be shredded by the bake.
    for j, ry in enumerate(ROW_Y):
        for k in range(7):
            sx = -11.85 + 3.95 * k
            b.box((sx, ry, 0.68), (3.85, 3.3, 0.4), "paint2", bevel=0.0, smooth=False)
            b.box((sx, ry, 0.92), (3.85, 0.3, 0.14), "metal", bevel=0.0, smooth=False)
            b.box((sx, ry - 1.63, 0.9), (3.7, 0.12, 0.1), "visor", bevel=0.0, smooth=False)
        for x in COL_X:
            table(b, x, ry)

    # -- the walkways between the rows ----------------------------------------------------------------
    for j in range(len(ROW_Y) - 1):
        wy = (ROW_Y[j] + ROW_Y[j + 1]) / 2
        for k in range(7):
            sx = -11.1 + 3.7 * k
            b.box((sx, wy, 0.47), (3.6, 1.3, 0.1), "net", bevel=0.0, smooth=False)
            for sy in (-1, 1):
                b.box((sx, wy + sy * 0.7, 0.53), (3.6, 0.14, 0.16), "metal", bevel=0.0, smooth=False)
        # Tread bars across the grating.
        for k in range(8):
            b.box((-12.0 + k * 3.4, wy, 0.53), (0.1, 1.3, 0.06), "metal", bevel=0.0, smooth=False)

    # -- the cable trough along the back ---------------------------------------------------------------
    for k in range(7):
        sx = -11.1 + 3.7 * k
        b.box((sx, 12.1, 0.6), (3.6, 1.1, 0.34), "dark", bevel=0.0, smooth=False)
        b.box((sx, 12.1, 0.79), (3.6, 0.34, 0.06), "visor", bevel=0.0, smooth=False)
    for k in range(9):
        b.box((-12.0 + k * 3.0, 12.1, 0.8), (0.5, 1.1, 0.12), "metal", bevel=0.0, smooth=False)
    # The risers that drop into each row.
    for j, ry in enumerate(ROW_Y):
        b.box((0, ry + 2.35, 0.62), (0.7, 0.7, 0.4), "metal", bevel=0.0, smooth=False)
        b.box((0, ry + 2.35, 0.86), (0.44, 0.44, 0.08), "glow", bevel=0.0, smooth=False)

    # -- the inverter line along the back --------------------------------------------------------------
    for x in (-9.0, -3.0, 3.0, 9.0):
        inverter(b, x, 13.4)
        b.tube([(x, 12.6, 0.9), (x, 13.0, 1.2)], 0.16, "cable", seg=8)

    # -- the survey mast at the front corner -----------------------------------------------------------
    mx, my = -13.2, -12.6
    b.box((mx, my, 0.62), (1.5, 1.5, 0.44), "metal", bevel=0.04, seg=1)
    b.tube([(mx, my, 0.84), (mx, my, 5.2)], 0.16, "metal", seg=8)
    for z in (2.0, 3.4):
        b.box((mx, my, z), (0.6, 0.6, 0.18), "metal", bevel=0.0, smooth=False)
    # The instrument head: a screen plate and a little anemometer.
    b.box((mx, my - 0.5, 4.5), (1.3, 0.14, 0.9), "dark", bevel=0.0, smooth=False)
    b.box((mx, my - 0.6, 4.5), (1.1, 0.08, 0.7), "screen", bevel=0.0, smooth=False)
    b.tube([(mx, my, 5.2), (mx, my, 5.55)], 0.09, "metal", seg=6)
    for k in range(3):
        a = 2 * math.pi * k / 3
        b.tube([(mx, my, 5.4), (mx + 0.5 * math.cos(a), my + 0.5 * math.sin(a), 5.4)], 0.04,
               "metal", seg=4)
    b.cylinder((mx, my, 5.68), 0.16, 0.3, "glow", axis="Z", seg=8)

    # -- the lamp posts at the corners ------------------------------------------------------------------
    for (lx, ly) in ((13.4, -12.6), (-13.4, 12.4)):
        b.box((lx, ly, 0.6), (0.8, 0.8, 0.4), "metal", bevel=0.04, seg=1)
        b.tube([(lx, ly, 0.8), (lx, ly, 4.3)], 0.11, "metal", seg=7)
        b.box((lx, ly, 4.4), (0.9, 0.35, 0.2), "dark", bevel=0.0, smooth=False)
        b.box((lx, ly - 0.2, 4.28), (0.7, 0.24, 0.08), "lamp", bevel=0.0, smooth=False)
        b.cylinder((lx, ly, 4.62), 0.15, 0.26, "glow", axis="Z", seg=8)

    # -- the control kiosk at the back corner -----------------------------------------------------------
    kx, ky = 12.6, 11.6
    b.chamfer_box((kx, ky, 1.36), (3.0, 2.6, 1.8), 0.3, "paint", bevel=0.05)
    b.box((kx, ky, 2.38), (3.1, 2.7, 0.24), "metal", bevel=0.0, smooth=False)
    b.box((kx, ky - 1.32, 1.6), (1.8, 0.1, 0.7), "screen", bevel=0.0, smooth=False)
    b.box((kx, ky - 1.36, 2.1), (2.6, 0.1, 0.12), "visor", bevel=0.0, smooth=False)
    lamp(b, (kx, ky - 1.4, 2.3), 0.2, axis="Y")

    # -- yard lamps along the front -----------------------------------------------------------------------
    for x in (-9.0, -3.0, 3.0, 9.0):
        b.box((x, -12.2, 0.55), (0.4, 0.4, 0.3), "dark", bevel=0.0, smooth=False)
        lamp(b, (x, -12.2, 0.78), 0.15)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.solar", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=4.0)


run(main)
