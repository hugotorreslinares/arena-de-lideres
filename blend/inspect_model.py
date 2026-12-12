import bpy, json, sys

def action_info(a):
    info = {'name': a.name}
    try:
        info['range'] = [round(a.frame_range[0],1), round(a.frame_range[1],1)]
    except Exception:
        info['range'] = None
    return info

def inspect(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    bpy.context.view_layer.update()
    out = {'file': path.split('/')[-1]}
    out['actions'] = [action_info(a) for a in bpy.data.actions]
    armatures, meshes = [], []
    for ob in bpy.data.objects:
        if ob.type == 'ARMATURE':
            bones = [b.name for b in ob.data.bones]
            interesting = [b for b in bones if any(k in b.lower() for k in ['head','hand','spine','hip','neck','wrist'])]
            head_pos = None
            for bname in bones:
                if bname.lower().endswith('head') or bname.lower() == 'head':
                    mw = ob.matrix_world @ ob.data.bones[bname].head_local
                    head_pos = [round(v,3) for v in mw]
                    break
            armatures.append({'name': ob.name, 'bones': len(bones), 'interesting': interesting, 'head_pos': head_pos})
        elif ob.type == 'MESH':
            meshes.append({'name': ob.name, 'dims': [round(v,3) for v in ob.dimensions], 'verts': len(ob.data.vertices),
                           'mats': [m.name if m else None for m in ob.data.materials]})
    out['armatures'] = armatures
    out['meshes'] = meshes
    out['materials'] = [m.name for m in bpy.data.materials]
    print('INSPECT::' + json.dumps(out))

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for p in argv:
        try:
            inspect(p)
        except Exception as e:
            print('INSPECT_ERR::' + p + ' :: ' + repr(e))
