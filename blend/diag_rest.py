import bpy, json, sys

def diag(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
    wanted = ['Hips','Spine','Head','LeftHand','RightHand','LeftFoot','RightFoot','LeftUpLeg','RightUpLeg','LeftArm','RightArm']
    out = {}
    for b in arm.data.bones:
        base = b.name.replace('mixamorig:','')
        if base in wanted:
            t = b.matrix_local.translation
            out[base] = [round(v,2) for v in t]
    print('DIAG::' + path.split('/')[-1] + ' :: ' + json.dumps(out))

if __name__ == '__main__':
    for p in sys.argv[sys.argv.index('--')+1:]:
        diag(p)
