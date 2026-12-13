"""Vertex-data bake (docs/12 §6.3, option two): AO from ray casts plus convexity for wear and dirt."""
import math
import random

from mathutils import Vector
from mathutils.bvhtree import BVHTree


def hemisphere_dirs(n, rng):
    """Cosine-weighted directions around +Z, stratified so every bake uses the same well-spread set."""
    dirs = []
    side = int(math.ceil(math.sqrt(n)))
    for i in range(side):
        for j in range(side):
            if len(dirs) >= n:
                break
            u = (i + rng.random()) / side
            v = (j + rng.random()) / side
            r = math.sqrt(u)
            a = 2 * math.pi * v
            dirs.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(max(0.0, 1 - u)))))
    return dirs


def tree_of(bms, skip=()):
    """One BVH over several bmeshes, for baking AO across the parts of an assembly.
    Faces whose material index is in `skip` (decals, glass) cast no occlusion."""
    verts, polys = [], []
    for bm in bms:
        base = len(verts)
        verts += [v.co.copy() for v in bm.verts]
        bm.verts.index_update()
        polys += [[base + v.index for v in f.verts] for f in bm.faces if f.material_index not in skip]
    return BVHTree.FromPolygons(verts, polys)


def bake_vertex_data(bm, ao_dist, ao_rays, seed, tree=None):
    """Per-corner AO from ray casts against the mesh itself (or `tree`), plus per-vertex convexity."""
    rng = random.Random(seed)
    dirs = hemisphere_dirs(ao_rays, rng)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    if tree is None:
        tree = BVHTree.FromBMesh(bm)
    layer = bm.loops.layers.float_color.new("Color")

    convex = {}
    for v in bm.verts:
        if not v.link_edges:
            continue
        n = v.normal
        acc = 0.0
        for e in v.link_edges:
            d = e.other_vert(v).co - v.co
            ln = d.length
            if ln > 1e-6:
                acc += n.dot(d / ln)
        convex[v.index] = acc / len(v.link_edges)

    cache = {}
    for f in bm.faces:
        n = f.normal
        if n.length < 0.5:
            continue
        basis = n.to_track_quat("Z", "Y").to_matrix()
        fc = f.calc_center_median()
        key_n = (round(n.x, 2), round(n.y, 2), round(n.z, 2))
        for loop in f.loops:
            v = loop.vert
            key = (v.index, key_n)
            if key not in cache:
                origin = v.co + (fc - v.co) * 0.02 + n * 0.002
                occ = 0.0
                for d in dirs:
                    hit = tree.ray_cast(origin, basis @ d, ao_dist)
                    if hit[0] is not None:
                        occ += 1.0 - (hit[3] / ao_dist) ** 0.5
                cache[key] = 1.0 - occ / len(dirs)
            c = convex.get(v.index, 0.0)
            wear = max(0.0, min(1.0, -c * 3.0))
            dirt = max(0.0, min(1.0, c * 3.0))
            loop[layer] = (cache[key], wear, dirt, 1.0)
