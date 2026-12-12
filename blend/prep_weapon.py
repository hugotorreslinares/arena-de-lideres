import bpy, os

SRC = '/Users/hugotorres/proyectos-web/arena-de-lideres/downloads/unzipped/kenney_blaster-kit/Models/FBX format/blaster-e.fbx'
OUT = '/Users/hugotorres/proyectos-web/arena-de-ligeres/public/models/weapon.glb'
OUT = '/Users/hugotorres/proyectos-web/arena-de-lideres/public/models/weapon.glb'

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=SRC)
bpy.context.view_layer.update()
for ob in bpy.data.objects:
    ob.rotation_euler.x += -1.5708
bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True)
print('EXPORTED::%s %d' % (OUT, os.path.getsize(OUT)))
for ob in bpy.data.objects:
    if ob.type == 'MESH':
        print('PART::%s dims=[%.2f,%.2f,%.2f]' % (ob.name, ob.dimensions.x, ob.dimensions.y, ob.dimensions.z))
