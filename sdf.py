# the base footballer, sculpted as smooth overlapping shapes (a signed distance field) around the game's rest skeleton,
# then turned into surfaces with marching cubes. One surface per region: the body (skin), shirt, collar, cuffs, shorts,
# socks, sock bands, boots and soles. Units are game units (1 = 3.52 cm), z up, facing +x.
import json, numpy as np
from skimage import measure

R = json.load(open('/home/claude/meshy/rest.json'))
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
# ---------------- the body ----------------
pelvis = ell(V([0, 0, 25.4]), V([3.75, 4.95, 4.3]))
belly = ell(V([.3, 0, 30.2]), V([3.55, 4.65, 4.6]))
ribs = ell(V([.15, 0, 36.1]), V([4.15, 5.85, 5.1]))
torso = smin(smin(pelvis, belly, 1.6), ribs, 1.8)
for s in (1, -1):
    torso = smin(torso, ell(V([1.3, 2.15 * s, 36.6]), V([2.6, 2.7, 2.35])), 1.2)              # chest
    torso = smin(torso, cone(V([-.5, 1.0 * s, 40.4]), V([-.25, 5.75 * s, 39.6]), 1.85, 2.0), 1.4)   # traps
    torso = smin(torso, ell(V([-1.1, 3.0 * s, 36.8]), V([2.1, 2.45, 3.4])), 1.4)                # shoulder blades
neck = cone(V([0, 0, 39.6]), V([.25, 0, 45.6]), 1.8, 1.55)
cran = ell(V([-.2, 0, 49.4]), V([3.35, 3.2, 2.9]))
jaw = ell(V([.5, 0, 47.55]), V([2.65, 2.45, 2.1]))
head = smin(cran, jaw, 1.2)
body = smin(smin(torso, neck, 1.3), head, .9)
armP, legP = [], []
for A, s in zip(ARM, (1, -1)):
    sh, el, hd = A['sh'], A['el'], A['hand']
    da = nrm(el - sh); df = nrm(hd - el)
    delt = ell(sh + V([0, 0, -.7]) + V([0, .3 * s, 0]), V([2.7, 2.6, 2.95]))
    ua = smin(cone(sh, el, 2.0, 1.58), ell(sh + (el - sh) * .45 + F * .5, V([1.9, 1.75, 2.6])), .8)
    fa = smin(cone(el, hd, 1.62, 1.12), ell(el + (hd - el) * .28, V([1.75, 1.7, 2.4])), .9)
    # the mitten: palm and fingers on along the forearm, wide front to back, thin side to side; a thumb at the front
    fr = nrm(F - df * (F @ df)); sd = np.cross(df, fr)
    mit = oell(hd + df * 2.35, V([2.7, 1.85, 1.08]), [df, fr, sd])
    th = cone(hd + df * .7 + fr * 1.05, hd + df * 2.4 + fr * 1.75, .62, .52)
    hand = smin(mit, th, .45)
    arm = smin(smin(smin(delt, ua, 1.0), fa, .7), hand, .55)
    armP.append(dict(sh=sh, el=el, hd=hd, da=da, df=df, delt=delt, ua=ua, fa=fa, hand=hand))
    body = smin(body, arm, 1.1)
for L, s in zip(LEG, (1, -1)):
    hip, kn, an, toe, heel = L['hip'], L['knee'], L['ank'], L['toe'], L['heel']
    th = smin(cone(hip, kn, 2.45, 1.95), ell(hip + (kn - hip) * .42 + F * .7, V([1.7, 2.05, 4.2])), 1.0)
    knee = ell(kn + F * .2, V([1.95, 1.9, 2.2]))
    sh_ = cone(kn, an, 2.0, 1.22)
    calf = ell(kn + (an - kn) * .3 - F * .75, V([1.9, 1.8, 3.2]))
    shin = smin(sh_, calf, 1.2)
    foot = cone(an - V([0, 0, .5]), an + (toe - an) * .55 - V([0, 0, .45]), 1.0, .8)
    leg = smin(smin(smin(th, knee, 1.2), shin, 1.0), foot, .6)
    legP.append(dict(hip=hip, kn=kn, an=an, toe=toe, heel=heel, th=th, shin=shin))
    body = smin(body, leg, 1.6)

# ---------------- the kit ----------------
shortsBase = smin(pelvis, belly, 2.0)
for l in legP:
    shortsBase = smin(shortsBase, cone(l['hip'], l['kn'], 2.75, 2.15), 1.4)
HEM = 24.8
# shirt: the torso, shoulders and upper arms, loose (concavities filled), cut at the hem, the sleeve ends and the neck
shirtBase = smin(smin(pelvis, belly, 2.6), ribs, 2.6)
for s in (1, -1):
    shirtBase = smin(shirtBase, ell(V([1.3, 2.15 * s, 36.6]), V([2.6, 2.7, 2.35])), 2.0)
    shirtBase = smin(shirtBase, cone(V([-.5, 1.0 * s, 40.4]), V([-.25, 5.75 * s, 39.6]), 1.85, 2.0), 1.6)
    shirtBase = smin(shirtBase, ell(V([-1.1, 3.0 * s, 36.8]), V([2.1, 2.45, 3.4])), 2.0)
sleeves = []
for a in armP:
    sl = smin(a['delt'], cone(a['sh'], a['el'], 2.0, 1.75), 1.0)
    shirtBase = smin(shirtBase, sl, 1.5)
for l in legP:
    shirtBase = smin(shirtBase, cone(l['hip'], l['kn'], 2.45, 1.95), 1.8)
shirt = shirtBase - .4
shirt = np.minimum(shirt, shortsBase - .64 - .38)     # always hanging just outside the shorts
shirt = np.maximum(shirt, HEM - z)
SLEEVE_T = .52
for a in armP:
    t = along(a['sh'], a['el'])
    inArm = ((P - a['sh']) @ a['da'] > -1.5) & (np.linalg.norm(np.cross(P - a['sh'], a['da']), axis=1) < 4.6)
    shirt = np.where(inArm & (t > SLEEVE_T), np.maximum(shirt, (t - SLEEVE_T) * 8.6), shirt)
neckCut = cone(V([0, 0, 40.3]), V([.25, 0, 47]), 2.25, 2.1)
shirt = np.maximum(shirt, -neckCut)
# hem lip: a slightly thicker band at the bottom edge
hemBand = np.maximum(np.minimum(shirtBase - .6, shortsBase - .64 - .58), np.abs(z - (HEM + .32)) - .32)
shirt = np.minimum(shirt, np.maximum(hemBand, HEM - z))
# collar: a rounded band round the neck opening
collar = np.maximum(np.abs(neckCut) - .4, np.abs(shirtBase - .4) - .45)
collar = np.maximum(collar, 38.5 - z)
# cuffs: a band at each sleeve end
cuff = np.full(len(P), 9e9)
for a in armP:
    t = along(a['sh'], a['el']); seg = np.abs((t - SLEEVE_T + .045) * 8.6) - .38
    near = np.linalg.norm(np.cross(P - a['sh'], a['da']), axis=1) < 4.6
    cuff = np.minimum(cuff, np.where(near, np.maximum(cone(a['sh'], a['el'], 2.0, 1.75) - .78, seg), 9e9))
# shorts: hips and upper thighs, loose, cut mid-thigh; the top is hidden under the shirt
shorts = shortsBase - .64
shorts = np.maximum(shorts, -np.maximum(np.abs(y) - .45, z - 20.4))
shorts = shorts + np.clip((z - 24.7) * .7, 0, 1.2)   # the waistband tucks in under the shirt
shorts = np.maximum(shorts, z - 28.0)
SH_T = .56
for l in legP:
    t = along(l['hip'], l['kn']); dl = nrm(l['kn'] - l['hip'])
    near = np.linalg.norm(np.cross(P - l['hip'], dl), axis=1) < 6.5
    shorts = np.where(near & (t > SH_T), np.maximum(shorts, (t - SH_T) * 12.4), shorts)
    band = np.maximum(cone(l['hip'], l['kn'], 2.75, 2.15) - .78, np.abs((t - SH_T + .025) * 12.4) - .3)
    shorts = np.minimum(shorts, np.where(near & (t < SH_T + .01), band, 9e9))
# socks: from just under the knee down into the boot; a band at the top
socks = np.full(len(P), 9e9); sband = np.full(len(P), 9e9)
for l in legP:
    t = along(l['kn'], l['an'])
    sk = l['shin'] - .24
    socks = np.minimum(socks, np.maximum(sk, np.maximum((.2 - t) * 11.4, 1.8 - z)))
    sband = np.minimum(sband, np.maximum(l['shin'] - .42, np.abs((t - .265) * 11.4) - .62))
# boots: low cut, rounded toe, flat sole
boots = np.full(len(P), 9e9); soles = np.full(len(P), 9e9)
for l in legP:
    an, toe, heel = l['an'], l['toe'], l['heel']
    f = nrm(V([toe[0] - heel[0], toe[1] - heel[1], 0]))
    g0 = V([an[0], an[1], 0])
    hc = g0 - f * 1.3 + V([0, 0, 1.45]); bc = g0 + f * 3.5 + V([0, 0, 1.3]); tc = g0 + f * 5.8 + V([0, 0, 1.08])
    b = smin(smin(cone(hc, bc, 1.62, 1.78), cone(bc, tc, 1.78, 1.12), .8), ell(V([an[0], an[1], 2.6]) - f * .2, V([1.95, 1.75, 1.6])), .9)
    b = np.maximum(b, .55 - z)
    b = np.maximum(b, z - (an[2] + 1.25))
    boots = np.minimum(boots, b)
    # the sole: the boot's footprint, a little proud of it
    q = P.copy(); q[:, 2] = 1.3
    Pz = P
    globals()['P'] = q
    fp = smin(smin(cone(hc, bc, 1.62, 1.78), cone(bc, tc, 1.78, 1.12), .8), ell(V([an[0], an[1], 2.6]) - f * .2, V([1.95, 1.75, 1.6])), .9)
    globals()['P'] = Pz
    soles = np.minimum(soles, np.maximum(fp - .12, np.abs(z - .38) - .36))

# hair caps on the bald head (each stays put on the head): a crop, a buzz cut, and curls on top with short sides
hl = 47.85 + .5 * x + .0 * y                       # hairline: higher at the forehead, lower at the back
hair0 = np.maximum(head - (.3 + .55 * np.clip((z - 48.8) / 2.4, 0, 1)), hl - z)
hair1 = np.maximum(head - .16, (hl - .35) - z)
bump = .2 * np.sin(2.6 * x) * np.sin(2.6 * y) * np.sin(2.6 * z)
top = np.clip((z - 49.2) / 2.2, 0, 1)
hair2 = np.maximum(head - (.22 + .75 * top + bump * (.4 + top)), np.maximum(hl + .25 - z, -(z - 48.6) - .9 * (1 - np.clip(np.abs(y) / 3.0, 0, 1)) * 0))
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
# also the garments' fields, to hide the body under the kit
np.savez_compressed('/home/claude/meshy/raw.npz', **out)
cover = np.minimum.reduce([shirt, shorts, socks, boots]).reshape(shape)
np.save('/home/claude/meshy/cover.npy', cover.astype(np.float32))
