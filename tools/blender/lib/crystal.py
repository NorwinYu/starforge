"""Crystal vocabulary for the star beasts (docs/01): shards, sprays, veins, plates and pockets.

Everything is built in Blender space: Z up, the front of a model toward -Y, one unit one metre.
Three slots carry the look, and the game gives each its own shader: shell is the mineral body,
crystal the shards that grow out of it, vein the light in the cracks between them.
"""
import math

from mathutils import Vector


def _frame(a, c):
    """An orthonormal frame (origin, x, y, z) whose z axis runs from point a to point c."""
    a, c = Vector(a), Vector(c)
    z = c - a
    if z.length < 1e-6:
        return None
    z.normalize()
    up = Vector((0.0, 0.0, 1.0))
    if abs(z.dot(up)) > 0.95:
        up = Vector((0.0, 1.0, 0.0))
    x = up.cross(z).normalized()
    y = z.cross(x).normalized()
    return a, x, y, z


def shard(b, base, tip, r, mat="crystal", seg=6, shoulder=0.62, taper=0.8, twist=0.0, root=0.0):
    """One crystal: a prism that narrows from base, then turns in to a point at tip.

    shoulder is how far along the length the faces turn toward the tip (0..1), taper the radius
    there relative to the base, twist how far the shoulder ring is turned (radians), and root
    how far below the base the crystal is cut to a point (0 leaves it flat).
    """
    f = _frame(base, tip)
    if f is None:
        return
    a, x, y, z = f
    length = (Vector(tip) - a).length
    pts = []
    for i in range(seg):
        ang = 2 * math.pi * i / seg
        pts.append(tuple(a + (x * math.cos(ang) + y * math.sin(ang)) * r))
        ang2 = ang + twist
        pts.append(tuple(a + z * (length * shoulder) + (x * math.cos(ang2) + y * math.sin(ang2)) * (r * taper)))
    pts.append(tuple(a + z * length))
    if root > 0:
        pts.append(tuple(a - z * (length * root)))
    b.hull(pts, mat)


def spray(b, c, axis, n, length, r, rng, spread=0.55, mat="crystal", seg=6, sink=0.0):
    """A spray of n crystals growing out of point c along axis, each leaning its own way.

    The first crystal is the longest and stands closest to the axis; sink starts them below the
    surface so that none of them shows a flat foot.
    """
    c = Vector(c)
    f = _frame(c, c + Vector(axis))
    if f is None:
        return
    _, x, y, z = f
    for i in range(n):
        ang = 2 * math.pi * i / n + rng.uniform(-0.35, 0.35)
        lean = spread * rng.uniform(0.35, 1.0)
        d = (z + (x * math.cos(ang) + y * math.sin(ang)) * lean).normalized()
        ln = length * rng.uniform(0.45, 1.0) * (1.25 if i == 0 else 1.0)
        rad = r * rng.uniform(0.6, 1.0) * (1.2 if i == 0 else 1.0)
        start = c - d * (sink * rng.uniform(0.3, 1.0))
        shard(b, tuple(start), tuple(start + d * ln), rad, mat, seg=seg,
              shoulder=rng.uniform(0.5, 0.75), taper=rng.uniform(0.7, 0.9), twist=rng.uniform(-0.4, 0.4))


def vein(b, pts, w, normal, mat="vein", thick=None):
    """A crack of light: a ribbon w wide following the polyline pts, standing proud of the surface."""
    thick = w * 0.35 if thick is None else thick
    n = Vector(normal).normalized()
    for p0, p1 in zip(pts, pts[1:]):
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        if d.length < 1e-6:
            continue
        side = d.cross(n)
        if side.length < 1e-6:
            continue
        side = side.normalized() * (w / 2)
        up = n * thick
        b.hull([tuple(p0 - side), tuple(p0 + side), tuple(p1 - side), tuple(p1 + side),
                tuple(p0 - side + up), tuple(p0 + side + up), tuple(p1 - side + up), tuple(p1 + side + up)], mat)


def plate(b, c, s, rng, mat="shell", n=7, bevel=0.04):
    """A broken slab of mineral shell: an irregular polygon with bevelled edges, centred on c.

    s is the half extent in x and y and the thickness in z; the slab lies in the XY plane.
    """
    cx, cy, cz = c
    sx, sy, sz = s
    pts = []
    for i in range(n):
        ang = 2 * math.pi * i / n + rng.uniform(-0.18, 0.18)
        rr = rng.uniform(0.78, 1.0)
        pts.append((cx + sx * rr * math.cos(ang), cy + sy * rr * math.sin(ang), cz + sz * rng.uniform(0.25, 0.5)))
        pts.append((cx + sx * rr * 0.86 * math.cos(ang), cy + sy * rr * 0.86 * math.sin(ang), cz - sz * rng.uniform(0.5, 1.0)))
    b.hull(pts, mat, bevel=bevel)


def pocket(b, c, axis, r, rng, n=9, mat="crystal", core="vein"):
    """A hollow of light: a glowing core with small crystals standing out of it around axis."""
    c = Vector(c)
    b.ball(tuple(c), r * 0.55, core, n=12)
    spray(b, tuple(c), axis, n, r * 1.9, r * 0.24, rng, spread=0.9, mat=mat, seg=5)
