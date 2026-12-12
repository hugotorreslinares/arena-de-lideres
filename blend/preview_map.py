
import bpy
from mathutils import Vector

def look_at(ob, target):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/Users/hugotorres/proyectos-web/arena-de-lideres/public/models/map.glb')
bpy.context.view_layer.update()
sc = bpy.context.scene
try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
except Exception: sc.render.engine = 'BLENDER_EEVEE'
world = bpy.data.worlds.new('W'); sc.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.55,0.65,0.8,1)
world.node_tree.nodes['Background'].inputs[1].default_value = 0.7
ld = bpy.data.lights.new('Sun','SUN'); ld.energy = 3
lo = bpy.data.objects.new('Sun', ld); bpy.context.collection.objects.link(lo)
lo.rotation_euler = (50*3.14159/180, 0, 30*3.14159/180)
cam_data = bpy.data.cameras.new('Cam')
cam = bpy.data.objects.new('Cam', cam_data); bpy.context.collection.objects.link(cam)
sc.camera = cam
sc.render.resolution_x = 900; sc.render.resolution_y = 700
# top ortho
cam_data.type = 'ORTHO'; cam_data.ortho_scale = 95
cam.location = (0,0,90); cam.rotation_euler = (0,0,0)
sc.render.filepath = '/Users/hugotorres/proyectos-web/arena-de-lideres/blend/previews/map_top.png'
bpy.ops.render.render(write_still=True)
print('RENDERED::top')
# perspective
cam_data.type = 'PERSP'; cam_data.lens = 35
cam.location = (38,-38,24)
look_at(cam, (0,0,2))
sc.render.filepath = '/Users/hugotorres/proyectos-web/arena-de-lideres/blend/previews/map_3q.png'
bpy.ops.render.render(write_still=True)
print('RENDERED::3q')
