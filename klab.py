import sys, os; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
# keeper lab: exact shots (no aiming error, fixed contact) from set positions at the computer's keeper; traces what he does.
# usage: klab.py [diffs...]   env N trials, ONLY filter
import asyncio, json
from playwright.async_api import async_playwright
JS = r'''([DIFF, C, N]) => {
  const JL = window.JL, S = JL.S, PW = JL.PW, CY = JL.PH / 2, GW = JL.GW, GH = 70;
  S.diff = DIFF;
  const R = { goal: 0, catch: 0, parry: 0, wide: 0, over: 0, other: 0, n: 0, commitLeft: [], reactAt: [], wrongWay: 0, dived: 0, travel: [], arr: [], hand: [], lineZ: [], kStart: [] };
  for (let i = 0; i < N; i++) {
    JL.beginMatch(0, 4, 'friendly'); for (let j = 0; j < 100; j++) JL.step(JL.DT);
    const T = S.teams[0], O = S.teams[1], p = T.players[C.who || 9], b = S.ball, gx = T.dir === 1 ? PW : 0, k = O.players[0];
    const side = C.side === 'alt' ? (i % 2 ? 1 : -1) : (C.side || 1);
    for (const q of S.players) if (q !== k && q !== p) { q.x = PW / 2 + (q.team === T ? -300 : 300); q.y = 100 + q.idx * 150; }
    p.x = gx - T.dir * C.dx; p.y = CY + (C.off || 0) * side; p.vx = p.vy = 0; p.face = Math.atan2(CY - p.y, gx - p.x);
    b.owner = p; b.x = p.x + Math.cos(p.face) * 18; b.y = p.y + Math.sin(p.face) * 18; T.ctl = p; S.clock = 10; p.gotBallAt = S.now - 1;
    k.x = gx - T.dir * 40; k.y = CY; k.vx = k.vy = 0;
    for (let j = 0; j < 90; j++) JL.step(JL.DT);   // let him take up his position
    if (C.kv) { k.vy = C.kv * side; }               // caught moving at the strike
    const k0 = { x: k.x, y: k.y };
    b.owner = null; b.x = p.x + Math.cos(p.face) * 16; b.y = p.y + Math.sin(p.face) * 16; b.z = 0;
    // target: across from the keeper's side or straight at him etc.
    const ty = C.at === 'keeper' ? k.y + (C.dy || 0) * side : CY + side * (GW / 2 - (C.inset ?? 14));
    JL.shootAt(p, gx, ty, C.pow ?? .7, 0, C.kind || 'normal', { q: C.q ?? 1, h: C.h });
    const lk = S.lastKick, t0 = S.now, sp0 = lk.sp;
    let out = null, commit = null, react = null, take = null, minHand = 1e9, crossZ = null, px = b.x, py = b.y, pz = b.z, arrSp = null;
    for (let t = 0; t < 3.5 && !out; t += 1 / 60) {
      JL.step(JL.DT);
      const K = k.ka;
      if (react === null && K && K.shot && S.now - K.shot.t0 >= K.shot.react) react = S.now - t0;
      if (commit === null && K && K.plan) commit = { t: S.now - t0, left: K.plan.arr - S.now, kind: K.plan.kind, dir: K.plan.dir };
      if (take === null && k.state === 'dive') take = { t: S.now - t0, y: k.y, dir: k.diveDir };
      if (k.rig) for (const A of k.rig.arms) minHand = Math.min(minHand, Math.hypot(A.hand[0] - b.x, A.hand[1] - b.y, A.hand[2] - b.z - 5.5));
      if (b.last === k || b.owner === k) out = b.owner === k ? 'catch' : 'parry';
      else if (S.phase === 'goal') out = 'goal';
      else if (b.last && b.last.team !== T) out = 'other';
      else if ((T.dir === 1 ? b.x >= PW : b.x <= 0) && crossZ === null) {
        const f = (gx - px) / ((b.x - px) || 1e-9), cy = py + (b.y - py) * f, cz = pz + (b.z - pz) * f; crossZ = cz; arrSp = Math.hypot(b.vx, b.vy);
        if (!(Math.abs(cy - CY) < GW / 2 - 1 && cz < GH - 2.7)) out = Math.abs(cy - CY) < GW / 2 + 3 ? 'over' : 'wide';
      } else if (S.phase !== 'play' && S.phase !== 'goal') out = 'other';
      px = b.x; py = b.y; pz = b.z;
    }
    if (out === 'parry') { // did it still go in?
      for (let t = 0; t < 2 && S.phase === 'play'; t += 1 / 60) JL.step(JL.DT);
      if (S.phase === 'goal') out = 'goal';
    }
    R[out || 'other']++; R.n++;
    if (react !== null) R.reactAt.push(react);
    if (commit) { R.commitLeft.push(commit.left); if (commit.kind === 'dive') R.dived++; if (commit.dir !== Math.sign(ty - k0.y)) R.wrongWay++; }
    if (take) R.travel.push(Math.abs(k.y - k0.y));
    R.hand.push(minHand); if (crossZ !== null) R.lineZ.push(crossZ); if (arrSp) R.arr.push(arrSp);
    R.kStart.push(k0.y - CY);
  }
  const av = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length) : NaN, f = (x, d = 2) => Number.isFinite(x) ? x.toFixed(d) : '-';
  const pc = x => String(Math.round(100 * x / R.n)).padStart(3) + '%';
  return `${C.name.padEnd(34)} goal ${pc(R.goal)} catch ${pc(R.catch)} parry ${pc(R.parry)} wide ${pc(R.wide)} over ${pc(R.over)} | react ${f(av(R.reactAt))} commit-left ${f(av(R.commitLeft))} dives ${R.dived} wrong ${R.wrongWay} travel ${f(av(R.travel), 0)} hand-gap ${f(av(R.hand), 0)} lineZ ${f(av(R.lineZ), 0)} kY ${f(av(R.kStart), 0)}`;
}'''
CASES = [
  dict(name='8m low corner', dx=230, inset=14, h=6, pow=.7),
  dict(name='8m at keeper chest', dx=230, at='keeper', h=30, pow=.7),
  dict(name='16m low corner', dx=450, inset=14, h=6, pow=.7),
  dict(name='16m side mid (inset 40)', dx=450, inset=40, h=30, pow=.7),
  dict(name='16m top corner', dx=450, inset=14, h=60, pow=.7),
  dict(name='16m central at keeper', dx=450, at='keeper', h=25, pow=.7),
  dict(name='16m near body (25 off)', dx=450, at='keeper', dy=25, h=20, pow=.7),
  dict(name='16m inset40, keeper moving away', dx=450, inset=40, h=20, pow=.7, kv=-60),
  dict(name='16m inset40, keeper moving towards', dx=450, inset=40, h=20, pow=.7, kv=60),
  dict(name='16m inset40 low, keeper still', dx=450, inset=40, h=20, pow=.7),
  dict(name='25m power low corner', dx=720, inset=18, kind='power', h=12, pow=1),
  dict(name='25m power top corner', dx=720, inset=18, kind='power', h=58, pow=1),
  dict(name='25m power central', dx=720, at='keeper', kind='power', h=20, pow=1),
  dict(name='25m normal mid side', dx=720, inset=30, h=30, pow=.85),
  dict(name='angle 16m finesse far corner', dx=420, off=-260, inset=12, kind='finesse', h=34, pow=.6),
]
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = await br.new_page(viewport={'width': 900, 'height': 600})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(os.environ.get('TURL', 'http://127.0.0.1:8765/index.html')); await pg.wait_for_timeout(1500)
        N = int(os.environ.get('N', '16')); only = os.environ.get('ONLY')
        for d in (sys.argv[1:] or ['normal']):
            print('==', d, flush=True)
            for c in CASES:
                if only and only not in c['name']: continue
                print(await pg.evaluate(JS, [d, c, N]), flush=True)
        print('ERR', errs)
        await br.close()
asyncio.run(main())
