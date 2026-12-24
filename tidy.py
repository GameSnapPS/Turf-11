# The last step after export.py. The kit is a layer over the skin, so skin just under it can show when he lifts an arm or splits his legs.
# This works out where the edge of the kit falls on the skin (cut: how far under the kit each point is, and how far past the wrist), and the
# game colours everything under it like the kit, pixel by pixel. The cuffs and sleeve ends go wholly with the arm, so they don't tear.
# The sculpt also joins the sleeve and the arm to his side; below the armpit they're cut apart here and both sides closed, so nothing
# stretches when an arm goes up. The skeleton doesn't change, nor does how he looks with his arms down.
#   blender --background --factory-startup --python tidy.py      (rewrites model.js; it stops if that's been done already)
import os, json, base64
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)) + os.sep
src = open(HERE + 'model.js', encoding='utf-8').read(); head, tail = src.split('window.TURF_MODEL = ', 1); M = json.loads(tail.rstrip().rstrip(';'))
if 'cut' in M: print('TIDY already done'); raise SystemExit
def arr(s, t): return np.frombuffer(base64.b64decode(s), t).copy()
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
P = arr(M['pos'], np.int16).reshape(-1, 3) / M['q']; P = P[:, [0, 2, 1]]                # back to x forward, y to his right, z up
F = arr(M['idx'], np.uint16).reshape(-1, 3).astype(int)[:, ::-1]; R = arr(M['reg'], np.uint8); UV = arr(M['uv'], np.uint16).reshape(-1, 2) / 32767
SI = arr(M['si'], np.uint8).reshape(-1, 4); SW = arr(M['sw'], np.uint8).reshape(-1, 4)
G = M['regions']; G.update(ushirt=22, ushorts=23, usocks=24)
rest = M['rest']; SLV, HEM, SOCK = .47, .575, .06      # where the sleeve, the shorts and the socks end: along the upper arm, the thigh and the shin
def along(p, a, b): a, b = np.array(a), np.array(b); d = b - a; return (p - a) @ d / (d @ d), np.linalg.norm(d)
f = F[R[F[:, 0]] == G['shirt']]; T = BVHTree.FromPolygons([Vector(p) for p in P], [list(t) for t in f.tolist()])
def inside(p):    # a line out of a closed surface crosses it an odd number of times (the best of three)
    votes = 0
    for d in ((.31, .87, .39), (-.72, .21, .66), (.13, -.55, -.82)):
        d = Vector(d).normalized(); n, o = 0, p.copy()
        while n < 40:
            h = T.ray_cast(o, d)[0]
            if h is None: break
            n += 1; o = h + d * 1e-3
        votes += n % 2
    return votes >= 2
CUT = np.zeros((len(P), 2)); CUT[:, 1] = -7; K = R.copy(); skin = np.isin(R, (G['body'], G['armskin'], G['hand']))
# (by what moves it: a bit of thigh next to the hand is thigh)
armW = np.where(np.isin(SI, [i for i, k in enumerate(M['bones']) if 'arm' in k]), SW, 0).sum(1) / 255; arm = skin & (armW > .5); body = skin & ~arm; K[body] = G['body']
for i in np.where(body | arm)[0]:
    p = P[i]; s = 0 if p[1] > 0 else 1; A, L = rest['arms'][s], rest['legs'][s]
    if arm[i]:
        t, l = along(p, A['sh'], A['el']); CUT[i, 0] = (SLV - t) * l; t, l = along(p, A['hand'], np.array(A['hand']) * 2 - np.array(A['el'])); CUT[i, 1] = t * l + .35; K[i] = G['armskin']; continue
    t, l = along(p, L['hip'], L['knee'])
    if 27.4 < p[2] < 40: CUT[i, 0] = 4; K[i] = G['ushirt']      # (the chest and sides: all shirt)
    elif p[2] > 27.4: v = Vector(p); d = T.find_nearest(v)[3]; CUT[i, 0] = d if inside(v) else -d
    elif t < .85: CUT[i, 0] = (HEM - t) * l; K[i] = G['ushorts']
    else: t, l = along(p, L['knee'], L['ank']); CUT[i, 0] = (t - SOCK) * l; K[i] = G['usocks']
# the shirt's pattern carries on under it
m = arm | (body & (P[:, 2] > 27.4)); UV[m, 0] = (np.arctan2(-P[m, 1], P[m, 0]) / (2 * np.pi)) % 1; UV[m, 1] = np.clip((P[m, 2] - 24.8) / (41.6 - 24.8), 0, 1)
# cuffs, sleeve ends and the arm inside them: the upper arm's alone
B = {k: i for i, k in enumerate(M['bones'])}; moved = 0
for i in range(len(P)):
    s = 0 if P[i, 1] > 0 else 1; A = rest['arms'][s]; ua, fa = B['uarm' + 'RL'[s]], B['farm' + 'RL'[s]]; t, l = along(P[i], A['sh'], A['el'])
    wa = SW[i][SI[i] == ua].sum() / 255
    if R[i] == G['cuff'] or (R[i] == G['shirt'] and wa > .5 and t > .2):
        moved += wa < .995; SI[i] = [ua, 0, 0, 0]; SW[i] = [255, 0, 0, 0]
    elif arm[i] and t > .15:      # (the elbow still blends into the forearm)
        w = {ua: 0., fa: 0.}
        for b, q in zip(SI[i], SW[i]): w[fa if b == fa else ua] += q
        n = sum(w.values()); x = int(round(255 * w[fa] / n)); moved += 1; SI[i] = [ua, fa, 0, 0]; SW[i] = [255 - x, x, 0, 0]
# cut the arms from the sides
PIT = 37.6; armV = np.where(np.isin(SI, [i for i, k in enumerate(M['bones']) if 'arm' in k]), SW, 0).sum(1) > 127
T01 = np.array([along(p, rest['arms'][0 if p[1] > 0 else 1]['sh'], rest['arms'][0 if p[1] > 0 else 1]['el'])[0] for p in P])
def zipup(poly):    # close a loop with a strip of triangles, from its first and last points inwards
    out, i, j = [], 0, len(poly) - 1
    while j - i > 1:
        a, b = np.linalg.norm(P[poly[i + 1]] - P[poly[j]]), np.linalg.norm(P[poly[i]] - P[poly[j - 1]])
        if a < b: out.append([poly[i], poly[i + 1], poly[j]]); i += 1
        else: out.append([poly[i], poly[j - 1], poly[j]]); j -= 1
    return out
def loops(keep, only=None):    # the open edges as loops, each running the way a new triangle should (only: just those that were in these triangles)
    have = {(t[k], t[(k + 1) % 3]) for t in keep.tolist() for k in range(3)}; nxt = {}
    ok = None if only is None else {(t[k], t[(k + 1) % 3]) for t in only.tolist() for k in range(3)}
    for a, b in have:
        if (b, a) not in have and (ok is None or (b, a) in ok): nxt.setdefault(b, []).append(a)
    out = []
    while nxt:
        L = [min(nxt)]
        while L:
            c = nxt.get(L[-1])
            if not c: break
            b = c.pop()
            if not c: del nxt[L[-1]]
            if b in L: i = L.index(b); out.append(L[i:]); L = L[:i + 1] if i else []
            else: L.append(b)
    return out
def biggest(fs):    # the biggest joined-up piece
    lab = {v: v for v in set(fs.ravel().tolist())}
    def root(v):
        while lab[v] != v: lab[v] = lab[lab[v]]; v = lab[v]
        return v
    for a, b, c in fs.tolist(): lab[root(a)] = root(b); lab[root(b)] = root(c)
    g = np.array([root(v) for v in fs[:, 0].tolist()]); u, n = np.unique(g, return_counts=True); return g == u[n.argmax()]
new = []; fs = F[R[F[:, 0]] == G['shirt']]; ns = armV[fs].sum(1); mix = (ns > 0) & (ns < 3) & (P[fs][:, :, 2].mean(1) < PIT); drop = {tuple(t) for t in fs[mix].tolist()}
for L in loops(fs[~mix], fs[mix]):
    s = [bool(armV[v]) for v in L]; turns = [i for i in range(len(L)) if s[i] and not s[i - 1]]
    print('TIDY sleeve hole', len(L), 'arm', sum(s), 'runs', len(turns))
    if len(turns) == 1:
        L = L[turns[0]:] + L[:turns[0]]; n = sum(s); A, B2 = L[:n], L[n:]; new += zipup(A) + zipup(B2) + [[A[0], A[-1], B2[0]], [A[0], B2[0], B2[-1]]]
    else: new += zipup(L)
fb = F[skin[F[:, 0]]]; gone = ((~arm[fb]) & (P[fb][:, :, 2] > 31) & (P[fb][:, :, 2] < 40)).any(1) | (arm[fb] & (T01[fb] < .12)).any(1) | (arm[fb].any(1) & ~arm[fb].all(1))
for side in (1, -1):
    m = ~gone & arm[fb].all(1) & (P[fb[:, 0], 1] * side > 0); q = np.where(m)[0]; big = biggest(fb[q]); gone[q[~big]] = True
    for L in loops(fb[q[big]]):
        i = int(np.argmax(P[L][:, 2])); new += zipup(L[i:] + L[:i]); print('TIDY arm hole', side, len(L), 'z', round(float(P[L][:, 2].min()), 1), round(float(P[L][:, 2].max()), 1), 'bits dropped', int((~big).sum()))
drop |= {tuple(t) for t in fb[gone].tolist()}
F = np.array([t for t in F.tolist() if tuple(t) not in drop] + new)
# the ears' tips poked out through the curly hair as a dot of skin: tucked in
ear = (R == G['body']) & (P[:, 2] > 46) & (P[:, 2] < 49.2); P[ear, 1] = np.clip(P[ear, 1], -3.55, 3.55); M['pos'] = b64(np.round(P[:, [0, 2, 1]] * M['q']).astype(np.int16))
# the light on the closed-up sides
N = arr(M['nrm'], np.int8).reshape(-1, 3)[:, [0, 2, 1]] / 127; fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); acc = np.zeros_like(P); [np.add.at(acc, F[:, k], fn) for k in range(3)]
acc /= np.maximum(np.linalg.norm(acc, axis=1), 1e-9)[:, None]; sg = np.sign((acc * N).sum()); tv = np.unique(np.array(new)); N[tv] = acc[tv] * sg
M['nrm'] = b64(np.round(N[:, [0, 2, 1]] * 127).astype(np.int8)); M['idx'] = b64(F[:, ::-1].astype(np.uint16)); print('TIDY triangles out', len(drop), 'in', len(new), 'total', len(F), 'light sign', sg)
M['reg'] = b64(K.astype(np.uint8)); M['uv'] = b64(np.round(UV * 32767).astype(np.uint16)); M['si'] = b64(SI); M['sw'] = b64(SW)
M['cut'] = b64(np.round(np.clip(CUT, -7.9, 7.9) * 16).astype(np.int8))
open(HERE + 'model.js', 'w', encoding='utf-8', newline='\n').write(head + 'window.TURF_MODEL = ' + json.dumps(M, separators=(',', ':')) + ';\n')
print('TIDY arm', arm.sum(), 'body', body.sum(), 'under', int((CUT[body | arm, 0] > 0).sum()), 'weights', moved)
