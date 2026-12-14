import sys; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
# AI-vs-AI match statistics, for tuning realism and difficulty
# usage: python3 stats.py <matches> <diffA> <diffB> [matchLenSec]
import asyncio, json
from playwright.async_api import async_playwright

import os
URL = os.environ.get('TURL', 'http://127.0.0.1:8765/index.html')
N = int(sys.argv[1]) if len(sys.argv) > 1 else 4
DA = sys.argv[2] if len(sys.argv) > 2 else 'normal'
DB = sys.argv[3] if len(sys.argv) > 3 else 'normal'
LEN = int(sys.argv[4]) if len(sys.argv) > 4 else 360

JS = r'''([N, DA, DB, LEN]) => {
  const JL = window.JL, S = JL.S, res = [];
  for (let m = 0; m < N; m++) {
    const a = (m * 5) % 18, b = (m * 5 + 9) % 18;
    JL.startMatch(a, b, { demo: true, mode: 'test' });
    if (JL.makeTeam) { // rebuild the teams with the wanted skills
      S.teams = [JL.makeTeam(a, 0, 1, false, DA, false), JL.makeTeam(b, 1, -1, false, DB, false)];
      S.players = S.teams[0].players.concat(S.teams[1].players); JL.setupKickoff(S.firstKick);
    }
    S.matchLen = LEN;
    const T0 = S.teams[0], T1 = S.teams[1], st = S.stats;
    let steps = 0, nan = false, lastKick = null, lastPasses = st.passes, pend = null;
    const pc = [{ a: 0, c: 0 }, { a: 0, c: 0 }], poss = [0, 0], spd = { sum: 0, n: 0, spr: 0 }, shape = [{ L: 0, W: 0, n: 0 }, { L: 0, W: 0, n: 0 }];
    const press = { sum: 0, n: 0 }, holds = [], kicks = { pass: 0 };
    let owner = null, ownT = 0, maxStill = 0, still = 0;
    const ballSp = { sum: 0, n: 0, max: 0 };
    while (steps < 60 * (LEN + 120)) {
      JL.step(JL.DT); steps++;
      if (S.teams[0] !== T0) break;
      const b = S.ball;
      if ([b.x, b.y, b.z, b.vx, b.vy].some(v => !isFinite(v))) { nan = true; break; }
      if (S.lastKick !== lastKick) {
        lastKick = S.lastKick;
        if (st.passes > lastPasses) { if (pend) pc[pend.t].a++; pend = { t: b.lastTeam }; }
        lastPasses = st.passes;
      }
      if (pend) {
        if (b.owner) { pc[pend.t].a++; if (b.owner.team.idx === pend.t) pc[pend.t].c++; pend = null; }
        else if (S.phase !== 'play') { pc[pend.t].a++; pend = null; }
      }
      if (S.phase !== 'play') { if (owner) { holds.push(ownT / 60); owner = null; } continue; }
      if (b.owner) { poss[b.owner.team.idx]++; if (b.owner === owner) ownT++; else { if (owner) holds.push(ownT / 60); owner = b.owner; ownT = 0; } }
      else if (owner) { holds.push(ownT / 60); owner = null; }
      if (!b.owner && Math.hypot(b.vx, b.vy) < 5 && b.z < 1) { still++; maxStill = Math.max(maxStill, still); } else still = 0;
      const bs = Math.hypot(b.vx, b.vy); if (!b.owner) { ballSp.sum += bs; ballSp.n++; ballSp.max = Math.max(ballSp.max, bs); }
      if (steps % 15 === 0) {
        for (const T of S.teams) {
          let a0 = 1e9, a1 = -1e9, y0 = 1e9, y1 = -1e9;
          for (const p of T.players) { if (p.gk) continue; const s = Math.hypot(p.vx, p.vy); spd.sum += s; spd.n++; if (p.sprinting) spd.spr++; const aa = T.dir === 1 ? p.x : JL.PW - p.x; a0 = Math.min(a0, aa); a1 = Math.max(a1, aa); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
          shape[T.idx].L += a1 - a0; shape[T.idx].W += y1 - y0; shape[T.idx].n++;
          if (T.presser && T.oppHas) { press.sum += Math.hypot(T.presser.vx, T.presser.vy); press.n++; }
        }
      }
    }
    const hs = holds.filter(h => h > .05);
    res.push({ teams: T0.d.c + ' v ' + T1.d.c, score: T0.score + '-' + T1.score, nan, maxStill: +(maxStill / 60).toFixed(1),
      shots: st.shots, passes: st.passes, lofts: st.lofts, nicks: st.nicks, heavy: st.heavy, passPct: pc.map(x => x.a ? Math.round(100 * x.c / x.a) : 0), passN: pc.map(x => x.a),
      poss: Math.round(100 * poss[0] / Math.max(1, poss[0] + poss[1])), tackles: st.tackles, saves: st.saves, corners: st.corners, throws: st.throws, goalkicks: st.goalkicks,
      avgSpd: +(spd.sum / spd.n).toFixed(0), sprintPct: Math.round(100 * spd.spr / spd.n), pressSpd: press.n ? +(press.sum / press.n).toFixed(0) : 0,
      len: shape.map(s => Math.round(s.L / s.n)), wid: shape.map(s => Math.round(s.W / s.n)),
      hold: hs.length ? +(hs.reduce((a, b) => a + b, 0) / hs.length).toFixed(2) : 0, ballSp: Math.round(ballSp.sum / Math.max(1, ballSp.n)), msStep: 0 });
  }
  return res;
}'''

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await br.new_page(viewport={'width': 800, 'height': 500})
        errs = []
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        await pg.goto(URL)
        await pg.wait_for_timeout(1500)
        await pg.evaluate("() => { window.JL.PW = window.JL.PW || 1400; }")
        r = await pg.evaluate(JS, [N, DA, DB, LEN])
        keys = ['score', 'shots', 'passes', 'lofts', 'nicks', 'heavy', 'passPct', 'passN', 'poss', 'tackles', 'saves', 'corners', 'throws', 'avgSpd', 'sprintPct', 'pressSpd', 'len', 'wid', 'hold', 'ballSp', 'maxStill', 'nan']
        for x in r: print(x['teams'], ' '.join(f"{k}={x[k]}" for k in keys))
        tot = lambda k: sum(x[k] for x in r) / len(r)
        g = sum(sum(map(int, x['score'].split('-'))) for x in r) / len(r)
        gA = sum(int(x['score'].split('-')[0]) for x in r) / len(r); gB = sum(int(x['score'].split('-')[1]) for x in r) / len(r)
        pa = sum(x['passPct'][0] for x in r) / len(r); pb = sum(x['passPct'][1] for x in r) / len(r)
        print(f"AVG goals={g:.2f} ({gA:.2f}-{gB:.2f}) shots={tot('shots'):.1f} passes={tot('passes'):.1f} pass%={pa:.0f}/{pb:.0f} possA={tot('poss'):.0f} tackles={tot('tackles'):.1f} avgSpd={tot('avgSpd'):.0f} sprint%={tot('sprintPct'):.0f} pressSpd={tot('pressSpd'):.0f} hold={tot('hold'):.2f}")
        print('ERRORS', errs)
        await br.close()

asyncio.run(main())
