import bpy, os, sys
from mathutils import Matrix

RAW = '/Users/hugotorres/proyectos-web/arena-de-lideres/public/models/raw'
OUT = '/Users/hugotorres/proyectos-web/arena-de-ligeres/public/models'
OUT = '/Users/hugotorres/proyectos-web/arena-de-lideres/public/models'

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24

def import_glb(name):
    bpy.ops.import_scene.gltf(filepath=os.path.join(RAW, name))
    for ob in list(bpy.data.objects):
        if ob.name.startswith('Icosphere'):
            bpy.data.objects.remove(ob, do_unlink=True)
    bpy.context.view_layer.update()

def find_armature():
    for ob in bpy.data.objects:
        if ob.type == 'ARMATURE':
            return ob
    raise RuntimeError('sin armature')

def export_glb(filename):
    path = os.path.join(OUT, filename)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=False,
                              export_animations=True, export_animation_mode='ACTIONS',
                              export_force_sampling=True, export_yup=True)
    print('EXPORTED::%s %d' % (path, os.path.getsize(path)))

def clean_actions(keep):
    for a in list(bpy.data.actions):
        if a.name in keep:
            a.use_fake_user = True
        else:
            a.use_fake_user = False
            bpy.data.actions.remove(a)

def mode_clean(src, keep, outname):
    reset(); import_glb(src); clean_actions(keep); export_glb(outname)

def hips_name(arm):
    for b in arm.data.bones:
        if b.name.lower().endswith('hips'):
            return b.name
    return arm.data.bones[0].name

def mode_retarget(dst_src, src_src, action_map, strip_prefix, outname):
    reset()
    import_glb(dst_src)
    dst_obj = find_armature()
    dst_objs_before = set(bpy.data.objects)
    import_glb(src_src)
    src_obj = [o for o in bpy.data.objects if o.type == 'ARMATURE' and o != dst_obj][0]
    bpy.context.view_layer.update()
    # --- precomputo world-space ---
    src_rest_w = {b.name: (src_obj.matrix_world @ b.matrix_local).copy() for b in src_obj.data.bones}
    dst_rest_w = {b.name: (dst_obj.matrix_world @ b.matrix_local).copy() for b in dst_obj.data.bones}
    dst_inv_w = dst_obj.matrix_world.inverted().copy()
    sh = hips_name(src_obj); dh = hips_name(dst_obj)
    A_rot = (dst_rest_w[dh].to_3x3() @ src_rest_w[sh].to_3x3().inverted()).normalized()
    A = Matrix(((A_rot[0][0],A_rot[0][1],A_rot[0][2],0.0),(A_rot[1][0],A_rot[1][1],A_rot[1][2],0.0),(A_rot[2][0],A_rot[2][1],A_rot[2][2],0.0),(0.0,0.0,0.0,1.0)))
    A_inv = A.inverted()
    mapping = {}
    for dname in dst_rest_w:
        if dname in src_rest_w:
            mapping[dname] = dname
        elif strip_prefix and ('mixamorig:' + dname) in src_rest_w:
            mapping[dname] = 'mixamorig:' + dname
    print('MAP::%d bones %s->%s' % (len(mapping), src_src, dst_src))
    for pb in dst_obj.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    if not dst_obj.animation_data: dst_obj.animation_data_create()
    if not src_obj.animation_data: src_obj.animation_data_create()
    src_actions = {a.name: a for a in bpy.data.actions if a.name.startswith(action_map[0][0]) or any(a.name == n for n,_ in action_map)}
    # capturar por nombre exacto desde data
    src_actions = {n: bpy.data.actions[n] for n,_ in action_map if n in bpy.data.actions}
    created = []
    for src_name, clip in action_map:
        src_action = src_actions[src_name]
        dst_action = bpy.data.actions.new(clip + '_rt')
        dst_obj.animation_data.action = dst_action
        src_obj.animation_data.action = src_action
        f0 = int(round(src_action.frame_range[0])); f1 = int(round(src_action.frame_range[1]))
        for f in range(f0, f1+1):
            bpy.context.scene.frame_set(f)
            bpy.context.view_layer.update()
            for dname, sname in mapping.items():
                if dname not in dst_obj.pose.bones or sname not in src_obj.pose.bones: continue
                src_pose_w = src_obj.matrix_world @ src_obj.pose.bones[sname].matrix
                D = src_rest_w[sname].inverted() @ src_pose_w
                dst_pose_w = dst_rest_w[dname] @ A @ D @ A_inv
                pb = dst_obj.pose.bones[dname]
                pb.matrix = dst_inv_w @ dst_pose_w
                pb.keyframe_insert(data_path='location', frame=f)
                pb.keyframe_insert(data_path='rotation_quaternion', frame=f)
        created.append(dst_action)
    for ob in list(bpy.data.objects):
        if ob not in dst_objs_before:
            bpy.data.objects.remove(ob, do_unlink=True)
    if dst_obj.animation_data: dst_obj.animation_data.action = None
    for a in list(bpy.data.actions):
        if a not in created:
            a.use_fake_user = False
            bpy.data.actions.remove(a)
    for a, (_, clip) in zip(created, action_map):
        a.name = clip; a.use_fake_user = True
    export_glb(outname)

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['all']
    mode = argv[0] if argv else 'all'
    if mode in ('soldier', 'all'):
        mode_clean('Soldier.glb', {'Idle', 'Walk', 'Run'}, 'soldier.glb')
    if mode in ('xbot', 'all'):
        mode_clean('Xbot.glb', {'idle', 'walk', 'run', 'agree'}, 'xbot.glb')
    if mode in ('michelle', 'all'):
        mode_retarget('Michelle.glb', 'Soldier.glb', [('Idle','Idle'),('Walk','Walk'),('Run','Run')], False, 'michelle.glb')
    if mode in ('rpm', 'all'):
        mode_retarget('readyplayer.me.glb', 'Xbot.glb', [('idle','Idle'),('walk','Walk'),('run','Run')], True, 'rpm.glb')
