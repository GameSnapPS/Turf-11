import sys; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await br.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8765/index.html'); await pg.wait_for_timeout(1500)
        r = await pg.evaluate("""() => { const S = JL.S, PW = JL.PW, CY = JL.CY, GW = JL.GW, GH = JL.GH, GD = JL.GD, BR = JL.BR;
          let n = 0, goals = 0, out = 0, inPost = 0, esc = 0, nan = 0, postHits = 0, ratio = [], stuck = 0;
          JL.beginMatch(0, 4, 'friendly'); S.paused = true; S.human = -1;
          const segs = [[CY - GW / 2, 0, CY - GW / 2, GH], [CY + GW / 2, 0, CY + GW / 2, GH], [CY - GW / 2, GH, CY + GW / 2, GH]];
          const dSeg = (x, y, z) => { let m = 1e9; for (const gx of [0, PW]) for (const sg of segs) { const sy = sg[2] - sg[0], sz = sg[3] - sg[1], u = Math.max(0, Math.min(1, ((y - sg[0]) * sy + (z - sg[1]) * sz) / (sy * sy + sz * sz))); m = Math.min(m, Math.hypot(x - gx, y - sg[0] - sy * u, z - sg[1] - sz * u)); } return m; };
          for (let k = 0; k < 500; k++) {
            S.phase = 'play'; S.clock = 10; S.restart = null; for (const q of S.players) { q.x = 900; q.y = 300 + q.idx * 30; q.state = 'run'; }
            const tx = PW, ty = CY + (Math.random() * 2 - 1) * (GW / 2 + 25), tz = Math.random() * (GH + 20), d = 150 + Math.random() * 350;
            const ang = (Math.random() * 2 - 1) * .9, sx = tx - Math.cos(ang) * d, sy = ty - Math.sin(ang) * d, sz = Math.random() * 20, sp = 300 + Math.random() * 900, T = d / sp;
            const b = S.ball; Object.assign(b, { owner: null, x: sx, y: sy, z: sz, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, vz: (tz - sz) / T + 280 * T, gf: 1, spin: 0, qd: 0, inNet: false, intended: null, fromSet: 0, last: S.teams[0].players[9], lastTeam: 0, carry: null, snag: 0, snagged: false, px: sx, py: sy, pz: sz }); b.ns = null;
            S.lastKick = null; JL.BB.dead.length = 0; let ph = '', hitPost = false, v0 = sp, vAfter = 0;
            for (let i = 0; i < 150; i++) {
              const vb = Math.hypot(b.vx, b.vy, b.vz); JL.step(JL.DT);
              const o = S.phase === 'restart' && JL.BB.dead[0] ? JL.BB.dead[0] : b;
              if (!isFinite(o.x + o.y + o.z)) nan++;
              if (dSeg(o.x, o.y, o.z) < BR + 1.7 - .6) { inPost++; if (ratio.length < 12) ratio.push([S.phase, o === b ? 'b' : 'D:' + o.st, o.x - PW | 0, o.y - CY | 0, o.z | 0, b.owner ? 1 : 0, b.carry ? b.carry.st : '-']); }
              if (b.inNet && (b.x > PW + GD + 46 || Math.abs(b.y - CY) > GW / 2 + 46 || b.z > GH + 46 || b.z < -2)) { esc++; if (ratio.length < 10) ratio.push(['esc', i, S.phase, b.x - PW | 0, b.y - CY | 0, b.z | 0, b.vx | 0, b.vy | 0, b.vz | 0, b.owner ? b.owner.num : 0]); }
              if (S.phase !== 'play' && !ph) ph = S.phase;
              if (S.phase === 'goal' && i > 120 && Math.hypot(b.vx, b.vy) > 200) stuck++;
            }
            n++; if (ph === 'goal') goals++; else out++;
            S.phase = 'play'; S.restart = null; JL.step(JL.DT);
          }
          return { n, goals, out, inPost, esc, nan, stuck, ratio };
          // post rebound: straight at the post, measure speed kept
          for (let k = 0; k < 20; k++) { const sp = 400 + k * 40, b = S.ball; S.phase = 'play'; S.restart = null;
            Object.assign(b, { owner: null, x: PW - 60, y: CY - GW / 2 + (k % 5 - 2) * 2, z: 30, vx: sp, vy: 0, vz: 0, gf: 0.0001, inNet: false, px: PW - 60, py: CY - GW / 2, pz: 30 });
            let r = 0; for (let i = 0; i < 20; i++) { JL.step(JL.DT); if (b.vx < 0 && !r) r = Math.hypot(b.vx, b.vy, b.vz) / sp; } ratio.push(+r.toFixed(2)); b.gf = 1; }
          return { n, goals, out, inPost, esc, nan, stuck, ratio }; }""")
        print(json.dumps(r)); print('ERR', errs); await br.close()
asyncio.run(main())
