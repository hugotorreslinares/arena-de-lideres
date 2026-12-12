import bpy, sys
from mathutils import Vector

def look_at(ob, target):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()

def render_one(path, outpng):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if path.endswith('.fbx'):
        bpy.ops.import_scene.fbx(filepath=path)
    else:
        bpy.ops.import_scene.gltf(filepath=path)
    bpy.context.view_layer.update()
    mins = Vector((1e9,1e9,1e9)); maxs = Vector((-1e9,-1e9,-1e9))
    for ob in bpy.data.objects:
        if ob.type != 'MESH': continue
        for c in ob.bound_box:
            w = ob.matrix_world @ Vector(c)
            mins = Vector((min(mins.x,w.x), min(mins.y,w.y), min(mins.z,w.z)))
            maxs = Vector((max(maxs.x,w.x), max(maxs.y,w.y), max(maxs.z,w.z)))
    center = (mins+maxs)/2; size = maxs-mins
    dist = max(size) * 2.2 + 1.0
    cam_data = bpy.data.cameras.new('Cam'); cam_data.lens = 45
    cam = bpy.data.objects.new('Cam', cam_data); bpy.context.collection.objects.link(cam)
    cam.location = center + Vector((dist*0.7, -dist*0.9, dist*0.45))
    look_at(cam, center)
    bpy.context.scene.camera = cam
    ld = bpy.data.lights.new('Key','POINT'); ld.energy = 900
    lo = bpy.data.objects.new('Key', ld); bpy.context.collection.objects.link(lo)
    lo.location = center + Vector((2,-3,3))
    sc = bpy.context.scene
    try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
    except Exception: sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x = 720; sc.render.resolution_y = 480
    sc.render.filepath = outpng; sc.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
    print('RENDERED::%s center=%s size=%s' % (outpng, [round(v,2) for v in center], [round(v,2) for v in size]))

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--')+1:]
    render_one(argv[0], argv[1])
