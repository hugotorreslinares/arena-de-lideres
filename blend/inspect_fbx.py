import bpy, sys

def dims_of(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path)
    bpy.context.view_layer.update()
    for ob in bpy.data.objects:
        if ob.type == 'MESH':
            d = ob.dimensions
            print('FBXDIM::%s %s dims=[%.3f,%.3f,%.3f] loc=[%.2f,%.2f,%.2f]' % (path.split('/')[-1], ob.name, d.x, d.y, d.z, ob.location.x, ob.location.y, ob.location.z))

if __name__ == '__main__':
    for p in sys.argv[sys.argv.index('--')+1:]:
        try: dims_of(p)
        except Exception as e: print('ERR::', p, repr(e))
