"""悬浮战舰 (docs/05 M2 第一批单位): the hover gunship, 26 m long, 9 m across and 7 m tall.

Run: Blender -b --factory-startup -P tools/blender/units/hover.py -- [out.glb]

A heavy gunship that rides on anti-gravity discs instead of sliding on a hull: a long faceted hull with a
knife prow, a bridge tower at the stern, a magnetic cannon in a turret in front of the bridge and two
missile cell racks on the deck. Engine pods on the stern quarters push on glowing nozzles. A row of five
anti-gravity discs hangs under the belly, each with a lit rim, so the ship reads as hovering over the ice
from the side and from above. The team paint goes on the upper hull and the deck; the belly and the
machinery are dark.

Blender space is Z up and the model faces -Y, so its left is +X. One unit is one metre and the origin sits
at the lowest point of the model, under its centre. SF_FAST=1 coarsens the ambient occlusion bake.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib.export import out_path, run  # noqa: E402
from lib.kit import Builder, clear_scene, rot, tr  # noqa: E402
from lib.parts import export_static  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../game/public/assets/units/hover.glb")
SEED = 2211
RADIUS = 9.0
HEIGHT = 7.0

CHINE_Z = 2.55

# The hull in cross-sections: station y, keel half width, chine half width, deck half width, keel height,
# deck height. The hull is lofted from these, so the prow tapers to a blade and the stern narrows.
STATIONS = [
    (-10.6, 0.55, 0.95, 0.42, 1.70, 3.28),
    (-9.0, 0.82, 1.35, 0.70, 1.45, 3.50),
    (-7.0, 1.02, 1.72, 1.00, 1.28, 3.70),
    (-4.5, 1.18, 2.08, 1.28, 1.18, 3.88),
    (-1.5, 1.30, 2.40, 1.62, 1.12, 3.98),
    (1.5, 1.33, 2.50, 1.90, 1.10, 4.00),
    (4.5, 1.30, 2.48, 1.88, 1.13, 3.98),
    (7.0, 1.22, 2.34, 1.76, 1.22, 3.92),
    (9.0, 1.08, 2.10, 1.56, 1.38, 3.80),
    (10.8, 0.88, 1.72, 1.24, 1.62, 3.62),
    (12.0, 0.68, 1.30, 0.92, 1.90, 3.44),
]


def station(y):
    """The cross-section at station y, interpolated: keel, chine and deck half width, keel and deck height."""
    if y <= STATIONS[0][0]:
        return STATIONS[0][1:]
    if y >= STATIONS[-1][0]:
        return STATIONS[-1][1:]
    for a, c in zip(STATIONS, STATIONS[1:]):
        if a[0] <= y <= c[0]:
            t = (y - a[0]) / (c[0] - a[0])
            return tuple(a[k] + (c[k] - a[k]) * t for k in range(1, 6))
    return STATIONS[-1][1:]


def annulus(b, c, r_in, r_out, h, mat, seg=14):
    """A flat ring lying in the XY plane, h tall: a collar around a disc."""
    with b.xf(tr(*c) @ rot("X", 90)):
        b.ring((0, 0, 0), r_in, r_out, h, mat, seg=seg)


def prow(b):
    """The knife prow: a sharp blade that runs back into the hull, with a fin under it."""
    pts = [(0.0, -13.4, 2.45)]
    for (y, w, zb, zt) in ((-12.3, 0.36, 2.05, 2.80), (-11.2, 0.88, 1.70, 3.02), (-10.2, 1.32, 1.45, 3.18)):
        pts += [(-w, y, zb), (w, y, zb), (-w, y, zt), (w, y, zt)]
    b.hull(pts, "paint", bevel=0.04)
    # The keel fin under the blade.
    b.hull([(-0.10, -12.4, 1.28), (0.10, -12.4, 1.28), (-0.10, -9.9, 1.72), (0.10, -9.9, 1.72),
            (-0.10, -9.9, 2.10), (0.10, -9.9, 2.10)], "dark", bevel=0.02)
    # A lamp in the tip and a warning stripe on the shoulder.
    b.box((0, -13.18, 2.48), (0.16, 0.24, 0.09), "lamp", bevel=0.0, smooth=False)
    b.box((0, -11.6, 3.12), (0.90, 0.14, 0.05), "hazard", bevel=0.0, smooth=False)
    # A sensor strip on the blade and a lamp on each shoulder.
    b.box((0, -11.30, 3.01), (0.56, 0.12, 0.05), "visor", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.cylinder((s * 0.62, -11.50, 2.66), 0.12, 0.14, "metal", axis="Y", seg=8)
        b.cylinder((s * 0.62, -11.58, 2.66), 0.08, 0.06, "lamp", axis="Y", seg=8)


def hull_body(b):
    """The hull: a dark keel under a painted upper body, both faceted from the cross-sections."""
    lower, upper = [], []
    for (y, bw, mw, tw, zb, zd) in STATIONS:
        lower += [(-bw, y, zb), (bw, y, zb), (-mw, y, CHINE_Z), (mw, y, CHINE_Z)]
        upper += [(-mw * 0.97, y, 2.45), (mw * 0.97, y, 2.45),
                  (-mw * 0.88, y, zd - 0.65), (mw * 0.88, y, zd - 0.65),
                  (-tw, y, zd), (tw, y, zd)]
    b.hull(lower, "dark", bevel=0.0)
    b.hull(upper, "paint", bevel=0.06)


def seams(b):
    """A light line along each flank, following the chine from the prow to the stern."""
    for s in (-1, 1):
        pts = [(s * mw * 0.99, y, CHINE_Z) for (y, bw, mw, tw, zb, zd) in STATIONS]
        b.tube(pts, 0.055, "glow", seg=6)


def deck_details(b):
    """Deck plating: ribs across the deck, hatches and a raised walkway."""
    for i, (y, bw, mw, tw, zb, zd) in enumerate(STATIONS):
        if i % 2:
            continue
        b.box((0, y, zd + 0.04), (tw * 2 - 0.24, 0.16, 0.08), "metal", bevel=0.0, smooth=False)
    # Two hatches on the foredeck.
    for y in (-7.4, -4.6):
        bw, mw, tw, zb, zd = station(y)
        b.box((0, y, zd + 0.07), (1.30, 1.40, 0.10), "paint2", bevel=0.03, seg=1)
        b.box((0, y, zd + 0.13), (1.10, 1.20, 0.05), "metal", bevel=0.0, smooth=False)
    # The walkway between the turret and the bridge.
    b.box((0, 6.10, 3.96), (1.40, 1.60, 0.08), "paint2", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 0.78, 6.10, 4.01), (0.06, 1.60, 0.05), "glow", bevel=0.0, smooth=False)
    # Mooring winches on the foredeck and a status board beside the turret.
    for s in (-1, 1):
        b.cylinder((s * 0.95, -3.70, 4.14), 0.22, 0.36, "dark", axis="Z", seg=10)
        b.cylinder((s * 0.95, -3.70, 4.32), 0.26, 0.10, "metal", axis="Z", seg=10)
    b.box((1.22, 1.30, 4.16), (0.72, 1.00, 0.14), "paint2", bevel=0.03, seg=1)
    b.box((1.22, 1.30, 4.25), (0.56, 0.80, 0.04), "screen", bevel=0.0, smooth=False)


def spine(b):
    """A raised dorsal ridge along the deck, so the hull keeps a keel line when seen from above."""
    ys = (-9.0, -6.5, -4.0, -1.5, 1.2)
    pts = []
    for y in ys:
        bw, mw, tw, zb, zd = station(y)
        w = min(0.66, tw * 0.85)
        pts += [(-w, y, zd - 0.05), (w, y, zd - 0.05), (-w * 0.72, y, zd + 0.34), (w * 0.72, y, zd + 0.34)]
    b.hull(pts, "paint2", bevel=0.04)
    for s in (-1, 1):
        line = []
        for y in ys:
            bw, mw, tw, zb, zd = station(y)
            line.append((s * min(0.66, tw * 0.85) * 0.74, y, zd + 0.34))
        b.tube(line, 0.045, "glow", seg=5)


def ciws(b):
    """A close-in turret on the foredeck, so the bow carries a weapon of its own."""
    bw, mw, tw, zb, zd = station(-6.0)
    b.cylinder((0, -6.0, zd + 0.06), 0.52, 0.12, "dark", axis="Z", seg=10)
    b.ball((0, -6.0, zd + 0.34), (0.46, 0.50, 0.30), "dark", n=14)
    for s in (-1, 1):
        b.tube([(s * 0.14, -6.20, zd + 0.36), (s * 0.14, -7.30, zd + 0.40)], 0.07, "metal", seg=6)
    b.box((0, -6.12, zd + 0.50), (0.30, 0.16, 0.08), "visor", bevel=0.0, smooth=False)


def turret(b):
    """The main turret: a faceted block, a long magnetic cannon and a sight on the roof."""
    b.cylinder((0, 3.70, 4.06), 1.42, 0.16, "dark", axis="Z", seg=16)
    b.hull([(-1.34, 2.30, 4.12), (1.34, 2.30, 4.12), (1.34, 5.30, 4.12), (-1.34, 5.30, 4.12),
            (-1.06, 3.00, 5.30), (1.06, 3.00, 5.30), (1.06, 4.90, 5.30), (-1.06, 4.90, 5.30)],
           "paint", bevel=0.06)
    # The mantlet and the cannon.
    b.cylinder((0, 2.36, 4.78), 0.46, 0.60, "dark", axis="Y", seg=14)
    b.cylinder((0, 2.02, 4.78), 0.34, 0.22, "metal", axis="Y", seg=14)
    b.tube([(0, 2.02, 4.78), (0, -5.70, 4.95)], 0.24, "metal", seg=10)
    for i in range(3):
        yy = 0.30 - i * 1.95
        b.cylinder((0, yy, 4.78 + (yy - 2.02) * 0.0245), 0.36, 0.20, "dark", axis="Y", seg=10)
    b.tube([(0, -5.70, 4.95), (0, -6.46, 4.97)], 0.29, "glow", seg=10)
    b.cylinder((0, -6.50, 4.97), 0.33, 0.12, "metal", axis="Y", seg=12)
    # The commander's sight on the roof and the ammunition hoist.
    b.hull([(-0.42, 3.40, 5.26), (0.42, 3.40, 5.26), (0.42, 4.30, 5.26), (-0.42, 4.30, 5.26),
            (-0.30, 3.55, 5.66), (0.30, 3.55, 5.66), (0.30, 4.10, 5.66), (-0.30, 4.10, 5.66)],
           "dark", bevel=0.04)
    b.box((0, 3.42, 5.48), (0.40, 0.06, 0.11), "visor", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 1.12, 4.60, 4.60), (0.30, 1.30, 0.55), "paint2", bevel=0.04, seg=1)
        b.box((s * 1.28, 4.60, 4.60), (0.04, 1.10, 0.12), "glow", bevel=0.0, smooth=False)


def missile_racks(b):
    """Two cell racks on the deck, angled up and forward."""
    for s in (-1, 1):
        with b.xf(tr(s * 1.42, -1.60, 4.10) @ rot("X", -22)):
            b.box((0, 0, 0.52), (1.10, 2.60, 1.04), "paint2", bevel=0.05, seg=1)
            b.box((0, -1.31, 0.52), (1.18, 0.10, 1.12), "metal", bevel=0.0, smooth=False)
            for ix in range(2):
                for iz in range(3):
                    x = -0.27 + 0.54 * ix
                    z = 0.15 + 0.38 * iz
                    b.cylinder((x, -1.38, z), 0.16, 0.20, "dark", axis="Y", seg=5)
                    b.cylinder((x, -1.47, z), 0.11, 0.06, "glow", axis="Y", seg=5)
            b.box((0, -1.36, 1.14), (1.22, 0.12, 0.12), "hazard", bevel=0.0, smooth=False)
            b.box((0, 0, 1.08), (0.90, 2.20, 0.08), "paint", bevel=0.0, smooth=False)


def bridge(b):
    """The bridge tower at the stern: a stepped block with a visor band, a mast and a beacon."""
    b.chamfer_box((0, 8.50, 4.30), (3.30, 4.10, 1.70), 0.40, "paint", bevel=0.06)
    b.chamfer_box((0, 8.40, 5.62), (2.55, 3.20, 0.95), 0.35, "paint", bevel=0.05)
    b.chamfer_box((0, 8.60, 6.24), (1.95, 2.45, 0.30), 0.16, "metal", bevel=0.02)
    # The visor band across the front of the bridge and the side windows.
    b.box((0, 6.82, 5.62), (1.90, 0.08, 0.34), "visor", bevel=0.0, smooth=False)
    b.box((0, 6.86, 5.90), (2.10, 0.12, 0.12), "metal", bevel=0.0, smooth=False)
    for s in (-1, 1):
        b.box((s * 1.28, 8.40, 5.62), (0.08, 2.10, 0.34), "visor", bevel=0.0, smooth=False)
    # A status screen on the aft face and the engine deck under it.
    b.box((0, 10.44, 4.60), (1.30, 0.08, 0.46), "screen", bevel=0.0, smooth=False)
    b.hull([(-1.30, 9.40, 3.30), (1.30, 9.40, 3.30), (1.30, 12.10, 3.30), (-1.30, 12.10, 3.30),
            (-1.05, 9.70, 3.90), (1.05, 9.70, 3.90), (1.05, 11.90, 3.90), (-1.05, 11.90, 3.90)],
           "dark", bevel=0.05)
    # The mast, a radar bar and the beacon.
    b.tube([(0, 9.70, 6.36), (0, 9.70, 6.96)], 0.07, "metal", seg=8)
    b.box((0, 9.70, 6.78), (1.20, 0.12, 0.16), "metal", bevel=0.0, smooth=False)
    b.cylinder((0, 9.70, 7.02), 0.12, 0.16, "glow", axis="Z", seg=8)


def engine_pods(b):
    """Two engine pods on the stern quarters, each with a glowing nozzle."""
    for s in (-1, 1):
        cx = s * 3.45
        pts = []
        for (y, r) in ((8.40, 0.52), (9.60, 0.92), (11.00, 0.95), (12.05, 0.84)):
            for k in range(8):
                a = 2 * math.pi * k / 8
                pts.append((cx + r * math.cos(a), y, 3.30 + r * math.sin(a)))
        b.hull(pts, "dark", bevel=0.0)
        # The intake at the front and the exhaust bell at the back.
        b.cylinder((cx, 8.42, 3.30), 0.42, 0.24, "metal", axis="Y", seg=12)
        b.cylinder((cx, 8.30, 3.30), 0.32, 0.14, "dark", axis="Y", seg=12)
        b.nozzle((cx, 11.95, 3.30), 0.36, 0.62, 0.80, "dark", inner="thrust", axis="Y", seg=10)
        # The pylon that carries the pod from the hull.
        b.hull([(s * 1.90, 9.20, 2.90), (s * 3.60, 9.20, 2.90), (s * 3.60, 10.80, 2.90), (s * 1.90, 10.80, 2.90),
                (s * 2.00, 9.40, 3.60), (s * 3.50, 9.40, 3.60), (s * 3.50, 10.60, 3.60), (s * 2.00, 10.60, 3.60)],
               "dark", bevel=0.0)
        # Radiator fins on the top of the pod.
        for i in range(4):
            b.box((cx, 9.70 + i * 0.50, 4.30), (1.10, 0.08, 0.22), "metal", bevel=0.0, smooth=False)


def grav_discs(b):
    """Five anti-gravity discs under the belly, each with a lit rim."""
    for y in (-6.0, -3.0, 0.0, 3.0, 6.0):
        with b.xf(tr(0, y, 0.02) @ rot("X", 90)):
            b.disc((0, 0, 0), 0.76, "glow", seg=12)
        annulus(b, (0, y, 0.05), 0.76, 0.88, 0.12, "glow", seg=10)
        b.cylinder((0, y, 0.42), 0.84, 0.66, "dark", axis="Z", seg=10, r2=0.54)
        b.cylinder((0, y, 0.07), 0.22, 0.14, "dark", axis="Z", seg=6)
        b.cylinder((0, y, 0.95), 0.26, 0.46, "metal", axis="Z", seg=6)


def build(b):
    prow(b)
    hull_body(b)
    seams(b)
    deck_details(b)
    spine(b)
    ciws(b)
    turret(b)
    missile_racks(b)
    bridge(b)
    engine_pods(b)
    grav_discs(b)


def main():
    clear_scene()
    b = Builder(seed=SEED)
    build(b)
    export_static("unit.hover", b, out_path(DEFAULT_OUT), {"kind": "unit", "radius": RADIUS, "height": HEIGHT},
                  ao_dist=0.9, max_edge=1.6)


run(main)
