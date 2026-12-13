"""轨道驱逐舰 (docs/04 §7 轨道战舰): the orbital destroyer, 180 m long, 40 m wide and 40 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/destroyer.py -- [out.glb]

A middle-class warship: long keel, heavy spine, more guns than the escort and a bigger mouth. A dark
keel beam carries a painted armour belt the whole length of the hull, ribbed with vertical frames and
a belt line, and a wide deck of stepped superstructure sits on top of it. The main gun runs along the
spine on three pylons, two secondary turrets sit fore and aft of it, a grid of launch wells is cut into
the after deck, and two big heat wings stand open from each flank. Four thrusters push from the stern.
Under the bow hangs the bombardment emitter, twice the size of the frigate's lens and just as bright.
Team paint covers the belt, the machinery is dark, and the emitter is the brightest thing aboard.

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

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/destroyer.glb")
SEED = 2402
RADIUS = 80
HEIGHT = 40

# The armour belt, bow first: (y, half beam, bottom z, deck z).
BELT = [
    (-90.0, 0.60, 16.00, 17.60),
    (-78.0, 3.00, 13.00, 18.60),
    (-64.0, 6.00, 10.00, 20.00),
    (-48.0, 9.50, 7.00, 21.50),
    (-28.0, 12.20, 3.00, 22.50),
    (-6.0, 13.00, 0.00, 23.00),
    (18.0, 13.00, 0.00, 23.00),
    (40.0, 12.40, 1.50, 22.40),
    (62.0, 11.00, 4.00, 20.50),
    (80.0, 9.20, 7.00, 18.00),
    (88.0, 8.00, 9.00, 16.00),
]
# The keel beam under it: (y, half beam, bottom z, top z).
KEEL = [
    (-89.0, 0.50, 15.40, 16.40),
    (-78.0, 1.60, 12.20, 14.00),
    (-64.0, 3.20, 9.00, 12.00),
    (-48.0, 5.00, 6.00, 10.00),
    (-28.0, 7.00, 2.00, 7.00),
    (-6.0, 7.60, 0.00, 4.00),
    (18.0, 7.60, 0.00, 4.00),
    (40.0, 7.00, 1.00, 5.00),
    (62.0, 6.00, 3.50, 6.50),
    (80.0, 5.00, 6.50, 8.00),
    (87.0, 4.20, 8.50, 9.50),
]
# The vertical frames that rib the flank.
FRAMES = (-64.0, -43.0, -22.0, -6.0, 10.0, 26.0, 42.0, 62.0)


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
    """One cross-section: a flat bottom, a low hard chine and a narrow deck."""
    zc = zb + 0.16 * (zt - zb)
    pts = [(-w * 0.52, zb), (w * 0.52, zb), (w, zc), (w * 0.74, zt),
           (-w * 0.74, zt), (-w, zc)]
    return [(x, y, z) for x, z in pts]


def side_x(w, zb, zt, z):
    """Where the flank stands at height z, between the chine and the deck edge."""
    zc = zb + 0.16 * (zt - zb)
    if z <= zc:
        return w
    if z >= zt:
        return w * 0.74
    t = (z - zc) / (zt - zc)
    return w + (w * 0.74 - w) * t


def beam_at(stations, y):
    """The half beam, bottom z and deck z of the hull at station y."""
    lo, hi = stations[0], stations[-1]
    for i in range(len(stations) - 1):
        if stations[i][0] <= y <= stations[i + 1][0]:
            lo, hi = stations[i], stations[i + 1]
            break
    t = 0.0 if hi[0] == lo[0] else (y - lo[0]) / (hi[0] - lo[0])
    return (lo[1] + (hi[1] - lo[1]) * t, lo[2] + (hi[2] - lo[2]) * t, lo[3] + (hi[3] - lo[3]) * t)


def loft(b, stations, mat, groups, bevel=0.10):
    """Loft a station list through overlapping sections so the armour reads in blocks."""
    for group in groups:
        pts = []
        for y, w, zb, zt in group:
            pts += section(y, w, zb, zt)
        b.hull(pts, mat, bevel=bevel)


def strake(b, stations, z, h, out, mat, y0=-90.0, y1=90.0, s=1):
    """A raised rib running along the flank at height z, following the taper of the hull."""
    pts = []
    for y, w, zb, zt in stations:
        if not (y0 <= y <= y1):
            continue
        x = s * (side_x(w, zb, zt, z) + out)
        pts += [(x, y, z - h / 2), (x, y, z + h / 2),
                (x + s * out * 0.5, y, z + h / 2), (x + s * out * 0.5, y, z - h / 2)]
    if len(pts) >= 8:
        b.hull(pts, mat, bevel=0.03)


def hull_body(b):
    """The dark keel beam and the painted belt above it."""
    loft(b, KEEL, "dark", [KEEL[0:4], KEEL[2:6], KEEL[4:8], KEEL[7:11]], bevel=0.12)
    loft(b, BELT, "paint", [BELT[0:4], BELT[2:6], BELT[4:8], BELT[7:11]])
    # The deck cap that closes the top of the belt.
    for y, w, zb, zt in ((-60.0, 7.00, 8.60, 20.80), (-34.0, 11.60, 2.20, 22.70),
                         (0.0, 13.00, 0.00, 23.00), (34.0, 12.60, 1.10, 22.60),
                         (66.0, 10.60, 4.30, 20.20)):
        b.box((0, y, zt - 0.20), (w * 1.52, 14.0, 0.40), "paint2", bevel=0.0, smooth=False)
    for s in (-1, 1):
        # The bright rail along the deck edge, the dark belt line and the chine trim.
        strake(b, BELT, 22.00, 0.80, 0.30, "metal", -50.0, 74.0, s)
        strake(b, BELT, 9.00, 3.20, 0.40, "paint2", -62.0, 80.0, s)
        strake(b, BELT, 12.40, 0.60, 0.45, "metal", -62.0, 80.0, s)
        # Vertical frames across the flank, the weld lines of the armour sections.
        for y in FRAMES:
            w, zb, zt = beam_at(BELT, y)
            x = s * (side_x(w, zb, zt, 14.0) + 0.20)
            b.box((x, y, 15.0), (0.90, 1.80, 11.00), "paint2", bevel=0.0, smooth=False)
            b.box((x + s * 0.48, y, 15.0), (0.36, 2.10, 11.00), "metal", bevel=0.0, smooth=False)
        # Vent panels between the frames: a dark recess with a raised frame.
        for y in (-50.0, -22.0, 6.0, 34.0, 60.0):
            w, zb, zt = beam_at(BELT, y)
            x = s * (side_x(w, zb, zt, 18.00) + 0.10)
            b.box((x, y, 18.00), (0.24, 7.00, 3.20), "dark", bevel=0.0, smooth=False)
            b.box((x + s * 0.14, y, 19.90), (0.30, 7.60, 0.40), "metal", bevel=0.0, smooth=False)
            b.box((x + s * 0.14, y, 16.10), (0.30, 7.60, 0.40), "metal", bevel=0.0, smooth=False)
        # The chine strake, the cable run along the deck edge and the keel light line.
        line = [(s * (w + 0.10), y, zb + 0.16 * (zt - zb)) for y, w, zb, zt in BELT]
        b.tube(line, 0.32, "metal", seg=6)
        pipe(b, [(s * (w * 0.78), y, zt + 0.10) for y, w, zb, zt in BELT[3:]], 0.24,
             "cable", flanges=False, seg=6)
        b.tube([(s * 7.40, -28.0, 2.60), (s * 7.60, -6.0, 0.60), (s * 7.60, 18.0, 0.60),
                (s * 7.00, 40.0, 1.60)], 0.26, "visor", seg=6)
    # The ventral blade under the keel: the keel of a ship that never touches water.
    b.hull([(-0.90, -40.0, 4.00), (0.90, -40.0, 4.00), (0.90, 44.0, 4.60), (-0.90, 44.0, 4.60),
            (-0.50, -36.0, 0.30), (0.50, -36.0, 0.30), (0.50, 40.0, 0.90), (-0.50, 40.0, 0.90)],
           "dark", bevel=0.08)


def prow(b):
    """The bow: an armour spear with the heavy gun barrel running over it."""
    b.hull([(-3.20, -70.0, 18.60), (3.20, -70.0, 18.60), (3.20, -54.0, 18.60), (-3.20, -54.0, 18.60),
            (-1.80, -80.0, 20.40), (1.80, -80.0, 20.40), (1.80, -86.0, 21.20),
            (-1.80, -86.0, 21.20)], "paint2", bevel=0.16)
    b.hull([(-0.90, -80.0, 20.30), (0.90, -80.0, 20.30), (0.90, -85.0, 21.10), (-0.90, -85.0, 21.10),
            (-0.50, -86.6, 21.40), (0.50, -86.6, 21.40), (0.50, -88.2, 21.60), (-0.50, -88.2, 21.60)],
           "metal", bevel=0.08)
    # A tall sensor blade at the very tip.
    b.hull([(-0.50, -84.4, 21.10), (0.50, -84.4, 21.10), (0.50, -82.0, 21.10), (-0.50, -82.0, 21.10),
            (-0.30, -84.2, 26.50), (0.30, -84.2, 26.50), (0.30, -82.8, 26.50), (-0.30, -82.8, 26.50)],
           "dark", bevel=0.06)
    b.box((0, -83.5, 26.20), (0.44, 0.34, 0.50), "glow", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.cylinder((s * 1.10, -81.0, 21.00), 0.30, 0.50, "metal", axis="Y", seg=10)
        b.cylinder((s * 1.10, -81.3, 21.00), 0.20, 0.18, "lamp", axis="Y", seg=10)


def emitter(b):
    """The bombardment emitter under the bow: a lit lens aimed down at the ground."""
    with b.xf(tr(0.0, -68.0, 9.00) @ rot("X", -28)):
        b.cylinder((0, 0, 2.20), 4.80, 4.40, "paint", axis="Z", seg=16)
        b.cylinder((0, 0, 0.10), 5.40, 1.10, "dark", axis="Z", seg=16)
        b.cylinder((0, 0, -0.52), 4.60, 0.70, "metal", axis="Z", seg=16)
        b.cylinder((0, 0, -0.94), 4.00, 0.50, "glow", axis="Z", seg=16)
        b.cylinder((0, 0, -1.22), 1.90, 0.26, "visor", axis="Z", seg=12)
        # Eight clamp arms around the housing, and the warning stripes that mark it.
        for k in range(8):
            a = 2 * math.pi * k / 8
            b.box((4.40 * math.cos(a), 4.40 * math.sin(a), 2.10), (0.90, 0.90, 3.60), "dark",
                  bevel=0.10, seg=1, rot=rot("Z", math.degrees(a)))
        b.cylinder((0, 0, 3.60), 4.90, 0.55, "hazard", axis="Z", seg=16)
    b.tube([(0.0, -54.0, 11.40), (0.0, -62.0, 10.00), (0.0, -68.0, 9.10)], 0.80, "cable", seg=8)
    for s in (-1, 1):
        b.tube([(s * 3.00, -64.0, 10.00), (s * 3.00, -68.4, 8.40)], 0.40, "metal", seg=6)


def main_gun(b):
    """The heavy main gun: a long rail along the spine on three pylons."""
    # The gun house on the foredeck.
    b.hull([(-6.00, -56.0, 22.00), (6.00, -56.0, 22.00), (6.00, -30.0, 22.00), (-6.00, -30.0, 22.00),
            (-4.60, -52.0, 27.00), (4.60, -52.0, 27.00), (4.60, -34.0, 27.00), (-4.60, -34.0, 27.00)],
           "paint", bevel=0.16)
    b.box((0, -34.5, 27.20), (7.00, 1.20, 0.60), "paint2", bevel=0.0, smooth=False)
    b.box((0, -34.6, 27.55), (4.60, 0.90, 0.20), "screen", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 4.70, -43.0, 26.40), (0.40, 16.00, 0.50), "visor", bevel=0.0, smooth=False)
    # The rail itself: six cooling collars between the breech and the muzzle.
    a = Vector((0.0, -52.0, 28.60))
    c = Vector((0.0, -84.0, 27.40))
    b.tube([a, c], 1.05, "metal", seg=12)
    for i in range(5):
        p = a.lerp(c, 0.10 + 0.185 * i)
        b.tube([p + Vector((0, 1.30, 0)), p + Vector((0, -1.30, 0))], 1.70, "dark", seg=12)
    b.tube([c, c + Vector((0, -3.40, -0.45))], 1.35, "glow", seg=12)
    b.tube([c, c + Vector((0, -4.10, -0.55))], 0.52, "lamp", seg=8)
    # The pylons that carry the rail over the bow.
    for y, top in ((-62.0, 28.30), (-72.0, 28.00)):
        w, zb, zt = beam_at(BELT, y)
        b.hull([(-1.60, y - 1.60, zt - 4.0), (1.60, y - 1.60, zt - 4.0), (1.60, y + 1.60, zt - 4.0),
                (-1.60, y + 1.60, zt - 4.0), (-1.10, y - 1.10, top), (1.10, y - 1.10, top),
                (1.10, y + 1.10, top), (-1.10, y + 1.10, top)], "dark", bevel=0.10)
        b.tube([(0.0, y + 1.2, zt - 1.0), (0.0, y + 1.2, top - 0.6)], 0.42, "cable", seg=8)
    # The breech block and the recoil cylinders.
    b.cylinder((0, -51.0, 28.60), 2.10, 3.40, "dark", axis="Y", seg=16)
    b.cylinder((0, -52.9, 28.60), 1.55, 0.60, "metal", axis="Y", seg=16)
    for s in (-1, 1):
        b.tube([(s * 2.20, -50.0, 27.60), (s * 2.20, -42.0, 27.60)], 0.44, "metal", seg=8)


def turret(b, y, scale=1.0, mat="paint"):
    """A secondary turret: a ring, a faceted house and a twin barrel."""
    s = scale
    b.cylinder((0, y, 23.60), 3.40 * s, 1.60 * s, "dark", axis="Z", seg=16)
    b.cylinder((0, y, 24.50 * s + 23.60 * (1 - s)), 3.00 * s, 0.40, "metal", axis="Z", seg=16)
    b.hull([(-2.80 * s, y - 3.40 * s, 24.40), (2.80 * s, y - 3.40 * s, 24.40),
            (2.80 * s, y + 3.40 * s, 24.40), (-2.80 * s, y + 3.40 * s, 24.40),
            (-2.10 * s, y - 2.60 * s, 27.60 * s + 24.40 * (1 - s)), (2.10 * s, y - 2.60 * s, 27.60 * s + 24.40 * (1 - s)),
            (2.10 * s, y + 2.60 * s, 27.60 * s + 24.40 * (1 - s)), (-2.10 * s, y + 2.60 * s, 27.60 * s + 24.40 * (1 - s))],
           mat, bevel=0.12)
    b.cylinder((0, y - 3.30 * s, 25.80 * s + 24.40 * (1 - s)), 1.55 * s, 1.30 * s, "dark", axis="Y", seg=14)
    for sx in (-1, 1):
        b.tube([(sx * 0.70 * s, y - 3.60 * s, 25.80 * s + 24.40 * (1 - s)),
                (sx * 0.70 * s, y - 11.00 * s, 25.40 * s + 24.40 * (1 - s))], 0.42 * s, "metal", seg=10)
        b.tube([(sx * 0.70 * s, y - 11.40 * s, 25.40 * s + 24.40 * (1 - s)),
                (sx * 0.70 * s, y - 12.40 * s, 25.30 * s + 24.40 * (1 - s))], 0.50 * s, "glow", seg=10)
    b.box((0, y - 3.35 * s, 26.60 * s + 24.40 * (1 - s)), (2.40 * s, 0.30, 0.45), "visor",
          bevel=0.0, smooth=False)


def superstructure(b):
    """The stepped deck: the bridge tower, the raised wing root and the aft house."""
    # The bridge tower, three steps up.
    b.chamfer_box((0, -22.0, 25.60), (11.00, 16.00, 5.60), 1.20, "paint", bevel=0.16, top=9.00)
    b.chamfer_box((0, -24.0, 30.00), (8.60, 11.00, 4.40), 0.90, "paint", bevel=0.14, top=6.80)
    b.chamfer_box((0, -25.0, 33.40), (6.40, 7.00, 3.40), 0.70, "paint", bevel=0.12, top=4.80)
    b.box((0, -28.6, 29.60), (7.20, 0.40, 1.10), "visor", bevel=0.0, smooth=False)
    b.box((0, -28.7, 31.10), (8.20, 0.50, 0.40), "metal", bevel=0.0, smooth=False)
    b.box((0, -28.6, 33.20), (4.60, 0.40, 0.90), "visor", bevel=0.0, smooth=False)
    b.box((0, -28.7, 34.40), (5.60, 0.50, 0.35), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 4.40, -24.0, 29.60), (0.40, 8.00, 0.90), "visor", bevel=0.0, smooth=False)
        b.box((s * 4.50, -24.0, 27.90), (0.50, 12.00, 0.50), "metal", bevel=0.0, smooth=False)
        b.box((s * 3.30, -25.0, 33.20), (0.35, 5.00, 0.80), "visor", bevel=0.0, smooth=False)
        # Ladder rungs up the side of the tower.
        for i in range(4):
            b.box((s * 5.40, -15.0, 23.40 + i * 1.60), (0.20, 1.20, 0.16), "metal",
                  bevel=0.0, smooth=False)
    b.box((0, -26.0, 35.40), (5.00, 5.00, 0.60), "paint2", bevel=0.0, smooth=False)
    b.box((0, -26.0, 35.80), (3.00, 3.00, 0.20), "screen", bevel=0.0, smooth=False)
    mast(b, (0.0, -22.0, 35.6), 4.0, r=0.24, arms=3)
    # The aft house: the operations block behind the tower.
    b.hull([(-8.00, 6.00, 23.00), (8.00, 6.00, 23.00), (8.00, 30.00, 23.00), (-8.00, 30.00, 23.00),
            (-7.00, 8.00, 28.00), (7.00, 8.00, 28.00), (7.00, 28.00, 28.00), (-7.00, 28.00, 28.00)],
           "paint", bevel=0.16)
    b.box((0, 18.0, 28.20), (12.00, 18.00, 0.50), "paint2", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 6.60, 18.0, 28.55), (0.45, 16.00, 0.30), "visor", bevel=0.0, smooth=False)
    for i in range(3):
        b.box((0.0, 12.0 + i * 6.0, 28.40), (4.00, 3.00, 0.60), "dark", bevel=0.06, seg=1)


def launch_wells(b):
    """The launch wells: a grid of open cells cut into the after deck."""
    for ix in range(4):
        for iz in range(3):
            x = -6.30 + ix * 4.20
            y = 34.0 + iz * 5.40
            b.box((x, y, 23.30), (3.60, 4.60, 0.90), "dark", bevel=0.0, smooth=False)
            b.box((x, y, 23.75), (3.00, 4.00, 0.24), "glow", bevel=0.0, smooth=False)
            b.box((x, y - 2.40, 23.60), (4.00, 0.30, 0.80), "metal", bevel=0.0, smooth=False)
    # The handling gantry over the wells.
    for s in (-1, 1):
        b.hull([(s * 8.20, 30.0, 23.00), (s * 9.00, 30.0, 23.00), (s * 9.00, 50.0, 23.00),
                (s * 8.20, 50.0, 23.00), (s * 8.40, 31.0, 27.60), (s * 8.80, 31.0, 27.60),
                (s * 8.80, 49.0, 27.60), (s * 8.40, 49.0, 27.60)], "dark", bevel=0.08)
    b.box((0, 40.0, 27.80), (17.60, 2.00, 0.60), "dark", bevel=0.0, smooth=False)
    b.box((0, 40.0, 28.20), (16.00, 1.20, 0.30), "visor", bevel=0.0, smooth=False)


def wings(b):
    """Two big heat wings on each flank, stood open like cooling fins."""
    for y0 in (-14.0, 26.0):
        for s in (-1, 1):
            with b.xf(panel_frame(s, (s * 11.50, y0, 11.00), yaw=24.0, tilt=15.0)):
                b.box((3.40, 0.0, 0.0), (6.80, 16.00, 0.70), "metal", bevel=0.0, smooth=False)
                b.box((3.40, 0.0, 0.45), (5.80, 14.00, 0.30), "dark", bevel=0.0, smooth=False)
                for i in range(4):
                    b.box((1.20 + i * 1.40, 0.0, 0.60), (0.36, 15.20, 0.34), "metal",
                          bevel=0.0, smooth=False)
                b.box((6.50, 0.0, 0.40), (0.50, 15.00, 0.90), "visor", bevel=0.0, smooth=False)
            b.hull([(s * 11.60, y0 - 8.00, 7.00), (s * 13.40, y0 - 7.20, 7.00),
                    (s * 13.40, y0 + 7.20, 7.00), (s * 11.60, y0 + 8.00, 7.00),
                    (s * 11.60, y0 - 7.20, 13.40), (s * 12.80, y0 - 6.60, 13.40),
                    (s * 12.80, y0 + 6.60, 13.40), (s * 11.60, y0 + 7.20, 13.40)],
                   "paint2", bevel=0.10)


def stern(b):
    """The engine block: four thrusters, a heat shield and the canted tail fins."""
    b.hull([(-8.60, 60.0, 6.00), (8.60, 60.0, 6.00), (8.60, 84.0, 6.00), (-8.60, 84.0, 6.00),
            (-7.60, 62.0, 19.00), (7.60, 62.0, 19.00), (7.60, 82.0, 17.00), (-7.60, 82.0, 17.00)],
           "dark", bevel=0.20)
    for i in range(6):
        b.box((0.0, 62.0 + i * 3.6, 19.10), (12.00, 0.50, 1.40), "metal", bevel=0.0, smooth=False)
    b.box((0.0, 84.2, 13.00), (7.00, 0.50, 0.80), "visor", bevel=0.0, smooth=False)
    for x in (-6.60, -2.20, 2.20, 6.60):
        b.nozzle((x, 83.0, 11.50), 1.60, 2.70, 7.00, "dark", inner="thrust", axis="Y", seg=12)
        b.box((x, 82.2, 14.60), (3.20, 0.50, 0.40), "metal", bevel=0.0, smooth=False)
    # The canted tail fins.
    for s in (-1, 1):
        b.hull([(s * 4.60, 60.0, 14.00), (s * 7.60, 60.0, 14.00), (s * 7.60, 80.0, 14.00), (s * 4.60, 80.0, 14.00),
                (s * 5.40, 62.0, 33.00), (s * 13.60, 62.0, 29.00), (s * 13.60, 76.0, 22.00), (s * 5.40, 76.0, 26.00)],
               "paint", bevel=0.18)
        b.box((s * 11.60, 67.0, 26.60), (0.50, 6.00, 1.00), "visor", bevel=0.0, smooth=False)
    # The aft comms mast.
    b.tube([(0.0, 56.0, 28.20), (0.0, 56.0, 38.00)], 0.45, "metal", seg=8)
    b.tube([(-3.40, 56.0, 35.00), (3.40, 56.0, 35.00)], 0.24, "metal", seg=6)
    b.cylinder((0.0, 56.0, 38.60), 0.55, 1.20, "glow", axis="Z", seg=10)
    for s in (-1, 1):
        b.cylinder((s * 3.40, 56.0, 35.00), 0.42, 0.50, "visor", axis="X", seg=10)


def build(b):
    hull_body(b)
    prow(b)
    emitter(b)
    main_gun(b)
    superstructure(b)
    turret(b, -46.0, 0.80)
    turret(b, 12.0, 1.00)
    turret(b, 54.0, 0.85)
    launch_wells(b)
    wings(b)
    stern(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.destroyer", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=6.0, max_edge=30.0)


run(main)
