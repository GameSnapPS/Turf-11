import sys; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
import asyncio, json, os
from playwright.async_api import async_playwright
JS = r'''([tier, C, N]) => {
  const S = JL.S, out = [];
  JL.beginMatch(0, 4, 'friendly'); for (let j = 0; j < 30; j++) JL.step(JL.DT); S.paused = true;
  const T = S.teams[0], p = T.players[9], b = S.ball, gx = T.dir === 1 ? JL.PW : 0, CY = JL.PH / 2, k = S.teams[1].players[0];
  const st = { elite: { fin: 92, pow: 85, cur: 90, lng: 88, cmp: 90 }, avg: { fin: 70, pow: 72, cur: 66, lng: 66, cmp: 68 }, poor: { fin: 45, pow: 60, cur: 42, lng: 42, cmp: 45 } }[tier];
  p.st = Object.assign({ foot: 'R', wf: 3 }, st);
  for (let i = 0; i < N; i++) {
    for (const q of S.players) if (q !== p) { q.x = JL.PW / 2; q.y = 100 + q.idx * 150; q.vx = q.vy = 0; }
    p.x = gx - T.dir * C.dx; p.y = CY + C.off; p.vx = p.vy = 0; p.face = Math.atan2(CY - p.y, gx - p.x); T.ctl = p; S.human = 0; S.phase = 'play';
    b.carry = null; b.placed = false; S.restart = null; b.inNet = false; b.owner = null; b.x = p.x + Math.cos(p.face) * 16; b.y = p.y + Math.sin(p.face) * 16; b.z = 0; b.vx = b.vy = b.vz = 0; JL.calm && JL.calm(b);
    JL.shootAt(p, gx, CY + C.gy, C.pow, .06, C.kind);
    let r = null, top = 0;
    for (let j = 0; j < 240; j++) { const px = b.x, py = b.y, pz = b.z; JL.step(JL.DT); top = Math.max(top, b.z);
      if ((T.dir === 1 ? b.x >= gx : b.x <= gx)) { const u = (gx - px) / ((b.x - px) || 1e-9); r = [Math.round(py + (b.y - py) * u - CY), Math.round(pz + (b.z - pz) * u)]; break; }
      if (b.z === 0 && Math.hypot(b.vx, b.vy) < 30) break; }
    out.push(r);
  }
  const ok = out.filter(r => r && Math.abs(r[0]) < 104 - 5.5 && r[1] < 70 - 11);
  const ys = out.filter(r => r).map(r => r[0]), zs = out.filter(r => r).map(r => r[1]);
  const m = a => a.reduce((x, y) => x + y, 0) / a.length, sdv = a => Math.sqrt(m(a.map(v => (v - m(a)) ** 2)));
  return { onTarget: Math.round(100 * ok.length / N), wideL: out.filter(r => r && r[0] < -98).length, wideR: out.filter(r => r && r[0] > 98).length, over: out.filter(r => r && r[1] >= 59 && Math.abs(r[0]) < 104).length,
    meanY: Math.round(m(ys)), sdY: Math.round(sdv(ys)), meanZ: Math.round(m(zs)), sdZ: Math.round(sdv(zs)) };
}'''
CASES = [('corner 16m pow .45', dict(dx=450, off=0, gy=-86, pow=.45, kind='normal')), ('corner 16m pow .62 (band)', dict(dx=450, off=0, gy=-86, pow=.62, kind='normal')),
 ('corner 16m pow .8', dict(dx=450, off=0, gy=-86, pow=.8, kind='normal')), ('corner 16m pow 1', dict(dx=450, off=0, gy=-86, pow=1, kind='normal')),
 ('corner 9m pow .45 (band)', dict(dx=260, off=0, gy=-86, pow=.45, kind='normal')), ('corner 9m pow .85', dict(dx=260, off=0, gy=-86, pow=.85, kind='normal')),
 ('power 22m', dict(dx=620, off=0, gy=-86, pow=1, kind='power')), ('finesse angle .6', dict(dx=420, off=260, gy=-86, pow=.6, kind='finesse')), ('28m pow .8 (band)', dict(dx=800, off=0, gy=-86, pow=.8, kind='normal'))]
async def main():
    N = int(os.environ.get('N', 40))
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await br.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8765/index.html'); await pg.wait_for_timeout(1500)
        for name, c in CASES:
            line = f'{name:26s}'
            for tier in ('elite', 'avg', 'poor'):
                r = await pg.evaluate(JS, [tier, c, N])
                line += f" | {tier}: on {r['onTarget']:3d}% wL{r['wideL']:2d} wR{r['wideR']:2d} over{r['over']:2d} y{r['meanY']:4d}±{r['sdY']:3d} z{r['meanZ']:3d}±{r['sdZ']:2d}"
            print(line, flush=True)
        print(errs); await br.close()
asyncio.run(main())
