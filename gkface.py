import sys; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await br.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8765/index.html'); await pg.wait_for_timeout(1500)
        r = await pg.evaluate("""() => { const S = JL.S, PW = JL.PW, CY = JL.CY, res = [];
          const ad = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
          for (let k = 0; k < 8; k++) {
            JL.beginMatch(0, 4, 'friendly'); S.paused = true; S.human = k % 2 ? 0 : -1; for (let i = 0; i < 30; i++) JL.step(JL.DT); S.phase = 'play'; S.clock = 10;
            const right = k % 4 < 2, gx = right ? PW : 0, b = S.ball, A = S.teams.find(T => (T.dir === 1) === right);
            Object.assign(b, { owner: null, x: gx + (right ? -60 : 60), y: CY + (k % 3 - 1) * 200, z: 10, vx: right ? 500 : -500, vy: 0, vz: 100, last: A.players[9], lastTeam: A.idx, fromSet: 0, inNet: false });
            let worst = 0, n = 0, stages = {};
            for (let i = 0; i < 60 * 14; i++) { JL.step(JL.DT); const R = S.restart; if (!R || R.kind !== 'goalkick') continue; const kp = R.taker, fw = kp.x < PW / 2 ? 0 : Math.PI, d = Math.abs(ad(fw, kp.yaw));
              n++; if (d > worst) worst = d; stages[R.stage] = Math.max(stages[R.stage] || 0, Math.round(d * 57.3)); }
            res.push({ worstDeg: Math.round(worst * 57.3), frames: n, stages });
          } return res; }""")
        for x in r: print(json.dumps(x))
        print('ERR', errs); await br.close()
asyncio.run(main())
