# The keeper's glove, forearm and sleeve for the view through his own eyes. Makes gloves.js (for the game) and build/gloves/gloves.blend.
#   blender --background --factory-startup --python gloves.py
# One right hand; the game mirrors it for the left. Fingers point along +y, the back of the hand is +z, the thumb's at -x. Every part that can
# have its own colour is a region (REG), and it's one skinned mesh on 17 bones, so the knuckles, wrist and elbow bend smoothly.
import bpy, os, json, base64
import numpy as np
import openvdb as vdb
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'build', 'gloves'); os.makedirs(OUT, exist_ok=True)
REG = ['glove', 'panel', 'strip', 'strap', 'tab', 'edge', 'skin', 'sleeve', 'stripe', 'hem']
V = lambda *a: np.array(a, float)

# ---- the skeleton ----
FX = [-3.95, -1.32, 1.32, 3.95]; FL = [5.5, 6.6, 6.4, 5.2]; FY = [3.3, 3.75, 3.65, 3.1]; SPLAY = [.17, .055, -.055, -.17]   # (index finger next to the thumb)
CUT = [0, .43, .75, 1]
def chain(base, ang, L): d = V(-np.sin(ang), np.cos(ang), 0); return [base + d * L * c for c in CUT], d
FING = [chain(V(FX[i], FY[i], 0), SPLAY[i], FL[i]) for i in range(4)]
TA = .72; TD = V(-np.sin(TA), np.cos(TA), 0); TB = V(-3.0, -2.2, -.35); THUMB = [TB, TB + TD * 3.8, TB + TD * 6.8]
WRIST, ELBOW, SHOULDER = V(0, -6.6, 0), V(0, -36.6, 0), V(0, -67.6, 0)
BONES = [('hand', V(0, 0, 0), None)]
for i in range(4):
    for j in range(3): BONES.append((f'f{i}{j}', FING[i][0][j], 'hand' if j == 0 else f'f{i}{j-1}'))
BONES += [('t0', THUMB[0], 'hand'), ('t1', THUMB[1], 't0'), ('fore', WRIST, None), ('upper', ELBOW, None)]
BI = {b[0]: i for i, b in enumerate(BONES)}

# ---- shapes, as distance fields ----
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def sst(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def cone(P, a, b, ra, rb, flat=1.):   # a tapered capsule, a bit flatter front to back
    ba = b - a; Q = [P[k] - a[k] for k in range(3)]; t = np.clip((Q[0] * ba[0] + Q[1] * ba[1] + Q[2] * ba[2]) / (ba @ ba), 0, 1)
    d = np.sqrt((Q[0] - ba[0] * t) ** 2 + (Q[1] - ba[1] * t) ** 2 + ((Q[2] - ba[2] * t) / flat) ** 2); return d - (ra + (rb - ra) * t)
FR = [1.36, 1.33, 1.2, 1.04]
def along(P, i):   # in a finger's own frame: along it from the knuckle, across it
    c, d = FING[i]; x, y = P[0] - c[0][0], P[1] - c[0][1]; return x * d[0] + y * d[1], x * d[1] - y * d[0]
def finger(P, i, grow=0):
    c = FING[i][0]; k = [.97, 1.04, 1.0, .92][i]; d = 1e3
    for j in range(3): d = smin(d, cone(P, c[j], c[j + 1] - (FING[i][1] * FR[3] * k if j == 2 else 0), FR[j] * k, FR[j + 1] * k, .93), .12) if j else cone(P, c[0] - FING[i][1] * 1.8, c[1], FR[0] * k, FR[1] * k, .93)
    s, x = along(P, i); g = np.zeros_like(s)
    for j in (1, 2): g += .2 * np.exp(-((s - FL[i] * CUT[j]) / .2) ** 2) * sst(-.3, .5, P[2])            # a crease over each joint
    g += .16 * np.exp(-((P[2] + .1) / .16) ** 2) * sst(.6, 1.6, s)                                           # the seam round the side
    return d + g
def thumb(P):
    a, b, c = THUMB; d = smin(cone(P, a - TD * .6, b, 1.95, 1.52, .95), cone(P, b, c - TD * 1.1, 1.52, 1.18, .93), .2)
    s = (P[0] - a[0]) * TD[0] + (P[1] - a[1]) * TD[1]; return d + .2 * np.exp(-((s - 3.8) / .2) ** 2) * sst(-.3, .5, P[2]) + .15 * np.exp(-((P[2] + .35) / .16) ** 2) * sst(1.2, 2.2, s)
def cuffR(y): return 3.05 + .5 * sst(-6.2, -9.6, y)
def tube(P, r, ax=1., az=1.):  return (np.sqrt((P[0] / ax) ** 2 + (P[2] / az) ** 2) - r) * np.minimum(ax, az)
def palm(P):
    x, y, z = P; t = np.clip((y + 5) / 8.6, 0, 1); hw = 2.95 + 1.95 * sst(0, 1, t) - .25 * sst(.85, 1, t); th = 1.72 - .3 * t; cx = -.05
    dome = .28 * (1 - np.clip(np.abs(x) / 4.6, 0, 1) ** 2); q0 = np.abs(x - cx) - hw + 1.35; q1 = np.abs(y + .9) - 4.6 + 1.35; q2 = np.abs(z - dome) - th + 1.35
    d = np.sqrt(np.maximum(q0, 0) ** 2 + np.maximum(q1, 0) ** 2 + np.maximum(q2, 0) ** 2) + np.minimum(np.maximum(q0, np.maximum(q1, q2)), 0) - 1.35
    th = np.sqrt(((x + 2.5) / 2.05) ** 2 + ((y + 1.7) / 3.1) ** 2 + ((z + .65) / 1.6) ** 2); d = smin(d, (th - 1) * 1.6, 1.0)   # the ball of the thumb
    for i in range(4): d = smin(d, np.sqrt((x - FX[i]) ** 2 + (y - 2.75) ** 2 + ((z - .5) / .8) ** 2) - 1.22, .55)                # knuckles
    return d
def hand(P):
    f = finger(P, 0)
    for i in range(1, 4): f = np.minimum(f, finger(P, i))
    d = smin(palm(P), f, .5); d = smin(d, thumb(P), .75)
    c = smax(tube(P, cuffR(P[1]), 1.08, .84), np.abs(P[1] + 6.7) - 2.9, .35); return smin(d, c, .8)
def cuffhole(P): return smax(tube(P, cuffR(P[1]) - .42, 1.08, .84), P[1] + 7.6, .2)
def poly(P, pts, r):   # a rounded flat shape, seen from the back of the hand
    x, y = P[0], P[1]; pts = np.array(pts, float); d = np.full(np.shape(x), 1e9); s = np.ones(np.shape(x)); n = len(pts)
    for i in range(n):
        a, b = pts[i], pts[i - 1]; e = b - a; wx, wy = x - a[0], y - a[1]; t = np.clip((wx * e[0] + wy * e[1]) / (e @ e), 0, 1); d = np.minimum(d, (wx - e[0] * t) ** 2 + (wy - e[1] * t) ** 2)
        c1, c2, c3 = y >= a[1], y < b[1], e[0] * wy > e[1] * wx; s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
    return s * np.sqrt(d) - r
def shell(d, up, down=.3): return np.maximum(d - up, -(d + down))
PANEL = [(-3.0, 1.1), (-1.6, 1.75), (0, 1.95), (1.7, 1.75), (3.1, .95), (2.75, -.6), (1.45, -2.75), (.1, -3.1), (-1.0, -2.75), (-1.75, -1.0)]
def panel(P):
    d = hand(P); g = np.zeros_like(d)
    for k in (0, 1): g += .24 * np.exp(-((P[1] - (.55 - 1.45 * k) + np.abs(P[0] - .2) * .5) / .2) ** 2) * sst(2.7 - .5 * k, 2.2 - .5 * k, np.abs(P[0] - .2))   # two chevrons pressed into it
    return smax(smax(shell(d, .4) + g, poly(P, PANEL, .85), .26), .1 - P[2], .1)
def strips(P):
    d = hand(P); o = np.full(np.shape(d), 1e3)
    for i in range(4):
        s, x = along(P, i)
        for j in range(3):
            a, b = FL[i] * CUT[j] + (-.35 if j == 0 else .3), FL[i] * CUT[j + 1] - (.3 if j < 2 else .3); w = [.46, .43, .38][j]
            q = np.maximum(np.abs(s - (a + b) / 2) - (b - a) / 2 + w, 0); o = np.minimum(o, np.sqrt(q ** 2 + x ** 2) - w)
    s = (P[0] - TB[0]) * TD[0] + (P[1] - TB[1]) * TD[1]; x = (P[0] - TB[0]) * TD[1] - (P[1] - TB[1]) * TD[0]
    for a, b, w in ((1.2, 3.45, .48), (4.15, 6.0, .42)): o = np.minimum(o, np.sqrt(np.maximum(np.abs(s - (a + b) / 2) - (b - a) / 2 + w, 0) ** 2 + x ** 2) - w)
    return smax(smax(shell(d, .24), o, .16), .1 - P[2], .1)
def strap(P):   # right round the wrist
    c = tube(P, cuffR(P[1]), 1.08, .84); return smax(shell(c, .34), np.abs(P[1] + 6.55 + .05 * P[0]) - 1.12, .2)
def tab(P):     # its end, folded over on the back of the hand
    c = tube(P, cuffR(P[1]), 1.08, .84); g = .14 * np.exp(-((P[0] - 1.75) / .13) ** 2)   # (a line of stitching)
    return smax(smax(shell(c, .66) + g, poly(P, [(-.9, -6.15), (2.3, -6.2), (2.3, -7.1), (-.9, -6.95), (-1.3, -6.55)], .42), .2), .2 - P[2], .1)
def edge(P): c = np.sqrt((P[0] / 1.08) ** 2 + (P[2] / .84) ** 2) - (cuffR(-9.5) - .2); return np.sqrt((c * .9) ** 2 + (P[1] + 9.55) ** 2) - .34
def skinR(y): return 2.42 + .1 * sst(-9, -12, y) + .95 * sst(-11, -27, y) - .2 * sst(-30, -36, y)
def skin(P): f = sst(-9, -26, P[1]); r = tube([P[0] + .1 * f, 0, P[2]], skinR(P[1]), 1.1 - .06 * f, .84 + .1 * f); return smax(r, np.abs(P[1] + 14.6) - 7.4, .3)
# folds in the cloth: where (down the arm, round it: 0 is the back, + towards the little finger), how long round, how wide, slant, how deep
FOLDS = [(-24.2, .5, .9, .5, .5, .24), (-25.6, -.9, 1.1, .6, -.6, .26), (-27.4, 1.3, 1.0, .65, .8, .2), (-28.6, -.1, .8, .55, .7, .16), (-25.0, 2.7, 1.1, .6, .4, .24),
         (-33.4, .9, 1.0, .7, .9, .24), (-35.0, -.8, 1.1, .75, -.8, .28), (-37.0, .5, 1.2, .7, .6, .26), (-38.8, -.5, 1.0, .75, -.7, .24), (-40.6, 1.2, .9, .7, .8, .18), (-36.4, 3.0, 1.3, .8, .2, .3), (-39.0, 2.6, 1.1, .8, -.4, .24)]
def sleeveR(P):
    y = P[1]; a = np.arctan2(P[0], P[2]); r = 3.45 + .28 * sst(-22.5, -25, y) + .1 * sst(-27, -36, y) + .5 * sst(-38, -66, y)
    for y0, a0, l, w, s, h in FOLDS: da = (a - a0 + np.pi) % (2 * np.pi) - np.pi; q = (y - y0 - s * da * 1.6) / w; r = r + h * np.exp(-(da / l) ** 2) * (np.exp(-q ** 2) - .55 * np.exp(-(q - 1.5) ** 2))   # (a ridge, with a dip beside it)
    return r
def sleeve(P): return smax(tube(P, sleeveR(P), 1.05, .95), np.abs(P[1] + 45.2) - 22.7, .3)
def stripe(P): a = P[0] - .9; s = np.abs(np.abs(a) - .72) - .42; return smax(smax(shell(tube(P, sleeveR(P), 1.05, .95), .1), smax(s, np.abs(P[1] + 45.6) - 22.0, .1), .1), -P[2], .1)   # two lines down the arm
def hem(P): a = np.arctan2(P[0], P[2]); y = P[1]; r = 3.4 + .1 * np.cos(a * 30) * sst(-19.6, -20.2, y) + .12 * sst(-22.2, -21, y) * sst(-19.6, -20.6, y); return smax(np.maximum(tube(P, r, 1.05, .95), -tube(P, r - .55, 1.05, .95)), np.abs(y + 21.1) - 1.75, .3)

# ---- fields to meshes ----
def mesh(name, f, lo, hi, vox, ratio, smooth=1):
    n = [int(np.ceil((hi[k] - lo[k]) / vox)) + 1 for k in range(3)]; ax = [np.float32(lo[k] + np.arange(n[k]) * vox) for k in range(3)]
    d = np.empty(n, np.float32)
    for a in range(0, n[1], 48):   # (in slices, to keep the memory down)
        P = np.meshgrid(ax[0], ax[1][a:a + 48], ax[2], indexing='ij'); d[:, a:a + 48] = f(P)
    g = vdb.FloatGrid(1.0); g.copyFromArray(np.clip(d / vox, -4, 4)); p, q = g.convertToQuads(0.0); p = p * vox + V(*lo)
    me = bpy.data.meshes.new(name); me.from_pydata(p.tolist(), [], q.tolist()); me.validate(); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob
    if smooth: m = ob.modifiers.new('s', 'CORRECTIVE_SMOOTH' if False else 'SMOOTH'); m.factor = .5; m.iterations = smooth
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = ratio
    dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = me2; me2.name = name
    # facing outwards?
    import bmesh; bm = bmesh.new(); bm.from_mesh(me2); bmesh.ops.triangulate(bm, faces=bm.faces)
    if bm.calc_volume(signed=True) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.normal_update(); bm.to_mesh(me2); bm.free(); me2.polygons.foreach_set('use_smooth', [True] * len(me2.polygons)); me2.update(); print(name, len(p), '->', len(me2.vertices)); return ob

# ---- which bones move what ----
def weights(p, reg):
    n = len(p); W = np.zeros((n, len(BONES))); y = p[:, 1]; P = [p[:, 0], p[:, 1], p[:, 2]]
    if reg in ('sleeve', 'stripe'): t = sst(-32.8, -40.4, y); W[:, BI['fore']] = 1 - t; W[:, BI['upper']] = t; return W
    wr = sst(-3.6, -9.2, y)   # the wrist: everything round it bends together, so the arm stays inside the cuff
    if reg == 'hem': W[:, BI['fore']] = 1; return W
    if reg in ('skin', 'strap', 'tab', 'edge'): W[:, BI['fore']] = wr; W[:, BI['hand']] = 1 - wr; return W
    fd = np.stack([cone(P, FING[i][0][0], FING[i][0][3], 0, 0) for i in range(4)] + [np.minimum(cone(P, THUMB[0], THUMB[1], 0, 0), cone(P, THUMB[1], THUMB[2], 0, 0))], 1)
    m = np.exp(-(fd - fd.min(1, keepdims=True)) / .16); m /= m.sum(1, keepdims=True); rest = np.ones(n)
    for i in range(4):
        s = along(P, i)[0]; on = m[:, i] * sst(-1.1, .9, s); a, b = sst(-.75, .75, s - FL[i] * CUT[1]), sst(-.65, .65, s - FL[i] * CUT[2])
        W[:, BI[f'f{i}0']] = on * (1 - a); W[:, BI[f'f{i}1']] = on * a * (1 - b); W[:, BI[f'f{i}2']] = on * a * b; rest -= on
    s = (P[0] - TB[0]) * TD[0] + (P[1] - TB[1]) * TD[1]; on = m[:, 4] * sst(-1.2, 1.6, s) * sst(3.4, 2.2, np.maximum(fd[:, 4], 0)); a = sst(-.8, .8, s - 3.8); W[:, BI['t0']] = on * (1 - a); W[:, BI['t1']] = on * a; rest -= on
    W[:, BI['fore']] = rest * wr; W[:, BI['hand']] += rest * (1 - wr); return W

bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.collection  # a clean file
HL, HH = (-8.6, -10.6, -3.6), (6.6, 11.8, 3.6)
PARTS = [('glove', lambda P: smax(hand(P), -cuffhole(P), .2), HL, HH, .13, .115), ('panel', panel, (-4.4, -4.6, 0), (4.4, 3.6, 3.4), .1, .1), ('strip', strips, HL, HH, .11, .16),
         ('strap', strap, (-4.6, -8.6, -4), (4.6, -4.6, 4), .13, .14), ('tab', tab, (-2.4, -8, 0), (3.6, -5, 4.2), .1, .12), ('edge', edge, (-4.6, -10.4, -4), (4.6, -8.8, 4), .12, .16), ('skin', skin, (-4.6, -26.6, -4.4), (4.6, -6.4, 4.4), .24, .16),
         ('sleeve', sleeve, (-6, -69, -6), (6, -21.6, 6), .25, .13), ('stripe', stripe, (-2, -69, 0), (4, -22.6, 6), .14, .06), ('hem', hem, (-4.8, -23.4, -4.6), (4.8, -18.8, 4.6), .12, .13)]
COL = dict(glove='F4EFE2', panel='E5A93C', strip='181A1F', strap='181A1F', tab='E5A93C', edge='E5A93C', skin='A86E4A', sleeve='E5A93C', stripe='181A1F', hem='181A1F')
lin = lambda h: [((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (0, 2, 4)] + [1]
pos, nrm, reg, idx, wi, ww = [], [], [], [], [], []; base = 0; obs = []
for name, f, lo, hi, vox, ratio in PARTS:
    ob = mesh(name, f, lo, hi, vox, ratio); me = ob.data; n = len(me.vertices); a = np.empty(n * 3); me.vertices.foreach_get('co', a); p = a.reshape(-1, 3); b = np.empty(n * 3); me.vertices.foreach_get('normal', b); t = np.empty(len(me.polygons) * 3, int); me.polygons.foreach_get('vertices', t)
    W = weights(p, name); W[W < .015] = 0; k = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, k, 1); w /= w.sum(1, keepdims=True); iw = np.round(w * 255).astype(int); iw[:, 0] += 255 - iw.sum(1)
    mt = bpy.data.materials.new(name); mt.use_nodes = True; s = mt.node_tree.nodes['Principled BSDF']; s.inputs['Base Color'].default_value = lin(COL[name]); s.inputs['Roughness'].default_value = .82; mt.diffuse_color = lin(COL[name]); me.materials.append(mt)
    for j, bn in enumerate(BONES):
        vs = np.nonzero(W[:, j])[0]
        if len(vs):
            vg = ob.vertex_groups.new(name=bn[0])
            for v in vs: vg.add([int(v)], float(W[v, j]), 'REPLACE')
    pos.append(p); nrm.append(b.reshape(-1, 3)); reg.append(np.full(n, REG.index(name))); idx.append(t + base); wi.append(k); ww.append(iw); base += n; obs.append(ob)
# the bones, in the Blender file too, so it can be posed there
ar = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('rig', ar); bpy.context.scene.collection.objects.link(ao); bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
TAIL = {'hand': V(0, 3, 0), 'fore': ELBOW, 'upper': SHOULDER, 't1': THUMB[2], 't0': THUMB[1], **{f'f{i}{j}': FING[i][0][j + 1] for i in range(4) for j in range(3)}}
for nm, h, par in BONES: e = ar.edit_bones.new(nm); e.head = h; e.tail = TAIL[nm]; e.parent = ar.edit_bones[par] if par else None
bpy.ops.object.mode_set(mode='OBJECT')
for ob in obs: ob.parent = ao; m = ob.modifiers.new('rig', 'ARMATURE'); m.object = ao
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'gloves.blend'))
P, N, R, I, K, W = map(np.concatenate, (pos, nrm, reg, idx, wi, ww)); Q = 400
assert len(P) < 65536 and np.abs(P).max() * Q < 32767
b64 = lambda a, t: base64.b64encode(np.ascontiguousarray(a).astype(t).tobytes()).decode()
D = dict(n=len(P), q=Q, reg=REG, bones=[[b[0], [round(float(x), 4) for x in b[1]], BI[b[2]] if b[2] else -1] for b in BONES], splay=SPLAY, thumb=TA,
         pos=b64(np.round(P * Q), '<i2'), nrm=b64(np.round(N * 127), 'i1'), r=b64(R, 'u1'), idx=b64(I, '<u2'), si=b64(K, 'u1'), sw=b64(W, 'u1'))
open(os.path.join(HERE, 'gloves.js'), 'w', newline='\n').write("// The keeper's gloves and arms (built in Blender by gloves.py; don't edit by hand).\nwindow.TURF_GLOVES = " + json.dumps(D) + ';\n')
print('verts', len(P), 'tris', len(I) // 3, 'KB', os.path.getsize(os.path.join(HERE, 'gloves.js')) // 1024)
