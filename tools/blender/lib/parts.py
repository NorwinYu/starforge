"""Building and vehicle vocabulary on top of kit.Builder (docs/04 §4): the parts the first batch of ten
buildings and eight units shares, so they read as one faction's kit instead of eighteen separate models.

Everything is built in Blender space: Z up, the front of a model toward -Y, one unit one metre. A building
stands on a foundation that reaches below ground, because the terrain under it is not flat; a unit stands
with its origin at ground level under its centre.
"""
import math
import os

from .armor import facing
from .export import export_glb
from .kit import rot, tr, tris


def export_static(name, b, out, extras=None, ao_dist=1.2, ao_rays=40, max_edge=2.0, sharp_angle=35.0):
    """Densify, bake and export one static model, printing its size so the script's dimensions can be checked.

    SF_FAST=1 coarsens the ambient occlusion bake for a quick look at the shape.
    """
    fast = os.environ.get("SF_FAST") == "1"
    if max_edge:
        b.densify(max_edge)
    obj = b.finish(name, extras, sharp_angle=sharp_angle, ao_dist=ao_dist, ao_rays=12 if fast else ao_rays)
    # The moving parts are child objects (Builder.part), so the size is read in world space across all of them.
    pts = [o.matrix_world @ v.co for o in [obj, *obj.children_recursive] for v in o.data.vertices]
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    print(f"{name}: {tris(obj)} triangles, {max(xs) - min(xs):.1f} x {max(ys) - min(ys):.1f} x {max(zs) - min(zs):.1f} m, "
          f"z from {min(zs):.1f} to {max(zs):.1f}")
    export_glb(out)


# -------------------------------------------------------------------------------------------------------
# Structures


def kerb(b, w, d, z, h, t, mat, bevel=0.0):
    """A rectangular ring of section t x h around a w x d rectangle, centred at height z."""
    b.box((0, -d / 2 + t / 2, z), (w, t, h), mat, bevel=bevel)
    b.box((0, d / 2 - t / 2, z), (w, t, h), mat, bevel=bevel)
    b.box((-w / 2 + t / 2, 0, z), (t, d - 2 * t, h), mat, bevel=bevel)
    b.box((w / 2 - t / 2, 0, z), (t, d - 2 * t, h), mat, bevel=bevel)


def foundation(b, w, d, depth=4.0, plinth=0.4, mat="paint2", trim="metal", light="visor"):
    """The deck a building stands on: `depth` below ground so uneven terrain never shows a gap, `plinth` above.

    The deck is slate blue rather than black, so from the command view a base reads as built ground and not
    as a hole in the snow, and a strip of light runs round its edge like the lights of a landing pad."""
    b.box((0, 0, (plinth - depth) / 2), (w, d, depth + plinth), mat, bevel=0.15)
    kerb(b, w + 0.3, d + 0.3, plinth - 0.12, 0.24, 0.35, trim)
    if light:
        inset = 0.75
        lw = 0.12
        kerb(b, w - inset * 2, d - inset * 2, plinth + 0.01, 0.03, lw, light)


def block(b, c, s, mat="paint", ch=0.0, bevel=0.06, top=1.0):
    """A box whose four vertical edges are cut by `ch`; `top` scales the upper face (a battered or a tapered block)."""
    x, y, z = c
    hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
    pts = []
    for zz, k in ((z - hz, 1.0), (z + hz, top)):
        ax, ay = hx * k, hy * k
        if ch > 0:
            pts += [(x - ax + ch, y - ay, zz), (x + ax - ch, y - ay, zz), (x + ax, y - ay + ch, zz), (x + ax, y + ay - ch, zz),
                    (x + ax - ch, y + ay, zz), (x - ax + ch, y + ay, zz), (x - ax, y + ay - ch, zz), (x - ax, y - ay + ch, zz)]
        else:
            pts += [(x - ax, y - ay, zz), (x + ax, y - ay, zz), (x + ax, y + ay, zz), (x - ax, y + ay, zz)]
    b.hull(pts, mat, bevel=bevel)


def taper(b, lo, hi, w0, d0, w1, d1, mat="paint", ch=0.0, bevel=0.03):
    """A block between two section centres: w0 x d0 at `lo` and w1 x d1 at `hi`, w along X and d along Y."""
    pts = []
    for c, w, d in ((lo, w0, d0), (hi, w1, d1)):
        for sx in (-1, 1):
            for sy in (-1, 1):
                if ch > 0:
                    pts.append((c[0] + sx * (w / 2 - ch), c[1] + sy * d / 2, c[2]))
                    pts.append((c[0] + sx * w / 2, c[1] + sy * (d / 2 - ch), c[2]))
                else:
                    pts.append((c[0] + sx * w / 2, c[1] + sy * d / 2, c[2]))
    b.hull(pts, mat, bevel=bevel)


def frustum(b, c, r_a, r_b, depth, mat, axis="Z", seg=16, bevel=0.0):
    """A cone frustum with radius r_a at the negative end of `axis` and r_b at the positive end.

    Builder.cylinder puts its second radius at -Y and at +X, which is easy to get wrong; this says what it means.
    """
    if axis == "Y":
        b.cylinder(c, r_b, depth, mat, axis="Y", seg=seg, bevel=bevel, r2=r_a)
    else:
        b.cylinder(c, r_a, depth, mat, axis=axis, seg=seg, bevel=bevel, r2=r_b)


def roof_ribs(b, c, s, n, run="X", mat="metal", h=0.14, t=0.2):
    """`n` ribs across a roof of size s: each runs along `run` and they are spaced along the other axis.

    Trim like this carries no bevel: the models are drawn without a normal map, so a bevel on a 20 cm bar
    only buys triangles (docs/04 §5).
    """
    """`n` ribs across a roof of size s: each runs along `run` and they are spaced along the other axis."""
    x, y, z = c
    for i in range(n):
        u = (i + 0.5) / n - 0.5
        if run == "X":
            b.box((x, y + u * s[1], z), (s[0] - 0.3, t, h), mat, bevel=0.0, smooth=False)
        else:
            b.box((x + u * s[0], y, z), (t, s[1] - 0.3, h), mat, bevel=0.0, smooth=False)


def pipe(b, pts, r, mat="metal", flanges=True, seg=10):
    """A pipe run along a polyline, with a flange at each end."""
    b.tube(pts, r, mat, seg=seg)
    if not flanges:
        return
    for a, c in ((pts[0], pts[1]), (pts[-1], pts[-2])):
        d = [c[i] - a[i] for i in range(3)]
        n = math.sqrt(sum(v * v for v in d)) or 1.0
        u = [v / n for v in d]
        b.tube([[a[i] - u[i] * r * 0.5 for i in range(3)], [a[i] + u[i] * r * 0.5 for i in range(3)]], r * 1.4, "dark", seg=seg)


def tank(b, c, r, h, mat="paint", cap="metal", ladder=True, seg=20):
    """An upright storage tank: base ring, shell, domed cap and a ladder up the front. `c` is the centre of its base."""
    x, y, z = c
    b.cylinder((x, y, z + 0.15), r * 1.08, 0.3, "dark", axis="Z", seg=seg)
    b.cylinder((x, y, z + 0.3 + h / 2), r, h, mat, axis="Z", seg=seg)
    frustum(b, (x, y, z + 0.3 + h + 0.25), r, r * 0.5, 0.5, cap, seg=seg)
    b.cylinder((x, y, z + 0.3 + h + 0.6), r * 0.28, 0.2, "dark", axis="Z", seg=10)
    if ladder:
        for s in (-1, 1):
            b.tube([(x + s * 0.25, y - r - 0.06, z + 0.3), (x + s * 0.25, y - r - 0.06, z + h + 0.3)], 0.03, "metal", seg=5)
        n = max(2, int(h / 0.6))
        for i in range(n):
            zz = z + 0.5 + (h - 0.4) * i / max(1, n - 1)
            b.tube([(x - 0.25, y - r - 0.06, zz), (x + 0.25, y - r - 0.06, zz)], 0.025, "metal", seg=5)


def vent_stack(b, c, r, h, mat="metal"):
    """An exhaust stack with a rain cap; `c` is the centre of its base."""
    x, y, z = c
    b.cylinder((x, y, z + h / 2), r, h, mat, axis="Z", seg=12)
    b.cylinder((x, y, z + h + 0.06), r * 1.25, 0.12, "dark", axis="Z", seg=12)
    b.cylinder((x, y, z + h + 0.3), r * 1.1, 0.1, mat, axis="Z", seg=12)


def mast(b, base, h, r=0.14, arms=2, mat="metal"):
    """A mast with cross arms and a beacon at the tip; `base` is the centre of its foot."""
    x, y, z = base
    b.tube([(x, y, z), (x, y, z + h)], r, mat, seg=8)
    for i in range(arms):
        zz = z + h * (0.55 + 0.18 * i)
        w = 1.3 - 0.3 * i
        b.tube([(x - w, y, zz), (x + w, y, zz)], r * 0.45, mat, seg=6)
    b.cylinder((x, y, z + h + 0.12), r * 1.6, 0.24, "glow", axis="Z", seg=8)


def dish(b, c, r, tilt=30.0, yaw=0.0, mat="metal"):
    """A dish on a short pedestal; `c` is the top of the pedestal. It looks toward -Y, raised by `tilt` degrees."""
    x, y, z = c
    b.cylinder((x, y, z - 0.3), r * 0.28, 0.6, "dark", axis="Z", seg=12)
    with b.xf(tr(x, y, z) @ rot("Z", yaw) @ rot("X", -tilt)):
        frustum(b, (0, 0.15, 0), r, r * 0.28, 0.55, mat, axis="Y", seg=24)
        b.cylinder((0, 0.5, 0), r * 0.32, 0.3, "dark", axis="Y", seg=12)
        for a in (90, 210, 330):
            ar = math.radians(a)
            b.tube([(r * 0.8 * math.cos(ar), -0.1, r * 0.8 * math.sin(ar)), (0, -r * 0.75, 0)], 0.03, "metal", seg=5)
        b.cylinder((0, -r * 0.78, 0), 0.1, 0.25, "dark", axis="Y", seg=8)


def solar(b, c, s, tilt=25.0, yaw=0.0, post=0.6, mat="solar"):
    """A solar panel on a post; `c` is the centre of the post's foot and s is the panel's width and depth."""
    x, y, z = c
    b.tube([(x, y, z), (x, y, z + post)], 0.08, "metal", seg=6)
    with b.xf(tr(x, y, z + post) @ rot("Z", yaw) @ rot("X", -tilt)):
        b.box((0, 0, 0), (s[0], s[1], 0.08), "metal", bevel=0.0, smooth=False)
        b.quad((-s[0] / 2 + 0.08, -s[1] / 2 + 0.08, 0.05), (s[0] - 0.16, 0, 0), (0, s[1] - 0.16, 0), mat)


def door(b, c, w, h, normal=(0, -1, 0)):
    """A doorway on a wall whose outward normal is `normal`; `c` is the centre of the sill."""
    with b.xf(facing(c, normal)):
        b.box((0, 0.0, h / 2), (w, 0.12, h), "dark", bevel=0.0, smooth=False)
        b.frame(0, h / 2, w + 0.36, h + 0.18, 0.18, 0.2, -0.04, "metal", bevel=0.0)
        b.box((0, -0.07, h * 0.5), (w * 0.5, 0.03, 0.12), "hazard", bevel=0.0, smooth=False)


def window_band(b, c, w, h, normal=(0, -1, 0), mullions=3):
    """A strip of glass with mullions on a wall whose outward normal is `normal`; `c` is the centre of the strip."""
    with b.xf(facing(c, normal)):
        b.quad((w / 2, -0.03, h / 2), (-w, 0, 0), (0, 0, -h), "glass")
        b.frame(0, 0, w + 0.16, h + 0.16, 0.08, 0.1, -0.02, "metal", bevel=0.0)
        for i in range(mullions):
            x = (i + 1) / (mullions + 1) * w - w / 2
            b.box((x, -0.05, 0), (0.07, 0.06, h), "metal", bevel=0.0, smooth=False)


def catwalk(b, c, s, rails=1.0, mat="net"):
    """A grated walkway with a rail along each long side; `c` is its centre and s its size (long side along X)."""
    x, y, z = c
    b.box((x, y, z), (s[0], s[1], 0.08), mat, bevel=0.0, smooth=False)
    for sy in (-1, 1):
        yy = y + sy * (s[1] / 2 - 0.05)
        b.tube([(x - s[0] / 2, yy, z + rails), (x + s[0] / 2, yy, z + rails)], 0.03, "metal", seg=5)
        n = max(2, int(s[0] / 1.5))
        for i in range(n + 1):
            xx = x - s[0] / 2 + s[0] * i / n
            b.tube([(xx, yy, z), (xx, yy, z + rails)], 0.025, "metal", seg=5)


def lamp(b, c, r=0.15, axis="Z", seg=10):
    """A small lamp in a dark housing."""
    b.cylinder(c, r * 1.25, r * 0.7, "dark", axis=axis, seg=seg)
    b.cylinder(c, r, r * 0.9, "lamp", axis=axis, seg=seg)


# -------------------------------------------------------------------------------------------------------
# Vehicles


def wheel(b, c, r, w, side=1, mat="dark", hub="metal", seg=16):
    """A wheel on an axle along X; `c` is its centre, `w` its width, `side` +1 for the left (+X) side."""
    x, y, z = c
    b.cylinder(c, r, w, mat, axis="X", seg=seg, bevel=min(0.08, w * 0.2))
    b.cylinder((x + side * (w / 2 + 0.01), y, z), r * 0.55, 0.06, hub, axis="X", seg=12)
    b.cylinder((x + side * (w / 2 + 0.04), y, z), r * 0.2, 0.08, "dark", axis="X", seg=8)


def track(b, c, length, height, width, side=1, wheels=5, mat="dark"):
    """A track loop; `c` is the centre of its bottom edge, `side` +1 for the left (+X) side."""
    x, y, z = c
    r = height / 2
    y0, y1, z0 = y - length / 2 + r, y + length / 2 - r, z + r
    pts = []
    for sx in (-width / 2, width / 2):
        for k in range(7):
            a = math.pi / 2 + math.pi * k / 6
            pts.append((x + sx, y0 + r * math.cos(a), z0 + r * math.sin(a)))
        for k in range(7):
            a = -math.pi / 2 + math.pi * k / 6
            pts.append((x + sx, y1 + r * math.cos(a), z0 + r * math.sin(a)))
    b.hull(pts, mat, bevel=0.04)
    for i in range(wheels):
        yy = y0 + (y1 - y0) * i / max(1, wheels - 1)
        b.cylinder((x + side * (width / 2 + 0.02), yy, z0 - r * 0.15), r * 0.62, 0.08, "metal", axis="X", seg=12)
        b.cylinder((x + side * (width / 2 + 0.06), yy, z0 - r * 0.15), r * 0.22, 0.06, "dark", axis="X", seg=8)


def barrel(b, a, c, r, mat="metal", brake="dark", seg=12):
    """A gun barrel from the breech `a` to the muzzle `c`, with a muzzle brake."""
    b.tube([a, c], r, mat, seg=seg)
    d = [c[i] - a[i] for i in range(3)]
    n = math.sqrt(sum(v * v for v in d)) or 1.0
    u = [v / n for v in d]
    b.tube([[c[i] - u[i] * r * 2.4 for i in range(3)], [c[i] + u[i] * r * 0.4 for i in range(3)]], r * 1.35, brake, seg=seg)


def headlight(b, c, r=0.14):
    """A headlight facing -Y."""
    b.cylinder(c, r, 0.12, "metal", axis="Y", seg=10)
    b.cylinder((c[0], c[1] - 0.06, c[2]), r * 0.72, 0.06, "lamp", axis="Y", seg=10)


def ladder(b, a, c, w=0.5, mat="metal"):
    """A ladder from the foot `a` to the top `c`."""
    a = list(a)
    c = list(c)
    d = [c[i] - a[i] for i in range(3)]
    n = math.sqrt(sum(v * v for v in d)) or 1.0
    u = [v / n for v in d]
    side = [u[1], -u[0], 0.0]
    sn = math.sqrt(sum(v * v for v in side)) or 1.0
    side = [v / sn for v in side]
    for s in (-1, 1):
        b.tube([[a[i] + side[i] * s * w / 2 for i in range(3)], [c[i] + side[i] * s * w / 2 for i in range(3)]], 0.03, mat, seg=5)
    steps = max(2, int(n / 0.45))
    for i in range(steps):
        t = (i + 0.5) / steps
        p = [a[j] + d[j] * t for j in range(3)]
        b.tube([[p[j] - side[j] * w / 2 for j in range(3)], [p[j] + side[j] * w / 2 for j in range(3)]], 0.022, mat, seg=5)