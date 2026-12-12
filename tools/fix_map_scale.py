
import pathlib
p = pathlib.Path('/Users/hugotorres/proyectos-web/arena-de-lideres/blend/prep_map.py')
t = p.read_text()
reps = [
    ("place(CITY, f, x, y, rot)", "place(CITY, f, x, y, rot, scale=9.0)"),
    ("scale=1.5, tag='capitolio'", "scale=13.0, tag='capitolio'"),
    ("low-detail-building-wide-a.fbx', -13, 37, 180)", "low-detail-building-wide-a.fbx', -13, 37, 180, scale=9.0)"),
    ("low-detail-building-wide-b.fbx', 13, 37, 180)", "low-detail-building-wide-b.fbx', 13, 37, 180, scale=9.0)"),
    ("scale=0.16, tag='obelisk'", "scale=3.2, tag='obelisk'"),
    ("place(BLAST, 'crate-medium.fbx', x, y, rot, collider=False)", "place(BLAST, 'crate-medium.fbx', x, y, rot, scale=2.2, collider=False)"),
    ("place(BLAST, 'crate-medium.fbx', x, y, rot+8, zbase=1.02, collider=False)", "place(BLAST, 'crate-medium.fbx', x, y, rot+8, scale=2.2, zbase=1.15, collider=False)"),
    ("place(BLAST, 'crate-small.fbx', x+0.3, y, rot+20, zbase=2.0, collider=False)", "place(BLAST, 'crate-small.fbx', x+0.3, y, rot+20, scale=2.2, zbase=2.3, collider=False)"),
    ("'crate-wide.fbx', -6, -12, 25)", "'crate-wide.fbx', -6, -12, 25, scale=2.0)"),
    ("'crate-wide.fbx', 9, -3, -15)", "'crate-wide.fbx', 9, -3, -15, scale=2.0)"),
    ("'construction-barrier.fbx', -4, 1, 0)", "'construction-barrier.fbx', -4, 1, 0, scale=1.7)"),
    ("'construction-barrier.fbx', 5, -1, 180)", "'construction-barrier.fbx', 5, -1, 180, scale=1.7)"),
    ("'construction-barrier.fbx', 1, 5, 90)", "'construction-barrier.fbx', 1, 5, 90, scale=1.7)"),
    ("'construction-barrier.fbx', -1, -6, -90)", "'construction-barrier.fbx', -1, -6, -90, scale=1.7)"),
    ("'dumpster.fbx', 17, 15, 35)", "'dumpster.fbx', 17, 15, 35, scale=1.6)"),
    ("'dumpster.fbx', -17, -15, -20)", "'dumpster.fbx', -17, -15, -20, scale=1.6)"),
    ("place(ROADS, 'electricity-pole.fbx', x, y, 0, collider=False)", "place(ROADS, 'electricity-pole.fbx', x, y, 0, scale=2.2, collider=False)"),
    ("place(ROADS, 'construction-cone.fbx', x, y, 0, collider=False)", "place(ROADS, 'construction-cone.fbx', x, y, 0, scale=1.5, collider=False)"),
]
for a,b in reps:
    n = t.count(a)
    print(n, a[:60])
    t = t.replace(a,b)
p.write_text(t)
print('done')
