"""地表船坞 (docs/02 §4.2 生产): the surface shipyard, five cells square and 22 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/shipyard.py -- [out.glb]

An open slipway for hover-capable warships: a paved lane runs the length of the yard on keel blocks and
low cradles, with guidance lights down both edges and nothing standing in the middle where the hull will
be built. Two portal gantries straddle the lane on their rails, each carrying a trolley, a hook and a
lifting frame. A workshop with its doors wide stands beside the lane, lit inside, and a control tower
watches over the yard. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import block, export_static, foundation, lamp, taper  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/buildings/shipyard.glb")
SEED = 2111
SIZE = 5
HEIGHT = 22.0

W = 36.8           # the slab; the kerb ring reaches 37.1 m, inside the 40 m limit

SLIP_X0, SLIP_X1 = 0.0, 12.0      # the slipway lane, left and right edge
SLIP_Y0, SLIP_Y1 = -17.5, 17.5    # the lane, front and back
RAIL_L, RAIL_R = -1.9, 14.4       # the gantry rails
GANTRY_Y = (-8.0, 3.4)            # the two gantries
SHOP_X0, SHOP_X1 = -18.0, -4.0    # the workshop
SHOP_Y0, SHOP_Y1 = -16.0, -4.0
SHOP_H = 11.5                    # the height of its walls
TOWER_X, TOWER_Y = 15.0, -14.0    # the control tower


# -- local vocabulary ---------------------------------------------------------------------------------


def poly_prism(b, c, r0, r1, z0, z1, mat, n=8, phase=0.0, bevel=0.0):
    """A vertical n-gon prism tapering from r0 at its foot to r1 at its head."""
    pts = []
    for r, z in ((r0, z0), (r1, z1)):
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z))
    b.hull(pts, mat, bevel=bevel)


def rail_run(b, x, y0, y1, mat="metal"):
    """A rail on sleepers: the rail head, its foot and the ties under it."""
    b.box((x, (y0 + y1) / 2, 0.62), (0.9, y1 - y0, 0.16), "dark", bevel=0.0, smooth=False)
    b.box((x, (y0 + y1) / 2, 0.78), (0.22, y1 - y0, 0.2), mat, bevel=0.0, smooth=False)
    n = max(2, int((y1 - y0) / 2.0))
    for i in range(n + 1):
        y = y0 + (y1 - y0) * i / n
        b.box((x, y, 0.54), (2.0, 0.5, 0.18), "dark", bevel=0.0, smooth=False)


def gantry(b, y, x_l, x_r, trolley_x, hook_drop, frame=True):
    """A portal gantry crane: two legs on rails, a girder across, a trolley, a hook and lifting gear."""
    leg_top = 14.8
    for x in (x_l, x_r):
        # The bogie on the rail, with its wheels.
        b.box((x, y, 1.12), (2.8, 3.6, 0.86), "metal", bevel=0.0, smooth=False)
        for sy in (-1, 1):
            b.cylinder((x, y + sy * 1.4, 0.92), 0.44, 2.9, "dark", axis="X", seg=12)
            b.cylinder((x + 1.42, y + sy * 1.4, 0.92), 0.2, 0.12, "metal", axis="X", seg=8)
        # The leg, and a light strip up its outer face.
        taper(b, (x, y, 1.55), (x, y, leg_top), 2.6, 2.8, 1.6, 1.8, "paint", ch=0.3, bevel=0.05)
        b.box((x + 1.32, y, 7.4), (0.16, 0.16, 11.0), "visor", bevel=0.0, smooth=False)
        b.box((x, y, leg_top - 0.2), (3.0, 3.0, 0.5), "metal", bevel=0.0, smooth=False)
    # The girder across the slip, deep enough to look like it carries a load.
    mid = (x_l + x_r) / 2
    span = x_r - x_l + 3.0
    b.box((mid, y, leg_top + 0.9), (span, 1.9, 1.5), "metal", bevel=0.05, seg=1)
    b.box((mid, y, leg_top + 1.95), (span, 1.1, 0.8), "metal", bevel=0.04, seg=1)
    b.box((mid, y - 0.98, leg_top + 0.9), (span - 0.4, 0.12, 0.16), "visor", bevel=0.0, smooth=False)
    # Lattice bracing under the girder.
    n = 7
    for i in range(n):
        x0 = x_l - 1.2 + (span - 0.6) * i / n
        x1 = x0 + (span - 0.6) / n
        b.tube([(x0, y, leg_top + 1.6), (x1, y, leg_top + 0.35)], 0.09, "metal", seg=5)
        b.tube([(x0, y, leg_top + 0.35), (x1, y, leg_top + 1.6)], 0.09, "metal", seg=5)
    # The trolley and its hoist.
    b.box((trolley_x, y, leg_top + 2.7), (3.4, 2.4, 1.1), "dark", bevel=0.0, smooth=False)
    b.box((trolley_x, y, leg_top + 3.35), (2.6, 1.8, 0.3), "metal", bevel=0.0, smooth=False)
    b.cylinder((trolley_x - 0.8, y, leg_top + 2.9), 0.42, 2.2, "metal", axis="X", seg=12)
    for sx in (-1, 1):
        b.tube([(trolley_x + sx * 0.5, y, leg_top + 2.2), (trolley_x + sx * 0.5, y, hook_drop + 1.6)], 0.05, "cable", seg=5)
    # The hook block.
    b.box((trolley_x, y, hook_drop + 1.0), (1.0, 0.9, 1.5), "dark", bevel=0.0, smooth=False)
    b.box((trolley_x, y - 0.46, hook_drop + 1.0), (0.9, 0.08, 0.22), "glow", bevel=0.0, smooth=False)
    b.cylinder((trolley_x, y, hook_drop + 0.2), 0.26, 0.5, "metal", axis="Z", seg=10)
    if not frame:
        return
    # The lifting gear: a rectangular frame slung under the hook.
    fw, fd = 5.6, 3.2
    fz = hook_drop - 1.9
    for (ax, ay) in ((-fw / 2, -fd / 2), (fw / 2, -fd / 2), (-fw / 2, fd / 2), (fw / 2, fd / 2)):
        b.tube([(trolley_x + ax, y + ay, fz), (trolley_x + ax, y + ay, fz + 0.5)], 0.12, "metal", seg=6)
        b.tube([(trolley_x + ax, y + ay, fz + 0.5), (trolley_x + ax * 0.18, y + ay * 0.18, hook_drop + 0.4)], 0.06, "cable", seg=5)
    for (a, c) in (((-fw / 2, -fd / 2), (fw / 2, -fd / 2)), ((-fw / 2, fd / 2), (fw / 2, fd / 2)),
                   ((-fw / 2, -fd / 2), (-fw / 2, fd / 2)), ((fw / 2, -fd / 2), (fw / 2, fd / 2))):
        b.tube([(trolley_x + a[0], y + a[1], fz + 0.45), (trolley_x + c[0], y + c[1], fz + 0.45)], 0.14, "metal", seg=6)
    for (ax, ay) in ((-fw / 2, -fd / 2), (fw / 2, -fd / 2), (-fw / 2, fd / 2), (fw / 2, fd / 2)):
        b.cylinder((trolley_x + ax, y + ay, fz - 0.25), 0.3, 0.5, "dark", axis="Z", seg=10)


def truss_beam(b, x0, x1, y, z, h=0.8, w=0.5, mat="metal"):
    """A horizontal lattice beam running along X between x0 and x1."""
    b.box(((x0 + x1) / 2, y, z + h), (x1 - x0, w, 0.18), mat, bevel=0.0, smooth=False)
    b.box(((x0 + x1) / 2, y, z), (x1 - x0, w, 0.18), mat, bevel=0.0, smooth=False)
    n = max(2, int((x1 - x0) / 1.6))
    for i in range(n):
        a = x0 + (x1 - x0) * i / n
        c = x0 + (x1 - x0) * (i + 1) / n
        b.tube([(a, y, z), (c, y, z + h)], 0.06, mat, seg=5)
        b.tube([(a, y, z + h), (c, y, z)], 0.06, mat, seg=5)


def build(b):
    foundation(b, W, W, depth=4.0, plinth=0.6)

    # -- the slipway: a paved lane the length of the yard -------------------------------------------------
    lane_cx = (SLIP_X0 + SLIP_X1) / 2
    b.box((lane_cx, 0, 0.54), (SLIP_X1 - SLIP_X0, SLIP_Y1 - SLIP_Y0, 0.18), "dark", bevel=0.0, smooth=False)
    # The launch rails set into the lane, and the cross beams under them.
    for x in (SLIP_X0 + 1.3, SLIP_X1 - 1.3):
        b.box((x, 0, 0.66), (0.34, SLIP_Y1 - SLIP_Y0, 0.16), "metal", bevel=0.0, smooth=False)
    for i in range(10):
        y = SLIP_Y0 + 1.6 + (SLIP_Y1 - SLIP_Y0 - 3.2) * i / 9
        b.box((lane_cx, y, 0.58), (SLIP_X1 - SLIP_X0 - 0.4, 0.5, 0.16), "metal", bevel=0.0, smooth=False)
    # A kerb down each edge of the lane, with a light line on top of it.
    for x in (SLIP_X0 - 0.45, SLIP_X1 + 0.45):
        b.box((x, 0, 0.95), (0.9, SLIP_Y1 - SLIP_Y0, 0.9), "paint2", bevel=0.0, smooth=False)
        b.box((x, 0, 1.46), (0.5, SLIP_Y1 - SLIP_Y0 - 0.6, 0.12), "visor", bevel=0.0, smooth=False)
    # Guidance lights on short posts down both edges, where a hull settles.
    for x in (SLIP_X0 - 0.45, SLIP_X1 + 0.45):
        for i in range(10):
            y = SLIP_Y0 + 1.8 + (SLIP_Y1 - SLIP_Y0 - 3.6) * i / 9
            b.box((x, y, 1.85), (0.18, 0.18, 0.9), "metal", bevel=0.0, smooth=False)
            b.box((x, y, 2.36), (0.36, 0.36, 0.22), "visor", bevel=0.0, smooth=False)
    # Hazard markings at the head of the lane, where a hull is brought to.
    for x in (SLIP_X0 - 0.45, SLIP_X1 + 0.45):
        b.box((x, SLIP_Y0 + 0.9, 1.72), (0.9, 1.4, 0.42), "hazard", bevel=0.0, smooth=False)
    # Keel blocks down the middle of the lane: low, so the lane still reads as open.
    for i in range(8):
        y = SLIP_Y0 + 2.2 + (SLIP_Y1 - SLIP_Y0 - 4.4) * i / 7
        b.box((lane_cx, y, 1.1), (2.0, 2.6, 0.9), "metal", bevel=0.0, smooth=False)
        b.box((lane_cx, y, 1.62), (1.6, 2.2, 0.16), "dark", bevel=0.0, smooth=False)
    # Two low cradles to the side of the lane, where the hull's flanks are held.
    for (x, y) in ((SLIP_X0 + 2.6, -7.0), (SLIP_X1 - 2.6, 5.0)):
        for sy in (-1, 1):
            b.hull([(x - 0.7, y + sy * 1.5, 0.6), (x + 0.7, y + sy * 1.5, 0.6), (x + 0.5, y + sy * 1.5, 3.4),
                    (x - 0.5, y + sy * 1.5, 3.4), (x - 0.5, y + sy * 0.9, 0.6), (x + 0.5, y + sy * 0.9, 3.4),
                    (x - 0.5, y + sy * 0.9, 3.4), (x + 0.5, y + sy * 0.9, 0.6)], "metal", bevel=0.03)
        b.box((x, y, 3.5), (1.4, 3.8, 0.4), "metal", bevel=0.0, smooth=False)
        b.box((x, y, 3.74), (1.0, 3.4, 0.12), "dark", bevel=0.0, smooth=False)

    # -- the gantry rails ---------------------------------------------------------------------------
    for x in (RAIL_L, RAIL_R):
        rail_run(b, x, -11.0, 9.0)

    # -- the two portal gantries ------------------------------------------------------------------------
    gantry(b, GANTRY_Y[0], RAIL_L, RAIL_R, 6.6, 6.2)
    gantry(b, GANTRY_Y[1], RAIL_L, RAIL_R, 11.6, 9.4)

    # -- the workshop: doors wide open, lit inside --------------------------------------------------------
    mid_x = (SHOP_X0 + SHOP_X1) / 2
    mid_y = (SHOP_Y0 + SHOP_Y1) / 2
    # The shell: a back wall, two side walls and a front with a wide opening in it.
    b.box((mid_x, SHOP_Y1, 0.6 + SHOP_H / 2), (SHOP_X1 - SHOP_X0 + 0.6, 0.6, SHOP_H), "paint", bevel=0.0, smooth=False)
    b.box((SHOP_X0, mid_y, 0.6 + SHOP_H / 2), (0.6, SHOP_Y1 - SHOP_Y0, SHOP_H), "paint", bevel=0.0, smooth=False)
    b.box((SHOP_X1, mid_y, 0.6 + SHOP_H / 2), (0.6, SHOP_Y1 - SHOP_Y0, SHOP_H), "paint", bevel=0.0, smooth=False)
    door_x0, door_x1, door_h = -14.4, -7.4, 8.2
    b.box(((SHOP_X0 + door_x0) / 2, SHOP_Y0, 0.6 + SHOP_H / 2), (door_x0 - SHOP_X0, 0.6, SHOP_H), "paint",
          bevel=0.0, smooth=False)
    b.box(((door_x1 + SHOP_X1) / 2, SHOP_Y0, 0.6 + SHOP_H / 2), (SHOP_X1 - door_x1, 0.6, SHOP_H), "paint",
          bevel=0.0, smooth=False)
    b.box(((door_x0 + door_x1) / 2, SHOP_Y0, door_h + 0.6 + (SHOP_H - door_h) / 2),
          (door_x1 - door_x0 + 0.6, 0.6, SHOP_H - door_h), "paint", bevel=0.0, smooth=False)
    # The frame round the opening and the door leaves folded back against the wall.
    for x in (door_x0, door_x1):
        b.box((x, SHOP_Y0 - 0.15, 0.6 + door_h / 2), (0.6, 0.9, door_h + 1.0), "metal", bevel=0.0, smooth=False)
    b.box(((door_x0 + door_x1) / 2, SHOP_Y0 - 0.15, door_h + 1.15), (door_x1 - door_x0 + 1.4, 0.9, 0.8), "metal",
          bevel=0.0, smooth=False)
    b.box(((door_x0 + door_x1) / 2, SHOP_Y0 - 0.62, door_h + 0.82), (door_x1 - door_x0 - 0.8, 0.1, 0.2), "visor",
          bevel=0.0, smooth=False)
    for x in (door_x0 + 1.0, door_x1 - 1.0):
        b.box((x, SHOP_Y0 - 0.62, 0.6 + door_h / 2), (1.6, 0.6, door_h - 0.8), "dark", bevel=0.0, smooth=False)
        b.box((x, SHOP_Y0 - 0.95, 0.6 + door_h / 2), (0.12, 0.06, door_h - 1.4), "visor", bevel=0.0, smooth=False)
    # The dark interior, with its lights and the machines under repair.
    b.box((mid_x, SHOP_Y1 - 0.45, 0.6 + SHOP_H / 2), (SHOP_X1 - SHOP_X0 - 0.6, 0.12, SHOP_H), "dark", bevel=0.0, smooth=False)
    for i in range(4):
        b.box((mid_x, SHOP_Y0 + 2.4 + i * 3.0, 9.6), (SHOP_X1 - SHOP_X0 - 2.4, 0.34, 0.2), "lamp", bevel=0.0, smooth=False)
    b.box((mid_x, SHOP_Y0 + 1.0, 0.7), (SHOP_X1 - SHOP_X0 - 1.4, 0.9, 0.12), "lamp", bevel=0.0, smooth=False)
    for x in (-15.0, -9.0):
        b.box((x, SHOP_Y0 + 4.4, 2.6), (3.6, 5.4, 4.0), "dark", bevel=0.0, smooth=False)
        b.box((x, SHOP_Y0 + 1.7, 2.8), (2.6, 0.1, 1.2), "screen", bevel=0.0, smooth=False)
        b.box((x, SHOP_Y0 + 4.4, 4.75), (3.8, 5.6, 0.3), "metal", bevel=0.0, smooth=False)
    # The overhead crane rail inside the shop.
    truss_beam(b, SHOP_X0 + 1.2, SHOP_X1 - 1.2, SHOP_Y0 + 8.4, 9.8)
    # Ribs on the outside of the walls.
    for i in range(9):
        x = SHOP_X0 + 0.7 + (SHOP_X1 - SHOP_X0 - 1.4) * i / 8
        b.box((x, SHOP_Y1 + 0.34, 0.6 + SHOP_H / 2), (0.34, 0.18, SHOP_H), "metal", bevel=0.0, smooth=False)
    for i in range(8):
        y = SHOP_Y0 + 0.9 + (SHOP_Y1 - SHOP_Y0 - 1.8) * i / 7
        b.box((SHOP_X0 - 0.34, y, 0.6 + SHOP_H / 2), (0.18, 0.34, SHOP_H), "metal", bevel=0.0, smooth=False)
    # A sign band along the front wall and lit windows in the piers either side of the doors.
    b.box((mid_x, SHOP_Y0 - 0.36, 11.62), (SHOP_X1 - SHOP_X0 - 1.2, 0.12, 0.22), "visor", bevel=0.0, smooth=False)
    for x in (-16.2, -6.2):
        b.box((x, SHOP_Y0 - 0.34, 4.6), (2.6, 0.14, 1.5), "dark", bevel=0.0, smooth=False)
        b.box((x, SHOP_Y0 - 0.44, 4.6), (2.2, 0.08, 1.1), "lamp", bevel=0.0, smooth=False)
    for i in range(3):
        b.box((SHOP_X0 + 1.2 + i * 1.6, SHOP_Y0 - 0.34, 8.6), (1.1, 0.14, 1.1), "dark", bevel=0.0, smooth=False)
        b.box((SHOP_X0 + 1.2 + i * 1.6, SHOP_Y0 - 0.44, 8.6), (0.8, 0.08, 0.8), "lamp", bevel=0.0, smooth=False)
    # The roof and its plant.
    b.box((mid_x, mid_y, 0.6 + SHOP_H + 0.4), (SHOP_X1 - SHOP_X0 + 1.6, SHOP_Y1 - SHOP_Y0 + 1.6, 0.8), "metal",
          bevel=0.05, seg=1)
    for i in range(5):
        b.box((mid_x - 4.0 + i * 2.0, mid_y + 2.0, 0.6 + SHOP_H + 1.5), (1.2, 4.0, 1.2), "dark", bevel=0.0, smooth=False)
    b.cylinder((mid_x + 5.0, mid_y + 4.0, 0.6 + SHOP_H + 2.2), 0.44, 2.6, "metal", axis="Z", seg=12)

    # -- the control tower at the corner of the yard ---------------------------------------------------------
    block(b, (TOWER_X, TOWER_Y, 8.6), (3.9, 3.9, 16.0), "paint", ch=0.4, bevel=0.06)
    b.box((TOWER_X, TOWER_Y, 17.0), (4.7, 4.7, 0.7), "metal", bevel=0.04, seg=1)
    # The glazed control cab, cantilevered over the yard.
    b.box((TOWER_X, TOWER_Y - 1.2, 19.3), (6.0, 5.6, 3.4), "dark", bevel=0.0, smooth=False)
    b.box((TOWER_X, TOWER_Y - 4.05, 19.5), (4.8, 0.12, 2.2), "screen", bevel=0.0, smooth=False)
    b.box((TOWER_X - 3.05, TOWER_Y - 1.2, 19.5), (0.12, 4.4, 2.2), "screen", bevel=0.0, smooth=False)
    b.box((TOWER_X + 3.05, TOWER_Y - 1.2, 19.5), (0.12, 4.4, 2.2), "screen", bevel=0.0, smooth=False)
    b.box((TOWER_X, TOWER_Y - 1.2, 21.15), (6.8, 6.4, 0.5), "metal", bevel=0.05, seg=1)
    b.box((TOWER_X, TOWER_Y - 4.45, 21.0), (6.0, 0.12, 0.16), "visor", bevel=0.0, smooth=False)
    b.tube([(TOWER_X + 1.8, TOWER_Y + 0.8, 21.4), (TOWER_X + 1.8, TOWER_Y + 0.8, 22.0)], 0.1, "metal", seg=8)
    b.cylinder((TOWER_X + 1.8, TOWER_Y + 0.8, 22.05), 0.24, 0.4, "glow", axis="Z", seg=8)
    # A stair up the back of the tower.
    for i in range(14):
        t = i / 13
        b.box((TOWER_X + 2.1, TOWER_Y - 2.2 + t * 4.4, 1.2 + t * 8.6), (1.0, 0.5, 0.12), "metal", bevel=0.0, smooth=False)
    b.box((TOWER_X + 2.9, TOWER_Y + 2.4, 9.0), (0.16, 0.16, 17.0), "visor", bevel=0.0, smooth=False)

    # -- yard furniture: floodlights, plate stacks, a service shed -----------------------------------------
    for (x, y) in ((-15.0, 8.0), (16.2, 8.0), (16.2, -6.0), (-15.0, -1.0)):
        b.tube([(x, y, 0.6), (x, y, 11.0)], 0.18, "metal", seg=8)
        b.box((x, y, 11.3), (2.6, 1.0, 0.5), "dark", bevel=0.0, smooth=False)
        for sx in (-0.8, 0.8):
            b.box((x + sx, y - 0.4, 11.1), (0.9, 0.3, 0.4), "lamp", bevel=0.0, smooth=False)
    for i in range(3):
        x = -11.0 + i * 2.2
        b.box((x, 2.0, 0.95), (1.9, 6.0, 0.8), "metal", bevel=0.0, smooth=False)
        b.box((x, 2.0, 1.42), (1.6, 5.6, 0.12), "dark", bevel=0.0, smooth=False)
    b.box((-16.6, -6.0, 1.5), (3.4, 4.6, 2.0), "paint2", bevel=0.05, seg=1)
    b.box((-16.6, -6.0, 2.65), (3.6, 4.8, 0.3), "metal", bevel=0.0, smooth=False)
    b.box((-16.6, -8.35, 1.6), (0.1, 0.1, 1.0), "visor", bevel=0.0, smooth=False)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.shipyard", b, out_path(DEFAULT_OUT), {"kind": "building", "size": SIZE, "height": HEIGHT},
                  ao_dist=1.8, max_edge=5.0)


run(main)
