"""glTF export and the command-line convention shared by every asset script."""
import os
import sys

import bpy


def out_path(default):
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    return os.path.abspath(argv[0]) if argv else default


def export_glb(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    result = bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", export_yup=True, export_apply=True,
        export_vertex_color="ACTIVE", export_active_vertex_color_when_no_material=True,
        export_all_vertex_colors=False, export_extras=True, export_texcoords=True, export_normals=True,
        export_materials="EXPORT", export_animations=False, export_skins=False, export_cameras=False,
        export_lights=False, export_draco_mesh_compression_enable=False,
    )
    if result != {"FINISHED"} or not os.path.isfile(path):
        raise RuntimeError(f"glTF export failed: {result}")
    print(f"exported {path} ({os.path.getsize(path)} bytes)")


def run(main):
    """Run `main`, turning any exception into a non-zero exit so the build notices."""
    try:
        main()
    except Exception:
        import traceback
        traceback.print_exc()
        sys.exit(1)


def lib_path():
    """Make `import lib` work when Blender runs a script by path."""
    here = os.path.dirname(os.path.abspath(__file__))
    root = os.path.dirname(here)
    if root not in sys.path:
        sys.path.insert(0, root)
