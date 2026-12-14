import sys, os; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
# your shots against the computer's keeper. usage: shotlab.py [diffs] ; env N = trials per case
import asyncio, json
from playwright.async_api import async_playwright
JS = r'''([DIFF, CASE, N]) => {
  const JL = window.JL, S = JL.S, PW = JL.PW, CY = JL.PH / 2, GW = JL.GW, GH = 70;
  const run = s => { for (let i = 0; i < Math.round(s * 60); i++) JL.step(JL.DT); };
  const press = k => { JL.keys[k] = true; JL.pressed[k] = true; }, rel = k => { JL.keys[k] = false; JL.released[k] = true; };
  S.diff = DIFF;
  const res = { goal: 0, saved: 0, over: 0, wide: 0, other: 0, kinds: {}, peak: 0, cross: 0, bend: 0, n: 0, sp: 0 };
  for (let i = 0; i < N; i++) {
    JL.beginMatch(0, 4, 'friendly'); run(1.6);
    const T = S.teams[0], O = S.teams[1], p = T.players[CASE.who], b = S.ball, gx = T.dir === 1 ? PW : 0, k = O.players[0];
    const sideY = CASE.off ? (i % 2 ? 1 : -1) : 0;
    p.x = gx - T.dir * CASE.dx; p.y = CY + sideY * CASE.off + (CASE.off ? 0 : (i % 2 ? 12 : -12)); p.vx = p.vy = 0; p.face = T.dir === 1 ? 0 : Math.PI;
    for (const q of O.players) if (!q.gk) { q.x = PW / 2; q.y = 100 + q.idx * 150; }
    for (const q of T.players) if (q !== p && !q.gk) { q.x = PW / 2 - T.dir * 200; q.y = 100 + q.idx * 150; }
    k.x = gx - T.dir * 30; k.y = CY;
    b.owner = p; b.x = p.x + 18 * T.dir; b.y = p.y; T.ctl = p; S.clock = 10; p.gotBallAt = S.now - 1;
    run(.4);
    // aim: 'far', 'near', or none
    let aimKey = null;
    const top = p.y < CY;
    if (CASE.aim === 'far') aimKey = top ? 'KeyS' : 'KeyW'; else if (CASE.aim === 'near') aimKey = top ? 'KeyW' : 'KeyS'; else if (CASE.aim === 'alt') aimKey = i % 4 < 2 ? 'KeyW' : 'KeyS';
    const fwd = T.dir === 1 ? 'KeyD' : 'KeyA'; if (aimKey) { JL.keys[aimKey] = true; JL.keys[fwd] = true; }
    const lk0 = S.lastKick;
    if (CASE.act === 'double') { press('KeyJ'); run(.07); rel('KeyJ'); run(.08); press('KeyJ'); run(.07); rel('KeyJ'); }
    else { press('KeyJ'); run(CASE.act); rel('KeyJ'); }
    let t = 0, out = null, kicked = null, peak = 0, crossZ = null, px = b.x, py = b.y, pz = b.z, x0 = 0, y0 = 0, path = [];
    while (t < 4 && !out) {
      JL.step(JL.DT); t += 1 / 60;
      if (!kicked && S.lastKick !== lk0 && S.lastKick && b.last === p) { kicked = S.lastKick; x0 = b.x; y0 = b.y; if (aimKey) { JL.keys[aimKey] = false; JL.keys[fwd] = false; } }
      if (kicked) {
        path.push([b.x, b.y]); peak = Math.max(peak, b.z);
        if (b.last === k || b.owner === k) out = 'saved';
        else if (S.phase === 'goal') out = 'goal';
        else if (b.last && b.last.team !== T) out = 'other';
        else if ((T.dir === 1 ? b.x >= PW : b.x <= 0) && crossZ === null) {
          const f = (gx - px) / ((b.x - px) || 1e-9), cy = py + (b.y - py) * f, cz = pz + (b.z - pz) * f; crossZ = cz;
          if (Math.abs(cy - CY) < GW / 2 - 1 && cz < GH - 2.7) { /* goal comes next */ }
          else out = Math.abs(cy - CY) < GW / 2 + 3 ? 'over' : 'wide';
        }
        else if (S.phase !== 'play' && S.phase !== 'goal') out = 'other';
      }
      px = b.x; py = b.y; pz = b.z;
    }
    if (!out) out = kicked ? 'other' : 'other';
    if (kicked) {
      res.kinds[kicked.kind || '?'] = (res.kinds[kicked.kind || '?'] || 0) + 1; res.peak += peak; if (crossZ !== null) { res.cross += crossZ; res.nc = (res.nc || 0) + 1; } res.sp += kicked.sp; res.n++;
      // bend: biggest sideways gap between the path and the straight line from where it was struck to where it ended up
      const e = path[path.length - 1], L = Math.hypot(e[0] - x0, e[1] - y0) || 1; let bend = 0;
      for (const q of path) bend = Math.max(bend, Math.abs((q[0] - x0) * (e[1] - y0) - (q[1] - y0) * (e[0] - x0)) / L);
      res.bend += bend;
    }
    res[out]++;
  }
  const n = Math.max(1, res.n);
  return `${CASE.name.padEnd(30)} goal ${String(Math.round(100 * res.goal / N)).padStart(3)}%  saved ${String(Math.round(100 * res.saved / N)).padStart(3)}%  over ${String(Math.round(100 * res.over / N)).padStart(3)}%  wide ${String(Math.round(100 * res.wide / N)).padStart(3)}%  other ${res.other}  | peak ${Math.round(res.peak / n)} atLine ${res.nc ? Math.round(res.cross / res.nc) : "-"} bend ${Math.round(res.bend / n)} speed ${Math.round(res.sp / n)} ${JSON.stringify(res.kinds)}`;
}'''
CASES = [
  dict(name='ST central 16m hold.55', who=9, dx=450, off=0, aim='alt', act=.55),
  dict(name='ST central 16m hold.8', who=9, dx=450, off=0, aim='alt', act=.8),
  dict(name='ST central 16m full', who=9, dx=450, off=0, aim='alt', act=1.2),
  dict(name='ST central 21m hold.8', who=9, dx=600, off=0, aim='alt', act=.8),
  dict(name='ST central 21m full', who=9, dx=600, off=0, aim='alt', act=1.2),
  dict(name='ST central 21m double', who=9, dx=600, off=0, aim='alt', act='double'),
  dict(name='ST angle 16m far hold.6', who=9, dx=420, off=260, aim='far', act=.6),
  dict(name='ST angle 16m near hold.6', who=9, dx=420, off=260, aim='near', act=.6),
  dict(name='ST angle 16m nokey hold.6', who=9, dx=420, off=260, aim=None, act=.6),
  dict(name='ST angle 22m far hold.6', who=9, dx=580, off=300, aim='far', act=.6),
  dict(name='ST central 28m double', who=9, dx=800, off=0, aim='alt', act='double'),
  dict(name='ST central 28m hold.8', who=9, dx=800, off=0, aim='alt', act=.8),
  dict(name='CB central 21m hold.8', who=2, dx=600, off=0, aim='alt', act=.8),
  dict(name='CB angle 16m far hold.6', who=2, dx=420, off=260, aim='far', act=.6),
  dict(name='ST central 16m tap', who=9, dx=450, off=0, aim='alt', act=.07),
  dict(name='ST central 9m tap', who=9, dx=260, off=0, aim='alt', act=.07),
  dict(name='ST angle 8m tap', who=9, dx=200, off=150, aim='alt', act=.07),
  dict(name='ST central 11m hold.4', who=9, dx=320, off=0, aim='alt', act=.4),
  dict(name='W7 angle 16m far hold.6', who=8, dx=420, off=260, aim='far', act=.6),
  dict(name='N10 angle 16m far hold.6', who=10, dx=420, off=260, aim='far', act=.6),
]
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = await br.new_page(viewport={'width': 900, 'height': 600})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(os.environ.get('TURL', 'http://127.0.0.1:8765/index.html')); await pg.wait_for_timeout(1500)
        N = int(os.environ.get('N', '20')); only = os.environ.get('ONLY')
        if os.environ.get('STATS'): await pg.evaluate("(o) => { for (const c in o) for (const n in o[c]) Object.assign(window.TURF_STATS[c][n], o[c][n]); }", json.loads(os.environ['STATS']))
        for d in (sys.argv[1:] or ['normal']):
            print('==', d)
            for c in CASES:
                if only and only not in c['name']: continue
                print(await pg.evaluate(JS, [d, c, N]), flush=True)
        print('ERR', errs)
        await br.close()
asyncio.run(main())
