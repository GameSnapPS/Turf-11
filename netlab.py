import sys; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
import asyncio, json
from playwright.async_api import async_playwright
# fire the ball at the net / frame from set places; report max bulge, rebound speed, where it ended, escapes
CASES = json.loads(sys.argv[1]) if len(sys.argv) > 1 else None
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await br.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8765/index.html'); await pg.wait_for_timeout(1500)
        r = await pg.evaluate("""() => { const S = JL.S, out = {}, PW = JL.PW, CY = JL.CY, GW = JL.GW, GH = JL.GH, GD = JL.GD, BR = JL.BR;
          const shot = (name, x, y, z, vx, vy, vz, T = 2.5) => {
            JL.beginMatch(0, 4, 'friendly'); S.paused = true; S.human = -1; for (let i = 0; i < 30; i++) JL.step(JL.DT);
            S.phase = 'play'; for (const q of S.players) { q.x = 900; q.y = 300 + q.idx * 30; } 
            const b = S.ball; Object.assign(b, { owner: null, x, y, z, vx, vy, vz, gf: 1, spin: 0, qd: 0, inNet: false, intended: null, fromSet: 0, last: S.teams[0].players[9], lastTeam: 0 }); b.ns = null; b.snag = 0;
            S.lastKick = null;
            let maxD = 0, vmax0 = Math.hypot(vx, vy, vz), reb = 0, inside = true, esc = 0, ph = '', ends = null, snagT = 0, clip = 0, firstC = -1;
            for (let i = 0; i < T * 60; i++) { JL.step(JL.DT);
              for (const G of JL.NETS) for (const p of G.P) for (let q = 0; q < p.N; q++) maxD = Math.max(maxD, Math.abs(p.d[q]));
              if (b.snag) snagT += JL.DT;
              if (b.inNet) { const bx = PW + GD; if (b.x > bx + 40 || Math.abs(b.y - CY) > GW / 2 + 40 || b.z > GH + 30 || b.z < -1) esc++; }
              for (const py of [CY - GW / 2, CY + GW / 2]) if (Math.abs(b.x - PW) < 1.7 + BR - .5 && Math.abs(b.y - py) < 1.7 + BR - .5 && b.z < GH) clip++;
              if (S.phase !== 'play' && !ph) ph = S.phase + (S.restart ? ':' + S.restart.kind : '');
            }
            const D = JL.BB.dead[0], o = b.inNet || !D ? b : D;
            out[name] = { maxD: +maxD.toFixed(1), inNet: b.inNet, ph, end: [o.x - PW | 0, o.y - CY | 0, o.z | 0], v: Math.hypot(o.vx, o.vy, o.vz) | 0, esc, clip, snag: +snagT.toFixed(2) };
          };
          const SX = 1.12;
          shot('hardCentre', PW - 330, CY, 10, 950 * SX, 0, 60);
          shot('rocket', PW - 330, CY + 20, 10, 1150 * SX, 0, 80);
          shot('mid', PW - 330, CY - 30, 5, 600, 0, 40);
          shot('tapIn', PW - 40, CY, 0, 200, 0, 0);
          shot('lowCorner', PW - 330, CY - 60, 3, 950, -90, 10);
          shot('topCorner', PW - 80, CY + 80, 52, 950, 60, 20);
          shot('roofOutside', PW + 12, CY + 20, GH + 30, 30, 0, 0);
          shot('sideNetOut', PW - 300, CY + GW / 2 + 60, 5, 700, -120, 30);
          shot('postOut', PW - 330, CY - GW / 2 - 9, 25, 900, 0, 30);
          shot('postIn', PW - 330, CY - GW / 2 + 9, 25, 900, -3, 30);
          shot('sideDirect', PW + 25, CY + 330, 12, 0, -750, 40);
          shot('bar', PW - 330, CY, GH + 2, 900, 0, 30);
          return out; }""")
        for k, v in r.items(): print(k.ljust(12), json.dumps(v))
        print('ERR', errs); await br.close()
asyncio.run(main())
