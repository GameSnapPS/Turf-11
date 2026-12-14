import sys; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
import asyncio, json
from playwright.async_api import async_playwright
JS = r'''() => {
  const JL = window.JL, S = JL.S, out = {};
  const press = c => { JL.pressed[c] = true; JL.keys[c] = true; }, rel = c => { JL.keys[c] = false; JL.released[c] = true; };
  const run = sec => JL.sim(sec);
  // --- passing: midfielder passes to the right-hand teammate
  let ok = 0, tries = 0, switched = 0, recv = 0;
  for (let i = 0; i < 12; i++) {
    JL.beginMatch(0, 4, 'friendly'); run(1.6);
    const T = S.teams[0], p = T.players[6], b = S.ball;
    b.owner = p; b.x = p.x + 20 * T.dir; b.y = p.y; p.gotBallAt = S.now; T.ctl = p;
    const mate = T.players[5]; // wide mid
    const dx = mate.x - p.x, dy = mate.y - p.y, d = Math.hypot(dx, dy);
    // hold the direction toward the mate
    const k1 = dy < 0 ? 'KeyW' : 'KeyS'; JL.keys[k1] = true;
    run(.05); press('KeyM'); run(.02); rel(k1);
    tries++; if (T.ctl !== p) switched++;
    const target = T.ctl; let got = false;
    for (let t = 0; t < 120; t++) { JL.step(JL.DT); if (b.owner && b.owner.team === T && b.owner !== p) { got = true; break; } if (b.owner && b.owner.team !== T) break; }
    if (got) recv++;
  }
  out.pass = { tries, switched, receivedByTeammate: recv };
  // --- shooting: forward with the ball at the edge of the box, hold J for .42s
  let shots = 0, goals = 0, saved = 0, wide = 0;
  for (let i = 0; i < 24; i++) {
    JL.beginMatch(0, 4, 'friendly'); run(1.6);
    const T = S.teams[0], p = T.players[9], b = S.ball, O = S.teams[1];
    const gx = T.dir === 1 ? JL.PW : 0;
    // put the shooter 240 out, a bit off centre, and clear defenders away
    p.x = gx - T.dir * 420; p.y = JL.PH / 2 + (i % 2 ? 120 : -120); p.vx = p.vy = 0; p.face = T.dir === 1 ? 0 : Math.PI;
    for (const q of O.players) if (!q.gk) { q.x = JL.PW / 2; q.y = 100 + q.idx * 150; }
    b.owner = p; b.x = p.x + 17 * T.dir; b.y = p.y; T.ctl = p; S.clock = 10;
    const aimKey = i % 4 < 2 ? 'KeyW' : 'KeyS';
    const fwd = T.dir === 1 ? 'KeyD' : 'KeyA'; JL.keys[aimKey] = true; JL.keys[fwd] = true;
    press('KeyJ'); run(.36); rel('KeyJ'); run(.05); JL.keys[aimKey] = false; JL.keys[fwd] = false;
    const before = O.score; let res = 'none';
    for (let t = 0; t < 90; t++) { JL.step(JL.DT); if (S.phase === 'goal') { res = 'goal'; break; } if (b.owner === O.players[0]) { res = 'caught'; break; } if (S.phase === 'restart' || (S.phase === 'play' && b.owner && b.owner.team === O)) { res = 'other'; break; } }
    if (S.stats.shots) shots++;
    if (res === 'goal') goals++; else if (res === 'caught' || S.stats.saves) saved++; else wide++;
  }
  out.shoot = { attempts: 24, shotsRegistered: shots, goals, saved, other: wide };
  // --- slide tackle knocks an opponent over
  JL.beginMatch(0, 4, 'friendly'); run(1.6);
  { const T = S.teams[0], O = S.teams[1], p = T.players[4], q = O.players[4], b = S.ball;
    p.x = 600; p.y = 400; q.x = 660; q.y = 400; q.vx = q.vy = 0; b.owner = q; T.ctl = p; S.phase = 'play';
    JL.keys.KeyD = true; run(.03); press('KeyJ'); run(.3); JL.keys.KeyD = false; rel('KeyJ');
    out.slide = { tacklerState: p.state, victimState: q.state, ballOwner: b.owner ? b.owner.team.d.c : 'loose' }; }
  return out;
}'''
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = await br.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8765/index.html'); await pg.wait_for_timeout(800)
        print(json.dumps(await pg.evaluate(JS))); print('ERR', errs)
        await br.close()
asyncio.run(main())
