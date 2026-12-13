"""Review sheet for one asset: silhouettes, an eight-angle turntable and a scale comparison (docs/04 §9).

Run: Blender -b --factory-startup -P tools/blender/review.py -- <in.glb> <out.png> [--human 1.8] [--res 256]

The sheet is one PNG: the top row is the silhouette at three sizes, below it the eight turntable frames
(four by two), and at the bottom a front view with a 1.8 m figure beside the model. Cycles on the CPU, so it
works without a window; the asset's own materials (the kit's preview colours) are used as they are.
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SRC = os.path.abspath(argv[0])
OUT = os.path.abspath(argv[1])


def opt(name, default):
    return type(default)(argv[argv.index(name) + 1]) if name in argv else default


def hex_rgb(h):
    """sRGB hex to linear, as Blender wants it."""
    out = []
    for i in (1, 3, 5):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


# The slot names of tools/blender/lib/kit.py, painted with the palette of docs/04 §3, so a review sheet shows
# the project colours whatever the glb carries. (colour, metallic, roughness, emission strength)
PALETTE = {
    "paint": ("#B9B7AE", 0.0, 0.55, 0.0), "paint2": ("#3D4E63", 0.0, 0.6, 0.0), "metal": ("#8C8F93", 1.0, 0.4, 0.0),
    "dark": ("#23272B", 0.0, 0.7, 0.0), "cloth": ("#9A9689", 0.0, 0.9, 0.0), "glass": ("#1B2733", 0.0, 0.08, 0.0),
    "screen": ("#45D9FF", 0.0, 0.5, 2.5), "lamp": ("#E4F3FF", 0.0, 0.5, 6.0), "white": ("#FAFAF7", 0.0, 0.5, 0.0),
    "gold": ("#C9A545", 1.0, 0.35, 0.0), "hazard": ("#E3B21C", 0.0, 0.6, 0.0), "decal": ("#161616", 0.0, 0.6, 0.0),
    "glow": ("#FFA21C", 0.0, 0.5, 4.0), "thrust": ("#F2A03D", 0.0, 0.5, 2.0), "ice": ("#C9DCE8", 0.0, 0.15, 0.0),
    "cable": ("#15171A", 0.0, 0.8, 0.0), "visor": ("#7FDCFF", 0.0, 0.1, 1.5), "solar": ("#0E1B33", 0.3, 0.2, 0.0),
    "net": ("#6E6A5C", 0.0, 0.9, 0.0),
    # Crystal life: the mineral body, the shards, and the light in the cracks.
    "shell": ("#2B3440", 0.0, 0.5, 0.0), "crystal": ("#8FEFFF", 0.0, 0.05, 0.45), "vein": ("#7FF3FF", 0.0, 0.3, 6.0),
}
_palette = {}


def palette_material(name):
    """The review material for a slot name; unknown slots fall back to a mid grey."""
    key = name.split(".")[0]
    if key not in _palette:
        colour, metallic, rough, emit = PALETTE.get(key, ("#808080", 0.0, 0.6, 0.0))
        m = bpy.data.materials.new("review." + key)
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = hex_rgb(colour)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = rough
        if emit > 0:
            bsdf.inputs["Emission Color"].default_value = hex_rgb(colour)
            bsdf.inputs["Emission Strength"].default_value = emit
        _palette[key] = m
    return _palette[key]


HUMAN = opt("--human", 1.8)
RES = opt("--res", 256)
ENGINE = opt("--engine", "CYCLES")


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = ENGINE
    if ENGINE == "CYCLES":
        sc.cycles.device = "CPU"
        sc.cycles.samples = 24
        sc.cycles.use_denoising = False
    sc.render.film_transparent = False
    sc.view_settings.view_transform = "Standard"
    sc.render.image_settings.file_format = "PNG"
    return sc


def bounds(objs):
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        if o.type != "MESH":
            continue
        for c in o.bound_box:
            p = o.matrix_world @ Vector(c)
            lo = Vector((min(lo.x, p.x), min(lo.y, p.y), min(lo.z, p.z)))
            hi = Vector((max(hi.x, p.x), max(hi.y, p.y), max(hi.z, p.z)))
    return lo, hi


def look_at(cam, target):
    d = Vector(target) - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def camera(sc, ortho, loc, target, size):
    cd = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cd)
    sc.collection.objects.link(cam)
    if ortho:
        cd.type = "ORTHO"
        cd.ortho_scale = size
    else:
        cd.lens = 50
    cd.clip_start = 0.01
    cd.clip_end = 1e6
    cam.location = loc
    look_at(cam, target)
    sc.camera = cam
    return cam


def render(sc, w, h, path):
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.render.resolution_percentage = 100
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path)
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)


def save(arr, path):
    h, w = arr.shape[:2]
    img = bpy.data.images.new("sheet", w, h, alpha=False)
    img.colorspace_settings.name = "sRGB"
    img.pixels.foreach_set(np.clip(arr, 0, 1).astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def downscale(arr, factor):
    h, w = arr.shape[0] // factor, arr.shape[1] // factor
    return arr[: h * factor, : w * factor].reshape(h, factor, w, factor, 4).mean(axis=(1, 3))


def main():
    sc = setup()
    bpy.ops.import_scene.gltf(filepath=SRC)
    objs = [o for o in sc.objects if o.type == "MESH"]
    if not objs:
        raise SystemExit(f"{SRC}: no meshes")
    for o in objs:
        for s in o.material_slots:
            if s.material:
                s.material = palette_material(s.material.name)
    bpy.context.view_layer.update()
    lo, hi = bounds(objs)
    size = hi - lo
    centre = (lo + hi) / 2
    radius = max(size.length / 2, 1e-3)
    tris = sum(len(o.data.loop_triangles) if o.data.loop_triangles else sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs)

    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    sc.world = world
    sun_d = bpy.data.lights.new("sun", "SUN")
    sun_d.energy = 3.5
    sun_d.angle = math.radians(3)
    sun = bpy.data.objects.new("sun", sun_d)
    sun.rotation_euler = (math.radians(52), 0, math.radians(35))
    sc.collection.objects.link(sun)

    # Silhouette: every material black, the world white, an orthographic front view.
    black = bpy.data.materials.new("sil")
    black.use_nodes = True
    nt = black.node_tree
    nt.nodes.clear()
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (0.03, 0.03, 0.035, 1)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(em.outputs[0], out.inputs["Surface"])
    saved = {}
    for o in objs:
        saved[o.name] = [s.material for s in o.material_slots]
        for s in o.material_slots:
            s.material = black
    bg.inputs["Color"].default_value = (1, 1, 1, 1)
    bg.inputs["Strength"].default_value = 1.0
    sun.hide_render = True
    span = max(size.x, size.z) * 1.12
    cam = camera(sc, True, (centre.x, lo.y - radius * 4, centre.z), centre, span)
    sil = render(sc, 512, 512, OUT + ".tmp.png")
    bpy.data.objects.remove(cam)
    # The side view shows the depth and the height, so it gets a frame of its own.
    span_side = max(size.y, size.z) * 1.12
    cam = camera(sc, True, (centre.x + radius * 4, centre.y, centre.z), centre, span_side)
    sil_side = render(sc, 512, 512, OUT + ".tmp.png")
    bpy.data.objects.remove(cam)
    for o in objs:
        for s, m in zip(o.material_slots, saved[o.name]):
            s.material = m
    sun.hide_render = False

    # Turntable: eight frames, a 3/4 view from above.
    bg.inputs["Color"].default_value = (0.32, 0.36, 0.42, 1)
    bg.inputs["Strength"].default_value = 1.0
    dist = radius / math.sin(math.radians(13)) * 1.08
    frames = []
    for k in range(8):
        a = math.radians(k * 45 + 22.5)
        el = math.radians(20)
        cam = camera(sc, False, (centre.x + math.sin(a) * math.cos(el) * dist, centre.y - math.cos(a) * math.cos(el) * dist,
                                 centre.z + math.sin(el) * dist), centre, 0)
        frames.append(render(sc, RES, RES, OUT + ".tmp.png"))
        bpy.data.objects.remove(cam)

    # Scale: an orthographic front view with a 1.8 m figure standing beside the model.
    fig_h = HUMAN
    bpy.ops.mesh.primitive_cube_add(size=1, location=(hi.x + 0.6 + 0.25, centre.y, lo.z + fig_h / 2))
    fig = bpy.context.active_object
    fig.scale = (0.5, 0.3, fig_h)
    fig.data.materials.append(black)
    total_w = size.x + 0.6 + 0.5
    tall = max(size.z, fig_h)
    # A square frame, so the orthographic scale covers both extents the same way.
    span2 = max(total_w, tall) * 1.15
    cx = lo.x + total_w / 2 - 0.25
    cam = camera(sc, True, (cx, lo.y - radius * 4, lo.z + tall / 2), (cx, centre.y, lo.z + tall / 2), span2)
    scale_img = render(sc, 512, 512, OUT + ".tmp.png")

    # Compose: silhouettes (512 row, two views) + 128 and 64 versions, the turntable grid, the scale view.
    W = 512 * 2 + 16
    H = 512 + 16 + 128 + 16 + RES * 2 + 16 + 512 + 16
    sheet = np.full((H, W, 4), 0.12, dtype=np.float32)
    sheet[..., 3] = 1

    def put(img, y, x):
        h, w = img.shape[:2]
        sheet[H - y - h:H - y, x:x + w] = img

    put(sil, 0, 0)
    put(sil_side, 0, 512 + 16)
    put(downscale(sil, 4), 528, 0)
    put(downscale(sil_side, 4), 528, 128)
    put(downscale(sil, 8), 528, 256)
    put(downscale(sil_side, 8), 528, 384)
    for k, f in enumerate(frames):
        put(f, 528 + 128 + 16 + (k // 4) * RES, (k % 4) * RES)
    put(scale_img, 528 + 128 + 16 + RES * 2 + 16, 0)
    # A 1 m scale bar under the scale view: one pixel is span2 / 512 metres.
    bar = int(512 / span2)
    sheet[H - 528 - 24:H - 528 - 8, 16:16 + bar] = (0.95, 0.7, 0.1, 1)
    save(sheet, OUT)
    if os.path.exists(OUT + ".tmp.png"):
        os.remove(OUT + ".tmp.png")
    print(f"review {os.path.basename(SRC)}: {tris} tris, {size.x:.1f} x {size.y:.1f} x {size.z:.1f} m, wrote {OUT}")


main()
