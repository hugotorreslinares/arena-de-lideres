import bpy, os, sys
from mathutils import Vector

def look_at(ob, target):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()

def render_one(glb, outpng, action_name, frame):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    for ob in list(bpy.data.objects):
        if ob.name.startswith('Icosphere'):
            bpy.data.objects.remove(ob, do_unlink=True)
    arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
    if not arm.animation_data: arm.animation_data_create()
    act = bpy.data.actions.get(action_name)
    if act: arm.animation_data.action = act
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()
    # camera front: characters face -Y in Blender after glTF import
    cam_data = bpy.data.cameras.new('Cam'); cam_data.lens = 50
    cam = bpy.data.objects.new('Cam', cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = (0, 3.4, 1.05)
    look_at(cam, (0, 0, 0.95))
    bpy.context.scene.camera = cam
    sun_data = bpy.data.lights.new('Key', 'POINT'); sun_data.energy = 700
    sun = bpy.data.objects.new('Key', sun_data)
    bpy.context.collection.objects.link(sun)
    sun.location = (1.6, 3.2, 2.4)
    sc = bpy.context.scene
    try:
        sc.render.engine = 'BLENDER_EEVEE_NEXT'
    except Exception:
        sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x = 420; sc.render.resolution_y = 640
    sc.render.filepath = outpng
    sc.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
    print('RENDERED::' + outpng)

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--')+1:]
    render_one(argv[0], argv[1], argv[2], int(argv[3]))
