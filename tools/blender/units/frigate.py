"""轨道护卫舰 (docs/04 §7 轨道战舰): the orbital frigate, 90 m long, 20 m wide and 22 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/frigate.py -- [out.glb]

An escort that waits in a high orbit and falls on a target from above. The hull is a narrow dark keel
beam with a painted armour belt slung over it, only thirteen metres across, so the ship reads as a long
spine of machinery with two swept heat wings on each flank. The flank is welded, patched and ribbed: a
dark belt line runs the length of the hull, vertical frames break it every eight metres, and vent
panels sit between them. A knife bow carries a spear of plating with one heavy coilgun riding on it; a
stepped bridge tower, a comms mast and the wings break the deck line, and three thrusters push from the
stern. Under the bow hangs the reason the ship exists: the bombardment emitter, a lit lens the size of
a hangar door aimed down at the ground. Team paint covers the belt, the machinery is dark, and the
emitter is the brightest thing aboard.

Blender space is Z up and the bow points to -Y, so the port side is +X. The origin sits at the hull
centre and the lowest point of the model is z = 0. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static, mast, pipe  # noqa: E402
from lib.export import out_path, run  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/frigate.glb")
SEED = 2401
RADIUS = 40
HEIGHT = 22

# The armour belt, bow first: (y, half beam, bottom z, deck z).
BELT = [
    (-45.0, 0.25, 7.60, 8.60),
    (-38.0, 1.40, 6.20, 9.40),
    (-30.0, 2.80, 4.60, 10.20),
    (-22.0, 4.30, 3.00, 10.70),
    (-14.0, 5.60, 1.80, 10.90),
    (-4.0, 6.60, 1.00, 11.00),
    (14.0, 6.60, 1.00, 11.00),
    (26.0, 6.20, 1.40, 10.60),
    (36.0, 5.30, 2.40, 9.50),
    (41.5, 4.50, 3.20, 8.80),
]
# The keel beam under it: (y, half beam, bottom z, top z).
KEEL = [
    (-44.0, 0.25, 7.40, 8.00),
    (-38.0, 0.80, 5.90, 6.80),
    (-30.0, 1.50, 4.00, 5.20),
    (-22.0, 2.20, 2.40, 3.90),
    (-14.0, 2.90, 1.10, 3.10),
    (-4.0, 3.40, 0.00, 2.60),
    (14.0, 3.40, 0.00, 2.60),
    (26.0, 3.10, 0.40, 3.00),
    (36.0, 2.60, 1.90, 3.60),
    (41.0, 2.20, 3.00, 4.20),
]
# The vertical frames that rib the flank.
FRAMES = (-26.0, -16.0, -6.0, 4.0, 14.0, 24.0, 33.0)


def panel_frame(s, root, yaw=24.0, tilt=24.0):
    """The frame of a panel that reaches out and up from a flank: out along it, along, across.

    Built from three axes instead of two rotations, so the port side is the exact mirror of the
    starboard side; a mirrored rotation is not a mirror.
    """
    c, sn = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    ct, st = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))
    ex = Vector((s * ct * c, ct * sn, st))
    ey = Vector((-s * sn, c, 0.0))
    ez = ex.cross(ey)
    m = Matrix.Identity(4)
    for i in range(3):
        m[i][0], m[i][1], m[i][2] = ex[i], ey[i], ez[i]
    m.translation = Vector(root)
    return m


def section(y, w, zb, zt):
    """One cross-section: a flat bottom, a low hard chine and a slightly narrow deck."""
    zc = zb + 0.16 * (zt - zb)
    pts = [(-w * 0.52, zb), (w * 0.52, zb), (w, zc), (w * 0.66, zt),
           (-w * 0.66, zt), (-w, zc)]
    return [(x, y, z) for x, z in pts]


def side_x(w, zb, zt, z):
    """Where the flank stands at height z, between the chine and the deck edge."""
    zc = zb + 0.16 * (zt - zb)
    if z <= zc:
        return w
    if z >= zt:
        return w * 0.66
    t = (z - zc) / (zt - zc)
    return w + (w * 0.66 - w) * t


def beam_at(stations, y):
    """The half beam of the hull at station y, interpolated between the nearest stations."""
    lo = stations[0]
    hi = stations[-1]
    for i in range(len(stations) - 1):
        if stations[i][0] <= y <= stations[i + 1][0]:
            lo, hi = stations[i], stations[i + 1]
            break
    t = 0.0 if hi[0] == lo[0] else (y - lo[0]) / (hi[0] - lo[0])
    return lo[1] + (hi[1] - lo[1]) * t, lo[2] + (hi[2] - lo[2]) * t, lo[3] + (hi[3] - lo[3]) * t


def loft(b, stations, mat, groups, bevel=0.08):
    """Loft a station list through overlapping sections so the armour reads in blocks."""
    for group in groups:
        pts = []
        for y, w, zb, zt in group:
            pts += section(y, w, zb, zt)
        b.hull(pts, mat, bevel=bevel)


def strake(b, stations, z, h, out, mat, y0=-40.0, y1=40.0, s=1):
    """A raised rib running along the flank at height z, following the taper of the hull."""
    pts = []
    for y, w, zb, zt in stations:
        if not (y0 <= y <= y1):
            continue
        x = s * (side_x(w, zb, zt, z) + out)
        pts += [(x, y, z - h / 2), (x, y, z + h / 2),
                (x + s * out * 0.5, y, z + h / 2), (x + s * out * 0.5, y, z - h / 2)]
    if len(pts) >= 8:
        b.hull(pts, mat, bevel=0.02)


def hull_body(b):
    """The dark keel beam and the painted belt above it."""
    loft(b, KEEL, "dark", [KEEL[0:4], KEEL[2:6], KEEL[4:8], KEEL[7:10]], bevel=0.10)
    loft(b, BELT, "paint", [BELT[0:4], BELT[2:6], BELT[4:8], BELT[7:10]])
    # The deck cap that closes the top of the belt.
    for y, w, zb, zt in ((-26.0, 3.60, 4.60, 10.40), (-8.0, 6.40, 1.10, 11.00),
                         (18.0, 6.40, 1.10, 10.95), (32.0, 5.50, 2.00, 10.20)):
        b.box((0, y, zt - 0.12), (w * 1.36, 6.0, 0.26), "paint2", bevel=0.0, smooth=False)
    for s in (-1, 1):
        # The bright rail along the deck edge, the dark belt line and the chine strake.
        strake(b, BELT, 10.50, 0.60, 0.20, "metal", -24.0, 36.0, s)
        strake(b, BELT, 5.00, 1.90, 0.26, "paint2", -28.0, 38.0, s)
        strake(b, BELT, 6.70, 0.40, 0.30, "metal", -28.0, 38.0, s)
        # Vertical frames across the flank, the weld lines of the armour sections.
        for y in FRAMES:
            w, zb, zt = beam_at(BELT, y)
            x = s * (side_x(w, zb, zt, 7.6) + 0.12)
            b.box((x, y, 7.7), (0.55, 1.10, 6.60), "paint2", bevel=0.0, smooth=False)
            b.box((x + s * 0.30, y, 7.7), (0.22, 1.30, 6.60), "metal", bevel=0.0, smooth=False)
        # Vent panels between the frames: a dark recess with a raised frame.
        for y in (-21.0, -11.0, -1.0, 9.0, 19.0, 29.0):
            w, zb, zt = beam_at(BELT, y)
            x = s * (side_x(w, zb, zt, 8.90) + 0.06)
            b.box((x, y, 8.90), (0.16, 3.00, 1.80), "dark", bevel=0.0, smooth=False)
            b.box((x + s * 0.10, y, 9.95), (0.20, 3.40, 0.24), "metal", bevel=0.0, smooth=False)
            b.box((x + s * 0.10, y, 7.85), (0.20, 3.40, 0.24), "metal", bevel=0.0, smooth=False)
        # Shoulder sponsons: the gun blisters that break the flat topside.
        for y in (-18.0, 2.0, 20.0):
            w, zb, zt = beam_at(BELT, y)
            x = s * (side_x(w, zb, zt, 6.20) + 0.10)
            b.hull([(x, y - 3.0, 5.20), (x + s * 1.30, y - 2.4, 5.20), (x + s * 1.30, y + 2.4, 5.20),
                    (x, y + 3.0, 5.20), (x, y - 2.4, 8.40), (x + s * 0.90, y - 1.8, 8.40),
                    (x + s * 0.90, y + 1.8, 8.40), (x, y + 2.4, 8.40)], "paint2", bevel=0.08)
            b.tube([(x + s * 1.10, y - 0.7, 6.80), (x + s * 1.10, y - 2.4, 6.80)], 0.26, "metal", seg=8)
        # The chine strake, the cable run along the deck edge and the keel light line.
        line = [(s * (w + 0.06), y, zb + 0.16 * (zt - zb)) for y, w, zb, zt in BELT]
        b.tube(line, 0.20, "metal", seg=6)
        pipe(b, [(s * (w * 0.84), y, zt + 0.05) for y, w, zb, zt in BELT[3:]], 0.16,
             "cable", flanges=False, seg=6)
        b.tube([(s * 3.45, -14.0, 1.05), (s * 3.45, 4.0, 0.45), (s * 3.45, 16.0, 0.30),
                (s * 3.15, 26.0, 0.95)], 0.16, "visor", seg=6)
    # The ventral blade under the keel: the keel of a ship that never touches water.
    b.hull([(-0.50, -20.0, 2.00), (0.50, -20.0, 2.00), (0.50, 26.0, 2.40), (-0.50, 26.0, 2.40),
            (-0.30, -18.0, 0.20), (0.30, -18.0, 0.20), (0.30, 24.0, 0.60), (-0.30, 24.0, 0.60)],
           "dark", bevel=0.05)


def prow(b):
    """The armour spear over the foredeck: a knife of plating with the coilgun riding on it."""
    b.hull([(-1.50, -28.0, 9.40), (1.50, -28.0, 9.40), (1.50, -20.0, 9.40), (-1.50, -20.0, 9.40),
            (-0.85, -36.0, 10.70), (0.85, -36.0, 10.70), (0.85, -43.0, 11.40),
            (-0.85, -43.0, 11.40)], "paint2", bevel=0.10)
    b.hull([(-0.48, -36.0, 10.60), (0.48, -36.0, 10.60), (0.48, -42.6, 11.30), (-0.48, -42.6, 11.30),
            (-0.26, -44.4, 11.60), (0.26, -44.4, 11.60), (0.26, -45.8, 11.75), (-0.26, -45.8, 11.75)],
           "metal", bevel=0.05)
    # A tall sensor blade at the very tip: the one vertical line at the bow.
    b.hull([(-0.24, -42.8, 11.30), (0.24, -42.8, 11.30), (0.24, -41.2, 11.30), (-0.24, -41.2, 11.30),
            (-0.15, -42.6, 15.90), (0.15, -42.6, 15.90), (0.15, -41.6, 15.90), (-0.15, -41.6, 15.90)],
           "dark", bevel=0.04)
    b.box((0, -42.15, 15.70), (0.22, 0.18, 0.26), "glow", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.cylinder((s * 0.58, -40.6, 10.60), 0.16, 0.26, "metal", axis="Y", seg=10)
        b.cylinder((s * 0.58, -40.8, 10.60), 0.11, 0.10, "lamp", axis="Y", seg=10)


def emitter(b):
    """The bombardment emitter under the bow: a big lit lens aimed down at the ground.

    It is the reason the ship orbits, so it is the largest single fitting on the hull and the
    brightest: an amber lens inside a cold visor ring, slung under the raked forefoot.
    """
    with b.xf(tr(0.0, -29.0, 4.00) @ rot("X", -30)):
        b.cylinder((0, 0, 1.30), 3.30, 2.60, "paint", axis="Z", seg=16)
        b.cylinder((0, 0, 0.10), 3.70, 0.70, "dark", axis="Z", seg=16)
        b.cylinder((0, 0, -0.34), 3.20, 0.45, "metal", axis="Z", seg=16)
        b.cylinder((0, 0, -0.62), 2.80, 0.30, "glow", axis="Z", seg=16)
        b.cylinder((0, 0, -0.80), 1.35, 0.16, "visor", axis="Z", seg=12)
        # Six clamp arms around the housing, and the warning stripes that mark it.
        for k in range(6):
            a = 2 * math.pi * k / 6
            b.box((3.00 * math.cos(a), 3.00 * math.sin(a), 1.20), (0.60, 0.60, 2.00), "dark",
                  bevel=0.08, seg=1, rot=rot("Z", math.degrees(a)))
        b.cylinder((0, 0, 2.05), 3.36, 0.35, "hazard", axis="Z", seg=16)
    b.tube([(0.0, -23.0, 5.80), (0.0, -27.0, 4.70), (0.0, -29.0, 4.10)], 0.50, "cable", seg=8)
    for s in (-1, 1):
        b.tube([(s * 2.10, -27.6, 4.60), (s * 2.10, -29.4, 3.90)], 0.26, "metal", seg=6)


def coilgun(b):
    """The bow coilgun: a long rail on a pedestal, aimed forward over the prow."""
    b.chamfer_box((0, -26.5, 11.8), (3.6, 5.0, 3.6), 0.55, "paint", bevel=0.10, top=2.8)
    b.cylinder((0, -27.8, 14.0), 1.40, 1.50, "dark", axis="Y", seg=14)
    b.cylinder((0, -28.7, 14.0), 1.00, 0.40, "metal", axis="Y", seg=14)
    a = Vector((0.0, -28.4, 14.0))
    c = Vector((0.0, -42.0, 13.1))
    b.tube([a, c], 0.34, "metal", seg=10)
    for i in range(3):
        p = a.lerp(c, 0.22 + 0.24 * i)
        b.tube([p + Vector((0, 0.48, 0)), p + Vector((0, -0.48, 0))], 0.60, "dark", seg=10)
    b.tube([c, c + Vector((0, -1.30, -0.20))], 0.44, "glow", seg=10)
    b.tube([c, c + Vector((0, -1.55, -0.24))], 0.18, "lamp", seg=8)
    # The feed trunk running back into the hull, and the pylon under the rail.
    b.tube([(0.0, -28.4, 12.3), (0.0, -25.0, 11.1), (0.0, -21.0, 10.4)], 0.42, "cable", seg=8)
    b.hull([(-0.6, -33.0, 9.90), (0.6, -33.0, 9.90), (0.6, -31.6, 9.90), (-0.6, -31.6, 9.90),
            (-0.42, -32.6, 13.4), (0.42, -32.6, 13.4), (0.42, -31.9, 13.4), (-0.42, -31.9, 13.4)],
           "dark", bevel=0.06)


def bridge(b):
    """The bridge tower: a stepped block with a visor band and an open top mast."""
    b.chamfer_box((0, -15.5, 13.6), (5.2, 8.0, 3.6), 0.70, "paint", bevel=0.10, top=4.4)
    b.chamfer_box((0, -16.4, 16.3), (4.0, 5.4, 2.8), 0.55, "paint", bevel=0.10, top=3.0)
    b.box((0, -19.2, 16.1), (3.0, 0.30, 0.60), "visor", bevel=0.0, smooth=False)
    b.box((0, -19.3, 17.2), (3.6, 0.40, 0.24), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 2.05, -16.4, 16.1), (0.25, 3.2, 0.50), "visor", bevel=0.0, smooth=False)
        b.box((s * 2.15, -16.4, 14.8), (0.30, 5.6, 0.35), "metal", bevel=0.0, smooth=False)
        # Ladder rungs up the side of the tower.
        for i in range(4):
            b.box((s * 2.60, -12.6, 13.0 + i * 0.75), (0.12, 0.70, 0.10), "metal",
                  bevel=0.0, smooth=False)
    b.box((0, -17.0, 17.8), (2.4, 3.0, 0.35), "paint2", bevel=0.0, smooth=False)
    b.box((0, -17.0, 18.05), (1.4, 1.8, 0.14), "screen", bevel=0.0, smooth=False)
    mast(b, (0.0, -14.0, 17.9), 2.8, r=0.13, arms=2)


def spine(b):
    """The raised dorsal spine the guns and the sensors stand on."""
    b.hull([(-2.2, -22.0, 9.60), (2.2, -22.0, 9.60), (2.2, 24.0, 9.90), (-2.2, 24.0, 9.90),
            (-2.9, -18.0, 14.00), (2.9, -18.0, 14.00), (2.9, 22.0, 13.20), (-2.9, 22.0, 13.20)],
           "paint", bevel=0.12)
    b.box((0, -1.0, 14.15), (4.4, 38.0, 0.30), "paint2", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 2.12, -1.0, 14.40), (0.22, 37.0, 0.12), "visor", bevel=0.0, smooth=False)
    # Deck fittings along the spine: hatches, a stowage rack.
    for i in range(5):
        y = 3.0 + i * 2.6
        b.box((0.0, y, 14.40), (2.8, 1.6, 0.22), "paint2", bevel=0.0, smooth=False)
        b.box((0.0, y, 14.55), (2.0, 1.0, 0.10), "dark", bevel=0.0, smooth=False)
    b.box((0.0, -7.0, 14.45), (2.0, 1.4, 0.30), "hazard", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 2.2, 17.0, 14.60), (0.9, 4.0, 0.50), "dark", bevel=0.06, seg=1)


def fins(b):
    """Two swept heat wings on each flank, folded up and back off the hull."""
    for y0 in (-1.0, 15.0):
        for s in (-1, 1):
            with b.xf(panel_frame(s, (s * 5.40, y0, 7.90))):
                b.box((2.20, 0.0, 0.0), (4.40, 7.00, 0.34), "metal", bevel=0.0, smooth=False)
                b.box((2.20, 0.0, 0.22), (3.80, 5.90, 0.16), "dark", bevel=0.0, smooth=False)
                for i in range(3):
                    b.box((1.00 + i * 1.20, 0.0, 0.30), (0.20, 6.60, 0.18), "metal",
                          bevel=0.0, smooth=False)
                b.box((4.05, 0.0, 0.30), (0.40, 6.40, 0.30), "visor", bevel=0.0, smooth=False)


def deck(b):
    """The aft deck: a dish, a point-defence turret and the comms mast."""
    b.cylinder((0.0, 5.0, 14.3), 0.50, 1.30, "dark", axis="Z", seg=12)
    b.cylinder((0.0, 5.0, 15.1), 1.40, 0.30, "metal", axis="Z", seg=16)
    b.cylinder((0.0, 5.0, 15.2), 1.24, 0.16, "visor", axis="Z", seg=16)
    # The point-defence turret: a low drum with a stubby twin barrel.
    b.cylinder((0.0, 13.0, 14.3), 1.30, 1.10, "dark", axis="Z", seg=14)
    b.hull([(-1.05, 11.8, 14.8), (1.05, 11.8, 14.8), (1.05, 14.2, 14.8), (-1.05, 14.2, 14.8),
            (-0.75, 12.0, 15.9), (0.75, 12.0, 15.9), (0.75, 14.0, 15.9), (-0.75, 14.0, 15.9)],
           "paint", bevel=0.10)
    for s in (-1, 1):
        b.tube([(s * 0.40, 11.8, 15.3), (s * 0.40, 9.4, 15.1)], 0.16, "metal", seg=8)
        b.tube([(s * 0.40, 9.7, 15.1), (s * 0.40, 9.2, 15.1)], 0.19, "glow", seg=8)
    # The comms mast and its yard arms: the tallest thing on the ship.
    b.tube([(0.0, 21.0, 13.6), (0.0, 21.0, 20.9)], 0.26, "metal", seg=8)
    b.tube([(-2.0, 21.0, 18.6), (2.0, 21.0, 18.6)], 0.14, "metal", seg=6)
    b.tube([(-1.2, 21.0, 17.0), (1.2, 21.0, 17.0)], 0.11, "metal", seg=6)
    b.cylinder((0.0, 21.0, 21.3), 0.32, 0.70, "glow", axis="Z", seg=10)
    for s in (-1, 1):
        b.cylinder((s * 2.0, 21.0, 18.6), 0.24, 0.30, "visor", axis="X", seg=10)
        b.cylinder((s * 1.2, 21.0, 17.0), 0.20, 0.26, "visor", axis="X", seg=10)


def stern(b):
    """The engine block: three thrusters, a heat shield and the canted tail fins."""
    b.hull([(-4.20, 28.0, 3.20), (4.20, 28.0, 3.20), (4.20, 41.0, 3.20), (-4.20, 41.0, 3.20),
            (-3.60, 29.0, 9.80), (3.60, 29.0, 9.80), (3.60, 40.0, 9.20), (-3.60, 40.0, 9.20)],
           "dark", bevel=0.14)
    for i in range(4):
        b.box((0.0, 30.0 + i * 2.6, 9.90), (5.8, 0.35, 0.90), "metal", bevel=0.0, smooth=False)
    b.box((0.0, 41.2, 6.6), (4.0, 0.35, 0.50), "visor", bevel=0.0, smooth=False)
    for x in (-2.6, 0.0, 2.6):
        b.nozzle((x, 40.6, 5.8), 0.95, 1.60, 4.2, "dark", inner="thrust", axis="Y", seg=12)
        b.box((x, 40.0, 7.5), (2.0, 0.30, 0.24), "metal", bevel=0.0, smooth=False)
    # The canted tail fins: the one piece of vertical surface the ship needs for its silhouette.
    for s in (-1, 1):
        b.hull([(s * 2.20, 27.0, 7.80), (s * 3.80, 27.0, 7.80), (s * 3.80, 39.5, 7.80), (s * 2.20, 39.5, 7.80),
                (s * 2.60, 28.5, 17.40), (s * 6.60, 28.5, 15.40), (s * 6.60, 37.5, 11.20), (s * 2.60, 37.5, 13.20)],
               "paint", bevel=0.12)
        b.box((s * 5.60, 32.0, 13.60), (0.30, 3.4, 0.60), "visor", bevel=0.0, smooth=False)


def build(b):
    hull_body(b)
    prow(b)
    emitter(b)
    coilgun(b)
    bridge(b)
    spine(b)
    fins(b)
    deck(b)
    stern(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.frigate", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=3.0, max_edge=12.0)


run(main)
