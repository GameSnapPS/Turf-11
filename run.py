import sys; import cdnfix
import asyncio, json, sys
from playwright.async_api import async_playwright

URL = 'http://127.0.0.1:8765/index.html'
SHOTS = 'shots/'
MODE = sys.argv[1] if len(sys.argv) > 1 else 'all'

AI_TEST = r'''() => {
  const JL = window.JL, S = JL.S, out = [];
  for (let m = 0; m < 6; m++) {
    JL.startMatch(m * 3 % 18, (m * 3 + 7) % 18, { demo: true, mode: 'test' });
    S.matchLen = 240;
    const T0 = S.teams[0], T1 = S.teams[1], stats = S.stats;
    let steps = 0, still = 0, maxStill = 0, phases = {}, nan = false, ownerLong = 0, lastOwner = null, ownT = 0, maxOwnT = 0, halfDirs = [];
    const t0 = performance.now();
    while (steps < 60 * 420) {
      JL.step(JL.DT); steps++;
      if (S.teams[0] !== T0) break;
      phases[S.phase] = (phases[S.phase] || 0) + 1;
      const b = S.ball;
      if ([b.x, b.y, b.z, b.vx, b.vy].some(v => !isFinite(v))) { nan = true; break; }
      if (S.phase === 'play' && !b.owner && Math.hypot(b.vx, b.vy) < 5 && b.z < 1) { still++; maxStill = Math.max(maxStill, still); } else still = 0;
      if (S.phase === 'play' && b.owner && b.owner === lastOwner) { ownT++; maxOwnT = Math.max(maxOwnT, ownT); } else { ownT = 0; lastOwner = b.owner; }
      if (S.phase === 'half' && !halfDirs.length) halfDirs.push(T0.dir);
    }
    const ms = performance.now() - t0;
    out.push({ teams: T0.d.c + ' v ' + T1.d.c, score: T0.score + '-' + T1.score, steps, msPerStep: +(ms / steps).toFixed(3), maxStillSec: +(maxStill / 60).toFixed(1), maxHoldSec: +(maxOwnT / 60).toFixed(1), nan, stats, phases });
  }
  return out;
}'''

HUMAN_FUZZ = r'''() => {
  const JL = window.JL, S = JL.S;
  JL.beginMatch(0, 4, 'friendly'); S.matchLen = 150;
  const codes = ['KeyW','KeyA','KeyS','KeyD','KeyM','KeyJ','KeyQ','KeyE','KeyP'];
  let steps = 0, phases = {};
  while (S.phase !== 'full' && steps < 60 * 400) {
    if (steps % 10 === 0) for (const c of codes) {
      const move = 'WASD'.includes(c[3]) && c.length === 4;
      const want = Math.random() < (move ? .35 : .1);
      if (want && !JL.keys[c]) JL.pressed[c] = true;
      if (!want && JL.keys[c]) JL.released[c] = true;
      JL.keys[c] = want;
    }
    JL.step(JL.DT); steps++; phases[S.phase] = (phases[S.phase] || 0) + 1;
    const b = S.ball; if (![b.x, b.y, b.z].every(isFinite)) return { nan: true, steps };
  }
  for (const c of codes) JL.keys[c] = false;
  return { phase: S.phase, score: S.teams.map(t => t.score), steps, stats: S.stats, phases, result: document.getElementById('rsScore').textContent };
}'''

PENS_FUZZ = r'''() => {
  const JL = window.JL, S = JL.S, res = [];
  for (let r = 0; r < 3; r++) {
    JL.beginPens(r, r + 5);
    const codes = ['KeyW','KeyS','KeyJ'];
    let steps = 0;
    while (S.phase !== 'full' && steps < 60 * 300) {
      if (steps % 20 === 0) for (const c of codes) { const want = Math.random() < .4; if (want && !JL.keys[c]) JL.pressed[c] = true; if (!want && JL.keys[c]) JL.released[c] = true; JL.keys[c] = want; }
      JL.step(JL.DT); steps++;
    }
    for (const c of codes) JL.keys[c] = false;
    res.push({ phase: S.phase, kicks: S.pens.kicks.map(k => k.map(x => x ? 1 : 0).join('')), winner: S.pens.winner, steps, text: document.getElementById('rsScore').textContent + ' / ' + document.getElementById('rsInfo').textContent });
  }
  return res;
}'''

# the three cups, both ways of playing each: the AI plays your matches too, and at every step it's what the save says it is
CUP_TEST = r'''() => {
  const JL = window.JL, S = JL.S, CU = JL.CU, out = [];
  for (const cup of JL.CUK) for (const pens of [false, true]) {
    const log = []; CU.cup = cup; CU.pens = pens; JL.cuGo('pick'); const B = JL.cuDrawUp(JL.TEAMS.findIndex(t => JL.CUPS[cup].ok(t.c))), n = B.rd[0].flat();
    while (!B.out && B.champ < 0) {
      const r = B.r, opp = JL.cuOpp(); JL.cuGo('match'); S.matchLen = 60;
      if (!pens) S.human = -1;
      let steps = 0;
      while (S.phase !== 'full' && steps < 60 * 400) {
        if (S.phase === 'pens') S.human = 0;
        if (S.phase === 'pens' && S.pens && S.pens.humanShoots && S.pens.stage === 'aim' && S.pens.t > .6) { JL.pressed.KeyJ = true; JL.keys.KeyJ = true; }
        if (S.phase === 'pens' && S.pens && S.pens.charging && S.pens.power > .7) { JL.keys.KeyJ = false; JL.released.KeyJ = true; }
        JL.step(JL.DT); steps++;
      }
      JL.keys.KeyJ = false; if (S.phase !== 'full') { log.push('it never ended'); break; }
      const o = CU.save.on[JL.cuKey()], same = B.champ >= 0 ? !o : !!o && JSON.stringify(JL.cuPack(JL.cuUnpack(o))) === JSON.stringify(JL.cuPack(B));
      log.push({ round: JL.cuRound(r), opp: JL.TEAMS[opp].c, phase: S.phase, score: S.teams.map(t => t.score), pens: S.pens && S.pens.kicks ? S.pens.kicks.map(k => k.map(x => x ? 1 : 0).join('')) : null, title: document.getElementById('rsInfo').textContent, saved: same });
    }
    JL.cuGo('bracket');
    out.push({ cup, pens, teams: new Set(n).size, allowed: n.every(i => JL.CUPS[cup].ok(JL.TEAMS[i].c)), log, out: B.out, champion: B.champ >= 0 ? JL.TEAMS[B.champ].c : null, rounds: B.rd.map(r => r.map(p => p.map(i => JL.TEAMS[i].c).join('v'))), title: document.getElementById('cuH').textContent, sub: document.getElementById('cuP').textContent });
    JL.quitToMenu();
  }
  return out;
}'''

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await br.new_page(viewport={'width': 1440, 'height': 860})
        errs = []
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        await pg.goto(URL)
        await pg.wait_for_timeout(1500)
        if MODE in ('all', 'shots'):
            await pg.screenshot(path=SHOTS + 'title.png')
        if MODE in ('all', 'ai'):
            r = await pg.evaluate(AI_TEST)
            print('AI v AI'); [print(json.dumps(x)) for x in r]
        if MODE in ('all', 'human'):
            r = await pg.evaluate(HUMAN_FUZZ)
            print('HUMAN FUZZ', json.dumps(r))
        if MODE in ('all', 'pens'):
            r = await pg.evaluate(PENS_FUZZ)
            print('PENS', json.dumps(r))
        if MODE in ('all', 'cup'):
            r = await pg.evaluate(CUP_TEST)
            print('CUP', json.dumps(r))
        if MODE in ('all', 'shots'):
            await pg.evaluate("() => { JL.beginMatch(0, 11, 'friendly'); JL.sim(4); }")
            await pg.wait_for_timeout(400)
            await pg.screenshot(path=SHOTS + 'kickoff.png')
            await pg.evaluate("() => { JL.S.human = -1; JL.sim(9); }")
            await pg.wait_for_timeout(400)
            await pg.screenshot(path=SHOTS + 'play.png')
            await pg.evaluate("() => { const S = JL.S; for (let i = 0; i < 60 * 90 && S.phase !== 'goal'; i++) JL.step(JL.DT); JL.sim(.9); }")
            await pg.wait_for_timeout(500)
            await pg.screenshot(path=SHOTS + 'goal.png')
            await pg.evaluate("() => { JL.openPick('friendly'); }")
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=SHOTS + 'pick.png')
            await pg.evaluate("() => { JL.beginPens(4, 10); JL.sim(1.2); }")
            await pg.wait_for_timeout(400)
            await pg.screenshot(path=SHOTS + 'pens.png')
            pg2 = await br.new_page(viewport={'width': 700, 'height': 800})
            pg2.on('pageerror', lambda e: errs.append('pageerror(700): ' + str(e)))
            await pg2.goto(URL)
            await pg2.wait_for_timeout(1200)
            await pg2.screenshot(path=SHOTS + 'title700.png')
        print('ERRORS', errs)
        await br.close()

asyncio.run(main())
