"""轨道巡洋舰 (docs/04 §7 轨道战舰): the orbital cruiser, 420 m long, 90 m wide and 70 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/cruiser.py -- [out.glb]

A capital ship: a thick armoured hull that does not taper much, a stepped tower of four tiers, hangar
bays cut into both flanks, a fore main turret, two flanking turrets and a centreline gun, and two wide
heat sails standing open off the shoulders. Under the bow hangs a flared chin pod carrying the
bombardment array: four lit lenses the size of a football pitch, aimed down at the ground. Three
sensor masts stand on the spine and six thrusters push from the stern. Team paint covers the hull, the
machinery is dark, and the array is the brightest thing aboard.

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

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/cruiser.glb")
SEED = 2403
RADIUS = 180
HEIGHT = 70

# The armour belt, bow first: (y, half beam, bottom z, deck z).
BELT = [
    (-210.0, 1.20, 26.00, 28.00),
    (-190.0, 5.00, 22.00, 29.50),
    (-165.0, 10.00, 17.00, 31.00),
    (-135.0, 16.00, 11.00, 32.50),
    (-100.0, 20.50, 5.00, 33.50),
    (-60.0, 22.00, 0.00, 34.00),
    (-10.0, 22.00, 0.00, 34.00),
    (40.0, 21.50, 1.00, 33.50),
    (90.0, 20.00, 3.50, 32.00),
    (140.0, 18.00, 7.00, 30.00),
    (180.0, 16.00, 11.00, 28.00),
    (205.0, 14.00, 14.00, 25.00),
]
# The keel beam under it: (y, half beam, bottom z, top z).
KEEL = [
    (-208.0, 1.00, 25.00, 27.00),
    (-190.0, 2.50, 21.00, 24.00),
    (-165.0, 5.00, 16.00, 20.00),
    (-135.0, 8.50, 10.00, 14.50),
    (-100.0, 11.50, 4.00, 8.50),
    (-60.0, 13.00, 0.00, 5.00),
    (-10.0, 13.00, 0.00, 5.00),
    (40.0, 12.50, 0.50, 6.00),
    (90.0, 11.00, 3.00, 7.50),
    (140.0, 9.50, 6.00, 9.50),
    (180.0, 8.00, 10.00, 12.00),
    (204.0, 7.00, 13.00, 14.50),
]
# The vertical frames that rib the flank.
FRAMES = (-150.0, -120.0, -90.0, -60.0, -30.0, 0.0, 30.0, 60.0, 90.0, 120.0, 150.0, 180.0)


def panel_frame(s, root, yaw=16.0, tilt=35.0):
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
    """One cross-section: a flat bottom, a hard chine and a deck."""
    zc = zb + 0.14 * (zt - zb)
    pts = [(-w * 0.54, zb), (w * 0.54, zb), (w, zc), (w * 0.80, zt),
           (-w * 0.80, zt), (-w, zc)]
    return [(x, y, z) for x, z in pts]


def side_x(w, zb, zt, z):
    """Where the flank stands at height z, between the chine and the deck edge."""
    zc = zb + 0.14 * (zt - zb)
    if z <= zc:
        return w
    if z >= zt:
        return w * 0.80
    t = (z - zc) / (zt - zc)
    return w + (w * 0.80 - w) * t


def beam_at(stations, y):
    """The half beam, bottom z and deck z of the hull at station y."""
    lo, hi = stations[0], stations[-1]
    for i in range(len(stations) - 1):
        if stations[i][0] <= y <= stations[i + 1][0]:
            lo, hi = stations[i], stations[i + 1]
            break
    t = 0.0 if hi[0] == lo[0] else (y - lo[0]) / (hi[0] - lo[0])
    return (lo[1] + (hi[1] - lo[1]) * t, lo[2] + (hi[2] - lo[2]) * t, lo[3] + (hi[3] - lo[3]) * t)


def loft(b, stations, mat, groups, bevel=0.14):
    """Loft a station list through overlapping sections so the armour reads in blocks."""
    for group in groups:
        pts = []
        for y, w, zb, zt in group:
            pts += section(y, w, zb, zt)
        b.hull(pts, mat, bevel=bevel)


def strake(b, stations, z, h, out, mat, y0=-210.0, y1=210.0, s=1):
    """A raised rib running along the flank at height z, following the taper of the hull."""
    pts = []
    for y, w, zb, zt in stations:
        if not (y0 <= y <= y1):
            continue
        x = s * (side_x(w, zb, zt, z) + out)
        pts += [(x, y, z - h / 2), (x, y, z + h / 2),
                (x + s * out * 0.5, y, z + h / 2), (x + s * out * 0.5, y, z - h / 2)]
    if len(pts) >= 8:
        b.hull(pts, mat, bevel=0.04)


def hull_body(b):
    """The dark keel beam and the painted belt above it."""
    loft(b, KEEL, "dark", [KEEL[0:4], KEEL[2:6], KEEL[4:8], KEEL[8:12]], bevel=0.16)
    loft(b, BELT, "paint", [BELT[0:4], BELT[2:6], BELT[4:8], BELT[8:12]])
    # The deck cap that closes the top of the belt.
    for y, w, zb, zt in ((-150.0, 14.00, 15.00, 31.80), (-80.0, 21.20, 2.50, 33.80),
                         (0.0, 22.00, 0.00, 34.00), (80.0, 20.60, 2.60, 32.80),
                         (160.0, 17.00, 8.50, 29.20)):
        b.box((0, y, zt - 0.30), (w * 1.62, 40.0, 0.60), "paint2", bevel=0.0, smooth=False)
    for s in (-1, 1):
        # The bright rail along the deck edge, the dark belt line and the chine trim.
        strake(b, BELT, 32.40, 1.20, 0.40, "metal", -120.0, 160.0, s)
        strake(b, BELT, 13.00, 4.60, 0.55, "paint2", -150.0, 180.0, s)
        strake(b, BELT, 18.50, 0.90, 0.60, "metal", -150.0, 180.0, s)
        # Vertical frames across the flank, the weld lines of the armour sections.
        for y in FRAMES:
            w, zb, zt = beam_at(BELT, y)
            x = s * (side_x(w, zb, zt, 20.0) + 0.30)
            b.box((x, y, 21.00), (1.30, 2.60, 17.00), "paint2", bevel=0.0, smooth=False)
            b.box((x + s * 0.70, y, 21.00), (0.50, 3.00, 17.00), "metal", bevel=0.0, smooth=False)
        # Vent panels between the frames: a dark recess with a raised frame.
        for y in (-135.0, -75.0, -15.0, 45.0, 105.0, 165.0):
            w, zb, zt = beam_at(BELT, y)
            x = s * (side_x(w, zb, zt, 26.00) + 0.15)
            b.box((x, y, 26.00), (0.40, 12.00, 6.00), "dark", bevel=0.0, smooth=False)
            b.box((x + s * 0.24, y, 29.30), (0.50, 13.00, 0.70), "metal", bevel=0.0, smooth=False)
            b.box((x + s * 0.24, y, 22.70), (0.50, 13.00, 0.70), "metal", bevel=0.0, smooth=False)
        # The chine strake, the cable run along the deck edge and the keel light line.
        line = [(s * (w + 0.16), y, zb + 0.14 * (zt - zb)) for y, w, zb, zt in BELT]
        b.tube(line, 0.50, "metal", seg=6)
        pipe(b, [(s * (w * 0.82), y, zt + 0.14) for y, w, zb, zt in BELT[3:]], 0.34,
             "cable", flanges=False, seg=6)
        b.tube([(s * 12.80, -60.0, 4.60), (s * 13.00, -10.0, 1.20), (s * 12.50, 40.0, 1.60),
                (s * 11.00, 90.0, 3.60)], 0.40, "visor", seg=6)
    # The ventral blade under the keel.
    b.hull([(-1.60, -90.0, 7.00), (1.60, -90.0, 7.00), (1.60, 80.0, 8.00), (-1.60, 80.0, 8.00),
            (-0.80, -80.0, 0.30), (0.80, -80.0, 0.30), (0.80, 70.0, 1.30), (-0.80, 70.0, 1.30)],
           "dark", bevel=0.12)


def hangars(b):
    """The hangar bays: a dark mouth with a heavy frame on each flank."""
    for s in (-1, 1):
        for y0, length in ((-70.0, 44.0), (16.0, 44.0)):
            w, zb, zt = beam_at(BELT, y0 + length / 2)
            xs = s * (side_x(w, zb, zt, 24.0) + 0.20)
            b.box((xs, y0 + length / 2, 24.0), (1.60, length, 12.00), "dark", bevel=0.0, smooth=False)
            b.box((xs + s * 0.70, y0 + length / 2, 30.60), (2.20, length + 4.00, 1.60), "metal",
                  bevel=0.0, smooth=False)
            b.box((xs + s * 0.70, y0 + length / 2, 17.40), (2.20, length + 4.00, 1.60), "metal",
                  bevel=0.0, smooth=False)
            for yy in (y0 - 1.20, y0 + length + 1.20):
                b.box((xs + s * 0.70, yy, 24.0), (2.20, 2.40, 14.80), "metal", bevel=0.0, smooth=False)
            # The lit interior of the bay and the gantry rail in front of it.
            b.box((xs - s * 1.60, y0 + length / 2, 17.90), (0.40, length - 6.00, 0.70), "visor",
                  bevel=0.0, smooth=False)
            b.box((xs + s * 1.40, y0 + length / 2, 32.00), (0.60, length, 0.60), "visor",
                  bevel=0.0, smooth=False)
            b.box((xs + s * 1.10, y0 + length / 2, 30.40), (3.40, 3.40, 1.20), "dark",
                  bevel=0.10, seg=1)


def chin(b):
    """The chin pod under the bow and the bombardment array it carries."""
    # The flared pod that carries the array: it widens as it drops away from the forefoot.
    b.hull([(-9.00, -184.0, 22.00), (9.00, -184.0, 22.00), (9.00, -148.0, 16.00), (-9.00, -148.0, 16.00),
            (-15.00, -198.0, 4.00), (15.00, -198.0, 4.00), (15.00, -168.0, 3.00), (-15.00, -168.0, 3.00)],
           "paint", bevel=0.26)
    b.hull([(-13.00, -196.0, 5.00), (13.00, -196.0, 5.00), (13.00, -170.0, 4.00), (-13.00, -170.0, 4.00),
            (-14.00, -192.0, 1.60), (14.00, -192.0, 1.60), (14.00, -174.0, 1.20), (-14.00, -174.0, 1.20)],
           "dark", bevel=0.16)
    # The array: four lenses on the raked front face of the pod, aimed down and forward.
    with b.xf(tr(0.0, -190.0, 11.50) @ rot("X", -40)):
        b.box((0, 0, 2.00), (30.00, 26.00, 3.00), "metal", bevel=0.20, seg=1)
        b.box((0, 0, 4.00), (28.00, 24.00, 1.00), "paint2", bevel=0.0, smooth=False)
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = sx * 7.20, sy * 6.20
                b.cylinder((x, y, 0.60), 5.60, 1.80, "dark", axis="Z", seg=16)
                b.cylinder((x, y, -0.55), 4.90, 0.70, "metal", axis="Z", seg=16)
                b.cylinder((x, y, -1.05), 4.20, 0.60, "glow", axis="Z", seg=16)
                b.cylinder((x, y, -1.45), 1.80, 0.30, "visor", axis="Z", seg=12)
        # The warning band on the frame.
        b.box((0, 0, 4.70), (29.00, 25.00, 0.60), "hazard", bevel=0.0, smooth=False)
    b.tube([(-15.00, -150.0, 13.00), (-14.00, -158.0, 10.00), (-13.00, -164.0, 8.00)], 0.70, "cable", seg=8)
    b.tube([(15.00, -150.0, 13.00), (14.00, -158.0, 10.00), (13.00, -164.0, 8.00)], 0.70, "cable", seg=8)
    # The struts that hold the pod to the hull.
    for s in (-1, 1):
        b.hull([(s * 7.00, -178.0, 20.00), (s * 12.00, -178.0, 20.00), (s * 12.00, -164.0, 20.00),
                (s * 7.00, -164.0, 20.00), (s * 8.00, -174.0, 7.00), (s * 12.00, -174.0, 7.00),
                (s * 12.00, -166.00, 7.00), (s * 8.00, -166.00, 7.00)], "paint2", bevel=0.10)


def prow(b):
    """The bow: a blunt ram with the sensor blades that watch the ground ahead."""
    b.hull([(-7.00, -196.0, 28.00), (7.00, -196.0, 28.00), (7.00, -178.0, 28.00), (-7.00, -178.0, 28.00),
            (-3.00, -208.0, 29.00), (3.00, -208.0, 29.00), (3.00, -214.0, 29.60),
            (-3.00, -214.0, 29.60)], "paint2", bevel=0.20)
    for s in (-1, 1):
        b.hull([(s * 3.40, -200.0, 28.50), (s * 4.60, -200.0, 28.50), (s * 4.60, -190.0, 28.50),
                (s * 3.40, -190.0, 28.50), (s * 3.60, -198.0, 34.00), (s * 4.00, -198.0, 34.00),
                (s * 4.00, -193.0, 34.00), (s * 3.60, -193.0, 34.00)], "dark", bevel=0.08)
        b.box((s * 3.80, -195.6, 33.60), (0.50, 0.40, 0.50), "glow", bevel=0.0, smooth=False)
    b.cylinder((0, -212.0, 29.20), 1.20, 1.00, "metal", axis="Y", seg=12)
    b.cylinder((0, -212.6, 29.20), 0.80, 0.40, "lamp", axis="Y", seg=12)


def main_turret(b, y, scale=1.0):
    """A heavy turret: a ring, a faceted house and twin barrels."""
    s = scale
    z0 = 34.00
    b.cylinder((0, y, z0 + 0.8 * s), 7.60 * s, 1.80 * s, "dark", axis="Z", seg=16)
    b.cylinder((0, y, z0 + 1.9 * s), 6.80 * s, 0.50, "metal", axis="Z", seg=16)
    b.hull([(-6.40 * s, y - 8.00 * s, z0 + 1.80), (6.40 * s, y - 8.00 * s, z0 + 1.80),
            (6.40 * s, y + 8.00 * s, z0 + 1.80), (-6.40 * s, y + 8.00 * s, z0 + 1.80),
            (-5.00 * s, y - 6.20 * s, z0 + 9.00 * s), (5.00 * s, y - 6.20 * s, z0 + 9.00 * s),
            (5.00 * s, y + 6.20 * s, z0 + 9.00 * s), (-5.00 * s, y + 6.20 * s, z0 + 9.00 * s)],
           "paint", bevel=0.20)
    b.cylinder((0, y - 7.60 * s, z0 + 5.40 * s), 3.40 * s, 2.60 * s, "dark", axis="Y", seg=14)
    for sx in (-1, 1):
        b.tube([(sx * 1.60 * s, y - 8.40 * s, z0 + 5.40 * s),
                (sx * 1.60 * s, y - 34.00 * s, z0 + 4.60 * s)], 0.95 * s, "metal", seg=10)
        b.tube([(sx * 1.60 * s, y - 35.00 * s, z0 + 4.60 * s),
                (sx * 1.60 * s, y - 38.00 * s, z0 + 4.30 * s)], 1.10 * s, "glow", seg=10)
    b.box((0, y - 7.70 * s, z0 + 7.20 * s), (5.40 * s, 0.50, 0.90), "visor", bevel=0.0, smooth=False)
    b.box((0, y - 7.75 * s, z0 + 8.40 * s), (6.40 * s, 0.60, 0.50), "metal", bevel=0.0, smooth=False)
    for sx in (-1, 1):
        b.box((sx * 5.10 * s, y, z0 + 5.40 * s), (0.50, 9.00 * s, 3.00), "paint2",
              bevel=0.0, smooth=False)


def superstructure(b):
    """The stepped tower: four tiers, each narrower than the one below."""
    b.hull([(-13.00, -110.0, 34.00), (13.00, -110.0, 34.00), (13.00, -6.00, 34.00), (-13.00, -6.00, 34.00),
            (-12.00, -104.0, 44.00), (12.00, -104.0, 44.00), (12.00, -14.0, 44.00), (-12.00, -14.0, 44.00)],
           "paint", bevel=0.24)
    b.hull([(-9.50, -92.00, 44.00), (9.50, -92.00, 44.00), (9.50, -30.00, 44.00), (-9.50, -30.00, 44.00),
            (-8.60, -86.00, 52.00), (8.60, -86.00, 52.00), (8.60, -38.00, 52.00), (-8.60, -38.00, 52.00)],
           "paint", bevel=0.20)
    b.chamfer_box((0, -62.0, 55.60), (13.00, 30.00, 7.20), 1.60, "paint", bevel=0.18, top=10.00)
    b.chamfer_box((0, -66.0, 60.60), (8.60, 16.00, 3.60), 0.90, "paint", bevel=0.14, top=6.40)
    # The bridge glass and the armour lip over it.
    b.box((0, -77.4, 55.60), (10.40, 0.60, 1.60), "visor", bevel=0.0, smooth=False)
    b.box((0, -77.5, 57.60), (12.00, 0.70, 0.60), "metal", bevel=0.0, smooth=False)
    b.box((0, -74.0, 62.60), (6.40, 0.60, 1.20), "visor", bevel=0.0, smooth=False)
    b.box((0, -74.1, 64.00), (7.40, 0.70, 0.50), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 6.60, -62.0, 55.60), (0.60, 24.00, 1.30), "visor", bevel=0.0, smooth=False)
        b.box((s * 6.80, -62.0, 53.40), (0.80, 26.00, 0.60), "metal", bevel=0.0, smooth=False)
        b.box((s * 4.40, -66.0, 60.60), (0.50, 12.00, 1.00), "visor", bevel=0.0, smooth=False)
        for i in range(5):
            b.box((s * 7.00, -48.0, 45.60 + i * 1.60), (0.30, 1.60, 0.20), "metal",
                  bevel=0.0, smooth=False)
    b.box((0, -68.0, 62.60), (7.00, 8.00, 0.60), "paint2", bevel=0.0, smooth=False)
    b.box((0, -68.0, 63.00), (4.00, 5.00, 0.24), "screen", bevel=0.0, smooth=False)
    # The aft deck house and the launch cells cut into it.
    b.hull([(-12.00, 60.0, 33.50), (12.00, 60.0, 33.50), (12.00, 120.0, 32.40), (-12.00, 120.0, 32.40),
            (-10.50, 66.0, 42.00), (10.50, 66.0, 42.00), (10.50, 114.0, 41.00), (-10.50, 114.0, 41.00)],
           "paint", bevel=0.20)
    for ix in range(3):
        for iz in range(3):
            x = -8.00 + ix * 8.00
            y = 74.0 + iz * 14.0
            b.box((x, y, 41.30), (6.00, 11.00, 1.20), "dark", bevel=0.0, smooth=False)
            b.box((x, y, 41.95), (5.00, 9.60, 0.30), "glow", bevel=0.0, smooth=False)
            b.box((x, y - 5.90, 41.60), (6.60, 0.50, 1.40), "metal", bevel=0.0, smooth=False)


def sensors(b):
    """Three sensor masts on the spine, the tallest thing on the ship."""
    for y, h in ((-96.0, 24.0), (-40.0, 17.0), (36.0, 20.0)):
        base = 44.00 if y < -20 else 42.00
        b.tube([(0.0, y, base - 1.0), (0.0, y, base + h)], 0.90, "metal", seg=8)
        for i in range(2):
            w = 6.00 - i * 2.00
            b.tube([(-w, y, base + h * 0.62 + i * 5.0), (w, y, base + h * 0.62 + i * 5.0)], 0.30, "metal", seg=6)
        b.cylinder((0.0, y, base + h + 1.20), 0.90, 1.80, "glow", axis="Z", seg=10)
        for s in (-1, 1):
            b.cylinder((s * 6.00, y, base + h * 0.62), 0.70, 0.90, "visor", axis="X", seg=10)
        # A radar panel hung off the mast.
        with b.xf(tr(0.0, y - 1.0, base + h * 0.40) @ rot("X", 20)):
            b.box((0, 0, 0), (7.00, 1.00, 8.00), "dark", bevel=0.0, smooth=False)
            for i in range(3):
                b.box((0, -0.60, -2.60 + i * 2.60), (6.00, 0.30, 1.60), "visor", bevel=0.0, smooth=False)
    # A dish on the forward mast.
    b.cylinder((0.0, -96.0, 56.00), 1.80, 1.20, "dark", axis="Z", seg=12)
    with b.xf(tr(0.0, -96.0, 56.60) @ rot("X", -50)):
        b.cylinder((0, 0, 0), 6.00, 1.60, "metal", axis="Y", seg=20)
        b.cylinder((0, -0.90, 0), 5.40, 0.40, "visor", axis="Y", seg=20)


def sails(b):
    """Two wide heat sails standing open off the shoulders: they set the beam of the ship."""
    for s in (-1, 1):
        with b.xf(panel_frame(s, (s * 19.00, 12.0, 31.00), yaw=16.0, tilt=50.0)):
            b.box((16.00, 0.0, 0.0), (32.00, 40.00, 1.20), "metal", bevel=0.0, smooth=False)
            b.box((16.00, 0.0, 0.70), (28.00, 36.00, 0.40), "dark", bevel=0.0, smooth=False)
            for i in range(6):
                b.box((3.60 + i * 4.80, 0.0, 0.90), (0.70, 39.00, 0.70), "metal", bevel=0.0, smooth=False)
            b.box((31.20, 0.0, 0.60), (1.00, 38.00, 1.40), "visor", bevel=0.0, smooth=False)
            b.box((0.80, 0.0, 0.60), (1.20, 38.00, 1.40), "visor", bevel=0.0, smooth=False)
        # The root that carries the sail off the shoulder.
        b.hull([(s * 17.00, -10.00, 26.00), (s * 21.00, -8.00, 26.00), (s * 21.00, 8.00, 26.00),
                (s * 17.00, 10.00, 26.00), (s * 17.00, -8.00, 33.00), (s * 19.60, -7.00, 33.00),
                (s * 19.60, 7.00, 33.00), (s * 17.00, 8.00, 33.00)], "paint2", bevel=0.14)


def stern(b):
    """The engine block: six thrusters in two rows and the canted tail fins."""
    b.hull([(-16.00, 140.0, 9.00), (16.00, 140.0, 9.00), (16.00, 200.0, 9.00), (-16.00, 200.0, 9.00),
            (-14.00, 144.0, 28.00), (14.00, 144.0, 28.00), (14.00, 196.0, 24.00), (-14.00, 196.0, 24.00)],
           "dark", bevel=0.28)
    for i in range(8):
        b.box((0.0, 144.0 + i * 6.4, 28.10), (22.00, 0.80, 2.00), "metal", bevel=0.0, smooth=False)
    b.box((0.0, 200.2, 18.00), (10.00, 0.80, 1.20), "visor", bevel=0.0, smooth=False)
    for z, r in ((11.00, 3.40), (21.00, 3.00)):
        for x in (-9.00, 0.0, 9.00):
            b.nozzle((x, 195.0, z), 2.20, 3.60, 10.00, "dark", inner="thrust", axis="Y", seg=14)
            b.box((x, 194.0, z + r + 1.40), (4.60, 0.80, 0.60), "metal", bevel=0.0, smooth=False)
    # The canted tail fins.
    for s in (-1, 1):
        b.hull([(s * 8.00, 140.0, 22.00), (s * 13.00, 140.0, 22.00), (s * 13.00, 186.0, 22.00),
                (s * 8.00, 186.0, 22.00), (s * 9.50, 144.0, 52.00), (s * 22.00, 144.0, 46.00),
                (s * 22.00, 178.0, 32.00), (s * 9.50, 178.0, 39.00)], "paint", bevel=0.26)
        b.box((s * 18.60, 156.0, 40.00), (0.80, 12.00, 1.60), "visor", bevel=0.0, smooth=False)
    # The aft mast above the engine block.
    b.tube([(0.0, 132.0, 42.00), (0.0, 132.0, 58.00)], 0.70, "metal", seg=8)
    b.tube([(-5.00, 132.0, 54.00), (5.00, 132.0, 54.00)], 0.34, "metal", seg=6)
    b.cylinder((0.0, 132.0, 58.60), 0.80, 1.60, "glow", axis="Z", seg=10)


def build(b):
    hull_body(b)
    hangars(b)
    chin(b)
    prow(b)
    superstructure(b)
    main_turret(b, -148.0, 1.00)
    main_turret(b, -14.0, 0.85)
    main_turret(b, 104.0, 0.75)
    sensors(b)
    sails(b)
    stern(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.cruiser", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=10.0, max_edge=36.0)


run(main)
