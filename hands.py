# A player's bare hand, arm and short sleeve, for a penalty through his own eyes. Makes hands.js (for the game) and build/hands/hands.blend.
#   blender --background --factory-startup --python hands.py
# Made the same way as gloves.py: one right hand, mirrored by the game for the left. Fingers point along +y, the back of the hand is +z, the thumb's
# at -x. Regions (REG) for the colours, 17 bones. The lengths are a real arm's next to its hand, so the game can put it on a player's arm as it is.
import bpy, bmesh, os, json, base64
import numpy as np
import openvdb as vdb
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'build', 'hands'); os.makedirs(OUT, exist_ok=True)
REG = ['skin', 'nail', 'sleeve', 'cuff', 'arm']   # (arm: the skin above the wrist, so a keeper can have gloves and long sleeves)
V = lambda *a: np.array(a, float)

# ---- the skeleton ----
FX = [-3.2, -1.08, 1.08, 3.1]; FL = [6.5, 7.4, 6.9, 5.3]; FY = [3.2, 3.7, 3.45, 2.65]; SPLAY = [.1, .03, -.04, -.13]   # (index finger next to the thumb)
CUT = [0, .45, .75, 1]
def chain(base, ang, L): d = V(-np.sin(ang), np.cos(ang), 0); return [base + d * L * c for c in CUT], d
FING = [chain(V(FX[i], FY[i], 0), SPLAY[i], FL[i]) for i in range(4)]
TA = .7; TD = V(-np.sin(TA), np.cos(TA), 0); TB = V(-2.3, -2.9, -.5); THUMB = [TB, TB + TD * 4.1, TB + TD * 7.3]
WRIST, ELBOW, SHOULDER = V(0, -6.6, 0), V(0, -31.6, 0), V(0, -59.6, 0)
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
FR = [1.12, 1.02, .93, .74]; FK = [.98, 1.03, .99, .88]
def along(P, i):   # in a finger's own frame: along it from the knuckle, across it
    c, d = FING[i]; x, y = P[0] - c[0][0], P[1] - c[0][1]; return x * d[0] + y * d[1], x * d[1] - y * d[0]
def finger(P, i):
    c = FING[i][0]; k = FK[i]; d = 1e3
    for j in range(3): d = smin(d, cone(P, c[j], c[j + 1] - (FING[i][1] * FR[3] * k if j == 2 else 0), FR[j] * k, FR[j + 1] * k, .92), .15) if j else cone(P, c[0] - FING[i][1] * 1.8, c[1], FR[0] * k, FR[1] * k, .92)
    s, x = along(P, i); g = np.zeros_like(s)
    for j in (1, 2):
        g -= .1 * np.exp(-((s - FL[i] * CUT[j]) / .55) ** 2)                                        # the joints are a little thicker,
        for o in (-.16, .16): g += .07 * np.exp(-((s - FL[i] * CUT[j] - o) / .09) ** 2) * sst(.1, .6, P[2])   # creased on the back
        g += .1 * np.exp(-((s - FL[i] * CUT[j]) / .12) ** 2) * sst(-.1, -.5, P[2])                  # and folded on the front
    return d + g
def thumb(P):
    a, b, c = THUMB; d = smin(cone(P, a - TD * .4, b, 1.62, 1.2, .95), cone(P, b, c - TD * .85, 1.2, .88, .88), .3)
    s = (P[0] - a[0]) * TD[0] + (P[1] - a[1]) * TD[1]; return d - .08 * np.exp(-((s - 4.1) / .5) ** 2) + .08 * np.exp(-((s - 4.1) / .12) ** 2) * sst(.1, .6, P[2])
def palm(P):
    x, y, z = P; t = np.clip((y + 5) / 8.6, 0, 1); hw = 2.6 + 1.45 * sst(0, 1, t) - .2 * sst(.85, 1, t); th = 1.42 - .22 * t; cx = -.02
    dome = .24 * (1 - np.clip(np.abs(x) / 4.2, 0, 1) ** 2) - .1; q0 = np.abs(x - cx) - hw + 1.15; q1 = np.abs(y + .9) - 4.5 + 1.15; q2 = np.abs(z - dome) - th + 1.15
    d = np.sqrt(np.maximum(q0, 0) ** 2 + np.maximum(q1, 0) ** 2 + np.maximum(q2, 0) ** 2) + np.minimum(np.maximum(q0, np.maximum(q1, q2)), 0) - 1.15
    b = np.sqrt(((x + 2.05) / 1.75) ** 2 + ((y + 1.9) / 2.9) ** 2 + ((z + .72) / 1.35) ** 2); d = smin(d, (b - 1) * 1.35, .9)    # the ball of the thumb
    b = np.sqrt(((x - 2.35) / 1.3) ** 2 + ((y + 2.2) / 2.9) ** 2 + ((z + .6) / 1.1) ** 2); d = smin(d, (b - 1) * 1.1, .8)         # and the other side of the palm
    for i in range(4): d = smin(d, np.sqrt((x - FX[i]) ** 2 + (y - FY[i] + .55) ** 2 + ((z - .42) / .8) ** 2) - 1.0, .5)            # knuckles
    for i in range(4): d = d - .1 * np.exp(-((x - (FX[i] * (.45 + .55 * sst(-5, 2.6, y)))) / .24) ** 2) * sst(-5, -2, y) * sst(3, 1.5, y) * sst(.4, 1, z)   # the cords to them
    return d
def armR(y): return 2.62 + .2 * sst(-7.6, -5, y) + 1.75 * sst(-9.5, -21, y) - .5 * sst(-23, -31, y) + .75 * sst(-33, -43, y)
def armF(y): return .7 + .22 * sst(-8, -18, y) + .06 * sst(-26, -36, y)          # flat at the wrist, rounder further up
def arm(P):
    y = P[1]; f = armF(y); r = np.sqrt((P[0] - .12 * sst(-12, -22, y)) ** 2 + (P[2] / f) ** 2) - armR(y); d = r * np.minimum(1, f + .12)
    d = smin(d, np.sqrt((P[0] - 2.1) ** 2 + (y + 7.4) ** 2 + ((P[2] - .75)) ** 2) - .85, .7)                                   # the bone at the wrist
    d = smin(d, np.sqrt(P[0] ** 2 + ((y + 31.9) / 1.3) ** 2 + (P[2] - 2.1) ** 2) - 1.7, 1.2)                                    # his elbow
    return smax(d, np.abs(y + 29.6) - 25.4, .3)
def skin(P):
    if P[1].max() < -9: return arm(P)
    f = finger(P, 0)
    for i in range(1, 4): f = smin(f, finger(P, i), .06)
    d = smin(palm(P), f, .45); d = smin(d, thumb(P), .7); return smin(d, arm(P), 1.3)
def nails(P):
    o = np.full(np.shape(P[0]), 1e3)
    for i in range(4):
        s, x = along(P, i); w = [.6, .63, .6, .5][i]; a, b = FL[i] - 1.75 * FK[i], FL[i] - .3; q = np.sqrt(np.maximum(np.abs(s - (a + b) / 2) - (b - a) / 2 + .35, 0) ** 2 + np.maximum(np.abs(x) - w + .35, 0) ** 2) - .35; o = np.minimum(o, smax(np.maximum(finger(P, i) - .07, -(finger(P, i) + .25)), q, .08))
    s = (P[0] - TB[0]) * TD[0] + (P[1] - TB[1]) * TD[1]; x = (P[0] - TB[0]) * TD[1] - (P[1] - TB[1]) * TD[0]; q = np.sqrt(np.maximum(np.abs(s - 6.1) - .5, 0) ** 2 + np.maximum(np.abs(x) - .37, 0) ** 2) - .38; o = np.minimum(o, smax(np.maximum(thumb(P) - .07, -(thumb(P) + .25)), q, .08))
    return smax(o, .15 - P[2], .08)
FOLDS = [(-46.0, .6, .9, .7, .5, .3), (-48.5, -1.0, 1.1, .8, -.6, .32), (-51, 1.4, 1.0, .8, .8, .28), (-47.5, 2.7, 1.1, .8, .4, .3), (-53.5, -.2, 1.0, .9, .7, .3), (-52, -2.4, 1.1, .8, -.4, .28)]
def sleeveR(P):
    y = P[1]; a = np.arctan2(P[0], P[2]); r = 6.0 - .25 * sst(-44, -58, y) + .16 * np.cos(a * 3 + .6) * sst(-52, -43.5, y)
    for y0, a0, l, w, s, h in FOLDS: da = (a - a0 + np.pi) % (2 * np.pi) - np.pi; q = (y - y0 - s * da * 1.6) / w; r = r + h * np.exp(-(da / l) ** 2) * (np.exp(-q ** 2) - .55 * np.exp(-(q - 1.5) ** 2))
    return r
def tube(P, r): return np.sqrt(P[0] ** 2 + (P[2] / .97) ** 2) - r
def sleeve(P): r = sleeveR(P); return smax(np.maximum(tube(P, r), -tube(P, r - .5)), np.abs(P[1] + 52.2) - 8.4, .25)
def cuff(P): r = sleeveR(P); return smax(np.maximum(tube(P, r + .14), -tube(P, r - .62)), np.abs(P[1] + 44.0) - .85, .25)

# ---- fields to meshes ----
def mesh(name, f, lo, hi, vox, ratio, smooth=1):
    n = [int(np.ceil((hi[k] - lo[k]) / vox)) + 1 for k in range(3)]; ax = [np.float32(lo[k] + np.arange(n[k]) * vox) for k in range(3)]
    d = np.empty(n, np.float32)
    for a in range(0, n[1], 48): P = np.meshgrid(ax[0], ax[1][a:a + 48], ax[2], indexing='ij'); d[:, a:a + 48] = f(P)   # (in slices, to keep the memory down)
    g = vdb.FloatGrid(1.0); g.copyFromArray(np.clip(d / vox, -4, 4)); p, q = g.convertToQuads(0.0); p = p * vox + V(*lo)
    me = bpy.data.meshes.new(name); me.from_pydata(p.tolist(), [], q.tolist()); me.validate(); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = smooth; m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = ratio
    dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = me2; me2.name = name
    bm = bmesh.new(); bm.from_mesh(me2); bmesh.ops.triangulate(bm, faces=bm.faces)
    if bm.calc_volume(signed=True) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.normal_update(); bm.to_mesh(me2); bm.free(); me2.polygons.foreach_set('use_smooth', [True] * len(me2.polygons)); me2.update(); print(name, len(p), '->', len(me2.vertices)); return ob

# ---- which bones move what ----
def weights(p, reg):
    n = len(p); W = np.zeros((n, len(BONES))); y = p[:, 1]; P = [p[:, 0], p[:, 1], p[:, 2]]
    if reg in ('sleeve', 'cuff'): W[:, BI['upper']] = 1; return W
    el = sst(-27.2, -36, y); wr = sst(-4.4, -8.8, y); fd = np.stack([cone(P, FING[i][0][0], FING[i][0][3], 0, 0) for i in range(4)] + [np.minimum(cone(P, THUMB[0], THUMB[1], 0, 0), cone(P, THUMB[1], THUMB[2], 0, 0))], 1)
    m = np.exp(-(fd - fd.min(1, keepdims=True)) / .13); m /= m.sum(1, keepdims=True); rest = np.ones(n)
    for i in range(4):
        s = along(P, i)[0]; on = m[:, i] * sst(-1.1, .9, s); a, b = sst(-.7, .7, s - FL[i] * CUT[1]), sst(-.6, .6, s - FL[i] * CUT[2])
        W[:, BI[f'f{i}0']] = on * (1 - a); W[:, BI[f'f{i}1']] = on * a * (1 - b); W[:, BI[f'f{i}2']] = on * a * b; rest -= on
    s = (P[0] - TB[0]) * TD[0] + (P[1] - TB[1]) * TD[1]; on = m[:, 4] * sst(-1.0, 1.8, s) * sst(3.0, 1.9, np.maximum(fd[:, 4], 0)); a = sst(-.75, .75, s - 4.1); W[:, BI['t0']] = on * (1 - a); W[:, BI['t1']] = on * a; rest -= on
    W[:, BI['fore']] = rest * wr * (1 - el); W[:, BI['upper']] = rest * wr * el; W[:, BI['hand']] += rest * (1 - wr); return W

bpy.ops.wm.read_factory_settings(use_empty=True)   # a clean file
HL, HH = (-8.8, -10.4, -3.4), (6.0, 12.2, 3.4)
PARTS = [('skin', skin, (-8.8, -55.6, -5.4), (6.0, 12.2, 5.4), .13, .075), ('nail', nails, HL, HH, .075, .09), ('sleeve', sleeve, (-7.4, -61.4, -7.4), (7.4, -43, 7.4), .22, .045), ('cuff', cuff, (-7.4, -45.6, -7.4), (7.4, -42.4, 7.4), .16, .06)]
COL = dict(skin='A86E4A', nail='C99A78', sleeve='8FA3B0', cuff='2E5F8A')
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
    pos.append(p); nrm.append(b.reshape(-1, 3)); reg.append(np.where(p[:, 1] < -7.4, REG.index('arm'), 0) if name == 'skin' else np.full(n, REG.index(name))); idx.append(t + base); wi.append(k); ww.append(iw); base += n; obs.append(ob)
# the bones, in the Blender file too, so it can be posed there
ar = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('rig', ar); bpy.context.scene.collection.objects.link(ao); bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
TAIL = {'hand': V(0, 3, 0), 'fore': ELBOW, 'upper': SHOULDER, 't1': THUMB[2], 't0': THUMB[1], **{f'f{i}{j}': FING[i][0][j + 1] for i in range(4) for j in range(3)}}
for nm, h, par in BONES: e = ar.edit_bones.new(nm); e.head = h; e.tail = TAIL[nm]; e.parent = ar.edit_bones[par] if par else None
bpy.ops.object.mode_set(mode='OBJECT')
for ob in obs: ob.parent = ao; m = ob.modifiers.new('rig', 'ARMATURE'); m.object = ao
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'hands.blend'))
P, N, R, I, K, W = map(np.concatenate, (pos, nrm, reg, idx, wi, ww)); Q = 400
assert len(P) < 65536 and np.abs(P).max() * Q < 32767
b64 = lambda a, t: base64.b64encode(np.ascontiguousarray(a).astype(t).tobytes()).decode()
D = dict(n=len(P), q=Q, reg=REG, bones=[[b[0], [round(float(x), 4) for x in b[1]], BI[b[2]] if b[2] else -1] for b in BONES], splay=SPLAY, thumb=TA,
         pos=b64(np.round(P * Q), '<i2'), nrm=b64(np.round(N * 127), 'i1'), r=b64(R, 'u1'), idx=b64(I, '<u2'), si=b64(K, 'u1'), sw=b64(W, 'u1'))
open(os.path.join(HERE, 'hands.js'), 'w', newline='\n').write("// A player's bare hand, arm and sleeve (built in Blender by hands.py; don't edit by hand).\nwindow.TURF_HANDS = " + json.dumps(D) + ';\n')
print('verts', len(P), 'tris', len(I) // 3, 'KB', os.path.getsize(os.path.join(HERE, 'hands.js')) // 1024)
