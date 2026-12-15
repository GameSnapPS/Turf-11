# skin weights (which bones move each vertex) and the game export: repo/model.js, the base footballer as compact arrays
import os
HERE = os.path.dirname(os.path.abspath(__file__)) + os.sep
OUT = os.environ.get('TURF_BUILD', HERE + 'build' + os.sep + 'model') + os.sep; os.makedirs(OUT, exist_ok=True)
import numpy as np, json, base64
D = np.load(OUT + 'mesh.npz'); R = json.load(open(HERE + 'rest.json'))
V = lambda a: np.array(a, float)
v, n, r, f, regs = D['v'], D['n'], D['r'], D['f'], list(D['regions'])
o, neck, hc = V(R['o']), V(R['neck']), V(R['hc'])
L, A = R['legs'], R['arms']
nrm = lambda a: a / np.linalg.norm(a)
# bones: name, from, to, radius (for the distance test). Forearms reach on to the fingertips, feet to the toe
BON = [('torso', o - V([0, 0, 3.5]), neck, 5.0), ('head', neck, hc + V([0, 0, 3]), 2.6)]
for i, s in ((0, 'R'), (1, 'L')):
    a = {k: V(x) for k, x in A[i].items()}; df = nrm(a['hand'] - a['el'])
    BON += [('uarm' + s, a['sh'], a['el'], 2.0), ('farm' + s, a['el'], a['hand'] + df * 4.8, 1.55)]
for i, s in ((0, 'R'), (1, 'L')):
    l = {k: V(x) for k, x in L[i].items()}
    BON += [('thigh' + s, l['hip'], l['knee'], 2.7), ('shin' + s, l['knee'], l['ank'], 1.9), ('foot' + s, l['ank'] - (l['toe'] - l['heel']) * .2, l['toe'] + nrm(l['toe'] - l['heel']) * .6, 1.7)]
names = [b[0] for b in BON]
regs = [str(k) for k in regs]
def segd(p, a, b):
    ba = b - a; t = np.clip((p - a) @ ba / (ba @ ba), 0, 1); return np.linalg.norm(p - (a + np.outer(t, ba)), axis=1), t
NB = len(BON); dd = np.zeros((len(v), NB))
for j, (nm, a, b, rad) in enumerate(BON):
    d, t = segd(v, a, b); dd[:, j] = np.maximum(0, d - rad)
    # each side's limbs only move that side
    if nm.endswith('R'): dd[v[:, 1] < -.3, j] = 99
    if nm.endswith('L'): dd[v[:, 1] > .3, j] = 99
# the torso stops at the neck; the head doesn't reach the shoulders
dd[:, 0] += np.maximum(0, v[:, 2] - 42.2) * 3 + np.maximum(0, 24.0 - v[:, 2]) * 2.5   # nor below the hips
dd[:, 1] += np.maximum(0, 41.2 - v[:, 2]) * 3 + ((np.abs(v[:, 1]) > 3.6) & (v[:, 2] < 44.5)) * 9   # (not the shoulders; the ears are fine)
# arms only move arm parts: the arm skin, the sleeves and cuffs follow the arm (and the torso near the shoulder); nothing
# else (the hips, the shorts, the shirt's sides) ever follows a hand that happens to hang next to it
from scipy.ndimage import map_coordinates
FL = np.load(OUT + 'fields.npz')
def at(k): return map_coordinates(FL[k], ((v - np.array([-9, -18, -.6])) / .25).T, order=1, mode='nearest')
armB = [names.index(k) for k in ('uarmR', 'farmR', 'uarmL', 'farmL')]; other = [j for j in range(NB) if j not in armB and j != 0]
RB = {k: regs.index(k) for k in regs}
isArm = ((r == RB['body']) & (at('arm') < at('core'))) | ((r == RB['shirt']) & (at('sleeve') < at('tee'))) | (r == RB['cuff'])
dd[np.ix_(isArm, other)] = 99
dd[isArm, 0] += 1.2
dd[np.ix_(~isArm, armB)] = 99
dd[np.ix_(r == RB['shirt'], [names.index('farmR'), names.index('farmL')])] = 99
w = np.exp(-dd / .75)
hairI = [i for i, k in enumerate(regs) if k.startswith('hair')]
isHair = np.isin(r, hairI)
# the neck: an even blend from the shirt collar up to the jaw; the head above it all head
zt = np.clip((v[:, 2] - 42.0) / 2.2, 0, 1); nz = (v[:, 2] > 40.4) & (np.abs(v[:, 1]) < 3.4) & (np.abs(v[:, 0]) < 3.6)
w[nz] = 0; w[nz, 0] = 1 - zt[nz]; w[nz, 1] = zt[nz]
kitN = nz & np.isin(r, [regs.index('shirt'), regs.index('collar')]); w[kitN] = 0; w[kitN, 0] = 1   # the collar stays on the chest
w[isHair] = 0; w[isHair, 1] = 1
# keep the four biggest, normalised
# the waist: the torso's share splits between the hips (the torso bone) and the chest (a 13th bone, last), blending over
# the belly, so the chest and shoulders can turn against the hips
cz = np.clip((v[:, 2] - 28.5) / 4.5, 0, 1); cz = cz * cz * (3 - 2 * cz)
w = np.concatenate([w, (w[:, 0] * cz)[:, None]], 1); w[:, 0] *= 1 - cz
names = names + ['chest']
idx = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, idx, 1); ww /= ww.sum(1, keepdims=True)
ww[ww < .02] = 0; ww /= ww.sum(1, keepdims=True)
# extra regions on the skin: the arms (a keeper's long sleeves) and the hands (his gloves)
reg = r.copy(); BODY = regs.index('body')
top = idx[:, 0]; armB = [names.index(k) for k in ('uarmR', 'farmR', 'uarmL', 'farmL')]
reg[(r == BODY) & np.isin(top, armB)] = 20
for i in (0, 1):
    a = {k: V(x) for k, x in A[i].items()}; df = nrm(a['hand'] - a['el']); t = (v - a['hand']) @ df
    side = (v[:, 1] > 0) if i == 0 else (v[:, 1] < 0)
    near = np.linalg.norm(v - (a['hand'] + df * 2.3), axis=1) < 4.2
    reg[(r == BODY) & side & (t > -.35) & near] = 21
# the shirt's texture lies round it like a label: u from the front, round past the left side, to the back at 0.5
uv = np.zeros((len(v), 2))
SH = regs.index('shirt'); m = r == SH
uv[m, 0] = (np.arctan2(-v[m, 1], v[m, 0]) / (2 * np.pi)) % 1
uv[m, 1] = np.clip((v[m, 2] - 24.8) / (41.6 - 24.8), 0, 1)
# every part's triangles must face outwards: test each part's signed volume and turn it round if it's negative
for i in range(len(regs)):
    m = r[f[:, 0]] == i
    if not m.any(): continue
    a, b, c = v[f[m, 0]], v[f[m, 1]], v[f[m, 2]]
    vol = np.einsum('ij,ij->i', a, np.cross(b, c)).sum()
    if vol < 0: f[m] = f[m][:, ::-1]
    print(regs[i], 'volume', round(float(vol) / 6, 1), 'flipped' if vol < 0 else '')
# the shirt's label wraps round and meets itself at the front: triangles across that seam get their own copies of the
# vertices on the far side, with u past 1 (the texture repeats), so the pattern doesn't smear across the chest
SHm = r == SH; extra = []
for t in np.where(SHm[f[:, 0]])[0]:
    us = uv[f[t], 0]
    if us.max() - us.min() > .5:
        for k in range(3):
            if us[k] < .5:
                vi = f[t, k]; v = np.vstack([v, v[vi]]); n = np.vstack([n, n[vi]]); r = np.append(r, r[vi]); reg = np.append(reg, reg[vi])
                uv = np.vstack([uv, [uv[vi, 0] + 1, uv[vi, 1]]]); idx = np.vstack([idx, idx[vi]]); ww = np.vstack([ww, ww[vi]]); isHair = np.append(isHair, False)
                f[t, k] = len(v) - 1
print('seam copies', len(v))
# into scene axes (x, height, y) — a mirror, so every triangle turns round
def b64(a): return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
main = ~isHair
mi = np.where(main)[0]; remap = -np.ones(len(v), int); remap[mi] = np.arange(len(mi))
fm = f[np.all(main[f], 1)]; fm = remap[fm][:, ::-1]
P3 = v[mi][:, [0, 2, 1]]; N3 = n[mi][:, [0, 2, 1]]
Q = 400.0
out = dict(n=len(mi), q=Q, pos=b64(np.round(P3 * Q).astype(np.int16)), nrm=b64(np.round(N3 * 127).astype(np.int8)), idx=b64(fm.astype(np.uint16)),
           reg=b64(reg[mi].astype(np.uint8)), si=b64(idx[mi].astype(np.uint8)), sw=b64(np.round(ww[mi] * 255).astype(np.uint8)),
           uv=b64(np.round(uv[mi] * 32767).astype(np.uint16)),
           regions={str(k): i for i, k in enumerate(regs) if not k.startswith('hair')} | {'armskin': 20, 'hand': 21},
           bones=names, rest=R, hair=[], top=float(v[r == BODY][:, 2].max()))
for hi in hairI:
    hv = np.where(r == hi)[0]; rm = -np.ones(len(v), int); rm[hv] = np.arange(len(hv))
    hf = f[np.all(r[f] == hi, 1)]; hf = rm[hf][:, ::-1]
    out['hair'].append(dict(n=len(hv), pos=b64(np.round(v[hv][:, [0, 2, 1]] * Q).astype(np.int16)), nrm=b64(np.round(n[hv][:, [0, 2, 1]] * 127).astype(np.int8)), idx=b64(hf.astype(np.uint16))))
js = '// The base footballer (built in Blender from repo tools; see README): a skinned mesh on the game skeleton.\nwindow.TURF_MODEL = ' + json.dumps(out, separators=(',', ':')) + ';\n'
open(HERE + 'model.js', 'w').write(js)
print('verts', len(mi), 'tris', len(fm), 'hair', [h['n'] for h in out['hair']], 'bytes', len(js))
print('regions', out['regions'])
