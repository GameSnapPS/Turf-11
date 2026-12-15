# Blender: build the character from the sculpted surfaces: hide skin under the kit, smooth and lighten each part to a game
# budget, colour the regions, render front / side / back, and save the .blend and the game mesh.
import os
HERE = os.path.dirname(os.path.abspath(__file__)) + os.sep
OUT = os.environ.get('TURF_BUILD', HERE + 'build' + os.sep + 'model') + os.sep; os.makedirs(OUT, exist_ok=True)
import bpy, bmesh, numpy as np, json, sys, math
from scipy.ndimage import map_coordinates
raw = np.load(OUT + 'raw.npz'); cover = np.load(OUT + 'cover.npy')
H, X0, Y0, Z0 = .25, -9, -18, -.6
TARGET = dict(hair0=600, hair1=420, hair2=1100, body=4600, shirt=2600, collar=240, cuff=260, shorts=1500, socks=800, sband=260, boots=1100, sole=360)
COL = dict(hair0=(0.02,0.02,0.02), hair1=(0.02,0.02,0.02), hair2=(0.02,0.02,0.02), body=(0.39, 0.22, 0.13), shirt=(0.9, 0.88, 0.82), collar=(0.03, 0.05, 0.12), cuff=(0.03, 0.05, 0.12), shorts=(0.05, 0.12, 0.3),
           socks=(0.9, 0.88, 0.82), sband=(0.03, 0.05, 0.12), boots=(0.02, 0.02, 0.025), sole=(0.08, 0.08, 0.09))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)

def coverAt(pts):
    idx = ((pts - np.array([X0, Y0, Z0])) / H).T
    return map_coordinates(cover, idx, order=1, mode='nearest')

objs = {}
for k in TARGET:
    v = raw[k + '_v']; f = raw[k + '_f']
    me = bpy.data.meshes.new(k); me.from_pydata(v.tolist(), [], f[:, ::-1].tolist()); me.update()
    ob = bpy.data.objects.new(k, me); bpy.context.collection.objects.link(ob)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.delete(bm, geom=[vv for vv in bm.verts if not vv.link_faces], context='VERTS')
    # tidy little islands left from the cut
    bm.to_mesh(me); bm.free()
    # light smoothing, then an even remesh to the budget (all triangles about the same size, so nothing stretches when it moves)
    sm = ob.modifiers.new('sm', 'SMOOTH'); sm.factor = .5; sm.iterations = 3 if k in ('body', 'shirt', 'shorts', 'socks') else 1
    dg = bpy.context.evaluated_depsgraph_get(); m1 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); old = ob.data; ob.data = m1; bpy.data.meshes.remove(old)
    for o2 in bpy.context.view_layer.objects: o2.select_set(False)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    if k in ('collar', 'cuff', 'sband'):   # thin bands: each moves with one bone, so a plain decimate is fine
        dec = ob.modifiers.new('dec', 'DECIMATE'); dec.ratio = min(1, TARGET[k] / max(1, len(ob.data.polygons)))
        dg = bpy.context.evaluated_depsgraph_get(); m1 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); old = ob.data; ob.data = m1; bpy.data.meshes.remove(old)
    else:
        r = bpy.ops.object.quadriflow_remesh(target_faces=max(60, TARGET[k] // 2), use_preserve_sharp=False, use_preserve_boundary=True, seed=1)
        if len(ob.data.polygons) > TARGET[k]:   # (it can fail on many small islands: then decimate)
            dec = ob.modifiers.new('dec', 'DECIMATE'); dec.ratio = TARGET[k] / 2 / len(ob.data.polygons)
            dg = bpy.context.evaluated_depsgraph_get(); m1 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); old = ob.data; ob.data = m1; bpy.data.meshes.remove(old)
    if k == 'body':   # now drop the skin hidden under the kit
        me = ob.data; bm = bmesh.new(); bm.from_mesh(me)
        dead = [fc for fc in bm.faces if coverAt(np.array([fc.calc_center_median()[:]]))[0] < -.35]
        bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(me); bm.free()
    tri = ob.modifiers.new('tri', 'TRIANGULATE'); dg = bpy.context.evaluated_depsgraph_get(); m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear(); old = ob.data; ob.data = m2; bpy.data.meshes.remove(old); m2.name = k
    for p in m2.polygons: p.use_smooth = True
    mat = bpy.data.materials.new(k); mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF'); bsdf.inputs['Base Color'].default_value = (*COL[k], 1); bsdf.inputs['Roughness'].default_value = .85
    m2.materials.append(mat)
    objs[k] = ob
tris = {k: sum(len(p.vertices) - 2 for p in o.data.polygons) for k, o in objs.items()}
print('tris', tris, sum(tris.values()))

# export the game mesh: positions, normals, region per vertex
reg = list(TARGET.keys()); allv, alln, allr, allf = [], [], [], []; base = 0
for i, k in enumerate(reg):
    me = objs[k].data; me.calc_loop_triangles() if hasattr(me, 'calc_loop_triangles') else None
    v = np.array([vv.co[:] for vv in me.vertices]); n = np.array([vv.normal[:] for vv in me.vertices])
    f = np.array([t.vertices[:] for t in me.loop_triangles])
    allv.append(v); alln.append(n); allr.append(np.full(len(v), i)); allf.append(f + base); base += len(v)
np.savez_compressed(OUT + 'mesh.npz', v=np.concatenate(allv), n=np.concatenate(alln), r=np.concatenate(allr), f=np.concatenate(allf), regions=np.array(reg))

# ---- render: three views on a green backdrop ----
sc = bpy.context.scene
HS = int(sys.argv[-2]) if len(sys.argv) > 2 and sys.argv[-2].isdigit() else 2
for i in range(3): objs['hair%d' % i].hide_render = i != HS
sc.render.engine = 'CYCLES'; sc.cycles.samples = int(sys.argv[-1]) if sys.argv[-1].isdigit() else 24; sc.cycles.device = 'CPU'
sc.render.resolution_x, sc.render.resolution_y = 520, 760
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.16, 0.08, 1); world.node_tree.nodes['Background'].inputs[1].default_value = 1.0
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.2; so = bpy.data.objects.new('sun', sun); bpy.context.collection.objects.link(so)
so.rotation_euler = (math.radians(50), math.radians(10), math.radians(30))
fill = bpy.data.lights.new('fill', 'SUN'); fill.energy = 1.0; fo = bpy.data.objects.new('fill', fill); bpy.context.collection.objects.link(fo)
fo.rotation_euler = (math.radians(60), math.radians(-20), math.radians(200))
cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = 60; co = bpy.data.objects.new('cam', cam); bpy.context.collection.objects.link(co); sc.camera = co
for name, ang in (('front', 0), ('side', 90), ('back', 180)):
    a = math.radians(ang); d = 120
    co.location = (d * math.cos(a), d * math.sin(a), 27); co.rotation_euler = (math.radians(90), 0, a + math.radians(90))
    sc.render.filepath = OUT + 'r_' + name + '.png'; bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=OUT + 'footballer.blend')
