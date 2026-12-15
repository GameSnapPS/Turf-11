# the base footballer, sculpted as smooth overlapping shapes (a signed distance field) around the game's rest skeleton,
# then turned into surfaces with marching cubes. One surface per region: the body (skin), shirt, collar, cuffs, shorts,
# socks, sock bands, boots and soles. Units are game units (1 = 3.52 cm), z up, facing +x.
import os
HERE = os.path.dirname(os.path.abspath(__file__)) + os.sep
OUT = os.environ.get('TURF_BUILD', HERE + 'build' + os.sep + 'model') + os.sep; os.makedirs(OUT, exist_ok=True)
import json, numpy as np
from skimage import measure

R = json.load(open(HERE + 'rest.json'))
V = lambda a: np.array(a, float)
O, NECK = V(R['o']), V(R['neck'])
LEG = [{k: V(v) for k, v in L.items()} for L in R['legs']]
ARM = [{k: V(v) for k, v in A.items()} for A in R['arms']]

H = .25
X0, X1, Y0, Y1, Z0, Z1 = -9, 11, -18, 18, -.6, 55
gx, gy, gz = np.arange(X0, X1, H), np.arange(Y0, Y1, H), np.arange(Z0, Z1, H)
G = np.stack(np.meshgrid(gx, gy, gz, indexing='ij'), -1)
P = G.reshape(-1, 3)
x, y, z = P[:, 0], P[:, 1], P[:, 2]

def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)
def ell(c, r):
    q = (P - c) / r
    k0 = np.linalg.norm(q, axis=1); k1 = np.linalg.norm(q / r, axis=1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def oell(c, r, ax):   # ellipsoid along its own axes (ax: 3 unit rows)
    q = (P - c) @ np.array(ax).T / r
    k0 = np.linalg.norm(q, axis=1); k1 = np.linalg.norm(q / r, axis=1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def cone(a, b, ra, rb):    # a rounded cone from a (radius ra) to b (radius rb)
    ba = b - a; l2 = ba @ ba; rr = ra - rb; a2 = l2 - rr * rr; il2 = 1 / l2
    pa = P - a; yv = pa @ ba; zv = yv - l2
    xv = pa * l2 - np.outer(yv, ba); x2 = np.einsum('ij,ij->i', xv, xv)
    y2 = yv * yv * l2; z2 = zv * zv * l2
    k = np.sign(rr) * rr * rr * x2
    d = np.where(np.sign(zv) * a2 * z2 > k, np.sqrt(x2 + z2) * il2 - rb,
        np.where(np.sign(yv) * a2 * y2 < k, np.sqrt(x2 + y2) * il2 - ra, (np.sqrt(x2 * a2 * il2) + yv * rr) * il2 - ra))
    return d
def along(a, b):   # how far along a->b each point is (0 at a, 1 at b)
    ba = b - a; return (P - a) @ ba / (ba @ ba)
def nrm(v): return v / np.linalg.norm(v)

F = V([1, 0, 0]); U = V([0, 0, 1])
def smax(a, b, k): return -smin(-a, -b, k)
def rbox(c, b, r):   # a rounded box; b (half sizes, before rounding) may vary per point
    q = np.abs(P - c) - b
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
def sstep(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)
ay = np.abs(y)

# ---------------- the body (skin); most of it ends up hidden under the kit ----------------
pelvis = ell(V([0, 0, 25.4]), V([3.4, 4.8, 4.3]))
belly = ell(V([.1, 0, 30.2]), V([3.15, 4.3, 4.6]))
ribs = ell(V([.05, 0, 36.1]), V([3.8, 4.9, 5.1]))
torso = smin(smin(pelvis, belly, 1.6), ribs, 1.8)
for s in (1, -1):
    torso = smin(torso, ell(V([1.1, 2.0 * s, 36.6]), V([2.5, 2.35, 2.3])), 1.2)              # chest
    torso = smin(torso, cone(V([-.5, 1.0 * s, 40.2]), V([-.25, 5.6 * s, 39.5]), 1.8, 1.9), 1.4)   # traps
    torso = smin(torso, ell(V([-1.0, 2.6 * s, 36.8]), V([2.0, 2.2, 3.3])), 1.4)                # shoulder blades
neck = cone(V([0, 0, 39.6]), V([.3, 0, 45.4]), 2.1, 1.9)
# the head: bigger than real life (the style), a round skull and a soft wide jaw, small ears
cran = ell(V([-.15, 0, 48.7]), V([3.85, 3.7, 3.45]))
jaw = ell(V([.55, 0, 46.2]), V([3.1, 3.3, 2.5]))
head = smin(cran, jaw, 1.3)
for s in (1, -1):
    head = smin(head, oell(V([-.3, 3.75 * s, 47.5]), V([.72, .55, 1.0]), [V([1, 0, 0]), V([0, 1, 0]), V([0, 0, 1])]), .35)
body = smin(smin(torso, neck, 1.2), head, .8)
core = body.copy(); armAll = np.full(len(P), 9e9)
armP, legP = [], []
for A, s in zip(ARM, (1, -1)):
    sh, el, hd = A['sh'], A['el'], A['hand']
    da = nrm(el - sh); df = nrm(hd - el)
    delt = ell(sh + V([0, 0, -1.3]) + V([0, .1 * s, 0]), V([2.3, 2.3, 2.2]))
    ua = smin(cone(sh, el, 1.95, 1.6), ell(sh + (el - sh) * .45 + F * .4, V([1.85, 1.75, 2.6])), .8)
    fa = smin(cone(el, hd, 1.62, 1.15), ell(el + (hd - el) * .28, V([1.75, 1.7, 2.4])), .9)
    fr = nrm(F - df * (F @ df)); sd = np.cross(df, fr)
    mit = oell(hd + df * 2.35, V([2.7, 1.85, 1.1]), [df, fr, sd])
    th = cone(hd + df * .7 + fr * 1.05, hd + df * 2.4 + fr * 1.75, .62, .52)
    hand = smin(mit, th, .45)
    arm = smin(smin(smin(delt, ua, 1.0), fa, .7), hand, .55)
    armP.append(dict(sh=sh, el=el, hd=hd, da=da, df=df))
    body = smin(body, arm, 1.1); armAll = np.minimum(armAll, arm)
for L, s in zip(LEG, (1, -1)):
    hip, kn, an, toe, heel = L['hip'], L['knee'], L['ank'], L['toe'], L['heel']
    th = smin(cone(hip, kn, 2.5, 2.05), ell(hip + (kn - hip) * .42 + F * .6, V([1.75, 2.1, 4.2])), 1.0)
    knee = ell(kn + F * .25, V([2.0, 1.95, 2.2]))
    shin = smin(cone(kn, an, 2.05, 1.25), ell(kn + (an - kn) * .3 - F * .7, V([1.95, 1.85, 3.2])), 1.2)
    foot = cone(an - V([0, 0, .5]), an + (toe - an) * .55 - V([0, 0, .45]), 1.0, .8)
    leg = smin(smin(smin(th, knee, 1.2), shin, 1.0), foot, .6)
    legP.append(dict(hip=hip, kn=kn, an=an, toe=toe, heel=heel, s=s))
    body = smin(body, leg, 1.6); core = smin(core, leg, 1.6)

# ---------------- the shirt: a neat boxy tee ----------------
HEM = 27.5
tz = sstep((z - HEM) / (34.5 - HEM))
bx = 3.75 + .4 * tz; by = 5.25 + .1 * tz; R0 = 1.7
tee = rbox(V([.1, 0, 34.0]), np.stack([bx - R0, by - R0, np.full(len(P), 8.6 - R0)], 1), R0)
tee = smax(tee, z - (43.2 - .2 * ay), .9)                    # the shoulders slope down from the neck
SLV = .5                                                      # the sleeves end half way down the upper arm
sleeves = np.full(len(P), 9e9); cuff = np.full(len(P), 9e9)
for a in armP:
    s0 = a['sh'] + V([0, 0, -.55]) - a['da'] * .4
    s1 = a['sh'] + (a['el'] - a['sh']) * (SLV + .04)
    sl = cone(s0, s1, 2.55, 2.2)
    t = along(a['sh'], a['el'])
    sleeves = np.minimum(sleeves, smax(sl, (t - SLV) * 8.6, .15))
    # the cuff: a trim band at the sleeve end, a hair proud of the sleeve
    cuff = np.minimum(cuff, np.maximum(sl - .1, np.abs((t - SLV + .033) * 8.6) - .29))
shirtS = smin(tee, sleeves, 1.3)
shirtS = smax(shirtS, HEM - z, .25)
neckCut = cone(V([0, 0, 39.8]), V([.35, 0, 47]), 2.45, 2.3)
shirt = smax(shirtS, -neckCut, .2)
collar = np.maximum(np.maximum(np.abs(neckCut) - .38, np.abs(shirtS) - .45), 40.6 - z)
cuff = np.maximum(cuff, -shirtS - .6)

# ---------------- the shorts: loose, square legs, cut mid thigh ----------------
sz = sstep((28.4 - z) / (28.4 - 24.0))
shortsTop = rbox(V([.05, 0, 25.4]), np.stack([3.35 + .55 * sz - 1.0, 5.25 + 1.15 * sz - 1.0, np.full(len(P), 3.2 - 1.0)], 1), 1.0)
shorts = shortsTop
SH_T = .6
band = np.full(len(P), 9e9)
for l in legP:
    s = l['s']; hip, kn = l['hip'], l['kn']
    a0 = hip + V([.05, .2 * s, .5]); a1 = hip + (kn - hip) * SH_T + V([.05, .55 * s, 0])
    tube = cone(a0, a1, 3.05, 3.3)
    t = along(hip, kn)
    shorts = smin(shorts, smax(tube, (t - SH_T) * 12.4, .2), 1.0)
shorts = smax(shorts, z - 28.4, .3)
shorts = smax(shorts, -np.maximum(ay - .35, z - 19.15), .2)   # the crotch
for l in legP:
    t = along(l['hip'], l['kn'])
    shorts = smax(shorts, (t - SH_T) * 12.4, .15)

# ---------------- socks: up to just under the knee, a trim band at the top ----------------
socks = np.full(len(P), 9e9); sband = np.full(len(P), 9e9)
for l in legP:
    kn, an = l['kn'], l['an']
    t = along(kn, an)
    sk = smin(cone(kn, an, 2.6, 1.85), ell(kn + (an - kn) * .32 - F * .55, V([2.35, 2.3, 3.4])), 1.0)
    sk = sk - .12 * sstep((.16 - t) / .06)                    # the turned-over top, a little fuller
    socks = np.minimum(socks, smax(sk, np.maximum((.05 - t) * 11.4, 2.0 - z), .15))
    sband = np.minimum(sband, np.maximum(sk - .06, np.abs((t - .02) * 11.4) - .33))

# ---------------- boots: chunky, rounded, a flat sole ----------------
boots = np.full(len(P), 9e9); soles = np.full(len(P), 9e9)
def bootF(an, s):
    ax, ay_ = an[0], an[1]
    heelB = ell(V([ax - .6, ay_, 2.4]), V([2.05, 2.2, 2.25]))
    mid = ell(V([ax + 2.3, ay_ + .15 * s, 2.0]), V([2.8, 2.45, 1.95]))
    toeB = ell(V([ax + 4.8, ay_ + .25 * s, 1.55]), V([1.75, 2.2, 1.5]))
    coll = ell(V([ax - .3, ay_, 3.7]), V([2.15, 2.1, 1.8]))
    return smin(smin(smin(heelB, mid, 1.0), toeB, 1.0), coll, .8)
for l in legP:
    an = l['an']
    b = smax(bootF(an, l['s']), .55 - z, .15)
    b = smax(b, z - 5.2, .3)
    boots = np.minimum(boots, b)
    q = P.copy(); q[:, 2] = 1.6; Pz = P; globals()['P'] = q
    fp = bootF(an, l['s'])
    globals()['P'] = Pz
    soles = np.minimum(soles, np.maximum(fp - .1, np.abs(z - .36) - .36))

# ---------------- hair: three styles, each a shell on the skull ----------------
# the hairline: high at the forehead, down to the nape at the back, round the ears
hl = np.clip(47.5 + .8 * x, 46.4, 49.6)
earCut = np.maximum(np.maximum(ay - 2.9, np.abs(x + .3) - 1.2), z - 48.35)
def cap(thick, line):
    return np.maximum(np.maximum(head - thick, line - z), -earCut)
top = sstep((z - 48.6) / 3.2)
front = sstep((x - .5) / 2.6)
n1 = np.sin(3.1 * x + 1.3) * np.sin(2.9 * y + .4) * np.sin(3.3 * z)
# 0: a textured crop, a little lift at the front
hair0 = cap(.28 + .85 * top + .45 * top * front + .12 * n1, hl)
# 1: a short buzz cut
hair1 = cap(.18 + .22 * top, hl - .2)
# 2: curls on top, short (faded) sides: little balls packed over the crown
# curls: a thick top made lumpy by a few overlapping waves, the sides short
def lumps(f):
    q = P - V([-.15, 0, 48.7])
    return (np.sin(f * q[:, 0] + .7) * np.sin(f * q[:, 1] + 1.9) * np.sin(f * q[:, 2] + .3)
            + .6 * np.sin(1.7 * f * q[:, 0] + 2.1 * q[:, 2]) * np.sin(1.6 * f * q[:, 1] + .5))
hair2 = cap(.24 + 1.25 * top + .3 * top * front + (.12 + .3 * top) * lumps(2.35), hl)
parts = dict(body=body, hair0=hair0, hair1=hair1, hair2=hair2, shirt=shirt, collar=collar, cuff=cuff, shorts=shorts, socks=socks, sband=sband, boots=boots, sole=soles)
shape = G.shape[:3]
out = {}
for k, d in parts.items():
    vol = d.reshape(shape)
    if vol.min() >= 0: print(k, 'empty'); continue
    v, f, n, _ = measure.marching_cubes(vol, 0, spacing=(H, H, H))
    v += np.array([X0, Y0, Z0])
    out[k + '_v'] = v.astype(np.float32); out[k + '_f'] = f.astype(np.int32)
    print(k, len(v), len(f))
np.savez_compressed(OUT + 'raw.npz', **out)
# what hides the skin: the kit, but with the sleeves and shorts legs a little shorter, so the skin stays whole just inside
# the openings (no ragged cut edge showing up a sleeve)
coverShirt = shirt.copy(); coverShorts = shorts.copy()
for a in armP: coverShirt = np.where(along(a['sh'], a['el']) > SLV - .14, np.maximum(coverShirt, 1), coverShirt)
for l in legP: coverShorts = np.where(along(l['hip'], l['kn']) > SH_T - .1, np.maximum(coverShorts, 1), coverShorts)
cover = np.minimum.reduce([coverShirt, coverShorts, socks, boots]).reshape(shape)
np.save(OUT + 'cover.npy', cover.astype(np.float32))
# which shape each point belongs to, for the skin weights: arm or the rest of the body; sleeve or the rest of the shirt
np.savez_compressed(OUT + 'fields.npz', arm=armAll.reshape(shape).astype(np.float32), core=core.reshape(shape).astype(np.float32),
                    sleeve=sleeves.reshape(shape).astype(np.float32), tee=tee.reshape(shape).astype(np.float32))
