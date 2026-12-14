import sys, os; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
# shoot-key timing: one tap, two quick taps, two slow taps, a hold, a tap then pass, and a defender stealing it during the wind-up
import asyncio, json
from playwright.async_api import async_playwright
JS = r'''(SEQ) => {
  const JL = window.JL, S = JL.S, PW = JL.PW, CY = JL.PH / 2;
  const st = n => { for (let i = 0; i < n; i++) JL.step(JL.DT); };
  const P = k => { JL.keys[k] = true; JL.pressed[k] = true; }, R = k => { JL.keys[k] = false; JL.released[k] = true; };
  const out = { kinds: {}, delays: [], passes: 0, stolen: 0, n: 0 };
  for (let i = 0; i < 10; i++) {
    JL.beginMatch(0, 4, 'friendly'); st(96);
    const T = S.teams[0], O = S.teams[1], p = T.players[9], b = S.ball, gx = T.dir === 1 ? PW : 0;
    p.x = gx - T.dir * 560; p.y = CY + 40; p.vx = p.vy = 0;
    for (const q of O.players) if (!q.gk) { q.x = PW / 2; q.y = 100 + q.idx * 150; }
    if (SEQ === 'steal') { const d = O.players[5]; d.x = p.x + T.dir * 40; d.y = p.y; }
    b.owner = p; b.x = p.x + 18 * T.dir; b.y = p.y; T.ctl = p; S.clock = 10; p.gotBallAt = S.now - 1;
    st(20);
    const lk = S.lastKick, passes0 = S.stats.passes, t0 = S.now;
    if (SEQ === 'tap') { P('KeyJ'); st(5); R('KeyJ'); }
    else if (SEQ === 'double') { P('KeyJ'); st(5); R('KeyJ'); st(6); P('KeyJ'); st(4); R('KeyJ'); }
    else if (SEQ === 'double2') { P('KeyJ'); st(6); R('KeyJ'); st(6); P('KeyJ'); st(4); R('KeyJ'); }
    else if (SEQ === 'double3') { P('KeyJ'); st(4); R('KeyJ'); st(4); P('KeyJ'); st(4); R('KeyJ'); }
    else if (SEQ === 'slow2') { P('KeyJ'); st(5); R('KeyJ'); st(20); P('KeyJ'); st(5); R('KeyJ'); }
    else if (SEQ === 'hold') { P('KeyJ'); st(40); R('KeyJ'); }
    else if (SEQ === 'tappass') { P('KeyJ'); st(5); R('KeyJ'); st(3); P('KeyM'); st(2); R('KeyM'); }
    else if (SEQ === 'steal') { P('KeyJ'); st(5); R('KeyJ'); st(6); P('KeyJ'); st(4); R('KeyJ'); }
    let kicked = null;
    for (let t = 0; t < 120 && !kicked; t++) { if (S.lastKick !== lk && S.lastKick && S.lastKick.t >= t0) kicked = S.lastKick; else JL.step(JL.DT); }
    out.n++;
    if (S.stats.passes > passes0) out.passes++;
    if (kicked) { const k = kicked.kind || 'pass'; out.kinds[k] = (out.kinds[k] || 0) + 1; out.delays.push(+(kicked.t - t0).toFixed(2)); }
    else if (b.owner && b.owner.team !== T) out.stolen++;
  }
  out.delays = [Math.min(...out.delays), Math.max(...out.delays)];
  return out;
}'''
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = await br.new_page(viewport={'width': 900, 'height': 600})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(os.environ.get('TURL', 'http://127.0.0.1:8765/index.html')); await pg.wait_for_timeout(1500)
        for seq in (sys.argv[1:] or ['tap', 'double', 'double2', 'double3', 'slow2', 'hold', 'tappass', 'steal']):
            print(seq.ljust(8), json.dumps(await pg.evaluate(JS, seq)))
        print('ERR', errs)
        await br.close()
asyncio.run(main())
