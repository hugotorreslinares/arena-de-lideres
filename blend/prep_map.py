
import bpy, json, math, os
from mathutils import Vector

CITY = '/Users/hugotorres/proyectos-web/arena-de-lideres/downloads/unzipped/kenney_city-kit-commercial/Models/FBX format'
ROADS = '/Users/hugotorres/proyectos-web/arena-de-lideres/downloads/unzipped/kenney_city-kit-roads/Models/FBX format'
BLAST = '/Users/hugotorres/proyectos-web/arena-de-lideres/downloads/unzipped/kenney_blaster-kit/Models/FBX format'
OUT_GLB = '/Users/hugotorres/proyectos-web/arena-de-lideres/public/models/map.glb'
OUT_JSON = '/Users/hugotorres/proyectos-web/arena-de-lideres/public/models/map-data.json'
colliders = []

def three_pt(p):
    return (p.x, p.z, -p.y)

def record_collider(objs, tag):
    mins = Vector((1e9,1e9,1e9)); maxs = Vector((-1e9,-1e9,-1e9))
    for ob in objs:
        if ob.type != 'MESH': continue
        for c in ob.bound_box:
            w = ob.matrix_world @ Vector(c)
            mins = Vector((min(mins.x,w.x), min(mins.y,w.y), min(mins.z,w.z)))
            maxs = Vector((max(maxs.x,w.x), max(maxs.y,w.y), max(maxs.z,w.z)))
    if mins.x > 1e8: return
    tmins = three_pt(mins); tmaxs = three_pt(maxs)
    colliders.append({'tag': tag,
                      'minX': round(min(tmins[0],tmaxs[0]),2), 'maxX': round(max(tmins[0],tmaxs[0]),2),
                      'minZ': round(min(tmins[2],tmaxs[2]),2), 'maxZ': round(max(tmins[2],tmaxs[2]),2),
                      'top': round(maxs.z,2)})

def place(folder, fname, x, y, rot_deg=0, scale=1.0, zbase=None, collider=True, tag=''):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=os.path.join(folder, fname))
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        o.location.x += x; o.location.y += y
        o.rotation_euler.z += math.radians(rot_deg)
        if scale != 1.0:
            o.scale = (o.scale.x*scale, o.scale.y*scale, o.scale.z*scale)
    bpy.context.view_layer.update()
    meshes = [o for o in new if o.type == 'MESH']
    zs = []
    for o in meshes:
        for c in o.bound_box:
            zs.append((o.matrix_world @ Vector(c)).z)
    if zbase is not None:
        dz = zbase - min(zs)
    else:
        dz = -min(zs)
    for o in new: o.location.z += dz
    bpy.context.view_layer.update()
    if collider:
        record_collider(new, tag or fname)
    return new

def ground():
    bpy.ops.mesh.primitive_plane_add(size=95, location=(0,0,0))
    g = bpy.context.active_object; g.name = 'Ground'
    mat = bpy.data.materials.new('Asphalt'); mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (0.16,0.16,0.17,1)
    bsdf.inputs['Roughness'].default_value = 0.95
    g.data.materials.append(mat)
    bpy.ops.mesh.primitive_cylinder_add(radius=9, depth=0.18, location=(0,0,0.09))
    p = bpy.context.active_object; p.name = 'Plaza'
    mat2 = bpy.data.materials.new('PlazaStone'); mat2.use_nodes = True
    b2 = mat2.node_tree.nodes.get('Principled BSDF')
    b2.inputs['Base Color'].default_value = (0.32,0.30,0.27,1)
    b2.inputs['Roughness'].default_value = 0.9
    p.data.materials.append(mat2)

bpy.ops.wm.read_factory_settings(use_empty=True)
ground()

buildings = ['building-a.fbx','building-b.fbx','building-c.fbx','building-d.fbx','building-e.fbx','building-f.fbx','building-g.fbx','building-h.fbx','building-i.fbx','building-j.fbx','building-k.fbx','building-l.fbx','building-m.fbx','building-n.fbx']
skys = ['building-skyscraper-a.fbx','building-skyscraper-b.fbx','building-skyscraper-c.fbx','building-skyscraper-d.fbx']
edges = []
for s in (-28.75,-17.25,-5.75,5.75,17.25,28.75):
    edges.append((s, 34, 180))
    edges.append((s, -34, 0))
    edges.append((-34, s, 90))
    edges.append((34, s, -90))
i = 0
for (x,y,rot) in edges:
    if y == 34 and abs(x) < 6: continue
    f = buildings[i % len(buildings)]; i += 1
    place(CITY, f, x, y, rot, scale=9.0)
for (x,y,rot) in [(-38,38,45),(38,38,-45),(-38,-38,135),(38,-38,-135)]:
    f = skys[i % len(skys)]; i += 1
    place(CITY, f, x, y, rot, scale=9.0)
place(CITY, 'building-skyscraper-e.fbx', 0, 39, 180, scale=13.0, tag='capitolio')
place(CITY, 'low-detail-building-wide-a.fbx', -13, 37, 180, scale=9.0)
place(CITY, 'low-detail-building-wide-b.fbx', 13, 37, 180, scale=9.0)
place(CITY, 'building-skyscraper-a.fbx', 0, 0, 0, scale=3.2, tag='obelisk')

def crate_stack(x, y, n, rot=0):
    first = place(BLAST, 'crate-medium.fbx', x, y, rot, scale=2.2, collider=False)
    if n > 1:
        place(BLAST, 'crate-medium.fbx', x, y, rot+8, scale=2.2, zbase=1.15, collider=False)
    if n > 2:
        place(BLAST, 'crate-small.fbx', x+0.3, y, rot+20, scale=2.2, zbase=2.3, collider=False)
    record_collider(first, 'crates')
crate_stack(7, 6, 2); crate_stack(-8, -4, 2); crate_stack(0, 13, 3); crate_stack(12, -10, 2)
crate_stack(-13, 9, 3); crate_stack(3, -15, 2); crate_stack(-4, 18, 2); crate_stack(15, 3, 1)
place(BLAST, 'crate-wide.fbx', -6, -12, 25, scale=2.0); place(BLAST, 'crate-wide.fbx', 9, -3, -15, scale=2.0)
place(ROADS, 'construction-barrier.fbx', -4, 1, 0, scale=1.7)
place(ROADS, 'construction-barrier.fbx', 5, -1, 180, scale=1.7)
place(ROADS, 'construction-barrier.fbx', 1, 5, 90, scale=1.7)
place(ROADS, 'construction-barrier.fbx', -1, -6, -90, scale=1.7)
place(ROADS, 'dumpster.fbx', 17, 15, 35, scale=1.6); place(ROADS, 'dumpster.fbx', -17, -15, -20, scale=1.6)
for (x,y) in [(10,10),(-10,10),(10,-10),(-10,-10),(0,16),(0,-16)]:
    place(ROADS, 'electricity-pole.fbx', x, y, 0, scale=2.2, collider=False)
for (x,y) in [(4,8),(-5,-8),(8,-6),(-8,5)]:
    place(ROADS, 'construction-cone.fbx', x, y, 0, scale=1.5, collider=False)

bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', export_apply=True, export_yup=True)
print('EXPORTED::%s %d colliders=%d objects=%d' % (OUT_GLB, os.path.getsize(OUT_GLB), len(colliders), len(bpy.data.objects)))

waypoints_b = [(-20,-20),(-20,0),(-20,20),(0,-24),(0,24),(20,-20),(20,0),(20,20),(0,0),(-10,-12),(10,12),(-12,10),(12,-12),(6,-20),(-6,20),(24,-6),(-24,6),(14,4),(-14,-4)]
spawns_b = [(-26,-26),(26,-26),(-26,26),(26,26),(0,-26),(0,26)]
def conv(pt): return [round(pt[0],2), round(-pt[1],2)]
data = {'colliders': colliders, 'waypoints': [conv(p) for p in waypoints_b], 'spawns': [conv(p) for p in spawns_b], 'arenaHalf': 30}
with open(OUT_JSON,'w') as f: json.dump(data, f, indent=1)
print('MAPDATA::%s waypoints=%d spawns=%d' % (OUT_JSON, len(data['waypoints']), len(data['spawns'])))
