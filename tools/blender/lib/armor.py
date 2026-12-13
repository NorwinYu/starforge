"""Heavy hard-surface vocabulary on top of kit.Builder (docs/12 §4.1): layered armour plates, hydraulics,
vents and joints.

Plates are drawn as 2D outlines in their own frame (`facing`): local x right, local z up, the outer face at
local y = 0 facing -Y and the thickness going +Y into the body. Edges only get a small chamfer in geometry;
the baked normal map (lib/texbake.py) rounds every hard edge, so plates stay cheap.
"""
import math
from contextlib import contextmanager

import bmesh
from mathutils import Matrix, Vector

from .kit import MIRROR_X, tr


def facing(origin, normal, up=(0.0, 0.0, 1.0)):
    """Frame at `origin` whose local -Y is `normal` (the plate's outer face) and whose local Z leans to `up`."""
    y = -Vector(normal).normalized()
    z = Vector(up)
    z = z - y * z.dot(y)
    if z.length < 1e-6:
        raise ValueError("facing: up is parallel to the normal")
    z.normalize()
    x = y.cross(z)
    m = Matrix.Identity(4)
    for i in range(3):
        m[i][0], m[i][1], m[i][2], m[i][3] = x[i], y[i], z[i], origin[i]
    return m


@contextmanager
def side(b, s):
    """Left-side coordinates for both sides: s = -1 mirrors everything built inside across x = 0."""
    if s > 0:
        yield
    else:
        with b.xf(MIRROR_X):
            yield


def _area(pts):
    return 0.5 * sum(pts[i - 1].x * pts[i].y - pts[i].x * pts[i - 1].y for i in range(len(pts)))


def offset_poly(pts, d):
    """Moves every edge of a counter-clockwise polygon inward by d (mitred corners)."""
    pts = [Vector(p) for p in pts]
    out = []
    n = len(pts)
    for i in range(n):
        p0, p1, p2 = pts[i - 1], pts[i], pts[(i + 1) % n]
        e1, e2 = (p1 - p0).normalized(), (p2 - p1).normalized()
        n1, n2 = Vector((-e1.y, e1.x)), Vector((-e2.y, e2.x))
        k = max(1.0 + n1.dot(n2), 0.25)
        out.append(p1 + (n1 + n2) * (d / k))
    return out


def rect(w, h, c=0.0, cx=0.0, cz=0.0):
    """A w x h rectangle centred on (cx, cz), its corners clipped by c."""
    x0, x1, z0, z1 = cx - w / 2, cx + w / 2, cz - h / 2, cz + h / 2
    if c <= 0:
        return [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
    return [(x0 + c, z0), (x1 - c, z0), (x1, z0 + c), (x1, z1 - c), (x1 - c, z1), (x0 + c, z1), (x0, z1 - c), (x0, z0 + c)]


def shield(wt, wb, h, c=0.0, cz=0.0):
    """A trapezoid, wt wide at the top and wb at the bottom, corners clipped by c."""
    top, bot = cz + h / 2, cz - h / 2
    pts = [(-wb / 2, bot), (wb / 2, bot), (wt / 2, top), (-wt / 2, top)]
    if c <= 0:
        return pts
    out = []
    for i in range(4):
        p0, p1, p2 = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % 4])
        out += [tuple(p1 + (p0 - p1).normalized() * c), tuple(p1 + (p2 - p1).normalized() * c)]
    return out


def plate(b, outline, t, mat="paint", ch=0.05):
    """An outline extruded t deep, its outer face chamfered by ch."""
    pts = [Vector(p) for p in outline]
    if _area(pts) < 0:
        pts.reverse()
    ch = min(ch, t * 0.6)
    bm = bmesh.new()
    if ch > 0:
        front = [bm.verts.new((p.x, 0.0, p.y)) for p in offset_poly(pts, ch)]
        outer = [bm.verts.new((p.x, ch, p.y)) for p in pts]
    else:
        front = outer = [bm.verts.new((p.x, 0.0, p.y)) for p in pts]
    back = [bm.verts.new((p.x, t, p.y)) for p in pts]
    n = len(pts)
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(n):
        j = (i + 1) % n
        if ch > 0:
            bm.faces.new([front[i], outer[i], outer[j], front[j]])
        bm.faces.new([outer[i], back[i], back[j], outer[j]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    b.merge(bm, mat)


def armor(b, outline, t, mat="paint", ch=0.05, inset=0.0, rise=0.04, mat2=None):
    """A plate with a second, smaller plate standing `rise` proud of it, `inset` in from its edge."""
    plate(b, outline, t, mat, ch)
    if inset > 0:
        pts = [Vector(p) for p in outline]
        if _area(pts) < 0:
            pts.reverse()
        with b.xf(tr(0, -rise, 0)):
            plate(b, offset_poly(pts, inset), rise + min(t * 0.4, 0.05), mat2 or mat, min(ch, rise * 0.7))


def plate_at(b, origin, normal, outline, t, mat="paint", ch=0.05, inset=0.0, rise=0.04, up=(0.0, 0.0, 1.0), mat2=None):
    with b.xf(facing(origin, normal, up)):
        armor(b, outline, t, mat, ch, inset, rise, mat2)


def on_plane(p, origin, normal, lift=0.0):
    """p projected onto the plane through origin with that normal, then lifted off it."""
    n = Vector(normal).normalized()
    p = Vector(p)
    return tuple(p - n * n.dot(p - Vector(origin)) + n * lift)


def _perp(u, hint=None):
    h = Vector(hint) if hint else (Vector((1, 0, 0)) if abs(u.x) < 0.9 else Vector((0, 0, 1)))
    s = h - u * h.dot(u)
    return s.normalized()


def piston(b, a, c, r, ext=0.55, body="dark", rod="metal", pin=None):
    """A hydraulic ram from a to c: barrel, gland collar, polished rod and pinned eyes at both ends."""
    a, c = Vector(a), Vector(c)
    d = c - a
    u = d.normalized()
    m = a + d * ext
    side_ = _perp(u, pin)
    b.tube([a + u * r * 0.6, m], r, body, seg=10)
    b.tube([m - u * r * 0.7, m + u * r * 0.35], r * 1.15, rod, seg=10)
    b.tube([a + u * r * 0.2, a + u * r * 0.75], r * 1.12, rod, seg=10)
    b.tube([m, c - u * r * 0.6], r * 0.48, rod, seg=8)
    for p, rr in ((a, r * 0.95), (c, r * 0.8)):
        b.tube([p - side_ * r * 0.85, p + side_ * r * 0.85], rr, rod, seg=8)
        b.tube([p - side_ * r * 1.05, p + side_ * r * 1.05], rr * 0.4, body, seg=6)
    # A pressure line off the barrel's head end.
    off = u.cross(side_) * r * 1.2
    b.tube([a + u * r * 1.5 + off * 0.8, a + u * r * 1.5 + off * 1.3, m - u * r * 1.2 + off * 1.3, m - u * r * 1.2 + off * 0.85],
           r * 0.22, "cable", seg=5)


def joint(b, c, r, w, axis="X", core="dark", cap="metal"):
    """A pivot drum: dark core between two flanged caps and their hubs."""
    c = Vector(c)
    a = Vector({"X": (1, 0, 0), "Y": (0, 1, 0), "Z": (0, 0, 1)}[axis])
    b.cylinder(tuple(c), r * 0.84, w, core, axis=axis, seg=20)
    for s in (-1, 1):
        b.cylinder(tuple(c + a * s * (w / 2 - 0.07)), r, 0.14, cap, axis=axis, seg=20)
        b.cylinder(tuple(c + a * s * (w / 2 + 0.02)), r * 0.5, 0.08, core, axis=axis, seg=12)


def vent(b, w, h, n=5, depth=0.1, bar=0.05, mat="dark", frame="metal"):
    """An angled-slat grille in the plate frame, its face at local y = 0."""
    b.frame(0, 0, w, h, bar, depth, depth / 2 - 0.02, frame, bevel=0.0)
    b.box((0, depth * 0.85, 0), (w - bar, 0.02, h - bar), "dark")
    pitch = (h - 2 * bar) / n
    for i in range(n):
        z = -h / 2 + bar + pitch * (i + 0.5)
        b.box((0, depth * 0.45, z), (w - 2 * bar, 0.02, pitch * 1.15), mat, rot=Matrix.Rotation(math.radians(-38), 4, "X"))


def rivets(b, pts, r=0.035, h=0.03, mat="metal"):
    """Bolt heads on a plate face (plate frame): points are (x, z)."""
    for x, z in pts:
        b.cylinder((x, -h / 2 + 0.005, z), r, h, mat, axis="Y", seg=6)
