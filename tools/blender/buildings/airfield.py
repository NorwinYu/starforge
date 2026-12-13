"""机场 (docs/02 §4.2 生产): the airfield, four cells square and 12 m tall.

Run: Blender -b --factory-startup -P tools/blender/buildings/airfield.py -- [out.glb]

A landing circle with a lit guidance ring and radial ticks, a barrel-vault hangar whose mouth opens onto
the apron, a control tower with a glowing glass cabin on the west corner, and a swivelling fuelling arm
that reaches over the deck. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.armor import plate_at, rect  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import block, export_static, foundation, lamp  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "../../../game/public/assets/buildings/airfield.glb")
SEED = 3201
SIZE = 4
HEIGHT = 12.0

W = SIZE * 8 * 0.92        # 29.4 m slab; the kerb ring reaches 29.7 m, inside the 32 m limit
DECK = 0.5                 # the top of the foundation
PAD = (0.0, -6.4)          # the centre of the landing circle
PAD_R = 7.4
HANG_Y0, HANG_Y1 = 4.4, 13.9
HANG_W = 17.0
HANG_WALL = 4.2            # the height the vault springs from
HANG_RISE = 3.6
TOWER = (-11.0, 7.6)


# -- local vocabulary -------------------------------------------------------------------------------


def flat_ring(b, c, r_in, r_out, depth, mat, seg=32):
    """A horizontal annulus."""
    with b.xf(tr(c[0], c[1], c[2]) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, depth, mat, seg=seg)


def beam(b, a, c, w0, w1, mat="metal", bevel=0.03):
    """A tapered rectangular beam from a to c."""
    a, c = Vector(a), Vector(c)
    d = c - a
    if d.length < 1e-6:
        return
    u = d.normalized()
    z = Vector((0.0, 0.0, 1.0))
    z = z - u * z.dot(u)
    if z.length < 1e-6:
        z = Vector((1.0, 0.0, 0.0)) - u * u.x
    z.normalize()
    x = u.cross(z).normalized()
    pts = []
    for p, w in ((a, w0), (c, w1)):
        for sx in (-1, 1):
            for sz in (-1, 1):
                pts.append(tuple(p + x * (sx * w / 2) + z * (sz * w / 2)))
    b.hull(pts, mat, bevel=bevel)


def vault(b, cx, y0, y1, z0, rx, rz, thick, mat_out, mat_in="dark", n=16):
    """A barrel vault: an arched shell running along Y, its cross-section an ellipse."""
    dy = y1 - y0
    for i in range(n):
        a0 = math.pi * i / n
        a1 = math.pi * (i + 1) / n

        def pt(a, r, h):
            return (cx + r * math.cos(a), z0 + h * math.sin(a))

        i0, i1 = pt(a0, rx, rz), pt(a1, rx, rz)
        o0, o1 = pt(a0, rx + thick, rz + thick), pt(a1, rx + thick, rz + thick)
        # The inner face looks down into the vault.
        b.quad((i0[0], y0, i0[1]), (i1[0] - i0[0], 0.0, i1[1] - i0[1]), (0.0, dy, 0.0), mat_in)
        # The outer face.
        b.quad((o0[0], y0, o0[1]), (o1[0] - o0[0], 0.0, o1[1] - o0[1]), (0.0, -dy, 0.0), mat_out)
        # The rims at the mouth and at the back.
        b.quad((i0[0], y0, i0[1]), (o0[0] - i0[0], 0.0, o0[1] - i0[1]),
               (i1[0] - i0[0], 0.0, i1[1] - i0[1]), mat_out)
        b.quad((i0[0], y1, i0[1]), (o0[0] - i0[0], 0.0, o0[1] - i0[1]),
               (i1[0] - i0[0], 0.0, i1[1] - i0[1]), mat_out)


def arch_outline(rx, z0, rise, n=16):
    """A closed arch-shaped outline: a rectangle under a half ellipse."""
    pts = [(-rx, z0 - rise), (rx, z0 - rise)]
    for i in range(n + 1):
        a = math.pi * i / n
        pts.append((rx * math.cos(a), z0 + rise * math.sin(a)))
    return pts


def build(b):
    foundation(b, W, W, depth=4.0, plinth=DECK)

    # -- the landing circle -------------------------------------------------------------------------
    b.cylinder((PAD[0], PAD[1], DECK + 0.12), PAD_R, 0.24, "paint2", axis="Z", seg=48)
    # The rim of the circle: a segmented low wall so the pad reads from any angle.
    for k in range(24):
        a = math.radians(15 * k)
        ca, sa = math.cos(a), math.sin(a)
        b.box((PAD[0] + PAD_R * ca, PAD[1] + PAD_R * sa, DECK + 0.45), (1.85, 0.7, 0.7), "dark",
              bevel=0.04, seg=1, rot=rot("Z", math.degrees(a)))
        b.box((PAD[0] + (PAD_R + 0.37) * ca, PAD[1] + (PAD_R + 0.37) * sa, DECK + 0.52),
              (1.5, 0.1, 0.22), "visor", bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
    flat_ring(b, (PAD[0], PAD[1], DECK + 0.25), 6.1, 6.6, 0.05, "visor", seg=48)
    flat_ring(b, (PAD[0], PAD[1], DECK + 0.25), 1.5, 1.75, 0.05, "visor", seg=24)
    # Radial ticks around the ring, the long ones every ninety degrees.
    for k in range(16):
        a = math.radians(22.5 * k)
        ca, sa = math.cos(a), math.sin(a)
        ln = 1.5 if k % 4 == 0 else 0.8
        b.box((PAD[0] + 7.0 * ca, PAD[1] + 7.0 * sa, DECK + 0.26), (ln, 0.16, 0.05), "visor",
              bevel=0.0, smooth=False, rot=rot("Z", math.degrees(a)))
    # Beacon posts on the ring.
    for k in range(8):
        a = math.radians(45 + 45 * k)
        x, y = PAD[0] + 6.85 * math.cos(a), PAD[1] + 6.85 * math.sin(a)
        b.cylinder((x, y, DECK + 0.55), 0.11, 0.7, "metal", axis="Z", seg=8)
        lamp(b, (x, y, DECK + 0.95), 0.15, seg=8)
    # The apron between the circle and the hangar mouth.
    b.box((0, 2.5, DECK + 0.05), (11.0, 3.0, 0.1), "paint2", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        b.box((sx * 4.6, 2.5, DECK + 0.12), (0.16, 3.0, 0.06), "visor", bevel=0.0, smooth=False)
    for i in range(4):
        b.box((0, 1.3 + i * 0.8, DECK + 0.12), (0.14, 0.45, 0.06), "visor", bevel=0.0, smooth=False)

    # -- the hangar: a barrel vault with its mouth on the apron ---------------------------------------
    hw = HANG_W / 2
    for sx in (-1, 1):
        b.box((sx * (hw - 0.3), (HANG_Y0 + HANG_Y1) / 2, DECK + HANG_WALL / 2),
              (0.6, HANG_Y1 - HANG_Y0, HANG_WALL), "paint", bevel=0.05, seg=1)
        # Bolted armour panels on the flank.
        for i in range(3):
            plate_at(b, (sx * hw, 5.8 + i * 3.1, DECK + 2.3), (sx, 0, 0),
                     rect(2.4, 2.0, 0.25), 0.22, "metal", ch=0.06, inset=0.35, rise=0.05, mat2="dark")
    vault(b, 0.0, HANG_Y0, HANG_Y1, DECK + HANG_WALL, hw, HANG_RISE, 0.5, "paint", "dark", n=16)
    # Ribs standing proud of the shell.
    for y in (6.0, 9.15, 12.3):
        vault(b, 0.0, y - 0.22, y + 0.22, DECK + HANG_WALL, hw + 0.5, HANG_RISE + 0.5, 0.32, "metal",
              "metal", n=12)
    # The back wall closes the vault.
    b.prism(arch_outline(hw, DECK + HANG_WALL, HANG_RISE), HANG_Y1, HANG_Y1 + 0.45, "paint", bevel=0.05)
    # The mouth: a heavy frame and the lit interior.
    for sx in (-1, 1):
        b.box((sx * (hw - 0.15), HANG_Y0 - 0.1, DECK + HANG_WALL / 2), (0.7, 0.8, HANG_WALL + 0.2),
              "metal", bevel=0.05, seg=1)
        b.box((sx * (hw - 0.9), HANG_Y0 + 0.6, DECK + 3.9), (0.12, 8.0, 0.2), "visor",
              bevel=0.0, smooth=False)
    b.box((0, HANG_Y0 - 0.1, DECK + HANG_WALL + 0.05), (2 * hw, 0.8, 0.5), "metal", bevel=0.05, seg=1)
    b.box((0, HANG_Y0 - 0.55, DECK + HANG_WALL - 0.35), (2 * hw - 1.2, 0.12, 0.18), "visor",
          bevel=0.0, smooth=False)
    # The shutter, half raised, with its ribs.
    b.box((0, HANG_Y0 - 0.55, DECK + HANG_WALL - 1.35), (2 * hw - 1.4, 0.3, 1.8), "metal",
          bevel=0.04, seg=1)
    for i in range(9):
        b.box((-6.4 + i * 1.6, HANG_Y0 - 0.72, DECK + HANG_WALL - 1.35), (0.22, 0.12, 1.9), "dark",
              bevel=0.0, smooth=False)
    # The hangar floor, a rail and the crates parked inside.
    b.box((0, (HANG_Y0 + HANG_Y1) / 2, DECK + 0.08), (2 * hw - 1.0, HANG_Y1 - HANG_Y0 - 0.6, 0.16),
          "dark", bevel=0.0, smooth=False)
    b.box((0, 8.0, DECK + 4.6), (13.0, 0.55, 0.5), "metal", bevel=0.04, seg=1)
    for sx in (-1, 1):
        b.box((sx * 3.4, 8.0, DECK + 4.15), (0.4, 0.7, 0.6), "dark", bevel=0.03, seg=1)
        b.tube([(sx * 3.4, 8.0, DECK + 3.9), (sx * 3.4, 8.0, DECK + 2.4)], 0.05, "cable", seg=5)
    for (cx, cy, s, h) in ((-4.4, 11.4, 1.5, 1.3), (-2.6, 11.0, 1.2, 1.0), (4.6, 11.6, 1.6, 1.4)):
        b.box((cx, cy, DECK + h / 2 + 0.1), (s, s * 0.9, h), "paint2", bevel=0.05, seg=1)
        b.box((cx, cy, DECK + h + 0.14), (s * 0.8, s * 0.7, 0.1), "metal", bevel=0.0, smooth=False)

    # -- the control tower ---------------------------------------------------------------------------
    tx, ty = TOWER
    block(b, (tx, ty, DECK + 2.75), (3.6, 3.6, 5.5), "paint", ch=0.55, bevel=0.06, top=0.85)
    b.box((tx, ty - 1.6, DECK + 3.1), (2.1, 0.16, 0.26), "visor", bevel=0.0, smooth=False)
    b.box((tx, ty - 1.62, DECK + 1.2), (2.6, 0.14, 0.9), "dark", bevel=0.0, smooth=False)
    # The cabin: a lit glass box with mullions.
    block(b, (tx, ty, DECK + 6.2), (4.6, 4.0, 2.4), "screen", ch=0.5, bevel=0.0, top=1.0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((tx + sx * 2.1, ty + sy * 1.8, DECK + 6.2), (0.24, 0.24, 2.5), "metal",
                  bevel=0.0, smooth=False)
    b.box((tx, ty, DECK + 4.95), (4.9, 4.3, 0.2), "metal", bevel=0.03, seg=1)
    b.box((tx, ty, DECK + 4.82), (4.6, 4.0, 0.1), "visor", bevel=0.0, smooth=False)
    # The roof and its mast.
    block(b, (tx, ty, DECK + 8.25), (5.4, 4.8, 0.5), "paint", ch=0.35, bevel=0.05, top=0.88)
    b.tube([(tx, ty, DECK + 8.5), (tx, ty, 11.0)], 0.11, "metal", seg=6)
    b.box((tx, ty, 10.2), (1.5, 0.1, 0.12), "metal", bevel=0.0, smooth=False)
    b.box((tx, ty, 10.2), (0.1, 1.2, 0.12), "metal", bevel=0.0, smooth=False)
    b.cylinder((tx, ty, 11.35), 0.24, 0.5, "glow", axis="Z", seg=8)
    b.tube([(tx, ty, 11.6), (tx, ty, 11.9)], 0.05, "metal", seg=5)

    # -- the fuelling arm ---------------------------------------------------------------------------
    px, py = 10.9, -0.8
    b.box((px, py, DECK + 0.45), (3.6, 3.6, 0.9), "metal", bevel=0.05, seg=1)
    block(b, (px, py, DECK + 2.5), (2.1, 2.1, 4.2), "paint", ch=0.3, bevel=0.05, top=0.92)
    for k in range(4):
        b.box((px, py - 1.02, DECK + 1.0 + k * 0.45), (1.6, 0.1, 0.2), "hazard", bevel=0.0, smooth=False)
    # The swivel drum and the counterweight arm.
    b.cylinder((px, py, DECK + 4.8), 0.9, 0.8, "metal", axis="Z", seg=14)
    b.cylinder((px, py, DECK + 5.3), 1.05, 0.2, "dark", axis="Z", seg=14)
    b.box((px + 1.1, py + 1.1, DECK + 5.4), (1.6, 1.6, 1.3), "dark", bevel=0.05, seg=1)
    b.box((px + 1.1, py + 1.1, DECK + 5.4), (1.2, 1.2, 0.5), "visor", bevel=0.0, smooth=False)
    elbow = (3.4, -2.4, 6.3)
    tip = (-2.4, -4.4, 4.7)
    beam(b, (px, py, DECK + 5.5), elbow, 1.2, 0.9, "metal")
    beam(b, elbow, tip, 0.9, 0.62, "metal")
    b.cylinder(elbow, 0.62, 1.1, "metal", axis="X", seg=12)
    b.cylinder((tip[0], tip[1], tip[2]), 0.42, 0.9, "metal", axis="Y", seg=10)
    # The hose and the coupling.
    b.tube([(tip[0], tip[1], tip[2]), (tip[0] - 0.2, tip[1] - 0.3, tip[2] - 1.1),
            (tip[0] - 0.9, tip[1] - 0.7, tip[2] - 1.8)], 0.13, "cable", seg=6)
    b.cylinder((tip[0] - 0.9, tip[1] - 0.7, tip[2] - 1.95), 0.24, 0.4, "glow", axis="Z", seg=8)
    b.tube([(px, py + 0.9, DECK + 1.0), (px, py + 2.2, DECK + 1.0), (px - 2.6, py + 2.2, DECK + 1.0)],
           0.16, "cable", seg=6)

    # -- the service shed and the perimeter gear ---------------------------------------------------
    b.box((11.4, 8.6, DECK + 1.2), (4.2, 3.0, 2.4), "paint", bevel=0.05, seg=1)
    with b.xf(tr(11.4, 8.6, DECK + 2.4) @ rot("X", 15)):
        b.box((0, 0, 0.24), (4.5, 3.3, 0.3), "metal", bevel=0.03, seg=1)
    b.box((11.4, 7.05, DECK + 1.4), (1.6, 0.12, 1.9), "dark", bevel=0.0, smooth=False)
    b.box((11.4, 7.0, DECK + 2.45), (1.8, 0.1, 0.16), "visor", bevel=0.0, smooth=False)
    b.tube([(13.4, 10.4, DECK), (13.4, 10.4, DECK + 4.2)], 0.12, "metal", seg=6)
    b.cylinder((13.4, 10.4, DECK + 4.35), 0.2, 0.4, "glow", axis="Z", seg=8)
    # Floodlights on the apron corners.
    for (x, y) in ((-12.6, -10.5), (12.6, -10.5), (-13.0, 2.0), (13.0, 2.0)):
        b.box((x, y, DECK + 0.9), (0.3, 0.3, 1.8), "metal", bevel=0.0, smooth=False)
        b.box((x, y, DECK + 1.85), (0.7, 0.35, 0.25), "dark", bevel=0.0, smooth=False)
        b.box((x, y - 0.18, DECK + 1.85), (0.6, 0.08, 0.18), "lamp", bevel=0.0, smooth=False)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("building.airfield", b, out_path(DEFAULT_OUT),
                  {"kind": "building", "size": SIZE, "height": HEIGHT}, ao_dist=1.6, max_edge=5.0)


run(main)
