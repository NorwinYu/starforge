"""Texture bake (docs/12 §5, §6.3, plan one): a second, packed UV set and two atlases per machine.

  mask   R = ambient occlusion (1 open), G = convex edge (wear), B = cavity (1 open, low in creases and gaps)
  normal object-space normals in glTF axes (x, z, -y), with every hard edge rounded by Cycles' bevel shader

Object space, not tangent space: parts are rigid and baked at rest with no rotation, so the map needs no
tangents and survives UV seams. Faces in `skip` slots (screens, lamps, decals) get no atlas space.

Detail floaters (`Builder.detail`) are extra geometry that only exists for the bake: panel lines, rivets and
grilles that sit on the surface and are projected into both maps, never exported.
"""
import math
import os
import time

import bmesh
import bpy
import numpy as np

SKIP = {"glass", "screen", "lamp", "glow", "thrust", "decal", "visor"}


def _gpu():
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("METAL", "OPTIX", "CUDA", "HIP", "ONEAPI"):
        try:
            prefs.compute_device_type = kind
            break
        except TypeError:
            continue
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    sc.cycles.device = "GPU"


def _select(objs, active):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active


def unwrap(meshes, margin):
    """One packed atlas across every mesh, at a single texel density."""
    for o in meshes:
        me = o.data
        uv = me.uv_layers.get("bake") or me.uv_layers.new(name="bake")
        me.uv_layers.active = uv
    _select(meshes, meshes[0])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="FACE")
    for o in meshes:
        skip = {i for i, m in enumerate(o.data.materials) if m and m.name in SKIP}
        bm = bmesh.from_edit_mesh(o.data)
        layer = bm.loops.layers.uv["bake"]
        for f in bm.faces:
            f.select_set(f.material_index not in skip)
            if f.material_index in skip:
                # Zero area: the bake never rasterises them, so they cannot overwrite packed islands.
                for loop in f.loops:
                    loop[layer].uv = (0.0, 0.0)
        bmesh.update_edit_mesh(o.data)
    bpy.ops.uv.smart_project(angle_limit=math.radians(52), island_margin=0.0, area_weight=0.0,
                             correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(udim_source="CLOSEST_UDIM", rotate=True, rotate_method="ANY", scale=True,
                            merge_overlap=False, margin_method="FRACTION", margin=margin, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")


def _node(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items():
        if k in n.inputs:
            n.inputs[k].default_value = v
        else:
            setattr(n, k, v)
    return n


def _bake_material(img, mode, bevel_r):
    """A material whose surface is the quantity to bake; `img` is the active target."""
    m = bpy.data.materials.new(f"bake.{mode}")
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bev = _node(nt, "ShaderNodeBevel", samples=16, Radius=bevel_r)
    if mode == "mask":
        geo = nt.nodes.new("ShaderNodeNewGeometry")
        ao = _node(nt, "ShaderNodeAmbientOcclusion", samples=8, Distance=2.5)
        near = _node(nt, "ShaderNodeAmbientOcclusion", samples=8, Distance=0.18)
        dot = _node(nt, "ShaderNodeVectorMath", operation="DOT_PRODUCT")
        nt.links.new(bev.outputs["Normal"], dot.inputs[0])
        nt.links.new(geo.outputs["Normal"], dot.inputs[1])
        edge = _node(nt, "ShaderNodeMath", operation="MULTIPLY_ADD", use_clamp=True)
        nt.links.new(dot.outputs["Value"], edge.inputs[0])
        edge.inputs[1].default_value = -9.0
        edge.inputs[2].default_value = 9.0
        # An edge is a worn one where nothing is close by; in a crease the near AO is low.
        convex = _node(nt, "ShaderNodeMath", operation="MULTIPLY", use_clamp=True)
        nt.links.new(edge.outputs[0], convex.inputs[0])
        nt.links.new(near.outputs["AO"], convex.inputs[1])
        comb = nt.nodes.new("ShaderNodeCombineColor")
        nt.links.new(ao.outputs["AO"], comb.inputs[0])
        nt.links.new(convex.outputs[0], comb.inputs[1])
        nt.links.new(near.outputs["AO"], comb.inputs[2])
        em = nt.nodes.new("ShaderNodeEmission")
        nt.links.new(comb.outputs[0], em.inputs["Color"])
        nt.links.new(em.outputs[0], out.inputs["Surface"])
    else:
        bsdf = nt.nodes.new("ShaderNodeBsdfDiffuse")
        nt.links.new(bev.outputs["Normal"], bsdf.inputs["Normal"])
        nt.links.new(bsdf.outputs[0], out.inputs["Surface"])
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    uvn = nt.nodes.new("ShaderNodeUVMap")
    uvn.uv_map = "bake"
    nt.links.new(uvn.outputs[0], tex.inputs[0])
    nt.nodes.active = tex
    return m


def _joined(meshes, details, name):
    """World-space copy of every mesh (and floater) joined into one object for a single bake call."""
    bm = bmesh.new()
    for o in meshes:
        tmp = bmesh.new()
        tmp.from_mesh(o.data)
        tmp.transform(o.matrix_world)
        me = bpy.data.meshes.new("tmp")
        tmp.to_mesh(me)
        tmp.free()
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    for d in details:
        me = bpy.data.meshes.new("tmp")
        d.to_mesh(me)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def bake_frame(objs, out_glb, size=2048, bevel_r=0.035, samples=24, details=(), margin=0.0025):
    """Unwrap and bake every mesh in `objs`; writes <glb stem>_mask.webp and _normal.webp next to the glb.
    SF_BAKE_SIZE overrides `size` for quick iterations."""
    t0 = time.time()
    size = int(os.environ.get("SF_BAKE_SIZE", size))
    meshes = [o for o in objs.values() if o.type == "MESH"]
    _gpu()
    sc = bpy.context.scene
    sc.cycles.samples = samples
    sc.render.bake.margin = max(4, int(size * margin * 0.8))
    sc.render.bake.margin_type = "EXTEND"
    bpy.context.view_layer.update()
    unwrap(meshes, margin)
    t_uv = time.time() - t0
    stem = os.path.splitext(out_glb)[0]
    details = [d for d in details if len(d.faces)]
    # With floaters the surface is projected from a joined high-detail copy onto the parts.
    high = _joined(meshes, details, "bake.high") if details else None
    if high:
        for o in meshes:
            o.visible_camera = o.visible_diffuse = o.visible_glossy = o.visible_shadow = False
        bk = sc.render.bake
        bk.use_selected_to_active = True
        bk.cage_extrusion = 0.06
        bk.max_ray_distance = 0.12
    timings = {}
    for mode in ("mask", "normal"):
        img = bpy.data.images.new(f"{os.path.basename(stem)}_{mode}", size, size, float_buffer=True, alpha=False)
        img.colorspace_settings.name = "Non-Color"
        mat = _bake_material(img, mode, bevel_r)
        saved = {}
        targets = meshes + ([high] if high else [])
        for o in targets:
            saved[o.name] = [s.material for s in o.material_slots]
            for s in o.material_slots:
                s.material = mat
        t = time.time()
        if high:
            for o in meshes:
                _select([high, o], o)
                _bake(mode)
        else:
            _select(meshes, meshes[0])
            _bake(mode)
        timings[mode] = time.time() - t
        for o in targets:
            for s, m in zip(o.material_slots, saved[o.name]):
                s.material = m
        path = f"{stem}_{mode}.webp"
        _save(img, path)
        bpy.data.materials.remove(mat)
        bpy.data.images.remove(img)
    for o in meshes:
        # Cycles bakes into the active UV set; afterwards the decal/screen UVs are active again and export
        # first (TEXCOORD_0), the bake set second (TEXCOORD_1).
        o.data.uv_layers.active = o.data.uv_layers[0]
    if high:
        bpy.data.objects.remove(high)
        for o in meshes:
            o.visible_camera = o.visible_diffuse = o.visible_glossy = o.visible_shadow = True
    print(f"texbake: uv {t_uv:.1f}s, mask {timings['mask']:.1f}s, normal {timings['normal']:.1f}s at {size}px")


def _bake(mode):
    sc = bpy.context.scene
    if mode == "mask":
        bpy.ops.object.bake(type="EMIT")
    else:
        bk = sc.render.bake
        bk.normal_space = "OBJECT"
        # glTF axes: x stays, y is Blender's z, z is Blender's -y.
        bk.normal_r, bk.normal_g, bk.normal_b = "POS_X", "POS_Z", "NEG_Y"
        bpy.ops.object.bake(type="NORMAL")


def _save(img, path):
    """Lossless 8-bit WebP through numpy, so no colour management touches the data. Lossy WebP is not an
    option: its chroma subsampling bends normals by several levels."""
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    out = bpy.data.images.new("save", w, h, alpha=False)
    out.colorspace_settings.name = "Non-Color"
    out.pixels.foreach_set(np.clip(px, 0, 1))
    out.filepath_raw = path
    out.file_format = "WEBP"
    out.save(quality=100)
    bpy.data.images.remove(out)
    print(f"wrote {path} ({os.path.getsize(path)} bytes)")
