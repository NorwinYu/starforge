"""Shared hard-surface builder for every asset script (docs/12 §4).

A Builder accumulates parts into one bmesh. Each part is built in a scratch bmesh (bevelled there), then
merged through the current transform stack, so sub-assemblies can be placed, rotated and mirrored with
`with b.xf(matrix):`. Material slots are names; the game picks the shader by slot name.

Vertex colour COLOR_0 carries baked data, not colour: R = ambient occlusion (1 open), G = edge wear
(convex), B = cavity dirt (concave). See lib/bake.py.
"""
import math
from contextlib import contextmanager

import bmesh
import bpy
from mathutils import Matrix, Vector

from . import bake

# Slot order is part of the output (glTF material order), so new names are only ever appended.
MATERIALS = ["paint", "metal", "dark", "cloth", "glass", "screen", "lamp", "white", "gold",
             "paint2", "hazard", "decal", "glow", "thrust", "ice", "cable", "visor", "solar", "net",
             "shell", "crystal", "vein"]
M = {name: i for i, name in enumerate(MATERIALS)}

_PREVIEW = {"paint": (0.5, 0.5, 0.48, 1), "metal": (0.55, 0.56, 0.58, 1), "dark": (0.05, 0.05, 0.05, 1),
            "cloth": (0.6, 0.58, 0.5, 1), "glass": (1.0, 0.7, 0.3, 1), "screen": (1.0, 0.6, 0.0, 1),
            "lamp": (1, 1, 1, 1), "white": (0.95, 0.95, 0.94, 1), "gold": (0.6, 0.5, 0.2, 1),
            "paint2": (0.24, 0.31, 0.39, 1), "hazard": (0.9, 0.7, 0.1, 1), "decal": (0.9, 0.9, 0.9, 1),
            "glow": (1.0, 0.6, 0.1, 1), "thrust": (1.0, 0.5, 0.2, 1), "ice": (0.8, 0.9, 1.0, 1),
            "cable": (0.1, 0.1, 0.1, 1), "visor": (0.3, 0.5, 0.6, 1), "solar": (0.05, 0.08, 0.2, 1), "net": (0.3, 0.3, 0.25, 1),
            "shell": (0.10, 0.13, 0.17, 1), "crystal": (0.45, 0.90, 1.0, 1), "vein": (0.5, 1.0, 1.0, 1)}
_materials = {}


def material(name):
    if name not in _materials:
        m = bpy.data.materials.new(name)
        m.diffuse_color = _PREVIEW[name]
        _materials[name] = m
    return _materials[name]


def clear_scene():
    for coll in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for block in list(coll):
            coll.remove(block)
    _materials.clear()


def rot(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def tr(x, y, z):
    return Matrix.Translation(Vector((x, y, z)))


MIRROR_X = Matrix.Diagonal((-1.0, 1.0, 1.0, 1.0))


class Builder:
    def __init__(self, seed=0):
        self.seed = seed
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.screen_rects = []
        self._xf = [Matrix.Identity(4)]
        self.parts = []

    # -- transform stack ---------------------------------------------------------------------------------
    @contextmanager
    def xf(self, m):
        self._xf.append(self._xf[-1] @ m)
        try:
            yield
        finally:
            self._xf.pop()

    # -- moving parts ----------------------------------------------------------------------------------
    @contextmanager
    def part(self, name, pivot=None, parent=None, extras=None):
        """Everything built inside the block is one moving part of a static model (docs/04 §11).

        The model is still built, densified and baked as one mesh, so the ambient occlusion runs across the
        joints; finish() then splits each part off into a child object whose origin is its pivot, and the
        game turns it there. `extras` say how it moves; `parent` is the name of the part it hangs from.
        A block with the name of a part that exists already adds to that part, so the order in which a
        script builds (and draws its random numbers) need not change to group a part.
        """
        bm = self.bm
        layer = bm.faces.layers.int.get("part") or bm.faces.layers.int.new("part")
        known = [p for p in self.parts if p["name"] == name]
        if known:
            index = known[0]["index"]
        else:
            index = len(self.parts) + 1
            self.parts.append({"name": name, "pivot": Vector(pivot), "parent": parent, "extras": extras or {},
                               "index": index})
        before = set(bm.faces)
        try:
            yield
        finally:
            # Faces a nested block claimed already keep their part.
            for f in bm.faces:
                if f not in before and f[layer] == 0:
                    f[layer] = index
    # -- merging ---------------------------------------------------------------------------------------
    def merge(self, src, mat, smooth=True, uv_rect=None, uvs=None):
        """uv_rect maps local (x, z) onto 0..1; uvs gives explicit per-vertex UVs keyed by source vertex.
        `mat` is a slot name or a function of the source face returning one."""
        xf = self._xf[-1]
        flip = xf.determinant() < 0
        vmap = {}
        if callable(mat):
            src.normal_update()
        for v in src.verts:
            vmap[v] = self.bm.verts.new(xf @ v.co)
        for f in src.faces:
            vs = [vmap[v] for v in f.verts]
            src_vs = list(f.verts)
            if flip:
                vs.reverse()
                src_vs.reverse()
            try:
                nf = self.bm.faces.new(vs)
            except ValueError:
                continue
            nf.material_index = M[mat(f) if callable(mat) else mat]
            nf.smooth = smooth
            if uv_rect:
                (x0, z0, x1, z1) = uv_rect
                for loop, sv in zip(nf.loops, src_vs):
                    co = sv.co
                    loop[self.uv].uv = ((co.x - x0) / (x1 - x0), (co.z - z0) / (z1 - z0))
            elif uvs:
                for loop, sv in zip(nf.loops, src_vs):
                    loop[self.uv].uv = uvs[sv.index]
        src.free()

    # -- primitives ------------------------------------------------------------------------------------
    def box(self, c, s, mat, bevel=0.0, seg=2, rot=None, smooth=True):
        t = bmesh.new()
        m = Matrix.Translation(Vector(c)) @ (rot if rot is not None else Matrix.Identity(4)) @ Matrix.Diagonal((*s, 1.0))
        bmesh.ops.create_cube(t, size=1.0, matrix=m)
        if bevel > 0:
            bmesh.ops.bevel(t, geom=list(t.verts) + list(t.edges), offset=bevel, segments=seg,
                            affect="EDGES", profile=0.5, clamp_overlap=True)
        self.merge(t, mat, smooth)

    def cylinder(self, c, r, depth, mat, axis="Y", seg=12, bevel=0.0, r2=None):
        t = bmesh.new()
        rot = {"Z": Matrix.Identity(4), "Y": Matrix.Rotation(math.pi / 2, 4, "X"), "X": Matrix.Rotation(math.pi / 2, 4, "Y")}[axis]
        bmesh.ops.create_cone(t, cap_ends=True, cap_tris=False, segments=seg, radius1=r,
                              radius2=r if r2 is None else r2, depth=depth,
                              matrix=Matrix.Translation(Vector(c)) @ rot)
        if bevel > 0:
            rim = [e for e in t.edges if len(e.link_faces) == 2 and abs(e.calc_face_angle(0)) > 0.8]
            bmesh.ops.bevel(t, geom=rim + list({v for e in rim for v in e.verts}), offset=bevel, segments=1,
                            affect="EDGES", profile=0.5, clamp_overlap=True)
        self.merge(t, mat)

    def tube(self, pts, r, mat, seg=8, caps=True):
        """A round tube along a polyline, with parallel-transported rings."""
        pts = [Vector(p) for p in pts]
        t = bmesh.new()
        rings = []
        up = Vector((0, 0, 1))
        for i, p in enumerate(pts):
            if i == 0:
                tan = (pts[1] - p).normalized()
            elif i == len(pts) - 1:
                tan = (p - pts[i - 1]).normalized()
            else:
                tan = ((pts[i + 1] - p).normalized() + (p - pts[i - 1]).normalized()).normalized()
            if abs(tan.dot(up)) > 0.95:
                up = Vector((1, 0, 0))
            side = tan.cross(up).normalized()
            up = side.cross(tan).normalized()
            ring = []
            for k in range(seg):
                a = 2 * math.pi * k / seg
                ring.append(t.verts.new(p + (side * math.cos(a) + up * math.sin(a)) * r))
            rings.append(ring)
        for i in range(len(rings) - 1):
            a, b = rings[i], rings[i + 1]
            for k in range(seg):
                t.faces.new([a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]])
        if caps:
            t.faces.new(list(reversed(rings[0])))
            t.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        self.merge(t, mat)

    def ring(self, c, r_in, r_out, depth, mat, seg=24, axis_y=True):
        """A flat annulus facing -Y with thickness `depth` toward +Y (a flange)."""
        t = bmesh.new()
        cx, cy, cz = c
        layers = []
        for (r, y) in ((r_out, cy), (r_in, cy), (r_in, cy + depth), (r_out, cy + depth)):
            layers.append([t.verts.new((cx + r * math.cos(2 * math.pi * k / seg), y, cz + r * math.sin(2 * math.pi * k / seg))) for k in range(seg)])
        for li in range(4):
            a, b = layers[li], layers[(li + 1) % 4]
            for k in range(seg):
                t.faces.new([a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        self.merge(t, mat, smooth=False)

    def disc(self, c, r, mat, seg=24):
        t = bmesh.new()
        cx, cy, cz = c
        vs = [t.verts.new((cx + r * math.cos(-2 * math.pi * k / seg), cy, cz + r * math.sin(-2 * math.pi * k / seg))) for k in range(seg)]
        f = t.faces.new(vs)
        f.normal_update()
        if f.normal.y > 0:
            f.normal_flip()
        self.merge(t, mat, smooth=False)

    def quad_front(self, x0, z0, x1, z1, y, mat, uv=False):
        """An axis-aligned rectangle at depth y facing -Y."""
        t = bmesh.new()
        vs = [t.verts.new(p) for p in ((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1))]
        t.faces.new(vs)
        self.merge(t, mat, smooth=False, uv_rect=(x0, z0, x1, z1) if uv else None)

    def quad(self, origin, u, v, mat, uv=(0.0, 0.0, 1.0, 1.0)):
        """A parallelogram origin + s*u + t*v, front face toward u x v, with UVs mapped onto `uv` (u0, v0, u1, v1)."""
        o, u, v = Vector(origin), Vector(u), Vector(v)
        t = bmesh.new()
        vs = [t.verts.new(p) for p in (o, o + u, o + u + v, o + v)]
        t.faces.new(vs)
        u0, v0, u1, v1 = uv
        t.verts.index_update()
        self.merge(t, mat, smooth=False, uvs={0: (u0, v0), 1: (u1, v0), 2: (u1, v1), 3: (u0, v1)})

    def frame(self, cx, cz, w, h, bar, depth, y, mat, bevel=0.004):
        """A rectangular picture frame of square bars lying in the XZ plane."""
        self.box((cx, y, cz + h / 2 - bar / 2), (w, depth, bar), mat, bevel)
        self.box((cx, y, cz - h / 2 + bar / 2), (w, depth, bar), mat, bevel)
        self.box((cx - w / 2 + bar / 2, y, cz), (bar, depth, h - 2 * bar), mat, bevel)
        self.box((cx + w / 2 - bar / 2, y, cz), (bar, depth, h - 2 * bar), mat, bevel)

    def corrugated_front(self, x0, x1, z0, z1, y_base, depth, pitch, mat):
        """Vertical trapezoidal corrugation (like a container end wall) facing -Y."""
        t = bmesh.new()
        n = max(1, round((x1 - x0) / pitch))
        p = (x1 - x0) / n
        prof = []
        for i in range(n):
            xa = x0 + i * p
            prof += [(xa, 0.0), (xa + p * 0.18, -depth), (xa + p * 0.5, -depth), (xa + p * 0.68, 0.0)]
        prof.append((x1, 0.0))
        bot = [t.verts.new((x, y_base + dy, z0)) for x, dy in prof]
        top = [t.verts.new((x, y_base + dy, z1)) for x, dy in prof]
        for i in range(len(prof) - 1):
            t.faces.new([bot[i], bot[i + 1], top[i + 1], top[i]])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        for f in t.faces:
            f.normal_update()
            if f.normal.y > 0.01:
                f.normal_flip()
        self.merge(t, mat, smooth=False)

    def quilt(self, x0, x1, z0, z1, y, puff, cells_x, cells_z, mat, rng):
        """Quilted insulation blanket: a grid puffed between stitch lines, with a little sag noise."""
        t = bmesh.new()
        sub = 4
        nx, nz = cells_x * sub, cells_z * sub
        grid = []
        for j in range(nz + 1):
            row = []
            for i in range(nx + 1):
                u, v = i / nx, j / nz
                cu = (i % sub) / sub
                cv = (j % sub) / sub
                bulge = math.sin(math.pi * cu) * math.sin(math.pi * cv)
                sag = 0.15 * math.sin(u * 9.1 + v * 3.7) * math.sin(v * 7.3)
                edge = min(u, 1 - u, v, 1 - v)
                lift = puff * (bulge * (0.85 + 0.15 * rng.random()) + 0.25 + sag * 0.5) * min(1.0, edge * 30)
                row.append(t.verts.new((x0 + (x1 - x0) * u, y - lift, z0 + (z1 - z0) * v)))
            grid.append(row)
        for j in range(nz):
            for i in range(nx):
                t.faces.new([grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]])
        for f in t.faces:
            f.normal_update()
            if f.normal.y > 0:
                f.normal_flip()
        self.merge(t, mat, smooth=True)

    # -- hard-surface parts for machines -----------------------------------------------------------------
    def prism(self, outline, y0, y1, mat, bevel=0.0, seg=1):
        """A polygon in the XZ plane (counter-clockwise seen from -Y) extruded from y0 to y1."""
        t = bmesh.new()
        front = [t.verts.new((x, y0, z)) for x, z in outline]
        back = [t.verts.new((x, y1, z)) for x, z in outline]
        t.faces.new(front)
        t.faces.new(list(reversed(back)))
        n = len(outline)
        for i in range(n):
            j = (i + 1) % n
            t.faces.new([front[i], back[i], back[j], front[j]])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        if bevel > 0:
            bmesh.ops.bevel(t, geom=list(t.verts) + list(t.edges), offset=bevel, segments=seg,
                            affect="EDGES", profile=0.5, clamp_overlap=True)
        self.merge(t, mat, smooth=True)

    def hull(self, points, mat, bevel=0.0, seg=1):
        """Convex hull of a point cloud: chamfered armour blocks, wedges, irregular chunks."""
        t = bmesh.new()
        for p in points:
            t.verts.new(p)
        bmesh.ops.convex_hull(t, input=list(t.verts))
        # Drop interior leftovers from the hull operator.
        loose = [v for v in t.verts if not v.link_faces]
        if loose:
            bmesh.ops.delete(t, geom=loose, context="VERTS")
        bmesh.ops.dissolve_limit(t, angle_limit=math.radians(1.0), verts=list(t.verts), edges=list(t.edges))
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        if bevel > 0:
            bmesh.ops.bevel(t, geom=list(t.verts) + list(t.edges), offset=bevel, segments=seg,
                            affect="EDGES", profile=0.5, clamp_overlap=True)
        self.merge(t, mat, smooth=True)

    def chamfer_box(self, c, s, ch, mat, bevel=0.0, top=None):
        """Box with 45-degree chamfers of size `ch` on the four edges parallel to Y; `top` narrows the +Z face."""
        x, y, z = c
        hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
        tx = hx if top is None else top / 2
        pts = []
        for yy in (y - hy, y + hy):
            pts += [(x - hx + ch, yy, z - hz), (x + hx - ch, yy, z - hz), (x + hx, yy, z - hz + ch), (x + tx, yy, z + hz - ch),
                    (x + tx - ch, yy, z + hz), (x - tx + ch, yy, z + hz), (x - tx, yy, z + hz - ch), (x - hx, yy, z - hz + ch)]
        self.hull(pts, mat, bevel)

    def ball(self, c, r, mat, n=48):
        """An ellipsoid (r is a number or a 3-tuple of radii) as the hull of a Fibonacci point set."""
        rx, ry, rz = (r, r, r) if isinstance(r, (int, float)) else r
        pts = []
        for i in range(n):
            z = 1 - 2 * (i + 0.5) / n
            rr = math.sqrt(max(0.0, 1 - z * z))
            a = i * math.pi * (3 - math.sqrt(5))
            pts.append((c[0] + rx * rr * math.cos(a), c[1] + ry * rr * math.sin(a), c[2] + rz * z))
        self.hull(pts, mat)

    def bolts(self, pts, r, mat, axis="Y", h=0.04, seg=6):
        for p in pts:
            self.cylinder(p, r, h, mat, axis=axis, seg=seg)

    def nozzle(self, c, r_throat, r_exit, length, mat, inner="thrust", axis="-Y", seg=16, wall=0.06):
        """A bell nozzle opening along `axis`, with a glowing inner face."""
        t = bmesh.new()
        prof = []
        n = 5
        for i in range(n + 1):
            u = i / n
            prof.append((r_throat + (r_exit - r_throat) * (u ** 0.7), u * length))
        outer = []
        inner_ring = []
        for (r, d) in prof:
            outer.append([t.verts.new(((r + wall) * math.cos(2 * math.pi * k / seg), d, (r + wall) * math.sin(2 * math.pi * k / seg))) for k in range(seg)])
            inner_ring.append([t.verts.new((r * math.cos(2 * math.pi * k / seg), d, r * math.sin(2 * math.pi * k / seg))) for k in range(seg)])
        for i in range(n):
            for k in range(seg):
                k2 = (k + 1) % seg
                t.faces.new([outer[i][k], outer[i][k2], outer[i + 1][k2], outer[i + 1][k]])
        lip = outer[n], inner_ring[n]
        for k in range(seg):
            k2 = (k + 1) % seg
            t.faces.new([lip[0][k], lip[0][k2], lip[1][k2], lip[1][k]])
        t.faces.new([v for v in outer[0]])
        ti = bmesh.new()
        iv = [[ti.verts.new(v.co) for v in ring] for ring in inner_ring]
        for i in range(n):
            for k in range(seg):
                k2 = (k + 1) % seg
                ti.faces.new([iv[i][k], iv[i + 1][k], iv[i + 1][k2], iv[i][k2]])
        ti.faces.new(list(reversed(iv[0])))

        # An open bell is not a closed solid, so normals are set by hand: the shell faces away from the
        # axis, the lip faces out of the exit, the throat cap faces back; the glowing liner faces the axis.
        def orient(bm, outward):
            for f in bm.faces:
                f.normal_update()
                c = f.calc_center_median()
                radial = Vector((c.x, 0.0, c.z))
                if radial.length < 1e-4 or all(abs(v.co.y) < 1e-6 for v in f.verts):
                    want = Vector((0, -1 if outward else 1, 0))
                elif all(abs(v.co.y - length) < 1e-6 for v in f.verts):
                    want = Vector((0, 1, 0))
                else:
                    want = radial if outward else -radial
                if f.normal.dot(want) < 0:
                    f.normal_flip()

        orient(t, True)
        orient(ti, False)
        # Point the bell: profile runs along +Y from the throat.
        to_axis = {"-Y": rot("Z", 180), "Y": Matrix.Identity(4), "-Z": rot("X", -90), "Z": rot("X", 90),
                   "X": rot("Z", -90), "-X": rot("Z", 90)}[axis]
        with self.xf(tr(*c) @ to_axis):
            self.merge(t, mat, smooth=True)
            self.merge(ti, inner, smooth=True)

    def weld(self, pts, r, mat="metal", seg=6, hook=None):
        """A weld bead along a polyline: a lumpy tube. `hook` adds a short tail at the end, e.g. bending left."""
        pts = [Vector(p) for p in pts]
        if hook is not None:
            d = (pts[-1] - pts[-2]).normalized()
            pts.append(pts[-1] + d * r * 3 + Vector(hook))
        dense = []
        for i in range(len(pts) - 1):
            a, b = pts[i], pts[i + 1]
            n = max(2, int((b - a).length / (r * 1.6)))
            for k in range(n):
                dense.append(a.lerp(b, k / n))
        dense.append(pts[-1])
        t = bmesh.new()
        rings = []
        up = Vector((0, 0, 1))
        for i, p in enumerate(dense):
            tan = (dense[min(i + 1, len(dense) - 1)] - dense[max(i - 1, 0)]).normalized()
            if abs(tan.dot(up)) > 0.95:
                up = Vector((1, 0, 0))
            side = tan.cross(up).normalized()
            up = side.cross(tan).normalized()
            rr = r * (0.75 + 0.25 * math.cos(i * 2.2)) * (0.5 if i == len(dense) - 1 else 1)
            rings.append([t.verts.new(p + (side * math.cos(2 * math.pi * k / seg) + up * math.sin(2 * math.pi * k / seg)) * rr) for k in range(seg)])
        for i in range(len(rings) - 1):
            for k in range(seg):
                t.faces.new([rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]])
        t.faces.new(list(reversed(rings[0])))
        t.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        self.merge(t, mat)

    # -- output ----------------------------------------------------------------------------------------
    def densify(self, max_edge):
        """Split big painted faces into triangles no longer than `max_edge`.

        Wear and dirt are per-vertex, so a big face with vertices only at its rim would get its rim's wear
        smeared across the whole face. Interior vertices are flat and carry none.
        """
        bm = self.bm
        skip = {M[n] for n in ("glass", "screen", "lamp", "glow", "thrust", "decal", "visor")}
        dense = bm.faces.layers.int.new("dense")
        big = [f for f in bm.faces if f.material_index not in skip and f.calc_area() > max_edge * max_edge]
        if not big:
            bm.faces.layers.int.remove(dense)
            return
        for f in bmesh.ops.triangulate(bm, faces=big)["faces"]:
            f[dense] = 1
        for _ in range(8):
            long = [e for e in bm.edges if e.calc_length() > max_edge and any(f[dense] for f in e.link_faces)]
            if not long:
                break
            bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=False)
            ngons = [f for f in bm.faces if f[dense] and len(f.verts) > 3]
            for f in bmesh.ops.triangulate(bm, faces=ngons)["faces"]:
                f[dense] = 1
        bm.faces.layers.int.remove(dense)

    def finish(self, name, extras=None, sharp_angle=35.0, ao_dist=0.6, ao_rays=40, tree=None, origin=None):
        """Bake, write the mesh and return the object. `tree` bakes AO against a whole assembly;
        `origin` moves the object origin there (vertices stay where they are in world space)."""
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.normal_update()
        bake.bake_vertex_data(bm, ao_dist, ao_rays, self.seed, tree)
        if self.parts:
            return self._split(name, extras, sharp_angle)
        if origin is not None:
            bmesh.ops.translate(bm, verts=bm.verts, vec=-Vector(origin))
        obj = _object(name, bm, sharp_angle)
        if origin is not None:
            obj.location = Vector(origin)
        for k, v in (extras or {}).items():
            obj[k] = v
        return obj

    def _split(self, name, extras, sharp_angle):
        """One object for the fixed body and a child object per moving part, each with its origin on its pivot."""
        bm = self.bm
        root = _object(name, _only(bm, 0), sharp_angle)
        for k, v in (extras or {}).items():
            root[k] = v
        objs, pivots = {}, {}
        for p in self.parts:
            sub = _only(bm, p["index"])
            bmesh.ops.translate(sub, verts=sub.verts, vec=-p["pivot"])
            obj = _object(p["name"], sub, sharp_angle)
            # three's GLTFLoader strips dots from node names, so the canonical name also travels as an extra.
            obj["id"] = p["name"]
            for k, v in p["extras"].items():
                obj[k] = v
            parent = p["parent"]
            obj.parent = objs[parent] if parent else root
            obj.location = p["pivot"] - (pivots[parent] if parent else Vector((0, 0, 0)))
            objs[p["name"]] = obj
            pivots[p["name"]] = p["pivot"]
        bm.free()
        bpy.context.view_layer.update()
        return root


def _only(bm, index):
    """A copy of the faces of one part (0: the fixed body)."""
    sub = bm.copy()
    layer = sub.faces.layers.int["part"]
    bmesh.ops.delete(sub, geom=[f for f in sub.faces if f[layer] != index], context="FACES")
    sub.faces.layers.int.remove(layer)
    return sub


def _object(name, bm, sharp_angle):
    """Write a baked bmesh into a new object with the material slots it uses, and free the bmesh."""
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for mname in MATERIALS:
        mesh.materials.append(material(mname))
    mesh.set_sharp_from_angle(angle=math.radians(sharp_angle))
    # Drop unused slots so the glTF only has primitives that exist.
    indices = [p.material_index for p in mesh.polygons]
    used = sorted(set(indices))
    remap = {old: new for new, old in enumerate(used)}
    mats = [mesh.materials[i] for i in used]
    mesh.materials.clear()
    for m in mats:
        mesh.materials.append(m)
    # Clearing the slots resets every face to slot 0, so the indices are written back afterwards.
    for p, old in zip(mesh.polygons, indices):
        p.material_index = remap[old]
    mesh.color_attributes.active_color = mesh.color_attributes["Color"]
    mesh.color_attributes.render_color_index = mesh.color_attributes.active_color_index
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def tris(obj):
    """Triangles in an object and in the moving parts that hang from it."""
    own = sum(len(p.vertices) - 2 for p in obj.data.polygons) if obj.type == "MESH" else 0
    return own + sum(tris(c) for c in obj.children)


class Assembly:
    """Rigid parts in a node hierarchy (docs/12 §7): every part is its own object whose origin is its pivot.

    Parts are built in one shared world space at the rest pose, so AO is baked across the whole machine.
    Sockets are empties; the game finds them by name.
    """

    def __init__(self, seed):
        self.seed = seed
        self.parts = []
        self.sockets = []

    def part(self, name, pivot, parent=None, extras=None):
        b = Builder(seed=self.seed + 7 * len(self.parts))
        self.parts.append({"name": name, "b": b, "pivot": Vector(pivot), "parent": parent, "extras": extras or {}})
        return b

    def socket(self, name, loc, parent):
        self.sockets.append({"name": name, "loc": Vector(loc), "parent": parent})

    def finish(self, root_name, root_extras=None, sharp_angle=35.0, ao_dist=0.6, ao_rays=40, max_edge=None):
        if max_edge:
            for p in self.parts:
                p["b"].densify(max_edge)
        tree = bake.tree_of([p["b"].bm for p in self.parts], skip={M["decal"], M["glass"], M["lamp"], M["screen"]})
        root = bpy.data.objects.new(root_name, None)
        bpy.context.scene.collection.objects.link(root)
        # three's GLTFLoader strips dots from node names, so the canonical name also travels as an extra.
        root["id"] = root_name
        for k, v in (root_extras or {}).items():
            root[k] = v
        objs, pivots = {}, {root_name: Vector((0, 0, 0))}
        for p in self.parts:
            objs[p["name"]] = p["b"].finish(p["name"], p["extras"], sharp_angle, ao_dist, ao_rays, tree=tree, origin=p["pivot"])
            pivots[p["name"]] = p["pivot"]
        objs[root_name] = root

        def attach(obj, parent, loc):
            parent = parent or root_name
            obj.parent = objs[parent]
            obj.location = loc - pivots[parent]

        for p in self.parts:
            objs[p["name"]]["id"] = p["name"]
            attach(objs[p["name"]], p["parent"], p["pivot"])
        for s in self.sockets:
            e = bpy.data.objects.new(s["name"], None)
            e["id"] = s["name"]
            e.empty_display_size = 0.2
            bpy.context.scene.collection.objects.link(e)
            attach(e, s["parent"], s["loc"])
        return root, objs

    def tris(self, objs):
        return sum(tris(o) for o in objs.values() if o.type == "MESH")
